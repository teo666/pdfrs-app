import { computed, ref, watch } from 'vue'
import type { NUpOptions } from 'pdfrs-editor/operations'

/** Card width range of the thumbnail-size slider, in CSS pixels. */
export const THUMB_SIZE = { min: 120, max: 360, default: 170 }

/**
 * Render scale of the thumbnails for a card width: bigger cards need sharper
 * pictures. In steps, so dragging the slider re-renders only when it crosses
 * one (and the model caches every scale: going back is instant). 0.4 makes
 * an A4 page ~240px wide.
 */
export function previewScaleFor(cardWidth: number): number {
  if (cardWidth <= 200) return 0.4
  if (cardWidth <= 280) return 0.6
  return 0.8
}

const THUMB_SIZE_KEY = 'pdfrs.thumbSize'

/** The page a JPEG becomes when opened or inserted: A4 or Letter (photo centred), or the photo's own size. */
export type ImagePage = 'a4' | 'letter' | 'native'
const IMAGE_PAGES: ImagePage[] = ['a4', 'letter', 'native']
const IMAGE_PAGE_KEY = 'pdfrs.imagePage'

/** The margins offered around a photo on an A4/Letter page, in millimetres. */
export const PHOTO_MARGINS_MM = [0, 5, 10, 20]
const IMAGE_MARGIN_KEY = 'pdfrs.imageMargin'
/** PDF points per millimetre. */
export const POINTS_PER_MM = 72 / 25.4

/** The last choice of margin for photos, if this browser kept it; 1 cm otherwise. */
function savedImageMargin(): number {
  try {
    const saved = Number(localStorage.getItem(IMAGE_MARGIN_KEY) ?? NaN)
    if (PHOTO_MARGINS_MM.includes(saved)) return saved
  } catch {
    /* no storage: the default */
  }
  return 10
}

/** The last choice of page for photos, if this browser kept it; A4 otherwise. */
function savedImagePage(): ImagePage {
  try {
    const saved = localStorage.getItem(IMAGE_PAGE_KEY) as ImagePage | null
    if (saved && IMAGE_PAGES.includes(saved)) return saved
  } catch {
    /* no storage: the default */
  }
  return 'a4'
}

/** The last slider position, if this browser kept it (storage may be unavailable). */
function savedThumbSize(): number {
  try {
    const saved = Number(localStorage.getItem(THUMB_SIZE_KEY))
    if (saved >= THUMB_SIZE.min && saved <= THUMB_SIZE.max) return saved
  } catch {
    /* no storage: the default */
  }
  return THUMB_SIZE.default
}

/** Pages per sheet of an N-up layout (2 when unspecified, the engine's default). */
export function perSheet(layout: NUpOptions['layout']): number {
  if (layout === undefined) return 2
  return typeof layout === 'number' ? layout : layout.rows * layout.cols
}

/**
 * The choices kept in this browser: the page and margin new photos get, and
 * the size of the thumbnails.
 */
export function createPreferences() {
  /**
   * The page a JPEG gets when opened or inserted (see `ImagePage`), and the
   * margin around it: the defaults, remembered. Each photo page can then be
   * put on another page or margin (`setPhotoPage`), and that choice made
   * the new default.
   */
  const imagePage = ref<ImagePage>(savedImagePage())
  const imageMargin = ref(savedImageMargin())
  watch([imagePage, imageMargin], ([page, margin]) => {
    try {
      localStorage.setItem(IMAGE_PAGE_KEY, page)
      localStorage.setItem(IMAGE_MARGIN_KEY, String(margin))
    } catch {
      /* not kept: fine */
    }
  })
  const imagePageOptions = (page: ImagePage = imagePage.value, marginMm = imageMargin.value) =>
    page === 'native'
      ? { pageSize: 'native' as const }
      : { pageSize: page, orientation: 'auto' as const, margin: marginMm * POINTS_PER_MM }

  /** Card width chosen with the header's slider, in CSS pixels. */
  const thumbSize = ref(savedThumbSize())
  const previewScale = computed(() => previewScaleFor(thumbSize.value))
  watch(thumbSize, (size) => {
    try {
      localStorage.setItem(THUMB_SIZE_KEY, String(size))
    } catch {
      /* not kept: fine */
    }
  })

  return { imagePage, imageMargin, imagePageOptions, thumbSize, previewScale }
}

export type Preferences = ReturnType<typeof createPreferences>
