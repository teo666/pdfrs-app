import { computed, ref, watch } from 'vue'
import type { CropRect, PageId } from 'pdfrs-editor'

import { moveRect, unrotate } from '@/lib/box'
import { useEditorStore, type DocumentState } from '@/stores/editor'

/** Which pages a crop drawn in the viewer goes to. */
export type CropScope = 'page' | 'selected' | 'all'

const WHOLE: CropRect = { x: 0, y: 0, width: 1, height: 1 }

/**
 * The crop box being drawn in the viewer (`store.cropping`): fractions of
 * the page as it shows now, the whole of it to start with, and the pages
 * it'll go to. Nothing changes in the document until `apply`.
 */
export function useCropDraft(props: Readonly<{ doc: DocumentState; pageId: PageId }>) {
  const store = useEditorStore()

  const rect = ref<CropRect>({ ...WHOLE })
  const scope = ref<CropScope>('page')

  // Another page, or the crop box opened again: the whole page to start with.
  watch([() => props.pageId, () => store.cropping, () => props.doc.baselineVersion], () => {
    rect.value = { ...WHOLE }
  })

  /** The box takes something away. */
  const changed = computed(
    () =>
      rect.value.x > 1e-4 ||
      rect.value.y > 1e-4 ||
      rect.value.width < 1 - 1e-4 ||
      rect.value.height < 1 - 1e-4,
  )

  /** The selected pages, in the order shown. */
  const selected = computed(() =>
    props.doc.pages.filter((p) => props.doc.selection.has(p.id)).map((p) => p.id),
  )
  /** Every page shown. */
  const shown = computed(() => props.doc.pages.filter((p) => !p.markedForDeletion).map((p) => p.id))

  // Without a selection, "selected" means nothing: back to this page.
  watch(selected, (pages) => {
    if (pages.length === 0 && scope.value === 'selected') scope.value = 'page'
  })

  function targets(): PageId[] {
    if (scope.value === 'all') return shown.value
    if (scope.value === 'selected' && selected.value.length > 0) return selected.value
    return [props.pageId]
  }

  /** Crops the pages to the box, and closes the box. */
  async function apply() {
    if (!changed.value || props.doc.busy) return
    const box = { ...rect.value }
    store.cropping = false
    await store.cropPages(targets(), box)
  }

  function cancel() {
    store.cropping = false
  }

  /**
   * Moves the box by a few pixels on screen (`dx`, `dy`), for the arrow
   * keys: turned back into the page's own directions first, since the
   * page may be shown turned.
   */
  function nudge(
    dx: number,
    dy: number,
    page: { width: number; height: number },
    rotation: number,
  ) {
    if (page.width <= 0 || page.height <= 0) return
    const along = unrotate(dx, dy, rotation)
    rect.value = moveRect(rect.value, { x: along.x / page.width, y: along.y / page.height })
  }

  return { rect, scope, changed, selected, shown, apply, cancel, nudge }
}
