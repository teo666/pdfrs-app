<script setup lang="ts">
import { onBeforeUnmount, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import type { CropRect, RedactionMark } from 'pdfrs-editor'

import AppIcon from './AppIcon.vue'
import { unrotate } from '@/lib/box'

/**
 * The areas marked to be redacted on the page in the viewer, and - while
 * `drawing` - new ones drawn by dragging the pointer over the page, each
 * with a button to take it back. Inside the turned page div, so it works
 * in fractions of the page as it shows (the pointer is turned back by the
 * page's pending rotation). Out of the pointer's way when not drawing.
 */
const {
  marks,
  drawing = false,
  rotation = 0,
  pageWidth = 0,
  pageHeight = 0,
} = defineProps<{
  marks: RedactionMark[]
  drawing?: boolean
  /** The pending rotation the layer is turned by, in degrees. */
  rotation?: number
  /** Size of the (unrotated) page on screen, in CSS pixels. */
  pageWidth?: number
  pageHeight?: number
}>()
const emit = defineEmits<{ add: [rect: CropRect]; remove: [id: number] }>()
const { t } = useI18n()
const root = useTemplateRef<HTMLElement>('root')

/** Smaller than this (in CSS pixels, either side) is a click, not an area. */
const MIN_PX = 4

const percent = (value: number) => `${value * 100}%`
const style = (rect: CropRect) => ({
  left: percent(rect.x),
  top: percent(rect.y),
  width: percent(rect.width),
  height: percent(rect.height),
})

/** The area being drawn. */
const draft = ref<CropRect | null>(null)
let stopDraw: (() => void) | null = null

/**
 * Where the pointer is, as fractions of the page: from the layer's centre
 * (which a turn about it doesn't move), turned back by the rotation.
 */
function fractionAt(event: PointerEvent) {
  const box = root.value!.getBoundingClientRect()
  const along = unrotate(
    event.clientX - (box.left + box.width / 2),
    event.clientY - (box.top + box.height / 2),
    rotation,
  )
  const clamp = (value: number) => Math.min(1, Math.max(0, value))
  return { x: clamp(0.5 + along.x / pageWidth), y: clamp(0.5 + along.y / pageHeight) }
}

function startDraw(event: PointerEvent) {
  if (!drawing || event.button !== 0 || pageWidth <= 0 || pageHeight <= 0) return
  event.preventDefault()
  const from = fractionAt(event)
  const onMove = (move: PointerEvent) => {
    const to = fractionAt(move)
    draft.value = {
      x: Math.min(from.x, to.x),
      y: Math.min(from.y, to.y),
      width: Math.abs(to.x - from.x),
      height: Math.abs(to.y - from.y),
    }
  }
  const finish = () => {
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', finish)
    window.removeEventListener('pointercancel', finish)
    stopDraw = null
    const rect = draft.value
    draft.value = null
    // The size on screen, whichever way the page is turned.
    const quarter = rotation % 180 !== 0
    const wide = rect ? rect.width * pageWidth : 0
    const tall = rect ? rect.height * pageHeight : 0
    if (rect && (quarter ? tall : wide) >= MIN_PX && (quarter ? wide : tall) >= MIN_PX) {
      emit('add', rect)
    }
  }
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', finish)
  window.addEventListener('pointercancel', finish)
  stopDraw = finish
}

onBeforeUnmount(() => stopDraw?.())
</script>

<template>
  <div
    ref="root"
    class="absolute inset-0"
    :class="drawing ? 'cursor-crosshair' : 'pointer-events-none'"
    data-redact-layer
    @pointerdown.self="startDraw"
  >
    <div
      v-for="mark in marks"
      :key="mark.id"
      class="pointer-events-none absolute bg-black/70 outline-2 outline-danger"
      :style="style(mark)"
      data-redaction-mark
    >
      <button
        v-if="drawing"
        class="pointer-events-auto absolute -top-2.5 -right-2.5 grid size-5 cursor-pointer place-items-center rounded-full bg-danger text-white shadow-lift"
        :aria-label="t('viewer.redactLayer.remove')"
        :title="t('viewer.redactLayer.remove')"
        @pointerdown.stop
        @click="emit('remove', mark.id)"
      >
        <AppIcon name="close" :size="12" />
      </button>
    </div>
    <div
      v-if="draft"
      class="pointer-events-none absolute bg-black/40 outline-2 outline-danger outline-dashed"
      :style="style(draft)"
      data-redaction-draft
    />
  </div>
</template>
