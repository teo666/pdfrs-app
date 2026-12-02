import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Only the store's shape is looked at here: no document is ever opened, so
// the engine is a stand-in that does nothing.
vi.mock('pdfrs-editor', () => ({
  PdfEditor: class {},
  WrongPasswordError: class extends Error {},
  layoutText: () => ({ width: 1, height: 1 }),
}))
vi.mock('pdfrs-editor/operations', () => ({
  booklet_pdf: async () => new Uint8Array(),
  is_password_protected: async () => false,
  nup_pdf: async () => new Uint8Array(),
}))

import { useEditorStore } from '@/stores/editor'

/**
 * What the components read from the store: state, getters and refs. Written
 * out by hand, so that splitting the store into modules can't drop, add or
 * rename one without this test saying so.
 */
const STATE = [
  'active',
  'activeId',
  'activeTool',
  'compare',
  'cropping',
  'documents',
  'draggingPages',
  'error',
  'focusField',
  'focusedImage',
  'hasUnsavedDocuments',
  'highlightFields',
  'imageMargin',
  'imagePage',
  'images',
  'library',
  'lightenResult',
  'loading',
  'mergePicks',
  'notice',
  'pendingPlacement',
  'previewScale',
  'confirmingRedaction',
  'redacting',
  'redactionResult',
  'revealedPage',
  'search',
  'searchHits',
  'signatures',
  'thumbSize',
  'viewerPageId',
  'viewerZoom',
]

/** What the components call on the store. */
const ACTIONS = [
  'addImage',
  'addImageWatermark',
  'addPageLabels',
  'addRedaction',
  'applyRedactions',
  'addSignature',
  'addWatermark',
  'clearForm',
  'clearMergePicks',
  'clearSelection',
  'close',
  'closeSearch',
  'closeViewer',
  'commit',
  'cropPages',
  'cropToContent',
  'dismissError',
  'dismissNotice',
  'download',
  'downloadImage',
  'dropRestrictions',
  'editOutline',
  'extractSelected',
  'flattenForm',
  'focusImage',
  'goToField',
  'goToHistory',
  'imageThumbnail',
  'impose',
  'insertBlankPage',
  'duplicateSelected',
  'insertFiles',
  'lighten',
  'loadCompareDiff',
  'loadForm',
  'linkedCopies',
  'loadImages',
  'loadMetadata',
  'loadOutline',
  'loadPageBoxes',
  'loadPermissions',
  'markMatches',
  'mergePicked',
  'move',
  'moveImage',
  'moveMergePick',
  'movePages',
  'openFiles',
  'openSearch',
  'openViewer',
  'placeSignature',
  'placeSignatureFromPanel',
  'placeText',
  'placeTextFromPanel',
  'pageText',
  'previewSplit',
  'protect',
  'redo',
  'removeAnnotation',
  'removeImages',
  'removeRedaction',
  'removeSignature',
  'rename',
  'renderPageImage',
  'renderProgress',
  'replaceImage',
  'requestPreview',
  'resetCrop',
  'resetFieldValue',
  'resetRotation',
  'resetRotationSelected',
  'restoreImages',
  'revealPage',
  'rotate',
  'rotateSelected',
  'save',
  'saveAs',
  'select',
  'selectAll',
  'selectPage',
  'setFieldValue',
  'setMetadata',
  'setOnAllPages',
  'setSearch',
  'setOutlineOpen',
  'setPhotoPage',
  'split',
  'stopCompare',
  'startCompare',
  'startCropping',
  'startRedacting',
  'stepCompare',
  'stepSearch',
  'stepViewer',
  'takePendingPlacement',
  'toggleDelete',
  'toggleDeleteSelected',
  'toggleMergePick',
  'toggleTool',
  'transferPages',
  'undo',
  'unlock',
  'updateAnnotation',
  'updateText',
]

beforeEach(() => {
  setActivePinia(createPinia())
})

describe('editor store API', () => {
  it('exposes exactly the keys the components use', () => {
    const store = useEditorStore() as unknown as Record<string, unknown>
    // Pinia's own ($patch, $subscribe...) and internal (_p, _hmrPayload...) keys left out.
    const keys = Object.keys(store).filter((key) => !/^[$_]/.test(key))
    expect(keys.sort()).toEqual([...STATE, ...ACTIONS].sort())
  })

  it('keeps state as state and actions as functions', () => {
    const store = useEditorStore() as unknown as Record<string, unknown>
    const functions = Object.keys(store).filter(
      (key) => !/^[$_]/.test(key) && typeof store[key] === 'function',
    )
    expect(functions.sort()).toEqual([...ACTIONS].sort())
  })
})
