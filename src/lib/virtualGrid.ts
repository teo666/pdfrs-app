/**
 * The arithmetic of the page grid's virtual scrolling (PageGrid.vue): which
 * cards to mount for the part of the grid on screen. Every card has the same
 * height (the thumbnail sits in a square), so the grid is rows of a fixed
 * height and a scroll position maps straight to a range of rows.
 */

export interface GridGeometry {
  /** Cards per row. */
  columns: number
  /** Height of a row: a card's height plus the gap below it, in CSS pixels. */
  rowHeight: number
  /** The gap between rows: the last row has none below it. */
  rowGap: number
}

export interface Viewport {
  /** Where the visible part starts, from the top of the grid's first row, in CSS pixels (may be negative). */
  top: number
  /** Height of the visible part. */
  height: number
}

export interface GridRange {
  /** First card to mount (index into the pages). */
  start: number
  /** One past the last card to mount. */
  end: number
  /** Row of `start`: what the mounted cards are shifted down by. */
  firstRow: number
}

/** Rows mounted above and below the visible ones, so a scroll finds cards ready. */
export const OVERSCAN_ROWS = 3

/** Cards mounted before the grid has been measured: a screenful or two. */
export const INITIAL_CARDS = 60

/** Total height of `count` cards in rows, without the grid's own padding. */
export function gridHeight(count: number, geometry: GridGeometry): number {
  const rows = Math.ceil(count / Math.max(1, geometry.columns))
  return rows === 0 ? 0 : rows * geometry.rowHeight - geometry.rowGap
}

/** The cards to mount for `viewport`, with OVERSCAN_ROWS more on each side. */
export function visibleRange(
  count: number,
  geometry: GridGeometry,
  viewport: Viewport,
  overscan = OVERSCAN_ROWS,
): GridRange {
  const columns = Math.max(1, geometry.columns)
  const rows = Math.ceil(count / columns)
  if (rows === 0 || geometry.rowHeight <= 0)
    return { start: 0, end: Math.min(count, INITIAL_CARDS), firstRow: 0 }
  const firstVisible = Math.floor(viewport.top / geometry.rowHeight)
  const lastVisible = Math.floor((viewport.top + viewport.height) / geometry.rowHeight)
  const firstRow = Math.min(rows - 1, Math.max(0, firstVisible - overscan))
  const lastRow = Math.min(rows - 1, Math.max(firstRow, lastVisible + overscan))
  return { start: firstRow * columns, end: Math.min(count, (lastRow + 1) * columns), firstRow }
}

/**
 * Where to scroll (from the top of the grid's first row) so that the card at
 * `index` sits in the middle of a viewport `height` tall.
 */
export function centredScrollTop(index: number, geometry: GridGeometry, height: number): number {
  const row = Math.floor(index / Math.max(1, geometry.columns))
  return row * geometry.rowHeight - (height - (geometry.rowHeight - geometry.rowGap)) / 2
}
