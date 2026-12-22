import { describe, expect, it } from 'vitest'
import { autoCursors, EXIT, schedule } from '../src/schedule'
import type { Job } from '../src/types'

const job = (id: number, over: Partial<Job> = {}): Job => ({
  id, kind: 'box', x: (id % 5) * 100, y: Math.floor(id / 5) * 100, w: 80, h: 60, deps: [], chars: 0, size: 0, ...over,
})
const base = { cursors: 4, order: 'reading' as const, width: 500, height: 800, seed: 1 }
const forty = Array.from({ length: 40 }, (_, i) => job(i, i % 5 ? { deps: [i - (i % 5)] } : {}))

describe('schedule', () => {
  it('gives every job to exactly one cursor', () => {
    const t = schedule(forty, base)
    expect(t.lanes.flat().map((s) => s.job).sort((a, b) => a - b)).toEqual(forty.map((j) => j.id))
  })

  it('never starts a job before the ones it depends on are finished', () => {
    const t = schedule(forty, base)
    for (const j of forty) for (const d of j.deps) expect(t.steps[j.id].start).toBeGreaterThanOrEqual(t.steps[d].end)
  })

  it('never has one cursor doing two things at once', () => {
    for (const lane of schedule(forty, base).lanes) {
      for (let i = 1; i < lane.length; i++) {
        expect(lane[i].leave).toBeGreaterThanOrEqual(lane[i - 1].end)
        expect(lane[i].start).toBeGreaterThanOrEqual(lane[i].leave)
      }
    }
  })

  it('is identical for the same seed and different for another', () => {
    expect(schedule(forty, base)).toEqual(schedule(forty, base))
    expect(schedule(forty, { ...base, seed: 2 })).not.toEqual(schedule(forty, base))
  })

  it('finishes sooner with more cursors', () => {
    expect(schedule(forty, { ...base, cursors: 10 }).built).toBeLessThan(schedule(forty, { ...base, cursors: 1 }).built)
  })

  it('handles an empty page and a single cursor', () => {
    expect(schedule([], base).total).toBe(EXIT)
    expect(schedule([job(0)], { ...base, cursors: 1 }).steps).toHaveLength(1)
  })

  it('accepts a custom order', () => {
    const t = schedule(forty.map((j) => ({ ...j, deps: [] })), { ...base, cursors: 1, order: (j) => -j.id })
    expect(t.lanes[0][0].job).toBeGreaterThan(30)
  })

  it('refuses circular dependencies instead of hanging', () => {
    expect(() => schedule([job(0, { deps: [1] }), job(1, { deps: [0] })], base)).toThrow(/loop/)
  })

  it('schedules 3000 jobs quickly', () => {
    const many = Array.from({ length: 3000 }, (_, i) => job(i))
    const t0 = performance.now()
    schedule(many, { ...base, cursors: 12 })
    expect(performance.now() - t0).toBeLessThan(400)
  })

  it('picks a sensible number of cursors', () => {
    expect(autoCursors(0)).toBe(2)
    expect(autoCursors(500)).toBe(12)
  })
})
