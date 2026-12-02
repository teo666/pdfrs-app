<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ComparedPair, CropRect, PageDiff, PageId } from 'pdfrs-editor'

import { useVisibility } from '@/composables/useVisibility'
import { useEditorStore, type DocumentState } from '@/stores/editor'

/**
 * One row of the comparison: a page of the first document beside its
 * counterpart in the second (or an empty side where a page was added or
 * removed), with the pair's status and, for a changed pair, boxes on the
 * areas that changed - worked out once the row scrolls into view.
 */
const props = defineProps<{
  pair: ComparedPair
  index: number
  left: DocumentState
  right: DocumentState
  diff: PageDiff | 'loading' | 'failed' | undefined
  current: boolean
}>()
const store = useEditorStore()
const { t } = useI18n()
const root = useTemplateRef<HTMLElement>('root')
const visible = useVisibility(root)

const leftUrl = computed(() => (props.pair.left ? props.left.previews[props.pair.left] : undefined))
const rightUrl = computed(() =>
  props.pair.right ? props.right.previews[props.pair.right] : undefined,
)

// On screen: the two thumbnails, and where the pages differ.
watch(
  [visible, leftUrl, rightUrl],
  () => {
    if (!visible.value) return
    if (props.pair.left && !leftUrl.value) store.requestPreview(props.left.id, props.pair.left)
    if (props.pair.right && !rightUrl.value) store.requestPreview(props.right.id, props.pair.right)
    if (props.pair.status === 'changed') void store.loadCompareDiff(props.index)
  },
  { immediate: true },
)

const boxes = computed<CropRect[]>(() =>
  typeof props.diff === 'object' && !props.diff.sizeChanged ? props.diff.boxes : [],
)
const sizeChanged = computed(() => typeof props.diff === 'object' && props.diff.sizeChanged)

const badgeClass: Record<ComparedPair['status'], string> = {
  same: 'bg-surface-muted text-fg-muted',
  changed: 'bg-warning text-white',
  added: 'bg-part-3 text-white',
  removed: 'bg-danger text-white',
}

const percent = (value: number) => `${value * 100}%`

/** The side's page number, for its label. */
const label = (page: PageId | undefined) => (page ? t('app.compare.page', { n: page }) : '')
</script>

<template>
  <div
    ref="root"
    class="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4 rounded-card p-3 transition-colors"
    :class="current ? 'bg-accent-soft ring-2 ring-accent' : ''"
    :data-status="pair.status"
    :aria-current="current || undefined"
    data-compare-row
  >
    <figure
      v-for="side in ['left', 'right'] as const"
      :key="side"
      :class="side === 'right' ? 'order-3' : ''"
      class="flex flex-col items-center gap-1.5"
    >
      <div
        v-if="pair[side]"
        class="relative w-full max-w-[var(--compare-width)] bg-white shadow-card"
      >
        <img
          v-if="side === 'left' ? leftUrl : rightUrl"
          :src="side === 'left' ? leftUrl : rightUrl"
          :alt="label(pair[side])"
          class="block w-full"
          draggable="false"
        />
        <div
          v-else
          class="aspect-[0.707] w-full animate-shimmer bg-linear-to-r from-surface-muted via-line to-surface-muted bg-size-[200%_100%]"
        />
        <div
          v-for="(box, k) in boxes"
          :key="k"
          class="pointer-events-none absolute bg-warning/25 outline-2 outline-warning"
          :style="{
            left: percent(box.x),
            top: percent(box.y),
            width: percent(box.width),
            height: percent(box.height),
          }"
          data-compare-box
        />
      </div>
      <div
        v-else
        class="grid aspect-[0.707] w-full max-w-[var(--compare-width)] place-items-center rounded-md border-2 border-dashed border-line text-xs text-fg-muted"
      >
        {{ side === 'left' ? t('app.compare.notInLeft') : t('app.compare.notInRight') }}
      </div>
      <figcaption class="text-xs text-fg-muted">{{ label(pair[side]) }}</figcaption>
    </figure>
    <div class="order-2 flex flex-col items-center gap-1">
      <span
        class="rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap"
        :class="badgeClass[pair.status]"
        data-compare-status
      >
        {{ t(`app.compare.status.${pair.status}`) }}
      </span>
      <span v-if="sizeChanged" class="text-xs text-fg-muted">{{
        t('app.compare.sizeChanged')
      }}</span>
      <span v-else-if="diff === 'loading'" class="text-xs text-fg-muted">{{
        t('app.compare.finding')
      }}</span>
      <span v-else-if="boxes.length" class="text-xs text-fg-muted">
        {{ t('app.compare.areas', boxes.length) }}
      </span>
      <span v-else-if="typeof diff === 'object'" class="max-w-28 text-center text-xs text-fg-muted">
        {{ t('app.compare.faint') }}
      </span>
    </div>
  </div>
</template>
