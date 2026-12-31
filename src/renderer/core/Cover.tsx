import { coverUrl } from './items'

export function Cover({ cover, title }: { cover: string; title: string }) {
  return cover ? (
    <img className="cover" src={coverUrl(cover)} alt={title} draggable={false} />
  ) : (
    <span className="cover placeholder">{title}</span>
  )
}
