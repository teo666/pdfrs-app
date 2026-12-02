<script setup lang="ts">
import {
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  shallowRef,
  useTemplateRef,
  watch,
} from 'vue'
import { useI18n } from 'vue-i18n'
import type { PageId } from 'pdfrs-editor'

import DropIndicator, { type DropIndicatorState } from './DropIndicator.vue'
import PageCard from './PageCard.vue'
import { blockDropIndex, PAGE_DRAG_TYPE, type DropSide } from '@/lib/reorder'
import {
  centredScrollTop,
  gridHeight,
  INITIAL_CARDS,
  visibleRange,
  type GridGeometry,
  type GridRange,
} from '@/lib/virtualGrid'
import { useEditorStore, type DocumentState } from '@/stores/editor'

const props = defineProps<{ doc: DocumentState }>()
const { t } = useI18n()
const store = useEditorStore()
const outer = useTemplateRef<HTMLElement>('outer')
const grid = useTemplateRef<HTMLElement>('grid')

/*
 * Virtual scrolling: only the cards of the rows on screen (and a few rows
 * around them, see lib/virtualGrid.ts) are mounted - a document with ten
 * thousand pages would otherwise put ten thousand cards in the DOM, and
 * the browser spends its time watching which of them are visible. Every
 * card has the same height (its thumbnail sits in a square), so the grid is
 * rows of a fixed height: the outer box is as tall as all of them, and the
 * mounted cards are shifted down to their rows. The scroll container is the
 * <main> around the grid (with the document toolbar above it).
 *
 * Columns, row height and the outer padding are read from the CSS grid once
 * cards are on show, so they follow the stylesheet (card size slider,
 * narrow-window gaps) instead of repeating it here.
 */
const geometry = shallowRef<GridGeometry | null>(null)
const range = shallowRef<GridRange>({ start: 0, end: INITIAL_CARDS, firstRow: 0 })
let padding = { top: 0, bottom: 0 }
let scroller: HTMLElement | null = null
let resizeObserver: ResizeObserver | null = null
let scrollFrame = 0

/** The cards to mount: the range on screen, plus a dragged or focused one that scrolled away. */
interface Item {
  page: DocumentState['pages'][number]
  index: number
  /** Kept mounted off the grid's flow: the drag's source, or the card with the keyboard focus. */
  kept: boolean
}

/**
 * A card being dragged, or holding the keyboard focus, stays mounted while
 * its row scrolls away: unmounted, the browser would lose the drag (no
 * `dragend`) or the focus. It stays the same element, just taken out of
 * the grid's flow and off screen.
 */
let focusedPage: PageId | null = null
const items = shallowRef<Item[]>([])

function rebuildItems() {
  const pages = props.doc.pages
  const { start, end } = range.value
  const list: Item[] = []
  for (let index = start; index < Math.min(end, pages.length); index++) {
    list.push({ page: pages[index]!, index, kept: false })
  }
  for (const id of new Set([dragged?.source ?? null, focusedPage])) {
    if (id === null || id === undefined) continue
    const index = pages.findIndex((p) => p.id === id)
    if (index !== -1 && (index < start || index >= end))
      list.push({ page: pages[index]!, index, kept: true })
  }
  items.value = list
}

/** Where the first row starts, measured from the top of the scroll container's content. */
function gridTop(): number {
  if (!outer.value || !scroller) return 0
  return (
    outer.value.getBoundingClientRect().top +
    padding.top -
    scroller.getBoundingClientRect().top +
    scroller.scrollTop
  )
}

/** Recomputes which cards to mount; re-renders only when that changes. */
function updateRange() {
  const count = props.doc.pages.length
  let next: GridRange
  if (!geometry.value || !scroller) {
    next = { start: 0, end: Math.min(count, INITIAL_CARDS), firstRow: 0 }
  } else {
    const top = scroller.scrollTop - gridTop()
    next = visibleRange(count, geometry.value, { top, height: scroller.clientHeight })
  }
  const now = range.value
  if (next.start !== now.start || next.end !== now.end || next.firstRow !== now.firstRow) {
    range.value = next
    rebuildItems()
  }
}

/** Reads columns, row height and padding off the rendered grid. */
function measure() {
  const gridEl = grid.value
  const outerEl = outer.value
  if (!gridEl || !outerEl) return
  const card = gridEl.querySelector<HTMLElement>(':scope > article:not([data-kept])')
  if (!card) return
  const style = getComputedStyle(gridEl)
  const columns = style.gridTemplateColumns.split(' ').filter(Boolean).length || 1
  const rowGap = parseFloat(style.rowGap) || 0
  const rowHeight = card.offsetHeight + rowGap
  const outerStyle = getComputedStyle(outerEl)
  padding = {
    top: parseFloat(outerStyle.paddingTop) || 0,
    bottom: parseFloat(outerStyle.paddingBottom) || 0,
  }
  const now = geometry.value
  if (!now || now.columns !== columns || now.rowHeight !== rowHeight || now.rowGap !== rowGap) {
    // Another size or width moves every row: the page at the top of the
    // screen stays there (what the browser's scroll anchoring did when all
    // the cards were in the DOM).
    const anchor =
      now && scroller
        ? Math.max(0, Math.floor((scroller.scrollTop - gridTop()) / now.rowHeight)) * now.columns
        : 0
    geometry.value = { columns, rowHeight, rowGap }
    if (now && scroller && anchor > 0) {
      // Once the box has its new height: set before, the scroll would be cut
      // to the old one.
      const target = scroller
      void nextTick(() => {
        target.scrollTop = gridTop() + Math.floor(anchor / columns) * rowHeight
        updateRange()
      })
      return
    }
  }
  updateRange()
}

function onScroll() {
  if (scrollFrame) return
  scrollFrame = requestAnimationFrame(() => {
    scrollFrame = 0
    updateRange()
  })
}

onMounted(() => {
  scroller = outer.value?.closest('main') ?? null
  scroller?.addEventListener('scroll', onScroll, { passive: true })
  // A new width (window, side panels) or a new viewport height: measured again.
  resizeObserver = new ResizeObserver(() => measure())
  if (outer.value) resizeObserver.observe(outer.value)
  if (scroller) resizeObserver.observe(scroller)
  rebuildItems()
  void nextTick(measure)
})

onBeforeUnmount(() => {
  scroller?.removeEventListener('scroll', onScroll)
  resizeObserver?.disconnect()
  cancelAnimationFrame(scrollFrame)
})

// Pages added, removed or moved: the same range over the new list.
watch(
  () => props.doc.pages,
  () => {
    rebuildItems()
    updateRange()
  },
)
// Another card size: other columns and row height, once the cards have it.
watch(
  () => store.thumbSize,
  () => void nextTick(measure),
)

function onFocusIn(event: FocusEvent) {
  const card = (event.target as HTMLElement).closest<HTMLElement>('article[data-page-id]')
  focusedPage = card ? Number(card.dataset.pageId) : null
}

function onFocusOut(event: FocusEvent) {
  const next = event.relatedTarget as HTMLElement | null
  if (!next || !grid.value?.contains(next)) focusedPage = null
}

// A page asked for (an outline entry, say): brought into view, in the middle.
// Its card may not be mounted: the scroll position comes from its row.
watch(
  () => store.revealedPage,
  async (page) => {
    if (page === null) return
    await nextTick()
    const index = props.doc.pages.findIndex((p) => p.id === page)
    if (index !== -1 && geometry.value && scroller) {
      const top = gridTop() + centredScrollTop(index, geometry.value, scroller.clientHeight)
      scroller.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
    } else {
      grid.value
        ?.querySelector(`[data-page-id="${page}"]`)
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    }
    store.revealedPage = null
  },
)

/*
 * Drag & drop has to stay cheap on documents with a thousand pages:
 * `dragover` fires continuously, even with the pointer standing still.
 * So a drag never re-renders the list. The drag state lives in plain
 * variables, the dragged cards are dimmed straight in the DOM (a class on
 * the card, or a data attribute on the grid for a whole selection), and the
 * only reactive piece is the drop indicator - its own component, updated
 * only when the target slot actually changes. The model is touched once,
 * on drop.
 */
let dragged: { ids: PageId[]; el: HTMLElement; source: PageId } | null = null
let target: { index: number; side: DropSide } | null = null
const indicator = reactive<DropIndicatorState>({ visible: false, left: 0, top: 0, height: 0 })

const DRAGGED_CLASS = 'opacity-35'

function onDragStart(event: DragEvent, id: PageId) {
  if (props.doc.busy || !event.dataTransfer) return
  const el = event.currentTarget as HTMLElement
  const { selection } = props.doc
  // Grabbing a selected page drags the whole selection; grabbing any other
  // page drags just that one, leaving the selection alone.
  const block = selection.has(id) && selection.size > 1
  const ids = block ? props.doc.pages.filter((p) => selection.has(p.id)).map((p) => p.id) : [id]
  dragged = { ids, el, source: id }
  // Copy is allowed too: dropped on another document with Alt held.
  event.dataTransfer.effectAllowed = 'copyMove'
  // The ids travel with the drag for the sidebar's documents to read. This
  // type also keeps the window-level file drop overlay from reacting (it
  // only looks at "Files").
  event.dataTransfer.setData(PAGE_DRAG_TYPE, ids.join(','))
  store.draggingPages = true
  if (block) {
    grid.value?.setAttribute('data-drag', 'selection') // dims every selected card, see PageCard
    setCountDragImage(event.dataTransfer, ids.length)
  } else {
    el.classList.add(DRAGGED_CLASS)
  }
}

/** For a multi-page drag, a "12 pagine" label follows the pointer instead of one card's picture. */
function setCountDragImage(transfer: DataTransfer, count: number) {
  const label = document.createElement('div')
  label.textContent = t('app.grid.dragCount', count)
  label.className =
    'fixed -top-96 left-0 rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-fg shadow-lift'
  document.body.append(label)
  transfer.setDragImage(label, 12, 12)
  // The browser takes its snapshot synchronously; the element can go.
  requestAnimationFrame(() => label.remove())
}

/**
 * A click on a thumbnail selects: it toggles that page, shift+click selects
 * everything from the last clicked page. (The magnifier opens the viewer.)
 */
function onPick(event: MouseEvent, id: PageId) {
  store.selectPage(id, event.shiftKey ? 'range' : 'toggle')
}

function onDragOver(event: DragEvent, index: number, id: PageId) {
  if (!dragged) return
  event.preventDefault()
  const card = event.currentTarget as HTMLElement
  const rect = card.getBoundingClientRect()
  const side: DropSide = event.clientX < rect.left + rect.width / 2 ? 'before' : 'after'
  if (target?.index === index && target.side === side) return
  target = { index, side }

  // Dropping next to a page that is itself being moved: shown as no slot.
  if (dragged.ids.includes(id)) {
    indicator.visible = false
    return
  }
  // A bar centred in the gap on that side of the card. Offsets are relative
  // to the grid, which is the cards' offsetParent.
  const gap = parseFloat(getComputedStyle(grid.value!).columnGap) || 0
  const x =
    side === 'before' ? card.offsetLeft - gap / 2 : card.offsetLeft + card.offsetWidth + gap / 2
  Object.assign(indicator, {
    visible: true,
    left: x - 1.5,
    top: card.offsetTop + 6,
    height: card.offsetHeight - 12,
  })
}

function onDrop(event: DragEvent) {
  if (!dragged || !target) return
  event.preventDefault()
  const { ids } = dragged
  const order = props.doc.pages.map((p) => p.id)
  const moving = new Set(ids)
  // On a page that is itself moving there's no indicator, so no drop either.
  if (moving.has(order[target.index]!)) return onDragEnd()
  const toIndex = blockDropIndex(order, moving, target.index, target.side)
  const insertAt = target.side === 'before' ? target.index : target.index + 1
  onDragEnd()
  // Every card between the first moving page and the drop slot can shift.
  const indexes = ids.map((id) => order.indexOf(id))
  const lo = Math.min(insertAt, ...indexes)
  const hi = Math.max(insertAt - 1, ...indexes)
  void animateReorder(lo, hi, () => store.movePages(ids, toIndex))
}

/** The pointer left the grid for its padding or outside: no slot is targeted. */
function onGridLeave() {
  target = null
  indicator.visible = false
}

function onDragEnd() {
  store.draggingPages = false
  dragged?.el.classList.remove(DRAGGED_CLASS)
  grid.value?.removeAttribute('data-drag')
  dragged = null
  target = null
  indicator.visible = false
}

/**
 * FLIP animation of a move, limited to what can actually be seen: only the
 * cards with an index in `lo..hi` can shift, and of those only the ones
 * inside the scroll viewport get measured and animated. (TransitionGroup
 * would measure every card on every update - hundreds of layout reads.)
 */
async function animateReorder(lo: number, hi: number, apply: () => void) {
  const container = grid.value
  const viewport = container?.closest('main')?.getBoundingClientRect()
  if (!container || !viewport) return apply()

  // Only mounted cards can be animated: the others are off screen anyway.
  const ids = props.doc.pages.slice(lo, hi + 1).map((p) => p.id)
  const first = new Map<HTMLElement, DOMRect>()
  for (const id of ids) {
    const card = container.querySelector<HTMLElement>(
      `:scope > article[data-page-id="${id}"]:not([data-kept])`,
    )
    if (!card) continue
    const rect = card.getBoundingClientRect()
    if (rect.top > viewport.bottom) break // row-major order: everything after is below too
    if (rect.bottom >= viewport.top) first.set(card, rect)
  }

  apply()
  await nextTick()

  const moved: HTMLElement[] = []
  for (const [card, before] of first) {
    const after = card.getBoundingClientRect()
    const dx = before.left - after.left
    const dy = before.top - after.top
    if (!dx && !dy) continue
    card.style.transition = 'none'
    card.style.transform = `translate(${dx}px, ${dy}px)`
    moved.push(card)
  }
  if (moved.length === 0) return
  void container.offsetWidth // commit the inverted positions before animating back
  for (const card of moved) {
    card.style.transition = 'transform 250ms ease'
    card.style.transform = ''
    card.addEventListener('transitionend', () => (card.style.transition = ''), { once: true })
  }
}
</script>

<template>
  <div
    ref="outer"
    class="px-6 pt-5 pb-10 @max-md:px-4"
    :style="
      geometry
        ? { height: `${gridHeight(doc.pages.length, geometry) + padding.top + padding.bottom}px` }
        : undefined
    "
  >
    <div
      ref="grid"
      class="relative grid grid-cols-[repeat(auto-fill,minmax(min(var(--card-min),100%),1fr))] gap-4.5 @max-md:gap-3"
      :style="{
        '--card-min': `${store.thumbSize}px`,
        transform:
          geometry && range.firstRow
            ? `translateY(${range.firstRow * geometry.rowHeight}px)`
            : undefined,
      }"
      @dragleave.self="onGridLeave"
      @focusin="onFocusIn"
      @focusout="onFocusOut"
    >
      <!--
      v-memo: a card whose page object, position and busy state are unchanged
      reuses its previous vnode, so after a move Vue only diffs the cards that
      actually shifted instead of all of them. (`page` keeps its identity when
      unchanged, see sync() in the store; thumbnails are read inside the card.)
    -->
      <PageCard
        v-for="{ page, index, kept } in items"
        :key="page.id"
        v-memo="[
          page,
          index,
          kept,
          doc.busy,
          doc.previews,
          doc.selection,
          doc.annotations,
          doc.splitParts,
          doc.imagePlacements,
          store.searchHits,
          doc.redactions,
          doc.formWidgets,
          store.highlightFields,
        ]"
        :page="page"
        :position="index + 1"
        :previews="doc.previews"
        :selection="doc.selection"
        :annotations="doc.annotations"
        :split-parts="doc.splitParts"
        :image-placements="doc.imagePlacements"
        :search-hits="store.searchHits"
        :redactions="doc.redactions"
        :form-widgets="doc.formWidgets"
        :highlight-fields="store.highlightFields"
        :disabled="doc.busy"
        :data-kept="kept || undefined"
        :class="kept ? 'pointer-events-none !absolute top-0 -left-[99999px]' : undefined"
        :draggable="!doc.busy"
        @dragstart="onDragStart($event, page.id)"
        @dragover="onDragOver($event, index, page.id)"
        @drop="onDrop"
        @dragend="onDragEnd"
        @rotate="store.rotate(page.id, $event)"
        @reset-rotation="store.resetRotation(page.id)"
        @toggle-delete="store.toggleDelete(page.id)"
        @need-preview="store.requestPreview(doc.id, page.id)"
        @open="store.openViewer(page.id)"
        @pick="onPick($event, page.id)"
        @check="store.selectPage(page.id, $event ? 'range' : 'toggle')"
      />
      <DropIndicator :state="indicator" />
    </div>
  </div>
</template>
