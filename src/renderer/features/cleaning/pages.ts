import type { Frequency, Task } from '../../../shared/types'
import { FREQUENCIES } from '../../../shared/recurrence'
import { paginate } from '../../../shared/paginate'

export const ROWS = 13

export interface Block { frequency: Frequency; tasks: Task[] }

/** Cuts the sections into pages. A heading takes one row; long sections continue on the next page. */
export function cleaningPages(tasks: Task[], periods: Frequency[], rows = ROWS): Block[][] {
  const shown = periods.length ? FREQUENCIES.filter((f) => periods.includes(f)) : FREQUENCIES
  const blocks = shown.map((key) => ({ key, items: tasks.filter((t) => t.frequency === key) }))
  return paginate(blocks, rows).map((page) => page.map(({ key, items }) => ({ frequency: key, tasks: items })))
}
