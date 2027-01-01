import { coverUrl } from './items'
import { LocalImage } from './LocalImage'

export function Cover({ cover, title }: { cover: string; title: string }) {
  return cover ? (
    <LocalImage className="cover" src={coverUrl(cover)} alt={title} draggable={false} />
  ) : (
    <span className="cover placeholder">{title}</span>
  )
}
