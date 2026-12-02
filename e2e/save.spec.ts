import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import { permissionsOf, restrictedPdf } from './big-pdf'
import { expect, test, type Page } from './fixtures'

// "Salva", "Salva come…" and "Apri con", through the File System Access API.
// Playwright can't drive the native pickers, so the page gets a fake file
// system before the app starts: files by name, handles that read and write
// them, pickers answered from the test, and a launch queue.
test.use({ fileSystemAccess: true })

const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url))

/** What the fake file system keeps in the page. */
interface FakeFs {
  files: Map<string, Uint8Array>
  /** "granted" or "denied": what a permission request answers. */
  permission: PermissionState
  /** The names the next "open" picker returns (nothing: cancelled). */
  openNext: string[]
  /** The name the next "save" picker returns (null: the suggested one). */
  saveAs: string | null
  /** The names the "save" picker suggested. */
  suggested: string[]
  launch(names: string[]): void
}

function installFakeFileSystem() {
  const fs = {
    files: new Map<string, Uint8Array>(),
    permission: 'granted',
    openNext: [] as string[],
    saveAs: null as string | null,
    suggested: [] as string[],
    consumer: null as ((params: unknown) => void) | null,
    launch(names: string[]) {
      fs.consumer?.({ files: names.map((name) => new Handle(name)) })
    },
  }
  class Handle {
    kind = 'file'
    name: string
    constructor(name: string) {
      this.name = name
    }
    async getFile() {
      const bytes = fs.files.get(this.name)
      if (!bytes) throw new DOMException(this.name, 'NotFoundError')
      return new File([bytes], this.name)
    }
    async createWritable() {
      const parts: Uint8Array[] = []
      const name = this.name
      return {
        async write(data: Uint8Array) {
          parts.push(new Uint8Array(data))
        },
        async close() {
          const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
          let at = 0
          for (const part of parts) {
            out.set(part, at)
            at += part.length
          }
          fs.files.set(name, out)
        },
        async abort() {},
      }
    }
    async queryPermission() {
      return fs.permission === 'granted' ? 'granted' : 'prompt'
    }
    async requestPermission() {
      return fs.permission
    }
    async isSameEntry(other: { name?: string }) {
      return other?.name === this.name
    }
  }
  const win = window as unknown as Record<string, unknown>
  win.showOpenFilePicker = async () => {
    const names = fs.openNext
    fs.openNext = []
    if (names.length === 0) throw new DOMException('cancelled', 'AbortError')
    return names.map((name) => new Handle(name))
  }
  win.showSaveFilePicker = async (options: { suggestedName?: string }) => {
    fs.suggested.push(options?.suggestedName ?? '')
    const name = fs.saveAs ?? options?.suggestedName
    if (!name) throw new DOMException('cancelled', 'AbortError')
    return new Handle(name)
  }
  Object.defineProperty(window, 'launchQueue', {
    configurable: true,
    value: { setConsumer: (consumer: (params: unknown) => void) => (fs.consumer = consumer) },
  })
  win.__fs = fs
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(installFakeFileSystem)
})

/** Puts a file in the fake file system. */
async function putFile(page: Page, name: string, bytes: Buffer) {
  await page.evaluate(
    ([name, base64]) => {
      const raw = atob(base64)
      const bytes = Uint8Array.from(raw, (char) => char.charCodeAt(0))
      ;(window as unknown as { __fs: FakeFs }).__fs.files.set(name, bytes)
    },
    [name, bytes.toString('base64')] as const,
  )
}

/** A file of the fake file system, as the app wrote it. */
async function readBack(page: Page, name: string): Promise<Buffer> {
  const base64 = await page.evaluate((name) => {
    const bytes = (window as unknown as { __fs: FakeFs }).__fs.files.get(name)
    if (!bytes) return null
    let raw = ''
    for (const byte of bytes) raw += String.fromCharCode(byte)
    return btoa(raw)
  }, name)
  if (base64 === null) throw new Error(`${name} was never written`)
  return Buffer.from(base64, 'base64')
}

/** The names the "save" picker was asked to suggest, so far. */
const suggested = (page: Page) =>
  page.evaluate(() => (window as unknown as { __fs: FakeFs }).__fs.suggested)

const cards = (page: Page) => page.locator('main article')

/** Opens files of the fake file system with "Apri file", as the native picker would hand them over. */
async function openFromPicker(page: Page, ...names: string[]) {
  await page.evaluate((names) => {
    ;(window as unknown as { __fs: FakeFs }).__fs.openNext = names
  }, names)
  await page.getByRole('button', { name: 'Apri file' }).first().click()
}

async function rotateFirst(page: Page) {
  const first = cards(page).nth(0)
  await first.hover()
  await first.getByRole('button', { name: 'Ruota a destra' }).click()
  await expect(first.getByText('90°')).toBeVisible()
}

const notice = (page: Page) => page.getByRole('status')

test('⌘S saves to the file it was opened from, with the edits, and it is saved again', async ({
  page,
}) => {
  await page.goto('/')
  await putFile(page, 'quattro.pdf', await readFile(fixture('four_pages.pdf')))
  await openFromPicker(page, 'quattro.pdf')
  await expect(cards(page)).toHaveCount(4)
  // With the API, "Salva" and "Salva come…" take the place of "Scarica".
  await expect(page.getByRole('button', { name: 'Salva', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Salva come…' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Scarica' })).toHaveCount(0)
  await expect(page.getByText('non salvato')).toBeHidden()

  await rotateFirst(page)
  await expect(page.getByText('non salvato')).toBeVisible()
  await expect(
    page.getByRole('img', { name: 'Modifiche non applicate · Non salvato' }),
  ).toBeVisible()

  await page.keyboard.press('ControlOrMeta+s')
  await expect(notice(page)).toContainText('Salvato in «quattro.pdf»')
  await expect(page.getByText('non salvato')).toBeHidden()
  // Saved, not applied: the rotation is still pending.
  await expect(page.getByText('modifiche non applicate')).toBeVisible()
  const saved = await readBack(page, 'quattro.pdf')
  expect(saved.subarray(0, 5).toString()).toBe('%PDF-')
  expect(saved.toString('latin1')).toMatch(/\/Rotate\s+90/)

  // Undo goes back before the save: unsaved again.
  await page.keyboard.press('ControlOrMeta+z')
  await expect(page.getByText('non salvato')).toBeVisible()
})

test('a document the app made asks where to save it, then keeps that file', async ({ page }) => {
  await page.goto('/')
  await putFile(page, 'a.pdf', await readFile(fixture('two_pages.pdf')))
  await putFile(page, 'b.pdf', await readFile(fixture('four_pages.pdf')))
  await openFromPicker(page, 'a.pdf', 'b.pdf')
  await expect(page.locator('aside li')).toHaveCount(2)

  await page
    .getByRole('navigation', { name: 'Strumenti' })
    .getByRole('button', { name: 'Unisci' })
    .click()
  await page
    .getByRole('complementary', { name: 'Unisci documenti' })
    .getByRole('button', { name: 'Unisci 2 documenti (6 pagine)' })
    .click()
  await expect(page.getByRole('heading', { name: 'Unione di 2 documenti.pdf' })).toBeVisible()
  await expect(page.getByText('non salvato')).toBeVisible()

  await page.keyboard.press('ControlOrMeta+s')
  await expect(notice(page)).toContainText('Salvato in «Unione di 2 documenti.pdf»')
  expect(await suggested(page)).toEqual(['Unione di 2 documenti.pdf'])
  await expect(page.getByText('non salvato')).toBeHidden()

  // "Salva come…" to another name: the document takes it, and "Salva" writes there.
  await page.evaluate(() => ((window as unknown as { __fs: FakeFs }).__fs.saveAs = 'tutto.pdf'))
  await page.getByRole('button', { name: 'Salva come…' }).click()
  await expect(page.getByRole('heading', { name: 'tutto.pdf' })).toBeVisible()
  const before = await readBack(page, 'tutto.pdf')
  await rotateFirst(page)
  await expect(page.getByText('non salvato')).toBeVisible()
  await page.getByRole('button', { name: 'Salva', exact: true }).click()
  await expect(page.getByText('non salvato')).toBeHidden()
  expect(await suggested(page)).toHaveLength(2)
  // Written again, with the rotation this time.
  expect((await readBack(page, 'tutto.pdf')).equals(before)).toBe(false)
})

test('a file with restrictions is saved with them, still encrypted', async ({ page }) => {
  await page.goto('/')
  await putFile(page, 'limitato.pdf', await restrictedPdf())
  await openFromPicker(page, 'limitato.pdf')
  await expect(cards(page)).toHaveCount(4)
  await rotateFirst(page)
  await page.keyboard.press('ControlOrMeta+s')
  await expect(notice(page)).toContainText('Salvato in «limitato.pdf»')
  const saved = await readBack(page, 'limitato.pdf')
  expect(saved.toString('latin1')).toContain('/Encrypt')
  expect((await permissionsOf(saved))?.print).toBe(false)
})

test('a file it may not write to: a warning, and "Salva come…" from it', async ({ page }) => {
  await page.goto('/')
  await putFile(page, 'sola-lettura.pdf', await readFile(fixture('two_pages.pdf')))
  await openFromPicker(page, 'sola-lettura.pdf')
  await expect(cards(page)).toHaveCount(2)
  await rotateFirst(page)
  await page.evaluate(() => ((window as unknown as { __fs: FakeFs }).__fs.permission = 'denied'))
  const before = await readBack(page, 'sola-lettura.pdf')

  await page.keyboard.press('ControlOrMeta+s')
  await expect(notice(page)).toContainText('Impossibile scrivere su «sola-lettura.pdf»')
  expect(await readBack(page, 'sola-lettura.pdf')).toEqual(before)
  await expect(page.getByText('non salvato')).toBeVisible()

  await page.evaluate(() => ((window as unknown as { __fs: FakeFs }).__fs.saveAs = 'copia.pdf'))
  await notice(page).getByRole('button', { name: 'Salva come…' }).click()
  await expect(page.getByRole('heading', { name: 'copia.pdf' })).toBeVisible()
  await expect(page.getByText('non salvato')).toBeHidden()
})

test('closing the tab with unsaved changes asks first', async ({ page }) => {
  await page.goto('/')
  await putFile(page, 'quattro.pdf', await readFile(fixture('four_pages.pdf')))
  await openFromPicker(page, 'quattro.pdf')
  await expect(cards(page)).toHaveCount(4)
  await rotateFirst(page)

  const dialog = new Promise<string>((resolve) =>
    page.once('dialog', (shown) => {
      resolve(shown.type())
      void shown.accept()
    }),
  )
  await page.close({ runBeforeUnload: true })
  expect(await dialog).toBe('beforeunload')
})

test('"Apri con": the files the app is launched with open, once', async ({ page }) => {
  await page.goto('/')
  await putFile(page, 'quattro.pdf', await readFile(fixture('four_pages.pdf')))
  await putFile(page, 'due.pdf', await readFile(fixture('two_pages.pdf')))
  await page.evaluate(() => (window as unknown as { __fs: FakeFs }).__fs.launch(['quattro.pdf']))
  await expect(page.getByRole('heading', { name: 'quattro.pdf' })).toBeVisible()
  await expect(cards(page)).toHaveCount(4)

  // Another file opened the same way lands in this window; one already open is picked again.
  await page.evaluate(() => (window as unknown as { __fs: FakeFs }).__fs.launch(['due.pdf']))
  await expect(page.locator('aside li')).toHaveCount(2)
  await expect(page.getByRole('heading', { name: 'quattro.pdf' })).toBeVisible()
  await page
    .locator('aside li')
    .filter({ hasText: /^due\.pdf/ })
    .locator('button[aria-current]')
    .click()
  await expect(page.getByRole('heading', { name: 'due.pdf' })).toBeVisible()
  await page.evaluate(() => (window as unknown as { __fs: FakeFs }).__fs.launch(['quattro.pdf']))
  await expect(page.getByRole('heading', { name: 'quattro.pdf' })).toBeVisible()
  await expect(page.locator('aside li')).toHaveCount(2)

  // And "Salva" writes back to it.
  await rotateFirst(page)
  await page.keyboard.press('ControlOrMeta+s')
  await expect(notice(page)).toContainText('Salvato in «quattro.pdf»')
})
