import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The real package spins up Web Workers running wasm, which jsdom has no
// equivalent for. This fake keeps the parts of the PdfDocument contract the
// store relies on: pages in display order, pending rotations/deletions,
// undo/redo, and a baseline (`getBytes()`) that only a commit replaces.
/** The page options every JPEG was converted with, by addImage or image_to_pdf. */
const imageOptions: unknown[] = []
/** The options of every merge. */
const mergeOptions: unknown[] = []
/** Every text search: the query and the options. */
const searches: { query: string; options: Record<string, unknown> }[] = []
/** What every cropToContent was asked: the pages and the options. */
const contentCrops: { pages: number[]; options: unknown }[] = []
/** Every comparison: the two documents' page counts. */
const comparisons: [number, number][] = []

vi.mock('pdfrs-editor', () => {
  // The permissions of an encrypted file with no restrictions.
  const EVERYTHING_ALLOWED = {
    print: true,
    printHighQuality: true,
    copy: true,
    modify: true,
    annotate: true,
    fillForms: true,
    assemble: true,
  }
  type Page = { id: number; pendingRotation: number; markedForDeletion: boolean }
  type Meta = {
    base: Record<string, string>
    pending: Record<string, string | null>
    /** Image draws waiting to be removed (lives here so undo snapshots carry it). */
    removedImages?: string[]
    /** Pages made from a photo → the page options they're on (same reason). */
    photos?: Record<number, { pageSize: string; margin?: number }>
    /** Cropped pages → the part shown (same reason). */
    crops?: Record<number, { x: number; y: number; width: number; height: number }>
    /** Areas marked to be redacted (same reason). */
    redactions?: { id: number; page: number; x: number; y: number; width: number; height: number }[]
    /** Pages whose text a redaction took away (same reason). */
    redacted?: number[]
    /** Form values set and not applied (same reason). */
    fields?: Record<string, unknown>
    /** The form was flattened into the pages (same reason). */
    flattened?: boolean
  }

  type Snapshot = { bytes: Uint8Array; pages: Page[]; annotations: unknown; meta: Meta; rev: number }
  /** Every state of every document gets its own number, like the model's revisions. */
  let nextRevision = 1

  class FakeDocument {
    bytes: Uint8Array
    pageList: Page[]
    undoStack: Snapshot[] = []
    redoStack: Snapshot[] = []
    /** Which state this is, and which were saved (see PdfDocument.hasUnsavedChanges). */
    rev = nextRevision++
    savedRevs = new Set([this.rev])
    hasUnsavedChanges() {
      return !this.savedRevs.has(this.rev)
    }
    markSaved() {
      this.savedRevs = new Set([this.rev])
    }
    /** Properties: what the baseline holds, and the edits pending over it (null: remove). */
    meta: Meta = { base: { title: 'Relazione', author: 'Mario Rossi' }, pending: {} }
    pngs = new Map<string, Uint8Array>()
    /** Set on a password-protected document: the password, and the pages it hides. */
    lock: { password: string; pages: number } | null = null
    /** What `getOriginalPermissions` answers: null for a file that was never encrypted. */
    permissions: Record<string, boolean> | null = null
    async getOriginalPermissions() {
      return this.permissions
    }
    /** A file with restrictions and no password: what it saves keeps them, until dropped. */
    keepsRestrictions = false
    async getRestrictions() {
      return this.permissions ? { permissions: this.permissions, kept: this.keepsRestrictions } : null
    }
    async dropRestrictions() {
      if (!this.keepsRestrictions) return
      this.save()
      this.keepsRestrictions = false
    }

    constructor(bytes: Uint8Array, count: number) {
      this.bytes = bytes
      this.pageList = Array.from({ length: count }, (_, i) => ({
        id: i + 1,
        pendingRotation: 0,
        markedForDeletion: false,
      }))
    }
    private save() {
      this.undoStack.push({
        bytes: this.bytes,
        pages: structuredClone(this.pageList),
        annotations: this.annotationList,
        meta: structuredClone(this.meta),
        rev: this.rev,
      })
      this.redoStack = []
      this.rev = nextRevision++
    }
    /** One image (key "5 0"), drawn on pages 1 and 2. */
    imageReport = {
      images: [
        {
          key: '5 0',
          width: 400,
          height: 300,
          format: 'jpeg',
          bytes: 2048,
          hasMask: false,
          inline: false,
        },
      ],
      placements: [1, 2].map((page) => ({
        id: `p${page}#0`,
        page,
        image: '5 0',
        corners: [
          [0.1, 0.1],
          [0.5, 0.1],
          [0.5, 0.4],
          [0.1, 0.4],
        ],
        x: 0.1,
        y: 0.1,
        width: 0.4,
        height: 0.3,
        sharedPages: [],
      })),
    }
    /** Byte 12 set (see outlinedPdfFile()): a document with a small outline. */
    outlineList: { title: string; level: number; page: number; open: boolean }[] | null = null
    private outline() {
      this.outlineList ??=
        this.bytes[12] === 1
          ? [
              { title: 'Uno', level: 1, page: 1, open: true },
              { title: 'Dentro', level: 2, page: 3, open: true },
            ]
          : []
      return this.outlineList
    }
    async getOutline() {
      return structuredClone(this.outline())
    }
    async renameOutlineEntry(index: number, title: string) {
      this.save()
      this.outline()[index]!.title = title
    }
    async setOutlineOpen(index: number, open: boolean) {
      this.outline()[index]!.open = open
    }
    async getImages() {
      return structuredClone(this.imageReport)
    }
    pendingImageRemovals() {
      return new Set(this.meta.removedImages ?? [])
    }
    removeImages(ids: string[]) {
      const fresh = ids.filter((id) => !(this.meta.removedImages ?? []).includes(id))
      if (fresh.length === 0) return
      this.save()
      this.meta.removedImages = [...(this.meta.removedImages ?? []), ...fresh]
    }
    restoreImages(ids: string[]) {
      this.save()
      this.meta.removedImages = (this.meta.removedImages ?? []).filter((id) => !ids.includes(id))
    }
    /** Puts another picture in: the baseline changes, the image gets the new picture's size. */
    async replaceImage(key: string, file: Uint8Array) {
      if (file.length === 0) throw new Error('formato non supportato')
      this.save()
      this.bytes = new Uint8Array(this.bytes)
      const image = this.imageReport.images.find((item) => item.key === key)
      if (image) Object.assign(image, { width: 120, height: 90, format: 'flate' })
    }
    async moveImage(placement: string, box: { x: number; y: number; width: number; height: number }) {
      this.save()
      this.bytes = new Uint8Array(this.bytes)
      const found = this.imageReport.placements.find((p) => p.id === placement)
      if (found) Object.assign(found, box)
    }
    async extractImage() {
      return { mime: 'image/jpeg', width: 400, height: 300, bytes: new Uint8Array([0xff, 0xd8]) }
    }
    async getMetadata() {
      const merged: Record<string, string> = { ...this.meta.base }
      for (const [key, value] of Object.entries(this.meta.pending)) {
        if (value === null) delete merged[key]
        else merged[key] = value
      }
      return merged
    }
    pendingMetadataFields() {
      return new Set(Object.keys(this.meta.pending))
    }
    async setMetadata(patch: Record<string, string | null>) {
      const current = await this.getMetadata()
      const changed = Object.entries(patch).filter(
        ([key, value]) => (current[key] ?? null) !== value,
      )
      if (changed.length === 0) return
      this.save()
      for (const [key, value] of changed) {
        if ((this.meta.base[key] ?? null) === value) delete this.meta.pending[key]
        else this.meta.pending[key] = value
      }
    }
    private page(id: number) {
      const page = this.pageList.find((p) => p.id === id)
      if (!page) throw new Error(`pagina ${id} inesistente`)
      return page
    }
    pages() {
      return structuredClone(this.pageList)
    }
    isLocked() {
      return this.lock !== null
    }
    getBytes() {
      return this.bytes
    }
    hasPendingChanges() {
      return (
        this.annotationList.length > 0 ||
        Object.keys(this.meta.pending).length > 0 ||
        (this.meta.removedImages ?? []).length > 0 ||
        (this.meta.redactions ?? []).length > 0 ||
        Object.keys(this.meta.fields ?? {}).length > 0 ||
        this.pageList.some(
          (p, i) => p.pendingRotation !== 0 || p.markedForDeletion || p.id !== i + 1,
        )
      )
    }
    canUndo() {
      return this.undoStack.length > 0
    }
    history() {
      const total = this.undoStack.length + 1 + this.redoStack.length
      return Array.from({ length: total }, (_, index) => ({
        index,
        label: index === 0 ? 'Documento aperto' : `Passo ${index}`,
        current: index === this.undoStack.length,
      }))
    }
    goToHistoryIndex(index: number) {
      while (this.undoStack.length > index && this.undo()) {}
      while (this.undoStack.length < index && this.redo()) {}
      return true
    }
    canRedo() {
      return this.redoStack.length > 0
    }
    rotatePage(id: number, degrees: number) {
      this.save()
      const page = this.page(id)
      page.pendingRotation = (((page.pendingRotation + degrees) % 360) + 360) % 360
    }
    resetRotation(id: number) {
      if (this.page(id).pendingRotation === 0) return
      this.save()
      this.page(id).pendingRotation = 0
    }
    deletePage(id: number) {
      this.save()
      this.page(id).markedForDeletion = true
    }
    restorePage(id: number) {
      this.save()
      this.page(id).markedForDeletion = false
    }
    movePage(id: number, toIndex: number) {
      this.save()
      const page = this.page(id)
      this.pageList.splice(this.pageList.indexOf(page), 1)
      this.pageList.splice(toIndex, 0, page)
    }
    // Group edits: one undo step each, like the real model.
    rotatePages(ids: number[], degrees: number) {
      this.save()
      for (const id of ids) {
        const page = this.page(id)
        page.pendingRotation = (((page.pendingRotation + degrees) % 360) + 360) % 360
      }
    }
    resetRotations(ids: number[]) {
      if (!ids.some((id) => this.page(id).pendingRotation !== 0)) return
      this.save()
      for (const id of ids) this.page(id).pendingRotation = 0
    }
    deletePages(ids: number[]) {
      this.save()
      for (const id of ids) this.page(id).markedForDeletion = true
    }
    restorePages(ids: number[]) {
      this.save()
      for (const id of ids) this.page(id).markedForDeletion = false
    }
    movePages(ids: number[], toIndex: number) {
      this.save()
      const moving = new Set(ids)
      const block = this.pageList.filter((p) => moving.has(p.id))
      const rest = this.pageList.filter((p) => !moving.has(p.id))
      this.pageList = [...rest.slice(0, toIndex), ...block, ...rest.slice(toIndex)]
    }
    // Annotations, kept simple: pending, undoable through the same snapshots.
    assets = new Map<number, unknown>()
    annotationList: {
      id: number
      page: number
      asset: number
      x: number
      y: number
      width: number
      group: number | null
      linked: boolean
    }[] = []
    nextAnnotation = 1
    addAsset(asset: unknown) {
      const id = this.assets.size + 1
      this.assets.set(id, asset)
      return id
    }
    annotations() {
      return structuredClone(this.annotationList)
    }
    addTextAnnotation(a: { page: number; text: object; x: number; y: number; width: number }) {
      this.save()
      const id = this.nextAnnotation++
      this.annotationList = [
        ...this.annotationList,
        { ...a, asset: 0, id, group: null, linked: false } as (typeof this.annotationList)[number],
      ]
      return id
    }
    addAnnotation(a: { page: number; asset: number; x: number; y: number; width: number }) {
      this.save()
      const id = this.nextAnnotation++
      this.annotationList = [...this.annotationList, { ...a, id, group: null, linked: false }]
      return id
    }
    applyAnnotationToAllPages(id: number) {
      this.save()
      const source = this.annotationList.find((a) => a.id === id)!
      const linked = { ...source, group: 1, linked: true }
      const copies = this.pageList
        .filter((p) => p.id !== source.page)
        .map((p) => ({ ...linked, id: this.nextAnnotation++, page: p.id }))
      this.annotationList = [
        ...this.annotationList.map((a) => (a.id === id ? linked : a)),
        ...copies,
      ]
    }
    detachAnnotation(id: number) {
      this.save()
      this.annotationList = this.annotationList.map((a) =>
        a.id === id ? { ...a, linked: false } : a,
      )
    }
    updateAnnotation(id: number, patch: object) {
      this.save()
      this.annotationList = this.annotationList.map((a) => (a.id === id ? { ...a, ...patch } : a))
    }
    removeAnnotation(id: number) {
      this.save()
      this.annotationList = this.annotationList.filter((a) => a.id !== id)
    }
    photoPages() {
      return new Map(
        Object.entries(this.meta.photos ?? {}).map(([page, options]) => [Number(page), options]),
      )
    }
    async insertImage(
      _jpeg: Uint8Array,
      options: { pageSize: string; margin?: number },
      at?: number,
    ) {
      imageOptions.push(options)
      const [page] = await this.insertPages(new Uint8Array([1]), at)
      this.meta.photos = { ...this.meta.photos, [page!]: options }
      return page!
    }
    async setPhotoPage(page: number, options: { pageSize: string; margin?: number }) {
      if (JSON.stringify(this.meta.photos?.[page]) === JSON.stringify(options)) return page
      this.save()
      const replacement = Math.max(0, ...this.pageList.map((p) => p.id)) + 1
      this.pageList = this.pageList.map((p) => (p.id === page ? { ...p, id: replacement } : p))
      const { [page]: _old, ...others } = this.meta.photos ?? {}
      this.meta.photos = { ...others, [replacement]: options }
      return replacement
    }
    async insertPages(bytes: Uint8Array, at?: number) {
      this.save()
      const added = bytes[10] ?? bytes[0] ?? 1
      const first = Math.max(0, ...this.pageList.map((p) => p.id)) + 1
      const pages = Array.from({ length: added }, (_, i) => ({
        id: first + i,
        pendingRotation: 0,
        markedForDeletion: false,
      }))
      this.pageList.splice(at ?? this.pageList.length, 0, ...pages)
      this.bytes = new Uint8Array([this.pageList.length])
      return pages.map((p) => p.id)
    }
    async insertBlankPage(at?: number) {
      const [id] = await this.insertPages(new Uint8Array([1]), at)
      return id
    }
    async getPageBoxes() {
      return new Map(
        this.pageList.map((p) => [
          p.id,
          { mediaWidth: 595, mediaHeight: 842, crop: this.meta.crops?.[p.id] ?? null },
        ]),
      )
    }
    async cropPages(
      pages: number[],
      rect: { x: number; y: number; width: number; height: number },
    ) {
      this.save()
      this.bytes = new Uint8Array([this.bytes[0] ?? 0, 77])
      this.meta.crops = { ...this.meta.crops }
      for (const page of pages) this.meta.crops[page] = rect
    }
    /** Each page reads "Pagina N", and page 2 "Contratto di locazione" besides (until redacted). */
    textOf(page: number) {
      if (this.meta.redacted?.includes(page)) return ''
      return page === 2 ? `Pagina ${page} Contratto di locazione` : `Pagina ${page}`
    }
    // Forms: byte 14 set (see formPdfFile()), a small form - a text field on
    // page 1, a radio group set to "M", a field with a box on pages 1 and 2.
    baseForm() {
      const widget = (page: number, onState: string | null = null) => ({
        page,
        x: 0.1,
        y: 0.2,
        width: 0.3,
        height: 0.05,
        rotation: 0,
        onState,
        hidden: false,
        background: null,
        border: null,
      })
      const field = (name: string, kind: string, value: unknown, widgets: unknown[], extra = {}) => ({
        name,
        kind,
        value,
        defaultValue: null,
        options: [],
        readOnly: false,
        required: false,
        multiline: false,
        password: false,
        comb: false,
        maxLen: null,
        multiSelect: false,
        editable: false,
        align: 'left',
        font: { family: 'helvetica', bold: false, italic: false, size: 0, color: '#000000' },
        widgets,
        ...extra,
      })
      const fields =
        this.bytes[14] === 1 && !this.meta.flattened
          ? [
              field('nome', 'text', null, [widget(1)], { required: true }),
              field('taglia', 'radio', 'M', [widget(1, 'S'), widget(1, 'M')]),
              field('codice', 'text', 'ABC', [widget(1)], { readOnly: true }),
              field('data', 'text', null, [widget(1), widget(2)]),
            ]
          : []
      return { fields, xfa: 'none', needAppearances: false, signed: false, scripts: false }
    }
    async getForm() {
      const form = this.baseForm()
      const pending = this.meta.fields ?? {}
      return {
        ...form,
        fields: form.fields.map((field) =>
          field.name in pending ? { ...field, value: pending[field.name] } : field,
        ),
      }
    }
    pendingFieldNames() {
      return new Set(Object.keys(this.meta.fields ?? {}))
    }
    async canFillForm() {
      return true
    }
    async setFieldValue(name: string, value: unknown) {
      const field = this.baseForm().fields.find((candidate) => candidate.name === name)
      if (!field) throw new Error(`il modulo non ha il campo «${name}»`)
      if (field.readOnly) throw new Error(`il campo «${name}» è in sola lettura`)
      this.save()
      const fields = { ...this.meta.fields }
      if (JSON.stringify(value) === JSON.stringify(field.value)) delete fields[name]
      else fields[name] = value
      this.meta.fields = fields
    }
    resetFieldValue(name: string) {
      if (!this.meta.fields || !(name in this.meta.fields)) return
      this.save()
      const { [name]: _dropped, ...rest } = this.meta.fields
      this.meta.fields = rest
    }
    async flattenForm() {
      this.save()
      this.meta.flattened = true
      this.meta.fields = {}
      this.bytes = new Uint8Array([this.bytes[0] ?? 0, 66])
    }
    // Redaction: marks pending in `meta`, applied by taking the page's text away.
    nextMark = 1
    redactionMarks() {
      return structuredClone(this.meta.redactions ?? [])
    }
    addRedaction(page: number, rect: { x: number; y: number; width: number; height: number }) {
      this.page(page)
      this.save()
      const id = this.nextMark++
      this.meta.redactions = [...(this.meta.redactions ?? []), { id, page, ...rect }]
      return id
    }
    markMatches(matches: { page: number; rects: { x: number; y: number; width: number; height: number }[] }[]) {
      const marks = matches.flatMap((match) => match.rects.map((rect) => ({ page: match.page, ...rect })))
      if (marks.length === 0) return 0
      this.save()
      this.meta.redactions = [
        ...(this.meta.redactions ?? []),
        ...marks.map((mark) => ({ id: this.nextMark++, ...mark })),
      ]
      return marks.length
    }
    removeRedaction(id: number) {
      if (!(this.meta.redactions ?? []).some((mark) => mark.id === id)) return
      this.save()
      this.meta.redactions = (this.meta.redactions ?? []).filter((mark) => mark.id !== id)
    }
    async applyRedactions() {
      const marks = this.meta.redactions ?? []
      if (marks.length === 0) return null
      this.save()
      const pages = [...new Set(marks.map((mark) => mark.page))]
      this.meta.redactions = []
      this.meta.redacted = [...(this.meta.redacted ?? []), ...pages]
      this.bytes = new Uint8Array([this.bytes[0] ?? 0, 55])
      return {
        pages: pages.map((page) => ({ page, glyphs: 9, images: 0, inlineImages: 0, paths: 0, annotations: 0 })),
        warnings: [{ page: pages[0]!, kind: 'type3' }],
      }
    }
    async getPageText(page: number) {
      const text = this.textOf(page)
      return { text, glyphs: [], glyphOf: [...text].map(() => -1) }
    }
    async searchText(
      query: string,
      options: {
        caseSensitive?: boolean
        signal?: AbortSignal
        onPage?: (done: number, total: number) => void
      },
    ) {
      searches.push({ query, options })
      const fold = (text: string) => (options.caseSensitive ? text : text.toLowerCase())
      const matches = []
      for (const [index, { id }] of this.pageList.entries()) {
        options.signal?.throwIfAborted()
        const text = this.textOf(id)
        let at = fold(text).indexOf(fold(query))
        while (at !== -1) {
          matches.push({
            page: id,
            rects: [{ x: at / 40, y: 0.1, width: query.length / 40, height: 0.02 }],
            before: text.slice(0, at),
            match: text.slice(at, at + query.length),
            after: text.slice(at + query.length),
          })
          at = fold(text).indexOf(fold(query), at + 1)
        }
        options.onPage?.(index + 1, this.pageList.length)
      }
      return matches
    }
    /** Pages 1 and 2 have margins to take away; the others are full. */
    async cropToContent(pages: number[], options: unknown) {
      contentCrops.push({ pages, options })
      const withMargins = pages.filter((page) => page <= 2)
      if (withMargins.length > 0) {
        await this.cropPages(withMargins, { x: 0.1, y: 0.1, width: 0.8, height: 0.8 })
      }
      return withMargins.length
    }
    async resetCrop(pages: number[]) {
      const cropped = pages.filter((page) => this.meta.crops?.[page])
      if (cropped.length === 0) return
      this.save()
      this.bytes = new Uint8Array([this.bytes[0] ?? 0, 78])
      this.meta.crops = { ...this.meta.crops }
      for (const page of cropped) delete this.meta.crops[page]
    }
    /** The watermarks applied: their options, and the pages. */
    watermarks: { options: unknown; pages: number[] }[] = []
    async addWatermark(options: unknown, pages: number[]) {
      this.save()
      this.watermarks.push({ options, pages })
      // A new baseline, as the real one has.
      this.bytes = new Uint8Array([this.bytes[0] ?? 0, 99])
    }
    undo() {
      const prev = this.undoStack.pop()
      if (!prev) return false
      this.redoStack.push({
        bytes: this.bytes,
        pages: this.pageList,
        annotations: this.annotationList,
        meta: this.meta,
        rev: this.rev,
      })
      ;({ bytes: this.bytes, pages: this.pageList, meta: this.meta, rev: this.rev } = prev)
      this.annotationList = prev.annotations as typeof this.annotationList
      return true
    }
    redo() {
      const next = this.redoStack.pop()
      if (!next) return false
      this.undoStack.push({
        bytes: this.bytes,
        pages: this.pageList,
        annotations: this.annotationList,
        meta: this.meta,
        rev: this.rev,
      })
      ;({ bytes: this.bytes, pages: this.pageList, meta: this.meta, rev: this.rev } = next)
      this.annotationList = next.annotations as typeof this.annotationList
      return true
    }
    async commit() {
      // A saved state stays saved: the same bytes get exported after it.
      const wasSaved = !this.hasUnsavedChanges()
      this.save()
      if (wasSaved) this.savedRevs.add(this.rev)
      const kept = this.pageList.filter((p) => !p.markedForDeletion)
      this.bytes = new Uint8Array([kept.length])
      this.meta = { base: await this.getMetadata(), pending: {} }
      this.pageList = kept.map((_, i) => ({
        id: i + 1,
        pendingRotation: 0,
        markedForDeletion: false,
      }))
    }
    async exportBytes() {
      return new Uint8Array([this.pageList.filter((p) => !p.markedForDeletion).length])
    }
    async exportPages(ids: number[]) {
      return new Uint8Array([ids.length])
    }
    async getPreviews(
      _scale: number,
      options: { range: { start: number; end: number }; onPreview?: (p: unknown) => void },
    ) {
      for (const page of this.pageList.slice(options.range.start - 1, options.range.end)) {
        const key = `${this.bytes[0]}:${page.id}`
        if (!this.pngs.has(key)) this.pngs.set(key, new Uint8Array([page.id]))
        options.onPreview?.({ ...page, png: this.pngs.get(key) })
      }
      return []
    }
  }

  class PdfEditor {
    docs = new Map<number, FakeDocument>()
    nextId = 1
    async addDocument(bytes: Uint8Array) {
      const id = this.nextId++
      // Byte 11 set: protected with the password "segreta" (see lockedPdfFile()).
      const locked = bytes[11] === 1
      const doc = new FakeDocument(bytes, locked ? 0 : (bytes[10] ?? 3))
      if (locked) doc.lock = { password: 'segreta', pages: bytes[10] ?? 3 }
      // Byte 13 (see restrictedPdfFile()): restrictions, no password to open it.
      if (bytes[13] === 1) {
        doc.permissions = { ...EVERYTHING_ALLOWED, print: false }
        doc.keepsRestrictions = true
      }
      this.docs.set(id, doc)
      return id
    }
    async protectDocument(
      id: number,
      password: string,
      options: { ownerPassword?: string; permissions?: Record<string, boolean> } = {},
    ) {
      const source = this.getDocument(id)
      const pages = source.pageList.filter((p) => !p.markedForDeletion).length
      const newId = this.nextId++
      const doc = new FakeDocument(new Uint8Array([200]), 0)
      doc.lock = { password, pages }
      doc.permissions = { ...EVERYTHING_ALLOWED, ...options.permissions }
      this.docs.set(newId, doc)
      return newId
    }
    /** The options of every "Alleggerisci". */
    lightenings: unknown[] = []
    /**
     * The lossless pass alone gets nothing lighter; with the images at the
     * "small" level, 1000 bytes go down to 400 (300 of them images).
     */
    async lightenDocument(id: number, options: { images: string | null; removeXmp: boolean }) {
      this.lightenings.push(options)
      const source = this.getDocument(id)
      const report = {
        removed: 2,
        deduplicated: 1,
        recompressed: 3,
        fullFonts: 0,
        fullFontBytes: 0,
        signed: true,
        restrictionsKept: false,
      }
      if (options.images !== 'small') {
        return { id: null, bytesBefore: 1000, bytesAfter: 1000, images: null, ...report }
      }
      const newId = this.nextId++
      this.docs.set(newId, new FakeDocument(new Uint8Array([202]), source.pageList.length))
      const images = { considered: 1, recompressed: 1, bytesBefore: 500, bytesAfter: 200 }
      return { id: newId, bytesBefore: 1000, bytesAfter: 400, images, ...report }
    }
    async unlockDocument(id: number, password: string) {
      const lock = this.getDocument(id).lock
      if (!lock || lock.password !== password) throw new WrongPasswordError()
      const newId = this.nextId++
      const copy = new FakeDocument(new Uint8Array([201]), lock.pages)
      copy.permissions = this.getDocument(id).permissions
      this.docs.set(newId, copy)
      return newId
    }
    async addImage(_bytes: Uint8Array, options?: { pageSize: string; margin?: number }) {
      imageOptions.push(options)
      const id = this.nextId++
      const doc = new FakeDocument(new Uint8Array([1]), 1)
      doc.meta.photos = { 1: options ?? { pageSize: 'native' } }
      this.docs.set(id, doc)
      return id
    }
    getDocument(id: number) {
      const doc = this.docs.get(id)
      if (!doc) throw new Error(`nessun documento con id ${id}`)
      return doc
    }
    async mergeDocuments(ids: number[], options?: unknown) {
      mergeOptions.push(options)
      const shown = ids.map((id) =>
        this.getDocument(id)
          .pages()
          .filter((p) => !p.markedForDeletion),
      )
      const newId = this.nextId++
      const total = shown.reduce((sum, pages) => sum + pages.length, 0)
      const merged = new FakeDocument(new Uint8Array([total]), total)
      // Like the real model: the sources' rendered pages carry over, the
      // very same PNG buffers.
      let position = 1
      ids.forEach((id, index) => {
        const source = this.getDocument(id)
        for (const page of shown[index]!) {
          const png = source.pngs.get(`${source.bytes[0]}:${page.id}`)
          if (png) merged.pngs.set(`${total}:${position}`, png)
          position += 1
        }
      })
      this.docs.set(newId, merged)
      return newId
    }
    async transferPages(from: number, pages: number[], to: number, options: { move?: boolean }) {
      const inserted = await this.getDocument(to).insertPages(new Uint8Array([pages.length]))
      if (options.move) this.getDocument(from).deletePages(pages)
      return inserted
    }
    async extractPages(id: number, pages: number[]) {
      this.getDocument(id)
      const newId = this.nextId++
      this.docs.set(newId, new FakeDocument(new Uint8Array([pages.length]), pages.length))
      return newId
    }
    removeDocument(id: number) {
      this.docs.delete(id)
    }
  }

  // The text layout, simplified: half an em per character, 1.2 em per line.
  const layoutText = (text: string) => {
    const lines = text.split('\n')
    return {
      lines,
      lineWidths: lines.map((line: string) => line.length * 0.5),
      width: Math.max(...lines.map((line: string) => line.length * 0.5)) + 0.2,
      height: lines.length * 1.2,
    }
  }

  class WrongPasswordError extends Error {}

  /** Page by page: page 2 differs, the longer document's extra pages are added or removed. */
  const compareDocuments = async (
    a: FakeDocument,
    b: FakeDocument,
    options: { onProgress?: (done: number, total: number) => void } = {},
  ) => {
    const [n, m] = [a.getBytes()[10] ?? a.pageList.length, b.getBytes()[10] ?? b.pageList.length]
    comparisons.push([n, m])
    options.onProgress?.(n + m, n + m)
    return Array.from({ length: Math.max(n, m) }, (_, i) =>
      i >= n
        ? { right: i + 1, status: 'added', distance: 1 }
        : i >= m
          ? { left: i + 1, status: 'removed', distance: 1 }
          : { left: i + 1, right: i + 1, status: i === 1 ? 'changed' : 'same', distance: i === 1 ? 0.1 : 0 },
    )
  }
  const diffPages = async () => ({
    boxes: [{ x: 0.1, y: 0.2, width: 0.3, height: 0.1 }],
    changedRatio: 0.03,
    sizeChanged: false,
  })

  return { PdfEditor, WrongPasswordError, layoutText, compareDocuments, diffPages }
})

vi.mock('pdfrs-editor/operations', () => ({
  // A JPEG becomes a one-page PDF.
  image_to_pdf: async (_bytes: Uint8Array, options?: unknown) => {
    imageOptions.push(options)
    return new Uint8Array([1])
  },
  is_password_protected: async (bytes: Uint8Array) => bytes[11] === 1,
  // Imposition: the fake document's page count lives in byte 10, see pdfFile().
  nup_pdf: async (bytes: Uint8Array, options: { layout: number }) => {
    const out = new Uint8Array(16)
    out[10] = Math.ceil((bytes[0] ?? 0) / options.layout)
    return out
  },
  booklet_pdf: async (bytes: Uint8Array) => {
    const out = new Uint8Array(16)
    out[10] = Math.ceil((bytes[0] ?? 0) / 4) * 2
    return out
  },
}))

import { setLocale } from '@/i18n'
import { ALL_ALLOWED } from '@/lib/permissions'
import { useEditorStore, type DocumentState } from '@/stores/editor'

/** A file the store will take for a PDF; byte 10 tells the fake how many pages it has. */
function pdfFile(name: string, pages: number) {
  const bytes = new Uint8Array(16)
  bytes.set(new TextEncoder().encode('%PDF-1.7\n'))
  bytes[10] = pages
  return new File([bytes], name, { type: 'application/pdf' })
}

/** Lets the frame-batched preview requests run. */
async function flushPreviews() {
  await new Promise((resolve) => setTimeout(resolve, 0))
  await new Promise((resolve) => setTimeout(resolve, 0))
}

/** Like pdfFile(), a file with restrictions that opens without a password. */
function restrictedPdfFile(name: string, pages: number) {
  const bytes = new Uint8Array(16)
  bytes.set(new TextEncoder().encode('%PDF-1.7\n'))
  bytes[10] = pages
  bytes[13] = 1
  return new File([bytes], name, { type: 'application/pdf' })
}

/** Like pdfFile(), with an outline. */
function outlinedPdfFile(name: string, pages: number) {
  const bytes = new Uint8Array(16)
  bytes.set(new TextEncoder().encode('%PDF-1.7\n'))
  bytes[10] = pages
  bytes[12] = 1
  return new File([bytes], name, { type: 'application/pdf' })
}

/** Like pdfFile(), with a form (see FakeDocument.baseForm()). */
function formPdfFile(name: string, pages: number) {
  const bytes = new Uint8Array(16)
  bytes.set(new TextEncoder().encode('%PDF-1.7\n'))
  bytes[10] = pages
  bytes[14] = 1
  return new File([bytes], name, { type: 'application/pdf' })
}

/** Like pdfFile(), protected with the password "segreta". */
function lockedPdfFile(name: string, pages: number) {
  const bytes = new Uint8Array(16)
  bytes.set(new TextEncoder().encode('%PDF-1.7\n'))
  bytes[10] = pages
  bytes[11] = 1
  return new File([bytes], name, { type: 'application/pdf' })
}

let urlCount = 0
const idleCallbacks: (() => void)[] = []

/** Gives the background renderer `times` idle moments, letting each chunk finish. */
async function runIdle(times = 1) {
  for (let i = 0; i < times && idleCallbacks.length; i++) {
    idleCallbacks.splice(0).forEach((cb) => cb())
    await flushPreviews()
  }
}
const revoked: string[] = []

beforeEach(() => {
  setActivePinia(createPinia())
  urlCount = 0
  revoked.length = 0
  vi.stubGlobal('URL', {
    ...URL,
    createObjectURL: () => `blob:fake-${++urlCount}`,
    revokeObjectURL: (url: string) => revoked.push(url),
  })
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => setTimeout(() => cb(0), 0))
  // Background rendering stays off unless a test runs the idle callbacks.
  idleCallbacks.length = 0
  vi.stubGlobal('requestIdleCallback', (cb: () => void) => idleCallbacks.push(cb))
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('editor store', () => {
  it('opens files and selects the first one', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 3), pdfFile('b.pdf', 5)])

    expect(store.documents.map((d) => [d.name, d.pages.length])).toEqual([
      ['a.pdf', 3],
      ['b.pdf', 5],
    ])
    expect(store.active?.name).toBe('a.pdf')
    expect(store.loading).toBe(false)
  })

  it('rejects files that are neither PDF nor JPEG, without blocking the others', async () => {
    const store = useEditorStore()
    const png = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'img.png')
    await store.openFiles([png, pdfFile('ok.pdf', 2)])

    expect(store.error).toContain('img.png')
    expect(store.documents.map((d) => d.name)).toEqual(['ok.pdf'])
  })

  it('mirrors page edits and undo/redo from the model', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 3)])

    store.rotate(2, 90)
    store.toggleDelete(3)
    store.move(1, 2)
    const doc = store.active!
    expect(doc.pages.map((p) => p.id)).toEqual([2, 3, 1])
    expect(doc.pages[0]).toMatchObject({ id: 2, pendingRotation: 90 })
    expect(doc.pages[1]).toMatchObject({ id: 3, markedForDeletion: true })
    expect(doc.hasPendingChanges).toBe(true)
    expect(doc.canUndo).toBe(true)

    store.toggleDelete(3)
    expect(doc.pages[1]?.markedForDeletion).toBe(false)

    store.undo()
    store.undo()
    store.undo()
    store.undo()
    expect(doc.pages.map((p) => p.id)).toEqual([1, 2, 3])
    expect(doc.hasPendingChanges).toBe(false)
    expect(doc.canRedo).toBe(true)

    store.redo()
    expect(doc.pages[1]?.pendingRotation).toBe(90)
  })

  it('renders requested previews and throws them away when a commit changes the baseline', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 3)])
    const doc = store.active!

    store.requestPreview(doc.id, 1)
    store.requestPreview(doc.id, 2)
    await flushPreviews()
    expect(Object.keys(doc.previews)).toEqual(['1', '2'])

    // A pending edit doesn't touch the baseline: thumbnails stay.
    store.toggleDelete(2)
    expect(Object.keys(doc.previews)).toEqual(['1', '2'])

    await store.commit()
    expect(doc.pages).toHaveLength(2)
    expect(doc.previews).toEqual({})

    // Undoing the commit brings the old baseline back, whose PNGs the model
    // still has cached: they map to the very same URLs as before.
    const before = urlCount
    store.undo()
    store.requestPreview(doc.id, 1)
    await flushPreviews()
    expect(doc.previews[1]).toBe('blob:fake-1')
    expect(urlCount).toBe(before)
  })

  it('closes a document, revoking its URLs and moving the selection', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 1), pdfFile('b.pdf', 1)])
    const [a, b] = store.documents.map((d) => d.id)

    store.requestPreview(a!, 1)
    await flushPreviews()
    store.close(a!)

    expect(revoked).toEqual(['blob:fake-1'])
    expect(store.documents.map((d) => d.name)).toEqual(['b.pdf'])
    expect(store.activeId).toBe(b)

    store.close(b!)
    expect(store.active).toBeNull()
  })

  it('walks the viewer through the display order and closes it when the document goes away', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 3), pdfFile('b.pdf', 2)])
    store.move(3, 0) // display order: 3, 1, 2

    store.openViewer(3)
    expect(store.viewerPageId).toBe(3)
    store.stepViewer(1)
    expect(store.viewerPageId).toBe(1)
    store.stepViewer(Infinity)
    expect(store.viewerPageId).toBe(2)
    store.stepViewer(1) // already last: stays
    expect(store.viewerPageId).toBe(2)
    store.stepViewer(-Infinity)
    expect(store.viewerPageId).toBe(3)

    store.openViewer(42) // not a page of this document
    expect(store.viewerPageId).toBe(3)

    store.select(store.documents[1]!.id)
    expect(store.viewerPageId).toBeNull()

    store.openViewer(1)
    store.close(store.activeId!)
    expect(store.viewerPageId).toBeNull()
  })

  it('selects with click modes: only, toggle and range from the last clicked page', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 6)])
    const doc = store.active!
    const selected = () => [...doc.selection].sort((a, b) => a - b)

    store.selectPage(2, 'only')
    store.selectPage(5, 'range')
    expect(selected()).toEqual([2, 3, 4, 5])
    store.selectPage(3, 'range') // the anchor stays on 2: the range shrinks
    expect(selected()).toEqual([2, 3])
    store.selectPage(6, 'toggle')
    store.selectPage(2, 'toggle')
    expect(selected()).toEqual([3, 6])

    // A range follows the display order, not the page numbers.
    store.move(6, 0) // order: 6, 1, 2, 3, 4, 5
    store.selectPage(6, 'only')
    store.selectPage(2, 'range')
    expect(selected()).toEqual([1, 2, 6])

    store.selectAll()
    expect(doc.selection.size).toBe(6)
    store.clearSelection()
    expect(doc.selection.size).toBe(0)
  })

  it('takes the rotation away from a page, or from the selected pages in one step', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 4)])
    const doc = store.active!
    const rotations = () => doc.pages.map((p) => p.pendingRotation)

    store.selectPage(1, 'only')
    store.selectPage(3, 'range')
    store.rotateSelected(90)
    store.rotate(4, 270)
    expect(rotations()).toEqual([90, 90, 90, 270])

    store.resetRotation(4)
    expect(rotations()).toEqual([90, 90, 90, 0])

    store.resetRotationSelected()
    expect(rotations()).toEqual([0, 0, 0, 0])
    store.undo() // one step for the three pages
    expect(rotations()).toEqual([90, 90, 90, 0])
  })

  it('applies group actions to the selection and clears it when a commit renumbers pages', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 4)])
    const doc = store.active!

    store.selectPage(1, 'only')
    store.selectPage(3, 'toggle')
    store.rotateSelected(90)
    expect(doc.pages.map((p) => p.pendingRotation)).toEqual([90, 0, 90, 0])

    store.toggleDeleteSelected()
    expect(doc.pages.map((p) => p.markedForDeletion)).toEqual([true, false, true, false])
    store.toggleDeleteSelected() // all selected already marked: restores them
    expect(doc.pages.every((p) => !p.markedForDeletion)).toBe(true)

    store.movePages([1, 3], 2)
    expect(doc.pages.map((p) => p.id)).toEqual([2, 4, 1, 3])

    // One undo step per group action.
    store.undo()
    expect(doc.pages.map((p) => p.id)).toEqual([1, 2, 3, 4])

    await store.commit()
    expect(doc.selection.size).toBe(0)
  })

  it('extracts the selection into a new document and offers to open it', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('relazione.pdf', 5)])
    const source = store.active!
    store.selectPage(2, 'only')
    store.selectPage(4, 'range')

    await store.extractSelected()

    expect(store.documents.map((d) => [d.name, d.pages.length])).toEqual([
      ['relazione.pdf', 5],
      ['relazione (estratto).pdf', 3],
    ])
    expect(store.active).toBe(source) // stays on the source...
    expect(store.notice?.message).toBe('3 pagine in «relazione (estratto).pdf»')
    store.notice?.action?.run() // ...until "Apri"
    expect(store.active?.name).toBe('relazione (estratto).pdf')
  })

  it('merges the picked documents in pick order, as they look now, and opens the result', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 3), pdfFile('b.pdf', 2), pdfFile('c.pdf', 4)])
    const [a, b, c] = store.documents.map((d) => d.id)
    store.toggleDelete(1) // a: one page marked for deletion

    store.toggleMergePick(c!)
    store.toggleMergePick(a!)
    store.toggleMergePick(b!)
    store.toggleMergePick(b!) // unpicked again
    expect(store.mergePicks).toEqual([c, a])

    await store.mergePicked()

    const merged = store.active!
    expect(merged.name).toBe('Unione di 2 documenti.pdf')
    expect(merged.pages).toHaveLength(4 + 2) // a without its deleted page
    expect(store.mergePicks).toEqual([])
    expect(store.documents).toHaveLength(4)
  })

  it('moves or copies pages to another document', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 4), pdfFile('b.pdf', 2)])
    const [, b] = store.documents
    store.selectPage(2, 'only')
    store.selectPage(3, 'range')

    await store.transferPages([2, 3], b!.id)
    expect(b!.pages).toHaveLength(4)
    expect(store.active!.pages.filter((p) => p.markedForDeletion).map((p) => p.id)).toEqual([2, 3])
    expect(store.active!.selection.size).toBe(0)
    expect(store.notice?.message).toBe('Spostate 2 pagine in «b.pdf»')

    await store.transferPages([1], b!.id, true)
    expect(b!.pages).toHaveLength(5)
    expect(store.active!.pages[0]?.markedForDeletion).toBe(false)
    expect(store.notice?.message).toBe('Copiata 1 pagina in «b.pdf»')
    store.notice?.action?.run()
    expect(store.active).toStrictEqual(b)
  })

  it('watermarks the selected pages, or every page shown, and inserts blank pages', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 4)])
    const doc = store.active!

    // No selection: the pages shown, the one marked for deletion left out.
    store.toggleDelete(3)
    await store.addWatermark({ text: 'BOZZA' })
    expect(store.notice?.message).toBe('Filigrana aggiunta a 3 pagine')
    store.selectPage(2, 'only')
    await store.addWatermark({ text: 'RISERVATO', opacity: 0.5 })
    expect(store.notice?.message).toBe('Filigrana aggiunta a 1 pagina')
    // A new baseline: the selection goes, as after any change of it.
    expect(doc.selection.size).toBe(0)

    // After the selected page; with no selection, at the end.
    store.selectPage(2, 'only')
    await store.insertBlankPage()
    expect(doc.pages.map((p) => p.id)).toEqual([1, 2, 5, 3, 4])
    expect(store.notice?.message).toBe('Pagina bianca inserita in posizione 3')
    store.clearSelection()
    await store.insertBlankPage()
    expect(doc.pages.map((p) => p.id)).toEqual([1, 2, 5, 3, 4, 6])
  })

  it('inserts file pages after the selection, or at the end', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 3)])
    const doc = store.active!

    await store.insertFiles([pdfFile('due.pdf', 2)])
    expect(doc.pages.map((p) => p.id)).toEqual([1, 2, 3, 4, 5])

    store.selectPage(1, 'only')
    const jpeg = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'foto.jpg')
    await store.insertFiles([jpeg])
    expect(doc.pages.map((p) => p.id)).toEqual([1, 6, 2, 3, 4, 5])
    expect(store.notice?.message).toBe('Inserita 1 pagina')
  })

  it('places library signatures as pending annotations, shown per page', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 3)])
    const doc = store.active!
    const image = { pixels: new Uint8Array(4 * 4 * 2), width: 4, height: 2 }
    const signature = store.addSignature(image, 'blob:firma', 'Firma 1')
    expect(store.signatures).toHaveLength(1)

    const id = store.placeSignature(2, signature.id, { x: 0.1, y: 0.2, width: 0.3 })!
    store.placeSignature(2, signature.id, { x: 0.5, y: 0.6, width: 0.2 })
    expect(doc.annotations[2]).toHaveLength(2)
    expect(doc.annotations[2]![0]).toMatchObject({ x: 0.1, url: 'blob:firma', aspect: 0.5 })
    expect(doc.annotations[1]).toBeUndefined()
    expect(doc.hasPendingChanges).toBe(true)

    // Updating one page's entry leaves the record itself in place (cards
    // read their own entry from it).
    const record = doc.annotations
    store.updateAnnotation(id, { x: 0.15 })
    expect(doc.annotations).toBe(record)
    expect(doc.annotations[2]![0]!.x).toBe(0.15)

    store.removeAnnotation(id)
    expect(doc.annotations[2]).toHaveLength(1)
    store.undo()
    store.undo()
    expect(doc.annotations[2]![0]!.x).toBe(0.1)

    // Out of the library, but still on the page.
    store.removeSignature(signature.id)
    expect(store.signatures).toHaveLength(0)
    expect(doc.annotations[2]).toHaveLength(2)
  })

  it('puts a signature on all pages and unlinks one copy', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 3)])
    const doc = store.active!
    const signature = store.addSignature(
      { pixels: new Uint8Array(4 * 4 * 2), width: 4, height: 2 },
      'blob:firma',
      'Firma 1',
    )
    const id = store.placeSignature(1, signature.id, { x: 0.1, y: 0.2, width: 0.3 })!
    expect(store.linkedCopies(null)).toBe(0)

    store.setOnAllPages(id, true)
    expect(Object.keys(doc.annotations)).toEqual(['1', '2', '3'])
    expect(store.linkedCopies(1)).toBe(3)

    const copy = doc.annotations[2]![0]!
    store.setOnAllPages(copy.id, false)
    expect(doc.annotations[2]![0]!.linked).toBe(false)
    expect(store.linkedCopies(1)).toBe(2)
  })

  it('renames a document, ignoring blank names', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 1)])
    const doc = store.active!
    store.rename(doc.id, '  Contratto firmato.pdf ')
    expect(doc.name).toBe('Contratto firmato.pdf')
    store.rename(doc.id, '   ')
    expect(doc.name).toBe('Contratto firmato.pdf')
  })

  it('opens tools: the merge tool starts from every open document, in order', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 1), pdfFile('b.pdf', 1), pdfFile('c.pdf', 1)])
    const [a, b, c] = store.documents.map((d) => d.id)

    store.toggleTool('merge')
    expect(store.activeTool).toBe('merge')
    expect(store.mergePicks).toEqual([a, b, c])
    store.moveMergePick(c!, 0)
    store.moveMergePick(a!, 99)
    expect(store.mergePicks).toEqual([c, b, a])

    await store.mergePicked()
    expect(store.activeTool).toBeNull() // done: the panel closes
    store.toggleTool('sign')
    store.toggleTool('sign')
    expect(store.activeTool).toBeNull()
  })

  it('places a signature from the panel on the first selected page, via the viewer', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 4)])
    const signature = store.addSignature(
      { pixels: new Uint8Array(4 * 4 * 2), width: 4, height: 2 },
      'blob:firma',
      'Firma 1',
    )
    store.placeSignatureFromPanel(signature.id)
    expect(store.viewerPageId).toBe(1)
    expect(store.takePendingPlacement()).toEqual({ kind: 'library', id: signature.id })
    expect(store.takePendingPlacement()).toBeNull()

    store.closeViewer()
    store.selectPage(3, 'only')
    store.placeSignatureFromPanel(signature.id)
    expect(store.viewerPageId).toBe(3)
  })

  it('imposes the selection, or the whole document, into a new opened document', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('relazione.pdf', 10)])
    const source = store.active!
    store.activeTool = 'nup'

    await store.impose({ kind: 'nup', options: { layout: 4 } })
    expect(store.active?.name).toBe('relazione (4 per foglio).pdf')
    expect(store.active?.pages).toHaveLength(3) // 10 pages, 4 per sheet
    expect(store.activeTool).toBeNull()
    store.notice?.action?.run() // "Torna all'originale"
    expect(store.active).toStrictEqual(source)

    store.selectPage(1, 'only')
    store.selectPage(5, 'range')
    await store.impose({ kind: 'booklet', options: {} })
    expect(store.active?.name).toBe('relazione (libretto).pdf')
    expect(store.active?.pages).toHaveLength(4) // 5 pages: 2 sheets, front and back
    expect(source.pages).toHaveLength(10)
  })

  it('keeps signatures and images in one library, told apart by kind', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 2)])
    const pixels = { pixels: new Uint8Array(4 * 4 * 2), width: 4, height: 2 }
    const signature = store.addSignature(pixels, 'blob:firma', 'Firma 1')
    const logo = store.addImage(pixels, 'blob:logo', 'logo')
    expect(store.signatures.map((s) => s.name)).toEqual(['Firma 1'])
    expect(store.images.map((s) => s.name)).toEqual(['logo'])

    store.placeSignature(1, logo.id, { x: 0.1, y: 0.1, width: 0.4 })
    store.placeSignature(2, signature.id, { x: 0.5, y: 0.8, width: 0.3 })
    expect(store.active!.annotations[1]![0]).toMatchObject({ kind: 'image', url: 'blob:logo' })
    expect(store.active!.annotations[2]![0]).toMatchObject({ kind: 'signature' })

    store.removeSignature(logo.id)
    expect(store.images).toHaveLength(0)
    expect(store.signatures).toHaveLength(1)
  })

  it('splits into parts by grid position, leaving out pages marked for deletion', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('atti.pdf', 6)])
    const source = store.active!
    store.toggleDelete(2)

    await store.split([
      { start: 1, end: 3 },
      { start: 4, end: 6 },
      { start: 2, end: 2 }, // only a deleted page: no part
    ])

    expect(store.documents.map((d) => [d.name, d.pages.length])).toEqual([
      ['atti.pdf', 6],
      ['atti (parte 1 di 2).pdf', 2],
      ['atti (parte 2 di 2).pdf', 3],
    ])
    expect(store.active?.name).toBe('atti (parte 1 di 2).pdf')
    store.notice?.action?.run()
    expect(store.active).toStrictEqual(source)
  })

  it('places text as a text annotation, with its proportions from the layout', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 2)])
    const content = {
      text: 'Ciao\nmondo',
      font: 'helvetica' as const,
      bold: false,
      italic: false,
      color: '#1c2026',
      align: 'left' as const,
    }
    store.selectPage(2, 'only')
    store.placeTextFromPanel(content, 14)
    expect(store.viewerPageId).toBe(2)
    expect(store.takePendingPlacement()).toEqual({ kind: 'text', content, sizePt: 14 })

    store.placeText(2, content, { x: 0.1, y: 0.1, width: 0.3 })
    const view = store.active!.annotations[2]![0]!
    expect(view.kind).toBe('text')
    expect(view.url).toBe('')
    // Two lines of 5 and 5 characters: 2.7 em wide, 2.4 em tall.
    expect(view.aspect).toBeCloseTo(2.4 / 2.7)
  })

  it('renders every page behind the scenes, the active document first, and again at a new size', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 20), pdfFile('b.pdf', 3)])
    const [a, b] = store.documents.map((d) => d.id) as [number, number]
    store.select(b)
    expect(store.renderProgress(a)).toEqual({ done: 0, total: 20 })

    // A chunk at a time, the active document's first.
    await runIdle()
    expect(store.renderProgress(b)).toEqual({ done: 3, total: 3 })
    expect(store.renderProgress(a).done).toBe(0)
    await runIdle()
    expect(store.renderProgress(a).done).toBe(8)
    await runIdle(10)
    expect(store.renderProgress(a)).toEqual({ done: 20, total: 20 })
    expect(idleCallbacks).toHaveLength(0)

    // A size in another resolution tier: everything is rendered again.
    store.thumbSize = 320
    await nextTick()
    expect(store.renderProgress(a).done).toBe(0)
    expect(store.renderProgress(b).done).toBe(0)
    await runIdle(10)
    expect(store.renderProgress(a).done).toBe(20)
    expect(store.renderProgress(b).done).toBe(3)
  })

  it('keeps its count of thumbnails right as pages move between documents', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 4), pdfFile('b.pdf', 2)])
    const [a, b] = store.documents as [DocumentState, DocumentState]
    await runIdle(10)
    expect(store.renderProgress(a.id)).toEqual({ done: 4, total: 4 })
    expect(store.renderProgress(b.id)).toEqual({ done: 2, total: 2 })

    store.select(a.id)
    await store.transferPages([2, 3], b.id)
    // Whatever moved, the count is the pages that have a thumbnail.
    for (const doc of [a, b]) {
      const shown = doc.pages.filter((page) => doc.previews[page.id]).length
      expect(store.renderProgress(doc.id)).toEqual({ done: shown, total: doc.pages.length })
    }
    // And the background pass fills in the rest.
    await runIdle(10)
    expect(store.renderProgress(b.id)).toEqual({ done: 4, total: 4 })
  })

  it('lets the cards on screen go before the background chunks', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 20)])
    const doc = store.active!

    store.requestPreview(doc.id, 15)
    // The card's request is waiting for its frame: the background pass steps aside.
    idleCallbacks.splice(0).forEach((cb) => cb())
    expect(store.renderProgress(doc.id).done).toBe(0)
    await flushPreviews()
    expect(Object.keys(doc.previews)).toEqual(['15'])

    // Then picks up the rest, skipping what's already there.
    await runIdle(10)
    expect(store.renderProgress(doc.id)).toEqual({ done: 20, total: 20 })
  })

  it("closing a merge's source keeps the thumbnails the merged document shares with it", async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 2), pdfFile('b.pdf', 2)])
    const [a, b] = store.documents.map((d) => d.id) as [number, number]
    for (const id of [a, b]) {
      store.requestPreview(id, 1)
      store.requestPreview(id, 2)
    }
    await flushPreviews()
    const fromA = Object.values(store.documents[0]!.previews)

    store.toggleMergePick(a)
    store.toggleMergePick(b)
    await store.mergePicked()
    const merged = store.active!
    for (const page of [1, 2, 3, 4]) store.requestPreview(merged.id, page)
    await flushPreviews()
    expect(Object.values(merged.previews).slice(0, 2)).toEqual(fromA)

    store.close(a)
    expect(revoked).toEqual([])
    // Gone for good once no open document shows them.
    store.close(merged.id)
    expect(revoked.sort()).toEqual([...fromA].sort())
  })

  it('puts another picture in the place of an image, on every page that draws it', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('logo.pdf', 3)])
    const doc = store.active!
    await store.loadImages(doc.id)
    expect(doc.images![0]).toMatchObject({ width: 400, pages: [1, 2] })

    const png = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])], 'nuovo.png', {
      type: 'image/png',
    })
    await store.replaceImage('5 0', png)
    await flushPreviews()

    expect(doc.images![0]).toMatchObject({ width: 120, height: 90 })
    expect(store.notice?.message).toBe('Immagine sostituita in 2 pagine')
    expect(doc.canUndo).toBe(true)
  })

  it('moves an image already in the document, keeping its placement', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('logo.pdf', 3)])
    const doc = store.active!
    await store.loadImages(doc.id)

    await store.moveImage('p1#0', { x: 0.5, y: 0.6, width: 0.2, height: 0.15 })
    await flushPreviews()
    expect(doc.imagePlacements[1]?.[0]).toMatchObject({ id: 'p1#0', x: 0.5, y: 0.6, width: 0.2 })
    expect(doc.canUndo).toBe(true)
  })

  it('makes a lighter copy, lossless or with the images recompressed, or says it would not be lighter', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('foto.pdf', 2)])
    const original = store.active!

    await store.lighten({ images: null, removeXmp: true })
    expect(store.documents).toHaveLength(1)
    expect(store.notice?.message).toBe('Il file non si alleggerisce: resta com’è')
    expect(store.lightenResult).toMatchObject({ source: original.id, copy: null, name: null })

    await store.lighten({ images: 'small', removeXmp: false })
    expect(store.documents.map((d) => d.name)).toEqual(['foto.pdf', 'foto (alleggerito).pdf'])
    expect(store.active?.name).toBe('foto (alleggerito).pdf')
    expect(store.notice?.message).toContain('(−60%)')
    expect(store.lightenResult).toMatchObject({
      source: original.id,
      copy: store.active?.id,
      name: 'foto (alleggerito).pdf',
      options: { images: 'small', removeXmp: false },
      result: { bytesAfter: 400, signed: true, images: { bytesBefore: 500 } },
    })
    store.notice?.action?.run()
    expect(store.active?.id).toBe(original.id)
  })

  it('protects a copy with restrictions, which the unlocked copy then reports', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('contratto.pdf', 4)])
    const original = store.active!
    await store.loadPermissions(original.id)
    expect(original.permissions).toBeNull()

    await store.protect('segreta', { ownerPassword: 'padrone', permissions: { print: false } })
    expect(await store.unlock('segreta')).toBe(true)
    const unlocked = store.active!
    expect(unlocked.permissions).toBeUndefined() // not read until asked
    await store.loadPermissions(unlocked.id)
    expect(unlocked.permissions).toEqual({ ...ALL_ALLOWED, print: false })
  })

  it('a file with restrictions keeps them, until they are dropped', async () => {
    const store = useEditorStore()
    await store.openFiles([restrictedPdfFile('limitato.pdf', 2)])
    const doc = store.active!
    await store.loadPermissions(doc.id)
    expect(doc.permissions?.print).toBe(false)
    expect(doc.restrictionsKept).toBe(true)

    await store.dropRestrictions()
    await flushPreviews()
    expect(doc.restrictionsKept).toBe(false)
    expect(doc.canUndo).toBe(true)
  })

  it('protects a copy of a document, listed locked beside the original', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('contratto.pdf', 4)])
    const original = store.active!
    store.toggleDelete(2)

    await store.protect('segreta')

    const copy = store.active!
    expect(copy.name).toBe('contratto (protetto).pdf')
    expect(copy.locked).toBe(true)
    expect(copy.pages).toEqual([])
    expect(store.documents.map((d) => d.name)).toEqual([
      'contratto.pdf',
      'contratto (protetto).pdf',
    ])
    expect(original.locked).toBe(false)
    expect(original.hasPendingChanges).toBe(true)
    expect(store.notice?.message).toContain('protetto da password')

    // Unlocking it gives back the document as it was protected.
    expect(await store.unlock('sbagliata')).toBe(false)
    expect(store.documents).toHaveLength(2)
    expect(await store.unlock('segreta')).toBe(true)
    expect(store.active?.name).toBe('contratto (sbloccato).pdf')
    expect(store.active?.locked).toBe(false)
    expect(store.active?.pages).toHaveLength(3)
  })

  it('opens a protected PDF locked, and keeps pages and merges away from it', async () => {
    const store = useEditorStore()
    await store.openFiles([lockedPdfFile('segreto.pdf', 5), pdfFile('a.pdf', 3)])
    const [locked, a] = store.documents as [DocumentState, DocumentState]
    expect(locked.locked).toBe(true)
    expect(store.renderProgress(locked.id)).toEqual({ done: 0, total: 0 })

    // Not offered for a merge, and pages can't be moved into it.
    store.toggleTool('merge')
    expect(store.mergePicks).toEqual([a.id])
    store.toggleMergePick(locked.id)
    expect(store.mergePicks).toEqual([a.id])
    store.toggleTool('merge')
    store.select(a.id)
    await store.transferPages([1], locked.id)
    expect(a.pages.some((p) => p.markedForDeletion)).toBe(false)

    // Nor can a protected file's pages be inserted.
    await store.insertFiles([lockedPdfFile('altro.pdf', 2)])
    expect(store.error).toContain('protetto da password')
    expect(a.pages).toHaveLength(3)

    store.select(locked.id)
    expect(await store.unlock('segreta')).toBe(true)
    expect(store.active?.name).toBe('segreto (sbloccato).pdf')
    expect(store.active?.pages).toHaveLength(5)
  })

  it('edits the properties as pending changes: undoable, applied with the rest', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('relazione.pdf', 2)])
    const doc = store.active!
    // Not read until asked for.
    expect(doc.metadata).toBeNull()
    await store.loadMetadata(doc.id)
    expect(doc.metadata).toEqual({ title: 'Relazione', author: 'Mario Rossi' })

    await store.setMetadata({ title: 'Relazione finale', author: null })
    expect(doc.metadata).toEqual({ title: 'Relazione finale' })
    expect(doc.pendingMetadata.sort()).toEqual(['author', 'title'])
    expect(doc.hasPendingChanges).toBe(true)

    // The same value again is no edit at all.
    await store.setMetadata({ title: 'Relazione finale' })
    store.undo()
    await flushPreviews()
    expect(doc.metadata).toEqual({ title: 'Relazione', author: 'Mario Rossi' })
    expect(doc.pendingMetadata).toEqual([])
    expect(doc.hasPendingChanges).toBe(false)

    store.redo()
    await store.commit()
    await flushPreviews()
    expect(doc.metadata).toEqual({ title: 'Relazione finale' })
    expect(doc.pendingMetadata).toEqual([])
  })

  it('lists the images in the document and removes them as pending changes', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('foto.pdf', 3)])
    const doc = store.active!
    // Not looked for until asked.
    expect(doc.images).toBeNull()
    await store.loadImages(doc.id)
    expect(doc.images).toHaveLength(1)
    const [image] = doc.images!
    expect(image).toMatchObject({
      key: '5 0',
      pages: [1, 2],
      placements: ['p1#0', 'p2#0'],
      removed: false,
    })
    expect(doc.imagePlacements[1]).toHaveLength(1)
    expect(doc.imagePlacements[3]).toBeUndefined()

    // From one page only: the image itself is still there, on page 2.
    store.removeImages(['p1#0'])
    await flushPreviews()
    expect(doc.imagePlacements[1]![0]!.removed).toBe(true)
    expect(doc.imagePlacements[2]![0]!.removed).toBe(false)
    expect(doc.images![0]!.removed).toBe(false)
    expect(doc.hasPendingChanges).toBe(true)

    store.undo()
    await flushPreviews()
    expect(doc.imagePlacements[1]![0]!.removed).toBe(false)
    expect(doc.hasPendingChanges).toBe(false)

    // From every page, then put back.
    store.removeImages(image!.placements)
    await flushPreviews()
    expect(doc.images![0]!.removed).toBe(true)
    store.restoreImages(image!.placements)
    await flushPreviews()
    expect(doc.images![0]!.removed).toBe(false)

    // Opened from the list: the viewer on its first page, the image to select.
    store.focusImage('5 0')
    expect(store.viewerPageId).toBe(1)
    expect(store.focusedImage).toBe('5 0')
  })

  it('mirrors the history and goes to any step of it in one go', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 3)])
    const doc = store.active!
    expect(doc.history).toEqual([{ index: 0, label: 'Documento aperto', current: true }])

    store.rotate(1, 90)
    store.toggleDelete(2)
    store.move(3, 0)
    expect(doc.history.map((step) => step.current)).toEqual([false, false, false, true])

    // Back to just after the rotation: the deletion and the move are undone, still redoable.
    store.goToHistory(1)
    expect(doc.history.find((step) => step.current)?.index).toBe(1)
    expect(doc.pages.map((p) => [p.id, p.pendingRotation, p.markedForDeletion])).toEqual([
      [1, 90, false],
      [2, 0, false],
      [3, 0, false],
    ])
    expect(doc.canRedo).toBe(true)

    // And forward again, all the way.
    store.goToHistory(3)
    expect(doc.pages.map((p) => p.id)).toEqual([3, 1, 2])
    expect(doc.canRedo).toBe(false)
  })

  it('puts photos on the remembered page: A4 with a margin by default, or their own size', async () => {
    localStorage.removeItem('pdfrs.imagePage')
    imageOptions.length = 0
    const store = useEditorStore()
    const jpeg = () => new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'foto.jpg')
    expect(store.imagePage).toBe('a4')

    await store.openFiles([jpeg()])
    expect(imageOptions[imageOptions.length - 1]).toEqual({
      pageSize: 'a4',
      orientation: 'auto',
      margin: expect.closeTo(28.35, 1),
    })

    store.imagePage = 'native'
    await nextTick()
    await store.insertFiles([jpeg()])
    expect(imageOptions[imageOptions.length - 1]).toEqual({ pageSize: 'native' })
    // Remembered for the next visit.
    expect(localStorage.getItem('pdfrs.imagePage')).toBe('native')
    setActivePinia(createPinia())
    expect(useEditorStore().imagePage).toBe('native')
    localStorage.removeItem('pdfrs.imagePage')
  })

  it('puts a photo page on another page, and the viewer and the selection follow it', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 2)])
    const doc = store.active!
    await store.insertFiles([new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'foto.jpg')])
    const photo = doc.pages[doc.pages.length - 1]!.id
    expect(doc.photoPages).toEqual({ [photo]: { page: 'a4', marginMm: 10 } })

    store.selectPage(photo, 'only')
    store.openViewer(photo)
    await store.setPhotoPage(photo, { page: 'letter' })

    const replacement = doc.pages[doc.pages.length - 1]!.id
    expect(replacement).not.toBe(photo)
    expect(doc.photoPages).toEqual({ [replacement]: { page: 'letter', marginMm: 10 } })
    expect(store.viewerPageId).toBe(replacement)
    expect([...doc.selection]).toEqual([replacement])

    // The margin alone, then back: both undo.
    await store.setPhotoPage(replacement, { marginMm: 20 })
    const wider = doc.pages[doc.pages.length - 1]!.id
    expect(doc.photoPages[wider]).toEqual({ page: 'letter', marginMm: 20 })

    store.undo()
    store.undo()
    expect(doc.photoPages).toEqual({ [photo]: { page: 'a4', marginMm: 10 } })
  })

  it('edits the outline, and opens and closes its branches', async () => {
    const store = useEditorStore()
    await store.openFiles([outlinedPdfFile('manuale.pdf', 4)])
    const manual = store.active!
    await store.loadOutline(manual.id)

    await store.editOutline((doc) => doc.renameOutlineEntry(0, 'Introduzione'))
    // Read again before the edit resolves: the panel finds it at once.
    expect(manual.outline?.map((entry) => entry.title)).toEqual(['Introduzione', 'Dentro'])
    expect(manual.canUndo).toBe(true)

    await store.setOutlineOpen(0, false)
    expect(manual.outline?.[0]?.open).toBe(false)
  })

  it("reads the outline when asked, goes to an entry's page, and names the merge branches", async () => {
    const store = useEditorStore()
    await store.openFiles([outlinedPdfFile('manuale.pdf', 4), pdfFile('note.pdf', 2)])
    const [manual, notes] = store.documents as [DocumentState, DocumentState]
    expect(manual.outline).toBeNull()
    await store.loadOutline(manual.id)
    expect(manual.outline?.map((entry) => entry.title)).toEqual(['Uno', 'Dentro'])

    // Going to an entry's page: selected, and the grid told to bring it into view.
    store.revealPage(3)
    expect([...manual.selection]).toEqual([3])
    expect(store.revealedPage).toBe(3)

    // With Shift, the range from the last page picked; with ⌘/Ctrl, one more.
    store.revealPage(1)
    store.revealPage(3, 'range')
    expect([...manual.selection].sort()).toEqual([1, 2, 3])
    store.revealPage(4, 'toggle')
    expect([...manual.selection].sort()).toEqual([1, 2, 3, 4])

    mergeOptions.length = 0
    store.toggleTool('merge')
    await store.mergePicked()
    expect(mergeOptions[0]).toEqual({ applyPending: true, titles: ['manuale', 'note'] })
    expect(notes.outline).toBeNull()
  })

  it('speaks the language chosen: notices and the names of new documents', async () => {
    setLocale('en')
    try {
      const store = useEditorStore()
      await store.openFiles([pdfFile('a.pdf', 2), pdfFile('b.pdf', 2)])
      store.toggleTool('merge')
      await store.mergePicked()
      expect(store.notice?.message).toBe('Merged 2 documents: the originals stay open')
      expect(store.active?.name).toBe('Merge of 2 documents.pdf')
    } finally {
      setLocale('it')
    }
  })
})


/** A file on disk as the File System Access API hands it over, writes kept in `written`. */
function fakeHandle(name: string, pages = 3, permission: PermissionState = 'granted') {
  const handle = {
    kind: 'file' as const,
    name,
    permission,
    written: null as Uint8Array | null,
    async getFile() {
      return pdfFile(name, pages)
    },
    async createWritable() {
      let data: Uint8Array | null = null
      return {
        async write(chunk: Uint8Array) {
          data = chunk
        },
        async close() {
          handle.written = data
        },
        async abort() {},
      }
    },
    async queryPermission() {
      return handle.permission === 'granted' ? 'granted' : 'prompt'
    },
    async requestPermission() {
      return handle.permission
    },
    async isSameEntry(other: unknown) {
      return other === handle
    },
  }
  return handle
}

const asHandle = (handle: ReturnType<typeof fakeHandle>) =>
  handle as unknown as FileSystemFileHandle

describe('saving', () => {
  /** The browser has the File System Access API; the save picker answers with `picked`. */
  function withPickers(picked: () => ReturnType<typeof fakeHandle> | null) {
    const asked: string[] = []
    vi.stubGlobal('showOpenFilePicker', async () => [])
    vi.stubGlobal('showSaveFilePicker', async (options: { suggestedName: string }) => {
      asked.push(options.suggestedName)
      const handle = picked()
      if (!handle) throw new DOMException('cancelled', 'AbortError')
      return handle
    })
    return asked
  }

  it('saves to the file it was opened from, and is saved again', async () => {
    withPickers(() => null)
    const store = useEditorStore()
    const file = fakeHandle('contratto.pdf', 3)
    await store.openFiles([{ file: await file.getFile(), handle: asHandle(file) }])
    const doc = store.active!
    expect(doc.fileName).toBe('contratto.pdf')
    expect(doc.unsaved).toBe(false)
    expect(store.hasUnsavedDocuments).toBe(false)

    store.rotate(1, 90)
    expect(doc.unsaved).toBe(true)
    expect(store.hasUnsavedDocuments).toBe(true)

    await store.save()
    expect(file.written).toEqual(new Uint8Array([3]))
    expect(doc.unsaved).toBe(false)
    // Saving doesn't apply the edits: they're still pending.
    expect(doc.hasPendingChanges).toBe(true)
    expect(store.notice?.message).toBe('Salvato in «contratto.pdf»')

    // Back before the save: unsaved again, and saved once more forward.
    store.undo()
    expect(doc.unsaved).toBe(true)
    store.redo()
    expect(doc.unsaved).toBe(false)
  })

  it('a document the app made is unsaved, and saving it asks where', async () => {
    const target = fakeHandle('scelto.pdf')
    const asked = withPickers(() => target)
    const store = useEditorStore()
    await store.openFiles([pdfFile('relazione.pdf', 5)])
    store.selectPage(2, 'only')
    await store.extractSelected()
    store.notice?.action?.run()
    const extracted = store.active!
    expect(extracted.unsaved).toBe(true)
    expect(extracted.fileName).toBeNull()

    await store.save()
    expect(asked).toEqual(['relazione (estratto).pdf'])
    expect(target.written).not.toBeNull()
    expect(extracted.unsaved).toBe(false)
    expect(extracted.name).toBe('scelto.pdf')
    expect(extracted.fileName).toBe('scelto.pdf')

    // From now on "Salva" writes there without asking.
    store.rotate(1, 90)
    await store.save()
    expect(asked).toHaveLength(1)
  })

  it('a photo has no file to save to; a cancelled picker saves nothing', async () => {
    const asked = withPickers(() => null)
    const store = useEditorStore()
    const photo = fakeHandle('foto.jpg')
    const jpeg = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'foto.jpg')
    await store.openFiles([{ file: jpeg, handle: asHandle(photo) }])
    expect(store.active?.fileName).toBeNull()

    await store.save()
    expect(asked).toEqual(['foto.pdf'])
    expect(photo.written).toBeNull()
    expect(store.error).toBeNull()
  })

  it('without the API, saving downloads, and a download counts as saved', async () => {
    const store = useEditorStore()
    const clicks: string[] = []
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        clicks.push(this.download)
      })
    try {
      await store.openFiles([pdfFile('a.pdf', 2)])
      store.rotate(1, 90)
      await store.save()
      expect(clicks).toEqual(['a.pdf'])
      expect(store.active?.unsaved).toBe(false)

      store.rotate(1, 90)
      await store.saveAs()
      expect(clicks).toEqual(['a.pdf', 'a.pdf'])
    } finally {
      click.mockRestore()
    }
  })

  it('a file it may not write to: nothing written, a warning that offers "Salva come…"', async () => {
    const elsewhere = fakeHandle('copia.pdf')
    const asked = withPickers(() => elsewhere)
    const store = useEditorStore()
    const file = fakeHandle('bloccato.pdf', 3, 'denied')
    await store.openFiles([{ file: await file.getFile(), handle: asHandle(file) }])
    store.rotate(1, 90)

    await store.save()
    expect(file.written).toBeNull()
    expect(store.active?.unsaved).toBe(true)
    expect(store.notice).toMatchObject({
      message: 'Impossibile scrivere su «bloccato.pdf»: il file non è stato salvato',
      warning: true,
      action: { label: 'Salva come…' },
    })

    store.notice!.action!.run()
    await vi.waitFor(() => expect(elsewhere.written).not.toBeNull())
    expect(asked).toEqual(['bloccato.pdf'])
    expect(store.active?.name).toBe('copia.pdf')
  })

  it('a file already open is picked, not opened twice', async () => {
    withPickers(() => null)
    const store = useEditorStore()
    const a = fakeHandle('a.pdf', 2)
    const b = fakeHandle('b.pdf', 4)
    await store.openFiles([
      { file: await a.getFile(), handle: asHandle(a) },
      { file: await b.getFile(), handle: asHandle(b) },
    ])
    expect(store.active?.name).toBe('a.pdf')

    await store.openFiles([{ file: await b.getFile(), handle: asHandle(b) }])
    expect(store.documents.map((d) => d.name)).toEqual(['a.pdf', 'b.pdf'])
    expect(store.active?.name).toBe('b.pdf')
  })
})

describe('cropping', () => {
  it('crops pages to a box drawn in the viewer, undoably, and knows which are cropped', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 4)])
    const doc = store.active!
    await store.loadPageBoxes(doc.id)
    expect(Object.values(doc.pageBoxes!).every((box) => box.crop === null)).toBe(true)

    // The crop box opens on the first selected page.
    store.selectPage(3, 'only')
    store.startCropping()
    expect(store.viewerPageId).toBe(3)
    expect(store.cropping).toBe(true)
    store.closeViewer()
    expect(store.cropping).toBe(false)

    const rect = { x: 0.1, y: 0.2, width: 0.5, height: 0.6 }
    await store.cropPages([1, 3], rect)
    expect(store.notice?.message).toBe('Ritagliate 2 pagine')
    await vi.waitFor(() => expect(doc.pageBoxes![1]?.crop).toEqual(rect))
    expect(doc.pageBoxes![2]?.crop).toBeNull()
    expect(doc.history[doc.history.length - 1]?.current).toBe(true)

    store.undo()
    await vi.waitFor(() => expect(doc.pageBoxes![1]?.crop).toBeNull())
  })

  it('takes the white margins away from the selection or every page shown', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 4)])
    const doc = store.active!
    contentCrops.length = 0

    store.toggleDelete(4)
    await store.cropToContent({ paddingMm: 10, uniform: true })
    expect(store.notice?.message).toBe('Ritagliate 2 pagine')
    // Pages shown only; the margin in points.
    expect(contentCrops[0]?.pages).toEqual([1, 2, 3])
    expect(contentCrops[0]?.options).toEqual({ padding: expect.closeTo(28.35, 2), uniform: true })

    store.selectPage(3, 'only')
    await store.cropToContent({ paddingMm: 0, uniform: false })
    expect(contentCrops[1]?.pages).toEqual([3])
    expect(store.notice?.message).toBe('Nessun margine bianco da togliere')

    // Back to whole pages: the selection's, or every page shown.
    store.clearSelection()
    await store.loadPageBoxes(doc.id)
    await store.resetCrop()
    expect(store.notice?.message).toBe('2 pagine di nuovo intere')
  })
})

describe('text search', () => {
  /** Waits for the search the store runs after a pause in typing. */
  const settled = async (store: ReturnType<typeof useEditorStore>) => {
    await vi.waitFor(() => expect(store.search.progress).toBeNull(), { timeout: 2000 })
    await new Promise((resolve) => setTimeout(resolve, 250))
    await vi.waitFor(() => expect(store.search.progress).toBeNull())
  }

  it('finds the text, highlights it per page and steps through it in the viewer', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 4)])
    searches.length = 0

    store.openSearch()
    expect(store.search.open).toBe(true)
    store.setSearch({ query: 'pagina' })
    await settled(store)
    expect(store.search.matches.map((m) => m.page)).toEqual([1, 2, 3, 4])
    expect(store.search.current).toBe(-1)
    expect(Object.keys(store.searchHits)).toEqual(['1', '2', '3', '4'])
    expect(searches).toHaveLength(1) // typing waits for a pause

    // Each step opens the viewer on the match's page, round the end.
    store.stepSearch(1)
    expect([store.search.current, store.viewerPageId]).toEqual([0, 1])
    store.stepSearch(-1)
    expect([store.search.current, store.viewerPageId]).toEqual([3, 4])
    store.stepSearch(1)
    expect(store.search.current).toBe(0)

    // The first step after a new search starts from the page on show.
    store.openViewer(3)
    store.setSearch({ caseSensitive: true })
    await settled(store)
    expect(store.search.matches).toHaveLength(0) // "pagina" is "Pagina" in the text
    expect(searches[searches.length - 1]?.options).toMatchObject({ caseSensitive: true })
    store.setSearch({ query: 'Pagina' })
    await settled(store)
    store.stepSearch(1)
    expect(store.viewerPageId).toBe(3)
  })

  it('looks again when the document changes or another one is picked; closing clears it', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 3), pdfFile('b.pdf', 2)])
    store.openSearch()
    store.setSearch({ query: 'locazione' })
    await settled(store)
    expect(store.search.matches).toMatchObject([{ page: 2, match: 'locazione' }])
    store.stepSearch(1)

    searches.length = 0
    await store.addWatermark({ text: 'BOZZA' } as never)
    await settled(store)
    expect(searches).toHaveLength(1)
    // Still on the match it was showing.
    expect(store.search.current).toBe(0)

    store.select(store.documents[1]!.id)
    await settled(store)
    expect(searches).toHaveLength(2)
    expect(store.search.current).toBe(-1)

    store.closeSearch()
    expect(store.search.matches).toEqual([])
    expect(store.searchHits).toEqual({})
    expect(store.search.query).toBe('locazione') // kept for next time
  })
})

describe('redaction', () => {
  /** Waits for the search the store runs after a pause in typing. */
  const settled = async (store: ReturnType<typeof useEditorStore>) => {
    await vi.waitFor(() => expect(store.search.progress).toBeNull(), { timeout: 2000 })
    await new Promise((resolve) => setTimeout(resolve, 250))
    await vi.waitFor(() => expect(store.search.progress).toBeNull())
  }

  it('marks areas and every match of a search, undoably, then redacts them and looks again', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 3)])
    const doc = store.active!

    // A drawn area: pending, one undo step.
    store.addRedaction(1, { x: 0.1, y: 0.1, width: 0.2, height: 0.1 })
    expect(doc.redactions[1]).toMatchObject([{ page: 1, x: 0.1, width: 0.2 }])
    expect(doc.hasPendingChanges).toBe(true)
    store.undo()
    expect(doc.redactions[1]).toBeUndefined()
    store.redo()
    expect(doc.redactions[1]).toHaveLength(1)

    // Every match of a search: marked at once, and the tool opens.
    store.openSearch()
    store.setSearch({ query: 'locazione' })
    await settled(store)
    const query = { query: 'locazione', caseSensitive: false, wholeWord: false }
    store.markMatches(store.search.matches, query)
    expect(doc.redactions[2]).toHaveLength(1)
    expect(store.activeTool).toBe('redact')
    expect(store.notice?.message).toBe('Segnata 1 area da oscurare')

    store.removeRedaction(doc.redactions[1]![0]!.id)
    expect(doc.redactions[1]).toBeUndefined()

    // Redacted: the marks are gone, the text looked for again, nothing left.
    store.openViewer(2)
    await store.applyRedactions()
    expect(doc.redactions).toEqual({})
    expect(store.redactionResult).toMatchObject({
      documentId: doc.id,
      areas: 1,
      pages: 1,
      checks: [{ query: 'locazione', remaining: 0 }],
      report: { warnings: [{ page: 2, kind: 'type3' }] },
    })
    expect(store.redactionResult?.version).toBe(doc.baselineVersion)
    expect(store.viewerPageId).toBeNull()
    await settled(store)
    expect(store.search.matches).toHaveLength(0)

    // Undone: the text and the mark are back, the result is out of date.
    store.undo()
    expect(doc.redactions[2]).toHaveLength(1)
    expect(store.redactionResult?.version).not.toBe(doc.baselineVersion)
    await settled(store)
    expect(store.search.matches).toHaveLength(1)
  })

  it('opens the viewer to draw marks on the first selected page', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 3)])
    store.selectPage(3, 'only')
    store.startRedacting()
    expect(store.redacting).toBe(true)
    expect(store.viewerPageId).toBe(3)
  })
})

describe('comparing', () => {
  it('lines two documents up, finds where a changed pair differs on demand, steps through the differences', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 3), pdfFile('b.pdf', 4)])
    const [a, b] = store.documents
    expect(store.activeId).toBe(a!.id)

    await store.startCompare(b!.id)
    expect(store.compare).toMatchObject({ left: a!.id, right: b!.id, pending: false, current: -1 })
    expect(store.compare?.progress).toBeNull()
    expect(store.compare?.pairs?.map((pair) => pair.status)).toEqual([
      'same',
      'changed',
      'same',
      'added',
    ])

    // Only a changed pair has areas to find, once.
    await store.loadCompareDiff(0)
    expect(store.compare?.diffs[0]).toBeUndefined()
    await store.loadCompareDiff(1)
    expect(store.compare?.diffs[1]).toMatchObject({ boxes: [{ x: 0.1, y: 0.2 }], sizeChanged: false })

    // n / p: the pairs that aren't the same, round the end.
    store.stepCompare(1)
    expect(store.compare?.current).toBe(1)
    store.stepCompare(1)
    expect(store.compare?.current).toBe(3)
    store.stepCompare(1)
    expect(store.compare?.current).toBe(1)
    store.stepCompare(-1)
    expect(store.compare?.current).toBe(3)

    // Another document picked: the comparison ends.
    store.select(b!.id)
    await nextTick()
    expect(store.compare).toBeNull()
  })

  it('says pending edits are left out, compares again when one changes, ends when one closes', async () => {
    const store = useEditorStore()
    await store.openFiles([pdfFile('a.pdf', 3), pdfFile('b.pdf', 3)])
    const [a, b] = store.documents
    store.rotate(1, 90)
    comparisons.length = 0
    await store.startCompare(b!.id)
    expect(store.compare?.pending).toBe(true)
    expect(comparisons).toHaveLength(1)

    await store.addWatermark({ text: 'BOZZA' } as never)
    await vi.waitFor(() => expect(comparisons).toHaveLength(2))
    await vi.waitFor(() => expect(store.compare?.pairs).toHaveLength(3))

    store.close(b!.id)
    await nextTick()
    expect(store.compare).toBeNull()
    expect(store.activeId).toBe(a!.id)
  })
})

describe('forms', () => {
  it('reads the form of the document picked, fills it in as pending edits, undoably', async () => {
    const store = useEditorStore()
    await store.openFiles([formPdfFile('modulo.pdf', 2)])
    const doc = store.active!
    await vi.waitFor(() => expect(doc.form?.fields).toHaveLength(4))
    expect(doc.formWidgets[1]?.map((item) => `${item.name}#${item.index}`)).toEqual([
      'nome#0',
      'taglia#0',
      'taglia#1',
      'codice#0',
      'data#0',
    ])
    expect(doc.formWidgets[2]?.map((item) => item.name)).toEqual(['data'])
    expect(doc.canFillForm).toBe(true)

    await store.setFieldValue('nome', 'Mario')
    await vi.waitFor(() => expect(doc.pendingFields).toEqual(['nome']))
    expect(doc.form?.fields[0]?.value).toBe('Mario')
    expect(doc.hasPendingChanges).toBe(true)

    // A read-only field: the model refuses, the error is shown.
    await store.setFieldValue('codice', 'X')
    expect(store.error).toContain('sola lettura')
    store.dismissError()

    store.resetFieldValue('nome')
    await vi.waitFor(() => expect(doc.pendingFields).toEqual([]))
    store.undo()
    await vi.waitFor(() => expect(doc.form?.fields[0]?.value).toBe('Mario'))
  })

  it('empties every field, flattens the form, and opens the viewer on a field', async () => {
    const store = useEditorStore()
    await store.openFiles([formPdfFile('modulo.pdf', 2)])
    const doc = store.active!
    await vi.waitFor(() => expect(doc.form?.fields).toHaveLength(4))

    await store.setFieldValue('nome', 'Mario')
    await store.clearForm()
    await vi.waitFor(() => expect(doc.form?.fields.map((field) => field.value)).toEqual([null, null, 'ABC', null]))

    store.goToField('data', 1)
    expect(store.viewerPageId).toBe(2)
    expect(store.focusField).toMatchObject({ name: 'data', index: 1 })
    store.closeViewer()

    await store.flattenForm()
    expect(store.notice?.message).toBe('Modulo appiattito: 4 campi disegnati nelle pagine')
    await vi.waitFor(() => expect(doc.form?.fields).toEqual([]))
    expect(doc.formWidgets).toEqual({})
    store.undo()
    await vi.waitFor(() => expect(doc.form?.fields).toHaveLength(4))
  })
})
