<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import IconButton from './IconButton.vue'
import BookletTool from './BookletTool.vue'
import CompareTool from './CompareTool.vue'
import CropTool from './CropTool.vue'
import ImageTool from './ImageTool.vue'
import FormTool from './FormTool.vue'
import HistoryTool from './HistoryTool.vue'
import ImagesTool from './ImagesTool.vue'
import LightenTool from './LightenTool.vue'
import MergeTool from './MergeTool.vue'
import NupTool from './NupTool.vue'
import OutlineTool from './OutlineTool.vue'
import PropertiesTool from './PropertiesTool.vue'
import ProtectTool from './ProtectTool.vue'
import SignTool from './SignTool.vue'
import SplitTool from './SplitTool.vue'
import TextTool from './TextTool.vue'
import WatermarkTool from './WatermarkTool.vue'
import PageNumbersTool from './PageNumbersTool.vue'
import RedactTool from './RedactTool.vue'
import { useEditorStore } from '@/stores/editor'

const store = useEditorStore()
const { t } = useI18n()

const title = computed(() => (store.activeTool ? t(`tools.panel.titles.${store.activeTool}`) : ''))
</script>

<template>
  <aside
    v-if="store.activeTool"
    class="flex w-80 flex-col overflow-hidden border-l border-line bg-surface"
    :aria-label="title"
  >
    <header class="flex items-center justify-between border-b border-line px-4 py-3">
      <h2 class="text-sm font-semibold">{{ title }}</h2>
      <IconButton icon="close" :label="t('tools.panel.close')" @click="store.activeTool = null" />
    </header>
    <div class="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
      <!-- A locked document has no pages to work on; merging lists the others. -->
      <p
        v-if="store.active?.locked && store.activeTool !== 'merge'"
        class="rounded-md bg-surface-muted p-3 text-[13px] text-fg-muted"
      >
        {{ t('tools.panel.locked', { name: store.active.name }) }}
      </p>
      <SignTool v-else-if="store.activeTool === 'sign'" />
      <ImageTool v-else-if="store.activeTool === 'image'" />
      <TextTool v-else-if="store.activeTool === 'text'" />
      <WatermarkTool v-else-if="store.activeTool === 'watermark'" />
      <PageNumbersTool v-else-if="store.activeTool === 'pageNumbers'" />
      <FormTool v-else-if="store.activeTool === 'form'" />
      <CropTool v-else-if="store.activeTool === 'crop'" />
      <RedactTool v-else-if="store.activeTool === 'redact'" />
      <MergeTool v-else-if="store.activeTool === 'merge'" />
      <SplitTool v-else-if="store.activeTool === 'split'" />
      <NupTool v-else-if="store.activeTool === 'nup'" />
      <BookletTool v-else-if="store.activeTool === 'booklet'" />
      <CompareTool v-else-if="store.activeTool === 'compare'" />
      <ProtectTool v-else-if="store.activeTool === 'protect'" />
      <PropertiesTool v-else-if="store.activeTool === 'properties'" />
      <ImagesTool v-else-if="store.activeTool === 'images'" />
      <LightenTool v-else-if="store.activeTool === 'lighten'" />
      <HistoryTool v-else-if="store.activeTool === 'history'" />
      <OutlineTool v-else-if="store.activeTool === 'outline'" />
    </div>
  </aside>
</template>
