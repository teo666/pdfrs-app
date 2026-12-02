<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { useEditorStore, type AnnotationView } from '@/stores/editor'

/**
 * What applies to the selected signature, image or text: on this page
 * only or on all of them, its proportions, editing the text, removing it.
 */
defineProps<{
  selected: AnnotationView
  /** The signature panel is open (on narrow screens the bar makes room for it). */
  signing: boolean
}>()
const emit = defineEmits<{ editText: []; remove: [] }>()
const store = useEditorStore()
const { t } = useI18n()
</script>

<template>
  <div
    class="absolute bottom-4 left-1/2 z-10 flex max-w-[calc(100%-2rem)] -translate-x-1/2 flex-wrap items-center gap-x-4 gap-y-1.5 rounded-card bg-black/80 px-4 py-2.5 text-sm shadow-lift backdrop-blur"
    :class="{
      // On narrow screens the signature panel floats over the right
      // side: the bar takes the space left of it.
      'max-md:right-76 max-md:left-4 max-md:max-w-none max-md:translate-x-0': signing,
    }"
    role="group"
    :aria-label="
      selected.kind === 'image'
        ? t('viewer.pageViewer.selected.image')
        : selected.kind === 'text'
          ? t('viewer.pageViewer.selected.text')
          : t('viewer.pageViewer.selected.signature')
    "
  >
    <label class="flex cursor-pointer items-center gap-2 font-semibold">
      <input
        type="checkbox"
        class="size-4 cursor-pointer accent-accent"
        :checked="selected.linked"
        @change="store.setOnAllPages(selected.id, ($event.target as HTMLInputElement).checked)"
      />
      {{ t('viewer.pageViewer.selected.onAllPages') }}
      <span v-if="selected.linked" class="font-normal text-white/60">
        ({{ store.linkedCopies(selected.group) }})
      </span>
    </label>
    <span class="text-xs text-white/60">
      {{
        selected.linked
          ? t('viewer.pageViewer.selected.linked')
          : selected.group !== null
            ? t('viewer.pageViewer.selected.unlinked')
            : t('viewer.pageViewer.selected.single')
      }}
    </span>
    <button
      v-if="selected.kind === 'text'"
      class="cursor-pointer rounded-md px-2 py-1 text-xs font-semibold hover:bg-white/10"
      :title="t('viewer.pageViewer.selected.editTextTitle')"
      @click="emit('editText')"
    >
      {{ t('viewer.pageViewer.selected.editText') }}
    </button>
    <button
      v-if="selected.height !== null"
      class="cursor-pointer rounded-md px-2 py-1 text-xs font-semibold hover:bg-white/10"
      :title="t('viewer.pageViewer.selected.resetProportionsTitle')"
      @click="store.updateAnnotation(selected.id, { height: null })"
    >
      {{ t('viewer.pageViewer.selected.resetProportions') }}
    </button>
    <button
      class="cursor-pointer rounded-md px-2 py-1 text-xs font-semibold text-danger hover:bg-white/10"
      @click="emit('remove')"
    >
      {{
        selected.linked
          ? t('viewer.pageViewer.selected.removeLinked', {
              count: store.linkedCopies(selected.group),
            })
          : t('viewer.pageViewer.selected.remove')
      }}
    </button>
  </div>
</template>
