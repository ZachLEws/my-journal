export interface Block<K, T> { key: K; items: T[] }

/** Cuts titled lists into pages. A title takes one row; long lists continue on the next page. */
export function paginate<K, T>(blocks: Block<K, T>[], rows: number): Block<K, T>[][] {
  const pages: Block<K, T>[][] = [[]]
  let used = 0
  for (const { key, items } of blocks) {
    let rest = items
    do {
      // A title is never left alone at the bottom of a page.
      if (used + (rest.length ? 2 : 1) > rows) {
        pages.push([])
        used = 0
      }
      const part = rest.slice(0, rows - used - 1)
      pages.at(-1)!.push({ key, items: part })
      used += part.length + 1
      rest = rest.slice(part.length)
    } while (rest.length)
  }
  return pages
}
