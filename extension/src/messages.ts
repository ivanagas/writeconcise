import type { Range } from '../../src/lib/analysis'

// What the page tells the panel. Each text has a number, so that highlights
// for an older one are ignored.
export type FromPage =
  | { type: 'text'; source: 'doc' | 'field'; text: string; version: number }
  | { type: 'no field' }
  | { type: 'unreadable' }

export type ToPage =
  | { type: 'highlight'; ranges: Range[]; version: number }
  | { type: 'refresh' }

export interface Watcher {
  highlight?: (ranges: Range[], version: number) => void
  refresh?: () => void
  stop: () => void
}

export type Send = (message: FromPage) => void
