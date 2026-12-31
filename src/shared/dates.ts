// Dates are 'YYYY-MM-DD' strings. Arithmetic is done in UTC so daylight saving never shifts a day.
const DAY = 86_400_000
const pad = (n: number) => String(n).padStart(2, '0')

export const iso = (year: number, month: number, day: number) => `${year}-${pad(month)}-${pad(day)}`
export const parts = (date: string) => date.split('-').map(Number) as [number, number, number]
const utc = (date: string) => {
  const [y, m, d] = parts(date)
  return Date.UTC(y, m - 1, d)
}
export const addDays = (date: string, n: number) => new Date(utc(date) + n * DAY).toISOString().slice(0, 10)
export const daysBetween = (from: string, to: string) => Math.round((utc(to) - utc(from)) / DAY)
export const weekday = (date: string) => new Date(utc(date)).getUTCDay()
export const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate()
export const addMonths = (date: string, n: number) => {
  const [y, m, d] = parts(date)
  const total = y * 12 + (m - 1) + n
  const year = Math.floor(total / 12)
  const month = total - year * 12 + 1
  return iso(year, month, Math.min(d, daysInMonth(year, month)))
}
export const today = () => {
  const now = new Date()
  return iso(now.getFullYear(), now.getMonth() + 1, now.getDate())
}
