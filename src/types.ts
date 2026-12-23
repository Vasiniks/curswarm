export type JobKind = 'box' | 'text' | 'media' | 'copy'

/** A point in the target's own coordinate space (its top-left corner is 0,0). */
export interface Point { x: number; y: number }

export interface Job {
  id: number
  kind: JobKind
  x: number
  y: number
  w: number
  h: number
  /** Ids of jobs that must be finished before this one may start. Always lower than `id`. */
  deps: number[]
  /** Characters to type. Only set for text. */
  chars: number
  /** Font size in px. Only set for text. */
  size: number
  /** Where the last character ends. Only set for text. */
  textEnd?: Point
  /** The finished original this copy is dragged from. Only set for copies. */
  master?: { x: number; y: number; w: number; h: number }
}

/** One thing one cursor does, in natural seconds. */
export interface Step {
  job: number
  cursor: number
  /** When the cursor leaves its previous spot. */
  leave: number
  start: number
  end: number
  from: Point
  to: Point
  /** Directions the cursor swoops out in and arrives from, in px. */
  out: Point
  in: Point
}

export interface Timeline {
  /** Steps indexed by job id. */
  steps: Step[]
  /** Each cursor's steps in order. */
  lanes: Step[][]
  /** When the last job finishes. */
  built: number
  /** `built` plus the time the cursors need to leave. */
  total: number
}

export type Order = 'reading' | 'center' | 'scatter' | ((job: Readonly<Job>) => number)

export interface Options {
  /** How many cursors work at once, or 'auto' to match the size of the page. Default 'auto'. */
  cursors?: number | 'auto'
  /** Seconds for the whole build, whatever the page size. 'auto' picks a comfortable pace. */
  duration?: number | 'auto'
  /** Where the swarm begins. Default 'reading' (top to bottom). */
  order?: Order
  /** true: play as soon as possible. 'visible': play when scrolled into view. Default false. */
  autoplay?: boolean | 'visible'
  /** Name tags beside the cursors. Pass false for bare cursors. */
  names?: string[] | false
  colors?: string[]
  /** Cursor size multiplier. */
  scale?: number
  /** Comet trails behind the cursors. Default true. */
  trail?: boolean
  /** Small, faint companions that follow each cursor and do no work. 0 for none. Default 2. */
  flock?: number
  /** Faint outlines of everything that is still to be built. Pass a color to choose your own. Default false. */
  blueprint?: boolean | string
  /** Clicks and key taps, synthesised. Browsers only allow it after a user gesture. */
  sound?: boolean
  /** Cursors step aside for the visitor's own pointer. Default true. */
  shy?: boolean
  /** Same seed, same choreography. */
  seed?: number
  /** 'respect' shows the finished page to visitors who prefer reduced motion. Default 'respect'. */
  reducedMotion?: 'respect' | 'ignore'
  /** Element the cursor canvas is added to. Default document.body. */
  layer?: HTMLElement
}

export interface Events {
  /** The page has been measured and scheduled (again after a resize). */
  ready: { jobs: number; cursors: number }
  /** Progress moved. 0 is an empty canvas, 1 is your page. */
  progress: { progress: number; done: number; total: number }
  play: void
  pause: void
  /** Every element is in place and the cursors have left. */
  done: void
}
