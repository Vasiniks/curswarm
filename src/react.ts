import { useEffect, useRef, useState, type RefObject } from 'react'
import { curswarm, type Swarm } from './swarm.js'
import type { Options } from './types.js'

/**
 * const [ref, swarm] = useCurswarm<HTMLDivElement>({ autoplay: 'visible' })
 * Options are read once, when the component mounts. Use swarm.set() to change them later.
 */
export function useCurswarm<T extends HTMLElement>(options: Options & { scrub?: boolean } = {}): [RefObject<T | null>, Swarm | null] {
  const ref = useRef<T>(null)
  const initial = useRef(options)
  const [swarm, setSwarm] = useState<Swarm | null>(null)
  useEffect(() => {
    if (!ref.current) return
    const { scrub, ...rest } = initial.current
    const s = curswarm(ref.current, rest)
    if (scrub) s.scrub()
    setSwarm(s)
    return () => s.destroy()
  }, [])
  return [ref, swarm]
}
