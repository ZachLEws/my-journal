import { _electron as electron, chromium } from '@playwright/test'
import { spawn } from 'node:child_process'
import { rmSync } from 'node:fs'

/** Set RUST_APP to the path of the built Rust program to run the interface tests against it. */
export const RUST_APP = process.env.RUST_APP

/** The Electron app, or the Rust one driven through its web view, behind the same few methods. */
export async function launchApp(data: string): Promise<any> {
  const env = { ...process.env, JOURNAL_DATA_DIR: data }
  if (!RUST_APP) return electron.launch({ args: ['.'], env })

  const port = 9333
  const child = spawn(RUST_APP, [], { env: { ...env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}` } })
  const gone = new Promise((done) => child.once('exit', done))
  let browser
  for (let i = 0; !browser; i++) {
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`).catch(async (error) => {
      if (i > 100) throw error
      await new Promise((done) => setTimeout(done, 100))
      return undefined
    })
  }
  const context = browser.contexts()[0]
  const page = context.pages()[0] ?? (await context.waitForEvent('page'))
  return {
    firstWindow: async () => page,
    async close() {
      // Closing through the app's own button, so that it saves where its window was.
      await page.evaluate(() => (window as any).shell.send('close')).catch(() => {})
      await gone
      await browser.close().catch(() => {})
    }
  }
}

/** The web view keeps its folder busy for a moment after the Rust app closes. */
export async function removeData(dir: string) {
  for (let i = 0; ; i++) {
    try {
      return rmSync(dir, { recursive: true, force: true })
    } catch (error) {
      if (i > 60) throw error
      await new Promise((done) => setTimeout(done, 250))
    }
  }
}
