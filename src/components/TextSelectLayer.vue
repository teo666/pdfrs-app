<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { PageId } from 'pdfrs-editor'

import { textRuns, type TextRun } from '@/lib/textRuns'
import { useEditorStore } from '@/stores/editor'

/**
 * The page's text, invisible, over its picture in the viewer: one
 * transparent span per piece of text, where its glyphs are, stretched to
 * their width - so it can be selected with the mouse and copied (⌘C), as
 * in a PDF reader. Built from the glyphs the model reads (`pageText`);
 * inside the turned page div, so fractions of the page are all it needs.
 */
const {
  pageId,
  version,
  pageWidth = 0,
  pageHeight = 0,
} = defineProps<{
  pageId: PageId
  /** The document's baselineVersion: the text is read again when it changes. */
  version: number
  /** Size of the (unrotated) page on screen, in CSS pixels. */
  pageWidth?: number
  pageHeight?: number
}>()
const store = useEditorStore()

const runs = ref<TextRun[]>([])

let request = 0
watch(
  () => [pageId, version] as const,
  async ([page]) => {
    const token = ++request
    runs.value = []
    try {
      const read = await store.pageText(page)
      if (token === request) runs.value = textRuns(read)
    } catch {
      // No text to select (a scan, a page that can't be read): nothing to show.
    }
  },
  { immediate: true },
)

/** The family the spans are measured and drawn in. */
const FONT = 'sans-serif'
let measurer: CanvasRenderingContext2D | null = null
/** How wide `text` is at `size` px, to stretch its span to its glyphs. */
function measure(text: string, size: number): number {
  measurer ??= document.createElement('canvas').getContext('2d')
  if (!measurer) return 0
  measurer.font = `${size}px ${FONT}`
  return measurer.measureText(text).width
}

const percent = (value: number) => `${value * 100}%`

const spans = computed(() =>
  runs.value.map((run) => {
    const size = Math.max(1, run.height * pageHeight)
    const natural = measure(run.drawn, size)
    const scale = natural > 0 ? (run.width * pageWidth) / natural : 1
    return {
      text: run.text,
      style: {
        left: percent(run.x),
        top: percent(run.y),
        fontSize: `${size}px`,
        transform: `scaleX(${scale})`,
      },
    }
  }),
)
</script>

<template>
  <div class="absolute inset-0 overflow-hidden leading-none" data-text-layer>
    <span
      v-for="(span, index) in spans"
      :key="index"
      class="absolute origin-top-left cursor-text whitespace-pre text-transparent select-text selection:bg-[#2f5bea]/35"
      :style="[span.style, { fontFamily: FONT }]"
      >{{ span.text }}</span
    >
  </div>
</template>
