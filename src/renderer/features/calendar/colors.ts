import type { Category } from '../../../shared/types'

export const PLAIN = '#9b8a90'

/** A subcategory shows its parent's color. */
export function colorOf(categories: Category[], id: number | null) {
  const category = categories.find((c) => c.id === id)
  if (!category) return PLAIN
  return (categories.find((c) => c.id === category.parentId) ?? category).color
}

export const courseColorOf = (categories: Category[], courseId: number) =>
  categories.find((c) => c.courseId === courseId)?.color ?? PLAIN

/** Each category followed by its subcategories. */
export const tree = (categories: Category[]) =>
  categories.filter((c) => c.parentId === null).map((c) => ({ category: c, subs: categories.filter((s) => s.parentId === c.id) }))
