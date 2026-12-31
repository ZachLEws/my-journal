import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const data = mkdtempSync(join(tmpdir(), 'journal-e2e-'))
const shots = process.env.SHOTS_DIR
let app: ElectronApplication
let page: Page
const errors: string[] = []

async function launch(still = true) {
  app = await electron.launch({ args: ['.'], env: { ...process.env, JOURNAL_DATA_DIR: data } })
  page = await app.firstWindow()
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  if (still) await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator('.bookmarks').waitFor()
}
const tab = (id: string) => page.locator(`.bookmarks [data-section=${id}]`)
const go = async (id: string) => {
  await tab(id).click()
  await expect(spread()).toHaveAttribute('data-section', id)
}
const spread = () => page.locator('.book > .spread')
const button = (name: string) => page.getByRole('button', { name, exact: true })
const dialog = () => page.locator('dialog').last()
const order = () => page.locator('.bookmarks ul:first-child [data-section]').evaluateAll((list) => list.map((e) => (e as HTMLElement).dataset.section))
const shot = async (name: string) => {
  if (shots) await page.screenshot({ path: join(shots, `${name}.png`) })
}

test.beforeAll(async () => {
  await launch()
  await go('settings')
  await button('English').click()
  await expect(tab('library')).toHaveText('Library')
})
test.afterAll(async () => {
  await app.close()
  rmSync(data, { recursive: true, force: true })
})

test('the cover can be decorated', async () => {
  await go('cover')
  await shot('cover')
  await button('Decorate').click()
  await button('Text').click()
  await page.locator('.selection textarea').fill('Mine')
  await button('Star').click()
  const star = page.locator('.decoration[data-content=star]')
  const before = (await star.boundingBox())!
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2)
  await page.mouse.down()
  await page.mouse.move(before.x + before.width / 2 + 90, before.y + before.height / 2 + 120, { steps: 5 })
  await page.mouse.up()
  const after = (await star.boundingBox())!
  expect(Math.round(after.x - before.x)).toBeGreaterThan(70)
  await shot('cover-editing')
  await button('Done').click()
  await expect(page.locator('.decoration', { hasText: 'Mine' })).toBeVisible()
})

test('pages turn from the cover to the index and on', async () => {
  await go('cover')
  await button('Next page').click()
  await expect(spread()).toHaveAttribute('data-section', 'index')
  await shot('index')
  await page.keyboard.press('ArrowRight')
  await expect(spread()).toHaveAttribute('data-section', 'calendar')
  await page.keyboard.press('ArrowLeft')
  await expect(spread()).toHaveAttribute('data-section', 'index')
  await page.locator('.contents button', { hasText: 'Cinema' }).click()
  await expect(spread()).toHaveAttribute('data-section', 'cinema')
})

for (const [id, add, creator] of [
  ['cinema', 'Add a movie', 'Director'],
  ['library', 'Add a book', 'Author'],
  ['music', 'Add a song', 'Artist']
]) {
  test(`${id}: add, search, edit and delete`, async () => {
    await go(id)
    for (const title of ['First', 'Second', 'Third', 'Fourth', 'Fifth']) {
      await button(`+ ${add}`).click()
      await dialog().getByLabel('Title').fill(title)
      await dialog().getByLabel(creator).fill(title === 'Third' ? 'Zoé Unique' : 'Someone')
      await dialog().locator('.stars button').nth(2).click()
      await dialog().getByLabel(/^Will /).fill('2027-03-05')
      await button('Save').click()
      await expect(page.locator('dialog')).toHaveCount(0)
    }
    await shot(id)

    const entries = page.locator(id === 'music' ? '.player' : id === 'cinema' ? '.frame' : '.book-spine')
    const search = page.getByRole('searchbox')
    await search.fill('zoe')
    await expect(entries).toHaveCount(1)
    await search.fill('')
    await expect(entries).toHaveCount(5)

    if (id === 'music') await page.locator('.player', { hasText: 'First' }).locator('.play').click()
    else await page.locator('.page-body button[title=First]').click()
    await expect(dialog().locator('.stars .lit')).toHaveCount(3)
    await expect(dialog().getByText('March 5, 2027')).toBeVisible()
    await shot(`${id}-popup`)
    await button('Edit').click()
    await dialog().getByLabel('Genre').fill('Drama')
    await button('Save').click()
    await expect(dialog().getByText('Drama')).toBeVisible()
    await button('Delete').click()
    await dialog().getByRole('button', { name: 'Delete' }).click()
    await expect(page.locator('dialog')).toHaveCount(0)
    await expect(entries).toHaveCount(4)
  })
}

test('200 movies, in pages or with the slider', async () => {
  await page.evaluate(async () => {
    const blank = { id: 0, type: 'movie', creator: '', cover: '', color: '', genre: '', date: '', plannedOn: '', startedOn: '', doneOn: '', description: '', comments: '', rating: 0, status: 'want' }
    for (let i = 0; i < 196; i++) await (window as any).journal.saveItem({ ...blank, title: `Film ${i}` })
  })
  await page.reload()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await go('cinema')
  await expect(page.locator('.frame')).toHaveCount(18)
  await button('Next page').click()
  await expect(spread()).toHaveAttribute('data-spread', '1')
  await shot('cinema-full')
  await button('Slider').click()
  await expect(page.locator('.frame')).toHaveCount(200)
  await page.locator('.slider-bar').fill('1000')
  await expect(page.locator('.slide').last().locator('.frame').last()).toBeInViewport()
  await shot('cinema-slider')
  await button('Pages').click()
})

test('calendar: mood color, subcategories and repeating events', async () => {
  await go('mood')
  const date = await page.locator('.mood-cell.today').getAttribute('data-date')
  await page.locator('.mood-cell.today').click()
  await dialog().locator('.choices button').first().click()
  await shot('mood')

  await button('+ New board').click()
  await dialog().getByLabel('Name').fill('Sleep')
  await button('Save').click()
  await expect(page.locator('.page-title h1').first()).toHaveText('Sleep')
  await page.locator('.sub-tabs button', { hasText: 'Mood' }).click()
  await expect(page.locator('.page-title h1').first()).toHaveText('Mood / Humeur')

  await go('calendar')
  const day = page.locator(`.month [data-date="${date}"]`)
  await expect(day.locator('.day-number.mood')).toBeVisible()
  await button('+ New category').click()
  await dialog().getByLabel('Name').fill('School')
  await button('Save').click()
  await button('Add a subcategory to School').click()
  await dialog().getByLabel('Name').fill('Exams')
  await expect(dialog().getByLabel('Color')).toHaveCount(0)
  await button('Save').click()

  await button('+ Add event').click()
  await dialog().getByLabel('Title').fill('Science class')
  await dialog().getByLabel('Category').selectOption({ label: 'School › Exams' })
  await dialog().getByLabel('Repeats').selectOption('daily')
  await button('Save').click()
  await expect(page.locator('[data-category=Exams] li')).toHaveCount(1)
  await expect(day.locator('.chip')).toHaveText('Science class')
  await shot('calendar')

  await day.click()
  await button('Delete').click()
  await button('Only this one').click()
  await expect(dialog().getByText('Science class')).toHaveCount(0)
  await button('Close').click()
  await expect(day.locator('.chip')).toHaveCount(0)

  await button('Week').click()
  await shot('week')
  await button('Year').click()
  await shot('year')
  expect(await page.locator('.page.left .page-body').evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1)
  await page.locator('.mini-month').first().click()
  await expect(page.locator('.month')).toBeVisible()
  await button('Today').click()
})

test('cleaning: check off, and show one period only', async () => {
  await go('cleaning')
  await button('Add a task (Daily)').click()
  await dialog().getByLabel('Name').fill('Dishes')
  await button('Save').click()
  const task = page.locator('.task', { hasText: 'Dishes' })
  await expect(task).toHaveClass(/due/)
  await task.getByRole('checkbox').click()
  await expect(task).toHaveClass(/done/)
  await shot('cleaning')
  await page.getByLabel('Show').selectOption('monthly')
  await expect(page.locator('.task-group')).toHaveCount(1)
  await expect(task).toHaveCount(0)
  await page.getByLabel('Show').selectOption('all')
})

test('bookmarks move, change name and side, and French is kept after a restart', async () => {
  await tab('music').dragTo(tab('calendar'))
  await expect.poll(order).toEqual(['cover', 'index', 'music', 'calendar', 'mood', 'cleaning', 'cinema', 'library'])
  await go('library')
  await button('Rename this bookmark').click()
  await page.getByLabel('Bookmark name').fill('My books')
  await page.keyboard.press('Enter')
  await expect(tab('library')).toHaveText('My books')
  await go('settings')
  await button('On the left').click()
  await button('Français').click()
  await expect(tab('calendar')).toHaveText('Calendrier')
  await shot('settings')

  await app.close()
  await launch(false)
  expect((await order())[2]).toBe('music')
  await expect(tab('library')).toHaveText('My books')
  const book = (await page.locator('.book').boundingBox())!
  expect((await tab('library').boundingBox())!.x).toBeLessThan(book.x + book.width / 2)
  await expect(page.locator('.decoration', { hasText: 'Mine' })).toBeVisible()
  await shot('cover-left')

  // With motion on, a sheet turns and is removed afterwards.
  await button('Page suivante').click()
  await expect(page.locator('.flip')).toHaveCount(1)
  await page.waitForTimeout(250)
  await shot('turning')
  await expect(page.locator('.flip')).toHaveCount(0)
  await go('library')
  await expect(page.locator('.flip')).toHaveCount(0)
  await shot('library-fr')
  await go('calendar')
  await expect(page.locator('.flip')).toHaveCount(0)
  await shot('calendar-fr')
  expect(errors).toEqual([])
})
