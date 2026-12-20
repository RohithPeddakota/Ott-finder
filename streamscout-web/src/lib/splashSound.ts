// A short instrumental for the opening animation, synthesized in the browser (no audio file, no vocals, no licensed music).
// A soft pad swells under a few gentle bell notes in the Bhoopali scale (D E F# A B), then resolves on a D chord.

export const SPLASH_MUSIC_SECONDS = 8

const HZ = { D2: 73.42, A2: 110, D3: 146.83, Fs3: 185, A3: 220, D4: 293.66, E4: 329.63, Fs4: 369.99, A4: 440, B4: 493.88, D5: 587.33 }

function voice(ctx: BaseAudioContext, out: AudioNode, type: OscillatorType, freq: number, start: number, attack: number, hold: number, release: number, peak: number) {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.value = freq
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(peak, start + attack)
  gain.gain.setValueAtTime(peak, start + attack + hold)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + attack + hold + release)
  osc.connect(gain).connect(out)
  osc.start(start)
  osc.stop(start + attack + hold + release + 0.05)
}

/** Schedules the whole piece on `ctx`, starting at `t0`, and connects it to `out`. */
export function scheduleSplashMusic(ctx: BaseAudioContext, out: AudioNode, t0: number) {
  // Warm, soft tone: everything goes through a low-pass filter and a quiet echo.
  const tone = ctx.createBiquadFilter()
  tone.type = 'lowpass'
  tone.frequency.value = 1800
  const echo = ctx.createDelay(1)
  echo.delayTime.value = 0.34
  const fb = ctx.createGain()
  fb.gain.value = 0.35
  const wet = ctx.createGain()
  wet.gain.value = 0.3
  tone.connect(out)
  tone.connect(echo)
  echo.connect(fb).connect(echo)
  echo.connect(wet).connect(out)

  // Pad: low drone, then a D major chord that swells in and holds.
  voice(ctx, tone, 'sine', HZ.D2, t0, 2.0, 5.4, 1.4, 0.16)
  voice(ctx, tone, 'sine', HZ.A2, t0 + 0.6, 2.0, 4.6, 1.4, 0.1)
  for (const [i, f] of ([HZ.D3, HZ.Fs3, HZ.A3] as const).entries()) {
    voice(ctx, tone, 'triangle', f, t0 + 1.2 + i * 0.35, 2.4, 3.2, 1.6, 0.06)
    voice(ctx, tone, 'sine', f * 2, t0 + 1.4 + i * 0.35, 2.4, 3.0, 1.6, 0.03)
  }

  // Bells: a slow rising line that falls back to D, timed to the letters and tags.
  const line = [HZ.D4, HZ.Fs4, HZ.A4, HZ.B4, HZ.A4, HZ.Fs4, HZ.E4, HZ.Fs4, HZ.A4, HZ.D5]
  line.forEach((f, i) => {
    const at = t0 + 2.2 + i * 0.5
    voice(ctx, tone, 'sine', f, at, 0.012, 0.05, 1.7, i === line.length - 1 ? 0.13 : 0.09)
    voice(ctx, tone, 'sine', f * 2, at, 0.01, 0.02, 0.8, 0.025)
  })

  // Closing chord with the high D.
  voice(ctx, tone, 'triangle', HZ.D3, t0 + 6.0, 0.4, 0.8, 1.6, 0.07)
  voice(ctx, tone, 'triangle', HZ.A3, t0 + 6.0, 0.4, 0.8, 1.6, 0.05)
  voice(ctx, tone, 'sine', HZ.D4, t0 + 6.0, 0.4, 0.8, 1.6, 0.05)
}

export interface SplashSound {
  /** True when the browser lets audio play without a tap. */
  canAutoplay: boolean
  start: () => Promise<void>
  stop: () => void
}

export function createSplashSound(): SplashSound | null {
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return null
  let ctx: AudioContext
  try {
    ctx = new AC()
  } catch {
    return null
  }
  const master = ctx.createGain()
  master.gain.value = 0.8
  master.connect(ctx.destination)
  let started = false
  let stopped = false
  return {
    canAutoplay: ctx.state === 'running',
    async start() {
      if (started || stopped) return
      await ctx.resume().catch(() => undefined)
      if (ctx.state !== 'running' || stopped) return
      started = true
      scheduleSplashMusic(ctx, master, ctx.currentTime + 0.05)
    },
    stop() {
      if (stopped) return
      stopped = true
      const now = ctx.currentTime
      master.gain.cancelScheduledValues(now)
      master.gain.setValueAtTime(master.gain.value, now)
      master.gain.linearRampToValueAtTime(0.0001, now + 0.6)
      window.setTimeout(() => void ctx.close().catch(() => undefined), 800)
    },
  }
}
