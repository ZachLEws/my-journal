import type { Item, ItemType } from '../../shared/types'

export const emptyItem = (type: ItemType): Item => ({
  id: 0, type, title: '', creator: '', cover: '', genre: '', date: '',
  description: '', comments: '', rating: 0, status: 'want'
})

export const coverUrl = (cover: string) => (!cover ? '' : cover.startsWith('https:') ? cover : `cover://local/${cover}`)
