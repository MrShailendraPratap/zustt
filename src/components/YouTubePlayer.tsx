"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  RotateCw,
  ListMusic,
  Plus,
  TvMinimalPlay,
  Radio,
  Volume2,
  VolumeX,
  Lock,
  Maximize2,
  Minimize2,
  PictureInPicture2,
  Mic,
} from "lucide-react";
import type { PlaybackQuality, PlaybackState, VideoItem } from "@/types/room";

interface YTPlayerInstance {
  destroy: () => void;
  playVideo: () => void;
  pauseVideo: () => void;
  loadVideoById: (
    config:
      | string
      | { videoId: string; startSeconds?: number; suggestedQuality?: PlaybackQuality }
  ) => void;
  loadPlaylist: (config: { list: string; listType: "playlist"; index?: number }) => void;
  playVideoAt: (index: number) => void;
  nextVideo: () => void;
  previousVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime: () => number;
  getDuration?: () => number;
  setPlaybackQuality: (suggestedQuality: PlaybackQuality) => void;
  setVolume: (vol: number) => void;
  mute: () => void;
  unMute: () => void;
  getPlayerState: () => number;
}

const QUALITY_OPTIONS: Array<{ value: PlaybackQuality; label: string }> = [
  { value: "default", label: "Auto" },
  { value: "hd1080", label: "1080p" },
  { value: "hd720", label: "720p" },
  { value: "large", label: "480p" },
  { value: "medium", label: "360p" },
  { value: "small", label: "240p" },
];

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    config: {
      videoId?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: { data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTNamespace | null> | null = null;

function loadYouTubeIframeApi(): Promise<YTNamespace | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve) => {
    const existingScript = document.querySelector(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevCallback?.();
      resolve(window.YT ?? null);
    };

    if (!existingScript) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.onerror = () => resolve(null);
      document.head.appendChild(script);
    }

    // Fallback timeout in case iframe API is blocked offline
    window.setTimeout(() => {
      resolve(window.YT ?? null);
    }, 6000);
  });

  return ytApiPromise;
}

interface YouTubePlayerProps {
  playback: PlaybackState;
  queue: VideoItem[];
  roomTitle?: string;
  volume: number;
  muted: boolean;
  voiceVolume?: number;
  voiceMuted?: boolean;
  isHost?: boolean;
  isSyncedRoom?: boolean;
  onOpenPicker: () => void;
  onOpenQueue: () => void;
  onTogglePlay: (nextPlaying: boolean, currentTime?: number) => void;
  onSeek?: (seconds: number) => void;
  onQualityChange?: (quality: PlaybackQuality) => void;
  onPrev: () => void;
  onNext: () => void;
  onOpenVolume: () => void;
  onVideoVolumeChange?: (volume: number) => void;
  onVideoMuteToggle?: () => void;
  onVoiceVolumeChange?: (volume: number) => void;
  onVoiceMuteToggle?: () => void;
}

export function YouTubePlayer({
  playback,
  queue,
  roomTitle = "Zustt Live Room",
  volume,
  muted,
  voiceVolume = 85,
  voiceMuted = false,
  isHost = true,
  isSyncedRoom = false,
  onOpenPicker,
  onOpenQueue,
  onTogglePlay,
  onSeek,
  onQualityChange,
  onPrev,
  onNext,
  onOpenVolume,
  onVideoVolumeChange,
  onVideoMuteToggle,
  onVoiceVolumeChange,
  onVoiceMuteToggle,
}: YouTubePlayerProps) {
  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const volumePopoverRef = useRef<HTMLDivElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const suppressQualityStateUntilRef = useRef<number>(0);
  const loadedSourceKeyRef = useRef<string | null>(null);
  const lastReportedTimeRef = useRef<number>(0);
  const lastReportedAtRef = useRef<number>(0);
  const [playerReady, setPlayerReady] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [localQuality, setLocalQuality] = useState<PlaybackQuality>("default");
  const [endedSourceKey, setEndedSourceKey] = useState<string | null>(null);
  const [displayTime, setDisplayTime] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(false);
  const [volumePopoverOpen, setVolumePopoverOpen] = useState(false);
  const [pipHintOpen, setPipHintOpen] = useState(false);

  const controlsLocked = isSyncedRoom && !isHost;

  const onNextRef = useRef(onNext);
  const onTogglePlayRef = useRef(onTogglePlay);
  const onSeekRef = useRef(onSeek);
  const isHostRef = useRef(isHost);
  const isSyncedRef = useRef(isSyncedRoom);
  const volumeRef = useRef(volume);
  const mutedRef = useRef(muted);
  const isPlayingRef = useRef(playback.isPlaying);
  const currentTimeRef = useRef(playback.currentTime);
  const updatedAtRef = useRef(playback.updatedAt);
  const localQualityRef = useRef<PlaybackQuality>("default");
  const canAdvanceRef = useRef(false);
  const sourceKeyRef = useRef("");

  const activePlaylistId = playback.playlistId || null;
  const activePlaylistIndex = playback.playlistIndex ?? 0;
  const hasNativePlaylist = Boolean(activePlaylistId) && queue.length === 0;
  const hasAnyMedia = Boolean(playback.currentVideoId || activePlaylistId);

  const sourceKey = hasNativePlaylist
    ? `pl:${activePlaylistId}:${activePlaylistIndex}`
    : playback.currentVideoId
    ? `vid:${playback.currentVideoId}`
    : "";

  const videoEnded = Boolean(sourceKey && endedSourceKey === sourceKey);

  useEffect(() => {
    onNextRef.current = onNext;
    onTogglePlayRef.current = onTogglePlay;
    onSeekRef.current = onSeek;
    isHostRef.current = isHost;
    isSyncedRef.current = isSyncedRoom;
    volumeRef.current = volume;
    mutedRef.current = muted;
    isPlayingRef.current = playback.isPlaying;
    currentTimeRef.current = playback.currentTime;
    updatedAtRef.current = playback.updatedAt;
    localQualityRef.current = localQuality;
    canAdvanceRef.current = queue.length > 1 || hasNativePlaylist;
    sourceKeyRef.current = sourceKey;
    lastReportedTimeRef.current = playback.currentTime;
    lastReportedAtRef.current = playback.updatedAt;
  }, [
    onNext,
    onTogglePlay,
    onSeek,
    isHost,
    isSyncedRoom,
    volume,
    muted,
    playback.isPlaying,
    playback.currentTime,
    playback.updatedAt,
    localQuality,
    queue.length,
    hasNativePlaylist,
    sourceKey,
  ]);

  const currentVideo =
    queue.find((v) => v.id === playback.currentVideoId) ??
    (playback.currentVideoId
      ? {
          id: playback.currentVideoId,
          queueItemId: "active",
          title:
            playback.playlistTitle ||
            `YouTube Video (${playback.currentVideoId})`,
          channel: "YouTube",
          duration: "YouTube",
          thumbnail: "",
          addedBy: playback.updatedBy,
          addedById: "",
          addedAt: playback.updatedAt,
          isLive: false,
        }
      : activePlaylistId
      ? {
          id: activePlaylistId,
          queueItemId: "active-playlist",
          title: playback.playlistTitle || `YouTube Playlist`,
          channel: "YouTube Playlist",
          duration: "Playlist",
          thumbnail: "",
          addedBy: playback.updatedBy,
          addedById: "",
          addedAt: playback.updatedAt,
          isLive: false,
        }
      : null);

  // Initialize YouTube IFrame API for single video or native playlist
  useEffect(() => {
    if (!hasAnyMedia || !hostRef.current) {
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
        loadedSourceKeyRef.current = null;
        setPlayerReady(false);
      }
      return;
    }

    // Swap source cleanly if player is already ready
    if (playerRef.current && playerReady) {
      if (loadedSourceKeyRef.current !== sourceKey) {
        try {
          if (hasNativePlaylist && activePlaylistId) {
            const prevKey = loadedSourceKeyRef.current ?? "";
            if (prevKey.startsWith(`pl:${activePlaylistId}:`)) {
              playerRef.current.playVideoAt(activePlaylistIndex);
            } else {
              playerRef.current.loadPlaylist({
                listType: "playlist",
                list: activePlaylistId,
                index: activePlaylistIndex,
              });
            }
          } else if (playback.currentVideoId) {
            playerRef.current.loadVideoById(playback.currentVideoId);
          }
          loadedSourceKeyRef.current = sourceKey;
        } catch {
          // ignore
        }
      }
      return;
    }

    let cancelled = false;
    loadYouTubeIframeApi().then((YT) => {
      if (cancelled || !YT?.Player || !hostRef.current) return;
      if (playerRef.current) return;

      const mountEl = document.createElement("div");
      hostRef.current.innerHTML = "";
      hostRef.current.appendChild(mountEl);

      const playerVars: Record<string, string | number> = {
        autoplay: isPlayingRef.current ? 1 : 0,
        controls: 0,
        rel: 0,
        modestbranding: 1,
        disablekb: 1,
        fs: 0,
        iv_load_policy: 3,
        playsinline: 1,
      };
      if (hasNativePlaylist && activePlaylistId) {
        playerVars.listType = "playlist";
        playerVars.list = activePlaylistId;
        playerVars.index = activePlaylistIndex;
      }

      playerRef.current = new YT.Player(mountEl, {
        videoId: hasNativePlaylist ? undefined : playback.currentVideoId ?? undefined,
        playerVars,
        events: {
          onReady: (event) => {
            if (cancelled) return;
            loadedSourceKeyRef.current = sourceKey;
            setPlayerReady(true);
            try {
              event.target.setVolume(volumeRef.current);
              if (mutedRef.current) {
                event.target.mute();
              } else {
                event.target.unMute();
              }
              event.target.setPlaybackQuality(localQualityRef.current);
              const dur = event.target.getDuration?.() ?? 0;
              if (Number.isFinite(dur) && dur > 0) setDurationSec(dur);
              if (isSyncedRef.current && !isHostRef.current) {
                const elapsed = isPlayingRef.current
                  ? Math.max(0, (Date.now() - updatedAtRef.current) / 1000)
                  : 0;
                const expected = currentTimeRef.current + elapsed;
                if (expected > 1) {
                  event.target.seekTo(expected, true);
                }
              }
              if (isPlayingRef.current) {
                event.target.playVideo();
              } else {
                event.target.pauseVideo();
              }
            } catch {
              // ignore browser autoplay policies
            }
          },
          onStateChange: (event) => {
            if (event.data === YT.PlayerState.ENDED) {
              if (isSyncedRef.current && !isHostRef.current) {
                if (!hasNativePlaylist) {
                  setEndedSourceKey(sourceKeyRef.current || null);
                }
                return;
              }
              let endSec = 0;
              try {
                endSec = playerRef.current?.getCurrentTime?.() ?? 0;
              } catch {
                endSec = 0;
              }
              if (!hasNativePlaylist && canAdvanceRef.current) {
                setEndedSourceKey(null);
                onNextRef.current();
              } else {
                setEndedSourceKey(sourceKeyRef.current || null);
                if (isPlayingRef.current) {
                  onTogglePlayRef.current(false, endSec);
                }
              }
              return;
            }
            if (event.data === YT.PlayerState.PLAYING) {
              setEndedSourceKey(null);
            }
            if (isSyncedRef.current && !isHostRef.current) {
              // Non-hosts stay strictly synced with the host's Firestore state
              return;
            }
            if (Date.now() < suppressQualityStateUntilRef.current) {
              return;
            }
            let currentSec = 0;
            try {
              currentSec = playerRef.current?.getCurrentTime?.() ?? 0;
            } catch {
              currentSec = 0;
            }
            if (event.data === YT.PlayerState.PLAYING) {
              lastReportedTimeRef.current = currentSec;
              lastReportedAtRef.current = Date.now();
              if (!isPlayingRef.current) onTogglePlayRef.current(true, currentSec);
            } else if (event.data === YT.PlayerState.PAUSED) {
              lastReportedTimeRef.current = currentSec;
              lastReportedAtRef.current = Date.now();
              if (isPlayingRef.current) onTogglePlayRef.current(false, currentSec);
            }
          },
        },
      });
    });

    return () => {
      cancelled = true;
    };
  }, [
    hasAnyMedia,
    hasNativePlaylist,
    activePlaylistId,
    activePlaylistIndex,
    playback.currentVideoId,
    sourceKey,
    playerReady,
  ]);

  // Cleanup player on unmount
  useEffect(() => {
    return () => {
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
      }
    };
  }, []);

  // Sync play/pause controls into player
  useEffect(() => {
    if (!playerRef.current || !playerReady) return;
    try {
      if (playback.isPlaying) {
        playerRef.current.playVideo();
      } else {
        playerRef.current.pauseVideo();
      }
    } catch {
      // ignore
    }
  }, [playback.isPlaying, playerReady]);

  // Apply local quality selection independently for this member only
  useEffect(() => {
    if (!playerRef.current || !playerReady) return;
    try {
      playerRef.current.setPlaybackQuality(localQuality);
    } catch {
      // ignore
    }
  }, [localQuality, playerReady, sourceKey]);

  // Poll current playback time and duration for the custom Zustt progress/seek bar
  useEffect(() => {
    if (!playerRef.current || !playerReady || !hasAnyMedia) return;
    const syncProgress = () => {
      if (!playerRef.current || isScrubbing) return;
      try {
        const t = playerRef.current.getCurrentTime?.() ?? 0;
        const d = playerRef.current.getDuration?.() ?? 0;
        if (Number.isFinite(t) && t >= 0) setDisplayTime(t);
        if (Number.isFinite(d) && d > 0) setDurationSec(d);
      } catch {
        // ignore transient read errors
      }
    };
    syncProgress();
    const timer = window.setInterval(syncProgress, 1000);
    return () => window.clearInterval(timer);
  }, [playerReady, hasAnyMedia, isScrubbing, sourceKey]);

  // Non-host drift correction (> 2 seconds off, accounting for elapsed time since updatedAt)
  useEffect(() => {
    if (!playerRef.current || !playerReady || !hasAnyMedia) return;
    if (!isSyncedRoom || isHost) return;

    const correctDrift = () => {
      if (!playerRef.current) return;
      try {
        const elapsed = isPlayingRef.current
          ? Math.max(0, (Date.now() - updatedAtRef.current) / 1000)
          : 0;
        const expected = Math.max(0, currentTimeRef.current + elapsed);
        const actual = playerRef.current.getCurrentTime?.() ?? 0;
        if (Math.abs(actual - expected) > 2) {
          playerRef.current.seekTo(expected, true);
        }
      } catch {
        // ignore transient player read errors
      }
    };

    correctDrift();
    const timer = window.setInterval(correctDrift, 3000);
    return () => window.clearInterval(timer);
  }, [
    isSyncedRoom,
    isHost,
    playerReady,
    hasAnyMedia,
    playback.currentTime,
    playback.isPlaying,
    playback.updatedAt,
    playback.currentVideoId,
  ]);

  // Host seek polling (only publishes when host jumps > 2.5s ahead/behind expected progression)
  useEffect(() => {
    if (!playerRef.current || !playerReady || !hasAnyMedia) return;
    if (!isSyncedRoom || !isHost || !playback.isPlaying) return;

    const timer = window.setInterval(() => {
      if (!playerRef.current) return;
      try {
        const actual = playerRef.current.getCurrentTime?.() ?? 0;
        const elapsed = Math.max(0, (Date.now() - lastReportedAtRef.current) / 1000);
        const expected = lastReportedTimeRef.current + elapsed;
        if (Math.abs(actual - expected) > 2.5) {
          lastReportedTimeRef.current = actual;
          lastReportedAtRef.current = Date.now();
          onSeekRef.current?.(actual);
        }
      } catch {
        // ignore
      }
    }, 3000);

    return () => window.clearInterval(timer);
  }, [isSyncedRoom, isHost, playerReady, hasAnyMedia, playback.isPlaying]);

  // Sync volume & mute into player
  useEffect(() => {
    if (!playerRef.current || !playerReady) return;
    try {
      playerRef.current.setVolume(volume);
      if (muted || volume === 0) {
        playerRef.current.mute();
      } else {
        playerRef.current.unMute();
      }
    } catch {
      // ignore
    }
  }, [volume, muted, playerReady]);

  // Sync fullscreen state across Escape key, native exit, and button toggles
  useEffect(() => {
    const syncFs = () => {
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
      };
      const active = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
      setIsFullscreen(active);
      if (!active) {
        try {
          screen.orientation?.unlock?.();
        } catch {
          // ignore unsupported orientation unlock
        }
      }
    };
    document.addEventListener("fullscreenchange", syncFs);
    document.addEventListener("webkitfullscreenchange", syncFs);
    return () => {
      document.removeEventListener("fullscreenchange", syncFs);
      document.removeEventListener("webkitfullscreenchange", syncFs);
    };
  }, []);

  const handleToggleFullscreen = async () => {
    const el = playerContainerRef.current as
      | (HTMLDivElement & {
          webkitRequestFullscreen?: () => Promise<void> | void;
          msRequestFullscreen?: () => Promise<void> | void;
        })
      | null;
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
      msExitFullscreen?: () => Promise<void> | void;
    };

    const active = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);

    if (active) {
      try {
        if (doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        } else if (doc.msExitFullscreen) {
          await doc.msExitFullscreen();
        }
      } catch {
        // ignore exit errors
      }
      try {
        screen.orientation?.unlock?.();
      } catch {
        // ignore unsupported browsers
      }
      return;
    }

    if (!el) return;
    try {
      if (el.requestFullscreen) {
        await el.requestFullscreen();
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
      } else if (el.msRequestFullscreen) {
        await el.msRequestFullscreen();
      }
    } catch {
      // ignore if fullscreen is blocked
    }

    try {
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (mode: "landscape" | "portrait" | "any") => Promise<void>;
      };
      if (orientation?.lock) {
        await orientation.lock("landscape");
      }
    } catch {
      // browsers that don't support orientation lock still rotate naturally
    }
  };

  // Auto-hide YouTube-style overlay controls after 3 seconds of inactivity
  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const revealOverlay = useCallback(() => {
    setControlsVisible(true);
    clearHideTimer();
    if (!volumePopoverOpen && !pipHintOpen) {
      hideTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
        hideTimerRef.current = null;
      }, 3000);
    }
  }, [clearHideTimer, volumePopoverOpen, pipHintOpen]);

  useEffect(() => {
    if (volumePopoverOpen || pipHintOpen) {
      clearHideTimer();
    } else if (controlsVisible) {
      hideTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
        hideTimerRef.current = null;
      }, 3000);
    }
    return clearHideTimer;
  }, [volumePopoverOpen, pipHintOpen, controlsVisible, clearHideTimer]);

  // Close floating volume popover on outside click
  useEffect(() => {
    if (!volumePopoverOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (volumePopoverRef.current?.contains(e.target as Node)) return;
      setVolumePopoverOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [volumePopoverOpen]);

  const handleSeekDelta = useCallback(
    (deltaSeconds: number) => {
      if (!playerRef.current || !hasAnyMedia) return;
      if (controlsLocked) return;
      let current = displayTime;
      try {
        current = playerRef.current.getCurrentTime?.() ?? displayTime;
      } catch {
        current = displayTime;
      }
      const maxDur = durationSec > 0 ? durationSec : Number.POSITIVE_INFINITY;
      const target = Math.max(0, Math.min(maxDur, current + deltaSeconds));
      setEndedSourceKey(null);
      setDisplayTime(target);
      try {
        playerRef.current.seekTo(target, true);
      } catch {
        // ignore
      }
      lastReportedTimeRef.current = target;
      lastReportedAtRef.current = Date.now();
      onSeekRef.current?.(target);
      revealOverlay();
    },
    [hasAnyMedia, controlsLocked, displayTime, durationSec, revealOverlay]
  );

  const handleApplyQuality = useCallback(
    (next: PlaybackQuality) => {
      setLocalQuality(next);
      onQualityChange?.(next);
      const player = playerRef.current;
      if (!player || !playerReady) return;
      try {
        player.setPlaybackQuality(next);
      } catch {
        // ignore
      }
      // YouTube frequently ignores setPlaybackQuality on an existing buffer;
      // reload at currentTime with suggestedQuality so the choice applies immediately
      // while preserving play/pause state locally without updating Firestore.
      if (!hasNativePlaylist && playback.currentVideoId) {
        const wasPlaying = isPlayingRef.current;
        let currentSec = 0;
        try {
          currentSec = Math.max(0, player.getCurrentTime?.() ?? displayTime);
        } catch {
          currentSec = Math.max(0, displayTime);
        }
        suppressQualityStateUntilRef.current = Date.now() + 900;
        try {
          player.loadVideoById({
            videoId: playback.currentVideoId,
            startSeconds: currentSec,
            suggestedQuality: next,
          });
          if (!wasPlaying) {
            window.setTimeout(() => {
              if (!isPlayingRef.current) {
                try {
                  playerRef.current?.pauseVideo();
                } catch {
                  // ignore
                }
              }
            }, 150);
          }
        } catch {
          // ignore
        }
      }
    },
    [playerReady, hasNativePlaylist, playback.currentVideoId, displayTime, onQualityChange]
  );

  // Media Session API for lock-screen / background playback controls
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    const ms = navigator.mediaSession;
    try {
      if (hasAnyMedia && currentVideo && typeof MediaMetadata !== "undefined") {
        ms.metadata = new MediaMetadata({
          title: currentVideo.title,
          artist: roomTitle,
          album: "Zustt Live Room",
          artwork: [
            {
              src: "/icons/zustt-logo.png",
              sizes: "512x512",
              type: "image/png",
            },
          ],
        });
      }
      ms.playbackState = playback.isPlaying ? "playing" : "paused";
    } catch {
      // ignore unsupported MediaMetadata
    }

    const safeSetHandler = (
      action: MediaSessionAction,
      handler: MediaSessionActionHandler | null
    ) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // ignore unsupported action
      }
    };

    safeSetHandler("play", () => {
      if (isSyncedRef.current && !isHostRef.current) return;
      let sec: number | undefined;
      try {
        sec = playerRef.current?.getCurrentTime?.();
      } catch {
        sec = undefined;
      }
      onTogglePlayRef.current(true, sec);
    });
    safeSetHandler("pause", () => {
      if (isSyncedRef.current && !isHostRef.current) return;
      let sec: number | undefined;
      try {
        sec = playerRef.current?.getCurrentTime?.();
      } catch {
        sec = undefined;
      }
      onTogglePlayRef.current(false, sec);
    });
    safeSetHandler("seekbackward", () => {
      handleSeekDelta(-10);
    });
    safeSetHandler("seekforward", () => {
      handleSeekDelta(10);
    });

    return () => {
      safeSetHandler("play", null);
      safeSetHandler("pause", null);
      safeSetHandler("seekbackward", null);
      safeSetHandler("seekforward", null);
    };
  }, [hasAnyMedia, currentVideo, roomTitle, playback.isPlaying, handleSeekDelta]);

  const fallbackEmbedSrc = hasNativePlaylist && activePlaylistId
    ? `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(
        activePlaylistId
      )}&index=${activePlaylistIndex}&controls=0&rel=0&modestbranding=1&disablekb=1&fs=0&iv_load_policy=3&playsinline=1`
    : playback.currentVideoId
    ? `https://www.youtube.com/embed/${encodeURIComponent(
        playback.currentVideoId
      )}?controls=0&rel=0&modestbranding=1&disablekb=1&fs=0&iv_load_policy=3&playsinline=1`
    : "";

  const canSkip = queue.length > 1 || Boolean(activePlaylistId);
  const safeDuration = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0;
  const clampedDisplayTime = safeDuration > 0 ? Math.min(displayTime, safeDuration) : displayTime;

  const formatTimeLabel = (seconds: number) => {
    const s = Math.max(0, Math.floor(seconds));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    if (hrs > 0) {
      return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    }
    return `${mins}:${String(secs).padStart(2, "0")}`;
  };

  return (
    <div className="rounded-3xl bg-white dark:bg-[#0E1730] border border-slate-200 dark:border-white/10 overflow-hidden shadow-[0_8px_20px_-4px_rgba(15,23,42,0.14)]">
      {/* Player Stage */}
      <div
        ref={playerContainerRef}
        onMouseMove={() => hasAnyMedia && revealOverlay()}
        onMouseLeave={() => {
          if (!volumePopoverOpen && !pipHintOpen) {
            clearHideTimer();
            setControlsVisible(false);
          }
        }}
        className="youtube-player-stage relative aspect-video w-full bg-slate-900 select-none"
      >
        {hasAnyMedia ? (
          <>
            <div
              ref={hostRef}
              className="w-full h-full pointer-events-none [&_iframe]:w-full [&_iframe]:h-full [&_iframe]:border-0 [&_iframe]:pointer-events-none"
            />
            {!playerReady && fallbackEmbedSrc && (
              <iframe
                src={fallbackEmbedSrc}
                title={currentVideo?.title ?? "YouTube video"}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                className="absolute inset-0 w-full h-full border-0 pointer-events-none"
              />
            )}
            {/* Permanent click-blocking shield for ALL members (including Host) to prevent YouTube redirects/overlays */}
            <div
              aria-label={controlsLocked ? "Playback synced with host" : "Protected video player"}
              onContextMenu={(e) => e.preventDefault()}
              onClick={() => revealOverlay()}
              onTouchStart={() => revealOverlay()}
              className="absolute inset-0 z-10 pointer-events-auto bg-transparent cursor-default"
            >
              {controlsLocked && (
                <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-950/75 backdrop-blur-md border border-white/15 text-[10px] font-semibold text-white shadow">
                  <Lock className="w-2.5 h-2.5 text-amber-300" />
                  Synced with Host
                </span>
              )}
            </div>

            {/* YouTube-style auto-hide overlay controls (fade out after 3s of inactivity) */}
            <div
              className={`absolute inset-0 z-20 flex flex-col justify-between bg-gradient-to-t from-black/65 via-black/25 to-black/55 transition-opacity duration-300 ${
                controlsVisible || volumePopoverOpen || pipHintOpen
                  ? "opacity-100 pointer-events-none"
                  : "opacity-0 pointer-events-none"
              }`}
            >
              {/* Center Transport: Rewind 10s / Play-Pause / Forward 10s */}
              <div className="flex-1 flex items-center justify-center gap-5 sm:gap-8">
                <button
                  type="button"
                  disabled={controlsLocked || !currentVideo}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSeekDelta(-10);
                  }}
                  aria-label="Rewind 10 seconds"
                  title={controlsLocked ? "Synced with Host" : "Back 10s"}
                  className={`${
                    controlsVisible || volumePopoverOpen || pipHintOpen
                      ? "pointer-events-auto"
                      : "pointer-events-none"
                  } flex flex-col items-center justify-center w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-black/55 hover:bg-black/75 disabled:opacity-35 disabled:cursor-not-allowed border border-white/20 text-white backdrop-blur-md active:scale-95 transition`}
                >
                  <RotateCcw className="w-4 h-4 sm:w-5 sm:h-5" />
                  <span className="text-[9px] font-bold leading-none mt-0.5">10s</span>
                </button>

                <button
                  type="button"
                  disabled={controlsLocked || !currentVideo}
                  onClick={(e) => {
                    e.stopPropagation();
                    let sec: number | undefined;
                    try {
                      sec = playerRef.current?.getCurrentTime?.();
                    } catch {
                      sec = undefined;
                    }
                    if (!playback.isPlaying) setEndedSourceKey(null);
                    onTogglePlay(!playback.isPlaying, sec);
                    revealOverlay();
                  }}
                  aria-label={playback.isPlaying ? "Pause video" : "Play video"}
                  title={controlsLocked ? "Only the host can control playback" : undefined}
                  className={`${
                    controlsVisible || volumePopoverOpen || pipHintOpen
                      ? "pointer-events-auto"
                      : "pointer-events-none"
                  } flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-black/65 hover:bg-black/85 disabled:opacity-40 disabled:cursor-not-allowed border border-white/30 text-white backdrop-blur-md shadow-xl active:scale-95 transition`}
                >
                  {playback.isPlaying ? (
                    <Pause className="w-6 h-6 sm:w-7 sm:h-7 fill-current" />
                  ) : (
                    <Play className="w-6 h-6 sm:w-7 sm:h-7 fill-current ml-0.5" />
                  )}
                </button>

                <button
                  type="button"
                  disabled={controlsLocked || !currentVideo}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSeekDelta(10);
                  }}
                  aria-label="Forward 10 seconds"
                  title={controlsLocked ? "Synced with Host" : "Forward 10s"}
                  className={`${
                    controlsVisible || volumePopoverOpen || pipHintOpen
                      ? "pointer-events-auto"
                      : "pointer-events-none"
                  } flex flex-col items-center justify-center w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-black/55 hover:bg-black/75 disabled:opacity-35 disabled:cursor-not-allowed border border-white/20 text-white backdrop-blur-md active:scale-95 transition`}
                >
                  <RotateCw className="w-4 h-4 sm:w-5 sm:h-5" />
                  <span className="text-[9px] font-bold leading-none mt-0.5">10s</span>
                </button>
              </div>
            </div>

            {/* Top-Right Controls: PiP/Background hint + Volume Slider Popover */}
            <div
              ref={volumePopoverRef}
              className={`absolute top-2.5 right-2.5 z-[25] flex items-center gap-1.5 transition-opacity duration-300 ${
                controlsVisible || volumePopoverOpen || pipHintOpen
                  ? "opacity-100"
                  : "opacity-0 pointer-events-none"
              }`}
            >
              <div className="relative">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setVolumePopoverOpen(false);
                    setPipHintOpen((prev) => !prev);
                    revealOverlay();
                  }}
                  aria-label="Background playback and mini player tip"
                  title="Background / Mini Player tip"
                  className="w-8 h-8 rounded-full bg-slate-950/75 hover:bg-slate-900/90 backdrop-blur-md border border-white/25 text-white flex items-center justify-center shadow-lg active:scale-95 transition"
                >
                  <PictureInPicture2 className="w-3.5 h-3.5 text-amber-300" />
                </button>
                {pipHintOpen && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute right-0 mt-2 w-60 rounded-2xl bg-slate-950/95 backdrop-blur-xl border border-white/20 p-3 text-[11px] text-slate-200 leading-relaxed shadow-2xl"
                  >
                    <p className="font-display font-bold text-white mb-1">
                      Background &amp; Lock-Screen Audio
                    </p>
                    <p>
                      Lock-screen media controls are active when supported. On mobile Chrome, keeping YouTube audio playing with the screen fully locked may require browser background media or Picture-in-Picture mode.
                    </p>
                  </div>
                )}
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPipHintOpen(false);
                    setVolumePopoverOpen((prev) => !prev);
                    revealOverlay();
                  }}
                  aria-label="Volume controls"
                  title="Video & Voice Volume"
                  className="w-8 h-8 rounded-full bg-slate-950/75 hover:bg-slate-900/90 backdrop-blur-md border border-white/25 text-white flex items-center justify-center shadow-lg active:scale-95 transition"
                >
                  {muted || volume === 0 ? (
                    <VolumeX className="w-4 h-4 text-rose-400" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-cyan-300" />
                  )}
                </button>

                {volumePopoverOpen && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute right-0 mt-2 w-56 rounded-2xl bg-slate-950/95 backdrop-blur-xl border border-white/20 p-3.5 shadow-2xl space-y-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-white">
                        <button
                          type="button"
                          onClick={() => (onVideoMuteToggle ? onVideoMuteToggle() : onOpenVolume())}
                          className="inline-flex items-center gap-1.5 hover:text-cyan-300 transition"
                        >
                          {muted || volume === 0 ? (
                            <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5 text-cyan-300" />
                          )}
                          <span>Video</span>
                        </button>
                        <span className="font-mono text-[10px] text-slate-300 tabular-nums">
                          {muted ? "Muted" : `${volume}%`}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={muted ? 0 : volume}
                        onChange={(e) =>
                          onVideoVolumeChange?.(Number(e.target.value))
                        }
                        aria-label="Video volume"
                        className="vibe-slider w-full"
                      />
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-white/10">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-white">
                        <button
                          type="button"
                          onClick={() => (onVoiceMuteToggle ? onVoiceMuteToggle() : onOpenVolume())}
                          className="inline-flex items-center gap-1.5 hover:text-amber-300 transition"
                        >
                          <Mic
                            className={`w-3.5 h-3.5 ${
                              voiceMuted || voiceVolume === 0
                                ? "text-rose-400"
                                : "text-amber-300"
                            }`}
                          />
                          <span>Voice Stage</span>
                        </button>
                        <span className="font-mono text-[10px] text-slate-300 tabular-nums">
                          {voiceMuted ? "Muted" : `${voiceVolume}%`}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={voiceMuted ? 0 : voiceVolume}
                        onChange={(e) =>
                          onVoiceVolumeChange?.(Number(e.target.value))
                        }
                        aria-label="Voice stage volume"
                        className="vibe-slider w-full"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Solid black Zustt overlay shown when video ends so YouTube's "More videos" grid is never visible */}
            {videoEnded && (
              <div className="absolute inset-0 z-[30] bg-black flex flex-col items-center justify-center p-6 text-center">
                <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center text-white mb-3">
                  <TvMinimalPlay className="w-6 h-6 text-cyan-300" />
                </div>
                <p className="text-sm sm:text-base font-display font-bold text-white">
                  Video Ended — Select next video
                </p>
                {controlsLocked ? (
                  <p className="mt-1.5 text-xs text-slate-400">
                    Waiting for the host to start the next video
                  </p>
                ) : (
                  <div className="mt-4 flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEndedSourceKey(null);
                        try {
                          playerRef.current?.seekTo(0, true);
                          playerRef.current?.playVideo();
                        } catch {
                          // ignore
                        }
                        onTogglePlay(true, 0);
                      }}
                      className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-bold transition-colors"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Replay
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenPicker()}
                      className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-amber-300 hover:bg-amber-200 text-amber-950 text-xs font-display font-bold transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                      Next video
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-indigo-600 via-violet-600 to-pink-500">
            <div className="w-14 h-14 rounded-2xl bg-white/20 backdrop-blur-md border border-white/30 flex items-center justify-center text-white mb-4 shadow-lg">
              <TvMinimalPlay className="w-7 h-7" />
            </div>
            <p className="text-sm sm:text-base font-medium text-white max-w-md leading-relaxed">
              {controlsLocked
                ? "Waiting for the room host to pick a YouTube video"
                : "Choose a YouTube video to watch and chat with friends in the whole room"}
            </p>
            {controlsLocked ? (
              <span className="mt-4 inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-white/15 border border-white/25 text-white text-xs font-semibold backdrop-blur-md">
                <Lock className="w-3.5 h-3.5 text-amber-300" />
                Synced with Host
              </span>
            ) : (
              <button
                type="button"
                onClick={onOpenPicker}
                className="mt-5 inline-flex items-center gap-2 h-10 px-5 rounded-full bg-amber-300 hover:bg-amber-200 text-amber-950 text-sm font-display font-bold shadow-md transition-all active:scale-[0.98]"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                Add video
              </button>
            )}
          </div>
        )}

        {/* Fullscreen & Landscape Rotate Button — accessible to ALL members above click shield */}
        <button
          type="button"
          onClick={() => void handleToggleFullscreen()}
          aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen and rotate"}
          title={isFullscreen ? "Exit Fullscreen" : "Fullscreen / Rotate"}
          className="absolute bottom-3 right-3 z-[35] inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full bg-slate-950/75 hover:bg-slate-900/90 backdrop-blur-md border border-white/25 text-white text-[11px] font-bold shadow-lg active:scale-95 transition-all"
        >
          {isFullscreen ? (
            <>
              <Minimize2 className="w-3.5 h-3.5 text-cyan-300" />
              <span className="hidden sm:inline">Exit</span>
            </>
          ) : (
            <>
              <Maximize2 className="w-3.5 h-3.5 text-cyan-300" />
              <span className="hidden sm:inline">Fullscreen</span>
            </>
          )}
        </button>
      </div>

      {/* Custom Zustt Seek / Progress Bar (Host-interactive, non-host read-only) */}
      {hasAnyMedia && safeDuration > 0 && !currentVideo?.isLive && (
        <div className="px-3 sm:px-4 pt-2 pb-0.5 bg-slate-50 dark:bg-[#0B132B] flex items-center gap-2">
          <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums w-9 text-right shrink-0">
            {formatTimeLabel(clampedDisplayTime)}
          </span>
          <input
            type="range"
            min={0}
            max={Math.floor(safeDuration)}
            step={1}
            value={Math.floor(clampedDisplayTime)}
            disabled={controlsLocked}
            aria-label={controlsLocked ? "Video progress (synced with host)" : "Seek video"}
            onMouseDown={() => !controlsLocked && setIsScrubbing(true)}
            onTouchStart={() => !controlsLocked && setIsScrubbing(true)}
            onChange={(e) => {
              if (controlsLocked) return;
              setDisplayTime(Number(e.target.value));
            }}
            onMouseUp={(e) => {
              if (controlsLocked) return;
              const target = Number((e.target as HTMLInputElement).value);
              setIsScrubbing(false);
              setEndedSourceKey(null);
              try {
                playerRef.current?.seekTo(target, true);
              } catch {
                // ignore
              }
              lastReportedTimeRef.current = target;
              lastReportedAtRef.current = Date.now();
              onSeekRef.current?.(target);
            }}
            onTouchEnd={(e) => {
              if (controlsLocked) return;
              const target = Number((e.target as HTMLInputElement).value);
              setIsScrubbing(false);
              setEndedSourceKey(null);
              try {
                playerRef.current?.seekTo(target, true);
              } catch {
                // ignore
              }
              lastReportedTimeRef.current = target;
              lastReportedAtRef.current = Date.now();
              onSeekRef.current?.(target);
            }}
            onKeyUp={(e) => {
              if (controlsLocked) return;
              const target = Number((e.target as HTMLInputElement).value);
              setEndedSourceKey(null);
              try {
                playerRef.current?.seekTo(target, true);
              } catch {
                // ignore
              }
              lastReportedTimeRef.current = target;
              lastReportedAtRef.current = Date.now();
              onSeekRef.current?.(target);
            }}
            className="vibe-slider flex-1 min-w-0 disabled:opacity-65 disabled:cursor-default cursor-pointer"
          />
          <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums w-9 shrink-0">
            {formatTimeLabel(safeDuration)}
          </span>
        </div>
      )}

      {/* Synced Playback Control Bar */}
      <div className="px-3 sm:px-4 py-2.5 bg-slate-50 dark:bg-[#0B132B] border-t border-slate-200 dark:border-white/10 flex items-center justify-between gap-2 sm:gap-3">
        {/* Track Controls & Meta */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
          <button
            type="button"
            disabled={!canSkip || controlsLocked}
            onClick={onPrev}
            aria-label="Play previous video"
            title={controlsLocked ? "Only the host can control playback" : "Previous video"}
            className="w-8 h-8 rounded-full bg-white dark:bg-white/10 hover:bg-slate-100 dark:hover:bg-white/20 border border-slate-200 dark:border-white/15 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 dark:text-white flex items-center justify-center shrink-0 transition-colors"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={!currentVideo || controlsLocked}
            onClick={() => {
              let sec: number | undefined;
              try {
                sec = playerRef.current?.getCurrentTime?.();
              } catch {
                sec = undefined;
              }
              if (!playback.isPlaying) setEndedSourceKey(null);
              onTogglePlay(!playback.isPlaying, sec);
            }}
            aria-label={playback.isPlaying ? "Pause video" : "Play video"}
            title={controlsLocked ? "Only the host can control playback" : undefined}
            className="w-8 h-8 rounded-full bg-gradient-to-r from-blue-600 to-cyan-500 disabled:from-slate-300 disabled:to-slate-300 dark:disabled:from-slate-700 dark:disabled:to-slate-700 disabled:cursor-not-allowed text-white disabled:text-slate-500 flex items-center justify-center shrink-0 hover:opacity-95 transition-colors"
          >
            {playback.isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            disabled={(!canSkip && queue.length === 0) || controlsLocked}
            onClick={onNext}
            aria-label="Play next video in queue"
            title={controlsLocked ? "Only the host can control playback" : "Next video"}
            className="w-8 h-8 rounded-full bg-white dark:bg-white/10 hover:bg-slate-100 dark:hover:bg-white/20 border border-slate-200 dark:border-white/15 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 dark:text-white flex items-center justify-center shrink-0 transition-colors"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>

          <div className="min-w-0 pl-1">
            {currentVideo ? (
              <>
                <div className="flex items-center gap-1.5 min-w-0">
                  {currentVideo.isLive && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-300 text-[10px] font-bold shrink-0">
                      <Radio className="w-2.5 h-2.5" />
                      LIVE
                    </span>
                  )}
                  <p className="text-xs sm:text-sm font-display font-bold text-slate-900 dark:text-white truncate">
                    {currentVideo.title}
                  </p>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                  {controlsLocked ? (
                    <>
                      <Lock className="w-2.5 h-2.5 text-amber-500 shrink-0" />
                      <span>Synced with Host</span>
                    </>
                  ) : (
                    <span>
                      {activePlaylistId
                        ? `Playlist · #${activePlaylistIndex + 1} · `
                        : ""}
                      Added by {currentVideo.addedBy}
                    </span>
                  )}
                </p>
              </>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                {controlsLocked ? (
                  <>
                    <Lock className="w-2.5 h-2.5 text-amber-500 shrink-0" />
                    <span>Synced with Host</span>
                  </>
                ) : (
                  "No video queued yet"
                )}
              </p>
            )}
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Local Quality Selector — independent per member (Host AND non-hosts) */}
          <select
            aria-label="Local playback quality"
            title="Video quality (for your device only)"
            value={localQuality}
            onChange={(e) => {
              handleApplyQuality(e.target.value as PlaybackQuality);
            }}
            className="h-8 px-1.5 sm:px-2 rounded-full bg-white dark:bg-white/10 border border-slate-200 dark:border-white/15 text-[10px] sm:text-[11px] font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-cyan-400 cursor-pointer"
          >
            {QUALITY_OPTIONS.map((opt) => (
              <option
                key={opt.value}
                value={opt.value}
                className="bg-white dark:bg-[#0B132B] text-slate-900 dark:text-white"
              >
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onOpenVolume}
            aria-label="Adjust video and voice volume"
            className="hidden sm:flex items-center justify-center w-8 h-8 rounded-full bg-white dark:bg-white/10 hover:bg-slate-100 dark:hover:bg-white/20 border border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-200 transition-colors"
          >
            {muted || volume === 0 ? (
              <VolumeX className="w-4 h-4 text-rose-500" />
            ) : (
              <Volume2 className="w-4 h-4 text-sky-500 dark:text-cyan-400" />
            )}
          </button>

          <button
            type="button"
            disabled={controlsLocked}
            onClick={onOpenPicker}
            title={
              controlsLocked
                ? "Only the host can add videos"
                : "Search YouTube or paste a link"
            }
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-full bg-amber-300 hover:bg-amber-200 disabled:opacity-45 disabled:cursor-not-allowed text-amber-950 text-xs font-bold transition-colors"
          >
            {controlsLocked ? (
              <Lock className="w-3 h-3" />
            ) : (
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            )}
            <span className="hidden sm:inline">Add</span>
          </button>

          <button
            type="button"
            onClick={onOpenQueue}
            title="Open Queue / Playlist Drawer"
            className="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-full bg-white dark:bg-white/10 hover:bg-slate-100 dark:hover:bg-white/20 border border-slate-200 dark:border-white/15 text-xs font-bold text-slate-800 dark:text-white transition-colors"
          >
            <ListMusic className="w-3.5 h-3.5 text-amber-500" />
            <span className="font-mono">
              {hasNativePlaylist ? "LIST" : `${queue.length}/20`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
