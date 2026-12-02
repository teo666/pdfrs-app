import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

// The "core" wasm build from the sibling pdfrs repo, the same one the app
// uses through pdfrs-editor. Run directly in Node here, only to build a big
// test document without committing a large fixture.
const pkg = new URL('../../pdfrs/pkg-npm/core/', import.meta.url)

/** A PDF of `copies` × 30 pages, by merging the 30-page fixture with itself. */
export async function bigPdf(copies: number): Promise<Buffer> {
  const wasm = await import(new URL('pdfrs.js', pkg).href)
  await wasm.default({ module_or_path: await readFile(fileURLToPath(new URL('pdfrs_bg.wasm', pkg))) })
  const source = await readFile(fileURLToPath(new URL('./fixtures/many_pages.pdf', import.meta.url)))
  const merged: Uint8Array = await wasm.merge_pdfs(
    Array.from({ length: copies }, () => new Uint8Array(source)),
  )
  return Buffer.from(merged)
}

/** The 10-page fixture with an outline: a few entries, one branch starting closed. */
export async function outlinedPdf(): Promise<Buffer> {
  const wasm = await import(new URL('pdfrs.js', pkg).href)
  await wasm.default({ module_or_path: await readFile(fileURLToPath(new URL('pdfrs_bg.wasm', pkg))) })
  const source = await readFile(fileURLToPath(new URL('./fixtures/ten_pages.pdf', import.meta.url)))
  const outlined: Uint8Array = await wasm.write_outline(new Uint8Array(source), [
    { title: 'Introduzione', level: 1, page: 1, open: true },
    { title: 'Capitolo 1', level: 1, page: 2, open: true },
    { title: 'Il dettaglio', level: 2, page: 3, open: true },
    { title: 'Capitolo 2', level: 1, page: 6, open: false },
    { title: 'Appendice nascosta', level: 2, page: 9, open: true },
  ])
  return Buffer.from(outlined)
}

/** Where the images of a PDF are drawn (`list_images`), read with the same wasm. */
export async function imagePlacements(
  bytes: Uint8Array,
): Promise<{ id: string; x: number; y: number; width: number; height: number; rotation: number }[]> {
  const wasm = await import(new URL('pdfrs.js', pkg).href)
  await wasm.default({ module_or_path: await readFile(fileURLToPath(new URL('pdfrs_bg.wasm', pkg))) })
  return (await wasm.list_images(new Uint8Array(bytes))).placements
}

/** The 4-page fixture with restrictions (no printing) and no password to open it. */
export async function restrictedPdf(): Promise<Buffer> {
  const wasm = await import(new URL('pdfrs.js', pkg).href)
  await wasm.default({ module_or_path: await readFile(fileURLToPath(new URL('pdfrs_bg.wasm', pkg))) })
  const source = await readFile(fileURLToPath(new URL('./fixtures/four_pages.pdf', import.meta.url)))
  return Buffer.from(await wasm.encrypt_pdf(new Uint8Array(source), 'padrone', '', { permissions: { print: false } }))
}

/** What a PDF allows (`read_permissions`): null when it isn't encrypted. */
export async function permissionsOf(bytes: Uint8Array): Promise<{ print: boolean } | null> {
  const wasm = await import(new URL('pdfrs.js', pkg).href)
  await wasm.default({ module_or_path: await readFile(fileURLToPath(new URL('pdfrs_bg.wasm', pkg))) })
  return wasm.read_permissions(new Uint8Array(bytes))
}

/** The 10-page fixture with a different line of text on each page (page 5 with accents). */
export async function labelledPdf(): Promise<Buffer> {
  const wasm = await import(new URL('pdfrs.js', pkg).href)
  await wasm.default({ module_or_path: await readFile(fileURLToPath(new URL('pdfrs_bg.wasm', pkg))) })
  const source = await readFile(fileURLToPath(new URL('./fixtures/ten_pages.pdf', import.meta.url)))
  const texts = [
    'Indice generale',
    'Contratto di locazione',
    'Clausole della locazione',
    'Allegato tecnico',
    'Città e caffè',
  ]
  const items = Array.from({ length: 10 }, (_, i) => ({ page: i + 1, text: texts[i] ?? `Foglio ${i + 1}` }))
  return Buffer.from(
    await wasm.page_labels_pdf(new Uint8Array(source), { items, position: 'top-left', size: 18 }),
  )
}
