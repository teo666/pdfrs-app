<script setup lang="ts">
import { onBeforeUnmount } from 'vue'
import { useI18n } from 'vue-i18n'

import { moveRect, resizeCrop, unrotate, type CropHandle, type Rect } from '@/lib/box'

/**
 * The crop box over the page in the viewer: what's outside it darkened,
 * eight handles on its sides and corners, the box itself dragged to move
 * it. Inside the turned page div, so it works in fractions of the page as
 * it shows (the pointer's movement is turned back by the page's pending
 * rotation). Only draws and edits `rect`: applying is the viewer's job.
 */
const {
  rotation = 0,
  pageWidth = 0,
  pageHeight = 0,
} = defineProps<{
  /** The pending rotation the layer is turned by, in degrees. */
  rotation?: number
  /** Size of the (unrotated) page on screen, in CSS pixels. */
  pageWidth?: number
  pageHeight?: number
}>()
const rect = defineModel<Rect>('rect', { required: true })
const { t } = useI18n()

const percent = (value: number) => `${value * 100}%`

/** Where each handle sits on the box, as fractions of it. */
const HANDLES: { id: CropHandle; x: number; y: number; cursor: string }[] = [
  { id: 'nw', x: 0, y: 0, cursor: 'cursor-nwse-resize' },
  { id: 'n', x: 0.5, y: 0, cursor: 'cursor-ns-resize' },
  { id: 'ne', x: 1, y: 0, cursor: 'cursor-nesw-resize' },
  { id: 'e', x: 1, y: 0.5, cursor: 'cursor-ew-resize' },
  { id: 'se', x: 1, y: 1, cursor: 'cursor-nwse-resize' },
  { id: 's', x: 0.5, y: 1, cursor: 'cursor-ns-resize' },
  { id: 'sw', x: 0, y: 1, cursor: 'cursor-nesw-resize' },
  { id: 'w', x: 0, y: 0.5, cursor: 'cursor-ew-resize' },
]

let stopDrag: (() => void) | null = null

function startDrag(event: PointerEvent, mode: 'move' | CropHandle) {
  if (event.button !== 0 || pageWidth <= 0) return
  event.preventDefault()
  event.stopPropagation()
  const start = { x: event.clientX, y: event.clientY }
  const from = { ...rect.value }
  const page = { width: pageWidth, height: pageHeight }

  const onMove = (move: PointerEvent) => {
    // The pointer's movement on the (unturned) page, in page pixels.
    const along = unrotate(move.clientX - start.x, move.clientY - start.y, rotation)
    rect.value =
      mode === 'move'
        ? moveRect(from, { x: along.x / page.width, y: along.y / page.height })
        : resizeCrop(from, mode, along, page)
  }
  const finish = () => {
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', finish)
    window.removeEventListener('pointercancel', finish)
    stopDrag = null
  }
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', finish)
  window.addEventListener('pointercancel', finish)
  stopDrag = finish
}

onBeforeUnmount(() => stopDrag?.())
</script>

<template>
  <div class="absolute inset-0" data-crop-layer>
    <!-- Clipped to the page: the shadow darkens what the crop takes away. -->
    <div class="pointer-events-none absolute inset-0 overflow-hidden">
      <div
        class="absolute shadow-[0_0_0_100vmax_rgb(0_0_0/0.55)] outline-2 outline-white outline-dashed"
        :style="{
          left: percent(rect.x),
          top: percent(rect.y),
          width: percent(rect.width),
          height: percent(rect.height),
        }"
      />
    </div>
    <div
      class="absolute cursor-move"
      :style="{
        left: percent(rect.x),
        top: percent(rect.y),
        width: percent(rect.width),
        height: percent(rect.height),
      }"
      role="group"
      :aria-label="t('viewer.cropLayer.box')"
      data-crop-box
      @pointerdown="startDrag($event, 'move')"
    >
      <span
        v-for="handle in HANDLES"
        :key="handle.id"
        class="absolute size-4 -translate-1/2 rounded-sm border-2 border-white bg-accent shadow-lift"
        :class="handle.cursor"
        :style="{ left: percent(handle.x), top: percent(handle.y) }"
        role="slider"
        :aria-label="t(`viewer.cropLayer.handles.${handle.id}`)"
        :data-crop-handle="handle.id"
        @pointerdown="startDrag($event, handle.id)"
      />
    </div>
  </div>
</template>
