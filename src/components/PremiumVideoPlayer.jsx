import React, { useRef, useState, useEffect, useCallback, useMemo } from "react";
import "./PremiumVideoPlayer.css";
import { apiUrl } from "../config/apiBase.js";
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  RotateCcw,
  RotateCw,
  PictureInPicture,
  RefreshCw,
} from "lucide-react";

function formatTime(seconds) {
  if (isNaN(seconds) || seconds < 0) return "00:00";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function resolveMediaUrl(rawUrl) {
  if (!rawUrl) return "";
  const str = String(rawUrl).trim();
  if (!str) return "";
  if (str.startsWith("data:") || str.startsWith("blob:")) return str;
  if (str.startsWith("/api/")) return apiUrl(str);
  return str;
}

// Convert various YouTube / Vimeo / Drive URLs to embeddable player URLs
function getEmbedUrl(rawUrl) {
  if (!rawUrl) return null;
  const str = String(rawUrl).trim();

  // YouTube
  try {
    if (str.includes("youtube.com/watch")) {
      const urlObj = new URL(str);
      const v = urlObj.searchParams.get("v");
      if (v) return `https://www.youtube-nocookie.com/embed/${v}?autoplay=0&rel=0`;
    }
  } catch (_) {}
  if (str.includes("youtu.be/")) {
    const parts = str.split("youtu.be/")[1];
    const id = parts ? parts.split("?")[0] : null;
    if (id) return `https://www.youtube-nocookie.com/embed/${id}?autoplay=0&rel=0`;
  }
  if (str.includes("youtube.com/embed/")) {
    return str;
  }

  // Vimeo
  if (str.includes("vimeo.com/")) {
    const m = str.match(/vimeo\.com\/(\d+)/);
    if (m && m[1]) return `https://player.vimeo.com/video/${m[1]}`;
  }

  // Google Drive
  if (str.includes("drive.google.com/file/d/")) {
    const m = str.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (m && m[1]) return `https://drive.google.com/file/d/${m[1]}/preview`;
  }

  return null;
}

export default function PremiumVideoPlayer({
  videoUrl,
  posterUrl,
  title = "Tutorial Video",
  autoPlay = false,
}) {
  const containerRef = useRef(null);
  const videoRef = useRef(null);
  const timelineRef = useRef(null);
  const hideControlsTimerRef = useRef(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [isDragging, setIsDragging] = useState(false);

  const resolvedVideoUrl = useMemo(() => resolveMediaUrl(videoUrl), [videoUrl]);
  const resolvedPosterUrl = useMemo(() => resolveMediaUrl(posterUrl), [posterUrl]);
  const embedUrl = getEmbedUrl(videoUrl);

  // Reset playback state when source changes
  useEffect(() => {
    setIsPlaying(false);
    setIsBuffering(false);
    setErrorMsg("");
    setCurrentTime(0);
    setDuration(0);
    setBuffered(0);
    setShowControls(true);
  }, [resolvedVideoUrl]);

  const togglePlay = useCallback(() => {
    if (!videoRef.current || errorMsg) return;
    if (videoRef.current.paused) {
      const playPromise = videoRef.current.play();
      if (playPromise && typeof playPromise.then === "function") {
        playPromise
          .then(() => {
            setIsPlaying(true);
            setIsBuffering(false);
          })
          .catch(() => {
            setIsPlaying(false);
          });
      } else {
        setIsPlaying(true);
      }
    } else {
      videoRef.current.pause();
      setIsPlaying(false);
    }
  }, [errorMsg]);

  const handleRetry = () => {
    if (!videoRef.current) return;
    setErrorMsg("");
    setIsBuffering(true);
    videoRef.current.load();
    videoRef.current.play().catch(() => {
      setIsBuffering(false);
    });
  };

  const handleSkip = useCallback((amount) => {
    if (!videoRef.current) return;
    videoRef.current.currentTime = Math.max(
      0,
      Math.min(videoRef.current.duration || 0, videoRef.current.currentTime + amount)
    );
  }, []);

  const handleVolumeChange = (e) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    if (videoRef.current) {
      videoRef.current.volume = val;
      videoRef.current.muted = val === 0;
      setIsMuted(val === 0);
    }
  };

  const toggleMute = () => {
    if (!videoRef.current) return;
    const next = !isMuted;
    setIsMuted(next);
    videoRef.current.muted = next;
    if (!next && volume === 0) {
      setVolume(0.5);
      videoRef.current.volume = 0.5;
    }
  };

  const handleSpeedChange = (speed) => {
    setPlaybackSpeed(speed);
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
    setShowSpeedMenu(false);
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const togglePiP = async () => {
    if (!videoRef.current) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled) {
        await videoRef.current.requestPictureInPicture();
      }
    } catch (_) {}
  };

  const seekToClientX = useCallback(
    (clientX) => {
      const el = timelineRef.current;
      if (!el || !videoRef.current || !duration) return;
      const rect = el.getBoundingClientRect();
      const pos = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const seekTime = pos * duration;
      videoRef.current.currentTime = seekTime;
      setCurrentTime(seekTime);
    },
    [duration]
  );

  const handleTimelinePointerDown = (e) => {
    e.stopPropagation();
    setIsDragging(true);
    seekToClientX(e.clientX);
    if (e.currentTarget.setPointerCapture) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch (_) {}
    }
  };

  const handleTimelinePointerMove = (e) => {
    if (!isDragging) return;
    seekToClientX(e.clientX);
  };

  const handleTimelinePointerUp = (e) => {
    if (!isDragging) return;
    setIsDragging(false);
    seekToClientX(e.clientX);
  };

  // Auto-hide controls when playing and pointer is inactive
  const showAndScheduleHide = useCallback(() => {
    setShowControls(true);
    if (hideControlsTimerRef.current) clearTimeout(hideControlsTimerRef.current);
    if (isPlaying) {
      hideControlsTimerRef.current = setTimeout(() => {
        if (!showSpeedMenu && !isDragging) setShowControls(false);
      }, 2800);
    }
  }, [isPlaying, showSpeedMenu, isDragging]);

  useEffect(() => {
    return () => {
      if (hideControlsTimerRef.current) clearTimeout(hideControlsTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // Time, Buffer, Waiting & Error listeners
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const updateBuffer = () => {
      if (video.buffered.length > 0 && video.duration > 0) {
        const lastBuffered = video.buffered.end(video.buffered.length - 1);
        setBuffered((lastBuffered / video.duration) * 100);
      }
    };

    const onTimeUpdate = () => {
      if (!isDragging) setCurrentTime(video.currentTime);
      updateBuffer();
    };
    const onLoadedMetadata = () => {
      setDuration(video.duration || 0);
      setIsBuffering(false);
      setErrorMsg("");
      if (autoPlay) {
        video.play().then(() => setIsPlaying(true)).catch(() => {});
      }
    };
    const onPlay = () => {
      setIsPlaying(true);
      setErrorMsg("");
    };
    const onPlaying = () => {
      setIsPlaying(true);
      setIsBuffering(false);
    };
    const onPause = () => {
      setIsPlaying(false);
      setIsBuffering(false);
    };
    const onWaiting = () => setIsBuffering(true);
    const onCanPlay = () => setIsBuffering(false);
    const onEnded = () => {
      setIsPlaying(false);
      setIsBuffering(false);
      setShowControls(true);
    };
    const onError = () => {
      setIsPlaying(false);
      setIsBuffering(false);
      setErrorMsg("Unable to load this video. Please check your connection and try again.");
    };

    video.addEventListener("timeupdate", onTimeUpdate);
    video.addEventListener("progress", updateBuffer);
    video.addEventListener("loadedmetadata", onLoadedMetadata);
    video.addEventListener("play", onPlay);
    video.addEventListener("playing", onPlaying);
    video.addEventListener("pause", onPause);
    video.addEventListener("waiting", onWaiting);
    video.addEventListener("canplay", onCanPlay);
    video.addEventListener("ended", onEnded);
    video.addEventListener("error", onError);

    return () => {
      video.removeEventListener("timeupdate", onTimeUpdate);
      video.removeEventListener("progress", updateBuffer);
      video.removeEventListener("loadedmetadata", onLoadedMetadata);
      video.removeEventListener("play", onPlay);
      video.removeEventListener("playing", onPlaying);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("waiting", onWaiting);
      video.removeEventListener("canplay", onCanPlay);
      video.removeEventListener("ended", onEnded);
      video.removeEventListener("error", onError);
    };
  }, [autoPlay, isDragging, resolvedVideoUrl]);

  // If external iframe embed (YouTube/Vimeo/Drive)
  if (embedUrl) {
    return (
      <div className="premium-player-container" ref={containerRef}>
        <div className="premium-player-aspect">
          <iframe
            src={embedUrl}
            title={title}
            className="premium-iframe-element"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        </div>
      </div>
    );
  }

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div
      className="premium-player-container"
      ref={containerRef}
      onMouseMove={showAndScheduleHide}
      onMouseEnter={showAndScheduleHide}
      onTouchStart={showAndScheduleHide}
      onMouseLeave={() => isPlaying && setShowControls(false)}
    >
      <div className="premium-player-aspect">
        <video
          ref={videoRef}
          src={resolvedVideoUrl}
          poster={resolvedPosterUrl || undefined}
          className="premium-video-element"
          playsInline
          preload="metadata"
          crossOrigin="anonymous"
          onClick={() => {
            showAndScheduleHide();
            togglePlay();
          }}
        />

        {/* Buffering Spinner */}
        {isBuffering && !errorMsg && (
          <div className="player-status-overlay" style={{ pointerEvents: "none" }}>
            <div className="player-spinner" />
          </div>
        )}

        {/* Error Overlay */}
        {errorMsg && (
          <div className="player-status-overlay">
            <div style={{ fontSize: "0.95rem", fontWeight: 600 }}>{errorMsg}</div>
            <button type="button" className="player-retry-btn" onClick={handleRetry}>
              <RefreshCw size={15} /> Retry Video
            </button>
          </div>
        )}

        {/* Big Center Play Overlay Button */}
        {!isPlaying && !isBuffering && !errorMsg && (
          <button
            type="button"
            className="player-center-play"
            onClick={togglePlay}
            aria-label="Play Video"
          >
            <Play size={32} fill="currentColor" />
          </button>
        )}

        {/* Custom Controls Bar */}
        <div
          className={`player-controls-overlay ${
            !showControls && isPlaying ? "player-controls-hidden" : ""
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Progress Timeline Scrubber */}
          <div
            ref={timelineRef}
            className="player-timeline-wrapper"
            onPointerDown={handleTimelinePointerDown}
            onPointerMove={handleTimelinePointerMove}
            onPointerUp={handleTimelinePointerUp}
            role="slider"
            aria-valuemin={0}
            aria-valuemax={duration}
            aria-valuenow={currentTime}
            tabIndex={0}
          >
            <div
              className="player-buffer-bar"
              style={{ width: `${Math.min(100, Math.max(0, buffered))}%` }}
            />
            <div
              className="player-progress-bar"
              style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }}
            >
              <div className="player-scrubber-thumb" />
            </div>
          </div>

          {/* Bottom Actions Row */}
          <div className="player-actions-row">
            <div className="player-actions-left">
              <button
                type="button"
                className="player-ctrl-btn"
                onClick={togglePlay}
                title={isPlaying ? "Pause (Space)" : "Play (Space)"}
              >
                {isPlaying ? <Pause size={20} /> : <Play size={20} fill="currentColor" />}
              </button>

              <button
                type="button"
                className="player-ctrl-btn"
                onClick={() => handleSkip(-10)}
                title="Rewind 10s"
              >
                <RotateCcw size={18} />
              </button>

              <button
                type="button"
                className="player-ctrl-btn"
                onClick={() => handleSkip(10)}
                title="Forward 10s"
              >
                <RotateCw size={18} />
              </button>

              {/* Volume Slider */}
              <div className="player-volume-group">
                <button
                  type="button"
                  className="player-ctrl-btn"
                  onClick={toggleMute}
                  title={isMuted ? "Unmute" : "Mute"}
                >
                  {isMuted || volume === 0 ? <VolumeX size={20} /> : <Volume2 size={20} />}
                </button>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={isMuted ? 0 : volume}
                  onChange={handleVolumeChange}
                  className="player-volume-slider"
                  title="Volume"
                />
              </div>

              {/* Time Display */}
              <span className="player-time-text">
                {formatTime(currentTime)} <span className="duration">/ {formatTime(duration)}</span>
              </span>
            </div>

            <div className="player-actions-right">
              {/* Speed Selector */}
              <div className="player-speed-wrapper">
                <button
                  type="button"
                  className="player-speed-btn"
                  onClick={() => setShowSpeedMenu((prev) => !prev)}
                  title="Playback Speed"
                >
                  {playbackSpeed}x
                </button>
                {showSpeedMenu && (
                  <div className="player-speed-menu">
                    {[0.5, 0.75, 1, 1.25, 1.5, 2].map((s) => (
                      <button
                        key={s}
                        type="button"
                        className={`player-speed-item ${playbackSpeed === s ? "active" : ""}`}
                        onClick={() => handleSpeedChange(s)}
                      >
                        {s === 1 ? "1.0x (Normal)" : `${s}x`}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* PiP Button */}
              {document.pictureInPictureEnabled && (
                <button
                  type="button"
                  className="player-ctrl-btn"
                  onClick={togglePiP}
                  title="Picture in Picture"
                >
                  <PictureInPicture size={18} />
                </button>
              )}

              {/* Fullscreen Button */}
              <button
                type="button"
                className="player-ctrl-btn"
                onClick={toggleFullscreen}
                title={isFullscreen ? "Exit Fullscreen (f)" : "Fullscreen (f)"}
              >
                {isFullscreen ? <Minimize size={20} /> : <Maximize size={20} />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
