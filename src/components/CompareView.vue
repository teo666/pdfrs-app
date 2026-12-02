<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AppButton from './AppButton.vue'
import AppIcon from './AppIcon.vue'
import CompareRow from './CompareRow.vue'
import IconButton from './IconButton.vue'
import { useEditorStore, type CompareState } from '@/stores/editor'

/**
 * Two documents side by side, in place of the page grid: their pages lined
 * up in pairs, each with its status (same, changed, added, removed) and the
 * changed areas boxed. A summary on top, the next and previous difference
 * (n / p) and closing (Esc).
 */
const props = defineProps<{ compare: CompareState }>()
const store = useEditorStore()
const { t } = useI18n()
const list = useTemplateRef<HTMLElement>('list')

const left = computed(() => store.documents.find((d) => d.id === props.compare.left))
const right = computed(() => store.documents.find((d) => d.id === props.compare.right))

const counts = computed(() => {
  const sum = { same: 0, changed: 0, added: 0, removed: 0 }
  for (const pair of props.compare.pairs ?? []) sum[pair.status]++
  return sum
})
const differences = computed(() => counts.value.changed + counts.value.added + counts.value.removed)

// The difference picked is brought into view.
watch(
  () => props.compare.current,
  async (index) => {
    await nextTick()
    list.value
      ?.querySelectorAll('[data-compare-row]')
      [index]?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  },
)

function onKeyDown(event: KeyboardEvent) {
  if (event.metaKey || event.ctrlKey || event.altKey || store.viewerPageId !== null) return
  if ((event.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable]'))
    return
  const key = event.key.toLowerCase()
  if (key === 'n' || key === 'p') {
    event.preventDefault()
    store.stepCompare(key === 'n' ? 1 : -1)
  } else if (key === 'escape') {
    event.preventDefault()
    store.stopCompare()
  }
}

onMounted(() => window.addEventListener('keydown', onKeyDown))
onUnmounted(() => window.removeEventListener('keydown', onKeyDown))
</script>

<template>
  <section class="flex flex-col" :aria-label="t('app.compare.label')">
    <header
      class="sticky top-0 z-10 flex flex-col gap-2 border-b border-line bg-canvas/95 px-6 py-3 backdrop-blur @max-md:px-4"
    >
      <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 class="flex min-w-0 items-center gap-2 text-sm font-semibold">
          <AppIcon name="compare" :size="16" class="text-accent" />
          <span class="truncate">{{ left?.name }}</span>
          <span class="text-fg-muted">↔</span>
          <span class="truncate">{{ right?.name }}</span>
        </h2>
        <div class="ml-auto flex items-center gap-1">
          <AppButton
            icon="chevron-up"
            :disabled="!compare.pairs || differences === 0"
            :title="t('app.compare.previousTitle')"
            @click="store.stepCompare(-1)"
          >
            {{ t('app.compare.previous') }}
          </AppButton>
          <AppButton
            icon="chevron-down"
            :disabled="!compare.pairs || differences === 0"
            :title="t('app.compare.nextTitle')"
            @click="store.stepCompare(1)"
          >
            {{ t('app.compare.next') }}
          </AppButton>
          <IconButton
            icon="close"
            :label="t('app.compare.close')"
            :title="t('app.compare.closeTitle')"
            @click="store.stopCompare()"
          />
        </div>
      </div>
      <p v-if="compare.pairs" class="text-[13px]" data-compare-summary>
        <strong v-if="differences === 0">{{ t('app.compare.identical') }}</strong>
        <template v-else>
          <strong>{{ t('app.compare.differences', differences) }}</strong>
          ·
          {{
            [
              counts.changed ? t('app.compare.counts.changed', counts.changed) : '',
              counts.added ? t('app.compare.counts.added', counts.added) : '',
              counts.removed ? t('app.compare.counts.removed', counts.removed) : '',
              counts.same ? t('app.compare.counts.same', counts.same) : '',
            ]
              .filter(Boolean)
              .join(' · ')
          }}
        </template>
      </p>
      <p v-if="compare.pending" class="flex items-start gap-1.5 text-xs text-warning">
        <AppIcon name="alert" :size="14" class="mt-px" />
        {{ t('app.compare.pending') }}
      </p>
    </header>

    <div
      v-if="!compare.pairs"
      class="flex flex-col items-center gap-3 p-10 text-[13px] text-fg-muted"
    >
      <div
        class="size-8 animate-spin rounded-full border-4 border-line border-t-accent"
        aria-hidden="true"
      />
      <span>{{ t('app.compare.lining') }}</span>
      <progress
        class="w-48 accent-accent"
        :max="compare.progress?.total || 1"
        :value="compare.progress?.done ?? 0"
        :aria-label="t('app.compare.lining')"
      />
    </div>

    <div
      v-else-if="left && right"
      ref="list"
      class="flex flex-col gap-2 px-6 pt-4 pb-10 @max-md:px-4"
      :style="{ '--compare-width': `${Math.max(store.thumbSize * 1.6, 240)}px` }"
      :aria-label="t('app.compare.pairs')"
      role="list"
    >
      <CompareRow
        v-for="(pair, index) in compare.pairs"
        :key="`${pair.left}-${pair.right}`"
        role="listitem"
        :pair="pair"
        :index="index"
        :left="left"
        :right="right"
        :diff="compare.diffs[index]"
        :current="compare.current === index"
      />
    </div>
  </section>
</template>
