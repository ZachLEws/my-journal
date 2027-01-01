import { randomUUID } from 'node:crypto'
import { copyFile, readdir, unlink, writeFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { all } from './db'

export const COVER_NAME = /^[0-9a-f-]{36}\.(jpg|jpeg|png|webp|gif)$/
const HOSTS = [/^image\.tmdb\.org$/, /^covers\.openlibrary\.org$/, /\.mzstatic\.com$/]
const TYPES: Record<string, string> = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' }

export async function importFile(dir: string, source: string) {
  const name = randomUUID() + extname(source).toLowerCase()
  if (!COVER_NAME.test(name)) throw new Error('Unsupported image type')
  await copyFile(source, join(dir, name))
  return name
}

export async function download(dir: string, url: string) {
  const { protocol, hostname } = new URL(url)
  if (protocol !== 'https:' || !HOSTS.some((h) => h.test(hostname))) throw new Error('Cover host not allowed')
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) })
  const extension = TYPES[response.headers.get('content-type')?.split(';')[0] ?? '']
  if (!response.ok || !extension) throw new Error('Cover download failed')
  const name = randomUUID() + extension
  const bytes = Buffer.from(await response.arrayBuffer())
  if (bytes.length > 20_000_000) throw new Error('Cover download failed')
  await writeFile(join(dir, name), bytes)
  return name
}

/** Every picture the journal shows. */
export const usedImages = (db: DatabaseSync) =>
  all<{ name: string }>(
    db,
    `SELECT cover AS name FROM items WHERE cover != ''
     UNION SELECT content FROM decorations WHERE kind = 'image'
     UNION SELECT picture FROM meals WHERE picture != ''
     UNION SELECT value FROM memories,
     json_each(CASE WHEN json_valid(memories.pictures) THEN memories.pictures ELSE '[]' END)`
  ).map((r) => r.name)

/** Deletes covers that no item uses any more (replaced, deleted or never saved). */
export async function removeUnused(dir: string, used: Set<string>) {
  for (const name of await readdir(dir)) {
    if (COVER_NAME.test(name) && !used.has(name)) await unlink(join(dir, name))
  }
}
