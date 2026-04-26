import { useEffect, useMemo, useRef, useState } from 'react'
import Hls from 'hls.js'
import type { Camera } from '../../data/schemas'
import './FeedModalStub.css'

type FeedModalStubProps = {
  open: boolean
  camera: Camera | null
  onClose: () => void
}

export const FeedModalStub = ({ open, camera, onClose }: FeedModalStubProps) => {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [playbackError, setPlaybackError] = useState<{
    cameraId: string
    message: string
  } | null>(null)

  const feedUrl = useMemo(() => {
    if (!camera) {
      return null
    }
    try {
      const parsed = new URL(camera.notes)
      if (!['http:', 'https:', 'rtsp:', 'rtmp:'].includes(parsed.protocol)) {
        return null
      }
      return parsed
    } catch {
      return null
    }
  }, [camera])

  const feedKind = useMemo(() => {
    if (!feedUrl) {
      return 'invalid'
    }
    const href = feedUrl.href.toLowerCase()
    if (feedUrl.protocol === 'rtsp:' || feedUrl.protocol === 'rtmp:') {
      return 'unsupported'
    }
    if (href.includes('youtube.com') || href.includes('youtu.be')) {
      return 'youtube'
    }
    if (href.endsWith('.m3u8')) {
      return 'hls'
    }
    if (href.endsWith('.mp4') || href.endsWith('.webm') || href.endsWith('.ogg')) {
      return 'video'
    }
    return 'web'
  }, [feedUrl])

  const iframeBlockedHosts = useMemo(
    () =>
      new Set([
        'www.skylinewebcams.com',
        'skylinewebcams.com',
      ]),
    [],
  )

  const normalizedYouTubeEmbedUrl = useMemo(() => {
    if (!feedUrl) {
      return null
    }
    const href = feedUrl.href
    const host = feedUrl.hostname.toLowerCase()
    if (host.includes('youtube.com')) {
      const id = feedUrl.searchParams.get('v')
      return id ? `https://www.youtube.com/embed/${id}` : href
    }
    if (host.includes('youtu.be')) {
      const id = feedUrl.pathname.replace('/', '')
      return id ? `https://www.youtube.com/embed/${id}` : href
    }
    return href
  }, [feedUrl])

  const canPlayNativeHls = useMemo(() => {
    const video = document.createElement('video')
    return Boolean(video.canPlayType('application/vnd.apple.mpegurl'))
  }, [])

  const hlsUnsupportedInRuntime =
    feedKind === 'hls' && !canPlayNativeHls && !Hls.isSupported()

  useEffect(() => {
    if (!open || !feedUrl || !videoRef.current || feedKind !== 'hls') {
      return
    }

    const video = videoRef.current

    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = feedUrl.href
      return
    }

    if (!Hls.isSupported()) {
      return
    }

    const hls = new Hls({
      enableWorker: true,
      lowLatencyMode: true,
    })
    hls.loadSource(feedUrl.href)
    hls.attachMedia(video)
    hls.on(Hls.Events.ERROR, (_, data) => {
      if (data.fatal) {
        setPlaybackError({
          cameraId: camera?.id ?? '',
          message: 'Live stream failed to load.',
        })
      }
    })

    return () => {
      hls.destroy()
    }
  }, [open, feedKind, feedUrl, camera?.id])

  if (!open || !camera) {
    return null
  }

  const handleClose = () => {
    onClose()
  }

  const renderFeed = () => {
    if (!feedUrl) {
      return (
        <p className="feed-modal__message">
          Feed URL is unavailable or invalid for this camera.
        </p>
      )
    }

    if (feedKind === 'unsupported') {
      return (
        <div className="feed-modal__message">
          <p>Protocol not directly playable in-app (`{feedUrl.protocol}`).</p>
          <a href={feedUrl.href} target="_blank" rel="noreferrer">
            Open feed URL
          </a>
        </div>
      )
    }

    if (feedKind === 'youtube') {
      return (
        <iframe
          className="feed-modal__frame"
          src={normalizedYouTubeEmbedUrl ?? feedUrl.href}
          title={`Camera feed: ${camera.name}`}
          sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
          referrerPolicy="no-referrer"
        />
      )
    }

    if (feedKind === 'web') {
      if (iframeBlockedHosts.has(feedUrl.hostname.toLowerCase())) {
        return (
          <div className="feed-modal__message">
            <p>
              This provider blocks iframe embedding (`X-Frame-Options: sameorigin`).
            </p>
            <a href={feedUrl.href} target="_blank" rel="noreferrer">
              Open feed in browser
            </a>
          </div>
        )
      }
      return (
        <iframe
          className="feed-modal__frame"
          src={feedUrl.href}
          title={`Camera feed page: ${camera.name}`}
          sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
          referrerPolicy="no-referrer"
        />
      )
    }

    return (
      <div className="feed-modal__player-wrap">
        <video
          ref={videoRef}
          className="feed-modal__video"
          controls
          autoPlay
          muted
          playsInline
          src={feedKind === 'video' ? feedUrl.href : undefined}
        />
        {hlsUnsupportedInRuntime ? (
          <p className="feed-modal__error">
            HLS playback is not supported in this environment.
          </p>
        ) : null}
        {!hlsUnsupportedInRuntime &&
        playbackError &&
        playbackError.cameraId === camera.id ? (
          <p className="feed-modal__error">{playbackError.message}</p>
        ) : null}
      </div>
    )
  }

  return (
    <div className="feed-modal-backdrop" role="presentation" onClick={handleClose}>
      <section
        className="feed-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="feed-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="feed-modal-title">Live Feed</h2>
        <p>
          <strong>Camera:</strong> {camera.name}
        </p>
        <p>
          <strong>Source:</strong> {camera.feedLabel}
        </p>
        {renderFeed()}
        <div className="feed-modal__actions">
          <a
            href={feedUrl?.href ?? '#'}
            target="_blank"
            rel="noreferrer"
            className="feed-modal__link"
          >
            Open source
          </a>
          <button type="button" onClick={handleClose}>
            Close
          </button>
        </div>
      </section>
    </div>
  )
}
