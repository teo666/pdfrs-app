import { test as base } from '@playwright/test'

export { expect, type BrowserContext, type Locator, type Page } from '@playwright/test'

/**
 * Playwright's `test`, with the File System Access pickers taken away by
 * default: Playwright can't drive the native "open" and "save" dialogs, so
 * the tests open files through the `<input>` (the `filechooser` event) and
 * save by downloading, as in Firefox and Safari. A test that wants the API
 * sets `test.use({ fileSystemAccess: true })` and puts a fake file system
 * in the page (see save.spec.ts).
 */
export const test = base.extend<{ fileSystemAccess: boolean }>({
  fileSystemAccess: [false, { option: true }],
  page: async ({ page, fileSystemAccess }, use) => {
    if (!fileSystemAccess) await page.addInitScript(removeFilePickers)
    await use(page)
  },
})

/** Runs in the page, before the app: no pickers, so the app falls back to `<input>` and downloads. */
export function removeFilePickers() {
  for (const name of ['showOpenFilePicker', 'showSaveFilePicker'] as const) {
    delete (window as unknown as Record<string, unknown>)[name]
    delete (Window.prototype as unknown as Record<string, unknown>)[name]
  }
}
