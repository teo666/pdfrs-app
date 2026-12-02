/**
 * Opening and saving files in place, through the File System Access API
 * (Chromium): a file opened from its picker, dropped or opened with the
 * installed app comes with a handle, and saving writes back to it. Where the
 * API is missing (Firefox, Safari) the app opens with an `<input>` and saves
 * by downloading, as before.
 */

/** A file the user opened, and where it is on disk when the browser says so. */
export interface OpenedFile {
  file: File
  handle?: FileSystemFileHandle
}

/** The files the app opens: PDFs and JPEGs. */
const OPEN_TYPES: FilePickerAcceptType[] = [
  {
    description: 'PDF, JPEG',
    accept: { 'application/pdf': ['.pdf'], 'image/jpeg': ['.jpg', '.jpeg'] },
  },
]

const SAVE_TYPES: FilePickerAcceptType[] = [
  { description: 'PDF', accept: { 'application/pdf': ['.pdf'] } },
]

/** The browser can write to a file the user picks: "Salva" and "Salva come…" instead of "Scarica". */
export function canSaveToFiles(): boolean {
  return typeof window !== 'undefined' && typeof window.showSaveFilePicker === 'function'
}

/** The browser's picker gives handles to the files it opens. */
export function canOpenHandles(): boolean {
  return typeof window !== 'undefined' && typeof window.showOpenFilePicker === 'function'
}

const isAbort = (err: unknown) => err instanceof DOMException && err.name === 'AbortError'

/** Opens the browser's picker for PDFs and JPEGs; resolves with them and their handles (empty if cancelled). */
export async function pickOpenHandles(): Promise<OpenedFile[]> {
  let handles: FileSystemFileHandle[]
  try {
    handles = await window.showOpenFilePicker!({ multiple: true, types: OPEN_TYPES })
  } catch (err) {
    if (isAbort(err)) return []
    throw err
  }
  return Promise.all(handles.map(async (handle) => ({ file: await handle.getFile(), handle })))
}

/**
 * Asks where to save a PDF, suggesting `suggestedName` (next to `startIn`,
 * the file it came from, when there is one). Null if cancelled.
 */
export async function pickSaveHandle(
  suggestedName: string,
  startIn?: FileSystemHandle,
): Promise<FileSystemFileHandle | null> {
  try {
    return await window.showSaveFilePicker!({
      suggestedName,
      types: SAVE_TYPES,
      ...(startIn ? { startIn } : {}),
    })
  } catch (err) {
    if (isAbort(err)) return null
    throw err
  }
}

/**
 * Whether the app may write to `handle`: asked first, then requested -
 * which wants a recent user gesture, so call it before anything slow. A
 * request that fails (no gesture, a dismissed prompt) counts as denied.
 */
export async function ensureWritable(handle: FileSystemFileHandle): Promise<'granted' | 'denied'> {
  const descriptor = { mode: 'readwrite' } as const
  try {
    if (!handle.queryPermission) return 'granted'
    if ((await handle.queryPermission(descriptor)) === 'granted') return 'granted'
    if (!handle.requestPermission) return 'denied'
    return (await handle.requestPermission(descriptor)) === 'granted' ? 'granted' : 'denied'
  } catch {
    return 'denied'
  }
}

/**
 * Writes `bytes` to the file. The browser writes into a temporary file and
 * puts it in place only on `close()`: a failure leaves the old file whole.
 */
export async function writeHandle(handle: FileSystemFileHandle, bytes: Uint8Array): Promise<void> {
  const writable = await handle.createWritable()
  try {
    await writable.write(bytes as Uint8Array<ArrayBuffer>)
    await writable.close()
  } catch (err) {
    await writable.abort().catch(() => {})
    throw err
  }
}

/**
 * The files of a drop, with their handles where the browser gives them.
 * Must be called during the `drop` event itself: the items are only
 * readable then, so every handle is asked for before the first `await`.
 */
export async function handlesFromDrop(dataTransfer: DataTransfer): Promise<OpenedFile[]> {
  const items = Array.from(dataTransfer.items ?? []).filter((item) => item.kind === 'file')
  if (items.length === 0 || typeof items[0]?.getAsFileSystemHandle !== 'function') {
    return Array.from(dataTransfer.files).map((file) => ({ file }))
  }
  const pending = items.map((item) => ({
    file: item.getAsFile(),
    handle: item.getAsFileSystemHandle!().catch(() => null),
  }))
  const opened: OpenedFile[] = []
  for (const { file, handle } of pending) {
    const found = await handle
    if (found?.kind === 'file') {
      const fileHandle = found as FileSystemFileHandle
      opened.push({ file: file ?? (await fileHandle.getFile()), handle: fileHandle })
    } else if (file) {
      opened.push({ file })
    }
  }
  return opened
}

/** The handles an installed app was opened with ("Apri con"), as files. */
export async function filesFromLaunch(handles: readonly FileSystemHandle[]): Promise<OpenedFile[]> {
  const files = handles.filter((handle): handle is FileSystemFileHandle => handle.kind === 'file')
  return Promise.all(files.map(async (handle) => ({ file: await handle.getFile(), handle })))
}
