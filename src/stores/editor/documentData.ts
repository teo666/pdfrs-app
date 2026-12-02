import { ref } from 'vue'
import type { DocumentId, ImageBox, MetadataPatch, PageId, PdfDocument } from 'pdfrs-editor'

import { t } from '@/i18n'
import { downloadBytes } from '@/lib/files'
import { replacementBytes } from '@/lib/images'

import type { EditorContext, PlacementView } from './types'

/**
 * What the store reads out of a document's file, on demand and then kept
 * current through every edit: the outline, the restrictions, the images
 * already in it (with their edits) and the properties.
 */
export function createDocumentData(ctx: EditorContext) {
  const { internals, active, activeId, api, stateOf, report, notify, edit, runBusy } = ctx

  // --- Outline ------------------------------------------------------------------

  async function refreshOutline(id: DocumentId) {
    const state = stateOf(id)
    const inner = internals.get(id)
    if (!state || !inner || state.locked) return
    try {
      const outline = await inner.doc.getOutline()
      if (JSON.stringify(outline) !== JSON.stringify(state.outline)) state.outline = outline
    } catch (err) {
      report(err)
    }
  }

  /** Makes the restrictions of a document's file available (`permissions`), reading them the first time. */
  async function loadPermissions(id: DocumentId) {
    if (stateOf(id)?.permissions === undefined) await refreshPermissions(id)
  }

  async function refreshPermissions(id: DocumentId) {
    const state = stateOf(id)
    const inner = internals.get(id)
    if (!state || !inner) return
    try {
      const restrictions = await inner.doc.getRestrictions()
      state.permissions = restrictions?.permissions ?? null
      state.restrictionsKept = restrictions?.kept ?? false
    } catch (err) {
      report(err)
    }
  }

  /** The active document lets its restrictions go: from the next Applica modifiche or download, written without them. Undoable. */
  const dropRestrictions = () => runBusy((doc) => doc.dropRestrictions())

  /**
   * Edits the active document's outline (see `PdfDocument.addOutlineEntry`
   * and the others): one undoable pending step, like the page edits.
   * Resolves to what the edit returns.
   */
  async function editOutline<T>(fn: (doc: PdfDocument) => Promise<T>): Promise<T | undefined> {
    const id = activeId.value
    let result: T | undefined
    await runBusy(async (doc) => {
      result = await fn(doc)
    })
    // Read again now, so the caller finds the outline as edited.
    if (id !== null) await refreshOutline(id)
    return result
  }

  /** Opens or closes an outline branch: kept, and written with the next Applica modifiche, but not an edit of its own. */
  async function setOutlineOpen(index: number, open: boolean) {
    const state = active.value
    const inner = state ? internals.get(state.id) : undefined
    if (!state || !inner) return
    try {
      await inner.doc.setOutlineOpen(index, open)
    } catch (err) {
      report(err)
    }
    await refreshOutline(state.id)
  }

  /** Makes a document's outline available (`outline`), reading it the first time. */
  async function loadOutline(id: DocumentId) {
    if (stateOf(id)?.outline === null) await refreshOutline(id)
  }

  // --- Images already in the document ---------------------------------------

  /** Reads where the document's images are and which are waiting to be removed. */
  async function refreshImages(id: DocumentId) {
    const state = stateOf(id)
    const inner = internals.get(id)
    if (!state || !inner || state.locked) return
    try {
      const { images, placements } = await inner.doc.getImages()
      const removed = inner.doc.pendingImageRemovals()
      const byPage = new Map<PageId, PlacementView[]>()
      for (const placement of placements) {
        const view = { ...placement, removed: removed.has(placement.id) }
        byPage.set(placement.page, [...(byPage.get(placement.page) ?? []), view])
      }
      state.images = images.map((image) => {
        const own = placements.filter((p) => p.image === image.key)
        return {
          ...image,
          pages: [...new Set(own.map((p) => p.page))].sort((a, b) => a - b),
          placements: [...new Set(own.map((p) => p.id))],
          removed: own.length > 0 && own.every((p) => removed.has(p.id)),
        }
      })
      const current = state.imagePlacements
      for (const key of Object.keys(current)) {
        if (!byPage.has(Number(key))) delete current[Number(key)]
      }
      for (const [page, views] of byPage) {
        if (JSON.stringify(current[page]) !== JSON.stringify(views)) current[page] = views
      }
    } catch (err) {
      report(err)
    }
  }

  /** Makes a document's images available (`images`, `imagePlacements`), finding them the first time. */
  async function loadImages(id: DocumentId) {
    if (stateOf(id)?.images === null) await refreshImages(id)
  }

  /** Takes these image draws away from the active document: a pending edit, one undo step. */
  const removeImages = (ids: string[]) => edit((doc) => doc.removeImages(ids))
  /** Puts back image draws taken away and not applied yet. */
  const restoreImages = (ids: string[]) => edit((doc) => doc.restoreImages(ids))

  /**
   * Moves and resizes an image already in the active document: the draw
   * `placement` to `box` (fractions of the page shown). Applied at once,
   * one undo step; the placement keeps its id.
   */
  const moveImage = (placement: string, box: ImageBox, rotation = 0) =>
    runBusy((doc) => doc.moveImage(placement, box, rotation))

  /**
   * Puts the picture `file` in the place of the active document's image
   * `key`, wherever it's drawn; one of other proportions fits inside the old
   * box. Applied at once, one undo step.
   */
  const replaceImage = (key: string, file: File) =>
    runBusy(async (doc) => {
      const pages = imageOf(key)?.pages.length ?? 1
      await doc.replaceImage(key, await replacementBytes(file))
      notify(t('store.notices.imageReplaced', pages))
    })

  /** The active document's image, by key. */
  const imageOf = (key: string) => active.value?.images?.find((image) => image.key === key)

  /** Downloads an image of the active document as a file: the JPEG as stored, or a PNG. */
  async function downloadImage(key: string) {
    const state = active.value
    const inner = state ? internals.get(state.id) : undefined
    if (!state || !inner) return
    try {
      const image = await inner.doc.extractImage(key)
      const number = (state.images?.findIndex((item) => item.key === key) ?? 0) + 1
      const extension = image.mime === 'image/jpeg' ? 'jpg' : 'png'
      const base = state.name.replace(/\.(pdf|jpe?g)$/i, '')
      downloadBytes(image.bytes, t('store.names.image', { base, n: number, extension }), image.mime)
    } catch (err) {
      report(err)
    }
  }

  /** Longest side of the images' thumbnails, in pixels. */
  const THUMBNAIL_SIZE = 192

  /** A small picture of one of the active document's images, made once. */
  function imageThumbnail(key: string): Promise<string> {
    const state = active.value
    const inner = state ? internals.get(state.id) : undefined
    if (!inner) return Promise.reject(new Error(t('store.errors.noDocument')))
    let url = inner.thumbnails.get(key)
    if (!url) {
      url = inner.doc.extractImage(key, THUMBNAIL_SIZE).then((image) => {
        const made = URL.createObjectURL(
          new Blob([image.bytes as Uint8Array<ArrayBuffer>], { type: image.mime }),
        )
        inner.urls.add(made)
        return made
      })
      // A failed one is tried again next time.
      url.catch(() => inner.thumbnails.delete(key))
      inner.thumbnails.set(key, url)
    }
    return url
  }

  /** An image the viewer should show selected when it opens on its page. */
  const focusedImage = ref<string | null>(null)

  /** Opens the viewer on the first page drawing the image, with the image selected. */
  function focusImage(key: string) {
    const page = imageOf(key)?.pages[0]
    if (page === undefined) return
    focusedImage.value = key
    api.openViewer(page)
  }

  /** Reads the document's properties as they'd be written (pending edits included). */
  async function refreshMetadata(id: DocumentId) {
    const state = stateOf(id)
    const inner = internals.get(id)
    if (!state || !inner || state.locked) return
    try {
      const metadata = await inner.doc.getMetadata()
      state.metadata = metadata
      state.pendingMetadata = [...inner.doc.pendingMetadataFields()]
    } catch (err) {
      report(err)
    }
  }

  // --- Page boxes (crops) -------------------------------------------------------

  /** Reads each page's size and cropped part. */
  async function refreshPageBoxes(id: DocumentId) {
    const state = stateOf(id)
    const inner = internals.get(id)
    if (!state || !inner || state.locked) return
    try {
      const boxes = Object.fromEntries(await inner.doc.getPageBoxes())
      if (JSON.stringify(boxes) !== JSON.stringify(state.pageBoxes)) state.pageBoxes = boxes
    } catch (err) {
      report(err)
    }
  }

  /** Makes a document's page boxes available (`pageBoxes`), reading them the first time. */
  async function loadPageBoxes(id: DocumentId) {
    if (stateOf(id)?.pageBoxes === null) await refreshPageBoxes(id)
  }

  /** Makes a document's properties available (`metadata`), reading them the first time. */
  async function loadMetadata(id: DocumentId) {
    if (stateOf(id)?.metadata === null) await refreshMetadata(id)
  }

  /**
   * Edits the active document's properties: a string sets a field, null
   * removes it, a field left out stays as it is. A pending edit like the
   * others - one undoable step, written by Applica modifiche or Scarica.
   */
  async function setMetadata(patch: MetadataPatch) {
    const id = activeId.value
    if (id === null) return
    await runBusy((doc) => doc.setMetadata(patch))
    await refreshMetadata(id)
  }

  return {
    refreshOutline,
    refreshPermissions,
    refreshPageBoxes,
    loadPageBoxes,
    refreshImages,
    refreshMetadata,
    loadOutline,
    editOutline,
    setOutlineOpen,
    loadPermissions,
    dropRestrictions,
    loadImages,
    removeImages,
    restoreImages,
    moveImage,
    replaceImage,
    downloadImage,
    imageThumbnail,
    focusedImage,
    focusImage,
    loadMetadata,
    setMetadata,
  }
}
