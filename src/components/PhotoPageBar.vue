<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { PageId } from 'pdfrs-editor'

import {
  PHOTO_MARGINS_MM,
  useEditorStore,
  type DocumentState,
  type ImagePage,
} from '@/stores/editor'

/**
 * On a page made from a photo, the page it's on (A4, Letter or the photo's
 * own size) and the margin around it, and whether that's what new photos
 * get. Nothing on any other page.
 */
const props = defineProps<{ doc: DocumentState; pageId: PageId }>()
const store = useEditorStore()
const { t, locale } = useI18n()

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
</script>

<template>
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
            photoPage.marginMm === mm ? 'bg-white text-black' : 'text-white/75 hover:text-white'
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
</template>
