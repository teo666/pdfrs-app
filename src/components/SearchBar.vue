<script setup lang="ts">
import { computed, nextTick, onMounted, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from './AppIcon.vue'
import { useEditorStore } from '@/stores/editor'

/**
 * The search field (⌘F / Ctrl+F) with its count, the previous and next
 * buttons, the case and whole-word switches, and closing. Enter goes to
 * the next match and ⇧Enter to the previous one (F3 and ⇧F3 too, from
 * anywhere); Esc closes it. The same bar sits over the pages and in the
 * viewer (`dark`): the state is the store's.
 */
const { dark = false } = defineProps<{ dark?: boolean }>()
const store = useEditorStore()
const { t } = useI18n()
const field = useTemplateRef<HTMLInputElement>('field')

const query = computed({
  get: () => store.search.query,
  set: (value: string) => store.setSearch({ query: value }),
})

/** "3 di 12", "12 risultati", "Nessun risultato", or how far the search has got. */
const summary = computed(() => {
  const { search } = store
  if (!search.query.trim()) return ''
  if (search.progress) return t('viewer.search.progress', search.progress)
  const total = search.matches.length
  if (total === 0) return t('viewer.search.none')
  return search.current >= 0
    ? t('viewer.search.position', { current: search.current + 1, total })
    : t('viewer.search.found', total)
})

/** The match shown, with the text around it, for its tooltip. */
const context = computed(() => {
  const match = store.search.matches[store.search.current]
  return match ? `…${match.before}${match.match}${match.after}…` : undefined
})

function focus() {
  // Only the bar that can take it does: the one behind the open viewer is inert.
  void nextTick(() => {
    field.value?.focus()
    field.value?.select()
  })
}
watch(() => store.search.focusRequest, focus)
onMounted(focus)

/**
 * Closes the search. In the viewer the focus goes back to it, not to the
 * page behind: its keys (the arrows, Esc) must keep working.
 */
function close() {
  const viewer = field.value?.closest<HTMLElement>('dialog')
  store.closeSearch()
  viewer?.focus()
}

/** Marks every match to be redacted (applied from the Oscura tool, which opens). */
function markAll() {
  const { matches, query, caseSensitive, wholeWord } = store.search
  store.markMatches(matches, { query, caseSensitive, wholeWord })
}

function onKeyDown(event: KeyboardEvent) {
  if (event.key === 'Enter') {
    event.preventDefault()
    store.stepSearch(event.shiftKey ? -1 : 1)
  } else if (event.key === 'Escape') {
    // Closes the bar, not the viewer around it.
    event.preventDefault()
    event.stopPropagation()
    close()
  }
}

const toggleClass = (on: boolean) =>
  dark
    ? on
      ? 'bg-white text-black'
      : 'text-white/75 hover:bg-white/15 hover:text-white'
    : on
      ? 'bg-accent-soft text-accent'
      : 'text-fg-muted hover:bg-surface-muted hover:text-fg'
const buttonClass = computed(() =>
  dark
    ? 'text-white/80 hover:bg-white/15 hover:text-white disabled:opacity-35'
    : 'text-fg-muted hover:bg-surface-muted hover:text-fg disabled:opacity-35',
)
</script>

<template>
  <div
    class="flex items-center gap-1 rounded-card py-1 pr-1 pl-2.5 text-[13px]"
    :class="
      dark ? 'bg-black/80 text-white shadow-lift backdrop-blur' : 'border border-line bg-surface'
    "
    role="search"
    :aria-label="t('viewer.search.label')"
  >
    <AppIcon name="search" :size="15" :class="dark ? 'text-white/60' : 'text-fg-muted'" />
    <input
      ref="field"
      v-model="query"
      type="search"
      class="w-44 min-w-0 flex-1 bg-transparent px-1 py-1 outline-none [&::-webkit-search-cancel-button]:hidden"
      :class="dark ? 'placeholder:text-white/50' : 'placeholder:text-fg-muted'"
      :placeholder="t('viewer.search.placeholder')"
      :aria-label="t('viewer.search.field')"
      spellcheck="false"
      autocomplete="off"
      @keydown="onKeyDown"
    />
    <output
      class="px-1 text-xs whitespace-nowrap tabular-nums"
      :class="dark ? 'text-white/70' : 'text-fg-muted'"
      :title="context"
      aria-live="polite"
      >{{ summary }}</output
    >
    <button
      class="cursor-pointer rounded px-1.5 py-1 text-xs font-semibold transition-colors"
      :class="toggleClass(store.search.caseSensitive)"
      :aria-pressed="store.search.caseSensitive"
      :aria-label="t('viewer.search.caseSensitive')"
      :title="t('viewer.search.caseSensitive')"
      @click="store.setSearch({ caseSensitive: !store.search.caseSensitive })"
    >
      Aa
    </button>
    <button
      class="cursor-pointer rounded px-1.5 py-1 text-xs font-semibold underline decoration-1 underline-offset-2 transition-colors"
      :class="toggleClass(store.search.wholeWord)"
      :aria-pressed="store.search.wholeWord"
      :aria-label="t('viewer.search.wholeWord')"
      :title="t('viewer.search.wholeWord')"
      @click="store.setSearch({ wholeWord: !store.search.wholeWord })"
    >
      ab
    </button>
    <button
      class="grid size-7 cursor-pointer place-items-center rounded transition-colors disabled:cursor-default"
      :class="buttonClass"
      :aria-label="t('viewer.search.previous')"
      :title="t('viewer.search.previousTitle')"
      :disabled="store.search.matches.length === 0"
      @click="store.stepSearch(-1)"
    >
      <AppIcon name="chevron-up" :size="16" />
    </button>
    <button
      class="grid size-7 cursor-pointer place-items-center rounded transition-colors disabled:cursor-default"
      :class="buttonClass"
      :aria-label="t('viewer.search.next')"
      :title="t('viewer.search.nextTitle')"
      :disabled="store.search.matches.length === 0"
      @click="store.stepSearch(1)"
    >
      <AppIcon name="chevron-down" :size="16" />
    </button>
    <button
      class="grid size-7 cursor-pointer place-items-center rounded transition-colors disabled:cursor-default"
      :class="buttonClass"
      :aria-label="t('viewer.search.redactAll')"
      :title="t('viewer.search.redactAllTitle')"
      :disabled="store.search.matches.length === 0 || store.active?.busy"
      @click="markAll"
    >
      <AppIcon name="redact" :size="15" />
    </button>
    <button
      class="grid size-7 cursor-pointer place-items-center rounded transition-colors"
      :class="buttonClass"
      :aria-label="t('viewer.search.close')"
      :title="t('viewer.search.closeTitle')"
      @click="close"
    >
      <AppIcon name="close" :size="15" />
    </button>
  </div>
</template>
