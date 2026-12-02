import { computed, markRaw, ref, shallowRef } from 'vue'
import {
  layoutText,
  type AnnotationId,
  type ImageAsset,
  type PageId,
  type TextContent,
} from 'pdfrs-editor'

import type {
  AnnotationBox,
  AnnotationView,
  DocumentInternals,
  DocumentState,
  EditorContext,
  PendingPlacement,
  Signature,
} from './types'

/**
 * The session's library of signatures and images, and what is placed on
 * the pages from it: pending annotations (signatures, images and text),
 * mirrored page by page by `syncAnnotations`. A tool hands one to the
 * viewer to place through `pendingPlacement`.
 */
export function createAnnotations(ctx: EditorContext) {
  const { internals, active, viewerPageId, edit } = ctx

  /** The session's signatures and images. Not persisted anywhere: they're personal data. */
  const library = shallowRef<Signature[]>([])
  const signatures = computed(() => library.value.filter((item) => item.kind === 'signature'))
  const images = computed(() => library.value.filter((item) => item.kind === 'image'))
  let nextSignatureId = 1

  /**
   * A signature waiting to be placed: set by the Firma tool, which opens
   * the viewer on the page; the viewer places it as soon as the page shows.
   */
  const pendingPlacement = ref<PendingPlacement | null>(null)

  function syncAnnotations(state: DocumentState, inner: DocumentInternals) {
    const byPage = new Map<PageId, AnnotationView[]>()
    for (const annotation of inner.doc.annotations()) {
      let view: AnnotationView
      if (annotation.text) {
        const layout = layoutText(annotation.text.text, annotation.text)
        view = { ...annotation, url: '', aspect: layout.height / layout.width, kind: 'text' }
      } else {
        const signature =
          annotation.asset === null ? undefined : inner.signatureByAsset.get(annotation.asset)
        view = {
          ...annotation,
          url: signature?.url ?? '',
          aspect: signature?.aspect ?? 1,
          kind: signature?.kind ?? 'signature',
        }
      }
      byPage.set(annotation.page, [...(byPage.get(annotation.page) ?? []), view])
    }
    const current = state.annotations
    for (const key of Object.keys(current)) {
      if (!byPage.has(Number(key))) delete current[Number(key)]
    }
    for (const [page, views] of byPage) {
      if (JSON.stringify(current[page]) !== JSON.stringify(views)) current[page] = views
    }
  }

  function addToLibrary(kind: Signature['kind'], image: ImageAsset, url: string, name: string) {
    const item: Signature = markRaw({
      id: nextSignatureId++,
      kind,
      name,
      url,
      aspect: image.height / image.width,
      image,
    })
    library.value = [...library.value, item]
    return item
  }

  const addSignature = (image: ImageAsset, url: string, name: string) =>
    addToLibrary('signature', image, url, name)
  const addImage = (image: ImageAsset, url: string, name: string) =>
    addToLibrary('image', image, url, name)

  /** Takes a signature or image out of the library; copies already placed on pages stay. */
  function removeSignature(id: number) {
    library.value = library.value.filter((item) => item.id !== id)
  }

  /** Places a library signature on a page of the active document; returns the new annotation's id. */
  function placeSignature(
    page: PageId,
    signatureId: number,
    box: Pick<AnnotationBox, 'x' | 'y' | 'width'> & { rotation?: number; height?: number | null },
  ): AnnotationId | null {
    const signature = library.value.find((s) => s.id === signatureId)
    const state = active.value
    const inner = state ? internals.get(state.id) : undefined
    if (!signature || !inner) return null
    let id: AnnotationId | null = null
    edit((doc) => {
      let asset = inner.assetBySignature.get(signature.id)
      if (asset === undefined) {
        asset = doc.addAsset(signature.image, signature.kind === 'image' ? 'immagine' : 'firma')
        inner.assetBySignature.set(signature.id, asset)
        inner.signatureByAsset.set(asset, signature)
      }
      id = doc.addAnnotation({ page, asset, ...box })
    })
    return id
  }

  const updateAnnotation = (id: AnnotationId, box: Partial<AnnotationBox>) =>
    edit((doc) => doc.updateAnnotation(id, box))
  const removeAnnotation = (id: AnnotationId) => edit((doc) => doc.removeAnnotation(id))

  /**
   * "Uguale su tutte le pagine": on, the signature is copied to every page
   * and the copies are edited together; off on one page, that copy is
   * edited on its own there while the others stay linked.
   */
  function setOnAllPages(id: AnnotationId, on: boolean) {
    edit((doc) => (on ? doc.applyAnnotationToAllPages(id) : doc.detachAnnotation(id)))
  }

  /** How many linked copies a group has in the active document. */
  function linkedCopies(group: number | null): number {
    if (group === null || !active.value) return 0
    return Object.values(active.value.annotations)
      .flat()
      .filter((a) => a.group === group && a.linked).length
  }

  /**
   * Starts placing a library signature: opens the viewer on the first
   * selected page (or the first page), where it's put and can be dragged.
   */
  function placeSignatureFromPanel(signatureId: number) {
    const state = active.value
    if (!state || state.pages.length === 0) return
    const target = state.pages.find((p) => state.selection.has(p.id)) ?? state.pages[0]!
    pendingPlacement.value = { kind: 'library', id: signatureId }
    viewerPageId.value = target.id
  }

  /** Like placeSignatureFromPanel, for text: `sizePt` is the font size it should come out at. */
  function placeTextFromPanel(content: TextContent, sizePt: number) {
    const state = active.value
    if (!state || state.pages.length === 0) return
    const target = state.pages.find((p) => state.selection.has(p.id)) ?? state.pages[0]!
    pendingPlacement.value = { kind: 'text', content: { ...content }, sizePt }
    viewerPageId.value = target.id
  }

  function takePendingPlacement(): PendingPlacement | null {
    const placement = pendingPlacement.value
    pendingPlacement.value = null
    return placement
  }

  /** Places text on a page of the active document; returns the new annotation's id. */
  function placeText(
    page: PageId,
    content: TextContent,
    box: Pick<AnnotationBox, 'x' | 'y' | 'width'>,
  ): AnnotationId | null {
    let id: AnnotationId | null = null
    edit((doc) => {
      id = doc.addTextAnnotation({ page, text: content, ...box })
    })
    return id
  }

  /** Changes a text annotation's text or style (and its box, so the font size can stay the same). */
  const updateText = (id: AnnotationId, content: TextContent, box: Partial<AnnotationBox> = {}) =>
    edit((doc) => doc.updateAnnotation(id, { ...box, text: { ...content } }))

  return {
    library,
    signatures,
    images,
    pendingPlacement,
    syncAnnotations,
    addSignature,
    addImage,
    removeSignature,
    placeSignature,
    updateAnnotation,
    removeAnnotation,
    setOnAllPages,
    linkedCopies,
    placeSignatureFromPanel,
    placeTextFromPanel,
    takePendingPlacement,
    placeText,
    updateText,
  }
}
