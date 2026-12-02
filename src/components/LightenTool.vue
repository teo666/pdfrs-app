<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { CompressionLevel } from 'pdfrs-editor'

import AppButton from './AppButton.vue'
import AppIcon from './AppIcon.vue'
import { formatBytes } from '@/lib/format'
import { useEditorStore } from '@/stores/editor'

/**
 * A lighter copy of the document as it looks now: always without losing
 * anything (thumbnails and private data dropped, identical fonts and images
 * stored once, everything packed tighter), and, at a level of your choice,
 * with the images recompressed too. Then the size before and after, and
 * what made the difference. The original stays as it is.
 */
const store = useEditorStore()
const { t } = useI18n()

type Choice = 'lossless' | CompressionLevel
const CHOICES: Choice[] = ['lossless', 'high', 'balanced', 'small']
const choice = ref<Choice>('lossless')
const removeXmp = ref(false)

function run() {
  void store.lighten({
    images: choice.value === 'lossless' ? null : choice.value,
    removeXmp: removeXmp.value,
  })
}

/** The last result, with its sizes ready to show. */
const outcome = computed(() => {
  const last = store.lightenResult
  if (!last) return null
  const { result } = last
  const saved = result.bytesBefore - result.bytesAfter
  const images = result.images
  const imageSaving = images && last.copy !== null ? images.bytesBefore - images.bytesAfter : 0
  return {
    ...last,
    before: formatBytes(result.bytesBefore),
    after: formatBytes(result.bytesAfter),
    percent: Math.round((100 * saved) / Math.max(1, result.bytesBefore)),
    imageSaving: imageSaving > 0 ? formatBytes(imageSaving) : null,
    structureSaving: saved - imageSaving > 0 ? formatBytes(saved - imageSaving) : null,
    fontBytes: formatBytes(result.fullFontBytes),
  }
})
</script>

<template>
  <p class="text-[13px] text-fg-muted">{{ t('tools.lighten.intro') }}</p>

  <p v-if="!store.active" class="rounded-md bg-surface-muted p-3 text-[13px] text-fg-muted">
    {{ t('tools.lighten.noDocument') }}
  </p>

  <template v-else>
    <fieldset class="flex flex-col gap-1.5">
      <legend class="mb-1.5 text-xs font-semibold text-fg-muted">
        {{ t('tools.lighten.how') }}
      </legend>
      <label
        v-for="option in CHOICES"
        :key="option"
        class="flex cursor-pointer items-start gap-2 rounded-md border p-2"
        :class="choice === option ? 'border-accent bg-accent-soft' : 'border-line'"
      >
        <input
          v-model="choice"
          type="radio"
          name="lighten-level"
          :value="option"
          class="mt-0.5 size-4 accent-accent"
        />
        <span class="flex flex-col">
          <span class="text-[13px] font-semibold">{{
            t(`tools.lighten.levels.${option}.label`)
          }}</span>
          <span class="text-xs text-fg-muted">{{ t(`tools.lighten.levels.${option}.hint`) }}</span>
        </span>
      </label>
    </fieldset>

    <label class="flex cursor-pointer items-start gap-2 text-[13px]">
      <input v-model="removeXmp" type="checkbox" class="mt-0.5 size-4 accent-accent" />
      <span class="flex flex-col">
        {{ t('tools.lighten.removeXmp') }}
        <span class="text-xs text-fg-muted">{{ t('tools.lighten.removeXmpHint') }}</span>
      </span>
    </label>

    <!-- Known before making the copy once the form is read: a signed file is a warning. -->
    <p
      class="flex items-start gap-1.5 text-xs"
      :class="store.active.form?.signed ? 'font-semibold text-warning' : 'text-fg-muted'"
    >
      <AppIcon :name="store.active.form?.signed ? 'alert' : 'info'" :size="14" class="mt-px" />
      {{ t('tools.lighten.signedNote') }}
    </p>

    <AppButton
      variant="primary"
      icon="file-plus"
      class="justify-center"
      :disabled="store.active.busy"
      @click="run"
    >
      {{ t('tools.lighten.submit') }}
    </AppButton>

    <section
      v-if="outcome"
      class="flex flex-col gap-2 rounded-md border border-line p-3"
      :aria-label="t('tools.lighten.result.title')"
      data-lighten-result
    >
      <template v-if="outcome.copy !== null">
        <h3 class="flex items-center gap-1.5 text-[13px] font-semibold">
          <AppIcon name="check" :size="16" class="text-accent" />
          {{ outcome.name }}
        </h3>
        <p class="text-[13px]" data-lighten-sizes>
          {{
            t('tools.lighten.result.sizes', {
              before: outcome.before,
              after: outcome.after,
              percent: outcome.percent,
            })
          }}
        </p>
        <ul class="flex flex-col gap-0.5 text-xs text-fg-muted">
          <li v-if="outcome.imageSaving">
            {{ t('tools.lighten.result.images', { size: outcome.imageSaving }) }}
          </li>
          <li v-if="outcome.structureSaving">
            {{ t('tools.lighten.result.structure', { size: outcome.structureSaving }) }}
          </li>
          <li v-if="outcome.result.removed">
            {{ t('tools.lighten.result.removed', outcome.result.removed) }}
          </li>
          <li v-if="outcome.result.deduplicated">
            {{ t('tools.lighten.result.deduplicated', outcome.result.deduplicated) }}
          </li>
          <li v-if="outcome.result.recompressed">
            {{ t('tools.lighten.result.recompressed', outcome.result.recompressed) }}
          </li>
        </ul>
      </template>
      <p v-else class="text-[13px]" data-lighten-sizes>
        {{ t('tools.lighten.result.notLighter', { size: outcome.before }) }}
      </p>
      <p v-if="outcome.result.fullFonts" class="text-xs text-fg-muted">
        {{
          t(
            'tools.lighten.result.fullFonts',
            { n: outcome.result.fullFonts, size: outcome.fontBytes },
            outcome.result.fullFonts,
          )
        }}
      </p>
      <p
        v-if="outcome.result.signed"
        class="flex items-start gap-1.5 text-xs font-semibold text-warning"
        data-lighten-signed
      >
        <AppIcon name="alert" :size="14" class="mt-px" />
        {{ t('tools.lighten.result.signed') }}
      </p>
      <p v-if="outcome.result.restrictionsKept" class="text-xs text-fg-muted">
        {{ t('tools.lighten.result.restrictionsKept') }}
      </p>
      <AppButton
        v-if="
          outcome.copy !== null &&
          store.activeId !== outcome.source &&
          store.documents.some((doc) => doc.id === outcome?.source)
        "
        icon="undo"
        class="justify-center"
        @click="store.select(outcome.source)"
      >
        {{ t('tools.lighten.result.backToOriginal') }}
      </AppButton>
    </section>
  </template>
</template>
