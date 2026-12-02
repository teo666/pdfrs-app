import { computed } from 'vue'

import { t } from '@/i18n'
import { canSaveToFiles, ensureWritable, pickSaveHandle, writeHandle } from '@/lib/fileAccess'
import { downloadBytes, pdfFileName } from '@/lib/files'

import type { DocumentInternals, DocumentState, EditorContext } from './types'

/**
 * Saving the active document: to its file ("Salva", ⌘S), to a file picked
 * now ("Salva come…", ⇧⌘S), or - where the browser can't write files - as
 * a download. All three write what `exportBytes` gives, pending edits
 * included, without applying them, and leave the document saved.
 */
export function createSaving(ctx: EditorContext) {
  const { documents, active, internals, report, notify, sync, runBusy } = ctx

  /** Some open document has changes that aren't saved anywhere: the tab warns before closing. */
  const hasUnsavedDocuments = computed(() => documents.value.some((doc) => doc.unsaved))

  /** What was just written is what's saved now. */
  function markSaved(inner: DocumentInternals) {
    inner.doc.markSaved()
    inner.neverSaved = false
  }

  const download = () =>
    runBusy(async (doc, state) => {
      downloadBytes(await doc.exportBytes(), pdfFileName(state.name))
      // Downloaded is saved too: closing the tab then doesn't warn.
      markSaved(internals.get(state.id)!)
    })

  /** Couldn't write to `name`: says so, offering to save somewhere else (a click is a new gesture). */
  function cannotWrite(name: string) {
    notify(
      t('store.errors.cannotWrite', { name }),
      { label: t('store.actions.saveAs'), run: () => void saveAs() },
      true,
    )
  }

  /**
   * Writes the document to `handle`: its bytes first (which can take a
   * while), then the file. True once written; the handle is then where
   * "Salva" writes.
   */
  async function writeTo(
    state: DocumentState,
    inner: DocumentInternals,
    handle: FileSystemFileHandle,
  ): Promise<boolean> {
    state.busy = true
    try {
      let bytes: Uint8Array
      try {
        bytes = await inner.doc.exportBytes()
      } catch (err) {
        report(err)
        return false
      }
      try {
        await writeHandle(handle, bytes)
      } catch {
        cannotWrite(handle.name)
        return false
      }
      markSaved(inner)
      inner.handle = handle
      notify(t('store.notices.saved', { name: handle.name }))
      return true
    } finally {
      state.busy = false
      sync(state.id)
    }
  }

  /**
   * Saves the active document to its file. Without one (a document the app
   * made, a photo) it asks where, as "Salva come…"; without the API it
   * downloads. The permission is asked before the bytes are made: it wants
   * the key press or click that started this, and making them can take
   * seconds.
   */
  async function save() {
    const state = active.value
    const inner = state ? internals.get(state.id) : undefined
    if (!state || !inner || state.busy) return
    if (!canSaveToFiles()) return download()
    const handle = inner.handle
    if (!handle) return saveAs()
    if ((await ensureWritable(handle)) !== 'granted') {
      cannotWrite(handle.name)
      return
    }
    await writeTo(state, inner, handle)
  }

  /**
   * Saves the active document to a file picked now, next to the one it came
   * from; the document then takes that file's name, and "Salva" writes
   * there. Cancelling the picker does nothing.
   */
  async function saveAs() {
    const state = active.value
    const inner = state ? internals.get(state.id) : undefined
    if (!state || !inner || state.busy) return
    if (!canSaveToFiles()) return download()
    let handle: FileSystemFileHandle | null
    try {
      handle = await pickSaveHandle(pdfFileName(state.name), inner.handle ?? undefined)
    } catch (err) {
      report(err)
      return
    }
    // Closed, or busy with something else, while the picker was open.
    if (!handle || internals.get(state.id) !== inner || state.busy) return
    if (await writeTo(state, inner, handle)) state.name = handle.name
  }

  return { hasUnsavedDocuments, download, save, saveAs }
}
