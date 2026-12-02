<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from './AppIcon.vue'
import { formatBytes, pagesLabel } from '@/lib/format'
import { useEditorStore, type ImageItem, type PlacementView } from '@/stores/editor'

/**
 * The selected image of the PDF: what it is, whether it can be moved, and
 * removing it here or everywhere, putting it back, downloading it.
 */
defineProps<{
  /** Where it's drawn on this page. */
  placement: PlacementView
  /** The image itself. */
  placementImage: ImageItem
}>()
/** `remove`: take it off this page. */
const emit = defineEmits<{ remove: [] }>()
const store = useEditorStore()
const { t } = useI18n()
</script>

<template>
  <div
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
          placement.sharedPages.length ? t('viewer.pageViewer.pdfImage.sharedTitle') : undefined
        "
        @click="emit('remove')"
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
</template>
