import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  WrongPasswordError,
  type CompressionLevel,
  type DocumentId,
  type ProtectOptions,
  type PageId,
} from 'pdfrs-editor'
import { booklet_pdf, nup_pdf } from 'pdfrs-editor/operations'

import { t } from '@/i18n'
import { formatBytes } from '@/lib/format'

import { createAnnotations } from './annotations'
import { createCore } from './core'
import { createDocumentData } from './documentData'
import { createPages } from './pages'
import { createPreferences, perSheet } from './preferences'
import { createPreviews } from './previews'
import type {
  EditorApi,
  Imposition,
  ToolId,
  ViewerZoom,
} from './types'

export * from './types'
export { PHOTO_MARGINS_MM, THUMB_SIZE, perSheet, previewScaleFor, type ImagePage } from './preferences'

export const useEditorStore = defineStore('editor', () => {
  const prefs = createPreferences()
  const { imagePage, imageMargin, thumbSize, previewScale } = prefs
  const { ctx, dismissNotice, openFiles, rename, close, commit, download, dismissError } = createCore(prefs)
  const {
    editor,
    internals,
    documents,
    activeId,
    active,
    loading,
    error,
    notice,
    draggingPages,
    mergePicks,
    activeTool,
    viewerPageId,
    stateOf,
    report,
    notify,
    sync,
    register,
    select,
    runBusy,
  } = ctx
  const previews = createPreviews(ctx)
  const { requestPreview, renderProgress } = previews
  const {
    library,
    signatures,
    images,
    pendingPlacement,
    syncAnnotations,
    addSignature,
    addImage,
    removeSignature,
    placeSignature,
    updateAnnotation,
    removeAnnotation,
    setOnAllPages,
    linkedCopies,
    placeSignatureFromPanel,
    placeTextFromPanel,
    takePendingPlacement,
    placeText,
    updateText,
  } = createAnnotations(ctx)
  const {
    refreshOutline,
    refreshPermissions,
    refreshImages,
    refreshMetadata,
    loadOutline,
    editOutline,
    setOutlineOpen,
    loadPermissions,
    dropRestrictions,
    loadImages,
    removeImages,
    restoreImages,
    moveImage,
    replaceImage,
    downloadImage,
    imageThumbnail,
    focusedImage,
    focusImage,
    loadMetadata,
    setMetadata,
  } = createDocumentData(ctx)
  const {
    revealedPage,
    revealPage,
    syncPhotoPages,
    setPhotoPage,
    rotate,
    resetRotation,
    move,
    movePages,
    undo,
    redo,
    goToHistory,
    toggleDelete,
    insertBlankPage,
    addWatermark,
    addImageWatermark,
    addPageLabels,
    insertFiles,
    selectedPages,
    selectPage,
    selectAll,
    clearSelection,
    rotateSelected,
    resetRotationSelected,
    toggleDeleteSelected,
  } = createPages(ctx)

  /** "actual" is 100% (one PDF point per CSS pixel); "fit" scales the page to the window. Kept across openings. */
  const viewerZoom = ref<ViewerZoom>('actual')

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
      register(mergedId, t('store.names.merged', { n: ids.length }))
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
      if (!copy) clearSelection()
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
      const pages = selectedPages()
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
      register(id, name)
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
        register(id, t('store.names.part', { base, index: index + 1, total: pageParts.length }))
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
      const pages = selectedPages()
      if (pages.length === 0) return
      const id = await editor.extractPages(state.id, pages)
      const name = t('store.names.extracted', { base: state.name.replace(/\.(pdf|jpe?g)$/i, '') })
      register(id, name)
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
      register(id, name)
      activeTool.value = null
      select(id)
      notify(t('store.notices.protected', { name }), {
        label: t('store.actions.backToOriginal'),
        run: () => select(state.id),
      })
    })

  /**
   * A lighter copy of the active document, as it looks now, its images
   * recompressed for `level`: opened, with the sizes before and after in
   * the notice. When no image gets lighter, nothing is made.
   */
  const compressImages = (level: CompressionLevel) =>
    runBusy(async (_doc, state) => {
      const result = await editor.compressDocument(state.id, level)
      if (result.id === null) {
        notify(t('store.notices.nothingToCompress'))
        return
      }
      const name = t('store.names.compressed', { base: baseName(state.name) })
      register(result.id, name)
      select(result.id)
      notify(
        t('store.notices.compressed', {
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
        register(id, name)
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

  function openViewer(page: PageId) {
    if (active.value?.pages.some((p) => p.id === page)) viewerPageId.value = page
  }

  function closeViewer() {
    viewerPageId.value = null
  }

  /** Moves the viewer by `delta` pages in the current display order; stays put at either end. */
  function stepViewer(delta: number) {
    const pages = active.value?.pages
    if (!pages || viewerPageId.value === null) return
    const index = pages.findIndex((p) => p.id === viewerPageId.value)
    const next = pages[Math.max(0, Math.min(pages.length - 1, index + delta))]
    if (next) viewerPageId.value = next.id
  }

  /**
   * Renders one page of the active document at `scale`, as a bitmap ready
   * to draw: raw pixels, without a PNG to encode and decode, which for a
   * page shown big costs about as much as drawing it. The model keeps the
   * last few (page, scale) drawn, so going back to a page already seen in
   * the viewer is instant. The bitmap belongs to the model: draw it at once,
   * don't close it.
   */
  async function renderPageImage(page: PageId, scale: number): Promise<{ bitmap: ImageBitmap; width: number; height: number }> {
    const state = active.value
    const inner = state ? internals.get(state.id) : undefined
    if (!inner) throw new Error(t('store.errors.noActiveDocument'))
    const { bitmap, width, height } = await inner.doc.getPageImage(page, scale)
    return { bitmap, width, height }
  }

  // Bound now that every function exists: sync() calls these in other areas.
  Object.assign(ctx.api, {
    syncAnnotations,
    syncPhotoPages,
    dropPreviews: previews.dropPreviews,
    scheduleBackground: previews.scheduleBackground,
    refreshMetadata,
    refreshImages,
    refreshOutline,
    refreshPermissions,
    openViewer,
  } satisfies EditorApi)

  return {
    documents,
    activeId,
    active,
    loading: computed(() => loading.value > 0),
    error,
    notice,
    dismissNotice,
    library,
    signatures,
    images,
    addSignature,
    addImage,
    removeSignature,
    placeSignature,
    updateAnnotation,
    removeAnnotation,
    setOnAllPages,
    linkedCopies,
    draggingPages,
    mergePicks,
    activeTool,
    toggleTool,
    thumbSize,
    previewScale,
    imagePage,
    imageMargin,
    loadOutline,
    editOutline,
    setOutlineOpen,
    loadPermissions,
    dropRestrictions,
    revealedPage,
    revealPage,
    setPhotoPage,
    moveMergePick,
    pendingPlacement,
    placeSignatureFromPanel,
    placeTextFromPanel,
    takePendingPlacement,
    placeText,
    updateText,
    toggleMergePick,
    clearMergePicks,
    mergePicked,
    insertFiles,
    insertBlankPage,
    addWatermark,
    addPageLabels,
    addImageWatermark,
    transferPages,
    protect,
    unlock,
    loadMetadata,
    setMetadata,
    loadImages,
    removeImages,
    restoreImages,
    moveImage,
    replaceImage,
    compressImages,
    downloadImage,
    imageThumbnail,
    focusedImage,
    focusImage,
    openFiles,
    select,
    rename,
    close,
    rotate,
    resetRotation,
    move,
    movePages,
    toggleDelete,
    selectPage,
    selectAll,
    clearSelection,
    rotateSelected,
    resetRotationSelected,
    toggleDeleteSelected,
    extractSelected,
    impose,
    split,
    previewSplit,
    undo,
    redo,
    goToHistory,
    commit,
    download,
    requestPreview,
    renderProgress,
    viewerPageId,
    viewerZoom,
    openViewer,
    closeViewer,
    stepViewer,
    renderPageImage,
    dismissError,
  }
})
