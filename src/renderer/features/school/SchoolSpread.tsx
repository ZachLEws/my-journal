import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Course, Work } from '../../../shared/types'
import { Page } from '../../core/book/Page'
import { progressOf } from '../../../shared/progress'
import { formatDate } from '../../core/i18n'
import { Grip } from '../../core/Grip'
import { Icon } from '../../core/icons'
import { courseColorOf } from '../calendar/colors'
import { DeleteButton } from '../../core/Modal'
import { api, useStore } from '../../core/store'
import { sectionName } from '../registry'
import { CourseForm, WorkForm } from './forms'
import { Links } from './Links'
import { listPages, listSpreads, workSpread } from './pages'
import { WorkSpread } from './WorkSpread'

export function SchoolSpread({ spread }: { spread: number }) {
  const { t } = useTranslation()
  const { journal, act, go } = useStore()
  const [course, setCourse] = useState<Course | null>(null)
  const [work, setWork] = useState<Work | null>(null)

  const lists = listSpreads(journal)
  const shown = spread >= lists ? journal.works[spread - lists] : undefined
  if (shown) return <WorkSpread key={shown.id} work={shown} />

  const pages = listPages(journal)
  const short = (date: string) => (date ? formatDate(date, { day: 'numeric', month: 'short', year: 'numeric' }) : '')
  const blank = (courseId: number, kind: Work['kind']): Work => ({ id: 0, courseId, kind, title: '', date: '', notes: '', ideas: '' })

  /** Courses are ordered with the calendar categories: they trade the places they already have there. */
  const arrange = (courseIds: number[]) => {
    const top = journal.categories.filter((c) => c.parentId === null)
    const moved = courseIds.map((id) => top.find((c) => c.courseId === id)!.id)
    return api.reorder('categories', top.map((c) => (c.courseId ? moved.shift()! : c.id)))
  }

  const blocks = (page: ReturnType<typeof listPages>[number] = []) =>
    page.map(({ key, items }) => (
      <section key={key.id} className="course" data-course={key.name} data-sort="courses" data-id={key.id}>
        <h2 style={{ borderColor: courseColorOf(journal.categories, key.id) }}>
          <Grip list="categories" group="courses" id={key.id} ids={journal.courses.map((c) => c.id)} name={key.name} save={arrange} />
          <span>{key.name}</span>
          <button className="icon add-work" onClick={() => setWork(blank(key.id, 'work'))}>+ {t('school.work')}</button>
          <button className="icon add-exam" onClick={() => setWork(blank(key.id, 'exam'))}>+ {t('school.exam')}</button>
          <button className="icon" onClick={() => setCourse(key)} aria-label={`${t('common.edit')} ${key.name}`}><Icon name="edit" size={15} /></button>
          <DeleteButton small name={key.name} message={t('school.deleteCourse', { name: key.name })} onConfirm={() => void act(api.deleteRecord('course', key.id))} />
        </h2>
        {items.map((w) => {
          const { done } = progressOf(journal.todos.filter((todo) => todo.workId === w.id))
          return (
            <button key={w.id} className={`work-row ${w.kind}`} onClick={() => go('school', workSpread(journal, w.id))}>
              <span>{w.title}</span>
              <span className={`progress ${w.kind}`} role="progressbar" aria-label={t('school.progress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={done}>
                <i style={{ width: `${done}%` }} />
              </span>
              <b>{done}%</b>
              <small>{short(w.date)}</small>
            </button>
          )
        })}
      </section>
    ))

  return (
    <>
      <Page side="left">
        <header className="page-title">
          <h1>{sectionName('school', journal.settings, t)}</h1>
          <button className="primary" onClick={() => setCourse({ id: 0, name: '' })}>+ {t('school.addCourse')}</button>
          {!journal.courses.length && <p className="hint">{t('school.noCourse')}</p>}
        </header>
        <div className="page-body">{blocks(pages[spread * 2])}</div>
      </Page>
      <Page side="right">
        <header className="page-title"><Links /></header>
        <div className="page-body">{blocks(pages[spread * 2 + 1])}</div>
      </Page>
      {course && <CourseForm initial={course} onClose={() => setCourse(null)} />}
      {work && <WorkForm initial={work} onClose={() => setWork(null)} />}
    </>
  )
}
