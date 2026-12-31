import { createContext, useContext, type ReactNode } from 'react'

export const PAGE = { width: 540, height: 740 }

/** The number of the left-hand page of the open spread. */
export const PageNumber = createContext(1)

export function Page({ side, children }: { side: 'left' | 'right'; children?: ReactNode }) {
  const number = useContext(PageNumber) + (side === 'right' ? 1 : 0)
  return (
    <section className={`page ${side}`}>
      {children}
      <span className="page-number">{number}</span>
    </section>
  )
}
