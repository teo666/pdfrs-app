<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { AnnotationId, PageId } from 'pdfrs-editor'

import AnnotationLayer from './AnnotationLayer.vue'
import AppIcon from './AppIcon.vue'
import ImageLayer from './ImageLayer.vue'
import SignaturePanel from './SignaturePanel.vue'
import TextEditor from './TextEditor.vue'
import { layoutText, type TextContent } from 'pdfrs-editor'
import { formatBytes, pagesLabel } from '@/lib/format'
import { usePageRender } from '@/composables/usePageRender'
import { usePendingPlacement } from '@/composables/usePendingPlacement'
import {
  PHOTO_MARGINS_MM,
  useEditorStore,
  type DocumentState,
  type ImagePage,
  type ViewerZoom,
} from '@/stores/editor'

const props = defineProps<{ doc: DocumentState; pageId: PageId }>()
const store = useEditorStore()
const { t, locale } = useI18n()

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const scroller = useTemplateRef<HTMLElement>('scroller')
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')

const index = computed(() => props.doc.pages.findIndex((p) => p.id === props.pageId))
const page = computed(() => props.doc.pages[index.value])
const total = computed(() => props.doc.pages.length)
const rotation = computed(() => page.value?.pendingRotation ?? 0)
const sideways = computed(() => rotation.value % 180 !== 0)

// --- Signatures ----------------------------------------------------------

const signing = ref(false)
const selectedAnnotation = ref<AnnotationId | null>(null)
const pageAnnotations = computed(() => props.doc.annotations[props.pageId] ?? [])
const selected = computed(() =>
  pageAnnotations.value.find((a) => a.id === selectedAnnotation.value),
)

function removeSelectedAnnotation() {
  if (selectedAnnotation.value === null) return
  store.removeAnnotation(selectedAnnotation.value)
  selectedAnnotation.value = null
}

// Selection is per page; an undo can also take the selected one away.
watch(
  () => props.pageId,
  () => (selectedAnnotation.value = null),
)
watch(pageAnnotations, (list) => {
  if (!list.some((a) => a.id === selectedAnnotation.value)) selectedAnnotation.value = null
})

// --- A page made from a photo: which page it's on --------------------------

const photoPage = computed(() => props.doc.photoPages[props.pageId])
/** `label` is a message key. */
const photoPageOptions: { value: ImagePage; label: string }[] = [
  { value: 'a4', label: 'viewer.pageViewer.photo.a4' },
  { value: 'letter', label: 'viewer.pageViewer.photo.letter' },
  { value: 'native', label: 'viewer.pageViewer.photo.native' },
]
const marginLabel = (mm: number) =>
  mm === 0
    ? t('viewer.pageViewer.photo.noMargin')
    : t('viewer.pageViewer.photo.marginCm', { cm: (mm / 10).toLocaleString(locale.value) })
/** The photo isn't on the page and margin new photos get. */
const photoNotDefault = computed(
  () =>
    !!photoPage.value &&
    (photoPage.value.page !== store.imagePage ||
      (photoPage.value.page !== 'native' && photoPage.value.marginMm !== store.imageMargin)),
)

function usePhotoPageAsDefault() {
  if (!photoPage.value) return
  store.imagePage = photoPage.value.page
  if (photoPage.value.page !== 'native') store.imageMargin = photoPage.value.marginMm
}

// --- Images already in the PDF -------------------------------------------

/** Outlines of the page's images, clickable; on with the Immagini tool, or from its list. */
const showingImages = ref(store.activeTool === 'images' || store.focusedImage !== null)
const selectedPlacement = ref<string | null>(null)
const pagePlacements = computed(() => props.doc.imagePlacements[props.pageId] ?? [])
const placement = computed(() => pagePlacements.value.find((p) => p.id === selectedPlacement.value))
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

// --- The page on show, and what a tool asked to place on it -------------

const { shown, error, box, zoom, setZoom } = usePageRender(props, {
  index,
  sideways,
  scroller,
  canvas,
})
const { placeSignature } = usePendingPlacement(props, shown, selectedAnnotation)

// --- Editing a text already placed ----------------------------------------

const editingText = ref(false)
const textDraft = ref<TextContent | null>(null)

function startEditingText() {
  if (selected.value?.text) {
    textDraft.value = { ...selected.value.text }
    editingText.value = true
  }
}

/**
 * Applies the edited text. The font size stays what it is on the page: the
 * box grows or shrinks with the text instead (and a stretched box keeps its
 * stretch).
 */
function applyTextEdit() {
  const annotation = selected.value
  const draft = textDraft.value
  if (!annotation?.text || !draft || !draft.text.trim() || !shown.value) return
  const before = layoutText(annotation.text.text, annotation.text)
  const after = layoutText(draft.text, draft)
  const width = Math.min(1, (annotation.width * after.width) / before.width)
  const height =
    annotation.height === null ? null : (annotation.height * after.height) / before.height
  store.updateText(annotation.id, draft, { width, height })
  editingText.value = false
}

watch(selectedAnnotation, () => (editingText.value = false))

// --- Keyboard & lifecycle -----------------------------------------------

function onKeyDown(event: KeyboardEvent) {
  // Typing fields keep their keys; a checkbox (the "all pages" one) doesn't
  // need the arrows, which keep turning pages.
  if ((event.target as HTMLElement | null)?.closest('textarea, input:not([type="checkbox"])'))
    return
  // Undo/redo work in here too: signatures are edited in the viewer.
  if (event.metaKey || event.ctrlKey) {
    const key = event.key.toLowerCase()
    if (key === 'z' || key === 'y') {
      event.preventDefault()
      if (key === 'y' || event.shiftKey) store.redo()
      else store.undo()
    }
    return
  }
  if (event.altKey) return
  if ((event.key === 'Delete' || event.key === 'Backspace') && selectedAnnotation.value !== null) {
    event.preventDefault()
    removeSelectedAnnotation()
    return
  }
  if ((event.key === 'Delete' || event.key === 'Backspace') && placement.value) {
    event.preventDefault()
    removeSelectedImage()
    return
  }
  const steps: Record<string, number> = {
    ArrowRight: 1,
    ArrowLeft: -1,
    PageDown: 1,
    PageUp: -1,
    Home: -Infinity,
    End: Infinity,
  }
  const zooms: Record<string, ViewerZoom> = { '0': 'fit', '1': 'actual' }
  if (event.key in steps) {
    event.preventDefault()
    store.stepViewer(steps[event.key]!)
  } else if (event.key in zooms) {
    event.preventDefault()
    setZoom(zooms[event.key]!)
  }
}

// Esc fires "cancel" on a modal <dialog>: the store decides, the dialog just
// reflects it. With a signature selected, Esc first just deselects it.
function onCancel(event: Event) {
  event.preventDefault()
  if (editingText.value) editingText.value = false
  else if (selectedAnnotation.value !== null) selectedAnnotation.value = null
  else if (selectedPlacement.value !== null) selectedPlacement.value = null
  else store.closeViewer()
}

onMounted(() => {
  dialog.value?.showModal()
})

// Closed while still in the document, so the browser hands focus back to
// the card that opened it.
onBeforeUnmount(() => {
  dialog.value?.close()
})

/** `label` is a message key. */
const zoomOptions: { mode: ViewerZoom; label: string; key: string }[] = [
  { mode: 'fit', label: 'viewer.pageViewer.zoom.fit', key: '0' },
  { mode: 'actual', label: 'viewer.pageViewer.zoom.actual', key: '1' },
]
</script>

<template>
  <dialog
    ref="dialog"
    class="m-0 h-dvh max-h-none w-dvw max-w-none bg-transparent p-0 text-white backdrop:bg-black/80"
    :aria-label="t('viewer.pageViewer.dialog')"
    @cancel="onCancel"
    @keydown="onKeyDown"
  >
    <div class="flex h-full flex-col">
      <header class="flex items-center gap-3 bg-black/50 px-4 py-2.5 backdrop-blur">
        <span class="font-semibold whitespace-nowrap">{{
          t('viewer.pageViewer.header.page', { page: index + 1, total })
        }}</span>
        <span
          v-if="page && page.originalNumber != null && page.originalNumber !== index + 1"
          class="text-white/60 whitespace-nowrap"
        >
          {{ t('viewer.pageViewer.header.was', { page: page.originalNumber }) }}
        </span>
        <button
          v-if="rotation && page"
          type="button"
          class="flex cursor-pointer items-center gap-1 rounded-full bg-white/15 py-px pr-1.5 pl-2 text-xs font-semibold transition-colors hover:bg-white/30 disabled:cursor-default disabled:opacity-60"
          :aria-label="t('viewer.pageViewer.header.resetRotation', { degrees: rotation })"
          :title="t('viewer.pageViewer.header.resetRotation', { degrees: rotation })"
          :disabled="doc.busy"
          @click="store.resetRotation(page.id)"
        >
          {{ rotation }}°
          <AppIcon name="close" :size="12" />
        </button>
        <span
          v-if="page?.markedForDeletion"
          class="rounded-full bg-danger px-2 text-xs font-semibold whitespace-nowrap text-white"
        >
          {{ t('viewer.pageViewer.header.markedForDeletion') }}
        </span>
        <span class="ml-auto truncate text-white/60 max-md:hidden">{{ doc.name }}</span>

        <button
          class="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors max-md:ml-auto"
          :class="signing ? 'bg-white text-black' : 'bg-white/10 hover:bg-white/20'"
          :aria-pressed="signing"
          @click="signing = !signing"
        >
          <AppIcon name="pen" :size="14" />
          {{ t('viewer.pageViewer.header.sign') }}
        </button>
        <button
          class="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors"
          :class="showingImages ? 'bg-white text-black' : 'bg-white/10 hover:bg-white/20'"
          :aria-pressed="showingImages"
          :title="t('viewer.pageViewer.header.imagesTitle')"
          @click="showingImages = !showingImages"
        >
          <AppIcon name="images" :size="14" />
          {{ t('viewer.pageViewer.header.images') }}
        </button>

        <div
          class="flex shrink-0 rounded-md bg-white/10 p-0.5 max-md:ml-auto"
          role="group"
          :aria-label="t('viewer.pageViewer.zoom.group')"
        >
          <button
            v-for="option in zoomOptions"
            :key="option.mode"
            class="cursor-pointer rounded px-2.5 py-1 text-xs font-semibold transition-colors"
            :class="
              store.viewerZoom === option.mode
                ? 'bg-white text-black'
                : 'text-white/75 hover:text-white'
            "
            :aria-pressed="store.viewerZoom === option.mode"
            :title="t('viewer.pageViewer.zoom.title', { label: t(option.label), key: option.key })"
            @click="setZoom(option.mode)"
          >
            {{ t(option.label) }}
          </button>
        </div>

        <button
          class="grid size-8 shrink-0 cursor-pointer place-items-center rounded-md hover:bg-white/15"
          :aria-label="t('viewer.pageViewer.header.close')"
          :title="t('viewer.pageViewer.header.closeTitle')"
          @click="store.closeViewer()"
        >
          <AppIcon name="close" />
        </button>
      </header>

      <div class="relative flex min-h-0 flex-1">
        <!-- Clicking the dark area around the page closes the viewer. -->
        <div class="relative flex min-w-0 flex-1">
          <div
            ref="scroller"
            class="relative min-w-0 flex-1 overflow-auto"
            @click.self="store.closeViewer()"
          >
            <div
              class="flex min-h-full w-max min-w-full items-center justify-center p-10"
              @click.self="store.closeViewer()"
            >
              <!--
            A rotated element keeps its unrotated layout box, so the box is
            sized by hand (sides swapped a quarter turn) and the page - image
            and signatures together - is centred and turned inside it.
          -->
              <div
                v-if="shown && box"
                class="relative shrink-0"
                :style="{ width: `${box.width * zoom}px`, height: `${box.height * zoom}px` }"
              >
                <div
                  class="absolute top-1/2 left-1/2"
                  :style="{
                    width: `${shown.width * zoom}px`,
                    height: `${shown.height * zoom}px`,
                    transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
                  }"
                >
                  <img
                    v-if="shown.url"
                    :src="shown.url"
                    :alt="t('viewer.pageViewer.pageAlt', { page: index + 1 })"
                    class="block size-full max-w-none bg-white shadow-2xl transition-[filter] duration-200"
                    :class="{
                      'blur-[2px]': shown.placeholder,
                      'opacity-50': page?.markedForDeletion,
                    }"
                    :data-full="!shown.placeholder"
                    draggable="false"
                  />
                  <canvas
                    v-else
                    ref="canvas"
                    :width="shown.pixelWidth"
                    :height="shown.pixelHeight"
                    role="img"
                    :aria-label="t('viewer.pageViewer.pageAlt', { page: index + 1 })"
                    class="block size-full max-w-none bg-white shadow-2xl"
                    :class="{ 'opacity-50': page?.markedForDeletion }"
                    :data-full="!shown.placeholder"
                  />
                  <AnnotationLayer
                    :annotations="pageAnnotations"
                    :rotation="rotation"
                    :page-width="shown.width * zoom"
                    :page-height="shown.height * zoom"
                    :selected-id="selectedAnnotation"
                    @select="selectedAnnotation = $event"
                    @change="(id, change) => store.updateAnnotation(id, change)"
                    @remove="(id) => (store.removeAnnotation(id), (selectedAnnotation = null))"
                    @edit="(id) => ((selectedAnnotation = id), startEditingText())"
                  />
                  <ImageLayer
                    :placements="pagePlacements"
                    :interactive="showingImages"
                    :selected-id="selectedPlacement"
                    :rotation="rotation"
                    :page-width="shown.width * zoom"
                    :page-height="shown.height * zoom"
                    :ghost-url="placementPicture"
                    @select="selectPlacement"
                    @move="(id, box, turn) => store.moveImage(id, box, turn)"
                  />
                </div>
              </div>
              <p v-else-if="error" class="text-white/80">{{ error }}</p>
              <div
                v-else
                class="size-10 animate-spin rounded-full border-4 border-white/20 border-t-white"
                role="status"
                :aria-label="t('viewer.pageViewer.loading')"
              />
            </div>
          </div>

          <!-- A photo's page: A4, Letter or its own size; and the default for the next ones. -->
          <div
            v-if="photoPage"
            class="absolute top-3 left-1/2 z-10 flex max-w-[calc(100%-2rem)] -translate-x-1/2 flex-wrap items-center gap-x-3 gap-y-1.5 rounded-card bg-black/80 px-3 py-2 text-xs shadow-lift backdrop-blur"
            role="group"
            :aria-label="t('viewer.pageViewer.photo.group')"
          >
            <span class="flex items-center gap-2">
              <span class="font-semibold">{{ t('viewer.pageViewer.photo.on') }}</span>
              <div
                class="flex rounded-md bg-white/10 p-0.5"
                role="group"
                :aria-label="t('viewer.pageViewer.photo.page')"
              >
                <button
                  v-for="option in photoPageOptions"
                  :key="option.value"
                  class="cursor-pointer rounded px-2.5 py-1 font-semibold transition-colors disabled:cursor-default"
                  :class="
                    photoPage.page === option.value
                      ? 'bg-white text-black'
                      : 'text-white/75 hover:text-white'
                  "
                  :aria-pressed="photoPage.page === option.value"
                  :disabled="doc.busy"
                  @click="store.setPhotoPage(pageId, { page: option.value })"
                >
                  {{ t(option.label) }}
                </button>
              </div>
            </span>
            <!-- The white around the photo: only a page of a set size has any. -->
            <span v-if="photoPage.page !== 'native'" class="flex items-center gap-2">
              <span class="font-semibold">{{ t('viewer.pageViewer.photo.margin') }}</span>
              <div
                class="flex rounded-md bg-white/10 p-0.5"
                role="group"
                :aria-label="t('viewer.pageViewer.photo.margin')"
              >
                <button
                  v-for="mm in PHOTO_MARGINS_MM"
                  :key="mm"
                  class="cursor-pointer rounded px-2.5 py-1 font-semibold transition-colors disabled:cursor-default"
                  :class="
                    photoPage.marginMm === mm
                      ? 'bg-white text-black'
                      : 'text-white/75 hover:text-white'
                  "
                  :aria-pressed="photoPage.marginMm === mm"
                  :disabled="doc.busy"
                  @click="store.setPhotoPage(pageId, { marginMm: mm })"
                >
                  {{ marginLabel(mm) }}
                </button>
              </div>
            </span>
            <button
              v-if="photoNotDefault"
              class="cursor-pointer rounded-md px-2 py-1 font-semibold text-white/80 hover:bg-white/10 hover:text-white"
              :title="t('viewer.pageViewer.photo.useAsDefaultTitle')"
              @click="usePhotoPageAsDefault"
            >
              {{ t('viewer.pageViewer.photo.useAsDefault') }}
            </button>
            <span v-else class="text-white/50">{{ t('viewer.pageViewer.photo.isDefault') }}</span>
          </div>

          <!-- What applies to the selected signature: this page, or all of them. -->
          <div
            v-if="selected"
            class="absolute bottom-4 left-1/2 z-10 flex max-w-[calc(100%-2rem)] -translate-x-1/2 flex-wrap items-center gap-x-4 gap-y-1.5 rounded-card bg-black/80 px-4 py-2.5 text-sm shadow-lift backdrop-blur"
            :class="{
              // On narrow screens the signature panel floats over the right
              // side: the bar takes the space left of it.
              'max-md:right-76 max-md:left-4 max-md:max-w-none max-md:translate-x-0': signing,
            }"
            role="group"
            :aria-label="
              selected.kind === 'image'
                ? t('viewer.pageViewer.selected.image')
                : selected.kind === 'text'
                  ? t('viewer.pageViewer.selected.text')
                  : t('viewer.pageViewer.selected.signature')
            "
          >
            <label class="flex cursor-pointer items-center gap-2 font-semibold">
              <input
                type="checkbox"
                class="size-4 cursor-pointer accent-accent"
                :checked="selected.linked"
                @change="
                  store.setOnAllPages(selected.id, ($event.target as HTMLInputElement).checked)
                "
              />
              {{ t('viewer.pageViewer.selected.onAllPages') }}
              <span v-if="selected.linked" class="font-normal text-white/60">
                ({{ store.linkedCopies(selected.group) }})
              </span>
            </label>
            <span class="text-xs text-white/60">
              {{
                selected.linked
                  ? t('viewer.pageViewer.selected.linked')
                  : selected.group !== null
                    ? t('viewer.pageViewer.selected.unlinked')
                    : t('viewer.pageViewer.selected.single')
              }}
            </span>
            <button
              v-if="selected.kind === 'text'"
              class="cursor-pointer rounded-md px-2 py-1 text-xs font-semibold hover:bg-white/10"
              :title="t('viewer.pageViewer.selected.editTextTitle')"
              @click="startEditingText"
            >
              {{ t('viewer.pageViewer.selected.editText') }}
            </button>
            <button
              v-if="selected.height !== null"
              class="cursor-pointer rounded-md px-2 py-1 text-xs font-semibold hover:bg-white/10"
              :title="t('viewer.pageViewer.selected.resetProportionsTitle')"
              @click="store.updateAnnotation(selected.id, { height: null })"
            >
              {{ t('viewer.pageViewer.selected.resetProportions') }}
            </button>
            <button
              class="cursor-pointer rounded-md px-2 py-1 text-xs font-semibold text-danger hover:bg-white/10"
              @click="removeSelectedAnnotation"
            >
              {{
                selected.linked
                  ? t('viewer.pageViewer.selected.removeLinked', {
                      count: store.linkedCopies(selected.group),
                    })
                  : t('viewer.pageViewer.selected.remove')
              }}
            </button>
          </div>
        </div>

        <!-- The selected image of the PDF: remove it here or everywhere, put it back, download it. -->
        <div
          v-if="placement && placementImage && !selected"
          class="absolute bottom-4 left-1/2 z-10 flex max-w-[calc(100%-2rem)] -translate-x-1/2 flex-wrap items-center gap-x-4 gap-y-1.5 rounded-card bg-black/80 px-4 py-2.5 text-sm shadow-lift backdrop-blur"
          role="group"
          :aria-label="t('viewer.pageViewer.pdfImage.group')"
        >
          <span class="font-semibold">{{ t('viewer.pageViewer.pdfImage.title') }}</span>
          <span class="text-xs text-white/60">
            {{
              t('viewer.pageViewer.pdfImage.details', {
                width: placementImage.width,
                height: placementImage.height,
                format: placementImage.format.toUpperCase(),
                size: formatBytes(placementImage.bytes),
                pages: pagesLabel(placementImage.pages),
              })
            }}
          </span>
          <span
            v-if="!placement.removed"
            class="basis-full text-xs text-white/70"
            :class="{ 'text-warning': placement.clipped && !placement.sharedPages.length }"
          >
            {{
              placement.sharedPages.length
                ? t('viewer.pageViewer.pdfImage.cannotMove')
                : placement.clipped
                  ? t('viewer.pageViewer.pdfImage.clipped')
                  : t('viewer.pageViewer.pdfImage.moveHint')
            }}
          </span>
          <template v-if="placement.removed">
            <span class="rounded-full bg-danger px-2 text-xs font-semibold">{{
              t('viewer.pageViewer.pdfImage.removed')
            }}</span>
            <button
              class="cursor-pointer rounded-md px-2 py-1 text-xs font-semibold hover:bg-white/10"
              @click="store.restoreImages([placement.id])"
            >
              {{ t('viewer.pageViewer.pdfImage.restore') }}
            </button>
          </template>
          <template v-else>
            <button
              class="cursor-pointer rounded-md px-2 py-1 text-xs font-semibold text-danger hover:bg-white/10"
              :title="
                placement.sharedPages.length
                  ? t('viewer.pageViewer.pdfImage.sharedTitle')
                  : undefined
              "
              @click="removeSelectedImage"
            >
              {{
                placement.sharedPages.length
                  ? t('viewer.pageViewer.pdfImage.removeShared', {
                      count: placement.sharedPages.length,
                    })
                  : t('viewer.pageViewer.pdfImage.removeHere')
              }}
            </button>
            <button
              v-if="placementImage.placements.length > 1"
              class="cursor-pointer rounded-md px-2 py-1 text-xs font-semibold text-danger hover:bg-white/10"
              @click="store.removeImages(placementImage.placements)"
            >
              {{
                t('viewer.pageViewer.pdfImage.removeEverywhere', {
                  pages: pagesLabel(placementImage.pages),
                })
              }}
            </button>
          </template>
          <button
            class="flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold hover:bg-white/10"
            @click="store.downloadImage(placementImage.key)"
          >
            <AppIcon name="download" :size="14" />
            {{ t('viewer.pageViewer.pdfImage.download') }}
          </button>
        </div>

        <SignaturePanel v-if="signing" @place="placeSignature" @close="signing = false" />

        <!-- Editing the selected text, over the right side of the page area. -->
        <aside
          v-if="editingText && textDraft"
          class="absolute top-3 right-3 z-20 flex max-h-[calc(100%-1.5rem)] w-80 flex-col gap-3 overflow-y-auto rounded-card bg-surface p-4 text-fg shadow-lift"
          :aria-label="t('viewer.pageViewer.textEdit.panel')"
        >
          <TextEditor v-model="textDraft" />
          <div class="flex gap-1.5">
            <button
              class="flex-1 cursor-pointer rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-fg disabled:cursor-default disabled:opacity-45"
              :disabled="!textDraft.text.trim()"
              @click="applyTextEdit"
            >
              {{ t('viewer.pageViewer.textEdit.apply') }}
            </button>
            <button
              class="cursor-pointer rounded-md px-3 py-1.5 text-sm text-fg-muted hover:bg-surface-muted"
              @click="editingText = false"
            >
              {{ t('viewer.pageViewer.textEdit.cancel') }}
            </button>
          </div>
        </aside>
      </div>
    </div>

    <button
      class="fixed top-1/2 left-4 grid size-11 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-black/55 hover:bg-black/75 disabled:cursor-default disabled:opacity-25"
      :aria-label="t('viewer.pageViewer.previous')"
      :title="t('viewer.pageViewer.previousTitle')"
      :disabled="index <= 0"
      @click="store.stepViewer(-1)"
    >
      <AppIcon name="chevron-left" :size="24" />
    </button>
    <button
      class="fixed top-1/2 grid size-11 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-black/55 hover:bg-black/75 disabled:cursor-default disabled:opacity-25"
      :class="signing ? 'right-76 max-md:right-4' : 'right-4'"
      :aria-label="t('viewer.pageViewer.next')"
      :title="t('viewer.pageViewer.nextTitle')"
      :disabled="index >= total - 1"
      @click="store.stepViewer(1)"
    >
      <AppIcon name="chevron-right" :size="24" />
    </button>
  </dialog>
</template>
