/** A to-do counts for its percentage; those without one share what is left. */
export interface Weighted { id: number; percent: number | null; done: boolean }

const taken = (todos: Weighted[]) => todos.reduce((sum, t) => sum + (t.percent ?? 0), 0)

export function progressOf(todos: Weighted[]) {
  const blanks = todos.filter((t) => t.percent === null).length
  const total = taken(todos)
  // With no blank item to absorb the rest, the percentages are scaled up to 100.
  const scaled = blanks === 0 && todos.length > 0 && total < 99.999
  const each = blanks ? Math.max(0, 100 - total) / blanks : 0
  const shares = todos.map((t) => (t.percent === null ? each : scaled ? (t.percent * 100) / total : t.percent))
  const done = Math.round(todos.reduce((sum, t, i) => sum + (t.done ? shares[i] : 0), 0))
  return { shares, scaled, done }
}

/** Whether item `id` (0 for a new one) can take this percentage without the total passing 100. */
export function fits(todos: Weighted[], id: number, percent: number | null) {
  const others = todos.filter((t) => t.id !== id)
  const total = taken(others) + (percent ?? 0)
  const blanks = others.filter((t) => t.percent === null).length + (percent === null ? 1 : 0)
  if (percent !== null && !(percent > 0)) return false
  // Blank items need something left to share.
  // Decimals do not add up exactly: 0.2 + 83.9 + 15.9 gives slightly more than 100.
  return blanks ? total < 100 - 1e-9 : total <= 100 + 1e-9
}
