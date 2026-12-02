import { ref } from 'vue'
import type {
  ImageAsset,
  ImageWatermarkOptions,
  PageId,
  PageLabelsOptions,
  WatermarkOptions,
} from 'pdfrs-editor'
import { is_password_protected } from 'pdfrs-editor/operations'

import { i18n, t } from '@/i18n'
import { detectKind, readFile } from '@/lib/files'

import { POINTS_PER_MM, type ImagePage } from './preferences'
import type {
  DocumentInternals,
  DocumentState,
  EditorContext,
  PhotoPage,
  SelectMode,
} from './types'

/**
 * The pages of the active document: the edits of one page or of the
 * selection (rotate, move, delete, undo and the history), what's added to
 * them (pages, watermarks, labels), photo pages, and the selection itself.
 */
export function createPages(ctx: EditorContext) {
  const { internals, active, viewerPageId, notify, edit, runBusy } = ctx
  const { imagePageOptions } = ctx.prefs

  /** A page the grid should bring into view (and it's selected): set by `revealPage`, cleared by the grid. */
  const revealedPage = ref<PageId | null>(null)

  /**
   * Selects a page of the active document and has the grid scroll to it.
   * `mode` as for a click on a card: only it, toggled (⌘/Ctrl), or the
   * range from the last page picked (Shift).
   */
  function revealPage(page: PageId, mode: SelectMode = 'only') {
    if (!active.value?.pages.some((p) => p.id === page)) return
    selectPage(page, mode)
    revealedPage.value = page
  }

  function syncPhotoPages(state: DocumentState, inner: DocumentInternals) {
    const photos = inner.doc.photoPages()
    const current = state.photoPages
    for (const key of Object.keys(current)) {
      if (!photos.has(Number(key))) delete current[Number(key)]
    }
    for (const [page, options] of photos) {
      const view: PhotoPage = {
        page: (options.pageSize ?? 'native') as ImagePage,
        marginMm: Math.round((options.margin ?? 0) / POINTS_PER_MM),
      }
      const old = current[page]
      if (old?.page !== view.page || old.marginMm !== view.marginMm) current[page] = view
    }
  }

  /**
   * Puts a photo page of the active document on another page (A4, Letter,
   * the photo's own size) or margin - whatever `change` says, the rest as
   * it is: made again from its JPEG, in the same place, with its pending
   * edits. One undo step. The page gets a new id; the viewer and the
   * selection follow it.
   */
  const setPhotoPage = (page: PageId, change: Partial<PhotoPage>) =>
    runBusy(async (doc, state) => {
      const now = state.photoPages[page]
      if (!now) return
      const next = { ...now, ...change }
      const replacement = await doc.setPhotoPage(page, imagePageOptions(next.page, next.marginMm))
      if (replacement === page) return
      if (viewerPageId.value === page) viewerPageId.value = replacement
      if (state.selection.delete(page)) state.selection.add(replacement)
    })

  const rotate = (page: PageId, degrees: number) => edit((doc) => doc.rotatePage(page, degrees))
  /** Drops the page's pending rotation: back to how it is in the file. */
  const resetRotation = (page: PageId) => edit((doc) => doc.resetRotation(page))
  const move = (page: PageId, toIndex: number) => edit((doc) => doc.movePage(page, toIndex))
  /** Moves pages as one block; `toIndex` counts the other pages only (see `PdfDocument.movePages`). */
  const movePages = (pages: PageId[], toIndex: number) =>
    edit((doc) => doc.movePages(pages, toIndex))
  const undo = () => edit((doc) => doc.undo())
  const redo = () => edit((doc) => doc.redo())
  /** Goes back (or forward) to any step of the active document's history in one go. */
  const goToHistory = (index: number) => edit((doc) => doc.goToHistoryIndex(index))

  function toggleDelete(page: PageId) {
    edit((doc) => {
      const info = doc.pages().find((p) => p.id === page)
      if (info?.markedForDeletion) doc.restorePage(page)
      else doc.deletePage(page)
    })
  }

  /** Where an insertion goes: after the last selected page, or at the end. */
  function insertionIndex(state: DocumentState): number {
    const selected = selectedPages()
    return selected.length > 0
      ? state.pages.findIndex((p) => p.id === selected[selected.length - 1]) + 1
      : state.pages.length
  }

  /**
   * An empty page, the size of the page before it as shown: after the last
   * selected page, or at the end. One undoable step.
   */
  const insertBlankPage = () =>
    runBusy(async (doc, state) => {
      const at = insertionIndex(state)
      await doc.insertBlankPage(at)
      notify(t('store.notices.blankPage', { position: at + 1 }))
    })

  /**
   * A text watermark on the selected pages, or on every page shown (those
   * marked for deletion left out). Applied to the document right away, as
   * one undoable step: the thumbnails show it as it comes out.
   */
  const addWatermark = (options: WatermarkOptions) =>
    runBusy(async (doc, state) => {
      const selected = selectedPages()
      const pages =
        selected.length > 0
          ? selected
          : state.pages.filter((p) => !p.markedForDeletion).map((p) => p.id)
      await doc.addWatermark(options, pages)
      notify(t('store.notices.watermarked', pages.length))
    })

  /** An image as a watermark, on the selected pages or every page shown: as `addWatermark`. */
  const addImageWatermark = (image: ImageAsset, options: ImageWatermarkOptions) =>
    runBusy(async (doc, state) => {
      const selected = selectedPages()
      const pages =
        selected.length > 0
          ? selected
          : state.pages.filter((p) => !p.markedForDeletion).map((p) => p.id)
      await doc.addImageWatermark(image, options, pages)
      notify(t('store.notices.watermarked', pages.length))
    })

  /**
   * Page numbers, a header or a footer on the selected pages, or on every
   * page shown. Applied right away, one undoable step; `{date}` in the text
   * becomes today's date, in the app's language.
   */
  const addPageLabels = (options: PageLabelsOptions) =>
    runBusy(async (doc, state) => {
      const selected = selectedPages()
      const pages =
        selected.length > 0
          ? selected
          : state.pages.filter((p) => !p.markedForDeletion).map((p) => p.id)
      const date = new Intl.DateTimeFormat(i18n.global.locale.value, { dateStyle: 'long' }).format(
        new Date(),
      )
      await doc.addPageLabels(
        { ...options, template: options.template.split('{date}').join(date) },
        pages,
      )
      notify(t('store.notices.pageLabels', pages.length - (options.skipFirst ? 1 : 0)))
    })

  /**
   * Adds the pages of PDF/JPEG files to the active document: after the last
   * selected page if there's a selection, otherwise at the end.
   */
  const insertFiles = (files: File[]) =>
    runBusy(async (doc, state) => {
      let at = insertionIndex(state)
      let added = 0
      for (const file of files) {
        const bytes = await readFile(file)
        const kind = detectKind(bytes)
        if (!kind) throw new Error(t('store.errors.notPdfOrJpeg', { name: file.name }))
        if (kind === 'pdf' && (await is_password_protected(bytes))) {
          throw new Error(t('store.errors.insertProtected', { name: file.name }))
        }
        // A photo is inserted as one, so its page can be changed later.
        const count =
          kind === 'pdf'
            ? (await doc.insertPages(bytes, at)).length
            : (await doc.insertImage(bytes, imagePageOptions(), at), 1)
        at += count
        added += count
      }
      if (added > 0) notify(t('store.notices.inserted', added))
    })

  // --- Selection ----------------------------------------------------------

  /** The selected pages of the active document, in display order. */
  function selectedPages(): PageId[] {
    const state = active.value
    if (!state) return []
    return state.pages.filter((p) => state.selection.has(p.id)).map((p) => p.id)
  }

  function selectPage(page: PageId, mode: SelectMode) {
    const state = active.value
    const inner = state ? internals.get(state.id) : undefined
    if (!state || !inner) return
    const { selection } = state
    if (mode === 'range' && inner.anchor !== null) {
      const ids = state.pages.map((p) => p.id)
      const from = ids.indexOf(inner.anchor)
      const to = ids.indexOf(page)
      if (from !== -1 && to !== -1) {
        selection.clear()
        for (const id of ids.slice(Math.min(from, to), Math.max(from, to) + 1)) selection.add(id)
        return // the anchor stays put, so the range can be adjusted
      }
    }
    if (mode === 'toggle') {
      if (selection.has(page)) selection.delete(page)
      else selection.add(page)
    } else {
      selection.clear()
      selection.add(page)
    }
    inner.anchor = page
  }

  function selectAll() {
    const state = active.value
    if (!state) return
    for (const page of state.pages) state.selection.add(page.id)
  }

  function clearSelection() {
    const state = active.value
    if (!state) return
    state.selection.clear()
    const inner = internals.get(state.id)
    if (inner) inner.anchor = null
  }

  const rotateSelected = (degrees: number) =>
    edit((doc) => doc.rotatePages(selectedPages(), degrees))
  /** Drops the pending rotation of the selected pages (the ones not rotated are left alone). */
  const resetRotationSelected = () => edit((doc) => doc.resetRotations(selectedPages()))

  /** Marks the selected pages for deletion, or restores them if they all are already. */
  function toggleDeleteSelected() {
    const pages = selectedPages()
    const allMarked = active.value?.pages
      .filter((p) => pages.includes(p.id))
      .every((p) => p.markedForDeletion)
    edit((doc) => (allMarked ? doc.restorePages(pages) : doc.deletePages(pages)))
  }

  return {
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
  }
}
