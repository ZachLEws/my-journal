import { useCallback, useEffect, useState } from 'react'
import type { Client } from '../../shared/types'

declare global {
  interface Window {
    journal: Client
  }
}

export const api = window.journal

/** Loads data and returns it with a function that loads it again. */
export function useLoad<T>(load: () => Promise<T>, initial: T, deps: unknown[] = []) {
  const [data, setData] = useState(initial)
  const [version, setVersion] = useState(0)
  useEffect(() => {
    let current = true
    void load().then((value) => current && setData(value))
    return () => {
      current = false
    }
  }, [version, ...deps])
  const reload = useCallback(() => setVersion((v) => v + 1), [])
  return [data, reload] as const
}
