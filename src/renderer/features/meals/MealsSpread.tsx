import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MEAL_TYPES, type Journal, type Meal, type MealType } from '../../../shared/types'
import { chunk } from '../../../shared/filter'
import { today } from '../../../shared/dates'
import { Page } from '../../core/book/Page'
import { Slider, ViewSwitch } from '../../core/Browse'
import { formatDate } from '../../core/i18n'
import { DeleteButton, Modal } from '../../core/Modal'
import { api, useStore, type Ui } from '../../core/store'
import { sectionName } from '../registry'
import { MealForm } from './MealForm'
import { NO_MEAL_FILTER, visibleMeals, type MealFilter } from './filter'
import { Plate } from './Plate'

const PER_PAGE = 6

export const mealSpreads = (journal: Journal, ui: Ui) =>
  journal.settings.views.meals === 'slider' ? 1 : Math.max(1, Math.ceil(visibleMeals(journal.meals, ui.meals).length / (PER_PAGE * 2)))

const blank = (): Meal => ({
  id: 0, name: '', date: today(), type: 'dinner', status: 'done', picture: '', zoom: 1, x: 0, y: 0,
  ingredients: '', recipe: '', link: ''
})

export function MealsSpread({ spread }: { spread: number }) {
  const { t } = useTranslation()
  const { journal, ui, setUi, act, go } = useStore()
  const [openId, setOpenId] = useState<number | null>(null)
  const [editing, setEditing] = useState<Meal | null>(null)
  const filter = ui.meals
  const meals = visibleMeals(journal.meals, filter)
  const pages = chunk(meals, PER_PAGE)
  const slider = journal.settings.views.meals === 'slider'
  const open = journal.meals.find((m) => m.id === openId)
  const long = (d: string) => (d ? formatDate(d, { day: 'numeric', month: 'long', year: 'numeric' }) : '')
  const years = [...new Set(journal.meals.map((m) => m.date.slice(0, 4)).filter(Boolean))].sort().reverse()

  const change = (patch: Partial<MealFilter>) => {
    setUi((u) => ({ ...u, meals: { ...u.meals, ...patch } }))
    go('meals', 0)
  }

  const table = (list: Meal[] = []) => (
    <div className="table">
      {list.map((m) => (
        <button key={m.id} className="place" onClick={() => setOpenId(m.id)}>
          <Plate crop={m} name={m.name} />
          <strong>{m.name}</strong>
          <small>{t(`meals.type.${m.type}`)}{m.date && ` · ${formatDate(m.date, { day: 'numeric', month: 'short' })}`}</small>
        </button>
      ))}
    </div>
  )

  return (
    <>
      <Page side="left">
        <header className="page-title">
          <h1>{sectionName('meals', journal.settings, t)}</h1>
          <div className="row tools">
            <button className="primary" onClick={() => setEditing(blank())}>+ {t('meals.add')}</button>
            <ViewSwitch section="meals" />
          </div>
          <p className="hint">{t('filter.count', { shown: meals.length, total: journal.meals.length })}</p>
        </header>
        {!slider && <div className="page-body">{table(pages[spread * 2])}</div>}
      </Page>
      <Page side="right">
        <header className="page-title">
          <input type="search" value={filter.query} placeholder={t('meals.search')} aria-label={t('meals.search')} onChange={(e) => change({ query: e.target.value })} />
          <div className="filters">
            <select aria-label={t('meals.mealType')} value={filter.type} onChange={(e) => change({ type: e.target.value as MealType | '' })}>
              <option value="">{t('meals.anyType')}</option>
              {MEAL_TYPES.map((type) => <option key={type} value={type}>{t(`meals.type.${type}`)}</option>)}
            </select>
            <select aria-label={t('fields.status')} value={filter.status} onChange={(e) => change({ status: e.target.value as Meal['status'] | '' })}>
              <option value="">{t('filter.anyStatus')}</option>
              {(['want', 'done'] as const).map((s) => <option key={s} value={s}>{t(`meals.status.${s}`)}</option>)}
            </select>
            <select aria-label={t('filter.year')} value={filter.year} onChange={(e) => change({ year: e.target.value })}>
              <option value="">{t('filter.anyYear')}</option>
              {years.map((y) => <option key={y}>{y}</option>)}
            </select>
            <button onClick={() => change(NO_MEAL_FILTER)} disabled={JSON.stringify(filter) === JSON.stringify(NO_MEAL_FILTER)}>{t('filter.clear')}</button>
          </div>
        </header>
        {!slider && <div className="page-body">{table(pages[spread * 2 + 1])}</div>}
      </Page>
      {slider && <Slider pages={pages} render={table} />}

      {open && !editing && (
        <Modal title={open.name} onClose={() => setOpenId(null)}>
          <div className="item-view">
            <Plate crop={open} name={open.name} />
            <div>
              <dl>
                <div><dt>{t('meals.mealType')}</dt><dd>{t(`meals.type.${open.type}`)}</dd></div>
                <div><dt>{t('fields.status')}</dt><dd>{t(`meals.status.${open.status}`)}</dd></div>
                {open.date && <div><dt>{t('fields.date')}</dt><dd>{long(open.date)}</dd></div>}
              </dl>
              {open.ingredients && <><h3>{t('meals.ingredients')}</h3><p className="text">{open.ingredients}</p></>}
              {open.recipe && <><h3>{t('meals.recipe')}</h3><p className="text">{open.recipe}</p></>}
              {open.link && <button className="link file" title={open.link} onClick={() => void api.openRecipe(open.id)}>{t('meals.openRecipe')}</button>}
            </div>
          </div>
          <div className="actions">
            <DeleteButton name={open.name} onConfirm={() => { setOpenId(null); void act(api.deleteRecord('meal', open.id)) }} />
            <button className="primary" onClick={() => setEditing(open)}>{t('common.edit')}</button>
          </div>
        </Modal>
      )}
      {editing && <MealForm initial={editing} onClose={() => setEditing(null)} />}
    </>
  )
}
