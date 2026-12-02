<script setup lang="ts">
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { PageId } from 'pdfrs-editor'

import type { CropScope } from '@/composables/useCropDraft'
import { useEditorStore, type DocumentState } from '@/stores/editor'

/**
 * The viewer's bar while the crop box is shown: which pages the crop goes
 * to (this one, the selected ones, all of them), apply, cancel - and, on a
 * page already cropped, the whole page back.
 */
const props = defineProps<{
  doc: DocumentState
  pageId: PageId
  /** The box takes something away: there's something to apply. */
  changed: boolean
  /** How many pages are selected, and shown. */
  selectedCount: number
  shownCount: number
}>()
const scope = defineModel<CropScope>('scope', { required: true })
const emit = defineEmits<{ apply: []; cancel: [] }>()
const store = useEditorStore()
const { t } = useI18n()

watch(
  () => props.doc.id,
  (id) => void store.loadPageBoxes(id),
  { immediate: true },
)
/** This page is cropped already: it can be shown whole again. */
const cropped = computed(() => Boolean(props.doc.pageBoxes?.[props.pageId]?.crop))

const scopes = computed(() =>
  [
    { value: 'page' as const, label: t('viewer.cropLayer.thisPage') },
    props.selectedCount > 0
      ? {
          value: 'selected' as const,
          label: t('viewer.cropLayer.selected', { n: props.selectedCount }),
        }
      : null,
    { value: 'all' as const, label: t('viewer.cropLayer.all', { n: props.shownCount }) },
  ].filter((option) => option !== null),
)
</script>

<template>
  <div
    class="absolute bottom-4 left-1/2 z-10 flex max-w-[calc(100%-2rem)] -translate-x-1/2 flex-wrap items-center gap-x-3 gap-y-1.5 rounded-card bg-black/80 px-3 py-2 text-xs shadow-lift backdrop-blur"
    role="group"
    :aria-label="t('viewer.cropLayer.bar')"
    data-crop-bar
  >
    <span class="text-white/70 max-md:hidden">{{ t('viewer.cropLayer.hint') }}</span>
    <span class="flex items-center gap-2">
      <span class="font-semibold">{{ t('viewer.cropLayer.applyTo') }}</span>
      <div
        class="flex rounded-md bg-white/10 p-0.5"
        role="radiogroup"
        :aria-label="t('viewer.cropLayer.applyTo')"
      >
        <button
          v-for="option in scopes"
          :key="option.value"
          class="cursor-pointer rounded px-2.5 py-1 font-semibold transition-colors"
          :class="scope === option.value ? 'bg-white text-black' : 'text-white/75 hover:text-white'"
          role="radio"
          :aria-checked="scope === option.value"
          @click="scope = option.value"
        >
          {{ option.label }}
        </button>
      </div>
    </span>
    <button
      v-if="cropped"
      class="cursor-pointer rounded-md px-2 py-1 font-semibold text-white/80 hover:bg-white/10 hover:text-white disabled:cursor-default disabled:opacity-50"
      :title="t('viewer.cropLayer.wholePageTitle')"
      :disabled="doc.busy"
      @click="(store.resetCrop([pageId]), emit('cancel'))"
    >
      {{ t('viewer.cropLayer.wholePage') }}
    </button>
    <button
      class="cursor-pointer rounded-md px-2.5 py-1 font-semibold text-white/80 hover:bg-white/10 hover:text-white"
      :title="t('viewer.cropLayer.cancelTitle')"
      @click="emit('cancel')"
    >
      {{ t('viewer.cropLayer.cancel') }}
    </button>
    <button
      class="cursor-pointer rounded-md bg-white px-2.5 py-1 font-semibold text-black hover:bg-white/85 disabled:cursor-default disabled:opacity-50"
      :title="t('viewer.cropLayer.applyTitle')"
      :disabled="!changed || doc.busy"
      @click="emit('apply')"
    >
      {{ t('viewer.cropLayer.apply') }}
    </button>
  </div>
</template>
