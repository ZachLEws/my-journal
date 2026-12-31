import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const data = mkdtempSync(join(tmpdir(), 'journal-e2e-'))
const shots = process.env.SHOTS_DIR
let app: ElectronApplication
let page: Page
const errors: string[] = []

async function launch() {
  app = await electron.launch({ args: ['.'], env: { ...process.env, JOURNAL_DATA_DIR: data } })
  page = await app.firstWindow()
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.locator('nav').waitFor()
}
const go = (id: string) => page.locator(`nav [data-page=${id}]`).click()
const button = (name: string) => page.getByRole('button', { name, exact: true })
const dialog = () => page.locator('dialog').last()
const shot = async (name: string) => {
  if (shots) await page.screenshot({ path: join(shots, `${name}.png`) })
}

test.beforeAll(async () => {
  await launch()
  await go('settings')
  await button('English').click()
})
test.afterAll(async () => {
  await app.close()
  rmSync(data, { recursive: true, force: true })
})

for (const [id, add, creator] of [
  ['cinema', 'Add a movie', 'Director'],
  ['library', 'Add a book', 'Author'],
  ['music', 'Add a song', 'Artist']
]) {
  test(`${id}: add, open, edit and delete`, async () => {
    await go(id)
    for (const title of ['First', 'Second', 'Third', 'Fourth', 'Fifth']) {
      await button(`+ ${add}`).click()
      await dialog().getByLabel('Title').fill(title)
      await dialog().getByLabel(creator).fill('Someone')
      await dialog().locator('.stars button').nth(2).click()
      await button('Save').click()
      await expect(page.locator('dialog')).toHaveCount(0)
    }
    await shot(id)

    const open = () =>
      id === 'music'
        ? page.locator('.player', { hasText: 'First' }).locator('.play').click()
        : page.locator(`main button[title=First]`).click()
    await open()
    await expect(dialog().locator('.stars .lit')).toHaveCount(3)
    await shot(`${id}-popup`)
    await button('Edit').click()
    await dialog().getByLabel('Genre').fill('Drama')
    await button('Save').click()
    await expect(dialog().getByText('Drama')).toBeVisible()
    await button('Delete').click()
    await dialog().getByRole('button', { name: 'Delete' }).click()
    await expect(page.locator('dialog')).toHaveCount(0)
    await expect(page.getByText('First', { exact: true })).toHaveCount(0)
  })
}

test('mood colors the calendar, and events can be managed', async () => {
  await go('mood')
  const date = await page.locator('.mood-cell.today').getAttribute('data-date')
  await page.locator('.mood-cell.today').click()
  await dialog().locator('.choices button').first().click()
  await shot('mood')

  await go('calendar')
  const day = page.locator(`.month [data-date="${date}"]`)
  await expect(day.locator('.day-number.mood')).toBeVisible()

  await button('+ New category').click()
  await dialog().getByLabel('Name').fill('Exams')
  await button('Save').click()

  await day.click()
  await button('+ Add event').last().click()
  await dialog().getByLabel('Title').fill('Science exam')
  await dialog().getByLabel('Category').selectOption({ label: 'Exams' })
  await button('Save').click()
  await expect(dialog().getByText('Science exam')).toBeVisible()
  await button('Close').click()
  await expect(day.locator('.chip')).toHaveText('Science exam')
  await expect(page.locator('.panel').getByText('Science exam')).toBeVisible()
  await shot('calendar')

  await button('Week').click()
  await expect(page.locator('.week .chip')).toBeVisible()
  await button('Year').click()
  await shot('year')
  await page.locator('.mini-month').first().click()
  await expect(page.locator('.month')).toBeVisible()
})

test('cleaning tasks can be checked off', async () => {
  await go('cleaning')
  await page.locator('[data-frequency=daily] h2 button').click()
  await dialog().getByLabel('Name').fill('Dishes')
  await button('Save').click()
  const task = page.locator('.task', { hasText: 'Dishes' })
  await expect(task).toHaveClass(/due/)
  await task.getByRole('checkbox').click()
  await expect(task).toHaveClass(/done/)

  await page.locator('[data-frequency=semiannual] h2 button').click()
  await dialog().getByLabel('Name').fill('Windows')
  await dialog().getByLabel('First month').selectOption('4')
  await dialog().getByLabel('Second month').selectOption('10')
  await button('Save').click()
  await expect(page.locator('[data-frequency=semiannual] .task')).toContainText('Windows')
  await shot('cleaning')
})

test('French, and data still there after a restart', async () => {
  await go('settings')
  await button('Français').click()
  await app.close()
  await launch()
  await go('cleaning')
  await expect(page.getByRole('heading', { name: 'Ménage' })).toBeVisible()
  await expect(page.locator('.task', { hasText: 'Dishes' })).toHaveClass(/done/)
  await go('library')
  await expect(page.locator('.book')).toHaveCount(4)
  await shot('library-fr')
  expect(errors).toEqual([])
})
