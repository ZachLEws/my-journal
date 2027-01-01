import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MEAL_TYPES, type Meal, type MealType } from '../../../shared/types'
import { webAddress } from '../../../shared/files'
import { api } from '../../core/store'
import { RecordForm } from '../school/forms'
import { Plate } from './Plate'

export function MealForm({ initial, onClose }: { initial: Meal; onClose: () => void }) {
  const { t } = useTranslation()
  const [meal, setMeal] = useState(initial)
  const set = (patch: Partial<Meal>) => setMeal((m) => ({ ...m, ...patch }))

  return (
    <RecordForm kind="meal" title={t(initial.id ? 'meals.edit' : 'meals.add')} record={meal} onClose={onClose}>
      <div className="meal-form">
        <div className="form-cover">
          <Plate crop={meal} name={meal.name} onMove={set} />
          <button type="button" onClick={() => void api.pickCover().then((picture) => picture && set({ picture, zoom: 1, x: 0, y: 0 }))}>
            {t('fields.chooseCover')}
          </button>
          {meal.picture && (
            <>
              <label>
                {t('meals.zoom')}
                <input type="range" min={1} max={3} step={0.01} value={meal.zoom} onChange={(e) => set({ zoom: Number(e.target.value) })} />
              </label>
              <p className="hint">{t('meals.dragHint')}</p>
              <button type="button" onClick={() => set({ picture: '' })}>{t('fields.removeCover')}</button>
            </>
          )}
        </div>
        <div className="fields">
          <label className="wide">
            {t('fields.name')}
            <input required value={meal.name} onChange={(e) => set({ name: e.target.value })} />
          </label>
          <label>
            {t('fields.date')}
            <input type="date" value={meal.date} onChange={(e) => set({ date: e.target.value })} />
          </label>
          <label>
            {t('meals.mealType')}
            <select value={meal.type} onChange={(e) => set({ type: e.target.value as MealType })}>
              {MEAL_TYPES.map((type) => <option key={type} value={type}>{t(`meals.type.${type}`)}</option>)}
            </select>
          </label>
          <label className="wide">
            {t('fields.status')}
            <select value={meal.status} onChange={(e) => set({ status: e.target.value as Meal['status'] })}>
              {(['want', 'done'] as const).map((s) => <option key={s} value={s}>{t(`meals.status.${s}`)}</option>)}
            </select>
          </label>
          <label className="wide">
            {t('meals.ingredients')}
            <textarea rows={4} value={meal.ingredients} onChange={(e) => set({ ingredients: e.target.value })} />
          </label>
          <label className="wide">
            {t('meals.recipe')}
            <textarea rows={4} value={meal.recipe} onChange={(e) => set({ recipe: e.target.value })} />
          </label>
          <label className="wide">
            {t('meals.link')}
            <input
              value={meal.link}
              placeholder="https://"
              onChange={(e) => {
                e.target.setCustomValidity(!e.target.value.trim() || webAddress(e.target.value) ? '' : t('school.badAddress'))
                set({ link: e.target.value })
              }}
            />
          </label>
        </div>
      </div>
    </RecordForm>
  )
}
