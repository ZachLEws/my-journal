import type { Journal, Work } from '../../../shared/types'
import { paginate } from '../../../shared/paginate'

const ROWS = 13

const byDate = (a: Work, b: Work) => (a.date || '9999').localeCompare(b.date || '9999') || a.id - b.id

/** The list: each course with its work and exams, cut into pages. */
export function listPages(journal: Journal) {
  const blocks = [...journal.courses]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((course) => ({ key: course, items: journal.works.filter((w) => w.courseId === course.id).sort(byDate) }))
  return paginate(blocks, ROWS)
}

export const listSpreads = (journal: Journal) => Math.ceil(listPages(journal).length / 2)

/** After the list, every piece of work and every exam has its own double page. */
export const schoolSpreads = (journal: Journal) => listSpreads(journal) + journal.works.length
export const workSpread = (journal: Journal, id: number) => listSpreads(journal) + journal.works.findIndex((w) => w.id === id)
