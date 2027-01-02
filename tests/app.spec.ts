import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launchApp, removeData, RUST_APP } from './launch'

const data = mkdtempSync(join(tmpdir(), 'journal-e2e-'))
const shots = process.env.SHOTS_DIR
let app: ElectronApplication
let page: Page
const errors: string[] = []

async function launch(still = true) {
  app = await launchApp(data)
  page = await app.firstWindow()
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  if (still) await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator('.bookmarks').waitFor()
}
const tab = (id: string) => page.locator(`.bookmarks [data-section=${id}]`)
const GROUPS: Record<string, string> = {
  calendar: 'planning', mood: 'planning', cleaning: 'planning', cinema: 'collections', library: 'collections', music: 'collections'
}
const go = async (id: string) => {
  // Sections of a group only show once the group is open.
  if (GROUPS[id] && !(await tab(id).isVisible())) await page.locator(`.bookmarks [data-group=${GROUPS[id]}]`).click()
  await tab(id).click()
  await expect(spread()).toHaveAttribute('data-section', id)
}
const spread = () => page.locator('.book > .spread')
const button = (name: string) => page.getByRole('button', { name, exact: true })
const dialog = () => page.locator('dialog').last()
const groups = () => page.locator('.bookmarks [data-group]').evaluateAll((list) => list.map((e) => (e as HTMLElement).dataset.group))
const subOrder = () => page.locator('.bookmarks .sub-row [data-section]').evaluateAll((list) => list.map((e) => (e as HTMLElement).dataset.section))
const shot = async (name: string) => {
  if (shots) await page.screenshot({ path: join(shots, `${name}.png`) })
}

test.beforeAll(async () => {
  await launch()
  await go('settings')
  await button('English').click()
  await expect(tab('settings')).toHaveText('Settings')
})
test.afterAll(async () => {
  await app.close()
  await removeData(data)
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
    const blank = { id: 0, type: 'movie', format: 'movie', creator: '', cover: '', color: '', genre: '', date: '', plannedOn: '', startedOn: '', doneOn: '', description: '', comments: '', rating: 0, status: 'want' }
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
  await page.locator('.sub-tabs.boards button', { hasText: 'Mood' }).click()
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
  await expect(dialog()).toContainText('All its dates will be deleted')
  await dialog().getByRole('button', { name: 'Delete', exact: true }).click()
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

test('times are in 24-hour format, or 12-hour if chosen', async () => {
  await go('calendar')
  await button('Month').click()
  await button('+ Add event').click()
  await dialog().getByLabel('Title').fill('Dentist')
  await dialog().getByLabel('Hour').selectOption('14')
  await dialog().getByLabel('Minute').selectOption('05')
  await button('Save').click()
  const chip = page.locator('.month .chip', { hasText: 'Dentist' })
  await expect(chip).toHaveText('14:05 Dentist')
  await go('settings')
  await button('12-hour (2:05 PM)').click()
  await go('calendar')
  await expect(chip).toHaveText(/^2:05\sp\.?m\.? Dentist$/i)
  await shot('time-12')
  await go('settings')
  await button('24-hour (14:05)').click()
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
  await button('Add a task (Weekly)').click()
  await dialog().getByLabel('Name').fill('Laundry')
  await button('Save').click()

  // Several periods can be ticked at once.
  const picker = page.locator('.multi')
  await picker.locator('summary').click()
  await picker.getByLabel('Weekly', { exact: true }).click()
  await expect(page.locator('.task-group')).toHaveCount(1)
  await picker.getByLabel('Monthly', { exact: true }).click()
  await expect(page.locator('.task-group')).toHaveCount(2)
  await expect(task).toHaveCount(0)
  await shot('cleaning-picker')
  await picker.getByRole('button', { name: 'Everything' }).click()
  await expect(task).toHaveCount(1)
  await page.locator('.page-title h1').first().click()
  await expect(picker).not.toHaveAttribute('open')
})

test('cleaning tasks show on the calendar and can be ticked there', async () => {
  await go('calendar')
  await button('Month').click()
  await button('Today').click()
  const today = page.locator('.month .day:has(.day-number.today)')
  await expect(today.locator('.task-chip')).toHaveText('Laundry')
  await today.click()
  await dialog().getByRole('checkbox').click()
  await expect(dialog().getByRole('checkbox')).toBeChecked()
  await shot('calendar-task')
  await button('Close').click()
  await expect(today.locator('.task-chip')).toHaveClass(/done/)
  await shot('calendar-tasks')
})

test('filter by the year something was watched', async () => {
  await page.evaluate(async () => {
    const [first] = (await (window as any).journal.load()).items.filter((i: any) => i.type === 'movie')
    await (window as any).journal.saveItem({ ...first, status: 'done', doneOn: '2025-06-01' })
  })
  await page.reload()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await go('cinema')
  await page.getByLabel('Year watched').selectOption('2025')
  await expect(page.locator('.frame')).toHaveCount(1)
  await shot('cinema-year')
  await button('Clear').click()
})

test('colors can be changed and reset', async () => {
  await go('settings')
  await button('Choose your colors').click()
  await expect(spread()).toHaveAttribute('data-spread', '1')
  await page.getByLabel('Paper').fill('#e6f0ff')
  await page.getByLabel('Index').fill('#224466')
  await expect(spread()).toHaveCSS('background-color', 'rgb(230, 240, 255)')
  await expect(tab('index').locator('..')).toHaveCSS('background-color', 'rgb(34, 68, 102)')
  await shot('colors')
  await button('Back to the original colors').click()
  await expect(spread()).toHaveCSS('background-color', 'rgb(253, 238, 241)')
})

test('the window can be moved, and lets clicks through where nothing is drawn', async () => {
  test.skip(Boolean(RUST_APP), 'reads the window through Electron; see rust.spec.ts')
  await app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0]
    window.setIgnoreMouseEvents = (ignore) => void ((globalThis as any).ignoring = ignore)
  })
  const ignoring = () => app.evaluate(() => (globalThis as any).ignoring)
  // Between the last bookmark and the settings one there is only desktop.
  const settings = (await tab('settings').boundingBox())!
  await page.mouse.move(settings.x + settings.width / 2, settings.y - 90)
  await expect.poll(ignoring).toBe(true)
  await page.mouse.move(settings.x + settings.width / 2, settings.y + settings.height / 2)
  await expect.poll(ignoring).toBe(false)

  const place = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBounds())
  const before = await place()
  await page.evaluate(() => {
    ;(window as any).shell.send('grab')
    ;(window as any).shell.send('move', 30, 20)
  })
  await expect.poll(async () => (await place()).x).toBe(before.x + 30)
  expect((await place()).width).toBe(before.width)
})

test('the window has its own buttons and can be resized', async () => {
  test.skip(Boolean(RUST_APP), 'reads the window through Electron; see rust.spec.ts')
  const bounds = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBounds())
  const start = await bounds()
  await page.evaluate(() => {
    ;(window as any).shell.send('grab')
    ;(window as any).shell.send('resize', -150, -20)
  })
  await expect.poll(async () => (await bounds()).width).toBeLessThan(start.width)
  const small = await bounds()
  expect(small.width / small.height).toBeCloseTo(1304 / 788, 1)
  await button('Make bigger or smaller').click()
  await expect.poll(async () => (await bounds()).width).toBeGreaterThan(small.width)
  await button('Make bigger or smaller').click()
  await expect.poll(async () => (await bounds()).width).toBe(small.width)
  for (const name of ['Minimize', 'Close the journal']) await expect(button(name)).toBeVisible()
  // The window draws nothing around the book.
  const corner = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0].capturePage({ x: 2, y: 2, width: 1, height: 1 })).toBitmap()[3])
  expect(corner).toBe(0)
})

test('bookmarks move, change name and side, and French is kept after a restart', async () => {
  await go('library')
  await tab('music').dragTo(tab('cinema'))
  await expect.poll(subOrder).toEqual(['music', 'cinema', 'library', 'meals'])
  await page.locator('.bookmarks [data-group=collections]').dragTo(page.locator('.bookmarks [data-group=planning]'))
  await expect.poll(groups).toEqual(['collections', 'planning', 'school', 'writing'])
  await button('Rename this bookmark').click()
  await page.getByLabel('Bookmark name').fill('My books')
  await page.keyboard.press('Enter')
  await expect(tab('library')).toHaveText('My books')
  await go('settings')
  await button('On the left').click()
  await button('Français').click()
  await expect(tab('settings')).toHaveText(/glages/)
  await shot('settings')

  await app.close()
  await launch(false)
  await expect(page.locator('.cover-page')).toBeVisible()
  expect((await groups())[0]).toBe('collections')
  await go('library')
  expect((await subOrder())[0]).toBe('music')
  await expect(tab('library')).toHaveText('My books')
  const book = (await page.locator('.book').boundingBox())!
  expect((await tab('library').boundingBox())!.x).toBeLessThan(book.x + book.width / 2)
  await go('cover')
  await expect(page.locator('.flip')).toHaveCount(0)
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
