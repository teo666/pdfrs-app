import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  canSaveToFiles,
  ensureWritable,
  filesFromLaunch,
  handlesFromDrop,
  pickOpenHandles,
  pickSaveHandle,
  writeHandle,
} from '@/lib/fileAccess'

/** A file handle whose permission answers are `query` then `request` (or throws). */
function handle(
  name: string,
  { query = 'granted', request = 'granted' }: { query?: string; request?: string | Error } = {},
) {
  const calls: string[] = []
  return {
    kind: 'file',
    name,
    calls,
    async getFile() {
      return new File([new Uint8Array([1])], name)
    },
    async queryPermission() {
      calls.push('query')
      return query
    },
    async requestPermission() {
      calls.push('request')
      if (request instanceof Error) throw request
      return request
    },
  } as unknown as FileSystemFileHandle & { calls: string[] }
}

const abort = () => new DOMException('The user aborted a request.', 'AbortError')

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('ensureWritable', () => {
  it('is granted at once when it already is', async () => {
    const file = handle('a.pdf')
    expect(await ensureWritable(file)).toBe('granted')
    expect(file.calls).toEqual(['query'])
  })

  it('asks when it has to, and takes the answer', async () => {
    const yes = handle('a.pdf', { query: 'prompt', request: 'granted' })
    expect(await ensureWritable(yes)).toBe('granted')
    expect(yes.calls).toEqual(['query', 'request'])
    expect(await ensureWritable(handle('b.pdf', { query: 'prompt', request: 'denied' }))).toBe(
      'denied',
    )
  })

  it('counts a request that fails (no user gesture) as denied', async () => {
    const file = handle('a.pdf', {
      query: 'prompt',
      request: new DOMException('', 'SecurityError'),
    })
    expect(await ensureWritable(file)).toBe('denied')
  })
})

describe('pickers', () => {
  it('only offers saving where the browser can write files', () => {
    expect(canSaveToFiles()).toBe(false)
    vi.stubGlobal('showSaveFilePicker', async () => handle('a.pdf'))
    expect(canSaveToFiles()).toBe(true)
  })

  it('opens files with their handles, or nothing when cancelled', async () => {
    vi.stubGlobal('showOpenFilePicker', async () => [handle('a.pdf'), handle('b.jpg')])
    const opened = await pickOpenHandles()
    expect(opened.map(({ file, handle }) => [file.name, handle?.name])).toEqual([
      ['a.pdf', 'a.pdf'],
      ['b.jpg', 'b.jpg'],
    ])
    vi.stubGlobal('showOpenFilePicker', async () => Promise.reject(abort()))
    expect(await pickOpenHandles()).toEqual([])
  })

  it('suggests a name and a folder for saving; cancelling is null, other failures throw', async () => {
    const seen: unknown[] = []
    const target = handle('nuovo.pdf')
    vi.stubGlobal('showSaveFilePicker', async (options: unknown) => (seen.push(options), target))
    const from = handle('vecchio.pdf')
    expect(await pickSaveHandle('vecchio.pdf', from)).toBe(target)
    expect(seen[0]).toMatchObject({ suggestedName: 'vecchio.pdf', startIn: from })

    vi.stubGlobal('showSaveFilePicker', async () => Promise.reject(abort()))
    expect(await pickSaveHandle('x.pdf')).toBeNull()
    vi.stubGlobal('showSaveFilePicker', async () =>
      Promise.reject(new DOMException('no gesture', 'SecurityError')),
    )
    await expect(pickSaveHandle('x.pdf')).rejects.toThrow('no gesture')
  })
})

describe('writeHandle', () => {
  it('writes and closes; a failed write is aborted, the old file left whole', async () => {
    const steps: string[] = []
    const writable = (fail: boolean) => ({
      async write() {
        steps.push('write')
        if (fail) throw new Error('disco pieno')
      },
      async close() {
        steps.push('close')
      },
      async abort() {
        steps.push('abort')
      },
    })
    const ok = { createWritable: async () => writable(false) } as unknown as FileSystemFileHandle
    await writeHandle(ok, new Uint8Array([1]))
    expect(steps).toEqual(['write', 'close'])

    steps.length = 0
    const full = { createWritable: async () => writable(true) } as unknown as FileSystemFileHandle
    await expect(writeHandle(full, new Uint8Array([1]))).rejects.toThrow('disco pieno')
    expect(steps).toEqual(['write', 'abort'])
  })
})

describe('handlesFromDrop', () => {
  const file = (name: string) => new File([new Uint8Array([1])], name)

  it('takes the handles the browser gives, asked for during the drop', async () => {
    let asked = 0
    const items = [file('a.pdf'), file('b.pdf')].map((f) => ({
      kind: 'file',
      getAsFile: () => f,
      getAsFileSystemHandle: () => (asked++, Promise.resolve(handle(f.name))),
    }))
    const transfer = { items, files: [] } as unknown as DataTransfer
    const pending = handlesFromDrop(transfer)
    // Every handle asked for before anything is awaited.
    expect(asked).toBe(2)
    const opened = await pending
    expect(opened.map(({ file, handle }) => [file.name, handle?.name])).toEqual([
      ['a.pdf', 'a.pdf'],
      ['b.pdf', 'b.pdf'],
    ])
  })

  it('falls back to the plain files without the API, or for a folder', async () => {
    const plain = { items: [{ kind: 'file' }], files: [file('a.pdf')] } as unknown as DataTransfer
    expect((await handlesFromDrop(plain)).map(({ file, handle }) => [file.name, handle])).toEqual([
      ['a.pdf', undefined],
    ])

    const folder = {
      items: [
        {
          kind: 'file',
          getAsFile: () => file('c.pdf'),
          getAsFileSystemHandle: async () => ({ kind: 'directory', name: 'c.pdf' }),
        },
      ],
      files: [],
    } as unknown as DataTransfer
    expect((await handlesFromDrop(folder)).map(({ file, handle }) => [file.name, handle])).toEqual([
      ['c.pdf', undefined],
    ])
  })
})

describe('filesFromLaunch', () => {
  it('reads the files the app was launched with, skipping folders', async () => {
    const opened = await filesFromLaunch([
      handle('a.pdf'),
      { kind: 'directory', name: 'cartella' } as FileSystemHandle,
    ])
    expect(opened.map(({ file }) => file.name)).toEqual(['a.pdf'])
  })
})
