import type { ComputedRef, Ref } from 'vue'
import type {
  AssetId,
  ComparedPair,
  DocumentId,
  CompressionLevel,
  FormWidget,
  HistoryEntry,
  ImageAsset,
  LightenResult,
  MetadataField,
  OutlineEntry,
  PageAnnotation,
  PageBoxes,
  PageId,
  PageDiff,
  PageInfo,
  PdfDocument,
  PdfEditor,
  PdfImageInfo,
  PdfImagePlacement,
  PdfMetadata,
  PdfForm,
  PdfPermissions,
  RedactionMark,
  RedactReport,
  SearchMatch,
  TextContent,
} from 'pdfrs-editor'
import type { BookletOptions, NUpOptions } from 'pdfrs-editor/operations'

import type { ImagePage, Preferences } from './preferences'

/** A photo page: the page it's on, and the white around the photo (only on A4/Letter). */
export interface PhotoPage {
  page: ImagePage
  /** In millimetres: one of `PHOTO_MARGINS_MM`. */
  marginMm: number
}

export type ViewerZoom = 'actual' | 'fit'

/** The tools of the right-hand panel. */
export type ToolId =
  | 'sign'
  | 'image'
  | 'text'
  | 'merge'
  | 'split'
  | 'nup'
  | 'booklet'
  | 'protect'
  | 'properties'
  | 'images'
  | 'history'
  | 'outline'
  | 'watermark'
  | 'pageNumbers'
  | 'crop'
  | 'redact'
  | 'compare'
  | 'lighten'
  | 'form'

/** What an imposition tool makes: several pages per sheet, or a folded booklet. */
export type Imposition =
  | { kind: 'nup'; options: NUpOptions }
  | { kind: 'booklet'; options: BookletOptions }

/**
 * An image in the session's library, ready to be placed on pages: a
 * signature, or any other image (a logo, a stamp, a photo).
 */
export interface Signature {
  id: number
  kind: 'signature' | 'image'
  name: string
  /** PNG object URL, for showing it. */
  url: string
  /** Height / width. */
  aspect: number
  image: ImageAsset
}

/** A pending annotation as the UI draws it: the model's data plus the image to show. */
export interface AnnotationView extends PageAnnotation {
  /** The image to show; empty for text, which is drawn from `text`. */
  url: string
  /** Height / width at its natural proportions: the image's, or the laid out text's. */
  aspect: number
  kind: Signature['kind'] | 'text'
}

/** Something waiting to be placed on the page the viewer is opening. */
export type PendingPlacement =
  | { kind: 'library'; id: number }
  | { kind: 'text'; content: TextContent; sizePt: number }

/** The box of a placed signature: fractions of the page (see PageAnnotation). */
export type AnnotationBox = Pick<PageAnnotation, 'x' | 'y' | 'width' | 'rotation' | 'height'>

/**
 * What the UI shows of one open document. A plain reactive mirror of the
 * `PdfDocument`, which itself isn't reactive: every action that changes the
 * model calls `sync()` afterwards to copy the new state over.
 */
export interface DocumentState {
  id: DocumentId
  name: string
  /** In display order, including pages marked for deletion. */
  pages: PageInfo[]
  canUndo: boolean
  canRedo: boolean
  hasPendingChanges: boolean
  /**
   * Differs from what was last saved, or downloaded: from the file it was
   * opened from, or - for a document the app made (a merge, a part...) -
   * never saved at all.
   */
  unsaved: boolean
  /** How big the file is, in bytes, as last opened or applied (pending edits not counted). */
  byteSize: number
  /** The file "Salva" writes to (its name), when there is one: see `DocumentInternals.handle`. */
  fileName: string | null
  /** Object URLs of the rendered thumbnails for the current baseline, by page id. */
  previews: Record<PageId, string>
  /**
   * How many of `pages` have a thumbnail in `previews`: kept up to date as
   * they arrive, so the progress bar doesn't count them all again for each
   * one (with ten thousand pages, that was the main thread's whole time).
   */
  previewCount: number
  /**
   * Goes up each time the document itself changes (a commit, an undo of
   * one, an image moved...): what a full-size view of a page watches to
   * draw it again.
   */
  baselineVersion: number
  /** A commit/export is running: page actions are disabled meanwhile. */
  busy: boolean
  /**
   * Selected pages. A reactive Set: a card asking `has(its id)` only
   * re-renders when its own entry changes, not on every selection change.
   */
  selection: Set<PageId>
  /**
   * Pending annotations by page. Updated entry by entry, never replaced, so
   * a card reading its own page's entry is the only one to re-render.
   */
  annotations: Record<PageId, AnnotationView[]>
  /**
   * While the Dividi tool is open: the part (1-based) each page would go
   * into, 0 for a page left out. Empty otherwise. Updated entry by entry,
   * like `annotations`.
   */
  splitParts: Record<PageId, number>
  /**
   * Protected by a password: no pages to show or edit until a copy is
   * unlocked with it (`unlock`); can still be downloaded as it is.
   */
  locked: boolean
  /**
   * The document's properties (title, author...) as they'll be written:
   * null until something asks for them (`loadMetadata`), since reading them
   * costs a pass over the file. Then kept current with every edit.
   */
  metadata: PdfMetadata | null
  /** Fields edited and not yet applied. */
  pendingMetadata: MetadataField[]
  /**
   * The images already in the document, with the pages each is drawn on:
   * null until something asks (`loadImages`), since finding them costs a
   * pass over the file. Then kept current with every edit.
   */
  images: ImageItem[] | null
  /**
   * Where images are drawn, by page (empty until `loadImages`). Updated
   * entry by entry, like `annotations`, so a card reads only its own page.
   */
  imagePlacements: Record<PageId, PlacementView[]>
  /**
   * Each page's size and the part of it shown, by page id: null until
   * something asks (`loadPageBoxes`), then kept current. A page with a
   * `crop` is cropped.
   */
  pageBoxes: Record<PageId, PageBoxes> | null
  /**
   * Areas marked to be redacted and not applied yet, by page. Updated entry
   * by entry, like `annotations`.
   */
  redactions: Record<PageId, RedactionMark[]>
  /**
   * The document's form (fields in tab order, values with the pending edits):
   * null until it's read (`loadForm`, when the document is picked), then
   * kept current. Empty fields for a document without one.
   */
  form: PdfForm | null
  /** The fields with a value set and not applied yet. */
  pendingFields: string[]
  /** The file's restrictions let its form be filled in. */
  canFillForm: boolean
  /** The fields' boxes on each page, in tab order. Updated entry by entry, like `annotations`. */
  formWidgets: Record<PageId, FieldWidget[]>
  /** Every step that can be undone or redone, oldest first, the current one marked. */
  history: HistoryEntry[]
  /**
   * The pages made from a photo, with the page each is on: those can be
   * put on another (`setPhotoPage`). Updated entry by entry.
   */
  photoPages: Record<PageId, PhotoPage>
  /**
   * The document's outline (bookmarks), entries pointing at page ids: null
   * until something asks (`loadOutline`), then kept current.
   */
  outline: OutlineEntry[] | null
  /**
   * The restrictions of the file as it was opened (or, for an unlocked
   * copy, of the locked original): undefined until something asks
   * (`loadPermissions`), null when it had none (not encrypted).
   */
  permissions: PdfPermissions | null | undefined
  /**
   * The document keeps those restrictions in what it saves (a file opened
   * without a password that has some), until `dropRestrictions`.
   */
  restrictionsKept: boolean
}

/** An image of the document, with where it's drawn. */
export interface ImageItem extends PdfImageInfo {
  /** Pages it's drawn on, in page order. */
  pages: PageId[]
  /** Its placement ids. */
  placements: string[]
  /** Every one of its draws is waiting to be removed. */
  removed: boolean
}

/** One place an image is drawn, and whether it's waiting to be removed. */
export interface PlacementView extends PdfImagePlacement {
  removed: boolean
}

/**
 * The text search of the active document (⌘F): what's looked for, how,
 * and what was found.
 */
export interface SearchState {
  /** The search bar is shown. */
  open: boolean
  query: string
  /** Upper and lower case differ. */
  caseSensitive: boolean
  /** Only whole words. */
  wholeWord: boolean
  /** The matches in the active document, pages in the order shown. */
  matches: SearchMatch[]
  /** The match shown (an index into `matches`), -1 before one is picked. */
  current: number
  /** While looking: the pages read so far, of all of them. */
  progress: { done: number; total: number } | null
  /** Goes up to ask the search field to take the focus. */
  focusRequest: number
}

/** One box of a form field on a page: the field's name and which of its widgets. */
export interface FieldWidget {
  name: string
  /** Its index among the field's widgets. */
  index: number
  widget: FormWidget
}

/** A text search as it was asked: what, and how. */
export interface SearchQuery {
  query: string
  caseSensitive: boolean
  wholeWord: boolean
}

/** What the last redaction did, and what a search for the marked text finds after it. */
export interface RedactionResult {
  documentId: DocumentId
  /** The document's `baselineVersion` right after it: an undo makes the result stale. */
  version: number
  /** How many areas were redacted, on how many pages. */
  areas: number
  pages: number
  report: RedactReport
  /** Each text looked for again after redacting, and how many matches are left. */
  checks: { query: string; remaining: number }[]
}

/**
 * Two documents compared (their baselines, pending edits aside): their
 * pages lined up, and where each pair differs.
 */
export interface CompareState {
  /** The first document (the active one when it started) and the second. */
  left: DocumentId
  right: DocumentId
  /** The pages lined up; null while their thumbnails are drawn. */
  pairs: ComparedPair[] | null
  /** While lining up: the pages drawn so far, of both documents. */
  progress: { done: number; total: number } | null
  /** The difference shown (an index into `pairs`), -1 before one is picked. */
  current: number
  /** Where each changed pair differs, by its index: worked out when it scrolls into view. */
  diffs: Record<number, PageDiff | 'loading' | 'failed'>
  /** One of the two had edits not applied: they're left out of the comparison. */
  pending: boolean
}

/** What "Alleggerisci" did: from which document, into which copy (none when it wasn't lighter), how. */
export interface LightenOutcome {
  source: DocumentId
  copy: DocumentId | null
  /** The copy's name, as it was registered. */
  name: string | null
  options: { images: CompressionLevel | null; removeXmp: boolean }
  result: LightenResult
}

/** How a click extends the selection: only this page, toggle it, or everything from the last clicked page to it. */
export type SelectMode = 'only' | 'toggle' | 'range'

export interface Notice {
  message: string
  action?: { label: string; run: () => void }
  /** Something didn't happen (a file that couldn't be written): shown as a warning. */
  warning?: boolean
}

/** How a document came to be, for `register`. */
export interface RegisterOptions {
  /** The file on disk it was opened from: "Salva" writes back to it. */
  handle?: FileSystemFileHandle
  /** Made by the app (a merge, a part, a protected copy...): unsaved until saved. */
  derived?: boolean
}

/** Bookkeeping that the UI never reads, kept out of the reactive state. */
export interface DocumentInternals {
  doc: PdfDocument
  /**
   * Where "Salva" writes: the PDF it was opened from (picker, drop or "Apri
   * con"), or the file of the last "Salva come…". Never a JPEG (it'd become
   * a PDF), a document the app made, or an unlocked copy (the original would
   * lose its password).
   */
  handle: FileSystemFileHandle | null
  /** Made by the app and not saved yet: unsaved whatever the model says. */
  neverSaved: boolean
  /**
   * The baseline the `previews` were rendered from. Previews only depend on
   * it (pending rotations/deletions are shown with CSS), so they're thrown
   * away exactly when it changes: commit, or undo/redo across a commit.
   */
  baseline: Uint8Array
  /** Every object URL created for this document, revoked when it's closed. */
  urls: Set<string>
  requested: Set<PageId>
  inFlight: Set<PageId>
  /** Pages whose render failed at the current scale: the background pass skips them. */
  failed: Set<PageId>
  /**
   * Where the background pass looks for pages without a thumbnail: every
   * page before it has one (or failed). Back to 0 when the thumbnails or the
   * pages change.
   */
  backgroundCursor: number
  flushScheduled: boolean
  /** Where a shift-click range starts: the last page clicked. */
  anchor: PageId | null
  /** Each library signature is registered with the document once, as an asset. */
  assetBySignature: Map<number, AssetId>
  signatureByAsset: Map<AssetId, Signature>
  /** Thumbnails of the document's images, by image key; dropped with the baseline. */
  thumbnails: Map<string, Promise<string>>
}

/**
 * The calls from one area of the store into another. The modules never
 * import each other: each reaches the others through `ctx.api`, which the
 * store fills once every module is made, so the order of the calls (in
 * `sync` above all) stays what it was in a single file.
 */
export interface EditorApi {
  syncAnnotations(state: DocumentState, inner: DocumentInternals): void
  syncRedactions(state: DocumentState, inner: DocumentInternals): void
  syncPhotoPages(state: DocumentState, inner: DocumentInternals): void
  dropPreviews(state: DocumentState, inner: DocumentInternals): void
  scheduleBackground(): void
  refreshMetadata(id: DocumentId): Promise<void>
  refreshImages(id: DocumentId): Promise<void>
  refreshOutline(id: DocumentId): Promise<void>
  refreshPermissions(id: DocumentId): Promise<void>
  refreshPageBoxes(id: DocumentId): Promise<void>
  refreshForm(id: DocumentId): Promise<void>
  openViewer(page: PageId): void
  selectedPages(): PageId[]
  clearSelection(): void
}

/**
 * What the store's modules share, made by `createCore`: the model, the
 * reactive documents, the state more than one area touches, and the core
 * actions every edit goes through.
 */
export interface EditorContext {
  editor: PdfEditor
  internals: Map<DocumentId, DocumentInternals>
  documents: Ref<DocumentState[]>
  activeId: Ref<DocumentId | null>
  active: ComputedRef<DocumentState | null>
  /** How many files or merges are being opened. */
  loading: Ref<number>
  error: Ref<string | null>
  notice: Ref<Notice | null>
  draggingPages: Ref<boolean>
  mergePicks: Ref<DocumentId[]>
  activeTool: Ref<ToolId | null>
  viewerPageId: Ref<PageId | null>
  prefs: Preferences
  api: EditorApi
  stateOf(id: DocumentId): DocumentState | undefined
  report(err: unknown): void
  notify(message: string, action?: Notice['action'], warning?: boolean): void
  urlFor(inner: DocumentInternals, png: Uint8Array): string
  sync(id: DocumentId): void
  register(id: DocumentId, name: string, options?: RegisterOptions): void
  select(id: DocumentId): void
  edit(fn: (doc: PdfDocument) => void): void
  runBusy(fn: (doc: PdfDocument, state: DocumentState) => Promise<void>): Promise<void>
}
