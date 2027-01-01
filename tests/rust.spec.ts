import { expect, test } from '@playwright/test'
import { mkdtempSync, mkdirSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launchApp, removeData, RUST_APP } from './launch'

// What only the Rust version does its own way: its window, its bridge and its picture protocol.
test.skip(!RUST_APP, 'needs RUST_APP')

test('window, pictures and records in the Rust app', async () => {
  const data = mkdtempSync(join(tmpdir(), 'journal-rust-'))
  const picture = '11111111-1111-1111-1111-111111111111.png'
  const app = await launchApp(data)
  const page = await app.firstWindow()
  const errors: string[] = []
  page.on('pageerror', (e: Error) => errors.push(e.message))
  page.on('console', (m: any) => m.type() === 'error' && errors.push(m.text()))
  await page.locator('.bookmarks').waitFor()

  const size = () => page.evaluate(() => ({ x: window.screenX, y: window.screenY, w: window.innerWidth, h: window.innerHeight }))
  const send = (action: string, a = 0, b = 0) =>
    page.evaluate(([action, a, b]: any) => (window as any).shell.send(action, a, b), [action, a, b])

  const start = await size()
  expect(start.w / start.h).toBeCloseTo(1304 / 788, 1)
  await send('grab')
  await send('move', 30, 20)
  await expect.poll(async () => (await size()).x - start.x).toBeGreaterThan(0)
  await send('grab')
  await send('resize', -150, -20)
  await expect.poll(async () => (await size()).w).toBeLessThan(start.w)
  const small = (await size()).w
  await send('maximize')
  await expect.poll(async () => (await size()).w).toBeGreaterThan(small)
  await send('maximize')
  await expect.poll(async () => (await size()).w).toBe(small)

  // A picture is served from the journal's folder through the cover protocol.
  mkdirSync(join(data, 'covers'), { recursive: true })
  copyFileSync(join(process.cwd(), 'build', 'icon.png'), join(data, 'covers', picture))
  const width = await page.evaluate(
    (name: string) =>
      new Promise((done) => {
        const image = new Image()
        image.onload = () => done(image.naturalWidth)
        image.onerror = () => done(0)
        image.src = `${(window as any).coverBase}${name}`
      }),
    picture
  )
  expect(width).toBeGreaterThan(0)

  const call = (method: string, ...args: unknown[]) =>
    page.evaluate(([method, args]: any) => (window as any).journal[method](...args), [method, args])
  await call('saveRecord', 'note', { id: 0, text: 'Buy milk', x: 10, y: 60, page: 0 })
  expect((await call('load') as any).notes[0].text).toBe('Buy milk')
  await expect(call('saveRecord', 'link', { id: 0, url: 'file:///c:/x' })).rejects.toThrow('NOT_A_WEB_ADDRESS')
  expect(errors.filter((e) => !e.includes('NOT_A_WEB_ADDRESS'))).toEqual([])

  await app.close()
  await removeData(data)
})
