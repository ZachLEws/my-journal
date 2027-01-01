// Writes THIRD-PARTY-NOTICES.txt: the licences of what is built into the apps. Run: npm run notices
const { execFileSync } = require('node:child_process')
const { existsSync, readdirSync, readFileSync, writeFileSync } = require('node:fs')
const { dirname, join } = require('node:path')

const root = join(__dirname, '..')
const cargo = (...args) => {
  const local = join(require('node:os').homedir(), '.cargo', 'bin', 'cargo.exe')
  const manifest = join(root, 'src-tauri', 'Cargo.toml')
  return execFileSync(existsSync(local) ? local : 'cargo', [...args, '--manifest-path', manifest], { encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] })
}

const licenceFiles = (dir) =>
  readdirSync(dir)
    .filter((name) => /^(licen[cs]e|copying|notice|unlicense|copyright)/i.test(name) && /(\.(txt|md))?$|-/i.test(name))
    .sort()
    .flatMap((name) => {
      try {
        return [readFileSync(join(dir, name), 'utf8').replace(/\r\n/g, '\n').trim()]
      } catch {
        return [] // a folder
      }
    })

const found = new Map() // "name version" -> { licence, source, texts }

// JavaScript: what the interface imports, and everything those need. Electron ships its own notices.
const SHIPPED = ['react', 'react-dom', 'i18next', 'react-i18next', 'matter-js', '@firebase/app', '@firebase/component', '@firebase/firestore', '@fontsource/caveat', '@fontsource/lora']
const visit = (name) => {
  const dir = join(root, 'node_modules', name)
  if (!existsSync(dir)) return
  const pack = require(join(dir, 'package.json'))
  const id = `${pack.name} ${pack.version}`
  if (found.has(id)) return
  found.set(id, { licence: pack.license, source: `https://www.npmjs.com/package/${pack.name}`, texts: licenceFiles(dir) })
  Object.keys(pack.dependencies ?? {}).forEach(visit)
}
SHIPPED.forEach(visit)

// Rust: only what is linked into the Windows and Android apps, not build tools.
const packages = JSON.parse(cargo('metadata', '--format-version', '1')).packages
for (const target of ['x86_64-pc-windows-msvc', 'aarch64-linux-android', 'armv7-linux-androideabi']) {
  for (const line of cargo('tree', '-e', 'normal', '--target', target, '--prefix', 'none', '-f', '{p}').split('\n')) {
    const [, name, version] = line.match(/^(\S+) v(\S+)/) ?? []
    const pack = packages.find((p) => p.name === name && p.version === version)
    if (!pack || pack.name === 'my-journal') continue
    const texts = licenceFiles(dirname(pack.manifest_path))
    found.set(`${name} ${version}`, { licence: pack.license, authors: pack.authors, source: `https://crates.io/crates/${name}/${version}`, texts })
  }
}

// Some packages are published without their licence file: give the standard text of one they offer.
const all = [...found.values()].flatMap((v) => v.texts)
const standard = {
  'Apache-2.0': all.find((t) => /^\s*Apache License\s+Version 2\.0/.test(t) && t.includes('END OF TERMS')),
  'MPL-2.0': all.find((t) => /^\s*Mozilla Public License,? Version 2\.0/i.test(t))
}
const mit = readFileSync(join(root, 'LICENSE'), 'utf8').replace(/\r\n/g, '\n').split('\n').slice(4).join('\n').trim()
for (const [id, entry] of found) {
  if (entry.texts.length) continue
  if (/\bMIT\b/.test(entry.licence)) {
    const holders = entry.authors?.join(', ') || `the authors of ${id.split(' ')[0]}`
    entry.texts = [`MIT License\n\nCopyright (c) ${holders}\n\n${mit}`]
  } else {
    const text = standard[Object.keys(standard).find((name) => entry.licence?.includes(name))]
    if (text) entry.texts = [text]
  }
}

// alloc-stdlib is published alongside alloc-no-stdlib, under the same licence.
const twin = [...found.keys()].find((id) => id.startsWith('alloc-no-stdlib '))
for (const [id, entry] of found) if (id.startsWith('alloc-stdlib ') && !entry.texts.length) entry.texts = found.get(twin)?.texts ?? []

// Many packages carry the same text; each is printed once.
const texts = new Map()
const list = [...found].sort(([a], [b]) => a.localeCompare(b)).map(([id, { licence, source, texts: own }]) => {
  const numbers = own.map((text) => texts.get(text) ?? texts.set(text, texts.size + 1).get(text))
  return `${id} (${licence ?? 'see text'})\n  ${source}${numbers.length ? `\n  Licence text: ${numbers.map((n) => `[${n}]`).join(' ')}` : ''}`
})

const apache = [...texts.keys()].find((t) => /^\s*Apache License\s+Version 2\.0/.test(t) && t.includes('END OF TERMS'))
const out = [
  'THIRD-PARTY NOTICES',
  'My Journal is built with the work below, each under its own licence. The source of every',
  'package, including those under the Mozilla Public License 2.0, is at the address given with it.',
  '',
  'Also used:',
  '- SQLite (public domain), https://sqlite.org',
  '- Electron and Chromium (Electron builds): their notices are installed beside the app',
  '  as LICENSE.electron.txt and LICENSES.chromium.html.',
  `- Android builds: AndroidX, Material Components and Kotlin libraries, Apache License 2.0${apache ? ` (text [${texts.get(apache)}])` : ''}.`,
  '',
  ...list,
  '',
  ...[...texts].map(([text, n]) => `\n${'-'.repeat(70)}\n[${n}]\n${'-'.repeat(70)}\n${text}`),
  ''
].join('\n')
writeFileSync(join(root, 'THIRD-PARTY-NOTICES.txt'), out)
console.log(`${found.size} packages, ${texts.size} licence texts`)
const bare = [...found].filter(([, v]) => !v.texts.length).map(([id]) => id)
if (bare.length) console.log('No licence file in:', bare.join(', '))
