/** What the window shows, in design pixels: the open book, its bookmarks and room for the shadow. */
export const TABS = 176
export const MARGIN = 24
export const CANVAS = { width: 540 * 2 + TABS + MARGIN * 2, height: 740 + MARGIN * 2 }
export const MIN_WIDTH = 880

/** What the page can ask of its window. */
export type WindowAction =
  | 'minimize'
  | 'maximize'
  | 'close'
  | 'passthrough' // let clicks reach what is behind the window
  | 'grab' // start of a move or resize
  | 'move'
  | 'resize'
