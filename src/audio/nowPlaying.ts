/**
 * "Now Playing" del sistema (Media Session API): con el móvil bloqueado se ve la fase, la chapa y
 * una barra con el tiempo que queda, que el propio sistema hace avanzar. En iOS sale en la
 * pantalla de bloqueo y en el Dynamic Island; en Android, en el reproductor de las notificaciones.
 *
 * iOS solo lo muestra si suena un elemento <audio> (con Web Audio no basta), así que mientras
 * corre el entreno se reproduce en bucle un WAV de silencio. Chrome Android además ignora los
 * medios de menos de 5 s: el silencio dura 6.
 */

const SILENCE_SECONDS = 6
const SAMPLE_RATE = 8000

let audio: HTMLAudioElement | null = null

const hasSession = () => typeof navigator !== 'undefined' && 'mediaSession' in navigator

function silentWav(): string {
  const samples = SILENCE_SECONDS * SAMPLE_RATE
  const dataSize = samples * 2 // PCM 16 bits mono, todo ceros
  const buf = new ArrayBuffer(44 + dataSize)
  const v = new DataView(buf)
  const str = (off: number, s: string) => [...s].forEach((c, i) => v.setUint8(off + i, c.charCodeAt(0)))
  str(0, 'RIFF')
  v.setUint32(4, 36 + dataSize, true)
  str(8, 'WAVE')
  str(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true) // PCM
  v.setUint16(22, 1, true) // mono
  v.setUint32(24, SAMPLE_RATE, true)
  v.setUint32(28, SAMPLE_RATE * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  str(36, 'data')
  v.setUint32(40, dataSize, true)
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }))
}

function element() {
  if (!audio) {
    audio = new Audio(silentWav())
    audio.loop = true
    audio.preload = 'auto'
    audio.setAttribute('playsinline', '')
  }
  return audio
}

/** Debe llamarse dentro de un gesto del usuario (o de un botón del reproductor del sistema) */
export function startNowPlaying() {
  if (!hasSession()) return
  const a = element()
  if (a.paused) void a.play().catch(() => {})
  navigator.mediaSession.playbackState = 'playing'
}

export function pauseNowPlaying() {
  if (!hasSession()) return
  audio?.pause()
  navigator.mediaSession.playbackState = 'paused'
}

export function stopNowPlaying() {
  if (!hasSession()) return
  audio?.pause()
  navigator.mediaSession.metadata = null
  navigator.mediaSession.playbackState = 'none'
  try {
    navigator.mediaSession.setPositionState?.()
  } catch {
    // Sin soporte para borrar la posición
  }
}

export interface NowPlayingInfo {
  title: string
  artist: string
  album: string
  /** Segundos de la fase */
  duration: number
  /** Segundos ya transcurridos de la fase */
  position: number
  playing: boolean
}

export function updateNowPlaying(info: NowPlayingInfo) {
  if (!hasSession()) return
  const s = navigator.mediaSession
  try {
    s.metadata = new MediaMetadata({
      title: info.title,
      artist: info.artist,
      album: info.album,
      artwork: [
        { src: '/pwa-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/pwa-512.png', sizes: '512x512', type: 'image/png' },
      ],
    })
  } catch {
    // MediaMetadata no disponible
  }
  s.playbackState = info.playing ? 'playing' : 'paused'
  if (info.duration > 0) {
    try {
      // playbackRate nunca puede ser 0 (TypeError): en pausa manda playbackState
      s.setPositionState?.({
        duration: info.duration,
        position: Math.min(info.duration, Math.max(0, info.position)),
        playbackRate: 1,
      })
    } catch {
      // Sin soporte para la barra de progreso
    }
  }
}

/** Solo pausa y reanudar: el resto de botones del reproductor se quitan */
export function setNowPlayingHandlers(handlers: { onPlay: () => void; onPause: () => void }) {
  if (!hasSession()) return () => {}
  const s = navigator.mediaSession
  const set = (action: MediaSessionAction, fn: MediaSessionActionHandler | null) => {
    try {
      s.setActionHandler(action, fn)
    } catch {
      // Acción no soportada por este navegador
    }
  }
  set('play', handlers.onPlay)
  set('pause', handlers.onPause)
  const off: MediaSessionAction[] = ['nexttrack', 'previoustrack', 'seekbackward', 'seekforward', 'seekto', 'stop']
  off.forEach((a) => set(a, null))
  return () => {
    set('play', null)
    set('pause', null)
  }
}
