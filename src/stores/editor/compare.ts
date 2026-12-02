import { ref, watch } from 'vue'
import { compareDocuments, diffPages, type DocumentId } from 'pdfrs-editor'

import type { CompareState, EditorContext } from './types'

/** Scale the changed areas are found at: one pixel a point. */
const DIFF_SCALE = 1

/**
 * Comparing two open documents: the active one and another, as they were
 * last applied (their baselines - pending edits aside, which the view
 * says). Their pages are lined up (same, changed, added, removed); where a
 * changed pair differs is worked out only for the pairs scrolled into view.
 * The comparison stops when either document is closed or another one is
 * picked, and runs again when either changes.
 */
export function createCompare(ctx: EditorContext) {
  const { internals, documents, activeId, stateOf, report } = ctx

  const compare = ref<CompareState | null>(null)

  /** Compares the active document with `right`; the view takes the grid's place. */
  async function startCompare(right: DocumentId) {
    const left = activeId.value
    const a = left === null ? undefined : internals.get(left)
    const b = internals.get(right)
    if (left === null || !a || !b || left === right) return
    if (a.doc.isLocked() || b.doc.isLocked()) return
    const state: CompareState = {
      left,
      right,
      pairs: null,
      progress: { done: 0, total: 0 },
      current: -1,
      diffs: {},
      pending: a.doc.hasPendingChanges() || b.doc.hasPendingChanges(),
    }
    compare.value = state
    // The reactive copy, so that progress shows as it goes.
    const mine = compare.value
    try {
      const pairs = await compareDocuments(a.doc, b.doc, {
        onProgress: (done, total) => {
          if (compare.value === mine) mine.progress = { done, total }
        },
      })
      if (compare.value !== mine) return
      mine.pairs = pairs
      mine.progress = null
    } catch (err) {
      if (compare.value === mine) {
        compare.value = null
        report(err)
      }
    }
  }

  function stopCompare() {
    compare.value = null
  }

  /** Works out where pair `index` differs, once: called as its row scrolls into view. */
  async function loadCompareDiff(index: number) {
    const mine = compare.value
    const pair = mine?.pairs?.[index]
    if (!mine || !pair || pair.status !== 'changed' || mine.diffs[index] !== undefined) return
    const a = internals.get(mine.left)
    const b = internals.get(mine.right)
    if (!a || !b || pair.left === undefined || pair.right === undefined) return
    mine.diffs[index] = 'loading'
    try {
      const diff = await diffPages(a.doc, pair.left, b.doc, pair.right, DIFF_SCALE)
      if (compare.value === mine) mine.diffs[index] = diff
    } catch (err) {
      if (compare.value === mine) mine.diffs[index] = 'failed'
      report(err)
    }
  }

  /**
   * Goes to the next difference (`delta` 1) or the previous one (-1): a
   * pair that isn't the same, round the end.
   */
  function stepCompare(delta: 1 | -1) {
    const mine = compare.value
    const pairs = mine?.pairs
    if (!mine || !pairs) return
    const differing = pairs.flatMap((pair, index) => (pair.status === 'same' ? [] : [index]))
    if (differing.length === 0) return
    const at = differing.indexOf(mine.current)
    if (at === -1) {
      const next =
        delta === 1
          ? differing.find((index) => index > mine.current)
          : [...differing].reverse().find((index) => index < mine.current)
      mine.current = next ?? (delta === 1 ? differing[0]! : differing[differing.length - 1]!)
    } else {
      mine.current = differing[(at + delta + differing.length) % differing.length]!
    }
  }

  // Either document closed, or another one picked: the comparison ends.
  watch([() => documents.value.map((state) => state.id).join(), activeId], () => {
    const mine = compare.value
    if (!mine) return
    if (!stateOf(mine.left) || !stateOf(mine.right) || activeId.value !== mine.left) {
      compare.value = null
    }
  })

  // Either one changed (applied, undone, cropped...): compared again.
  watch(
    () => {
      const mine = compare.value
      if (!mine) return null
      return `${stateOf(mine.left)?.baselineVersion}:${stateOf(mine.right)?.baselineVersion}`
    },
    (now, before) => {
      const mine = compare.value
      if (mine && now !== null && before !== null && now !== before) {
        void startCompare(mine.right)
      }
    },
  )

  return { compare, startCompare, stopCompare, loadCompareDiff, stepCompare }
}
