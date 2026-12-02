<script setup lang="ts">
import { computed, onMounted, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AppButton from './AppButton.vue'
import AppIcon from './AppIcon.vue'
import { useEditorStore } from '@/stores/editor'

/**
 * The "are you sure" before redacting: what goes, and that once saved it
 * can't be got back. A modal dialog of its own, so it shows above the
 * viewer too; Esc or "Annulla" closes it without doing anything.
 */
const store = useEditorStore()
const { t } = useI18n()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')

const marks = computed(() => Object.values(store.active?.redactions ?? {}).flatMap((list) => list))
const pages = computed(() => new Set(marks.value.map((mark) => mark.page)).size)

onMounted(() => dialog.value?.showModal())

function cancel() {
  store.confirmingRedaction = false
}

function confirm() {
  const { query, caseSensitive, wholeWord } = store.search
  void store.applyRedactions(store.search.open ? [{ query, caseSensitive, wholeWord }] : [])
}
</script>

<template>
  <dialog
    ref="dialog"
    class="m-auto w-[min(28rem,calc(100%-2rem))] rounded-card border border-line bg-surface p-5 text-fg shadow-lift backdrop:bg-black/50"
    :aria-label="t('tools.redact.confirm.title')"
    @cancel.prevent="cancel"
  >
    <h2 class="flex items-center gap-2 text-base font-semibold">
      <AppIcon name="alert" class="text-danger" />
      {{ t('tools.redact.confirm.title') }}
    </h2>
    <p class="mt-3 text-[13px]">
      {{ t('tools.redact.confirm.what', { areas: marks.length, pages }, marks.length) }}
    </p>
    <p class="mt-2 text-[13px] font-semibold">{{ t('tools.redact.confirm.final') }}</p>
    <div class="mt-5 flex justify-end gap-2">
      <AppButton @click="cancel">{{ t('tools.redact.confirm.cancel') }}</AppButton>
      <button
        class="inline-flex h-8.5 cursor-pointer items-center gap-1.5 rounded-md border border-danger bg-danger px-3 whitespace-nowrap text-white transition hover:brightness-110"
        data-confirm-redaction
        @click="confirm"
      >
        <AppIcon name="redact" />
        {{ t('tools.redact.confirm.apply') }}
      </button>
    </div>
  </dialog>
</template>
