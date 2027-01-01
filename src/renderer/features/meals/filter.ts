import type { Meal, MealType } from '../../../shared/types'
import { plain } from '../../../shared/filter'

export interface MealFilter { query: string; type: MealType | ''; status: Meal['status'] | ''; year: string }
export const NO_MEAL_FILTER: MealFilter = { query: '', type: '', status: '', year: '' }

/** Newest first. */
export function visibleMeals(meals: Meal[], f: MealFilter) {
  const words = plain(f.query).split(/\s+/).filter(Boolean)
  return meals
    .filter((m) => {
      const text = plain([m.name, m.ingredients, m.recipe, m.date.slice(0, 4)].join(' '))
      return (
        words.every((w) => text.includes(w)) &&
        (!f.type || m.type === f.type) &&
        (!f.status || m.status === f.status) &&
        (!f.year || m.date.startsWith(f.year))
      )
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
}
