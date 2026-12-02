<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { layoutText, type TextContent } from 'pdfrs-editor'

import TextEditor from './TextEditor.vue'
import { useEditorStore, type AnnotationView } from '@/stores/editor'

/** Editing a text already placed, over the right side of the page area. */
const props = defineProps<{ annotation: AnnotationView | undefined }>()
/** The text being edited: a copy of the annotation's, made when editing starts. */
const textDraft = defineModel<TextContent>({ required: true })
/** Applied or cancelled: the panel goes away. */
const emit = defineEmits<{ close: [] }>()
const store = useEditorStore()
const { t } = useI18n()

/**
 * Applies the edited text. The font size stays what it is on the page: the
 * box grows or shrinks with the text instead (and a stretched box keeps its
 * stretch).
 */
function applyTextEdit() {
  const annotation = props.annotation
  const draft = textDraft.value
  if (!annotation?.text || !draft || !draft.text.trim()) return
  const before = layoutText(annotation.text.text, annotation.text)
  const after = layoutText(draft.text, draft)
  const width = Math.min(1, (annotation.width * after.width) / before.width)
  const height =
    annotation.height === null ? null : (annotation.height * after.height) / before.height
  store.updateText(annotation.id, draft, { width, height })
  emit('close')
}
</script>

<template>
  <aside
    class="absolute top-3 right-3 z-20 flex max-h-[calc(100%-1.5rem)] w-80 flex-col gap-3 overflow-y-auto rounded-card bg-surface p-4 text-fg shadow-lift"
    :aria-label="t('viewer.pageViewer.textEdit.panel')"
  >
    <TextEditor v-model="textDraft" />
    <div class="flex gap-1.5">
      <button
        class="flex-1 cursor-pointer rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-fg disabled:cursor-default disabled:opacity-45"
        :disabled="!textDraft.text.trim()"
        @click="applyTextEdit"
      >
        {{ t('viewer.pageViewer.textEdit.apply') }}
      </button>
      <button
        class="cursor-pointer rounded-md px-3 py-1.5 text-sm text-fg-muted hover:bg-surface-muted"
        @click="emit('close')"
      >
        {{ t('viewer.pageViewer.textEdit.cancel') }}
      </button>
    </div>
  </aside>
</template>
