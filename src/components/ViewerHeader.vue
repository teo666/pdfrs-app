<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { PageInfo } from 'pdfrs-editor'

import AppIcon from './AppIcon.vue'
import { useEditorStore, type DocumentState, type ViewerZoom } from '@/stores/editor'

/**
 * The viewer's top bar: which page this is, its pending rotation (a click
 * takes it away) or deletion, and the viewer's switches: the signature
 * panel, the outlines of the PDF's images, the crop box, drawing areas
 * to redact, the zoom, and closing.
 */
defineProps<{
  doc: DocumentState
  /** The page on show; `index` is its position, out of `total`. */
  page: PageInfo | undefined
  index: number
  total: number
  /** Its pending rotation, in degrees. */
  rotation: number
}>()
const emit = defineEmits<{ zoom: [mode: ViewerZoom] }>()
/** The signature panel is open. */
const signing = defineModel<boolean>('signing', { required: true })
/** The outlines of the page's images are on. */
const showingImages = defineModel<boolean>('showingImages', { required: true })
const store = useEditorStore()
const { t } = useI18n()

/** `label` is a message key. */
const zoomOptions: { mode: ViewerZoom; label: string; key: string }[] = [
  { mode: 'fit', label: 'viewer.pageViewer.zoom.fit', key: '0' },
  { mode: 'actual', label: 'viewer.pageViewer.zoom.actual', key: '1' },
]
</script>

<template>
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

    <button
      class="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors disabled:cursor-default disabled:opacity-50"
      :class="store.cropping ? 'bg-white text-black' : 'bg-white/10 hover:bg-white/20'"
      :aria-pressed="store.cropping"
      :title="t('viewer.pageViewer.header.cropTitle')"
      :disabled="doc.busy"
      @click="store.cropping = !store.cropping"
    >
      <AppIcon name="crop" :size="14" />
      {{ t('viewer.pageViewer.header.crop') }}
    </button>

    <button
      class="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors disabled:cursor-default disabled:opacity-50"
      :class="store.redacting ? 'bg-white text-black' : 'bg-white/10 hover:bg-white/20'"
      :aria-pressed="store.redacting"
      :title="t('viewer.pageViewer.header.redactTitle')"
      :disabled="doc.busy"
      @click="store.redacting = !store.redacting"
    >
      <AppIcon name="redact" :size="14" />
      {{ t('viewer.pageViewer.header.redact') }}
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
        @click="emit('zoom', option.mode)"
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
</template>
