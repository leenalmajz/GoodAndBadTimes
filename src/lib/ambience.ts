import rainUrl from '../assets/sounds/rain.m4a'

/**
 * Quiet background sounds for the study room and the evening routine: a recording of rain at a window, and,
 * made in the browser, a gentle chime when a round ends.
 */

type Layer = { gain: GainNode; stop: () => void }

let ctx: AudioContext | null = null
let master: GainNode | null = null
let rain: Layer | null = null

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

/** Turn the rain on or off, fading in and out. */
export function setAmbience(on: boolean) {
  if (on && !rain) {
    rain = startRain()
    rain.gain.gain.setTargetAtTime(1.3, rain.gain.context.currentTime, 0.6)
  } else if (!on && rain) {
    rain.gain.gain.setTargetAtTime(0, rain.gain.context.currentTime, 0.3)
    window.setTimeout(rain.stop, 1500)
    rain = null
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
  setAmbience(false)
}
