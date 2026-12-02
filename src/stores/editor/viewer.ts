import { ref } from 'vue'
import type { PageId } from 'pdfrs-editor'

import { t } from '@/i18n'

import type { EditorContext, ViewerZoom } from './types'

/**
 * The full-size viewer: which page it shows (`viewerPageId`, in `ctx`
 * because picking or closing a document closes it), the zoom, moving
 * through the pages, and the big render of one page.
 */
export function createViewer(ctx: EditorContext) {
  const { internals, active, viewerPageId } = ctx

  /** "actual" is 100% (one PDF point per CSS pixel); "fit" scales the page to the window. Kept across openings. */
  const viewerZoom = ref<ViewerZoom>('actual')

  /** The viewer shows the crop box over the page, to drag its sides. */
  const cropping = ref(false)

  function openViewer(page: PageId) {
    if (active.value?.pages.some((p) => p.id === page)) viewerPageId.value = page
  }

  function closeViewer() {
    viewerPageId.value = null
    cropping.value = false
  }

  /** Opens the viewer with the crop box: on the first selected page, or the first page shown. */
  function startCropping() {
    const state = active.value
    if (!state) return
    const page =
      state.pages.find((p) => state.selection.has(p.id)) ??
      state.pages.find((p) => !p.markedForDeletion)
    if (!page) return
    cropping.value = true
    openViewer(page.id)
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
  async function renderPageImage(
    page: PageId,
    scale: number,
  ): Promise<{ bitmap: ImageBitmap; width: number; height: number }> {
    const state = active.value
    const inner = state ? internals.get(state.id) : undefined
    if (!inner) throw new Error(t('store.errors.noActiveDocument'))
    const { bitmap, width, height } = await inner.doc.getPageImage(page, scale)
    return { bitmap, width, height }
  }

  return {
    viewerZoom,
    cropping,
    openViewer,
    closeViewer,
    startCropping,
    stepViewer,
    renderPageImage,
  }
}
