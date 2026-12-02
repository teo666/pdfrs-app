<script setup lang="ts">
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { FieldValue, FormField } from 'pdfrs-editor'

import AppButton from './AppButton.vue'
import AppIcon from './AppIcon.vue'
import IconButton from './IconButton.vue'
import { fillable, isEmpty, useEditorStore } from '@/stores/editor'

/**
 * The document's form: every field with its value, the required ones still
 * empty, those changed and not applied yet (each can go back to what the
 * file has). A click opens the page with the focus in the field, where it's
 * filled in. The fields can be outlined, emptied all at once, or flattened
 * into the pages. Warnings for XFA, signatures, scripts and restrictions.
 */
const store = useEditorStore()
const { t } = useI18n()
const doc = computed(() => store.active)
const form = computed(() => doc.value?.form ?? null)

watch(
  () => store.active?.id,
  (id) => {
    if (id !== undefined) void store.loadForm(id)
  },
  { immediate: true },
)

const fields = computed(() => form.value?.fields ?? [])
const pending = computed(() => new Set(doc.value?.pendingFields ?? []))
const missing = computed(() =>
  fields.value.filter((field) => field.required && isEmpty(field.value)),
)
const filled = computed(() =>
  fields.value.filter((field) => fillable(field) && !isEmpty(field.value)),
)

/** What a field holds, in a few words. */
function summary(field: FormField): string {
  const value: FieldValue = field.value
  if (field.kind === 'button') return t('tools.form.kinds.button')
  if (field.kind === 'signature') return t('tools.form.kinds.signature')
  if (isEmpty(value)) return t('tools.form.empty')
  if (field.kind === 'checkbox') return t('tools.form.checked')
  if (field.password) return '••••'
  const label = (choice: string) =>
    field.options.find((option) => option.export === choice)?.label ?? choice
  if (Array.isArray(value)) return value.map(label).join(', ')
  return typeof value === 'string' ? label(value) : ''
}

/** Its page, as shown now (the first box's). */
function pageOf(field: FormField): number | null {
  const page = field.widgets[0]?.page
  const index = doc.value?.pages.findIndex((p) => p.id === page) ?? -1
  return index === -1 ? null : index + 1
}
</script>

<template>
  <p class="text-[13px] text-fg-muted">{{ t('tools.form.intro') }}</p>

  <p v-if="!doc" class="rounded-md bg-surface-muted p-3 text-[13px] text-fg-muted">
    {{ t('tools.form.noDocument') }}
  </p>
  <p v-else-if="form === null" class="text-[13px] text-fg-muted">{{ t('tools.form.reading') }}</p>
  <p
    v-else-if="form.xfa === 'dynamic'"
    class="flex items-start gap-1.5 rounded-md bg-surface-muted p-3 text-[13px]"
  >
    <AppIcon name="alert" :size="16" class="mt-px text-warning" />
    {{ t('tools.form.xfaDynamic') }}
  </p>
  <p
    v-else-if="fields.length === 0"
    class="rounded-md bg-surface-muted p-3 text-[13px] text-fg-muted"
  >
    {{ t('tools.form.none') }}
  </p>

  <template v-else>
    <ul class="flex flex-col gap-1.5 text-xs" :aria-label="t('tools.form.warnings')">
      <li v-if="!doc.canFillForm" class="flex items-start gap-1.5 text-danger" data-form-warning>
        <AppIcon name="lock" :size="14" class="mt-px" />
        {{ t('tools.form.restricted') }}
      </li>
      <li v-if="form.signed" class="flex items-start gap-1.5 text-warning" data-form-warning>
        <AppIcon name="alert" :size="14" class="mt-px" />
        {{ t('tools.form.signed') }}
      </li>
      <li
        v-if="form.xfa === 'hybrid'"
        class="flex items-start gap-1.5 text-warning"
        data-form-warning
      >
        <AppIcon name="alert" :size="14" class="mt-px" />
        {{ t('tools.form.xfaHybrid') }}
      </li>
      <li v-if="form.scripts" class="flex items-start gap-1.5 text-fg-muted" data-form-warning>
        <AppIcon name="info" :size="14" class="mt-px" />
        {{ t('tools.form.scripts') }}
      </li>
    </ul>

    <p class="text-[13px]" data-form-summary>
      <strong>{{ t('tools.form.count', fields.length) }}</strong>
      <span v-if="missing.length" class="text-danger">
        · {{ t('tools.form.missing', missing.length) }}</span
      >
      <span v-if="pending.size" class="text-fg-muted">
        · {{ t('tools.form.pending', pending.size) }}</span
      >
    </p>

    <label class="flex cursor-pointer items-center gap-2 text-[13px]">
      <input v-model="store.highlightFields" type="checkbox" class="size-4 accent-accent" />
      {{ t('tools.form.highlight') }}
    </label>

    <ul class="flex flex-col gap-1" :aria-label="t('tools.form.list')">
      <li
        v-for="field in fields"
        :key="field.name"
        class="flex items-center gap-1 rounded-md border py-1 pr-1 pl-2"
        :class="
          field.required && isEmpty(field.value)
            ? 'border-danger/50 bg-danger-soft'
            : pending.has(field.name)
              ? 'border-accent/50 bg-accent-soft'
              : 'border-line'
        "
        :data-field-item="field.name"
      >
        <button
          class="flex min-w-0 flex-1 cursor-pointer flex-col text-left disabled:cursor-default"
          :disabled="field.widgets.length === 0"
          :title="t('tools.form.goTo', { page: pageOf(field) ?? '?' })"
          @click="store.goToField(field.name)"
        >
          <span class="flex items-center gap-1 text-[13px] font-semibold">
            <span class="truncate">{{ field.name }}</span>
            <span v-if="field.required" class="text-danger" :title="t('tools.form.required')"
              >*</span
            >
            <AppIcon
              v-if="field.readOnly"
              name="lock"
              :size="12"
              class="shrink-0 text-fg-muted"
              :aria-label="t('tools.form.readOnly')"
            />
          </span>
          <span class="truncate text-xs text-fg-muted">
            {{ t(`tools.form.kinds.${field.kind}`) }} · {{ summary(field) }}
            <template v-if="pageOf(field)">
              · {{ t('tools.form.page', { page: pageOf(field) }) }}</template
            >
          </span>
        </button>
        <IconButton
          v-if="pending.has(field.name)"
          icon="undo"
          size="sm"
          :label="t('tools.form.reset', { name: field.name })"
          :disabled="doc.busy"
          @click="store.resetFieldValue(field.name)"
        />
      </li>
    </ul>

    <p class="text-xs text-fg-muted">{{ t('tools.form.applyNote') }}</p>

    <section class="flex flex-col gap-2 border-t border-line pt-4">
      <AppButton
        icon="trash"
        class="justify-center"
        :disabled="doc.busy || !doc.canFillForm || filled.length === 0"
        @click="store.clearForm()"
      >
        {{ t('tools.form.clear') }}
      </AppButton>
      <p class="text-xs text-fg-muted">{{ t('tools.form.flattenHint') }}</p>
      <AppButton
        icon="layout-grid"
        class="justify-center"
        :disabled="doc.busy"
        @click="store.flattenForm()"
      >
        {{ t('tools.form.flatten') }}
      </AppButton>
    </section>
  </template>
</template>
