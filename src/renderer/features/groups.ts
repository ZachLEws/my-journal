import type { TFunction } from 'i18next'
import type { Group, Settings } from '../../shared/types'

export const DEFAULT_GROUPS: Group[] = [
  { id: 'planning', sections: ['calendar', 'mood', 'cleaning'] },
  { id: 'school', sections: ['school'] },
  { id: 'collections', sections: ['cinema', 'library', 'music', 'meals'] },
  { id: 'writing', sections: ['brain', 'notes', 'victories', 'memories'] }
]
const MOVABLE = DEFAULT_GROUPS.flatMap((g) => g.sections)

/** The bookmarks as arranged by dragging; anything new goes into its usual group. */
export function groupLayout(settings: Pick<Settings, 'groups' | 'order'>): Group[] {
  if (!settings.groups.length) return fromOldOrder(settings.order)

  const placed = new Set<string>()
  const ids = [...new Set([...settings.groups.map((g) => g.id), ...DEFAULT_GROUPS.map((g) => g.id)])]
  const layout = ids
    .filter((id) => DEFAULT_GROUPS.some((g) => g.id === id))
    .map((id) => {
      const stored = settings.groups.find((g) => g.id === id)?.sections ?? []
      const sections = stored.filter((s) => MOVABLE.includes(s) && !placed.has(s))
      sections.forEach((s) => placed.add(s))
      return { id, sections }
    })
  for (const group of DEFAULT_GROUPS) {
    const missing = group.sections.filter((s) => !placed.has(s))
    layout.find((g) => g.id === group.id)!.sections.push(...missing)
  }
  return layout
}

/** Version 3 kept one flat order; it is followed inside each group and between the groups it mentions. */
function fromOldOrder(order: string[]): Group[] {
  const at = (id: string) => (order.includes(id) ? order.indexOf(id) : Infinity)
  const groups = DEFAULT_GROUPS.map((g) => ({ id: g.id, sections: [...g.sections].sort((a, b) => (at(a) === at(b) ? 0 : at(a) - at(b))) }))
  const first = (g: Group) => Math.min(...g.sections.map(at))
  const known = groups.filter((g) => first(g) < Infinity).sort((a, b) => first(a) - first(b))
  // Groups that are entirely new keep their usual place.
  return groups.map((g) => (first(g) < Infinity ? known.shift()! : g))
}

/** A group holding one section is simply that section's bookmark. */
export const groupKey = (group: Group) => (group.sections.length === 1 ? group.sections[0] : `group:${group.id}`)

export const groupName = (group: Group, settings: Settings, t: TFunction) =>
  settings.names[groupKey(group)] ?? (group.sections.length === 1 ? t(`nav.${group.sections[0]}`) : t(`group.${group.id}`))
