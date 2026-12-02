<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { DocumentId } from 'pdfrs-editor'

import AppButton from './AppButton.vue'
import AppIcon from './AppIcon.vue'
import { useEditorStore } from '@/stores/editor'

/**
 * Comparing the active document with another open one: pick it, and the
 * two show side by side in place of the page grid. What's compared is
 * each one as last applied: pending edits are left out (said here first).
 */
const store = useEditorStore()
const { t } = useI18n()

/** The other documents it can be compared with: open, not locked. */
const others = computed(() =>
  store.documents.filter((doc) => doc.id !== store.activeId && !doc.locked),
)
const picked = ref<DocumentId | null>(null)
watch(
  others,
  (list) => {
    if (!list.some((doc) => doc.id === picked.value)) picked.value = list[0]?.id ?? null
  },
  { immediate: true },
)
const other = computed(() => others.value.find((doc) => doc.id === picked.value) ?? null)

/** Edits not applied, in either: they're left out of the comparison. */
const pending = computed(
  () => Boolean(store.active?.hasPendingChanges) || Boolean(other.value?.hasPendingChanges),
)
const comparing = computed(() => store.compare !== null && store.compare.left === store.activeId)
</script>

<template>
  <p class="text-[13px] text-fg-muted">{{ t('tools.compare.intro') }}</p>

  <p v-if="!store.active" class="rounded-md bg-surface-muted p-3 text-[13px] text-fg-muted">
    {{ t('tools.compare.noDocument') }}
  </p>
  <p
    v-else-if="others.length === 0"
    class="rounded-md bg-surface-muted p-3 text-[13px] text-fg-muted"
  >
    {{ t('tools.compare.noOther') }}
  </p>

  <template v-else>
    <fieldset class="flex flex-col gap-1.5">
      <legend class="mb-1.5 text-xs font-semibold text-fg-muted">
        {{ t('tools.compare.with', { name: store.active.name }) }}
      </legend>
      <label
        v-for="doc in others"
        :key="doc.id"
        class="flex cursor-pointer items-center gap-2 rounded-md border p-2 text-[13px]"
        :class="picked === doc.id ? 'border-accent bg-accent-soft' : 'border-line'"
      >
        <input
          v-model="picked"
          type="radio"
          name="compare-with"
          :value="doc.id"
          class="size-4 accent-accent"
        />
        <span class="truncate">{{ doc.name }}</span>
      </label>
    </fieldset>

    <p v-if="pending" class="flex items-start gap-1.5 text-xs text-warning">
      <AppIcon name="alert" :size="14" class="mt-px" />
      {{ t('tools.compare.pending') }}
    </p>

    <AppButton
      variant="primary"
      icon="compare"
      class="justify-center"
      :disabled="picked === null || store.active.busy || other?.busy"
      @click="picked !== null && store.startCompare(picked)"
    >
      {{ t('tools.compare.start') }}
    </AppButton>

    <section v-if="comparing" class="flex flex-col gap-2 border-t border-line pt-4">
      <p class="text-[13px] text-fg-muted">{{ t('tools.compare.keys') }}</p>
      <AppButton icon="close" class="justify-center" @click="store.stopCompare()">
        {{ t('tools.compare.stop') }}
      </AppButton>
    </section>
  </template>
</template>
