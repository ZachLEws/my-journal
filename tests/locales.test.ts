import { expect, it } from 'vitest'
import en from '../src/renderer/locales/en.json'
import fr from '../src/renderer/locales/fr.json'

const keys = (o: object, prefix = ''): string[] =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [prefix + k] : keys(v, `${prefix}${k}.`)))

it('has the same texts in French and English', () => {
  expect(keys(fr).sort()).toEqual(keys(en).sort())
})
