import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

type Places = Record<string, { original: string; path: string }>

/**
 * Where this device found documents whose recorded location is another device's. Kept beside the
 * journal and never synced, so finding a file here does not lose it over there.
 */
export function localPaths(coverDir: string) {
  const file = join(dirname(coverDir), 'local-paths.json')
  const read = (): Places => {
    try {
      return JSON.parse(readFileSync(file, 'utf8'))
    } catch {
      return {}
    }
  }
  return {
    find(id: number, original: string) {
      const place = read()[id]
      // The record may since have changed, or its number been given to another document.
      return place?.original === original ? place.path : original
    },
    keep(id: number, original: string, path: string) {
      writeFileSync(file, JSON.stringify({ ...read(), [id]: { original, path } }))
    }
  }
}
