<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AppButton from './AppButton.vue'
import ToolScope from './ToolScope.vue'
import { useEditorStore } from '@/stores/editor'

/**
 * Cropping the pages: by hand in the viewer (a box whose sides are dragged),
 * or by taking the white margins away, found on the page as drawn - which
 * works on scans too. On the selected pages or every page shown; applied
 * at once, one undo step each. A crop only narrows what shows: what's cut
 * away stays in the file, and "Ripristina" shows the whole page again.
 */
const store = useEditorStore()
const { t } = useI18n()

/** White kept around the content, in millimetres. */
const paddingMm = ref(3)

/** The pages the tool works on: the selected ones, or every page shown. */
const targets = computed(() => {
  const doc = store.active
  if (!doc) return []
  return doc.selection.size > 0
    ? doc.pages.filter((p) => doc.selection.has(p.id))
    : doc.pages.filter((p) => !p.markedForDeletion)
})

/** One box for all the pages: on by default when there's more than one. */
const uniform = ref(true)

/** Of those, the ones cropped now (known once the page boxes are read). */
const cropped = computed(() => {
  const boxes = store.active?.pageBoxes
  return boxes ? targets.value.filter((p) => boxes[p.id]?.crop).length : 0
})

watch(
  () => store.active?.id,
  (id) => {
    if (id !== undefined) void store.loadPageBoxes(id)
  },
  { immediate: true },
)
</script>

<template>
  <p class="text-[13px] text-fg-muted">{{ t('tools.crop.intro') }}</p>

  <p v-if="!store.active" class="rounded-md bg-surface-muted p-3 text-[13px] text-fg-muted">
    {{ t('tools.crop.noDocument') }}
  </p>

  <template v-else>
    <ToolScope />

    <section class="flex flex-col gap-2">
      <h3 class="text-xs font-semibold text-fg-muted">{{ t('tools.crop.manual') }}</h3>
      <p class="text-[13px] text-fg-muted">{{ t('tools.crop.manualHint') }}</p>
      <AppButton
        icon="crop"
        class="justify-center"
        :disabled="store.active.busy || targets.length === 0"
        @click="store.startCropping()"
      >
        {{ t('tools.crop.manualButton') }}
      </AppButton>
    </section>

    <section class="flex flex-col gap-2 border-t border-line pt-4">
      <h3 class="text-xs font-semibold text-fg-muted">{{ t('tools.crop.margins') }}</h3>
      <p class="text-[13px] text-fg-muted">{{ t('tools.crop.marginsHint') }}</p>
      <label class="flex items-center justify-between gap-3 text-[13px]">
        {{ t('tools.crop.padding') }}
        <input
          v-model.number="paddingMm"
          type="number"
          min="0"
          max="50"
          step="1"
          class="w-20 rounded-md border border-line bg-surface px-2 py-1.5 text-[13px] text-fg"
        />
      </label>
      <template v-if="targets.length > 1">
        <label class="flex cursor-pointer items-center gap-2 text-[13px]">
          <input v-model="uniform" type="checkbox" class="size-4 accent-accent" />
          {{ t('tools.crop.uniform') }}
        </label>
        <p class="text-xs text-fg-muted">{{ t('tools.crop.uniformHint') }}</p>
      </template>
      <AppButton
        variant="primary"
        class="justify-center"
        :disabled="store.active.busy || targets.length === 0"
        @click="
          store.cropToContent({
            paddingMm: Number(paddingMm) || 0,
            uniform: uniform && targets.length > 1,
          })
        "
      >
        {{ t('tools.crop.removeMargins') }}
      </AppButton>
    </section>

    <section v-if="cropped > 0" class="flex flex-col gap-2 border-t border-line pt-4">
      <p class="text-[13px]">{{ t('tools.crop.cropped', cropped) }}</p>
      <AppButton
        icon="restore"
        class="justify-center"
        :disabled="store.active.busy"
        @click="store.resetCrop()"
      >
        {{ t('tools.crop.reset') }}
      </AppButton>
    </section>
  </template>
</template>
