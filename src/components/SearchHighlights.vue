<script setup lang="ts">
import type { CropRect } from 'pdfrs-editor'

/**
 * The matches of the text search on a page: a box over each, the match
 * being shown in a stronger colour. Fractions of the page as shown, inside
 * the turned page div (viewer or card); never in the pointer's way.
 */
const { rects, current = [] } = defineProps<{
  rects: CropRect[]
  /** The boxes of the match being shown, if it's on this page. */
  current?: CropRect[]
}>()

const percent = (value: number) => `${value * 100}%`
const style = (rect: CropRect) => ({
  left: percent(rect.x),
  top: percent(rect.y),
  width: percent(rect.width),
  height: percent(rect.height),
})
</script>

<template>
  <div class="pointer-events-none absolute inset-0" data-search-highlights>
    <div
      v-for="(rect, index) in rects"
      :key="`m${index}`"
      class="absolute rounded-[1px] bg-[#ffd400]/45 mix-blend-multiply"
      :style="style(rect)"
      data-search-hit
    />
    <div
      v-for="(rect, index) in current"
      :key="`c${index}`"
      class="absolute rounded-[1px] bg-[#ff8a00]/45 outline-2 outline-offset-1 outline-[#ff8a00] mix-blend-multiply"
      :style="style(rect)"
      data-search-current
    />
  </div>
</template>
