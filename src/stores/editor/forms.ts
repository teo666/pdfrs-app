import { ref, watch } from 'vue'
import type { DocumentId, FieldValue, FormField, PageId } from 'pdfrs-editor'

import { t } from '@/i18n'

import type { EditorContext, FieldWidget } from './types'

/** Fields that take a value here: not push buttons, not signatures. */
export const fillable = (field: FormField) =>
  !field.readOnly && field.kind !== 'button' && field.kind !== 'signature'

/** A field with nothing in it: no text, no choice, not checked. */
export const isEmpty = (value: FieldValue) =>
  value === null || value === false || value === '' || (Array.isArray(value) && value.length === 0)

/**
 * The document's form (AcroForm): its fields, read once per baseline when
 * the document is picked, filled in from the viewer - each value a pending
 * edit like the others, written by the next commit or export - emptied,
 * or flattened into the pages at once.
 */
export function createForms(ctx: EditorContext) {
  const { internals, active, activeId, api, stateOf, report, notify, sync, edit, runBusy } = ctx

  /** The fields' boxes are outlined on the cards and in the viewer. */
  const highlightFields = ref(false)

  /**
   * A field the viewer is to put the focus in, once its page shows: set by
   * `goToField`, cleared by the viewer when done.
   */
  const focusField = ref<{ name: string; index: number; nonce: number } | null>(null)
  let nonce = 0

  async function refreshForm(id: DocumentId) {
    const state = stateOf(id)
    const inner = internals.get(id)
    if (!state || !inner || state.locked) return
    try {
      const form = await inner.doc.getForm()
      const pending = [...inner.doc.pendingFieldNames()]
      const canFill = await inner.doc.canFillForm()
      if (JSON.stringify(form) !== JSON.stringify(state.form)) state.form = form
      if (JSON.stringify(pending) !== JSON.stringify(state.pendingFields)) {
        state.pendingFields = pending
      }
      state.canFillForm = canFill
      const byPage = new Map<PageId, FieldWidget[]>()
      for (const field of form.fields) {
        field.widgets.forEach((widget, index) => {
          if (widget.hidden) return
          byPage.set(widget.page, [
            ...(byPage.get(widget.page) ?? []),
            { name: field.name, index, widget },
          ])
        })
      }
      const current = state.formWidgets
      for (const key of Object.keys(current)) {
        if (!byPage.has(Number(key))) delete current[Number(key)]
      }
      for (const [page, widgets] of byPage) {
        if (JSON.stringify(current[page]) !== JSON.stringify(widgets)) current[page] = widgets
      }
    } catch {
      // A file whose form can't be read is shown without one: nothing to
      // fill in is better than an error on every file opened.
      if (state.form === null)
        state.form = {
          fields: [],
          xfa: 'none',
          needAppearances: false,
          signed: false,
          scripts: false,
        }
    }
  }

  /** Makes a document's form available (`form`), reading it the first time. */
  async function loadForm(id: DocumentId) {
    if (stateOf(id)?.form === null) await refreshForm(id)
  }

  // The form of the document picked is read at once: its cards show their fields.
  watch(
    activeId,
    (id) => {
      if (id !== null) void loadForm(id)
    },
    { immediate: true },
  )

  /**
   * Sets a field of the active document (see `PdfDocument.setFieldValue`):
   * a pending edit; consecutive edits of one field are one undo step.
   */
  async function setFieldValue(name: string, value: FieldValue) {
    const state = active.value
    const inner = state ? internals.get(state.id) : undefined
    if (!state || !inner || state.busy) return
    try {
      await inner.doc.setFieldValue(name, value)
    } catch (err) {
      report(err)
    }
    sync(state.id)
  }

  /** Drops a field's pending value: it shows what the file has again. One undo step. */
  const resetFieldValue = (name: string) => edit((doc) => doc.resetFieldValue(name))

  /** Empties every field that can be filled and has something in it. */
  async function clearForm() {
    const fields = active.value?.form?.fields ?? []
    for (const field of fields) {
      if (fillable(field) && !isEmpty(field.value)) await setFieldValue(field.name, null)
    }
  }

  /**
   * Flattens the whole form at once: the fields are drawn into their pages
   * as they look (pending values included) and stop being fields. Undoable.
   */
  const flattenForm = () =>
    runBusy(async (doc, state) => {
      const count = state.form?.fields.length ?? 0
      if (count === 0) return
      await doc.flattenForm()
      notify(t('store.notices.flattened', count))
    })

  /** Opens the viewer on a field's box (its `index`-th widget) and puts the focus in it. */
  function goToField(name: string, index = 0) {
    const field = active.value?.form?.fields.find((candidate) => candidate.name === name)
    const widget = field?.widgets[index]
    if (!widget) return
    focusField.value = { name, index, nonce: ++nonce }
    api.openViewer(widget.page)
  }

  return {
    highlightFields,
    focusField,
    refreshForm,
    loadForm,
    setFieldValue,
    resetFieldValue,
    clearForm,
    flattenForm,
    goToField,
  }
}
