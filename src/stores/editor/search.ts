import { computed, reactive, watch } from 'vue'
import type { CropRect, PageId, PageText, SearchMatch } from 'pdfrs-editor'

import { t } from '@/i18n'

import type { EditorContext, SearchState } from './types'

/** How long typing pauses before the search runs. */
const TYPING_MS = 200

/**
 * Finding text in the active document (⌘F): the matches, each with its
 * boxes on the page, highlighted on the cards and in the viewer; stepping
 * through them opens the viewer on each one's page. The text comes from
 * the model (read once per page and baseline, on the worker pool); the
 * search runs again when the document changes under it or another one is
 * picked.
 */
export function createSearch(ctx: EditorContext) {
  const { internals, active, activeId, report, api } = ctx

  const search = reactive<SearchState>({
    open: false,
    query: '',
    caseSensitive: false,
    wholeWord: false,
    matches: [],
    current: -1,
    progress: null,
    focusRequest: 0,
  })

  /**
   * The boxes of the matches by page, for the cards' highlights: a new
   * object per search, so the cards only re-render when the matches change.
   */
  const searchHits = computed(() => {
    const hits: Record<PageId, CropRect[]> = {}
    for (const match of search.matches) (hits[match.page] ??= []).push(...match.rects)
    return hits
  })

  let controller: AbortController | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  function clearResults() {
    controller?.abort()
    controller = null
    search.matches = []
    search.current = -1
    search.progress = null
  }

  /** Looks for the query in the active document, dropping a search still running. */
  async function run() {
    clearTimeout(timer)
    const state = active.value
    const inner = state ? internals.get(state.id) : undefined
    const previous = search.matches[search.current]?.page
    controller?.abort()
    if (!search.open || !state || !inner || state.locked || !search.query.trim()) {
      clearResults()
      return
    }
    const mine = new AbortController()
    controller = mine
    search.progress = { done: 0, total: state.pages.length }
    try {
      const matches = await inner.doc.searchText(search.query, {
        caseSensitive: search.caseSensitive,
        wholeWord: search.wholeWord,
        signal: mine.signal,
        onPage: (done, total) => {
          if (controller === mine) search.progress = { done, total }
        },
      })
      if (controller !== mine) return
      search.matches = matches
      // Run again after an edit: stay on the page the match shown was on.
      search.current =
        previous === undefined ? -1 : matches.findIndex((match) => match.page === previous)
    } catch (err) {
      if (controller === mine && !(err instanceof DOMException && err.name === 'AbortError')) {
        report(err)
      }
    } finally {
      if (controller === mine) {
        controller = null
        search.progress = null
      }
    }
  }

  /** Runs the search soon: after a pause in typing, or right away. */
  function schedule(delay = TYPING_MS) {
    clearTimeout(timer)
    if (delay === 0) void run()
    else timer = setTimeout(() => void run(), delay)
  }

  /** Shows the search bar, with the focus in its field. */
  function openSearch() {
    const wasOpen = search.open
    search.open = true
    search.focusRequest++
    if (!wasOpen && search.query.trim()) schedule(0)
  }

  /** Hides the search bar and its highlights; the query stays for next time. */
  function closeSearch() {
    clearTimeout(timer)
    search.open = false
    clearResults()
  }

  /** Changes what's looked for, or how: the search runs again (after a pause, while typing). */
  function setSearch(change: Partial<Pick<SearchState, 'query' | 'caseSensitive' | 'wholeWord'>>) {
    const typing = change.query !== undefined && change.query !== search.query
    Object.assign(search, change)
    search.current = -1
    schedule(typing ? TYPING_MS : 0)
  }

  /**
   * Goes to the next match (`delta` 1) or the previous one (-1), round the
   * end, and opens the viewer on its page. The first step starts from the
   * page on show in the viewer, if any.
   */
  function stepSearch(delta: 1 | -1) {
    const { matches } = search
    if (matches.length === 0) return
    if (search.current === -1) {
      // The first step: from the page on show, or the first page.
      const order = new Map(active.value?.pages.map((page, index) => [page.id, index]) ?? [])
      const from = order.get(ctx.viewerPageId.value ?? -1) ?? 0
      const at = (match: SearchMatch) => order.get(match.page) ?? 0
      let index = -1
      if (delta === 1) {
        index = matches.findIndex((match) => at(match) >= from)
      } else {
        for (let i = matches.length - 1; i >= 0 && index === -1; i--) {
          if (at(matches[i]!) <= from) index = i
        }
      }
      search.current = index !== -1 ? index : delta === 1 ? 0 : matches.length - 1
    } else {
      search.current = (search.current + delta + matches.length) % matches.length
    }
    api.openViewer(matches[search.current]!.page)
  }

  // Another document, or this one changed (a commit, a crop, an undo of
  // one...): its text isn't the same any more.
  watch([activeId, () => active.value?.baselineVersion], ([id], [oldId]) => {
    if (!search.open) return
    if (id !== oldId) search.current = -1
    schedule(0)
  })

  /** The text of a page of the active document, with each character's box: for selecting it. */
  async function pageText(page: PageId): Promise<PageText> {
    const state = active.value
    const inner = state ? internals.get(state.id) : undefined
    if (!inner) throw new Error(t('store.errors.noActiveDocument'))
    return inner.doc.getPageText(page)
  }

  return {
    search,
    searchHits,
    openSearch,
    closeSearch,
    setSearch,
    stepSearch,
    pageText,
  }
}
