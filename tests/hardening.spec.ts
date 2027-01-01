import { expect, test } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launchApp, removeData } from './launch'

test('the window reloads after an import, and a broken page never leaves it empty', async () => {
  const data = mkdtempSync(join(tmpdir(), 'journal-e2e-'))
  const app = await launchApp(data)
  try {
    const page = await app.firstWindow()
    await expect(page.locator('.book')).toBeVisible()

    await page.evaluate(() => ((window as any).before = true))
    await page.evaluate(() => location.reload()).catch(() => {})
    await expect.poll(() => page.evaluate(() => (window as any).before === undefined).catch(() => false)).toBe(true)
    await expect(page.locator('.book')).toBeVisible()

    // A value no form can produce, to make a page fail while it is drawn.
    await page.evaluate(() => (window as any).journal.saveRecord('victory', { id: 0, title: 'v', date: 'soon' }))
    await page.reload()
    await page.locator('[data-group="writing"]').click()
    await page.locator('[data-section="victories"]').click()
    await expect(page.locator('.failure')).toBeVisible()
    await expect(page.getByRole('button', { name: /Close/ })).toBeVisible()
  } finally {
    await app.close()
    await removeData(data)
  }
})
