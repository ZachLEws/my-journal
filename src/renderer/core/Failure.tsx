import { Component, type ReactNode } from 'react'

/** Shown instead of an empty window. In both languages: the chosen one may be what could not be read. */
export function Failure() {
  return (
    <div className="failure" role="alert">
      <p>The journal could not be shown. Nothing was erased.</p>
      <p lang="fr">Le journal n’a pas pu s’afficher. Rien n’a été effacé.</p>
      <div className="actions">
        <button onClick={() => location.reload()}>Try again · Réessayer</button>
        <button onClick={() => void window.journal.exportBackup()}>Backup · Sauvegarde</button>
        {!window.phone && <button onClick={() => window.shell.send('close')}>Close · Fermer</button>}
      </div>
    </div>
  )
}

export class Safety extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? <Failure /> : this.props.children
  }
}
