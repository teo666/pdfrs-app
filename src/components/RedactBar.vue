<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { useEditorStore, type DocumentState } from '@/stores/editor'

/**
 * The viewer's bar while marks are drawn: how many areas are marked in the
 * whole document, redacting them now (after the confirmation), and done.
 */
const props = defineProps<{ doc: DocumentState }>()
const store = useEditorStore()
const { t } = useI18n()

const count = computed(() =>
  Object.values(props.doc.redactions).reduce((sum, marks) => sum + marks.length, 0),
)
</script>

<template>
  <div
    class="absolute bottom-4 left-1/2 z-10 flex max-w-[calc(100%-2rem)] -translate-x-1/2 flex-wrap items-center gap-x-3 gap-y-1.5 rounded-card bg-black/80 px-3 py-2 text-xs shadow-lift backdrop-blur"
    role="group"
    :aria-label="t('viewer.redactLayer.bar')"
    data-redact-bar
  >
    <span class="text-white/70 max-md:hidden">{{ t('viewer.redactLayer.hint') }}</span>
    <span class="font-semibold">{{ t('viewer.redactLayer.count', count) }}</span>
    <button
      class="cursor-pointer rounded-md px-2.5 py-1 font-semibold text-white/80 hover:bg-white/10 hover:text-white"
      @click="store.redacting = false"
    >
      {{ t('viewer.redactLayer.done') }}
    </button>
    <button
      class="cursor-pointer rounded-md bg-danger px-2.5 py-1 font-semibold text-white hover:brightness-110 disabled:cursor-default disabled:opacity-50"
      :disabled="count === 0 || doc.busy"
      @click="store.confirmingRedaction = true"
    >
      {{ t('viewer.redactLayer.apply') }}
    </button>
  </div>
</template>
