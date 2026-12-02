import { ref } from 'vue'
import type { CropRect, DocumentId, PageId, RedactionMark } from 'pdfrs-editor'

import { t } from '@/i18n'

import type {
  DocumentInternals,
  DocumentState,
  EditorContext,
  RedactionResult,
  SearchQuery,
} from './types'

/**
 * Redaction: areas marked on the pages (drawn in the viewer, or every match
 * of a search), pending and undoable like the annotations, then applied at
 * once - what lies under them is taken out of the file - after the user
 * confirms. Marks left pending are applied anyway by the next commit or
 * export (the model does that). After applying, the texts that were marked
 * from a search are looked for again: none should be left.
 */
export function createRedaction(ctx: EditorContext) {
  const { internals, active, activeTool, viewerPageId, api, edit, runBusy, notify } = ctx

  /** The viewer draws new marks where the pointer is dragged. */
  const redacting = ref(false)
  /** The "are you sure" before applying is shown. */
  const confirmingRedaction = ref(false)
  /** What the last redaction did (see `RedactionResult`). */
  const redactionResult = ref<RedactionResult | null>(null)

  /** The searches whose matches were marked, by document: looked for again after applying. */
  const markedSearches = new Map<DocumentId, SearchQuery[]>()

  function syncRedactions(state: DocumentState, inner: DocumentInternals) {
    const byPage = new Map<PageId, RedactionMark[]>()
    for (const mark of inner.doc.redactionMarks()) {
      byPage.set(mark.page, [...(byPage.get(mark.page) ?? []), mark])
    }
    const current = state.redactions
    for (const key of Object.keys(current)) {
      if (!byPage.has(Number(key))) delete current[Number(key)]
    }
    for (const [page, marks] of byPage) {
      if (JSON.stringify(current[page]) !== JSON.stringify(marks)) current[page] = marks
    }
  }

  /** Marks `rect` of `page` (fractions of the page as shown) to be redacted. One undo step. */
  const addRedaction = (page: PageId, rect: CropRect) =>
    edit((doc) => void doc.addRedaction(page, rect))

  /** Takes a mark back. One undo step. */
  const removeRedaction = (id: number) => edit((doc) => doc.removeRedaction(id))

  /**
   * Marks every match of a search (`query`, as it was looked for), as one
   * undo step, and opens the Oscura tool to apply them.
   */
  function markMatches(matches: { page: PageId; rects: CropRect[] }[], query: SearchQuery) {
    const state = active.value
    if (!state || matches.length === 0) return
    let count = 0
    edit((doc) => {
      count = doc.markMatches(matches)
    })
    if (count === 0) return
    const searches = markedSearches.get(state.id) ?? []
    if (!searches.some((item) => JSON.stringify(item) === JSON.stringify(query))) {
      markedSearches.set(state.id, [...searches, { ...query }])
    }
    activeTool.value = 'redact'
    notify(t('store.notices.redactionMarked', count))
  }

  /** Opens the viewer to draw marks: on the first selected page, or the first page shown. */
  function startRedacting() {
    const state = active.value
    if (!state) return
    const page =
      state.pages.find((p) => state.selection.has(p.id)) ??
      state.pages.find((p) => !p.markedForDeletion)
    if (!page) return
    redacting.value = true
    api.openViewer(page.id)
  }

  /**
   * Redacts every marked area of the active document now (the user has
   * confirmed): one undo step. Then looks again for the texts marked from a
   * search, and for `also` (the search on show), to say what's left; the
   * result shows in the Oscura tool, which opens.
   */
  async function applyRedactions(also: SearchQuery[] = []) {
    confirmingRedaction.value = false
    const state = active.value
    const inner = state ? internals.get(state.id) : undefined
    if (!state || !inner || inner.doc.redactionMarks().length === 0) return
    const queries = [...(markedSearches.get(state.id) ?? [])]
    for (const query of also) {
      if (query.query.trim() && !queries.some((item) => item.query === query.query)) {
        queries.push(query)
      }
    }
    const done: { result?: RedactionResult } = {}
    await runBusy(async (doc) => {
      const marks = doc.redactionMarks()
      const report = await doc.applyRedactions()
      if (!report) return
      const checks = []
      for (const { query, caseSensitive, wholeWord } of queries) {
        const left = await doc.searchText(query, { caseSensitive, wholeWord })
        checks.push({ query, remaining: left.length })
      }
      markedSearches.delete(state.id)
      done.result = {
        documentId: state.id,
        version: 0,
        areas: marks.length,
        pages: new Set(marks.map((mark) => mark.page)).size,
        report,
        checks,
      }
    })
    if (!done.result) return
    // Known once runBusy has mirrored the new baseline.
    redactionResult.value = { ...done.result, version: state.baselineVersion }
    redacting.value = false
    viewerPageId.value = null
    activeTool.value = 'redact'
  }

  return {
    redacting,
    confirmingRedaction,
    redactionResult,
    syncRedactions,
    addRedaction,
    removeRedaction,
    markMatches,
    startRedacting,
    applyRedactions,
  }
}
