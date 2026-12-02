// The promo videos for the extension stores, in English:
//
//   [PACE=1.7] node scripts/make-promo-video.mjs [overview|split-merge]
//
// - store/promo-video.mp4        overview of the features, about a minute;
// - store/promo-split-merge.mp4  merging and splitting documents, about 50 s.
// Both 1920x1080, H.264, for YouTube: the Chrome Web Store only takes a
// YouTube link. Without an argument, makes both. Builds the app into a temporary
// folder, serves it, and drives it with Playwright while Chromium records
// the page; the titles and the mouse pointer are drawn by the page itself
// (Playwright's video shows neither), and ffmpeg (from PATH) turns the
// recording into an MP4. The document is the sample annual report of the
// store screenshots (store-content.mjs).
import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

import { chromium } from '@playwright/test'

import { appendixHtml, LANGUAGES, sampleHtml } from './store-content.mjs'

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..')
const vite = join(root, 'node_modules', 'vite', 'bin', 'vite.js')
const port = 5183
const home = `http://localhost:${port}/`
const icon = readFileSync(join(root, 'extension', 'icons', 'icon.svg'), 'utf8')
// The app laid out at 1280x720 and drawn at 1.5x: a 1080p video, with the
// interface large enough to read. The scale is Chromium's own
// (--force-device-scale-factor, no emulated viewport): with Playwright's
// deviceScaleFactor the screencast would still send 1280x720 frames, which
// come out blurred once enlarged to 1080p.
const viewport = { width: 1280, height: 720 }
const scale = 1.5
const size = { width: viewport.width * scale, height: viewport.height * scale }
const l = LANGUAGES.en
/**
 * How unhurried the videos are: every pause, mouse glide and keystroke
 * lasts this many times its base value. PACE=1 to try a change quickly.
 */
const PACE = Number(process.env.PACE ?? 1.7)
const steps = (n) => ({ steps: Math.round(n * PACE) })
const delay = (ms) => ({ delay: Math.round(ms * PACE) })

/**
 * Drawn on top of the app, in the page: a full-screen title card, a caption
 * at the bottom, and a mouse pointer that follows the (synthetic) mouse,
 * with a ring on each click.
 */
const OVERLAY = `
(() => {
  const css = document.createElement('style')
  css.textContent = \`
    #promo-card { position: fixed; inset: 0; z-index: 99999; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 28px;
      background: linear-gradient(135deg, #1d3a8a, #2f5bd3 60%, #6f8ff0); color: #fff; font-family: system-ui, sans-serif; transition: opacity .5s }
    #promo-card .row { display: flex; align-items: center; gap: 28px }
    #promo-card svg { width: 120px; height: 120px; filter: drop-shadow(0 8px 20px rgba(0,0,0,.3)) }
    #promo-card h1 { margin: 0; font-size: 100px; font-weight: 800; letter-spacing: -.03em }
    #promo-card p { margin: 0; font-size: 31px; opacity: .92; text-align: center }
    #promo-card p.small { font-size: 22px; opacity: .8 }
    /* Popovers: in the top layer, so above the page viewer's <dialog> too. */
    #promo-caption, #promo-pointer { margin: 0; border: 0; overflow: visible; inset: auto }
    #promo-caption { position: fixed; left: 50%; bottom: 36px; transform: translateX(-50%) translateY(14px); opacity: 0;
      padding: 12px 24px; border-radius: 999px; background: rgba(20, 28, 48, .9); color: #fff; font: 600 25px system-ui, sans-serif;
      box-shadow: 0 10px 30px rgba(0,0,0,.25); transition: opacity .35s, transform .35s; white-space: nowrap; pointer-events: none }
    #promo-caption.on { opacity: 1; transform: translateX(-50%) translateY(0) }
    #promo-pointer { position: fixed; left: 0; top: 0; width: 24px; height: 24px; padding: 0; background: none; pointer-events: none }
    .promo-ring { position: fixed; z-index: 99999; width: 36px; height: 36px; margin: -18px 0 0 -18px; border-radius: 50%; border: 3px solid #2f5bd3;
      pointer-events: none; animation: promo-ring .5s ease-out forwards }
    @keyframes promo-ring { from { transform: scale(.3); opacity: 1 } to { transform: scale(1.2); opacity: 0 } }
  \`
  const add = () => {
    document.head.append(css)
    const pointer = document.createElement('div')
    pointer.id = 'promo-pointer'
    pointer.popover = 'manual'
    pointer.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 2l16 10-7 1.5L9.5 21z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>'
    document.body.append(pointer)
    const caption = document.createElement('div')
    caption.id = 'promo-caption'
    caption.popover = 'manual'
    document.body.append(caption)
    // Brought to the top of the top layer again (after a <dialog> opened): the last shown is on top.
    window.__promoRaise = () => {
      for (const el of [caption, pointer]) {
        if (el.matches(':popover-open')) el.hidePopover()
        el.showPopover()
      }
    }
    window.__promoRaise()
    addEventListener('mousemove', (e) => (pointer.style.transform = \`translate(\${e.clientX - 4}px, \${e.clientY - 2}px)\`), true)
    addEventListener('mousedown', (e) => {
      const ring = document.createElement('div')
      ring.className = 'promo-ring'
      ring.popover = 'manual'
      ring.style.left = e.clientX + 'px'
      ring.style.top = e.clientY + 'px'
      document.body.append(ring)
      ring.showPopover()
      window.__promoRaise()
      setTimeout(() => ring.remove(), 600)
    }, true)
  }
  if (document.body) add()
  else addEventListener('DOMContentLoaded', add)
})()
`

const out = mkdtempSync(join(tmpdir(), 'pdfrs-promo-'))
execFileSync(process.execPath, [vite, 'build', '--outDir', join(out, 'app'), '--emptyOutDir'], { cwd: root, stdio: 'ignore' })
const server = spawn(process.execPath, [vite, 'preview', '--outDir', join(out, 'app'), '--port', String(port), '--strictPort'], {
  cwd: root,
  stdio: 'ignore',
})

/** The opening and closing title cards' content. */
const title = (tagline, small) =>
  `<div class="row">${icon}<h1>pdfrs</h1></div><p>${tagline}</p><p class="small">${small}</p>`

/**
 * Records `scenario` into `target`: a fresh window with the overlay, the
 * helpers it drives the app with, Chromium's screencast while it runs, and
 * the frames from its `start()` on turned into an MP4.
 */
async function record(browser, files, target, scenario) {
  const frames = mkdtempSync(join(out, 'frames-'))
  const context = await browser.newContext({ viewport: null })
  await context.addInitScript(() => {
    localStorage.setItem('pdfrs.locale', 'en')
    localStorage.setItem('pdfrs.theme', 'light')
    localStorage.setItem('pdfrs.thumbSize', '200')
  })
  await context.addInitScript(OVERLAY)
  const page = await context.newPage()
  await page.goto(home)

  // Chromium's own screencast: frames as painted, at the device pixels
  // (1920x1080), each with its time - Playwright's recordVideo would pad
  // the 1280x720 page instead of drawing it at 1.5x.
  const shots = []
  const cdp = await context.newCDPSession(page)
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    shots.push({ data, time: metadata.timestamp })
    void cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
  })
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 97, maxWidth: size.width, maxHeight: size.height })

  let titleShown = Date.now() / 1000
  const wait = (ms) => page.waitForTimeout(ms * PACE)
  const h = {
    page,
    files,
    wait,
    cards: page.locator('main article'),
    tool: (index) => page.getByRole('navigation', { name: l.tools }).getByRole('button').nth(index),
    /** Marks where the video begins: everything before is cut. */
    start: () => (titleShown = Date.now() / 1000),
    card: (html) =>
      page.evaluate((html) => {
        let el = document.getElementById('promo-card')
        if (!el) {
          el = document.createElement('div')
          el.id = 'promo-card'
          document.body.append(el)
        }
        el.innerHTML = html
        el.style.opacity = '1'
      }, html),
    hideCard: () =>
      page.evaluate(() => {
        const el = document.getElementById('promo-card')
        if (el) el.style.opacity = '0'
        setTimeout(() => el?.remove(), 600)
      }),
    caption: (text) =>
      page.evaluate((text) => {
        const el = document.getElementById('promo-caption')
        if (!el) return
        el.classList.remove('on')
        setTimeout(() => {
          el.textContent = text
          if (text) el.classList.add('on')
          window.__promoRaise?.()
        }, text && el.textContent ? 300 : 0)
      }, text),
    /** Moves the mouse to the middle of `locator` in a smooth glide. */
    glide: async (locator, dx = 0, dy = 0) => {
      const box = await locator.boundingBox()
      await page.mouse.move(box.x + box.width / 2 + dx, box.y + box.height / 2 + dy, steps(18))
    },
    click: async (locator) => {
      await h.glide(locator)
      await wait(150)
      await locator.click()
    },
    /** Opens `paths` with the "Open files" button, then waits for the first thumbnails. */
    open: async (paths) => {
      const chooser = page.waitForEvent('filechooser')
      await h.click(page.getByRole('button', { name: l.open }).first())
      await (await chooser).setFiles(paths)
      await page.waitForFunction(() => {
        const images = [...document.querySelectorAll('main article img')]
        return images.length >= 4 && images.slice(0, 4).every((img) => img.complete && img.naturalWidth > 0)
      })
    },
  }
  await page.mouse.move(640, 400)
  await scenario(h)

  const ended = Date.now() / 1000
  await cdp.send('Page.stopScreencast')
  await context.close()

  // Each frame lasts until the next one; from the first title on (the page
  // loading before it is cut). Then H.264, 30 fps, for YouTube.
  const kept = shots.filter((shot, i) => shot.time >= titleShown - 0.05 || shots[i + 1]?.time > titleShown)
  const list = []
  kept.forEach((shot, i) => {
    const name = `${String(i).padStart(5, '0')}.jpg`
    writeFileSync(join(frames, name), Buffer.from(shot.data, 'base64'))
    const start = Math.max(shot.time, titleShown)
    const end = kept[i + 1]?.time ?? ended
    list.push(`file '${name}'`, `duration ${Math.max(0.001, end - start).toFixed(4)}`)
  })
  list.push(`file '${String(kept.length - 1).padStart(5, '0')}.jpg'`)
  writeFileSync(join(frames, 'list.txt'), `${list.join('\n')}\n`)
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-f', 'concat', '-safe', '0', '-i', join(frames, 'list.txt'),
    '-vf', `scale=${size.width}:${size.height}:flags=lanczos,fps=30`,
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '15', '-tune', 'animation', '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    target,
  ])
  console.log(`promo video written to ${target}`)
}

/** The overview: open, reorder, sign, watermark and numbers, the other tools, protect. */
async function overview(h) {
  const { page, files, wait, cards, tool, start, card, hideCard, caption, glide, click } = h
  // 1. Title.
  await card(title('The PDF editor that runs in your browser', 'Your files never leave your computer'))
  start()
  await wait(3200)
  await hideCard()
  await wait(500)

  // 2. Open a document.
  await caption('Open PDFs and photos — nothing is uploaded')
  const chooser = page.waitForEvent('filechooser')
  await click(page.getByRole('button', { name: l.open }).first())
  await (await chooser).setFiles(files.report)
  await page.waitForFunction(() => {
    const images = [...document.querySelectorAll('main article img')]
    return images.length >= 4 && images.slice(0, 4).every((img) => img.complete && img.naturalWidth > 0)
  })
  await wait(1400)

  // 3. Reorder and rotate.
  await caption('Reorder pages by dragging, rotate, delete')
  const from = (await cards.nth(3).boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 }
  const to = (await cards.nth(1).boundingBox()) ?? from
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 3, steps(18))
  await wait(200)
  await page.mouse.down()
  await page.mouse.move(to.x + 12, to.y + to.height / 3, steps(30))
  await wait(250)
  await page.mouse.up()
  await wait(700)
  const turned = cards.nth(2)
  await glide(turned)
  await wait(300)
  await click(turned.getByRole('button', { name: 'Rotate right' }))
  await wait(1100)

  // 4. Sign.
  await caption('Sign: draw your signature once, place it anywhere')
  await click(cards.nth(1).getByRole('button', { name: /at full size/ }))
  const viewer = page.getByRole('dialog', { name: 'Page preview' })
  await viewer.waitFor()
  await page.evaluate(() => window.__promoRaise?.())
  await wait(500)
  await click(viewer.getByRole('button', { name: 'Sign', exact: true }))
  const pad = viewer.getByLabel('Signature drawing area')
  await pad.waitFor()
  const box = (await pad.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 }
  // Loops along a rising line, like a hand-written name.
  const ink = (t) => ({
    x: box.x + box.width * (0.12 + 0.72 * t) + Math.cos(t * 26) * box.width * 0.035,
    y: box.y + box.height * (0.62 - 0.12 * t) - Math.sin(t * 26) * box.height * 0.2,
  })
  await page.mouse.move(ink(0).x, ink(0).y, steps(12))
  await page.mouse.down()
  for (let i = 1; i <= 70; i++) {
    const { x, y } = ink(i / 70)
    await page.mouse.move(x, y)
    await wait(8)
  }
  await page.mouse.up()
  // And a stroke under it.
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.8, steps(6))
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.74, steps(14))
  await page.mouse.up()
  await wait(300)
  await click(viewer.getByRole('button', { name: 'Use this signature' }))
  await wait(600)
  const stamp = viewer.locator('[data-annotation]').first()
  const s = (await stamp.boundingBox()) ?? box
  await page.mouse.move(s.x + s.width / 2, s.y + s.height / 2, steps(15))
  await page.mouse.down()
  await page.mouse.move(s.x + s.width / 2 + 100, s.y + s.height / 2 + 140, steps(26))
  await page.mouse.up()
  await wait(900)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await wait(500)

  // 5. Watermark and page numbers.
  await caption('Watermarks, page numbers, headers')
  await click(tool(3))
  await wait(500)
  await click(page.getByRole('button', { name: l.applyWatermark }))
  await wait(1300)
  await click(tool(4))
  await wait(500)
  await click(page.locator('aside').getByRole('button', { name: 'Apply', exact: true }))
  await wait(1500)

  // 6. The other tools.
  await caption('Merge, split, booklets, N-up, outline and more')
  for (const index of [5, 6, 7, 8]) {
    await glide(tool(index))
    await wait(380)
  }
  await click(tool(7))
  await wait(1400)

  // 7. Protect.
  await caption('Password protection with AES-256')
  await click(tool(11))
  await wait(400)
  const password = page.getByLabel('Password', { exact: true })
  await click(password)
  await password.pressSequentially('pdfrs-2026', delay(70))
  const repeat = page.getByLabel('Repeat the password')
  await click(repeat)
  await repeat.pressSequentially('pdfrs-2026', delay(70))
  await wait(300)
  await click(page.getByRole('button', { name: 'Create protected copy' }))
  await wait(1700)
  await caption('')

  // 8. Closing title.
  await card(title('Free and open source · No account · No tracking', 'For Chrome, Edge and Firefox'))
  await wait(3500)

}

/**
 * Merging and splitting: two documents merged into one, pages dragged from
 * one to the other, then the merged one split by ranges and every N pages.
 */
async function splitMerge(h) {
  const { page, files, wait, cards, tool, start, card, hideCard, caption, glide, click } = h

  // 1. Title.
  await card(title('Merge and split PDFs', 'Right in your browser · Nothing is uploaded'))
  start()
  await wait(3000)
  await hideCard()
  await wait(500)

  // 2. Two documents at once.
  await caption('Open several PDFs at once')
  await h.open([files.report, files.appendix])
  await wait(1500)

  // 3. Merge them, the appendix last.
  await caption('Merge: pick the documents and their order')
  await click(tool(5))
  const merge = page.getByRole('complementary', { name: 'Merge documents' })
  await merge.waitFor()
  await wait(900)
  const first = merge.locator('[data-merge-id]').first()
  if (!(await first.textContent())?.includes('Annual-report')) {
    await click(merge.getByRole('button', { name: /^Move Annual-report.* up$/ }))
    await wait(600)
  }
  await caption('One click: a new merged document')
  await click(merge.getByRole('button', { name: /^Merge 2 documents/ }))
  await page.waitForFunction(() => document.querySelectorAll('main article img').length >= 6)
  await wait(1800)

  // 4. Pages straight from one document into another.
  await caption('Or drag pages into another document (Alt: a copy)')
  const docs = page.locator('aside li')
  await glide(cards.nth(2))
  await wait(250)
  await click(cards.nth(2).getByRole('checkbox', { name: /^Select/ }))
  await page.keyboard.down('Shift')
  await click(cards.nth(3).getByRole('checkbox', { name: /^Select/ }))
  await page.keyboard.up('Shift')
  await wait(400)
  const from = (await cards.nth(3).boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 }
  const to = (await docs.nth(1).boundingBox()) ?? from
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 3, steps(16))
  await page.mouse.down()
  await page.keyboard.down('Alt') // copied, not moved: the merged document stays whole
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, steps(34))
  await wait(300)
  await page.mouse.up()
  await page.keyboard.up('Alt')
  await wait(1600)
  await page.keyboard.press('Escape') // clears the selection
  await wait(400)

  // 5. Split the merged document: by ranges, then every N pages.
  await caption('Split by page ranges…')
  await click(tool(6))
  const split = page.getByRole('complementary', { name: 'Split document' })
  await split.waitFor()
  await wait(500)
  await click(split.getByRole('radio', { name: 'Ranges' }))
  const ranges = split.getByRole('textbox', { name: 'Page ranges' })
  await click(ranges)
  await ranges.pressSequentially('1-3, 4-6, 7-10', delay(80))
  await wait(1600)
  await caption('…or every N pages: the colours show the parts')
  await click(split.getByRole('radio', { name: 'Every N' }))
  const every = split.getByRole('spinbutton', { name: 'Pages per part' })
  await click(every)
  await every.fill('')
  await every.pressSequentially('4', delay(120))
  await wait(1500)
  await click(split.getByRole('button', { name: /^Split into \d+ documents$/ }))
  await wait(1800)
  await caption('Each part is a new document, ready to download')
  await wait(1800)
  await caption('')

  // 6. Closing title.
  await card(title('Free and open source · No account · No tracking', 'For Chrome, Edge and Firefox'))
  await wait(3200)
}

const SCENARIOS = {
  overview: ['promo-video.mp4', overview],
  'split-merge': ['promo-split-merge.mp4', splitMerge],
}
const chosen = process.argv[2] ? [process.argv[2]] : Object.keys(SCENARIOS)
for (const name of chosen) if (!SCENARIOS[name]) throw new Error(`unknown video: ${name} (${Object.keys(SCENARIOS).join(', ')})`)

const browser = await chromium.launch({
  args: [`--force-device-scale-factor=${scale}`, `--window-size=${viewport.width},${viewport.height}`],
})
try {
  for (let tries = 0; ; tries++) {
    if (await fetch(home).then((response) => response.ok, () => false)) break
    if (tries > 100) throw new Error('the preview server did not start')
    await new Promise((done) => setTimeout(done, 200))
  }

  // The documents on show: the sample annual report and an appendix to merge with it.
  const files = {}
  for (const [key, html, name] of [
    ['report', sampleHtml('en'), l.file],
    ['appendix', appendixHtml('en'), l.appendixFile],
  ]) {
    const printer = await browser.newPage()
    await printer.setContent(html)
    files[key] = join(out, name)
    writeFileSync(files[key], await printer.pdf({ format: 'A4', printBackground: true }))
    await printer.close()
  }

  for (const name of chosen) {
    const [file, scenario] = SCENARIOS[name]
    await record(browser, files, join(root, 'store', file), scenario)
  }
} finally {
  await browser.close()
  server.kill()
  rmSync(out, { recursive: true, force: true })
}
