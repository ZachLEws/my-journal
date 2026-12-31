import type { Frequency, Task } from '../../../shared/types'
import { FREQUENCIES } from '../../../shared/recurrence'

export const ROWS = 13

export interface Block { frequency: Frequency; tasks: Task[] }

/** Cuts the sections into pages. A heading takes one row; long sections continue on the next page. */
export function cleaningPages(tasks: Task[], periods: Frequency[], rows = ROWS): Block[][] {
  const pages: Block[][] = [[]]
  let used = 0
  for (const frequency of periods.length ? FREQUENCIES.filter((f) => periods.includes(f)) : FREQUENCIES) {
    let rest = tasks.filter((t) => t.frequency === frequency)
    do {
      // A heading is never left alone at the bottom of a page.
      if (used + (rest.length ? 2 : 1) > rows) {
        pages.push([])
        used = 0
      }
      const part = rest.slice(0, rows - used - 1)
      pages.at(-1)!.push({ frequency, tasks: part })
      used += part.length + 1
      rest = rest.slice(part.length)
    } while (rest.length)
  }
  return pages
}
