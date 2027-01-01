import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import type { Language, Settings } from '../../shared/types'
import { iso, parts } from '../../shared/dates'
import en from '../locales/en.json'
import fr from '../locales/fr.json'

export async function initI18n(language: Language) {
  i18n.on('languageChanged', (l) => (document.documentElement.lang = l))
  await i18n.use(initReactI18next).init({
    resources: { en: { translation: en }, fr: { translation: fr } },
    lng: language,
    fallbackLng: 'en',
    interpolation: { escapeValue: false }
  })
}

const format = (date: Date, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(i18n.language === 'fr' ? 'fr-CA' : 'en-CA', { ...options, timeZone: 'UTC' }).format(date)

export const formatDate = (date: string, options: Intl.DateTimeFormatOptions) => {
  const [y, m, d] = parts(date)
  return format(new Date(Date.UTC(y, m - 1, d)), options)
}
/** 'HH:MM', as stored, written in the chosen format; '' stays ''. */
export const formatTime = (time: string, timeFormat: Settings['timeFormat']) => {
  if (!time || timeFormat === '24') return time
  const [h, m] = time.split(':').map(Number)
  return format(new Date(Date.UTC(2001, 0, 1, h, m)), { hour: 'numeric', minute: '2-digit', hour12: true })
}

export const monthName = (month: number, style: 'long' | 'short' | 'narrow' = 'long') =>
  formatDate(iso(2001, month, 1), { month: style })
// 7 January 2001 was a Sunday, so day 0 is Sunday.
export const weekdayName = (day: number, style: 'long' | 'short' | 'narrow' = 'long') =>
  formatDate(iso(2001, 1, 7 + day), { weekday: style })
