import {
  computed,
  markRaw,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
  type Ref,
  type ShallowRef,
} from 'vue'
import type { PageId } from 'pdfrs-editor'

import { useEditorStore, type DocumentState, type ViewerZoom } from '@/stores/editor'

/** Breathing room around the page, matching the `p-10` of the stage. */
const STAGE_PADDING = 40
/** Highest render scale asked of the wasm renderer (a 4x A4 is ~2400 x 3400 px). */
const MAX_RENDER_SCALE = 4

export interface Shown {
  /** The thumbnail standing in (placeholder), as an image URL. */
  url: string | null
  /**
   * The full render, drawn into the canvas: raw pixels, with no PNG to
   * decode. It belongs to the model's cache, which may close it later - by
   * then the canvas holds its own copy.
   */
  bitmap: ImageBitmap | null
  /** The bitmap's size in pixels, read while it was open. */
  pixelWidth: number
  pixelHeight: number
  /** The page's size in PDF points, before the pending rotation. */
  width: number
  height: number
  /** The scale the image was rendered at (pixels per point). */
  scale: number
  /** A blown-up thumbnail standing in while the real render is on its way. */
  placeholder: boolean
}

/**
 * The page on show in the full-size viewer: the thumbnail standing in at
 * once, then the full render drawn into `canvas`, sharp at the current
 * zoom; drawn again when the document changes under it, and the
 * neighbours rendered ahead so the arrow keys feel instant. `scroller` is
 * the stage: its size is what "fit" fits the page to.
 */
export function usePageRender(
  props: Readonly<{ doc: DocumentState; pageId: PageId }>,
  view: {
    /** The page's position in the document, for its neighbours. */
    index: Readonly<Ref<number>>
    /** Turned a quarter: the page's sides swap. */
    sideways: Readonly<Ref<boolean>>
    scroller: Readonly<ShallowRef<HTMLElement | null>>
    canvas: Readonly<ShallowRef<HTMLCanvasElement | null>>
  },
) {
  const store = useEditorStore()
  const { index, sideways, scroller, canvas } = view

  const dpr = window.devicePixelRatio || 1

  const shown = ref<Shown | null>(null)
  const error = ref<string | null>(null)

  // --- Zoom ---------------------------------------------------------------
  // 100% is one PDF point per CSS pixel, as in desktop PDF viewers. "Fit"
  // scales the page, as rotated, to the space the stage has.

  const stage = ref({ width: 0, height: 0 })
  let resizeObserver: ResizeObserver | null = null

  /** The rotated page's size in points: what has to fit. */
  const box = computed(() => {
    if (!shown.value) return null
    const { width, height } = shown.value
    return sideways.value ? { width: height, height: width } : { width, height }
  })

  const zoom = computed(() => {
    if (store.viewerZoom === 'actual' || !box.value) return 1
    const fit = Math.min(stage.value.width / box.value.width, stage.value.height / box.value.height)
    return fit > 0 ? fit : 1
  })

  /**
   * Pixels per point the image needs to look sharp at the current zoom on
   * this screen. Rounded up to half steps so small resizes reuse the model's
   * render cache instead of asking for a new scale each time.
   */
  const neededScale = computed(() =>
    Math.min(MAX_RENDER_SCALE, Math.ceil(dpr * zoom.value * 2) / 2),
  )

  function setZoom(mode: ViewerZoom) {
    store.viewerZoom = mode
  }

  // --- Loading ------------------------------------------------------------

  let request = 0

  async function decodedSize(url: string, scale: number) {
    const img = new Image()
    img.src = url
    await img.decode()
    return { width: img.naturalWidth / scale, height: img.naturalHeight / scale }
  }

  async function render(id: PageId, scale: number, isCurrent: () => boolean) {
    const image = await store.renderPageImage(id, scale)
    if (!isCurrent()) return
    shown.value = {
      url: null,
      // Not made reactive: a proxy of it can't be drawn.
      bitmap: markRaw(image.bitmap),
      pixelWidth: image.width,
      pixelHeight: image.height,
      width: image.width / scale,
      height: image.height / scale,
      scale,
      placeholder: false,
    }
  }

  // The full render goes into the canvas once Vue has sized it (setting its
  // width or height clears it).
  watch(
    [shown, canvas],
    ([value, element]) => {
      // A bitmap the model's cache has closed since (width 0) can't be drawn:
      // the canvas keeps what it had.
      if (!element || !value?.bitmap || value.bitmap.width === 0) return
      element.getContext('2d')?.drawImage(value.bitmap, 0, 0)
    },
    { flush: 'post' },
  )

  async function show(id: PageId) {
    const token = ++request
    const isCurrent = () => token === request
    // Pages of a document are usually all the same size, so the scale needed
    // for the previous one is the best guess for this one too.
    const scale = shown.value?.placeholder === false ? neededScale.value : dpr
    shown.value = null
    error.value = null

    // The thumbnail, if the card already has one, gives the page's size at
    // once and something to look at while the full render runs.
    const thumbnail = props.doc.previews[id]
    if (thumbnail) {
      const thumbnailScale = store.previewScale
      decodedSize(thumbnail, thumbnailScale)
        .then((size) => {
          if (isCurrent() && !shown.value) {
            shown.value = {
              url: thumbnail,
              bitmap: null,
              pixelWidth: 0,
              pixelHeight: 0,
              ...size,
              scale: thumbnailScale,
              placeholder: true,
            }
          }
        })
        .catch(() => {})
    }

    try {
      await render(id, scale, isCurrent)
    } catch (err) {
      if (isCurrent()) error.value = err instanceof Error ? err.message : String(err)
      return
    }

    // Warm the cache for the neighbours, so the arrow keys feel instant.
    for (const delta of [1, -1]) {
      const neighbour = props.doc.pages[index.value + delta]
      if (neighbour && isCurrent()) void store.renderPageImage(neighbour.id, scale).catch(() => {})
    }
  }

  // The document changed under the page on show (an image moved here, an
  // undo...): drawn again, the old picture kept until the new one is ready.
  watch(
    () => props.doc.baselineVersion,
    () => {
      const token = ++request
      render(
        props.pageId,
        shown.value?.placeholder === false ? neededScale.value : dpr,
        () => token === request,
      ).catch((err) => {
        if (token === request) error.value = err instanceof Error ? err.message : String(err)
      })
    },
  )

  watch(
    () => props.pageId,
    async (id) => {
      await show(id)
      await nextTick()
      scroller.value?.scrollTo({ top: 0, left: 0 })
    },
    { immediate: true },
  )

  // Zooming in past what the current render can show sharply (fit on a big
  // window, or a page that turned out bigger than guessed): render again,
  // sharper. Never downgrades - a sharper image only costs memory.
  watch(neededScale, (scale) => {
    const current = shown.value
    if (!current || current.placeholder || scale <= current.scale) return
    const token = request
    render(props.pageId, scale, () => token === request).catch(() => {})
  })

  onMounted(() => {
    const el = scroller.value
    if (!el) return
    resizeObserver = new ResizeObserver(() => {
      stage.value = {
        width: el.clientWidth - 2 * STAGE_PADDING,
        height: el.clientHeight - 2 * STAGE_PADDING,
      }
    })
    resizeObserver.observe(el)
  })

  onBeforeUnmount(() => {
    resizeObserver?.disconnect()
  })

  return { shown, error, box, zoom, setZoom }
}
