import type { Frequency, Furniture, SchoolColors, Theme } from './types'

export const DEFAULT_THEME: Theme = { paper: '#fdeef1', accent: '#b8466a', binding: '#a8516e', ink: '#4a2a36' }
export const DEFAULT_FURNITURE: Furniture = { bookcase: '#b9788a', film: '#3d222c' }

export const PERIOD_COLORS: Record<Frequency, string> = {
  daily: '#c2577a', weekly: '#7b8f5e', biweekly: '#4f8a8b', twoofthree: '#5b7f6a', monthly: '#6f7fb8', bimonthly: '#8b6a96',
  quarterly: '#c07a45', fourmonthly: '#a8785f', semiannual: '#b0567a', yearly: '#b8892f', custom: '#7d6b74'
}

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

/** `share` of the first color, the rest of the second. */
export function mix(a: string, b: string, share: number) {
  const other = channels(b)
  return `#${channels(a).map((v, i) => Math.round(v * share + other[i] * (1 - share)).toString(16).padStart(2, '0')).join('')}`
}

/** Dark or white writing, whichever reads better on a color. */
export function textOn(background: string) {
  const [r, g, b] = channels(background)
  return 0.299 * r + 0.587 * g + 0.114 * b > 125 ? '#2b1720' : '#ffffff'
}

const TAB_SHADES = [0.6, 0.4, 0.75, 0.28]
/** A bookmark without a color of its own takes a shade of the accent. */
export const tabShade = (theme: Theme, index: number) => mix(theme.accent, theme.paper, TAB_SHADES[index % TAB_SHADES.length])

export const DEFAULT_SCHOOL: SchoolColors = { work: '#4a6fb5', exam: '#c0392b' }

const COURSE_COLORS = ['#2e8b57', '#d9822b', '#7b4fa3', '#138d90', '#b8892f', '#c2577a', '#5d6d1e', '#8a5a44']

/** Colors a person could not tell apart. */
export function tooClose(a: string, b: string) {
  const other = channels(b)
  return Math.hypot(...channels(a).map((v, i) => v - other[i])) < 45
}

/** A color for a new course: one no other course has, and that the work and exam dots stand out on. */
export function courseColor(used: string[], school: SchoolColors) {
  const free = COURSE_COLORS.filter((c) => !tooClose(c, school.work) && !tooClose(c, school.exam))
  return free.find((c) => !used.includes(c)) ?? free[used.length % free.length] ?? COURSE_COLORS[0]
}
