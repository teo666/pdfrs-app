import { computed, ref, toRaw } from 'vue'
import { PdfEditor, type DocumentId, type PageId, type PdfDocument } from 'pdfrs-editor'

import { t } from '@/i18n'
import { describeError } from '@/lib/errors'
import type { OpenedFile } from '@/lib/fileAccess'
import { detectKind, readFile } from '@/lib/files'

import type { Preferences } from './preferences'
import type {
  DocumentInternals,
  DocumentState,
  EditorApi,
  EditorContext,
  Notice,
  RegisterOptions,
  ToolId,
} from './types'

/** How long an informational notice stays up. */
const NOTICE_MS = 6000

/**
 * The heart of the store: the model and the reactive mirror of its
 * documents (`sync`), opening, picking and closing them, and the two ways
 * every edit goes through (`edit`, `runBusy`). The `ctx` it returns is what
 * the other modules get; its `api` is filled in by the store once they're
 * all made.
 */
export function createCore(prefs: Preferences) {
  const { imagePageOptions } = prefs

  const editor = new PdfEditor()
  const internals = new Map<DocumentId, DocumentInternals>()
  // The same cached PNG buffer comes back from the model every time its page
  // is asked for again (e.g. after undoing a commit), so it maps to one URL.
  const urlByPng = new WeakMap<Uint8Array, string>()
  // And back: a revoked URL must not be handed out again for its PNG.
  const pngByUrl = new Map<string, Uint8Array>()

  const documents = ref<DocumentState[]>([])
  const activeId = ref<DocumentId | null>(null)
  const loading = ref(0)
  const error = ref<string | null>(null)
  const notice = ref<Notice | null>(null)
  let noticeTimer: ReturnType<typeof setTimeout> | undefined

  const active = computed(() => documents.value.find((d) => d.id === activeId.value) ?? null)

  // State that more than one area of the store changes lives here, so that
  // it can be in `ctx`: picking or closing a document closes the viewer and
  // drops it from the merge, for one.

  /** Pages are being dragged out of the grid (the sidebar shows where they can go). */
  const draggingPages = ref(false)

  /** Documents picked for a merge, in the order they were picked: that's the merge order. */
  const mergePicks = ref<DocumentId[]>([])

  /** The tool open in the right-hand panel, if any. */
  const activeTool = ref<ToolId | null>(null)

  /** The page open in the full-size viewer, always one of the active document's. */
  const viewerPageId = ref<PageId | null>(null)

  /** The calls from one area of the store into another: see EditorApi. */
  const api = {} as EditorApi

  /** One object URL per PNG buffer, remembered so the document can revoke it when closed. */
  function urlFor(inner: DocumentInternals, png: Uint8Array): string {
    let url = urlByPng.get(png)
    if (!url) {
      url = URL.createObjectURL(new Blob([png as Uint8Array<ArrayBuffer>], { type: 'image/png' }))
      urlByPng.set(png, url)
      pngByUrl.set(url, png)
    }
    inner.urls.add(url)
    return url
  }

  function stateOf(id: DocumentId): DocumentState | undefined {
    return documents.value.find((d) => d.id === id)
  }

  function report(err: unknown) {
    error.value = describeError(err)
  }

  function notify(message: string, action?: Notice['action'], warning = false) {
    notice.value = { message, action, ...(warning ? { warning } : {}) }
    clearTimeout(noticeTimer)
    noticeTimer = setTimeout(() => (notice.value = null), NOTICE_MS)
  }

  function dismissNotice() {
    clearTimeout(noticeTimer)
    notice.value = null
  }

  function sync(id: DocumentId) {
    const state = stateOf(id)
    const inner = internals.get(id)
    if (!state || !inner) return
    const { doc } = inner
    // Pages that didn't change keep their previous object: the cards compare
    // props by identity, so a single move or rotation re-renders only the
    // cards it actually affects, not all of them.
    const previous = new Map(toRaw(state.pages).map((page) => [page.id, page]))
    state.pages = doc.pages().map((page) => {
      const old = previous.get(page.id)
      return old &&
        old.pendingRotation === page.pendingRotation &&
        old.markedForDeletion === page.markedForDeletion &&
        old.originalNumber === page.originalNumber
        ? old
        : page
    })
    state.canUndo = doc.canUndo()
    state.canRedo = doc.canRedo()
    state.history = doc.history()
    state.hasPendingChanges = doc.hasPendingChanges()
    state.unsaved = inner.neverSaved || doc.hasUnsavedChanges()
    state.byteSize = doc.getBytes().length
    state.fileName = inner.handle?.name ?? null
    api.syncAnnotations(state, inner)
    api.syncRedactions(state, inner)
    api.syncPhotoPages(state, inner)
    if (doc.getBytes() !== inner.baseline) {
      inner.baseline = doc.getBytes()
      state.baselineVersion++
      api.dropPreviews(state, inner)
      // Page ids are renumbered by a commit: the old selection means nothing.
      state.selection.clear()
      inner.anchor = null
      // An image key names an object of this baseline: another one, another image.
      inner.thumbnails.clear()
    }
    // Pages added, removed or moved in: counted again once, and the
    // background pass starts over (new pages have no thumbnail yet).
    state.previewCount = state.pages.reduce(
      (sum, page) => sum + (state.previews[page.id] ? 1 : 0),
      0,
    )
    inner.backgroundCursor = 0
    api.scheduleBackground()
    // An undo, a redo or a commit may change them too.
    if (state.metadata !== null) void api.refreshMetadata(state.id)
    if (state.images !== null) void api.refreshImages(state.id)
    if (state.outline !== null) void api.refreshOutline(state.id)
    if (state.permissions !== undefined) void api.refreshPermissions(state.id)
    if (state.pageBoxes !== null) void api.refreshPageBoxes(state.id)
    if (state.form !== null) void api.refreshForm(state.id)
  }

  /** Starts tracking a document the editor just created. */
  function register(id: DocumentId, name: string, options: RegisterOptions = {}) {
    const doc = editor.getDocument(id)
    internals.set(id, {
      doc,
      handle: options.handle ?? null,
      neverSaved: options.derived ?? false,
      baseline: doc.getBytes(),
      urls: new Set(),
      requested: new Set(),
      inFlight: new Set(),
      failed: new Set(),
      backgroundCursor: 0,
      flushScheduled: false,
      anchor: null,
      assetBySignature: new Map(),
      signatureByAsset: new Map(),
      thumbnails: new Map(),
    })
    documents.value.push({
      id,
      name,
      pages: [],
      canUndo: false,
      canRedo: false,
      hasPendingChanges: false,
      unsaved: false,
      byteSize: 0,
      fileName: null,
      previews: {},
      previewCount: 0,
      baselineVersion: 0,
      busy: false,
      selection: new Set(),
      annotations: {},
      splitParts: {},
      locked: doc.isLocked(),
      metadata: null,
      pendingMetadata: [],
      images: null,
      imagePlacements: {},
      pageBoxes: null,
      redactions: {},
      form: null,
      pendingFields: [],
      canFillForm: true,
      formWidgets: {},
      history: [],
      photoPages: {},
      outline: null,
      permissions: undefined,
      restrictionsKept: false,
    })
    sync(id)
  }

  /** The open document saved to the same file as `handle`, if any. */
  async function openedFrom(handle: FileSystemFileHandle): Promise<DocumentId | null> {
    for (const [id, inner] of internals) {
      if (inner.handle && (await inner.handle.isSameEntry(handle).catch(() => false))) return id
    }
    return null
  }

  /**
   * Opens PDFs and JPEGs. A PDF that comes with its handle (picker, drop,
   * "Apri con") is saved back to it; a file already open is not opened
   * twice: its document is picked instead.
   */
  async function openFiles(files: (OpenedFile | File)[]) {
    loading.value += files.length
    for (const item of files) {
      const { file, handle } = item instanceof File ? { file: item, handle: undefined } : item
      try {
        const open = handle ? await openedFrom(handle) : null
        if (open !== null) {
          select(open)
          continue
        }
        const bytes = await readFile(file)
        const kind = detectKind(bytes)
        if (!kind) throw new Error(t('store.errors.notPdfOrJpeg', { name: file.name }))
        const id =
          kind === 'pdf'
            ? await editor.addDocument(bytes)
            : await editor.addImage(bytes, imagePageOptions())
        // Saving a photo's document in place would put a PDF in the JPEG.
        register(id, file.name, kind === 'pdf' && handle ? { handle } : {})
        activeId.value ??= id
      } catch (err) {
        report(err)
      } finally {
        loading.value -= 1
      }
    }
  }

  /**
   * Renames a document in the app: the name it's listed under and the file
   * name it's downloaded as (".pdf" is added there if missing). Blank names
   * are ignored.
   */
  function rename(id: DocumentId, name: string) {
    const state = stateOf(id)
    const trimmed = name.trim()
    if (state && trimmed) state.name = trimmed
  }

  function select(id: DocumentId) {
    if (!stateOf(id) || id === activeId.value) return
    activeId.value = id
    viewerPageId.value = null
  }

  function close(id: DocumentId) {
    const index = documents.value.findIndex((d) => d.id === id)
    if (index === -1) return
    // A merge or a copy of pages hands the same cached PNGs - so the same
    // URLs - to another document: only those nobody else shows go.
    const urls = internals.get(id)?.urls ?? new Set<string>()
    internals.delete(id)
    const kept = new Set([...internals.values()].flatMap((inner) => [...inner.urls]))
    for (const url of urls) {
      if (kept.has(url)) continue
      URL.revokeObjectURL(url)
      const png = pngByUrl.get(url)
      if (png) urlByPng.delete(png)
      pngByUrl.delete(url)
    }
    editor.removeDocument(id)
    documents.value.splice(index, 1)
    mergePicks.value = mergePicks.value.filter((pick) => pick !== id)
    if (activeId.value === id) {
      viewerPageId.value = null
      const next = documents.value[Math.min(index, documents.value.length - 1)]
      activeId.value = next?.id ?? null
    }
  }

  /** Runs a synchronous model edit on the active document, then mirrors the result. */
  function edit(fn: (doc: PdfDocument) => void) {
    const id = activeId.value
    const inner = id === null ? undefined : internals.get(id)
    if (id === null || !inner || stateOf(id)?.busy) return
    try {
      fn(inner.doc)
    } catch (err) {
      report(err)
    }
    sync(id)
  }

  /** Runs an async whole-document operation on the active document, with the busy flag set meanwhile. */
  async function runBusy(fn: (doc: PdfDocument, state: DocumentState) => Promise<void>) {
    const state = active.value
    const inner = state ? internals.get(state.id) : undefined
    if (!state || !inner || state.busy) return
    state.busy = true
    try {
      await fn(inner.doc, state)
    } catch (err) {
      report(err)
    } finally {
      state.busy = false
      sync(state.id)
    }
  }

  const commit = () => runBusy((doc) => doc.commit())

  function dismissError() {
    error.value = null
  }

  const ctx: EditorContext = {
    editor,
    internals,
    documents,
    activeId,
    active,
    loading,
    error,
    notice,
    draggingPages,
    mergePicks,
    activeTool,
    viewerPageId,
    prefs,
    api,
    stateOf,
    report,
    notify,
    urlFor,
    sync,
    register,
    select,
    edit,
    runBusy,
  }
  return { ctx, dismissNotice, openFiles, rename, close, commit, dismissError }
}
