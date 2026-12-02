import { watch, type Ref } from 'vue'
import { layoutText, type AnnotationId, type PageId, type TextContent } from 'pdfrs-editor'

import { useEditorStore } from '@/stores/editor'

import type { Shown } from './usePageRender'

/** Default width of a newly placed signature or image, as a fraction of the page. */
const PLACE_WIDTH = { signature: 0.3, image: 0.4 }
/** ...but no taller than this fraction of the page (a tall photo, a portrait logo). */
const PLACE_MAX_HEIGHT = 0.5

/**
 * What a tool asks the viewer to place - a library signature or image, or
 * text - put in the middle of the page as soon as the page shows (its size
 * is needed to centre it), and selected so it can be dragged right away.
 * `placeSignature` is also what the viewer's own signature panel calls.
 */
export function usePendingPlacement(
  props: Readonly<{ pageId: PageId }>,
  shown: Readonly<Ref<Shown | null>>,
  selectedAnnotation: Ref<AnnotationId | null>,
) {
  const store = useEditorStore()

  /** Puts a library item in the middle of the page, selected so it can be dragged right away. */
  function placeSignature(signatureId: number) {
    const signature = store.library.find((s) => s.id === signatureId)
    if (!signature || !shown.value) return
    const pageAspect = shown.value.width / shown.value.height
    const heightPerWidth = signature.aspect * pageAspect
    const width = Math.min(PLACE_WIDTH[signature.kind], PLACE_MAX_HEIGHT / heightPerWidth)
    const height = width * heightPerWidth
    const id = store.placeSignature(props.pageId, signatureId, {
      x: (1 - width) / 2,
      y: Math.max(0, (1 - height) / 2),
      width,
    })
    selectedAnnotation.value = id
  }

  // A signature, image or text chosen in a tool waits for the page to show
  // (its size is needed to centre it), then is placed and selected.
  watch(
    shown,
    (value) => {
      if (!value || store.pendingPlacement === null) return
      const placement = store.takePendingPlacement()
      if (placement?.kind === 'library') placeSignature(placement.id)
      else if (placement?.kind === 'text') placeText(placement.content, placement.sizePt)
    },
    { immediate: true },
  )

  /** Puts text in the middle of the page at `sizePt` points, selected. */
  function placeText(content: TextContent, sizePt: number) {
    if (!shown.value) return
    const layout = layoutText(content.text, content)
    // shown.width/height are the page's size in points: 1 em = sizePt points.
    const width = Math.min(0.9, (layout.width * sizePt) / shown.value.width)
    const height = (width * shown.value.width * (layout.height / layout.width)) / shown.value.height
    selectedAnnotation.value = store.placeText(props.pageId, content, {
      x: (1 - width) / 2,
      y: Math.max(0, (1 - height) / 2),
      width,
    })
  }

  return { placeSignature }
}
