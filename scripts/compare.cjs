// Measures the built Electron and Rust apps the same way:
//   node scripts/compare.cjs <path to Electron exe> <path to Rust exe>
// Each gets a throwaway journal with the same content, and the real ones are never touched.
const { chromium } = require('@playwright/test')
const { spawn, execFileSync } = require('node:child_process')
const { mkdtempSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')

const apps = { Electron: process.argv[2], Rust: process.argv[3] }
const RUNS = 10
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)]

const powershell = (command) => execFileSync('powershell', ['-NoProfile', '-Command', command], { encoding: 'utf8' })

/** The app's processes: the one started and everything it started. */
function tree(root) {
  const all = JSON.parse(powershell(
    `Get-CimInstance Win32_PerfRawData_PerfProc_Process | Where-Object Name -ne '_Total' |
     Select-Object IDProcess, CreatingProcessID, WorkingSet, WorkingSetPrivate, PercentProcessorTime | ConvertTo-Json -Compress`))
  const ids = new Set([root])
  for (let size = 0; size !== ids.size; ) {
    size = ids.size
    for (const p of all) if (ids.has(p.CreatingProcessID)) ids.add(p.IDProcess)
  }
  const mine = all.filter((p) => ids.has(p.IDProcess))
  const sum = (key) => mine.reduce((total, p) => total + p[key], 0)
  return { processes: mine.length, memory: sum('WorkingSetPrivate'), workingSet: sum('WorkingSet'), cpu: sum('PercentProcessorTime') }
}

async function start(exe, data, port) {
  const args = port ? [`--remote-debugging-port=${port}`] : []
  const env = { ...process.env, JOURNAL_DATA_DIR: data }
  // Electron takes the switch as an argument, the web view from the environment.
  if (port) env.WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = args[0]
  const child = spawn(exe, args, { env, stdio: 'ignore' })
  child.gone = new Promise((done) => child.once('exit', done))
  return child
}

/** Starts with a debugger attached and waits until the journal is on screen. */
async function open(exe, data, port) {
  const from = performance.now()
  const child = await start(exe, data, port)
  let browser
  while (!browser) {
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`).catch(() => sleep(10))
    if (performance.now() - from > 30_000) throw new Error('did not start')
  }
  let page
  while (!(page = browser.contexts()[0].pages()[0])) await sleep(10)
  await page.locator('.bookmarks').waitFor()
  const ms = performance.now() - from
  const close = async () => {
    await page.evaluate(() => window.shell.send('close')).catch(() => {})
    await child.gone
    await browser.close().catch(() => {})
    await sleep(1500)
  }
  return { page, ms, close }
}

async function measure(name, exe, port) {
  const data = mkdtempSync(join(tmpdir(), 'journal-compare-'))
  const first = await open(exe, data, port)
  await first.page.evaluate(async () => {
    const blank = { id: 0, type: 'movie', creator: 'Someone', cover: '', color: '', genre: 'Drama', date: '', plannedOn: '', startedOn: '', doneOn: '', description: '', comments: '', rating: 3, status: 'want' }
    for (let i = 0; i < 200; i++) await window.journal.saveItem({ ...blank, title: `Film ${i}` })
  })
  await first.close()

  const starts = []
  const loads = []
  for (let i = 0; i < RUNS; i++) {
    const app = await open(exe, data, port)
    starts.push(app.ms)
    loads.push(await app.page.evaluate(async () => {
      const from = performance.now()
      for (let i = 0; i < 50; i++) await window.journal.load()
      return (performance.now() - from) / 50
    }))
    await app.close()
  }

  // Memory and processor use without a debugger, once the app has settled.
  const samples = []
  for (let i = 0; i < 3; i++) {
    const child = await start(exe, data)
    await sleep(20_000)
    const before = tree(child.pid)
    await sleep(30_000)
    const after = tree(child.pid)
    // CPU time is counted in units of 100 nanoseconds.
    samples.push({ ...after, idle: (after.cpu - before.cpu) / 30e7 * 100 })
    powershell(`taskkill /PID ${child.pid} /T /F`)
    await child.gone
    await sleep(2000)
  }
  for (let i = 0; i < 60; i++) {
    try { rmSync(data, { recursive: true, force: true }); break } catch { await sleep(250) }
  }

  const of = (key) => median(samples.map((s) => s[key]))
  return {
    name,
    startMs: Math.round(median(starts)), startRange: [Math.round(Math.min(...starts)), Math.round(Math.max(...starts))],
    loadMs: +median(loads).toFixed(2),
    processes: of('processes'),
    privateMB: Math.round(of('memory') / 2 ** 20), workingSetMB: Math.round(of('workingSet') / 2 ** 20),
    idleCpuPercent: +of('idle').toFixed(2)
  }
}

;(async () => {
  for (const [i, [name, exe]] of Object.entries(apps).entries()) console.log(JSON.stringify(await measure(name, exe, 9340 + i)))
})()
