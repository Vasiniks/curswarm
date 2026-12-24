import type { Job, Order, Point, Step, Timeline } from './types.js'

export const ROW = 96
export const EXIT = 1.3

/** Small seeded generator (mulberry32), so a build always plays out the same way. */
export function random(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function jobLength(job: Job): number {
  switch (job.kind) {
    case 'text': return 0.18 + Math.min(1.3, job.chars * 0.022)
    case 'media': return 0.75
    case 'copy': return 0.55
    default: return 0.32 + Math.min(0.4, Math.hypot(job.w, job.h) / 2600)
  }
}

export function jobStart(job: Job): Point {
  if (job.kind === 'copy' && job.master) {
    return { x: job.master.x + job.master.w * 0.6, y: job.master.y + job.master.h * 0.6 }
  }
  return { x: job.x, y: job.y }
}

export function jobEnd(job: Job): Point {
  if (job.kind === 'copy') return { x: job.x + job.w * 0.6, y: job.y + job.h * 0.6 }
  if (job.kind === 'text' && job.textEnd) return job.textEnd
  return { x: job.x + job.w, y: job.y + job.h }
}

export function autoCursors(jobs: number): number {
  return Math.max(2, Math.min(12, Math.round(2 + jobs / 7)))
}

/** Like a real hand: a short pause to aim, then time that grows slowly with distance. */
const travelTime = (a: Point, b: Point) => 0.12 + Math.sqrt(Math.hypot(a.x - b.x, a.y - b.y)) / 62

function priority(jobs: Job[], order: Order, width: number, height: number, rand: () => number): Float64Array {
  const p = new Float64Array(jobs.length)
  for (const j of jobs) {
    if (typeof order === 'function') p[j.id] = order(j)
    else if (order === 'scatter') p[j.id] = rand()
    else if (order === 'center') p[j.id] = Math.hypot(j.x + j.w / 2 - width / 2, j.y + j.h / 2 - height / 2)
    else p[j.id] = Math.floor(j.y / ROW) * 1e5 + j.x
  }
  return p
}

/**
 * Hand every job to a cursor. The result is a fixed timeline: where everything is at a given
 * moment depends only on the time, which is what makes it possible to seek, reverse and scrub.
 */
export function schedule(
  jobs: Job[],
  opts: { cursors: number; order: Order; width: number; height: number; seed: number },
): Timeline {
  const rand = random(opts.seed)
  const count = Math.max(1, Math.floor(opts.cursors))
  const lanes: Step[][] = Array.from({ length: count }, () => [])
  const steps: Step[] = new Array(jobs.length)
  const rank = priority(jobs, opts.order, opts.width, opts.height, rand)
  const queue = jobs.map((j) => j.id).sort((a, b) => rank[a] - rank[b] || a - b)

  // Cursors come in from around the edges, one shortly after another.
  const cursors = lanes.map((_, i) => {
    const side = i % 3
    const f = (i + 0.5) / count
    const at: Point =
      side === 0 ? { x: opts.width * f, y: -60 }
      : side === 1 ? { x: opts.width + 60, y: opts.height * f }
      : { x: -60, y: opts.height * (1 - f) }
    return { free: i * 0.12, at, busy: undefined as Point | undefined }
  })

  // Everybody wants some room. Work next to a colleague is left for later, if there is any elsewhere.
  const room = 0.75 * Math.sqrt((opts.width * opts.height) / count) || 1
  const crowd = (job: Job, me: number) => {
    let sum = 0
    for (let i = 0; i < count; i++) {
      const o = cursors[i].busy
      if (i !== me && o) sum += Math.exp(-(((job.x + job.w / 2 - o.x) ** 2 + (job.y + job.h / 2 - o.y) ** 2) / (room * room)))
    }
    return sum
  }
  const lookahead = count * 6 + 8
  while (queue.length) {
    let c = 0
    for (let i = 1; i < count; i++) if (cursors[i].free < cursors[c].free) c = i
    const cur = cursors[c]

    let best = -1
    let bestCost = Infinity
    let bestStart = 0
    let seen = 0
    for (let q = 0; q < queue.length; q++) {
      const job = jobs[queue[q]]
      let ready = 0
      let blocked = false
      for (const d of job.deps) {
        if (!steps[d]) { blocked = true; break }
        if (steps[d].end > ready) ready = steps[d].end
      }
      if (blocked) continue
      const start = Math.max(ready, cur.free + travelTime(cur.at, jobStart(job)))
      const cost = start + seen * 0.03 + crowd(job, c) * 1.6
      if (cost < bestCost) { bestCost = cost; best = q; bestStart = start }
      if (++seen >= lookahead) break
    }
    if (best < 0) throw new Error('curswarm: jobs depend on each other in a loop')

    const job = jobs[queue.splice(best, 1)[0]]
    const from = cur.at
    const to = jobStart(job)
    const dist = Math.hypot(from.x - to.x, from.y - to.y)
    const end = bestStart + jobLength(job)
    const swoop = (): Point => {
      const a = rand() * Math.PI * 2
      const m = Math.min(560, 120 + dist * 1.1) * (0.6 + rand() * 0.8)
      return { x: Math.cos(a) * m, y: Math.sin(a) * m }
    }
    const step: Step = {
      job: job.id, cursor: c,
      // Time to spare is spent flying a wider curve, never waiting.
      leave: Math.max(cur.free, bestStart - 1.5),
      start: bestStart, end, from, to,
      out: swoop(), in: swoop(),
    }
    steps[job.id] = step
    lanes[c].push(step)
    cur.free = end + 0.04 + rand() * 0.08
    cur.at = jobEnd(job)
    cur.busy = { x: job.x + job.w / 2, y: job.y + job.h / 2 }
  }

  let built = 0
  for (const s of steps) if (s.end > built) built = s.end
  return { steps, lanes, built, total: built + EXIT }
}
