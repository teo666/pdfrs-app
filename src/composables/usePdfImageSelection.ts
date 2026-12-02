import { computed, ref, watch, type Ref } from 'vue'
import type { AnnotationId, PageId } from 'pdfrs-editor'

import { useEditorStore, type DocumentState } from '@/stores/editor'

/**
 * The images already in the PDF, in the viewer: their outlines on the page
 * (on with the Immagini tool, or when opened from its list), the one
 * selected, its picture for dragging, and removing it. Selecting a
 * signature deselects the image.
 */
export function usePdfImageSelection(
  props: Readonly<{ doc: DocumentState; pageId: PageId }>,
  selectedAnnotation: Ref<AnnotationId | null>,
) {
  const store = useEditorStore()

  /** Outlines of the page's images, clickable; on with the Immagini tool, or from its list. */
  const showingImages = ref(store.activeTool === 'images' || store.focusedImage !== null)
  const selectedPlacement = ref<string | null>(null)
  const pagePlacements = computed(() => props.doc.imagePlacements[props.pageId] ?? [])
  const placement = computed(() =>
    pagePlacements.value.find((p) => p.id === selectedPlacement.value),
  )
  const placementImage = computed(() =>
    placement.value
      ? props.doc.images?.find((image) => image.key === placement.value!.image)
      : undefined,
  )

  watch(
    showingImages,
    (on) => {
      if (on) void store.loadImages(props.doc.id)
      else selectedPlacement.value = null
    },
    { immediate: true },
  )
  // Opened from the Immagini list: that image selected, once its page's images are known.
  watch(
    [pagePlacements, () => store.focusedImage],
    ([placements, key]) => {
      if (key === null) return
      const match = placements.find((p) => p.image === key)
      if (match) {
        selectedPlacement.value = match.id
        store.focusedImage = null
      }
    },
    { immediate: true },
  )
  watch(
    () => props.pageId,
    () => (selectedPlacement.value = null),
  )
  watch(selectedAnnotation, (id) => {
    if (id !== null) selectedPlacement.value = null
  })

  function selectPlacement(id: string) {
    selectedPlacement.value = id
    selectedAnnotation.value = null
  }

  /** A picture of the selected image, for where it's dragged to (see ImageLayer). */
  const placementPicture = ref<string | null>(null)
  watch(
    () => placement.value?.image,
    async (key) => {
      placementPicture.value = null
      if (!key) return
      try {
        const url = await store.imageThumbnail(key)
        if (placement.value?.image === key) placementPicture.value = url
      } catch {
        /* no picture: the drag shows the image's shape instead */
      }
    },
    { immediate: true },
  )

  function removeSelectedImage() {
    if (placement.value && !placement.value.removed) store.removeImages([placement.value.id])
  }

  return {
    showingImages,
    selectedPlacement,
    pagePlacements,
    placement,
    placementImage,
    selectPlacement,
    placementPicture,
    removeSelectedImage,
  }
}
