<script setup lang="ts">
import { computed, nextTick, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { FieldValue, FormField } from 'pdfrs-editor'

import { isEmpty, type FieldWidget } from '@/stores/editor'

/**
 * The form fields on the page in the viewer, ready to fill in: a text box,
 * a check box, a radio button, a menu or a list on each widget, placed in
 * fractions of the page inside the turned page div. Each one is opaque
 * (the page underneath still shows the old value until it's applied), in
 * the field's font and size, in the engine's tab order. Tab past the last
 * field, or ⇧Tab before the first, asks for the next or previous page.
 */
const props = defineProps<{
  widgets: FieldWidget[]
  fields: FormField[]
  /** Size of the (unrotated) page on screen, in CSS pixels, and pixels per point. */
  pageWidth: number
  pageHeight: number
  scale: number
  /** Nothing can be filled in (restrictions, or the document is busy). */
  disabled?: boolean
  /** The fields are outlined. */
  highlight?: boolean
  /** A widget to put the focus in once it's here, and where in the page's order to start: first or last. */
  focus?: { name: string; index: number } | 'first' | 'last' | null
}>()
const emit = defineEmits<{
  set: [name: string, value: FieldValue]
  /** Tab out of the page's last field (1) or before its first (-1). */
  leave: [direction: 1 | -1]
  /** The focus asked for has been put. */
  focused: []
}>()
const { t } = useI18n()
const root = useTemplateRef<HTMLElement>('root')

const byName = computed(() => new Map(props.fields.map((field) => [field.name, field])))

/** The widgets with a control: push buttons and signatures have none. */
const items = computed(() =>
  props.widgets.flatMap((item) => {
    const field = byName.value.get(item.name)
    return field && field.kind !== 'button' && field.kind !== 'signature'
      ? [{ ...item, field }]
      : []
  }),
)

const FAMILIES = {
  helvetica: 'Helvetica, Arial, sans-serif',
  times: '"Times New Roman", Times, serif',
  courier: '"Courier New", Courier, monospace',
}

const percent = (value: number) => `${value * 100}%`

/** The box on the page, and - for a field turned in its box - the control turned inside it. */
function boxStyle(item: FieldWidget) {
  const { x, y, width, height } = item.widget
  return { left: percent(x), top: percent(y), width: percent(width), height: percent(height) }
}

function controlStyle(item: FieldWidget & { field: FormField }) {
  const { widget, field } = item
  const turned = widget.rotation % 180 !== 0
  // In CSS pixels, along the field's own axes.
  const w = (turned ? widget.height * props.pageHeight : widget.width * props.pageWidth) || 1
  const h = (turned ? widget.width * props.pageWidth : widget.height * props.pageHeight) || 1
  // Size 0 is "as big as fits": a line of the box, a row of a list, at most 12 pt for several lines.
  const rows = field.kind === 'list' ? Math.max(2, field.options.length) : 1
  const auto = field.multiline || rows > 1 ? Math.min(12 * props.scale, (h / rows) * 0.8) : h * 0.65
  const size = Math.max(4, field.font.size > 0 ? field.font.size * props.scale : auto)
  const style: Record<string, string> = {
    width: `${w}px`,
    height: `${h}px`,
    fontFamily: FAMILIES[field.font.family],
    fontWeight: field.font.bold ? '700' : '400',
    fontStyle: field.font.italic ? 'italic' : 'normal',
    fontSize: `${size}px`,
    color: field.font.color,
    textAlign: field.align,
    backgroundColor: widget.background ?? '#ffffff',
    transform: `translate(-50%, -50%) rotate(${widget.rotation}deg)`,
  }
  if (field.comb && field.maxLen) {
    // One character per cell: a monospace letter is about 0.6em wide.
    const cell = w / field.maxLen
    const gap = Math.max(0, cell - 0.6 * size)
    style.fontFamily = FAMILIES.courier
    style.letterSpacing = `${gap}px`
    style.paddingLeft = `${gap / 2}px`
    style.textAlign = 'left'
  }
  return style
}

const text = (value: FieldValue) =>
  typeof value === 'string' ? value : Array.isArray(value) ? (value[0] ?? '') : ''
const chosen = (value: FieldValue) =>
  Array.isArray(value) ? value : typeof value === 'string' && value ? [value] : []

/** Required and still empty: outlined in red. */
const missing = (field: FormField) => field.required && isEmpty(field.value)

const locked = (field: FormField) => props.disabled || field.readOnly

function onText(item: { name: string }, event: Event) {
  emit('set', item.name, (event.target as HTMLInputElement | HTMLTextAreaElement).value)
}

function onList(field: FormField, event: Event) {
  const select = event.target as HTMLSelectElement
  const values = [...select.selectedOptions].map((option) => option.value).filter(Boolean)
  emit('set', field.name, field.multiSelect ? values : (values[0] ?? null))
}

/** The page's controls that take the focus, in order. */
function focusables(): HTMLElement[] {
  return [...(root.value?.querySelectorAll<HTMLElement>('[data-field]') ?? [])].filter(
    (element) => !(element as HTMLInputElement).disabled,
  )
}

/**
 * Tab past the page's last control (or ⇧Tab before its first) goes to the
 * next (previous) page with fields. A group of radio buttons counts as one:
 * Tab leaves it from any of them.
 */
function onKeyDown(event: KeyboardEvent) {
  if (event.key !== 'Tab') return
  const list = focusables()
  const target = event.target as HTMLInputElement
  const edge = event.shiftKey ? list[0] : list[list.length - 1]
  if (!edge) return
  const sameGroup =
    target.type === 'radio' &&
    (edge as HTMLInputElement).type === 'radio' &&
    (edge as HTMLInputElement).name === target.name
  if (edge === target || sameGroup) {
    event.preventDefault()
    emit('leave', event.shiftKey ? -1 : 1)
  }
}

// Asked to take the focus: a given field's box, or the page's first or last.
watch(
  [() => props.focus, () => items.value.length],
  async () => {
    const focus = props.focus
    if (!focus || items.value.length === 0) return
    await nextTick()
    const list = focusables()
    const element =
      focus === 'first'
        ? list[0]
        : focus === 'last'
          ? list[list.length - 1]
          : root.value?.querySelector<HTMLElement>(
              `[data-field="${CSS.escape(focus.name)}"][data-widget="${focus.index}"]`,
            )
    if (!element) return
    element.focus()
    element.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    emit('focused')
  },
  { immediate: true },
)
</script>

<template>
  <div ref="root" class="pointer-events-none absolute inset-0" data-form-layer @keydown="onKeyDown">
    <div
      v-for="item in items"
      :key="`${item.name}#${item.index}`"
      class="absolute"
      :style="boxStyle(item)"
    >
      <div
        class="pointer-events-auto absolute top-1/2 left-1/2 flex"
        :class="[
          missing(item.field) ? 'outline-2 outline-danger' : '',
          highlight && !missing(item.field) ? 'outline-2 outline-accent' : '',
        ]"
        :style="controlStyle(item)"
      >
        <input
          v-if="item.field.kind === 'checkbox' || item.field.kind === 'radio'"
          :type="item.field.kind"
          :name="item.field.kind === 'radio' ? `form-${item.name}` : undefined"
          class="m-auto size-[80%] cursor-pointer accent-black disabled:cursor-default"
          :checked="item.field.value === item.widget.onState"
          :disabled="locked(item.field)"
          :aria-label="item.name"
          :aria-required="item.field.required || undefined"
          :data-field="item.name"
          :data-widget="item.index"
          @change="
            emit(
              'set',
              item.name,
              ($event.target as HTMLInputElement).checked ? item.widget.onState : null,
            )
          "
        />
        <textarea
          v-else-if="item.field.kind === 'text' && item.field.multiline"
          class="size-full resize-none border-0 bg-transparent px-[0.15em] leading-tight outline-none focus:ring-2 focus:ring-accent"
          :value="text(item.field.value)"
          :maxlength="item.field.maxLen ?? undefined"
          :disabled="locked(item.field)"
          :required="item.field.required"
          :aria-label="item.name"
          :data-field="item.name"
          :data-widget="item.index"
          spellcheck="false"
          @change="onText(item, $event)"
        />
        <input
          v-else-if="
            item.field.kind === 'text' || (item.field.kind === 'combo' && item.field.editable)
          "
          :type="item.field.password ? 'password' : 'text'"
          class="size-full min-w-0 border-0 bg-transparent px-[0.15em] outline-none focus:ring-2 focus:ring-accent"
          :style="{ textAlign: 'inherit', letterSpacing: 'inherit' }"
          :value="text(item.field.value)"
          :maxlength="item.field.maxLen ?? undefined"
          :list="item.field.kind === 'combo' ? `form-options-${item.name}` : undefined"
          :disabled="locked(item.field)"
          :required="item.field.required"
          :aria-label="item.name"
          :data-field="item.name"
          :data-widget="item.index"
          autocomplete="off"
          spellcheck="false"
          @change="onText(item, $event)"
        />
        <select
          v-else-if="item.field.kind === 'combo' || item.field.kind === 'list'"
          class="size-full min-w-0 border-0 bg-transparent outline-none focus:ring-2 focus:ring-accent"
          :multiple="item.field.kind === 'list' && item.field.multiSelect"
          :size="item.field.kind === 'list' ? Math.max(2, item.field.options.length) : undefined"
          :disabled="locked(item.field)"
          :required="item.field.required"
          :aria-label="item.name"
          :data-field="item.name"
          :data-widget="item.index"
          @change="onList(item.field, $event)"
        >
          <option v-if="item.field.kind === 'combo'" value="">
            {{ t('viewer.formLayer.none') }}
          </option>
          <option
            v-for="option in item.field.options"
            :key="option.export"
            :value="option.export"
            :selected="chosen(item.field.value).includes(option.export)"
          >
            {{ option.label }}
          </option>
        </select>
        <datalist
          v-if="item.field.kind === 'combo' && item.field.editable"
          :id="`form-options-${item.name}`"
        >
          <option v-for="option in item.field.options" :key="option.export" :value="option.export">
            {{ option.label }}
          </option>
        </datalist>
      </div>
    </div>
  </div>
</template>
