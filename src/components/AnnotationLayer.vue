<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { AnnotationId } from 'pdfrs-editor'

import AppIcon from './AppIcon.vue'
import TextStamp from './TextStamp.vue'
import { knobAngleOffset, knobPlacement, normalize, resizeBox, snapAngle, unrotate } from '@/lib/box'
import type { AnnotationBox, AnnotationView } from '@/stores/editor'

const props = defineProps<{
  annotations: AnnotationView[]
  /** The pending rotation the whole layer is turned by, in degrees. */
  rotation: number
  /** Size of the (unrotated) page on screen, in CSS pixels. */
  pageWidth: number
  pageHeight: number
  selectedId: AnnotationId | null
  /**
   * The page under the signatures takes the pointer (the text layer, to
   * select text): only the signatures themselves catch it here.
   */
  passThrough?: boolean
}>()

const emit = defineEmits<{
  select: [id: AnnotationId | null]
  /** A move or resize finished: one model update, so one undo step. */
  change: [id: AnnotationId, box: AnnotationBox]
  remove: [id: AnnotationId]
  /** Double-click on a text: edit it. */
  edit: [id: AnnotationId]
}>()

const { t } = useI18n()

/** What a screen reader hears for an annotation: its kind, and whether it's selected. */
function labelOf(annotation: AnnotationView) {
  const kind =
    annotation.kind === 'image' ? 'image' : annotation.kind === 'text' ? 'text' : 'signature'
  const selected = props.selectedId === annotation.id ? 'Selected' : ''
  return t(`viewer.annotationLayer.${kind}${selected}`)
}

// While dragging, the box lives here and the model is untouched.
const draft = ref<({ id: AnnotationId } & AnnotationBox) | null>(null)

function boxOf(annotation: AnnotationView): AnnotationBox {
  return draft.value?.id === annotation.id ? draft.value : annotation
}

/** Height as a fraction of the page: the stretched one, or from the width and the image's aspect. */
function heightOf(annotation: AnnotationView, box: AnnotationBox) {
  return box.height ?? (box.width * annotation.aspect * props.pageWidth) / props.pageHeight
}

/**
 * Where an annotation's turning knob goes: above it, inside a tall one, below
 * one at the top of the page - where the viewer's bars would cover it (see
 * knobPlacement in lib/box.ts, the same rule as the PDF's own images).
 */
function knobAt(annotation: AnnotationView) {
  const box = boxOf(annotation)
  return knobPlacement({ y: box.y, height: heightOf(annotation, box) })
}

/**
 * A pointer movement on screen, in fractions along the page's own
 * (unrotated) axes: the layer is turned by `rotation`, so the delta is
 * turned back.
 */
function toPage(dx: number, dy: number) {
  const px = unrotate(dx, dy, props.rotation)
  return { x: px.x / props.pageWidth, y: px.y / props.pageHeight }
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

/**
 * move: drag the whole box. resize (corner): bigger or smaller, keeping its
 * current proportions. stretch-x / stretch-y (side handles): only the width
 * or only the height, out of the image's own proportions. rotate: the knob.
 */
type DragMode = 'move' | 'resize' | 'stretch-x' | 'stretch-y' | 'rotate'

function startDrag(event: PointerEvent, annotation: AnnotationView, mode: DragMode) {
  if (event.button !== 0) return
  event.preventDefault()
  event.stopPropagation()
  emit('select', annotation.id)
  const target = event.currentTarget as HTMLElement
  // Capture keeps the drag going when the pointer outruns the box. It throws
  // for a pointer that isn't active (synthetic events): the drag then simply
  // works without it.
  try {
    target.setPointerCapture(event.pointerId)
  } catch {
    /* not capturable */
  }
  const start = { x: event.clientX, y: event.clientY, box: { ...boxOf(annotation) } }
  // Turning happens about the box's centre, which stays put on screen.
  const frame = (target.closest('[data-annotation]') as HTMLElement).getBoundingClientRect()
  const centre = { x: frame.left + frame.width / 2, y: frame.top + frame.height / 2 }
  // Where the knob was when the turn began: it stays the reference while the box turns.
  const knobFrom = knobAt(annotation)
  let moved = false

  const onMove = (move: PointerEvent) => {
    const delta = toPage(move.clientX - start.x, move.clientY - start.y)
    if (!moved && Math.hypot(move.clientX - start.x, move.clientY - start.y) < 2) return
    moved = true
    const box = { ...start.box }
    // The pointer's movement along the box's own axes (the page and the box
    // may both be turned), in page pixels.
    const onPage = unrotate(move.clientX - start.x, move.clientY - start.y, props.rotation)
    const along = unrotate(onPage.x, onPage.y, start.box.rotation)
    const startHeight = heightOf(annotation, start.box)
    const pagePx = { width: props.pageWidth, height: props.pageHeight }
    if (mode === 'move') {
      box.x = clamp(start.box.x + delta.x, 0, Math.max(0, 1 - box.width))
      box.y = clamp(start.box.y + delta.y, 0, Math.max(0, 1 - startHeight))
    } else if (mode === 'resize' || mode === 'stretch-x' || mode === 'stretch-y') {
      // The side or corner opposite the handle stays where it is on the
      // page, turned box or not (see lib/box.ts).
      // Shift: from the centre, both opposite sides move.
      const next = resizeBox(
        { ...start.box, height: startHeight },
        mode,
        along,
        pagePx,
        move.shiftKey,
      )
      box.x = next.x
      box.y = next.y
      box.width = next.width
      // The corner keeps proportions: an image still at its own ones stays
      // that way (no explicit height); a stretched one keeps its stretch.
      box.height = mode === 'resize' && start.box.height === null ? null : next.height
    } else {
      // The handle sits above the box's centre (or below, see knobAt): the
      // angle from the centre to the pointer, plus (or minus) a quarter turn,
      // is the box's angle on screen - minus the page's own pending
      // rotation, which the box already inherits.
      const angle =
        (Math.atan2(move.clientY - centre.y, move.clientX - centre.x) * 180) / Math.PI +
        knobAngleOffset(knobFrom)
      box.rotation = normalize(snapAngle(normalize(angle - props.rotation), move.shiftKey))
    }
    draft.value = { id: annotation.id, ...box }
  }

  const onUp = () => {
    target.removeEventListener('pointermove', onMove)
    target.removeEventListener('pointerup', onUp)
    target.removeEventListener('pointercancel', onUp)
    if (moved && draft.value) {
      const { x, y, width, rotation, height } = draft.value
      emit('change', annotation.id, { x, y, width, rotation, height })
    }
    draft.value = null
  }

  target.addEventListener('pointermove', onMove)
  target.addEventListener('pointerup', onUp)
  target.addEventListener('pointercancel', onUp)
}
</script>

<template>
  <!-- A click on the page itself (not on a signature) clears the selection. -->
  <div
    class="absolute inset-0"
    :class="{ 'pointer-events-none': passThrough }"
    @pointerdown.self="emit('select', null)"
  >
    <div
      v-for="annotation in annotations"
      :key="annotation.id"
      class="pointer-events-auto absolute cursor-move touch-none select-none"
      :class="
        selectedId === annotation.id
          ? 'outline-2 outline-offset-2 outline-accent outline-dashed'
          : 'hover:outline-1 hover:outline-offset-2 hover:outline-accent/70 hover:outline-dashed'
      "
      :style="{
        left: `${boxOf(annotation).x * 100}%`,
        top: `${boxOf(annotation).y * 100}%`,
        width: `${boxOf(annotation).width * 100}%`,
        height: `${heightOf(annotation, boxOf(annotation)) * 100}%`,
        transform: boxOf(annotation).rotation
          ? `rotate(${boxOf(annotation).rotation}deg)`
          : undefined,
      }"
      role="button"
      tabindex="0"
      :aria-label="labelOf(annotation)"
      :aria-pressed="selectedId === annotation.id"
      data-annotation
      @pointerdown="startDrag($event, annotation, 'move')"
      @dblclick="annotation.text && emit('edit', annotation.id)"
      @focus="emit('select', annotation.id)"
    >
      <TextStamp v-if="annotation.text" :content="annotation.text" class="pointer-events-none" />
      <img
        v-else
        :src="annotation.url"
        alt=""
        class="pointer-events-none block size-full"
        draggable="false"
      />

      <template v-if="selectedId === annotation.id">
        <button
          class="absolute -top-3 -right-3 grid size-6 cursor-pointer place-items-center rounded-full bg-danger text-white shadow-lift"
          :aria-label="t('viewer.annotationLayer.remove')"
          :title="t('viewer.annotationLayer.removeTitle')"
          @pointerdown.stop
          @click.stop="emit('remove', annotation.id)"
        >
          <AppIcon name="close" :size="14" />
        </button>
        <!-- Turn: a knob on a stem, above the box where it can be (see knobAt).
             Double-click straightens it. -->
        <div
          class="absolute left-1/2 flex -translate-x-1/2 cursor-grab items-center active:cursor-grabbing"
          :class="
            {
              above: '-top-7 flex-col',
              inside: 'top-[15%] flex-col',
              below: '-bottom-10 flex-col-reverse',
            }[knobAt(annotation)]
          "
          :data-knob="knobAt(annotation)"
          role="slider"
          :aria-label="t('viewer.annotationLayer.rotate')"
          :aria-valuenow="boxOf(annotation).rotation"
          aria-valuemin="-179"
          aria-valuemax="180"
          :title="t('viewer.annotationLayer.rotateTitle', { degrees: boxOf(annotation).rotation })"
          data-rotate
          @pointerdown="startDrag($event, annotation, 'rotate')"
          @dblclick.stop="emit('change', annotation.id, { ...boxOf(annotation), rotation: 0 })"
        >
          <span class="size-4 rounded-full border-2 border-white bg-accent shadow-lift" />
          <span class="h-3 w-0.5 bg-accent" />
        </div>
        <span
          v-if="draft?.id === annotation.id && draft.rotation !== annotation.rotation"
          class="pointer-events-none absolute left-1/2 -translate-x-1/2 rounded bg-black/75 px-1.5 py-0.5 text-xs font-semibold text-white"
          :class="
            {
              above: '-top-14',
              inside: 'top-[calc(15%+2.5rem)]',
              below: '-bottom-16',
            }[knobAt(annotation)]
          "
        >
          {{ draft.rotation }}°
        </span>
        <!-- Stretch: one side at a time, out of the image's proportions. -->
        <div
          class="absolute top-1/2 -right-2 h-7 w-2.5 -translate-y-1/2 cursor-ew-resize rounded-full border-2 border-white bg-accent shadow-lift"
          role="slider"
          :aria-label="t('viewer.annotationLayer.stretchX')"
          :aria-valuenow="Math.round(boxOf(annotation).width * 100)"
          aria-valuemin="3"
          aria-valuemax="100"
          :title="t('viewer.annotationLayer.stretchXTitle')"
          data-stretch-x
          @pointerdown="startDrag($event, annotation, 'stretch-x')"
        />
        <div
          class="absolute -bottom-2 left-1/2 h-2.5 w-7 -translate-x-1/2 cursor-ns-resize rounded-full border-2 border-white bg-accent shadow-lift"
          role="slider"
          :aria-label="t('viewer.annotationLayer.stretchY')"
          :aria-valuenow="Math.round(heightOf(annotation, boxOf(annotation)) * 100)"
          aria-valuemin="1"
          aria-valuemax="100"
          :title="t('viewer.annotationLayer.stretchYTitle')"
          data-stretch-y
          @pointerdown="startDrag($event, annotation, 'stretch-y')"
        />
        <div
          class="absolute -right-2 -bottom-2 size-4 cursor-nwse-resize rounded-sm border-2 border-white bg-accent shadow-lift"
          role="slider"
          :aria-label="t('viewer.annotationLayer.resize')"
          :title="t('viewer.annotationLayer.resizeTitle')"
          :aria-valuenow="Math.round(boxOf(annotation).width * 100)"
          aria-valuemin="3"
          aria-valuemax="100"
          data-resize
          @pointerdown="startDrag($event, annotation, 'resize')"
        />
      </template>
    </div>
  </div>
</template>
