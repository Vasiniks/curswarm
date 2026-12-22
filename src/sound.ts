/** Three tiny synthesised sounds. Nothing is downloaded. */
export class Sound {
  on = false
  private ctx?: AudioContext
  private last = 0

  enable(on: boolean): void {
    this.on = on
    if (!on) return
    this.ctx ??= new AudioContext()
    void this.ctx.resume()
  }

  /** `pan` runs from -1 (left) to 1 (right). */
  play(kind: 'key' | 'click' | 'drop', pan: number): void {
    const ctx = this.ctx
    if (!this.on || !ctx || ctx.state !== 'running') return
    const t = ctx.currentTime
    if (kind === 'key' && t - this.last < 0.035) return
    this.last = t
    const [freq, length, gain] = kind === 'key' ? [1900 + Math.random() * 700, 0.018, 0.022] : kind === 'click' ? [820, 0.035, 0.05] : [330, 0.09, 0.07]
    const osc = ctx.createOscillator()
    const vol = ctx.createGain()
    const side = ctx.createStereoPanner()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(freq, t)
    osc.frequency.exponentialRampToValueAtTime(freq * 0.6, t + length)
    vol.gain.setValueAtTime(gain, t)
    vol.gain.exponentialRampToValueAtTime(0.0001, t + length)
    side.pan.value = Math.max(-1, Math.min(1, pan)) * 0.7
    osc.connect(vol).connect(side).connect(ctx.destination)
    osc.start(t)
    osc.stop(t + length + 0.01)
  }

  close(): void {
    this.on = false
    void this.ctx?.close()
    this.ctx = undefined
  }
}
