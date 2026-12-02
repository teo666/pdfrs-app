import { describe, expect, it } from 'vitest'

import {
  centredScrollTop,
  gridHeight,
  INITIAL_CARDS,
  OVERSCAN_ROWS,
  visibleRange,
  type GridGeometry,
} from '@/lib/virtualGrid'

// Four cards per row, rows 210px apart (a 192px card and an 18px gap).
const geometry: GridGeometry = { columns: 4, rowHeight: 210, rowGap: 18 }

describe('virtual page grid', () => {
  it('is as tall as all the rows, without a gap below the last', () => {
    expect(gridHeight(0, geometry)).toBe(0)
    expect(gridHeight(1, geometry)).toBe(192)
    expect(gridHeight(4, geometry)).toBe(192)
    expect(gridHeight(5, geometry)).toBe(2 * 210 - 18)
    expect(gridHeight(10_000, geometry)).toBe(2500 * 210 - 18)
  })

  it('mounts the rows on screen and a few around them', () => {
    // At the top: rows 0-3 visible (840px), plus the overscan below.
    expect(visibleRange(10_000, geometry, { top: 0, height: 840 })).toEqual({
      start: 0,
      end: (4 + OVERSCAN_ROWS + 1) * 4,
      firstRow: 0,
    })
    // Far down: row 1000 at the top of the screen.
    const range = visibleRange(10_000, geometry, { top: 1000 * 210, height: 840 })
    expect(range.firstRow).toBe(1000 - OVERSCAN_ROWS)
    expect(range.start).toBe((1000 - OVERSCAN_ROWS) * 4)
    expect(range.end).toBe((1004 + OVERSCAN_ROWS + 1) * 4)
    // At the bottom: never past the last card.
    const end = visibleRange(10_000, geometry, { top: 2500 * 210, height: 840 })
    expect(end.end).toBe(10_000)
    expect(end.start).toBeLessThan(10_000)
  })

  it('mounts a whole small document, and a first screenful before it is measured', () => {
    expect(visibleRange(12, geometry, { top: 0, height: 840 })).toEqual({
      start: 0,
      end: 12,
      firstRow: 0,
    })
    expect(visibleRange(500, { ...geometry, rowHeight: 0 }, { top: 0, height: 840 })).toEqual({
      start: 0,
      end: INITIAL_CARDS,
      firstRow: 0,
    })
  })

  it('takes a negative top (the grid still below the toolbar) as the first row', () => {
    expect(visibleRange(100, geometry, { top: -150, height: 840 }).start).toBe(0)
  })

  it('centres a card: its row in the middle of the screen', () => {
    // Card 41 is on row 10; the screen is 900px tall.
    expect(centredScrollTop(41, geometry, 900)).toBe(10 * 210 - (900 - 192) / 2)
  })
})
