<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { DocumentId } from 'pdfrs-editor'

import AppIcon from './AppIcon.vue'
import IconButton from './IconButton.vue'
import InlineRename from './InlineRename.vue'
import { PAGE_DRAG_TYPE } from '@/lib/reorder'
import { useEditorStore, type DocumentState } from '@/stores/editor'

const { t } = useI18n()
const store = useEditorStore()
const emit = defineEmits<{ open: [] }>()

/** Each document's thumbnails rendered so far, for the bar under its name. */
const progress = computed(
  () => new Map(store.documents.map((doc) => [doc.id, store.renderProgress(doc.id)])),
)
/** What the dot by a document's name says: edits not applied, not saved, or both. */
const dotTitle = (doc: DocumentState) =>
  [
    doc.hasPendingChanges ? t('app.documents.pending') : '',
    doc.unsaved ? t('app.documents.unsavedTitle') : '',
  ]
    .filter(Boolean)
    .join(' · ')

const percent = (id: DocumentId) => {
  const { done, total } = progress.value.get(id) ?? { done: 0, total: 0 }
  return total ? (100 * done) / total : 100
}

// --- Pages dragged from the grid onto another document ------------------

const dropTarget = ref<DocumentId | null>(null)

/** The document whose name is being edited in place. */
const renaming = ref<DocumentId | null>(null)

/** A locked document takes no pages: there's nothing to add them to until it's unlocked. */
const isLocked = (id: DocumentId) => store.documents.some((d) => d.id === id && d.locked)

const carriesPages = (event: DragEvent) =>
  event.dataTransfer?.types.includes(PAGE_DRAG_TYPE) ?? false

/** Option/Alt (or Ctrl on Windows) held while dropping copies instead of moving. */
const wantsCopy = (event: DragEvent) => event.altKey || event.ctrlKey

function onDragOver(event: DragEvent, id: DocumentId) {
  if (!carriesPages(event) || id === store.activeId || isLocked(id)) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = wantsCopy(event) ? 'copy' : 'move'
  dropTarget.value = id
}

function onDragLeave(event: DragEvent, id: DocumentId) {
  const into = event.relatedTarget as Node | null
  if (dropTarget.value === id && !(event.currentTarget as Element).contains(into)) {
    dropTarget.value = null
  }
}

function onDrop(event: DragEvent, id: DocumentId) {
  if (!carriesPages(event) || id === store.activeId) return
  event.preventDefault()
  dropTarget.value = null
  const pages = (event.dataTransfer?.getData(PAGE_DRAG_TYPE) ?? '')
    .split(',')
    .map(Number)
    .filter((page) => page > 0)
  void store.transferPages(pages, id, wantsCopy(event))
}
</script>

<template>
  <aside class="flex flex-col gap-1 overflow-y-auto border-r border-line bg-surface px-2.5 py-3.5">
    <div class="flex items-center justify-between px-1.5 pb-1.5">
      <h2 class="text-xs font-semibold tracking-wider text-fg-muted uppercase">
        {{ t('app.documents.title') }}
      </h2>
      <IconButton icon="plus" :label="t('app.documents.openFiles')" @click="emit('open')" />
    </div>

    <ul v-if="store.documents.length" class="flex flex-col gap-0.5">
      <li
        v-for="doc in store.documents"
        :key="doc.id"
        class="group relative flex items-center rounded-md transition-colors"
        :class="[
          doc.id === store.activeId ? 'bg-accent-soft text-accent' : 'hover:bg-surface-muted',
          dropTarget === doc.id ? 'ring-2 ring-accent' : '',
        ]"
        :data-doc-id="doc.id"
        @dragover="onDragOver($event, doc.id)"
        @dragleave="onDragLeave($event, doc.id)"
        @drop="onDrop($event, doc.id)"
      >
        <!-- Renaming: the field takes the place of the name; Enter or leaving it saves. -->
        <div
          v-if="renaming === doc.id"
          class="flex min-w-0 flex-1 items-center gap-2 py-1.5 pr-1 pl-2"
        >
          <AppIcon :name="doc.locked ? 'lock' : 'file'" />
          <InlineRename
            class="flex-1"
            :value="doc.name"
            :label="t('app.documents.newName', { name: doc.name })"
            @save="(name) => (store.rename(doc.id, name), (renaming = null))"
            @cancel="renaming = null"
          />
        </div>
        <template v-else>
          <button
            class="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-2 pr-1 pl-2 text-left"
            :aria-current="doc.id === store.activeId"
            @click="store.select(doc.id)"
            @dblclick="renaming = doc.id"
          >
            <span
              v-if="doc.locked"
              role="img"
              :aria-label="t('app.documents.locked')"
              class="text-warning"
            >
              <AppIcon name="lock" />
            </span>
            <AppIcon v-else name="file" />
            <span
              class="flex-1 truncate"
              :title="doc.locked ? t('app.documents.lockedTitle', { name: doc.name }) : doc.name"
              >{{ doc.name }}</span
            >
            <span class="flex items-center gap-1.5 text-xs text-fg-muted">
              <!-- Edits not applied (orange), or not saved anywhere yet (the document's colour). -->
              <span
                v-if="doc.hasPendingChanges || doc.unsaved"
                class="size-1.75 rounded-full"
                :class="doc.hasPendingChanges ? 'bg-warning' : 'bg-current'"
                role="img"
                :aria-label="dotTitle(doc)"
                :title="dotTitle(doc)"
                :data-unsaved="doc.unsaved || undefined"
              />
              <template v-if="!doc.locked">{{ doc.pages.length }}</template>
            </span>
          </button>
          <IconButton
            icon="pen"
            :label="t('app.documents.rename', { name: doc.name })"
            size="sm"
            class="opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
            :title="t('app.documents.renameHint')"
            @click="renaming = doc.id"
          />
        </template>
        <IconButton
          icon="close"
          :label="t('app.documents.close', { name: doc.name })"
          size="sm"
          class="mr-1 focus-visible:opacity-100"
          :class="doc.id === store.activeId ? '' : 'opacity-0 group-hover:opacity-100'"
          @click="store.close(doc.id)"
        />
        <!--
          Thumbnails rendered so far: fills as the pages render, fades out
          once they all are. Back to empty when the thumbnail size changes,
          as they're rendered again at the new resolution.
        -->
        <div
          class="pointer-events-none absolute inset-x-2 bottom-0.5 h-0.5 overflow-hidden rounded-full bg-line transition-opacity duration-500"
          :class="percent(doc.id) < 100 ? 'opacity-100' : 'opacity-0'"
          role="progressbar"
          :aria-label="t('app.documents.thumbnails', { name: doc.name })"
          aria-valuemin="0"
          :aria-valuemax="progress.get(doc.id)?.total ?? 0"
          :aria-valuenow="progress.get(doc.id)?.done ?? 0"
          :aria-hidden="percent(doc.id) >= 100"
        >
          <div
            class="h-full rounded-full bg-accent transition-[width] duration-300 ease-out"
            :style="{ width: `${percent(doc.id)}%` }"
          />
        </div>
      </li>
    </ul>
    <p v-else class="mx-2 my-1 text-[13px] text-fg-muted">{{ t('app.documents.empty') }}</p>

    <p v-if="store.loading" class="mx-2 my-1 text-[13px] text-fg-muted">
      {{ t('app.documents.loading') }}
    </p>

    <!--
      At the bottom, out of the list's way: shown when the drag starts, it
      must not push the documents down from under the pointer.
    -->
    <p
      v-if="store.draggingPages && store.documents.length > 1"
      class="mx-1.5 mt-auto rounded-md border border-dashed border-accent px-2 py-1.5 text-xs text-accent"
    >
      {{ t('app.documents.dropHint') }}
    </p>
  </aside>
</template>
