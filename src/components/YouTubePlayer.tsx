"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Play,
  Pause,
  SkipForward,
  ListMusic,
  Plus,
  TvMinimalPlay,
  Radio,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { PlaybackState, VideoItem } from "@/types/room";

interface YTPlayerInstance {
  destroy: () => void;
  playVideo: () => void;
  pauseVideo: () => void;
  loadVideoById: (id: string) => void;
  setVolume: (vol: number) => void;
  mute: () => void;
  unMute: () => void;
  getPlayerState: () => number;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    config: {
      videoId: string;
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
  volume: number;
  muted: boolean;
  onOpenQueue: () => void;
  onTogglePlay: (nextPlaying: boolean) => void;
  onNext: () => void;
  onOpenVolume: () => void;
}

export function YouTubePlayer({
  playback,
  queue,
  volume,
  muted,
  onOpenQueue,
  onTogglePlay,
  onNext,
  onOpenVolume,
}: YouTubePlayerProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const loadedVideoIdRef = useRef<string | null>(null);
  const [playerReady, setPlayerReady] = useState(false);

  const onNextRef = useRef(onNext);
  const onTogglePlayRef = useRef(onTogglePlay);
  const volumeRef = useRef(volume);
  const mutedRef = useRef(muted);
  const isPlayingRef = useRef(playback.isPlaying);

  useEffect(() => {
    onNextRef.current = onNext;
    onTogglePlayRef.current = onTogglePlay;
    volumeRef.current = volume;
    mutedRef.current = muted;
    isPlayingRef.current = playback.isPlaying;
  }, [onNext, onTogglePlay, volume, muted, playback.isPlaying]);

  const currentVideo =
    queue.find((v) => v.id === playback.currentVideoId) ??
    (playback.currentVideoId
      ? {
          id: playback.currentVideoId,
          queueItemId: "active",
          title: `YouTube Video (${playback.currentVideoId})`,
          channel: "YouTube",
          duration: "YouTube",
          thumbnail: "",
          addedBy: playback.updatedBy,
          addedById: "",
          addedAt: playback.updatedAt,
          isLive: false,
        }
      : null);

  // Initialize YouTube IFrame API when a video is active
  useEffect(() => {
    const videoId = playback.currentVideoId;
    if (!videoId || !hostRef.current) {
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
        loadedVideoIdRef.current = null;
        setPlayerReady(false);
      }
      return;
    }

    // If player exists, swap video ID cleanly
    if (playerRef.current && playerReady) {
      if (loadedVideoIdRef.current !== videoId) {
        try {
          playerRef.current.loadVideoById(videoId);
          loadedVideoIdRef.current = videoId;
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

      playerRef.current = new YT.Player(mountEl, {
        videoId,
        playerVars: {
          autoplay: isPlayingRef.current ? 1 : 0,
          controls: 1,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
        },
        events: {
          onReady: (event) => {
            if (cancelled) return;
            loadedVideoIdRef.current = videoId;
            setPlayerReady(true);
            try {
              event.target.setVolume(volumeRef.current);
              if (mutedRef.current) {
                event.target.mute();
              } else {
                event.target.unMute();
              }
              if (isPlayingRef.current) {
                event.target.playVideo();
              }
            } catch {
              // ignore browser autoplay policies
            }
          },
          onStateChange: (event) => {
            if (event.data === YT.PlayerState.ENDED) {
              onNextRef.current();
            } else if (event.data === YT.PlayerState.PLAYING) {
              if (!isPlayingRef.current) onTogglePlayRef.current(true);
            } else if (event.data === YT.PlayerState.PAUSED) {
              if (isPlayingRef.current) onTogglePlayRef.current(false);
            }
          },
        },
      });
    });

    return () => {
      cancelled = true;
    };
  }, [playback.currentVideoId, playerReady]);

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

  return (
    <div className="rounded-3xl bg-white dark:bg-[#0E1730] border border-slate-200 dark:border-white/10 overflow-hidden shadow-[0_8px_20px_-4px_rgba(15,23,42,0.14)]">
      {/* Player Stage */}
      <div className="relative aspect-video w-full bg-slate-900">
        {playback.currentVideoId ? (
          <>
            <div
              ref={hostRef}
              className="w-full h-full [&_iframe]:w-full [&_iframe]:h-full [&_iframe]:border-0"
            />
            {!playerReady && (
              <iframe
                src={`https://www.youtube.com/embed/${playback.currentVideoId}?rel=0&modestbranding=1&playsinline=1`}
                title={currentVideo?.title ?? "YouTube video"}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="absolute inset-0 w-full h-full border-0"
              />
            )}
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-indigo-600 via-violet-600 to-pink-500">
            <div className="w-14 h-14 rounded-2xl bg-white/20 backdrop-blur-md border border-white/30 flex items-center justify-center text-white mb-4 shadow-lg">
              <TvMinimalPlay className="w-7 h-7" />
            </div>
            <p className="text-sm sm:text-base font-medium text-white max-w-md leading-relaxed">
              Choose a YouTube video to watch and chat with friends in the whole room
            </p>
            <button
              type="button"
              onClick={onOpenQueue}
              className="mt-5 inline-flex items-center gap-2 h-10 px-5 rounded-full bg-amber-300 hover:bg-amber-200 text-amber-950 text-sm font-display font-bold shadow-md transition-all active:scale-[0.98]"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              Add video
            </button>
          </div>
        )}
      </div>

      {/* Synced Playback Control Bar */}
      <div className="px-3.5 sm:px-4 py-2.5 bg-slate-50 dark:bg-[#0B132B] border-t border-slate-200 dark:border-white/10 flex items-center justify-between gap-3">
        {/* Track Meta */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            disabled={!currentVideo}
            onClick={() => onTogglePlay(!playback.isPlaying)}
            aria-label={playback.isPlaying ? "Pause video" : "Play video"}
            className="w-8 h-8 rounded-full bg-gradient-to-r from-blue-600 to-cyan-500 disabled:from-slate-300 disabled:to-slate-300 dark:disabled:from-slate-700 dark:disabled:to-slate-700 text-white disabled:text-slate-500 flex items-center justify-center shrink-0 hover:opacity-95 transition-colors"
          >
            {playback.isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            disabled={queue.length === 0}
            onClick={onNext}
            aria-label="Play next video in queue"
            className="w-8 h-8 rounded-full bg-white dark:bg-white/10 hover:bg-slate-100 dark:hover:bg-white/20 border border-slate-200 dark:border-white/15 disabled:opacity-40 text-slate-700 dark:text-white flex items-center justify-center shrink-0 transition-colors"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>

          <div className="min-w-0 pl-0.5">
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
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Added by {currentVideo.addedBy}
                </p>
              </>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No video queued yet
              </p>
            )}
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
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
            onClick={onOpenQueue}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-white dark:bg-white/10 hover:bg-slate-100 dark:hover:bg-white/20 border border-slate-200 dark:border-white/15 text-xs font-bold text-slate-800 dark:text-white transition-colors"
          >
            <ListMusic className="w-3.5 h-3.5 text-amber-500" />
            <span className="font-mono">{queue.length}/20</span>
          </button>
        </div>
      </div>
    </div>
  );
}
