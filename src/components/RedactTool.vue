<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import AppButton from './AppButton.vue'
import AppIcon from './AppIcon.vue'
import IconButton from './IconButton.vue'
import { useEditorStore } from '@/stores/editor'

/**
 * Redaction: marking the areas to take out of the file - drawn on a page in
 * the viewer, or every match of a search - and redacting them, after a
 * confirmation. The marks are pending and undoable; redacting is applied
 * at once (still undoable until saved). Then what it took away, what it
 * couldn't do exactly, and whether the marked text can still be found.
 */
const store = useEditorStore()
const { t } = useI18n()

/** The warnings the engine gives, each with a message of its own. */
const KNOWN_WARNINGS = [
  'type3',
  'unknownCMap',
  'vertical',
  'clipText',
  'partialPaths',
  'imageDecode',
  'formDepth',
  'noFontSize',
  'pattern',
]

/** The marks of the active document, in page order as shown. */
const marks = computed(() => {
  const doc = store.active
  if (!doc) return []
  return doc.pages.flatMap((page, index) =>
    (doc.redactions[page.id] ?? []).map((mark) => ({ ...mark, position: index + 1 })),
  )
})

/** The last redaction of this document, while it's still what the document is. */
const result = computed(() => {
  const last = store.redactionResult
  const doc = store.active
  return last && doc && last.documentId === doc.id && last.version === doc.baselineVersion
    ? last
    : null
})

const totals = computed(() => {
  const sum = { glyphs: 0, images: 0, paths: 0, annotations: 0 }
  for (const page of result.value?.report.pages ?? []) {
    sum.glyphs += page.glyphs
    sum.images += page.images + page.inlineImages
    sum.paths += page.paths
    sum.annotations += page.annotations
  }
  return sum
})

/** The warnings, one line per kind, with the pages it happened on. */
const warnings = computed(() => {
  const byKind = new Map<string, number[]>()
  for (const { kind, page } of result.value?.report.warnings ?? []) {
    const pages = byKind.get(kind) ?? []
    if (!pages.includes(page)) pages.push(page)
    byKind.set(kind, pages)
  }
  return [...byKind].map(([kind, pages]) => ({
    kind,
    text: KNOWN_WARNINGS.includes(kind)
      ? t(`tools.redact.warnings.${kind}`)
      : t('tools.redact.warnings.other', { kind }),
    pages: pages.sort((a, b) => a - b).join(', '),
  }))
})
</script>

<template>
  <p class="text-[13px] text-fg-muted">{{ t('tools.redact.intro') }}</p>

  <p v-if="!store.active" class="rounded-md bg-surface-muted p-3 text-[13px] text-fg-muted">
    {{ t('tools.redact.noDocument') }}
  </p>

  <template v-else>
    <section
      v-if="result"
      class="flex flex-col gap-2 rounded-md border border-line p-3"
      :aria-label="t('tools.redact.result.title')"
      data-redaction-result
    >
      <h3 class="flex items-center gap-1.5 text-[13px] font-semibold">
        <AppIcon name="check" :size="16" class="text-accent" />
        {{
          t('tools.redact.result.done', { areas: result.areas, pages: result.pages }, result.areas)
        }}
      </h3>
      <ul class="flex flex-col gap-0.5 text-xs text-fg-muted">
        <li>{{ t('tools.redact.result.glyphs', totals.glyphs) }}</li>
        <li v-if="totals.images">{{ t('tools.redact.result.images', totals.images) }}</li>
        <li v-if="totals.paths">{{ t('tools.redact.result.paths', totals.paths) }}</li>
        <li v-if="totals.annotations">
          {{ t('tools.redact.result.annotations', totals.annotations) }}
        </li>
      </ul>
      <ul v-if="result.checks.length" class="flex flex-col gap-1">
        <li
          v-for="check in result.checks"
          :key="check.query"
          class="flex items-start gap-1.5 text-[13px]"
          :class="check.remaining === 0 ? 'text-fg' : 'font-semibold text-danger'"
          data-redaction-check
        >
          <AppIcon
            :name="check.remaining === 0 ? 'check' : 'alert'"
            :size="15"
            class="mt-px"
            :class="check.remaining === 0 ? 'text-accent' : 'text-danger'"
          />
          {{
            t(
              'tools.redact.result.remaining',
              { query: check.query, n: check.remaining },
              check.remaining,
            )
          }}
        </li>
      </ul>
      <ul
        v-if="warnings.length"
        class="flex flex-col gap-1"
        :aria-label="t('tools.redact.result.warnings')"
      >
        <li
          v-for="warning in warnings"
          :key="warning.kind"
          class="flex items-start gap-1.5 text-xs text-warning"
        >
          <AppIcon name="alert" :size="14" class="mt-px" />
          <span
            >{{ warning.text }}
            {{ t('tools.redact.result.onPages', { pages: warning.pages }) }}</span
          >
        </li>
      </ul>
      <p class="text-xs text-fg-muted">{{ t('tools.redact.result.undo') }}</p>
    </section>

    <section class="flex flex-col gap-2">
      <h3 class="text-xs font-semibold text-fg-muted">{{ t('tools.redact.mark') }}</h3>
      <p class="text-[13px] text-fg-muted">{{ t('tools.redact.markHint') }}</p>
      <AppButton
        icon="redact"
        class="justify-center"
        :disabled="store.active.busy"
        @click="store.startRedacting()"
      >
        {{ t('tools.redact.draw') }}
      </AppButton>
      <p class="text-[13px] text-fg-muted">{{ t('tools.redact.fromSearch') }}</p>
      <AppButton icon="search" class="justify-center" @click="store.openSearch()">
        {{ t('tools.redact.search') }}
      </AppButton>
    </section>

    <section class="flex flex-col gap-2 border-t border-line pt-4">
      <h3 class="text-xs font-semibold text-fg-muted">
        {{ t('tools.redact.marked', marks.length) }}
      </h3>
      <p v-if="marks.length === 0" class="text-[13px] text-fg-muted">
        {{ t('tools.redact.none') }}
      </p>
      <template v-else>
        <ul
          class="flex max-h-56 flex-col gap-1 overflow-y-auto"
          :aria-label="t('tools.redact.list')"
        >
          <li
            v-for="mark in marks"
            :key="mark.id"
            class="flex items-center gap-2 rounded-md border border-line py-1 pr-1 pl-2 text-[13px]"
            data-redaction-item
          >
            <button
              class="min-w-0 flex-1 cursor-pointer truncate text-left hover:text-accent"
              :title="t('tools.redact.show', { page: mark.position })"
              @click="store.openViewer(mark.page)"
            >
              {{ t('tools.redact.item', { page: mark.position }) }}
            </button>
            <IconButton
              icon="close"
              size="sm"
              :label="t('tools.redact.remove', { page: mark.position })"
              :disabled="store.active.busy"
              @click="store.removeRedaction(mark.id)"
            />
          </li>
        </ul>
        <p class="text-xs text-fg-muted">{{ t('tools.redact.pendingNote') }}</p>
        <button
          class="inline-flex h-8.5 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-danger bg-danger px-3 text-white transition enabled:hover:brightness-110 disabled:cursor-default disabled:opacity-45"
          :disabled="store.active.busy"
          @click="store.confirmingRedaction = true"
        >
          <AppIcon name="redact" />
          {{ t('tools.redact.apply', marks.length) }}
        </button>
      </template>
    </section>
  </template>
</template>
