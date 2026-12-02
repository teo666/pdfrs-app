import { describe, expect, it } from 'vitest'
import type { PageText } from 'pdfrs-editor'

import { textRuns } from '@/lib/textRuns'

/** A page's text as `readPageText` gives it: glyphs of 0.01 × 0.02, lines at `y`. */
function page(lines: { y: number; words: string[] }[]): PageText {
  const glyphs: PageText['glyphs'] = []
  const glyphOf: number[] = []
  let text = ''
  lines.forEach(({ y, words }, line) => {
    if (line > 0) {
      text += '\n'
      glyphOf.push(-1)
    }
    let x = 0.1
    words.forEach((word, w) => {
      if (w > 0) {
        text += ' '
        glyphOf.push(-1)
        x += 0.01
      }
      for (const s of word) {
        glyphOf.push(glyphs.push({ s, x, y, w: 0.01, h: 0.02 }) - 1)
        text += s
        x += 0.01
      }
    })
  })
  return { text, glyphs, glyphOf }
}

describe('textRuns', () => {
  it('one piece per word, each with its box and the separator after it', () => {
    const runs = textRuns(
      page([
        { y: 0.1, words: ['Contratto', 'di'] },
        { y: 0.2, words: ['locazione'] },
      ]),
    )
    expect(runs.map((run) => run.text)).toEqual(['Contratto ', 'di\n', 'locazione'])
    expect(runs.map((run) => run.drawn)).toEqual(['Contratto', 'di', 'locazione'])
    expect(runs[0]).toMatchObject({ x: 0.1, y: 0.1, height: expect.closeTo(0.02) })
    expect(runs[0]!.width).toBeCloseTo(0.09)
    expect(runs[2]).toMatchObject({ x: 0.1, y: 0.2 })
    // Copying it all gives the page's text back.
    expect(runs.map((run) => run.text).join('')).toBe('Contratto di\nlocazione')
  })

  it('cuts a piece where the glyphs change line, even with no break between them', () => {
    const read: PageText = {
      text: 'ab',
      glyphs: [
        { s: 'a', x: 0.1, y: 0.1, w: 0.01, h: 0.02 },
        { s: 'b', x: 0.1, y: 0.3, w: 0.01, h: 0.02 },
      ],
      glyphOf: [0, 1],
    }
    expect(textRuns(read).map((run) => [run.text, run.y])).toEqual([
      ['a', 0.1],
      ['b', 0.3],
    ])
  })

  it('a page without text has no pieces', () => {
    expect(textRuns({ text: '', glyphs: [], glyphOf: [] })).toEqual([])
  })
})
