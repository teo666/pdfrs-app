import { watch } from 'vue'
import type { DocumentId, PageId } from 'pdfrs-editor'

import type { DocumentInternals, DocumentState, EditorContext } from './types'

/** Visible pages further apart than this get separate render batches instead of one range covering everything in between. */
const MAX_BATCH_GAP = 4

/**
 * The thumbnails of the pages: asked for by the cards on screen, rendered
 * in batches, and the rest of every document behind the scenes. Thrown
 * away when the baseline or the thumbnail size changes.
 */
export function createPreviews(ctx: EditorContext) {
  const { internals, documents, activeId, draggingPages, stateOf, report, urlFor } = ctx
  const { previewScale } = ctx.prefs

  // A new scale: the thumbnails on show are thrown away, and the cards on
  // screen ask again (renders at the old scale stay cached in the model).
  watch(previewScale, () => {
    for (const state of documents.value) {
      const inner = internals.get(state.id)
      if (inner) dropPreviews(state, inner)
    }
  })

  /**
   * Throws away the thumbnails on show (new baseline, or new scale). The
   * cards on screen notice their picture is gone and ask again - except
   * those whose picture was still on its way: theirs was missing before and
   * after, so they'd never ask. Those are asked for here.
   */
  function dropPreviews(state: DocumentState, inner: DocumentInternals) {
    const waiting = [...inner.requested, ...inner.inFlight]
    inner.requested.clear()
    inner.inFlight.clear()
    inner.failed.clear()
    state.previews = {}
    state.previewCount = 0
    inner.backgroundCursor = 0
    for (const page of waiting) requestPreview(state.id, page)
    scheduleBackground()
  }

  /**
   * Asks for a page's thumbnail. Called by each card as it scrolls into
   * view; requests are collected for a frame and rendered in batches, so a
   * screenful of cards becomes a few `getPreviews` range calls (which spread
   * the work over the worker pool) instead of one call per card.
   */
  function requestPreview(id: DocumentId, page: PageId) {
    const state = stateOf(id)
    const inner = internals.get(id)
    if (!state || !inner || state.previews[page] || inner.inFlight.has(page)) return
    inner.requested.add(page)
    if (inner.flushScheduled) return
    inner.flushScheduled = true
    requestAnimationFrame(() => {
      inner.flushScheduled = false
      void flushPreviews(id)
    })
  }

  async function flushPreviews(id: DocumentId) {
    const inner = internals.get(id)
    if (!inner || inner.requested.size === 0) return
    const pages = [...inner.requested]
    inner.requested.clear()
    foreground += 1
    try {
      await renderPreviews(id, pages)
    } finally {
      foreground -= 1
    }
  }

  // --- Background rendering ----------------------------------------------
  //
  // Cards only ask for their thumbnail when they scroll into view. In the
  // gaps, the rest of the pages are rendered too - the active document's
  // first, then the others' - so scrolling finds them ready and the sidebar
  // can show each document's progress. All of it runs on the workers; the
  // main thread only hands out the work.
  //
  // The worker pool takes jobs first come, first served, so this goes a few
  // pages at a time and only when nothing on screen is waiting: a card that
  // scrolls into view waits for one small chunk at most, never for the
  // whole document.

  /** Pages per background chunk: about one per worker of the pool. */
  const BACKGROUND_CHUNK = 8
  /** Renders for the cards on screen being collected or under way. */
  let foreground = 0
  let backgroundScheduled = false
  let backgroundRunning = false

  /** Runs `task` once the browser has a moment (or soon, where it can't say). */
  function whenIdle(task: () => void) {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(task, { timeout: 500 })
    else setTimeout(task, 50)
  }

  /** Makes sure a background pass will run: after any change that leaves pages without a thumbnail. */
  function scheduleBackground() {
    if (backgroundScheduled || backgroundRunning) return
    backgroundScheduled = true
    whenIdle(() => {
      backgroundScheduled = false
      void renderInBackground()
    })
  }

  /** The next pages to render behind the scenes: the active document's first. */
  function nextBackgroundChunk(): { id: DocumentId; pages: PageId[] } | null {
    const ordered = [...documents.value].sort(
      (a, b) => Number(b.id === activeId.value) - Number(a.id === activeId.value),
    )
    for (const state of ordered) {
      const inner = internals.get(state.id)
      if (!inner) continue
      // From the cursor on: the pages before it are done, and stay done
      // until the cursor goes back to 0 (another size, other pages).
      const all = state.pages
      let index = inner.backgroundCursor
      while (
        index < all.length &&
        (state.previews[all[index]!.id] || inner.failed.has(all[index]!.id))
      )
        index++
      inner.backgroundCursor = index
      const pages: PageId[] = []
      for (; index < all.length && pages.length < BACKGROUND_CHUNK; index++) {
        const page = all[index]!
        if (
          !state.previews[page.id] &&
          !inner.inFlight.has(page.id) &&
          !inner.requested.has(page.id) &&
          !inner.failed.has(page.id)
        ) {
          pages.push(page.id)
        }
      }
      if (pages.length) return { id: state.id, pages }
    }
    return null
  }

  async function renderInBackground() {
    // Nothing changes under a drag: picked up again when it ends (see the watch below).
    if (backgroundRunning || draggingPages.value) return
    // The cards on screen go first: try again once they're done.
    const waiting = [...internals.values()].some((inner) => inner.requested.size > 0)
    if (foreground > 0 || waiting) return scheduleBackground()
    const chunk = nextBackgroundChunk()
    if (!chunk) return
    backgroundRunning = true
    try {
      await renderPreviews(chunk.id, chunk.pages)
    } finally {
      backgroundRunning = false
    }
    scheduleBackground()
  }

  watch(draggingPages, (dragging) => {
    if (!dragging) scheduleBackground()
  })

  /**
   * Thumbnails rendered so far for a document, at the current size, against
   * its page count. Starts again from nothing when the size changes (the
   * thumbnails are rendered anew, at the new resolution) or a commit
   * replaces the pages.
   */
  function renderProgress(id: DocumentId): { done: number; total: number } {
    const state = stateOf(id)
    if (!state) return { done: 0, total: 0 }
    return { done: state.previewCount, total: state.pages.length }
  }

  /** Renders `pages` of a document at the current scale, in range batches. */
  async function renderPreviews(id: DocumentId, pages: PageId[]) {
    const state = stateOf(id)
    const inner = internals.get(id)
    if (!state || !inner) return

    const order = inner.doc.pages().map((p) => p.id)
    const positionOf = new Map(order.map((page, index) => [page, index + 1]))
    const positions = pages
      .map((page) => positionOf.get(page) ?? 0)
      .filter((position) => position > 0)
      .sort((a, b) => a - b)

    const batches: { start: number; end: number }[] = []
    for (const position of positions) {
      const last = batches[batches.length - 1]
      if (last && position - last.end <= MAX_BATCH_GAP) last.end = position
      else batches.push({ start: position, end: position })
    }

    const baseline = inner.baseline
    const scale = previewScale.value
    // A commit or undo may replace the baseline while a batch renders, or
    // the slider change the scale: its pictures are then out of date.
    const current = () => inner.baseline === baseline && previewScale.value === scale
    await Promise.all(
      batches.map(async (range) => {
        const pages = order.slice(range.start - 1, range.end)
        pages.forEach((page) => inner.inFlight.add(page))
        try {
          await inner.doc.getPreviews(scale, {
            range,
            onPreview: (preview) => {
              if (!current() || !internals.has(id)) return
              if (!state.previews[preview.id]) state.previewCount += 1
              state.previews[preview.id] = urlFor(inner, preview.png)
            },
          })
        } catch (err) {
          if (current()) {
            report(err)
            // Not tried again behind the scenes (a card on screen still may).
            for (const page of pages) if (!state.previews[page]) inner.failed.add(page)
          }
        } finally {
          if (current()) pages.forEach((page) => inner.inFlight.delete(page))
        }
      }),
    )
  }

  return { dropPreviews, scheduleBackground, requestPreview, renderProgress }
}
