import rainUrl from '../assets/sounds/rain.m4a'

/**
 * Quiet background sounds for the study room and the evening routine: a recording of rain at a window, and,
 * made in the browser, a crackling fire and a gentle chime when a round ends.
 */

type Layer = { gain: GainNode; stop: () => void }

let ctx: AudioContext | null = null
let master: GainNode | null = null
const layers: Partial<Record<'rain' | 'fire', Layer>> = {}

function audio() {
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain()
    master.gain.value = 0.5
    master.connect(ctx.destination)
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return { ctx, master: master! }
}

/** Call from a tap: browsers only allow sound that a tap has unlocked, and a chime may come much later. */
export function unlockAudio() {
  audio()
}

/** A few seconds of noise to loop: white for the fire's crackles, "brown" (deeper, softer) for its roar. */
function noiseBuffer(c: AudioContext, brown: boolean) {
  const length = c.sampleRate * 4
  const buffer = c.createBuffer(1, length, c.sampleRate)
  const data = buffer.getChannelData(0)
  let last = 0
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1
    if (brown) {
      last = (last + 0.02 * white) / 1.02
      data[i] = last * 3.5
    } else data[i] = white
  }
  return buffer
}

function loop(c: AudioContext, buffer: AudioBuffer) {
  const src = c.createBufferSource()
  src.buffer = buffer
  src.loop = true
  return src
}

/** How long the end of the rain blends into its beginning, so the loop can't be heard. */
const RAIN_BLEND_SECONDS = 4

/** The rain, as a loop without a seam: its last seconds fade out over its first ones fading in. */
export function seamless(c: BaseAudioContext, source: AudioBuffer, blendSeconds: number) {
  const blend = Math.floor(Math.min(blendSeconds, source.duration / 3) * source.sampleRate)
  const length = source.length - blend
  const out = c.createBuffer(source.numberOfChannels, length, source.sampleRate)
  for (let ch = 0; ch < source.numberOfChannels; ch++) {
    const from = source.getChannelData(ch)
    const to = out.getChannelData(ch)
    to.set(from.subarray(0, length))
    for (let i = 0; i < blend; i++) {
      const t = (i / blend) * (Math.PI / 2)
      to[i] = from[i] * Math.sin(t) + from[length + i] * Math.cos(t)
    }
  }
  return out
}

let rainLoop: Promise<AudioBuffer> | null = null
function loadRain(c: AudioContext) {
  rainLoop ??= fetch(rainUrl)
    .then((res) => {
      if (!res.ok) throw new Error('rain')
      return res.arrayBuffer()
    })
    .then((data) => c.decodeAudioData(data))
    .then((buffer) => seamless(c, buffer, RAIN_BLEND_SECONDS))
    .catch((e: unknown) => {
      // Offline: try again the next time it's turned on.
      rainLoop = null
      throw e
    })
  return rainLoop
}

function startRain(): Layer {
  const { ctx: c, master: out } = audio()
  const gain = c.createGain()
  gain.gain.value = 0
  // A little less hiss, as if the window were closed.
  const soft = c.createBiquadFilter()
  soft.type = 'highshelf'
  soft.frequency.value = 4500
  soft.gain.value = -9
  soft.connect(gain).connect(out)
  let src: AudioBufferSourceNode | null = null
  let stopped = false
  loadRain(c)
    .then((buffer) => {
      if (stopped) return
      src = loop(c, buffer)
      // Its own fade-in: the download may take longer than the layer's.
      const fade = c.createGain()
      fade.gain.setValueAtTime(0, c.currentTime)
      fade.gain.linearRampToValueAtTime(1, c.currentTime + 2)
      src.connect(fade).connect(soft)
      src.start()
    })
    .catch(() => {})
  return {
    gain,
    stop: () => {
      stopped = true
      src?.stop()
    },
  }
}

function startFire(): Layer {
  const { ctx: c, master: out } = audio()
  const gain = c.createGain()
  gain.gain.value = 0
  gain.connect(out)
  // The low roar of the flames.
  const roar = loop(c, noiseBuffer(c, true))
  const low = c.createBiquadFilter()
  low.type = 'lowpass'
  low.frequency.value = 500
  const roarGain = c.createGain()
  roarGain.gain.value = 0.7
  roar.connect(low).connect(roarGain).connect(gain)
  roar.start()
  // Crackles: short clicks of noise at random moments.
  const click = noiseBuffer(c, false)
  let timer = 0
  const crackle = () => {
    const at = c.currentTime
    const src = c.createBufferSource()
    src.buffer = click
    const high = c.createBiquadFilter()
    high.type = 'highpass'
    high.frequency.value = 1800 + Math.random() * 2500
    const env = c.createGain()
    const peak = 0.15 + Math.random() * 0.35
    env.gain.setValueAtTime(peak, at)
    env.gain.exponentialRampToValueAtTime(0.001, at + 0.02 + Math.random() * 0.05)
    src.connect(high).connect(env).connect(gain)
    src.start(at, Math.random() * 3, 0.1)
    timer = window.setTimeout(crackle, 60 + Math.random() * (Math.random() < 0.2 ? 1400 : 380))
  }
  crackle()
  return {
    gain,
    stop: () => {
      clearTimeout(timer)
      roar.stop()
    },
  }
}

/** Turn the rain and fire sounds on or off, fading in and out. */
export function setAmbience(want: { rain: boolean; fire: boolean }) {
  for (const name of ['rain', 'fire'] as const) {
    const on = want[name]
    const layer = layers[name]
    if (on && !layer) {
      const next = name === 'rain' ? startRain() : startFire()
      next.gain.gain.setTargetAtTime(name === 'rain' ? 1.3 : 0.5, next.gain.context.currentTime, 0.6)
      layers[name] = next
    } else if (!on && layer) {
      layer.gain.gain.setTargetAtTime(0, layer.gain.context.currentTime, 0.3)
      delete layers[name]
      window.setTimeout(layer.stop, 1500)
    }
  }
}

/** How loud the sounds are, 0 to 1. */
export function setVolume(volume: number) {
  if (master && ctx) master.gain.setTargetAtTime(volume, ctx.currentTime, 0.1)
}

/** Three soft bell notes, when a round or a break ends. */
export function chime(volume: number) {
  const { ctx: c } = audio()
  const at = c.currentTime + 0.05
  ;[659.25, 783.99, 1046.5].forEach((freq, i) => {
    const osc = c.createOscillator()
    osc.type = 'sine'
    osc.frequency.value = freq
    const env = c.createGain()
    const start = at + i * 0.28
    env.gain.setValueAtTime(0, start)
    env.gain.linearRampToValueAtTime(0.35 * volume, start + 0.02)
    env.gain.exponentialRampToValueAtTime(0.001, start + 1.6)
    osc.connect(env).connect(c.destination)
    osc.start(start)
    osc.stop(start + 1.7)
  })
}

export function stopAmbience() {
  setAmbience({ rain: false, fire: false })
}
