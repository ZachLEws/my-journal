import { useEffect, useRef, useState, type TextareaHTMLAttributes } from 'react'

/** A text box that saves itself: shortly after typing stops, and when you leave it. */
export function AutoText({ value, onSave, ...props }: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> & {
  value: string
  onSave: (value: string) => void
}) {
  const [text, setText] = useState(value)
  const latest = useRef({ text, saved: value, onSave })
  latest.current.text = text
  latest.current.onSave = onSave
  const timer = useRef<number>(undefined)

  const flush = () => {
    window.clearTimeout(timer.current)
    const now = latest.current
    if (now.text === now.saved) return
    now.saved = now.text
    now.onSave(now.text)
  }
  // Turning the page or closing the window must not lose the last words.
  useEffect(() => {
    window.addEventListener('beforeunload', flush)
    return () => {
      window.removeEventListener('beforeunload', flush)
      flush()
    }
  }, [])

  return (
    <textarea
      {...props}
      value={text}
      onChange={(e) => {
        setText(e.target.value)
        window.clearTimeout(timer.current)
        timer.current = window.setTimeout(flush, 500)
      }}
      onBlur={flush}
    />
  )
}
