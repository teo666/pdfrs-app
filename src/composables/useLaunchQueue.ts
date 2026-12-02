import { filesFromLaunch, type OpenedFile } from '@/lib/fileAccess'

/**
 * Opens the files the installed app was launched with: "Apri con → pdfrs"
 * from the Finder or the Explorer (the manifest's `file_handlers`). With
 * `launch_handler` set to focus an open window, a file opened later lands
 * here too, in the window already open. Nothing happens where the browser
 * has no launch queue.
 */
export function useLaunchQueue(onFiles: (files: OpenedFile[]) => void) {
  window.launchQueue?.setConsumer((params) => {
    if (!params.files?.length) return
    void filesFromLaunch(params.files).then((files) => {
      if (files.length > 0) onFiles(files)
    })
  })
}
