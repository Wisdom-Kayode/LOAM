import { Pause, Play } from 'lucide-react'
import { useRef, useState } from 'react'
import type { AudioRecording } from '../types'
import './RecordingPlayer.css'

function time(seconds: number) {
  const whole = Math.floor(Math.max(0, seconds))
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0')
}

export function RecordingPlayer({ recording }: { recording: AudioRecording }) {
  const audio = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [position, setPosition] = useState(0)
  const [measuredDuration, setMeasuredDuration] = useState(0)
  const [failed, setFailed] = useState(false)
  const duration = measuredDuration || (Number.isFinite(recording.duration) ? Math.max(0, recording.duration) : 0)

  function readDuration() {
    const length = audio.current?.duration ?? 0
    if (Number.isFinite(length) && length > 0) setMeasuredDuration(length)
  }

  async function toggle() {
    const media = audio.current
    if (!media) return
    if (!media.paused) { media.pause(); return }
    setFailed(false)
    try {
      // Pause other visible voice notes before starting this one.
      document.querySelectorAll<HTMLAudioElement>('.loam-recording-player audio').forEach(other => {
        if (other !== media) other.pause()
      })
      await media.play()
    } catch {
      setFailed(true)
    }
  }

  return <div className="loam-recording-player" role="group" aria-label="Voice recording">
    <audio ref={audio} src={recording.dataUrl} preload="none"
      onLoadedMetadata={readDuration} onDurationChange={readDuration}
      onTimeUpdate={event => setPosition(event.currentTarget.currentTime)}
      onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
      onEnded={() => setPlaying(false)}
      onError={() => { setPlaying(false); setFailed(true) }} />
    <button className="loam-recording-toggle" type="button" aria-label={playing ? 'Pause recording' : 'Play recording'} onClick={() => void toggle()}>
      {playing ? <Pause size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
    </button>
    <div className="loam-recording-track">
      <span className="loam-recording-name">Voice note</span>
      <input type="range" aria-label="Recording position" aria-valuetext={time(position) + ' of ' + time(duration)}
        min={0} max={duration || 1} step={0.1} value={Math.min(position, duration)} disabled={!duration}
        onChange={event => {
          const next = Number(event.target.value)
          if (audio.current) audio.current.currentTime = next
          setPosition(next)
        }} />
    </div>
    <span className="loam-recording-time" aria-hidden="true">{time(playing || position ? position : duration)}</span>
    {failed && <p className="loam-recording-error" role="status">Couldn’t play this recording. Try again.</p>}
  </div>
}
