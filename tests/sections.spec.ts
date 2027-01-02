import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const data = mkdtempSync(join(tmpdir(), 'journal-sections-'))
const essay = join(data, 'essay instructions.txt')
const picture = join(process.cwd(), 'build', 'icon.png')
const shots = process.env.SHOTS_DIR
let app: ElectronApplication
let page: Page
const errors: string[] = []

async function launch() {
  app = await electron.launch({ args: ['.'], env: { ...process.env, JOURNAL_DATA_DIR: data } })
  page = await app.firstWindow()
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator('.bookmarks').waitFor()
  // Nothing is really opened and no dialog is shown while testing.
  await app.evaluate(({ shell }) => {
    const seen: string[] = ((globalThis as any).opened = [])
    shell.openPath = async (path) => (seen.push(path), '')
    shell.openExternal = async (url) => void seen.push(url)
  })
}
const pick = (...files: string[]) =>
  app.evaluate(({ dialog }, filePaths) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths })
  }, files)
const opened = () => app.evaluate(() => (globalThis as any).opened as string[])

const GROUPS: Record<string, string> = {
  calendar: 'planning', meals: 'collections', brain: 'writing', notes: 'writing', victories: 'writing', memories: 'writing'
}
const spread = () => page.locator('.book > .spread')
const go = async (id: string) => {
  const tab = page.locator(`.bookmarks [data-section=${id}]`)
  if (!(await tab.isVisible())) await page.locator(`.bookmarks [data-group=${GROUPS[id]}]`).click()
  await tab.click()
  await expect(spread()).toHaveAttribute('data-section', id)
}
const button = (name: string) => page.getByRole('button', { name, exact: true })
const dialog = () => page.locator('dialog').last()
const closed = () => expect(page.locator('dialog')).toHaveCount(0)
const shot = async (name: string) => {
  if (shots) await page.screenshot({ path: join(shots, `${name}.png`) })
}
const save = async () => {
  await button('Save').click()
  await closed()
}

test.beforeAll(async () => {
  writeFileSync(essay, 'Write 500 words.')
  await launch()
  await page.locator('.bookmarks [data-section=settings]').click()
  await button('English').click()
})
test.afterAll(async () => {
  await app.close()
  rmSync(data, { recursive: true, force: true })
})

test('school: courses, work, exams and links', async () => {
  await go('school')
  await button('+ Add a course').click()
  await dialog().getByLabel('Name').fill('History')
  await save()
  const today = await page.evaluate(() => new Date().toLocaleDateString('en-CA'))
  for (const [add, title] of [['+ Work', 'Essay'], ['+ Exam', 'Midterm']]) {
    await button(add).click()
    await dialog().getByLabel('Title').fill(title)
    await dialog().getByLabel(/date/).fill(today)
    await save()
  }
  await expect(page.locator('.work-row')).toHaveCount(2)
  await expect(page.locator('.work-row.exam')).toContainText('Midterm')

  await button('+ Add a link').click()
  await dialog().getByLabel('Name').fill('Moodle')
  await dialog().getByLabel('Web address').fill('moodle.example.ca')
  await save()
  await button('Moodle').click()
  await expect.poll(opened).toContain('https://moodle.example.ca/')
  await shot('school')
})

test('school: the page of a piece of work', async () => {
  await page.locator('.work-row', { hasText: 'Essay' }).click()
  await expect(page.locator('.work-title h1')).toHaveText('Essay')

  await pick(essay)
  const instructions = page.locator('.documents[data-role=instructions]')
  await instructions.getByRole('button', { name: '+ Add a file' }).click()
  const file = instructions.locator('.file')
  await expect(file).toHaveText(essay)
  await file.click()
  await expect.poll(opened).toContain(essay)
  await button(`Edit ${essay}`).click()
  await dialog().getByLabel('Name').fill('The instructions')
  await dialog().getByLabel('Description').fill('Read first')
  await save()
  await expect(file).toHaveText('The instructions')
  await expect(file).toHaveAttribute('title', essay)

  const add = async (text: string, percent = '') => {
    await page.getByLabel('Something to do…').fill(text)
    await page.getByLabel('Percentage (optional)').fill(percent)
    await button('Add').click()
    await expect(page.getByRole('checkbox', { name: text })).toBeVisible()
  }
  await add('Research', '50')
  await add('Writing')
  await add('Review')
  await expect(page.getByLabel('% Writing')).toHaveAttribute('placeholder', '25')
  await page.getByRole('checkbox', { name: 'Research' }).click()
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50')
  await page.getByLabel('Something to do…').fill('Too much')
  await page.getByLabel('Percentage (optional)').fill('60')
  await button('Add').click()
  await expect(page.getByRole('alert')).toContainText('cannot go over 100%')
  await expect(page.locator('.todos li')).toHaveCount(3)

  await page.getByLabel('Idea block').fill('Compare two treaties')
  await shot('school-work')
  // Leaving at once must not lose what was just typed.
  await button('← All courses').click()
  await expect(page.locator('.work-row', { hasText: 'Essay' }).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50')
  await shot('school-progress')
  await page.locator('.work-row', { hasText: 'Essay' }).click()
  await expect(page.getByLabel('Idea block')).toHaveValue('Compare two treaties')
})

test('school dates are on the calendar in their own colors', async () => {
  await go('calendar')
  const today = page.locator('.month .day:has(.day-number.today)')
  await expect(today.locator('.school-chip')).toHaveCount(2)
  await expect(today.locator('.school-chip.exam .kind-dot')).toHaveCSS('background-color', 'rgb(192, 57, 43)')
  await shot('calendar-school')

  await button('+ New category').click()
  await dialog().getByLabel('Name').fill('Clash')
  await dialog().getByLabel('Color').fill('#c0392b')
  await expect(button('Save')).toBeDisabled()
  await button('Cancel').click()

  await today.locator('.school-chip', { hasText: 'Essay' }).click()
  await expect(page.locator('.work-title h1')).toHaveText('Essay')
})

test('brain dump: texts and categories', async () => {
  await go('brain')
  await button('+ New category').click()
  await dialog().getByLabel('Name').fill('Ideas')
  await save()
  await page.getByLabel('Write whatever is on your mind…').fill('Paint the desk')
  await page.getByLabel('Category', { exact: true }).selectOption({ label: 'Ideas' })
  await button('Add').click()
  await expect(page.locator('[data-category=Ideas] .thought')).toContainText('Paint the desk')
  await expect(page.locator('.everything .thought')).toHaveCount(1)
  await shot('brain')
  await button('Delete').first().click()
  await dialog().getByRole('button', { name: 'Delete' }).click()
  await expect(page.locator('.thought')).toHaveCount(0)
  await page.getByLabel('Write whatever is on your mind…').fill('Call home')
  await button('Add').click()
  await button('Delete Ideas').or(page.locator('[data-category=Ideas] h2 button').last()).first().click()
  await dialog().getByRole('button', { name: 'Delete' }).click()
  await expect(page.locator('[data-category=""] .thought')).toContainText('Call home')
})

test('meals: a picture on a plate', async () => {
  await go('meals')
  await button('+ Add a meal').click()
  await dialog().getByLabel('Name', { exact: true }).fill('Pancakes')
  await pick(picture)
  await button('Choose image…').click()
  await expect(dialog().locator('.food img')).toBeVisible()
  await dialog().getByLabel('Zoom').fill('2')
  const food = (await dialog().locator('.food').boundingBox())!
  await page.mouse.move(food.x + food.width / 2, food.y + food.height / 2)
  await page.mouse.down()
  await page.mouse.move(food.x + food.width, food.y + food.height / 2, { steps: 4 })
  await page.mouse.up()
  await dialog().locator('select').first().selectOption('breakfast')
  await dialog().getByLabel('Ingredients').fill('Flour, eggs, milk')
  await dialog().getByLabel('Recipe link').fill('example.com/pancakes')
  await shot('meal-form')
  await save()
  await page.getByRole('searchbox').fill('eggs')
  await expect(page.locator('.place')).toHaveCount(1)
  await page.getByLabel('Meal', { exact: true }).selectOption('lunch')
  await expect(page.locator('.place')).toHaveCount(0)
  await button('Clear').click()
  await shot('meals')
  await page.locator('.place').click()
  await expect(dialog()).toContainText('Breakfast')
  await button('Open the recipe').click()
  await expect.poll(opened).toContain('https://example.com/pancakes')
  await shot('meal-view')
  await button('Close').click()
})

test('victories, memories and notes', async () => {
  await go('victories')
  await page.getByLabel('I did it…').fill('Got out of bed')
  await button('Put it in the jar').click()
  await page.getByLabel('I did it…').fill('Finished a book')
  await button('Put it in the jar').click()
  await expect(page.locator('.paper-star')).toHaveCount(2)
  await shot('victories')
  await button('★ Got out of bed').click()
  await dialog().getByRole('button', { name: 'Delete' }).click()
  await dialog().getByRole('button', { name: 'Delete' }).click()
  await expect(page.locator('.paper-star')).toHaveCount(1)

  await go('memories')
  await button('+ Add a memory').click()
  await dialog().getByLabel('Caption').fill('Beach day')
  await pick(picture)
  await button('+ Add a picture').click()
  await expect(dialog().locator('.album img')).toHaveCount(1)
  await save()
  await expect(page.locator('.polaroid img')).toBeVisible()
  await shot('memories')

  await go('notes')
  await button('+ New note').first().click()
  const note = page.locator('.postit')
  await note.getByLabel('Note text').fill('Buy milk')
  const before = (await note.boundingBox())!
  await page.mouse.move(before.x + before.width / 2, before.y + 8)
  await page.mouse.down()
  await page.mouse.move(before.x + before.width / 2 + 80, before.y + 150, { steps: 4 })
  await page.mouse.up()
  await expect.poll(async () => (await note.boundingBox())!.y - before.y).toBeGreaterThan(100)
  await shot('notes')
})

test('subjects on the calendar: colors, their own pop-up and dragging', async () => {
  await go('school')
  await button('+ Add a course').click()
  await dialog().getByLabel('Name').fill('English')
  await save()
  await go('calendar')
  const english = page.locator('.subject[data-category=English]')
  await english.getByRole('button', { name: '+ Exam · English' }).or(english.getByRole('button', { name: /exam.*English/i })).first().click()
  await dialog().getByLabel('Title').fill('Oral')
  await dialog().getByLabel(/date/).fill(await page.evaluate(() => new Date().toLocaleDateString('en-CA')))
  await save()
  const chip = page.locator('.month .day:has(.day-number.today) .school-chip.exam', { hasText: 'Oral' })
  await expect(chip.locator('.kind-dot')).toHaveCSS('background-color', 'rgb(192, 57, 43)')
  await expect(chip).not.toHaveCSS('background-color', 'rgb(192, 57, 43)')

  await button('+ Add an event').or(page.getByRole('button', { name: /\+.*event/i })).first().click()
  await dialog().getByLabel('Title').fill('Lab report')
  await dialog().getByLabel('Category').selectOption({ label: 'English › Assignments' })
  await expect(dialog().getByLabel('Title')).toHaveValue('Lab report')
  await expect(dialog().getByLabel('Course')).toBeVisible()
  await save()

  const subjects = page.locator('.subject')
  const before = await subjects.evaluateAll((all) => all.map((s) => s.getAttribute('data-category')))
  const from = (await subjects.nth(1).locator('.grip-handle').boundingBox())!
  const to = (await subjects.nth(0).locator('h3').first().boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 })
  await page.mouse.up()
  await expect(subjects.first()).toHaveAttribute('data-category', before[1]!)

  // A category of one's own can go between and above the subjects.
  await button('+ New category').click()
  await dialog().getByLabel('Name').fill('Home')
  await save()
  const sections = page.locator('.categories > section[data-sort=categories]')
  await expect(sections.last()).toHaveAttribute('data-category', 'Home')
  await sections.last().locator('.grip-handle').press('ArrowUp')
  await expect(sections.nth(1)).toHaveAttribute('data-category', 'Home')
  const grip = (await sections.nth(1).locator('.grip-handle').boundingBox())!
  const top = (await sections.nth(0).locator('h3').first().boundingBox())!
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2)
  await page.mouse.down()
  await page.mouse.move(top.x + top.width / 2, top.y + top.height / 2, { steps: 8 })
  await page.mouse.up()
  await expect(sections.first()).toHaveAttribute('data-category', 'Home')
  // Three rows show, and a fourth is reached by scrolling.
  const exams = english.locator('[data-kind=exam]')
  for (const title of ['Quiz 1', 'Quiz 2', 'Quiz 3']) {
    await exams.locator('h3 button').click()
    await dialog().getByLabel('Title').fill(title)
    await save()
  }
  const rows = exams.locator('ul')
  await expect(rows.locator('li')).toHaveCount(4)
  expect(await rows.evaluate((e) => [e.clientHeight, e.scrollHeight])).toEqual([72, 96])
  await shot('calendar-subjects')
})

test('everything is still there after a restart, also in French', async () => {
  await app.close()
  await launch()
  await go('notes')
  await expect(page.getByLabel('Note text')).toHaveValue('Buy milk')
  await go('meals')
  await expect(page.locator('.place')).toContainText('Pancakes')
  await go('memories')
  await expect(page.locator('.polaroid')).toContainText('Beach day')

  await page.locator('.bookmarks [data-section=index]').click()
  await shot('index-groups')
  await page.locator('.bookmarks [data-section=settings]').click()
  await button('Français').click()
  await button('Choisir vos couleurs').click()
  await shot('colors-fr')
  for (const id of ['school', 'meals', 'brain', 'victories', 'notes', 'memories', 'calendar']) {
    await go(id)
    await shot(`${id}-fr`)
  }
  await go('school')
  await page.locator('.work-row', { hasText: 'Essay' }).click()
  await shot('school-work-fr')
  expect(errors).toEqual([])
})
