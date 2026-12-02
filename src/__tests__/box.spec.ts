import { describe, expect, it } from 'vitest'

import {
  knobAngleOffset,
  knobPlacement,
  moveRect,
  pointOnPage,
  resizeBox,
  resizeCrop,
  type PageBox,
} from '@/lib/box'

const page = { width: 600, height: 800 }
const close = (a: { x: number; y: number }, b: { x: number; y: number }) => {
  expect(a.x).toBeCloseTo(b.x, 6)
  expect(a.y).toBeCloseTo(b.y, 6)
}

describe('resizeBox', () => {
  it('upright: only the size changes, the top-left corner stays', () => {
    const box: PageBox = { x: 0.1, y: 0.2, width: 0.3, height: 0.1, rotation: 0 }
    expect(resizeBox(box, 'stretch-x', { x: 60, y: 0 }, page)).toMatchObject({
      x: 0.1,
      y: 0.2,
      height: 0.1,
    })
    expect(resizeBox(box, 'stretch-x', { x: 60, y: 0 }, page).width).toBeCloseTo(0.4)
    expect(resizeBox(box, 'stretch-y', { x: 0, y: 80 }, page).height).toBeCloseTo(0.2)
    const bigger = resizeBox(box, 'resize', { x: 90, y: 0 }, page)
    expect(bigger.width).toBeCloseTo(0.45)
    expect(bigger.height).toBeCloseTo(0.15) // same proportions
  })

  for (const rotation of [30, 90, -45, 180]) {
    it(`turned ${rotation}°: the side opposite the handle stays put on the page`, () => {
      const box: PageBox = { x: 0.3, y: 0.4, width: 0.3, height: 0.1, rotation }
      const w = box.width * page.width
      const h = box.height * page.height

      // Right handle: the left side (both its corners) doesn't move.
      const wider = resizeBox(box, 'stretch-x', { x: 50, y: 0 }, page)
      close(pointOnPage(wider, page, { x: 0, y: 0 }), pointOnPage(box, page, { x: 0, y: 0 }))
      close(pointOnPage(wider, page, { x: 0, y: h }), pointOnPage(box, page, { x: 0, y: h }))
      expect(wider.height).toBeCloseTo(box.height)

      // Bottom handle: the top side doesn't move.
      const taller = resizeBox(box, 'stretch-y', { x: 0, y: 40 }, page)
      close(pointOnPage(taller, page, { x: 0, y: 0 }), pointOnPage(box, page, { x: 0, y: 0 }))
      close(pointOnPage(taller, page, { x: w, y: 0 }), pointOnPage(box, page, { x: w, y: 0 }))
      expect(taller.width).toBeCloseTo(box.width)

      // Corner: the opposite corner doesn't move, proportions kept.
      const bigger = resizeBox(box, 'resize', { x: 60, y: 0 }, page)
      close(pointOnPage(bigger, page, { x: 0, y: 0 }), pointOnPage(box, page, { x: 0, y: 0 }))
      expect((bigger.height * page.height) / (bigger.width * page.width)).toBeCloseTo(h / w)
    })
  }

  it('never shrinks below the minimum size', () => {
    const box: PageBox = { x: 0.1, y: 0.1, width: 0.3, height: 0.1, rotation: 0 }
    expect(resizeBox(box, 'stretch-x', { x: -1000, y: 0 }, page).width).toBeCloseTo(0.03)
    expect(resizeBox(box, 'stretch-y', { x: 0, y: -1000 }, page).height).toBeCloseTo(0.01)
  })

  it('with Shift, keeps the centre and grows on both sides', () => {
    for (const rotation of [0, 35, 90]) {
      const box: PageBox = { x: 0.3, y: 0.4, width: 0.3, height: 0.1, rotation }
      const w = box.width * page.width
      const h = box.height * page.height
      const centre = pointOnPage(box, page, { x: w / 2, y: h / 2 })

      const wider = resizeBox(box, 'stretch-x', { x: 30, y: 0 }, page, true)
      expect(wider.width * page.width).toBeCloseTo(w + 60) // both sides moved 30
      close(pointOnPage(wider, page, { x: (wider.width * page.width) / 2, y: h / 2 }), centre)

      const taller = resizeBox(box, 'stretch-y', { x: 0, y: 20 }, page, true)
      expect(taller.height * page.height).toBeCloseTo(h + 40)
      close(pointOnPage(taller, page, { x: w / 2, y: (taller.height * page.height) / 2 }), centre)

      const bigger = resizeBox(box, 'resize', { x: 30, y: 0 }, page, true)
      const bw = bigger.width * page.width
      const bh = bigger.height * page.height
      expect(bw).toBeCloseTo(w + 60)
      expect(bh / bw).toBeCloseTo(h / w)
      close(pointOnPage(bigger, page, { x: bw / 2, y: bh / 2 }), centre)
    }
  })
})

describe('knobPlacement', () => {
  it('above a box as a rule, below one at the top of the page, inside a tall one', () => {
    expect(knobPlacement({ y: 0.4, height: 0.1 })).toBe('above')
    expect(knobPlacement({ y: 0.12, height: 0.1 })).toBe('above')
    expect(knobPlacement({ y: 0.05, height: 0.1 })).toBe('below')
    expect(knobPlacement({ y: 0, height: 0.2 })).toBe('below')
    expect(knobPlacement({ y: 0.3, height: 0.6 })).toBe('inside')
    // A tall box at the top still has room for it inside.
    expect(knobPlacement({ y: 0, height: 0.8 })).toBe('inside')
  })

  it('a knob below the centre turns the other way', () => {
    expect(knobAngleOffset('above')).toBe(90)
    expect(knobAngleOffset('inside')).toBe(90)
    expect(knobAngleOffset('below')).toBe(-90)
  })
})

describe('resizeCrop', () => {
  const whole = { x: 0, y: 0, width: 1, height: 1 }
  /** The same numbers, give or take rounding. */
  const near = (values: Record<string, number>) =>
    Object.fromEntries(
      Object.entries(values).map(([key, value]) => [key, expect.closeTo(value, 6)]),
    )

  it('a side moves only its own edge, the opposite one stays', () => {
    expect(resizeCrop(whole, 'w', { x: 60, y: 999 }, page)).toMatchObject(
      near({ x: 0.1, y: 0, width: 0.9, height: 1 }),
    )
    expect(resizeCrop(whole, 'n', { x: 999, y: 80 }, page)).toMatchObject(
      near({ x: 0, y: 0.1, width: 1, height: 0.9 }),
    )
    expect(resizeCrop(whole, 'e', { x: -60, y: 0 }, page)).toMatchObject(near({ x: 0, width: 0.9 }))
    expect(resizeCrop(whole, 's', { x: 0, y: -80 }, page)).toMatchObject(
      near({ y: 0, height: 0.9 }),
    )
  })

  it('a corner moves two edges, freely (no proportions kept)', () => {
    expect(resizeCrop(whole, 'nw', { x: 60, y: 160 }, page)).toMatchObject(
      near({
        x: 0.1,
        y: 0.2,
        width: 0.9,
        height: 0.8,
      }),
    )
    expect(resizeCrop(whole, 'se', { x: -120, y: -80 }, page)).toMatchObject(
      near({
        x: 0,
        y: 0,
        width: 0.8,
        height: 0.9,
      }),
    )
  })

  it('stays inside the page and never gets too small', () => {
    const box = { x: 0.2, y: 0.2, width: 0.5, height: 0.5 }
    expect(resizeCrop(box, 'w', { x: -600, y: 0 }, page)).toMatchObject(near({ x: 0, width: 0.7 }))
    expect(resizeCrop(box, 'e', { x: 600, y: 0 }, page)).toMatchObject(near({ x: 0.2, width: 0.8 }))
    const tiny = resizeCrop(box, 'se', { x: -600, y: -800 }, page)
    expect(tiny.width).toBeGreaterThan(0.02)
    expect(tiny.height).toBeGreaterThan(0.005)
  })

  it('moves the whole box, up to the edges', () => {
    const box = { x: 0.2, y: 0.2, width: 0.5, height: 0.5 }
    expect(moveRect(box, { x: 0.1, y: -0.1 })).toMatchObject(
      near({ x: 0.3, y: 0.1, width: 0.5, height: 0.5 }),
    )
    expect(moveRect(box, { x: 1, y: -1 })).toMatchObject(near({ x: 0.5, y: 0 }))
  })
})
