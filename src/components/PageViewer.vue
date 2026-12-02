<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { AnnotationId, PageId, TextContent } from 'pdfrs-editor'

import AnnotationBar from './AnnotationBar.vue'
import AnnotationLayer from './AnnotationLayer.vue'
import AppIcon from './AppIcon.vue'
import CropBar from './CropBar.vue'
import CropLayer from './CropLayer.vue'
import FormLayer from './FormLayer.vue'
import ImageLayer from './ImageLayer.vue'
import PdfImageBar from './PdfImageBar.vue'
import PhotoPageBar from './PhotoPageBar.vue'
import RedactBar from './RedactBar.vue'
import RedactLayer from './RedactLayer.vue'
import SearchBar from './SearchBar.vue'
import SearchHighlights from './SearchHighlights.vue'
import SignaturePanel from './SignaturePanel.vue'
import TextEditPanel from './TextEditPanel.vue'
import TextSelectLayer from './TextSelectLayer.vue'
import ViewerHeader from './ViewerHeader.vue'
import { useCropDraft } from '@/composables/useCropDraft'
import { usePageRender } from '@/composables/usePageRender'
import { usePdfImageSelection } from '@/composables/usePdfImageSelection'
import { usePendingPlacement } from '@/composables/usePendingPlacement'
import { useEditorStore, type DocumentState, type ViewerZoom } from '@/stores/editor'

const props = defineProps<{ doc: DocumentState; pageId: PageId }>()
const store = useEditorStore()
const { t } = useI18n()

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

// --- Images already in the PDF -------------------------------------------

const {
  showingImages,
  selectedPlacement,
  pagePlacements,
  placement,
  placementImage,
  selectPlacement,
  placementPicture,
  removeSelectedImage,
} = usePdfImageSelection(props, selectedAnnotation)

// --- The page on show, and what a tool asked to place on it -------------

const { shown, error, box, zoom, setZoom } = usePageRender(props, {
  index,
  sideways,
  scroller,
  canvas,
})
const { placeSignature } = usePendingPlacement(props, shown, selectedAnnotation)

// --- Cropping ------------------------------------------------------------

const {
  rect: cropRect,
  scope: cropScope,
  changed: cropChanged,
  selected: cropSelected,
  shown: cropShown,
  apply: applyCrop,
  cancel: cancelCrop,
  nudge: nudgeCrop,
} = useCropDraft(props)

// The crop box takes the page over: nothing else stays selected under it.
watch(
  () => store.cropping,
  (cropping) => {
    if (!cropping) return
    selectedAnnotation.value = null
    selectedPlacement.value = null
    signing.value = false
    store.redacting = false
  },
  { immediate: true },
)

// --- Redaction -----------------------------------------------------------

/** The areas of this page marked to be redacted. */
const pageMarks = computed(() => props.doc.redactions[props.pageId] ?? [])

// Drawing marks takes the pointer: nothing else stays selected or out.
watch(
  () => store.redacting,
  (redacting) => {
    if (!redacting) return
    selectedAnnotation.value = null
    selectedPlacement.value = null
    signing.value = false
    showingImages.value = false
    store.cropping = false
  },
  { immediate: true },
)

// --- Text: the search's matches, and selecting it -------------------------

/** The search's matches on this page, and the one being shown if it's here. */
const pageHits = computed(() => store.searchHits[props.pageId] ?? [])
const currentHit = computed(() => {
  const match = store.search.matches[store.search.current]
  return match?.page === props.pageId ? match.rects : []
})
// The match being shown is brought into view (the page can be bigger than the window).
watch(
  [currentHit, shown],
  async () => {
    await nextTick()
    scroller.value
      ?.querySelector('[data-search-current]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  },
  { flush: 'post' },
)

/** The text can be selected while no tool that uses the pointer on the page is out. */
const textSelectable = computed(
  () => !signing.value && !showingImages.value && !store.cropping && !store.redacting,
)

// --- Form fields ---------------------------------------------------------

/** The form's boxes on this page. */
const pageWidgets = computed(() => props.doc.formWidgets[props.pageId] ?? [])
/** The fields can be filled in: not while another tool has the page. */
const formShown = computed(
  () =>
    pageWidgets.value.length > 0 &&
    props.doc.form !== null &&
    !store.cropping &&
    !store.redacting &&
    !showingImages.value,
)
/** Where the focus goes in this page's fields: a field (from the tool), or the first or last (Tab from another page). */
const formFocus = ref<{ name: string; index: number } | 'first' | 'last' | null>(null)
/** Tab left a page: where the focus goes on the next one, once it shows. */
let edgeOnArrival: 'first' | 'last' | null = null

watch(
  () => store.focusField,
  (target) => {
    if (target) formFocus.value = { name: target.name, index: target.index }
  },
  { immediate: true },
)
watch(
  () => props.pageId,
  () => {
    formFocus.value = edgeOnArrival
    edgeOnArrival = null
  },
)

function onFormFocused() {
  formFocus.value = null
  store.focusField = null
}

/** Tab out of this page's fields: the next (or previous) page with fields, its first (last) one. */
function leaveFields(direction: 1 | -1) {
  const pages = props.doc.pages
  for (let at = index.value + direction; at >= 0 && at < pages.length; at += direction) {
    const page = pages[at]!
    if ((props.doc.formWidgets[page.id] ?? []).length > 0) {
      edgeOnArrival = direction === 1 ? 'first' : 'last'
      store.openViewer(page.id)
      return
    }
  }
}

// --- Editing a text already placed ----------------------------------------

const editingText = ref(false)
const textDraft = ref<TextContent | null>(null)

function startEditingText() {
  if (selected.value?.text) {
    textDraft.value = { ...selected.value.text }
    editingText.value = true
  }
}

watch(selectedAnnotation, () => (editingText.value = false))

// --- Keyboard & lifecycle -----------------------------------------------

function onKeyDown(event: KeyboardEvent) {
  // Typing fields keep their keys; a checkbox (the "all pages" one) doesn't
  // need the arrows, which keep turning pages.
  if (
    (event.target as HTMLElement | null)?.closest(
      'textarea, select, input:not([type="checkbox"])',
    )
  )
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
  if (store.cropping) {
    // Arrows move the crop box (Shift: further); Enter applies it - except
    // on a button of its own bar, which does what it says.
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }
    const arrow = arrows[event.key]
    if (arrow && shown.value) {
      event.preventDefault()
      const step = event.shiftKey ? 10 : 1
      nudgeCrop(
        arrow[0] * step,
        arrow[1] * step,
        { width: shown.value.width * zoom.value, height: shown.value.height * zoom.value },
        rotation.value,
      )
      return
    }
    if (event.key === 'Enter' && !(event.target as HTMLElement | null)?.closest('[data-crop-bar]')) {
      event.preventDefault()
      void applyCrop()
      return
    }
  }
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
  if (store.cropping) cancelCrop()
  else if (store.redacting) store.redacting = false
  else if (editingText.value) editingText.value = false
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
  store.cropping = false
  store.redacting = false
})
</script>

<template>
  <dialog
    ref="dialog"
    tabindex="-1"
    class="m-0 h-dvh max-h-none w-dvw max-w-none bg-transparent p-0 text-white outline-none backdrop:bg-black/80"
    :aria-label="t('viewer.pageViewer.dialog')"
    @cancel="onCancel"
    @keydown="onKeyDown"
  >
    <div class="flex h-full flex-col">
      <ViewerHeader
        v-model:signing="signing"
        v-model:showing-images="showingImages"
        :doc="doc"
        :page="page"
        :index="index"
        :total="total"
        :rotation="rotation"
        @zoom="setZoom"
      />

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
                  <SearchHighlights
                    v-if="pageHits.length"
                    :rects="pageHits"
                    :current="currentHit"
                  />
                  <TextSelectLayer
                    v-if="textSelectable && !shown.placeholder"
                    :page-id="pageId"
                    :version="doc.baselineVersion"
                    :page-width="shown.width * zoom"
                    :page-height="shown.height * zoom"
                    @pointerdown="selectedAnnotation = null"
                  />
                  <FormLayer
                    v-if="formShown && doc.form"
                    :widgets="pageWidgets"
                    :fields="doc.form.fields"
                    :page-width="shown.width * zoom"
                    :page-height="shown.height * zoom"
                    :scale="zoom"
                    :disabled="!doc.canFillForm || doc.busy"
                    :highlight="store.highlightFields"
                    :focus="formFocus"
                    @set="(name, value) => store.setFieldValue(name, value)"
                    @leave="leaveFields"
                    @focused="onFormFocused"
                  />
                  <AnnotationLayer
                    :pass-through="textSelectable"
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
                  <RedactLayer
                    v-if="pageMarks.length || store.redacting"
                    :marks="pageMarks"
                    :drawing="store.redacting && !doc.busy"
                    :rotation="rotation"
                    :page-width="shown.width * zoom"
                    :page-height="shown.height * zoom"
                    @add="(rect) => store.addRedaction(pageId, rect)"
                    @remove="(id) => store.removeRedaction(id)"
                  />
                  <CropLayer
                    v-if="store.cropping"
                    v-model:rect="cropRect"
                    :rotation="rotation"
                    :page-width="shown.width * zoom"
                    :page-height="shown.height * zoom"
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

          <!-- The text search, over the top right of the page area. -->
          <SearchBar
            v-if="store.search.open"
            dark
            class="absolute top-3 right-4 z-20 max-w-[calc(100%-2rem)]"
          />

          <!-- A photo's page: A4, Letter or its own size; and the default for the next ones. -->
          <PhotoPageBar :doc="doc" :page-id="pageId" />

          <!-- Cropping: to which pages, apply, cancel. -->
          <CropBar
            v-if="store.cropping"
            v-model:scope="cropScope"
            :doc="doc"
            :page-id="pageId"
            :changed="cropChanged"
            :selected-count="cropSelected.length"
            :shown-count="cropShown.length"
            @apply="applyCrop"
            @cancel="cancelCrop"
          />

          <!-- Drawing the areas to redact: how many, redact them, done. -->
          <RedactBar v-else-if="store.redacting" :doc="doc" />

          <!-- What applies to the selected signature: this page, or all of them. -->
          <AnnotationBar
            v-else-if="selected"
            :selected="selected"
            :signing="signing"
            @edit-text="startEditingText"
            @remove="removeSelectedAnnotation"
          />
        </div>

        <!-- The selected image of the PDF: remove it here or everywhere, put it back, download it. -->
        <PdfImageBar
          v-if="placement && placementImage && !selected && !store.cropping"
          :placement="placement"
          :placement-image="placementImage"
          @remove="removeSelectedImage"
        />

        <SignaturePanel v-if="signing" @place="placeSignature" @close="signing = false" />

        <!-- Editing the selected text, over the right side of the page area. -->
        <TextEditPanel
          v-if="editingText && textDraft"
          v-model="textDraft"
          :annotation="selected"
          @close="editingText = false"
        />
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
