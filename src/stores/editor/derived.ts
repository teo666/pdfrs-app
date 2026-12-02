import { ref } from 'vue'
import {
  WrongPasswordError,
  type CompressionLevel,
  type DocumentId,
  type PageId,
  type ProtectOptions,
} from 'pdfrs-editor'
import { booklet_pdf, nup_pdf } from 'pdfrs-editor/operations'

import { t } from '@/i18n'
import { formatBytes } from '@/lib/format'

import { perSheet } from './preferences'
import type { EditorContext, Imposition, LightenOutcome, ToolId } from './types'

/**
 * What makes or changes whole documents: the tool panel and the merge,
 * pages moved or copied between documents, and the new documents made
 * from the active one (imposed, split, extracted, protected, lightened,
 * unlocked), each opened beside the original.
 */
export function createDerived(ctx: EditorContext) {
  const {
    editor,
    documents,
    activeId,
    active,
    loading,
    mergePicks,
    activeTool,
    api,
    stateOf,
    report,
    notify,
    sync,
    register,
    select,
    runBusy,
  } = ctx

  /** What the last "Alleggerisci" did (see `LightenOutcome`). */
  const lightenResult = ref<LightenOutcome | null>(null)

  // --- Between documents ----------------------------------------------------

  /** Opens a tool in the panel, or closes the panel if that tool is already open. */
  function toggleTool(tool: ToolId) {
    activeTool.value = activeTool.value === tool ? null : tool
    // Merging starts from every open document, in the sidebar's order.
    if (activeTool.value === 'merge' && mergePicks.value.length === 0) {
      mergePicks.value = documents.value.filter((d) => !d.locked).map((d) => d.id)
    }
  }

  /** Moves a picked document to another place in the merge order. */
  function moveMergePick(id: DocumentId, toIndex: number) {
    const rest = mergePicks.value.filter((pick) => pick !== id)
    if (rest.length === mergePicks.value.length) return
    const at = Math.max(0, Math.min(toIndex, rest.length))
    mergePicks.value = [...rest.slice(0, at), id, ...rest.slice(at)]
  }

  function toggleMergePick(id: DocumentId) {
    // A locked document has no pages to give: unlock it first.
    if (stateOf(id)?.locked) return
    mergePicks.value = mergePicks.value.includes(id)
      ? mergePicks.value.filter((pick) => pick !== id)
      : [...mergePicks.value, id]
  }

  function clearMergePicks() {
    mergePicks.value = []
  }

  /** Merges the picked documents, in pick order and as they look now, into a new one, and opens it. */
  async function mergePicked() {
    const ids = mergePicks.value.filter((id) => stateOf(id))
    if (ids.length < 2) return
    const states = ids.map((id) => stateOf(id)!)
    if (states.some((state) => state.busy)) return
    states.forEach((state) => (state.busy = true))
    loading.value += 1
    try {
      // The merged outline gets one branch per document, under its name.
      const titles = states.map((state) => state.name.replace(/\.(pdf|jpe?g)$/i, ''))
      const mergedId = await editor.mergeDocuments(ids, { applyPending: true, titles })
      register(mergedId, t('store.names.merged', { n: ids.length }), { derived: true })
      mergePicks.value = []
      if (activeTool.value === 'merge') activeTool.value = null
      select(mergedId)
      notify(t('store.notices.merged', { n: ids.length }))
    } catch (err) {
      report(err)
    } finally {
      loading.value -= 1
      states.forEach((state) => (state.busy = false))
    }
  }

  /**
   * Moves (or, with `copy`, copies) pages of the active document to the end
   * of another one. Moving marks them for deletion here - undoable like any
   * edit - and the other document gets them as one undoable step.
   */
  async function transferPages(pages: PageId[], targetId: DocumentId, copy = false) {
    const source = active.value
    const target = stateOf(targetId)
    if (!source || !target || source.id === targetId || pages.length === 0) return
    if (target.locked) return
    if (source.busy || target.busy) return
    source.busy = target.busy = true
    try {
      await editor.transferPages(source.id, pages, targetId, { move: !copy })
      if (!copy) api.clearSelection()
      const message = copy ? 'store.notices.copied' : 'store.notices.moved'
      notify(t(message, { target: target.name }, pages.length), {
        label: t('store.actions.open'),
        run: () => select(targetId),
      })
    } catch (err) {
      report(err)
    } finally {
      source.busy = target.busy = false
      sync(source.id)
      sync(targetId)
    }
  }

  /**
   * Lays out the selected pages - or the whole document, as it looks now -
   * several to a sheet or as a booklet, into a new document, which is
   * opened (the original stays as it is).
   */
  const impose = (imposition: Imposition) =>
    runBusy(async (doc, state) => {
      const pages = api.selectedPages()
      const source = pages.length > 0 ? await doc.exportPages(pages) : await doc.exportBytes()
      const result =
        imposition.kind === 'nup'
          ? await nup_pdf(source, imposition.options)
          : await booklet_pdf(source, imposition.options)
      const id = await editor.addDocument(result)
      const base = state.name.replace(/\.(pdf|jpe?g)$/i, '')
      const name =
        imposition.kind === 'nup'
          ? t('store.names.nup', { base, n: perSheet(imposition.options.layout) })
          : t('store.names.booklet', { base })
      register(id, name, { derived: true })
      activeTool.value = null
      select(id)
      notify(t('store.notices.created', { name }), {
        label: t('store.actions.backToOriginal'),
        run: () => select(state.id),
      })
    })

  /**
   * Shows on the cards how the active document would be cut: each page gets
   * its part's number, pages in no part (or marked for deletion) 0. `null`
   * clears it, on every document.
   */
  function previewSplit(parts: { start: number; end: number }[] | null) {
    for (const doc of documents.value) {
      if (parts && doc.id === activeId.value) continue
      for (const key of Object.keys(doc.splitParts)) delete doc.splitParts[Number(key)]
    }
    const state = active.value
    if (!parts || !state) return
    const next = new Map<PageId, number>(state.pages.map((p) => [p.id, 0]))
    parts.forEach(({ start, end }, index) => {
      for (const page of state.pages.slice(start - 1, end)) {
        // A page in two typed ranges shows the first one.
        if (!page.markedForDeletion && next.get(page.id) === 0) next.set(page.id, index + 1)
      }
    })
    for (const key of Object.keys(state.splitParts)) {
      if (!next.has(Number(key))) delete state.splitParts[Number(key)]
    }
    for (const [page, part] of next) {
      if (state.splitParts[page] !== part) state.splitParts[page] = part
    }
  }

  /**
   * Cuts the active document into parts, each a new document with those
   * pages as they look now (order, rotations, signatures); pages marked for
   * deletion are left out. `parts` are 1-based ranges of grid positions. The
   * first part is opened; the original stays as it is.
   */
  const split = (parts: { start: number; end: number }[]) =>
    runBusy(async (_doc, state) => {
      const pageParts = parts
        .map(({ start, end }) =>
          state.pages
            .slice(start - 1, end)
            .filter((p) => !p.markedForDeletion)
            .map((p) => p.id),
        )
        .filter((ids) => ids.length > 0)
      if (pageParts.length === 0) return
      const base = state.name.replace(/\.(pdf|jpe?g)$/i, '')
      const ids: DocumentId[] = []
      for (const [index, pages] of pageParts.entries()) {
        const id = await editor.extractPages(state.id, pages)
        register(
          id,
          t('store.names.part', { base, index: index + 1, total: pageParts.length }),
          { derived: true },
        )
        ids.push(id)
      }
      activeTool.value = null
      select(ids[0]!)
      notify(t('store.notices.split', ids.length), {
        label: t('store.actions.backToOriginal'),
        run: () => select(state.id),
      })
    })

  /** Copies the selected pages, as they look now, into a new document. */
  const extractSelected = () =>
    runBusy(async (_doc, state) => {
      const pages = api.selectedPages()
      if (pages.length === 0) return
      const id = await editor.extractPages(state.id, pages)
      const name = t('store.names.extracted', { base: state.name.replace(/\.(pdf|jpe?g)$/i, '') })
      register(id, name, { derived: true })
      notify(t('store.notices.extracted', { name }, pages.length), {
        label: t('store.actions.open'),
        run: () => select(id),
      })
    })

  // --- Passwords ---------------------------------------------------------------
  //
  // Protecting or unlocking makes a new document, listed beside the one it
  // comes from: the protected copy with a lock, the unlocked one as any
  // other. Passwords go straight to the engine; nothing keeps them.

  /** The name without its extension, or the " (protetto)" a protected copy got. */
  const baseName = (name: string) => {
    const base = name.replace(/\.(pdf|jpe?g)$/i, '')
    // What a protected copy's name adds to the original's (" (protetto)"),
    // in the current language: its message, around an empty name.
    const suffix = t('store.names.protected', { base: '' }).replace(/\.pdf$/i, '')
    return suffix && base.endsWith(suffix) ? base.slice(0, -suffix.length) : base
  }

  /**
   * A copy of the active document, as it looks now, that needs `password`
   * to be opened (AES-256). Opened, locked; the original stays as it is.
   */
  /**
   * A protected copy of the active document. `options.permissions`
   * restricts what the password allows; restrictions need
   * `options.ownerPassword`, a different one that lifts them.
   */
  const protect = (password: string, options: ProtectOptions = {}) =>
    runBusy(async (_doc, state) => {
      const id = await editor.protectDocument(state.id, password, options)
      const name = t('store.names.protected', { base: baseName(state.name) })
      register(id, name, { derived: true })
      activeTool.value = null
      select(id)
      notify(t('store.notices.protected', { name }), {
        label: t('store.actions.backToOriginal'),
        run: () => select(state.id),
      })
    })

  /**
   * A lighter copy of the active document, as it looks now (pending edits
   * included): always the lossless pass, and the images recompressed too
   * when `options.images` names a level. Opened, with the sizes before and
   * after in the notice; what it did is kept in `lightenResult` for the
   * Alleggerisci tool. When it wouldn't be lighter, nothing is made.
   */
  const lighten = (options: { images: CompressionLevel | null; removeXmp: boolean }) =>
    runBusy(async (_doc, state) => {
      const result = await editor.lightenDocument(state.id, options)
      if (result.id === null) {
        lightenResult.value = { source: state.id, copy: null, name: null, options, result }
        notify(t('store.notices.nothingToLighten'))
        return
      }
      const name = t('store.names.lightened', { base: baseName(state.name) })
      register(result.id, name, { derived: true })
      lightenResult.value = { source: state.id, copy: result.id, name, options, result }
      select(result.id)
      notify(
        t('store.notices.lightened', {
          name,
          before: formatBytes(result.bytesBefore),
          after: formatBytes(result.bytesAfter),
          percent: Math.round(100 * (1 - result.bytesAfter / result.bytesBefore)),
        }),
        { label: t('store.actions.backToOriginal'), run: () => select(state.id) },
      )
    })

  /**
   * A readable copy of the active, locked document, opened. False when the
   * password is wrong (the caller says so), true otherwise - errors other
   * than that are reported as usual.
   */
  async function unlock(password: string): Promise<boolean> {
    let wrong = false
    await runBusy(async (_doc, state) => {
      try {
        const id = await editor.unlockDocument(state.id, password)
        const name = t('store.names.unlocked', { base: baseName(state.name) })
        register(id, name, { derived: true })
        select(id)
        notify(t('store.notices.unlocked', { name }), {
          label: t('store.actions.backToProtected'),
          run: () => select(state.id),
        })
      } catch (err) {
        if (err instanceof WrongPasswordError) wrong = true
        else throw err
      }
    })
    return !wrong
  }

  return {
    toggleTool,
    moveMergePick,
    toggleMergePick,
    clearMergePicks,
    mergePicked,
    transferPages,
    impose,
    previewSplit,
    split,
    extractSelected,
    protect,
    lighten,
    lightenResult,
    unlock,
  }
}
