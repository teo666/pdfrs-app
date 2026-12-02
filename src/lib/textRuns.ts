import type { PageText } from 'pdfrs-editor'

/**
 * A piece of a page's text drawn in one go on one line - a word, or a few
 * glyphs set together - with the box around its glyphs (fractions of the
 * page as shown). `text` ends with what separates it from the next piece
 * (a space, a line break), so copying a selection across pieces gives back
 * the text as `PageText.text` has it.
 */
export interface TextRun {
  text: string
  /** The part of `text` its glyphs draw: without the separator at the end. */
  drawn: string
  x: number
  y: number
  width: number
  height: number
}

/**
 * The page's text cut where `readPageText` put a space or a line break
 * between glyphs, and where the glyphs change line: each piece then sits
 * in one box, which a transparent span can cover for selecting it.
 */
export function textRuns(read: PageText): TextRun[] {
  const runs: TextRun[] = []
  let current: { text: string; x0: number; y0: number; x1: number; y1: number } | null = null
  const close = (separator = '') => {
    if (!current) {
      // A separator with no piece before it: it goes with the last one.
      const last = runs[runs.length - 1]
      if (last) last.text += separator
      return
    }
    runs.push({
      text: current.text + separator,
      drawn: current.text,
      x: current.x0,
      y: current.y0,
      width: current.x1 - current.x0,
      height: current.y1 - current.y0,
    })
    current = null
  }
  for (let i = 0; i < read.text.length; i++) {
    const char = read.text[i]!
    const index = read.glyphOf[i] ?? -1
    const glyph = index >= 0 ? read.glyphs[index] : undefined
    if (!glyph) {
      close(char)
      continue
    }
    if (current) {
      const middle = (current.y0 + current.y1) / 2
      const line = Math.max(current.y1 - current.y0, glyph.h)
      if (Math.abs(middle - (glyph.y + glyph.h / 2)) >= line / 2) close()
    }
    if (!current) {
      current = { text: '', x0: glyph.x, y0: glyph.y, x1: glyph.x + glyph.w, y1: glyph.y + glyph.h }
    } else {
      current.x0 = Math.min(current.x0, glyph.x)
      current.y0 = Math.min(current.y0, glyph.y)
      current.x1 = Math.max(current.x1, glyph.x + glyph.w)
      current.y1 = Math.max(current.y1, glyph.y + glyph.h)
    }
    current.text += char
  }
  close()
  return runs.filter((run) => run.drawn.length > 0 && run.width > 0 && run.height > 0)
}
