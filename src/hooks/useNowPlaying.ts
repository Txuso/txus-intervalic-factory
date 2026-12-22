import { useEffect, useRef } from 'react'
import { setNowPlayingHandlers, stopNowPlaying, updateNowPlaying } from '../audio/nowPlaying'
import type { TimerConfig } from '../domain/types'
import type { Dict } from '../i18n/types'
import type { TimerView } from './useTimerEngine'

/**
 * Lleva el entreno al reproductor del sistema (pantalla de bloqueo, Dynamic Island, notificación
 * multimedia de Android). Solo se actualiza al cambiar de fase o de estado: la barra de tiempo
 * restante la hace avanzar el propio sistema.
 */
export function useNowPlaying(
  view: TimerView,
  config: TimerConfig,
  t: Dict,
  controls: { pause: () => void; resume: () => void },
) {
  const controlsRef = useRef(controls)
  controlsRef.current = controls
  const progressRef = useRef(view.phaseProgress)
  progressRef.current = view.phaseProgress

  useEffect(
    () =>
      setNowPlayingHandlers({
        onPlay: () => controlsRef.current.resume(),
        onPause: () => controlsRef.current.pause(),
      }),
    [],
  )

  const { status, phase, next } = view
  useEffect(() => {
    if ((status !== 'running' && status !== 'paused') || !phase) {
      stopNowPlaying()
      return
    }
    const parts: string[] = []
    if (phase.round > 0) parts.push(t.nowPlaying.clip(phase.round, config.rounds))
    if (next) parts.push(t.nowPlaying.next(t.phase[next.type]))
    updateNowPlaying({
      title: t.phase[phase.type],
      artist: parts.join(' · '),
      album: config.name,
      duration: phase.duration,
      position: progressRef.current * phase.duration,
      playing: status === 'running',
    })
  }, [status, phase, next, t, config.name, config.rounds])

  useEffect(() => stopNowPlaying, [])
}
