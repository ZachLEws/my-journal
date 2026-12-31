export function Stars({ value, onChange }: { value: number; onChange?: (value: number) => void }) {
  return (
    <span className="stars" role="img" aria-label={`${value}/5`}>
      {[1, 2, 3, 4, 5].map((n) =>
        onChange ? (
          // Clicking the current rating again clears it.
          <button type="button" key={n} className={n <= value ? 'lit' : ''} onClick={() => onChange(n === value ? 0 : n)}>★</button>
        ) : (
          <span key={n} className={n <= value ? 'lit' : ''}>★</span>
        )
      )}
    </span>
  )
}
