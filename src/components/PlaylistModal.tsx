"use client";

import React, { useMemo, useState } from "react";
import {
  ChevronLeft,
  X,
  Link2,
  Search,
  Plus,
  Play,
  Radio,
  Trash2,
  ListMusic,
  Loader2,
  ListVideo,
  Info,
  SkipBack,
  SkipForward,
} from "lucide-react";
import type { VideoItem } from "@/types/room";
import {
  createQueueItem,
  extractYouTubePlaylistId,
  fetchYouTubePlaylistItems,
  getYouTubeApiKey,
  getYouTubeThumbnail,
  parseYouTubeInput,
  QUICK_ADD_CATALOG,
  searchYouTubeApi,
  type YouTubeSearchResult,
} from "@/lib/youtube";

export type PickerTab = "search" | "playlist" | "paste" | "queue";

interface PlaylistModalProps {
  open: boolean;
  initialTab?: PickerTab;
  onClose: () => void;
  queue: VideoItem[];
  currentVideoId: string | null;
  currentPlaylistId?: string | null;
  currentPlaylistTitle?: string | null;
  currentPlaylistIndex?: number;
  currentUserName: string;
  currentUserId: string;
  onAddVideo: (item: VideoItem, playNow?: boolean) => boolean;
  onLoadPlaylist: (payload: {
    playlistId: string;
    playlistTitle?: string;
    items: VideoItem[];
    initialVideoId?: string | null;
  }) => void;
  onRemoveVideo: (queueItemId: string) => void;
  onPlayVideo: (videoId: string) => void;
  onPrevVideo: () => void;
  onNextVideo: () => void;
  onShowToast: (message: string, tone?: "info" | "success" | "warning" | "error") => void;
}

export function PlaylistModal(props: PlaylistModalProps) {
  if (!props.open) return null;
  return <PlaylistModalInner key={props.initialTab ?? "search"} {...props} />;
}

function PlaylistModalInner({
  initialTab = "search",
  onClose,
  queue,
  currentVideoId,
  currentPlaylistId,
  currentPlaylistTitle,
  currentPlaylistIndex = 0,
  currentUserName,
  currentUserId,
  onAddVideo,
  onLoadPlaylist,
  onRemoveVideo,
  onPlayVideo,
  onPrevVideo,
  onNextVideo,
  onShowToast,
}: PlaylistModalProps) {
  const [activeTab, setActiveTab] = useState<PickerTab>(initialTab);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchType, setSearchType] = useState<"video" | "playlist">("video");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [apiResults, setApiResults] = useState<YouTubeSearchResult[] | null>(null);
  const [hasApiKey] = useState(() => Boolean(getYouTubeApiKey()));

  const [playlistInput, setPlaylistInput] = useState("");
  const [loadingPlaylist, setLoadingPlaylist] = useState(false);
  const [playlistError, setPlaylistError] = useState<string | null>(null);

  const [pasteInput, setPasteInput] = useState("");
  const [pasteLoading, setPasteLoading] = useState(false);
  const [pasteError, setPasteError] = useState<string | null>(null);

  const [pendingDelete, setPendingDelete] = useState<VideoItem | null>(null);

  const isFull = queue.length >= 20;

  const quickCatalogFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return QUICK_ADD_CATALOG;
    return QUICK_ADD_CATALOG.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.channel.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const parsedPaste = useMemo(() => parseYouTubeInput(pasteInput), [pasteInput]);

  const handleBack = () => {
    if (activeTab === "paste" || activeTab === "playlist") {
      setActiveTab("search");
      return;
    }
    onClose();
  };

  const handleSearch = async (e?: React.FormEvent, nextType?: "video" | "playlist") => {
    e?.preventDefault();
    const typeToUse = nextType ?? searchType;
    const q = searchQuery.trim();
    if (!q) {
      setApiResults(null);
      setSearchError(null);
      return;
    }
    if (!hasApiKey) {
      setApiResults(null);
      return;
    }
    setSearching(true);
    setSearchError(null);
    const res = await searchYouTubeApi(q, typeToUse);
    setSearching(false);
    if (res.error) {
      setSearchError(res.error);
      setApiResults([]);
      return;
    }
    setApiResults(res.results);
  };

  const handleLoadPlaylistId = async (
    playlistId: string,
    titleHint?: string,
    initialVideoId?: string | null
  ) => {
    const res = await fetchYouTubePlaylistItems(
      playlistId,
      currentUserName,
      currentUserId
    );
    if (res.error && res.items.length === 0) {
      // Fall back cleanly to native YouTube IFrame playlist embed
      onLoadPlaylist({
        playlistId,
        playlistTitle: titleHint || `YouTube Playlist (${playlistId.slice(0, 8)}…)`,
        items: [],
        initialVideoId: initialVideoId ?? null,
      });
      onShowToast("Loaded playlist via YouTube player", "success");
      onClose();
      return;
    }
    onLoadPlaylist({
      playlistId,
      playlistTitle:
        res.playlistTitle ||
        titleHint ||
        `YouTube Playlist (${playlistId.slice(0, 8)}…)`,
      items: res.items,
      initialVideoId: initialVideoId ?? res.items[0]?.id ?? null,
    });
    onShowToast(
      res.items.length > 0
        ? `Loaded ${res.items.length} videos from playlist!`
        : "Playlist loaded in YouTube player!",
      "success"
    );
    onClose();
  };

  const handleAddPlaylistSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPlaylistError(null);
    const playlistId = extractYouTubePlaylistId(playlistInput);
    if (!playlistId) {
      setPlaylistError(
        "Paste a valid YouTube Playlist URL (containing ?list=...) or Playlist ID."
      );
      return;
    }
    setLoadingPlaylist(true);
    await handleLoadPlaylistId(playlistId);
    setLoadingPlaylist(false);
    setPlaylistInput("");
  };

  const handlePasteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasteError(null);
    const parsed = parseYouTubeInput(pasteInput);
    if (!parsed) {
      setPasteError(
        "Enter a valid YouTube video link, Shorts link, playlist link, or ID."
      );
      return;
    }
    if (parsed.kind === "playlist") {
      setPasteLoading(true);
      await handleLoadPlaylistId(parsed.playlistId, undefined, parsed.videoId);
      setPasteLoading(false);
      setPasteInput("");
      return;
    }
    if (isFull) {
      setPasteError("Queue limit reached (20/20). Remove a video first.");
      return;
    }
    const item = createQueueItem(parsed.videoId, currentUserName, currentUserId);
    const added = onAddVideo(item, true);
    if (added) {
      setPasteInput("");
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[85] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/72 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="YouTube Video Picker"
        className="animate-sheet-up sm:animate-modal w-full sm:max-w-xl h-[88vh] sm:h-[84vh] max-h-[720px] rounded-t-3xl sm:rounded-3xl bg-[#171921]/98 border border-[#2a2e3d] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header Bar: < | YouTube | Paste link + X */}
        <div className="px-3.5 sm:px-4 py-3 border-b border-[#242733] bg-[#12141c] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleBack}
              aria-label="Back"
              className="w-8 h-8 rounded-full text-[#cbd5e1] hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close YouTube picker"
              className="w-8 h-8 rounded-full text-[#9ca3b5] hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 select-none">
            <span className="inline-flex items-center justify-center w-6 h-4 rounded bg-[#ff0033] text-white">
              <Play className="w-2.5 h-2.5 fill-white ml-0.5" />
            </span>
            <h2 className="font-display text-base font-bold text-white tracking-tight">
              YouTube
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab("paste")}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-semibold transition-colors ${
              activeTab === "paste"
                ? "bg-[#00c8ff] text-[#0d0e12]"
                : "bg-white/10 hover:bg-white/15 text-[#e5b869] border border-[#e5b869]/30"
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Paste link</span>
          </button>
        </div>

        {/* Mode Switcher Tabs: Search YouTube | Add Playlist | Paste Link (+ Queue toggle) */}
        <div className="px-3 sm:px-4 pt-3 pb-2 bg-[#14161f] border-b border-[#242733] flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab("search")}
            className={`px-3 sm:px-3.5 h-8 rounded-full text-xs font-semibold border transition-colors shrink-0 ${
              activeTab === "search"
                ? "bg-[#00c8ff]/16 border-[#00c8ff] text-[#00c8ff]"
                : "bg-[#0d0e12] border-[#242733] text-[#9ca3b5] hover:text-white"
            }`}
          >
            <span className="sm:hidden">Search</span>
            <span className="hidden sm:inline">Search YouTube</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("playlist")}
            className={`px-3 sm:px-3.5 h-8 rounded-full text-xs font-semibold border transition-colors shrink-0 ${
              activeTab === "playlist"
                ? "bg-[#e5b869]/18 border-[#e5b869] text-[#e5b869]"
                : "bg-[#0d0e12] border-[#242733] text-[#9ca3b5] hover:text-white"
            }`}
          >
            <span className="sm:hidden">Playlist</span>
            <span className="hidden sm:inline">Add Playlist</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("paste")}
            className={`px-3 sm:px-3.5 h-8 rounded-full text-xs font-semibold border transition-colors shrink-0 ${
              activeTab === "paste"
                ? "bg-[#00c8ff]/16 border-[#00c8ff] text-[#00c8ff]"
                : "bg-[#0d0e12] border-[#242733] text-[#9ca3b5] hover:text-white"
            }`}
          >
            <span className="sm:hidden">Paste</span>
            <span className="hidden sm:inline">Paste Link</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("queue")}
            className={`ml-auto inline-flex items-center gap-1 px-2.5 sm:px-3 h-8 rounded-full text-xs font-semibold border transition-colors shrink-0 ${
              activeTab === "queue"
                ? "bg-white/15 border-white/40 text-white"
                : "bg-[#0d0e12] border-[#242733] text-[#9ca3b5] hover:text-white"
            }`}
          >
            <ListMusic className="w-3.5 h-3.5 text-[#e5b869]" />
            <span className="font-mono">{queue.length}/20</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3.5">
          {/* TAB 1: SEARCH YOUTUBE */}
          {activeTab === "search" && (
            <div className="space-y-3.5">
              <form onSubmit={(e) => void handleSearch(e)} className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-[#687085] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search YouTube"
                    className="w-full h-10 pl-10 pr-3 rounded-xl bg-[#0d0e12] border border-[#242733] focus:border-[#00c8ff] focus:outline-none text-sm text-white placeholder:text-[#687085]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={searching}
                  className="h-10 px-4 rounded-xl bg-[#00c8ff] hover:bg-[#24d3ff] disabled:opacity-60 text-[#0d0e12] text-sm font-bold shrink-0 transition-colors flex items-center gap-1.5"
                >
                  {searching && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Search</span>
                </button>
              </form>

              {/* Video / Playlist Type Filter */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSearchType("video");
                    if (hasApiKey && searchQuery.trim()) {
                      void handleSearch(undefined, "video");
                    }
                  }}
                  className={`px-3 h-7 rounded-lg text-[11px] font-semibold border transition-colors ${
                    searchType === "video"
                      ? "bg-white text-[#0d0e12] border-white"
                      : "bg-[#0d0e12] text-[#9ca3b5] border-[#242733] hover:text-white"
                  }`}
                >
                  Videos
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSearchType("playlist");
                    if (hasApiKey && searchQuery.trim()) {
                      void handleSearch(undefined, "playlist");
                    }
                  }}
                  className={`px-3 h-7 rounded-lg text-[11px] font-semibold border transition-colors ${
                    searchType === "playlist"
                      ? "bg-[#e5b869] text-[#0d0e12] border-[#e5b869]"
                      : "bg-[#0d0e12] text-[#9ca3b5] border-[#242733] hover:text-white"
                  }`}
                >
                  Playlists
                </button>
              </div>

              {!hasApiKey && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/25 flex items-start gap-2.5 text-xs text-amber-200 leading-relaxed">
                  <Info className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-amber-100">
                      Live YouTube API search key not configured
                    </p>
                    <p className="text-amber-200/85 mt-0.5">
                      Use{" "}
                      <button
                        type="button"
                        onClick={() => setActiveTab("paste")}
                        className="underline font-semibold text-white"
                      >
                        Paste Link
                      </button>{" "}
                      or{" "}
                      <button
                        type="button"
                        onClick={() => setActiveTab("playlist")}
                        className="underline font-semibold text-white"
                      >
                        Add Playlist
                      </button>{" "}
                      right away, or add{" "}
                      <code className="px-1 py-0.5 rounded bg-black/30 text-[10px]">
                        NEXT_PUBLIC_YOUTUBE_API_KEY
                      </code>{" "}
                      in Vercel environment variables to enable live search.
                    </p>
                  </div>
                </div>
              )}

              {searchError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/30 text-xs text-rose-200"
                >
                  {searchError}
                </div>
              )}

              {/* Live YouTube Data API Results */}
              {apiResults !== null && !searching && (
                <div className="space-y-2">
                  {apiResults.length === 0 ? (
                    <p className="text-center py-6 text-xs text-[#9ca3b5]">
                      No YouTube {searchType}s found for &ldquo;{searchQuery.trim()}&rdquo;.
                    </p>
                  ) : (
                    apiResults.map((res) => (
                      <div
                        key={`${res.kind}_${res.id}`}
                        className="flex flex-col sm:flex-row sm:items-center gap-3 p-2.5 rounded-xl bg-[#0d0e12]/75 border border-[#242733] hover:border-[#343a4c] transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="relative w-24 aspect-video rounded-lg overflow-hidden bg-[#1e212b] shrink-0">
                            <img
                              src={res.thumbnail}
                              alt={res.title}
                              onError={(e) => {
                                e.currentTarget.src = "/images/thumb-video.jpg";
                              }}
                              className="w-full h-full object-cover"
                            />
                            {res.kind === "playlist" && (
                              <span className="absolute bottom-1 right-1 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-black/80 text-[8px] font-bold text-[#e5b869]">
                                <ListVideo className="w-2.5 h-2.5" />
                                LIST
                              </span>
                            )}
                            {res.isLive && (
                              <span className="absolute top-1 left-1 inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-rose-600/90 text-[8px] font-bold text-white">
                                <Radio className="w-2 h-2" />
                                LIVE
                              </span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs sm:text-sm font-semibold text-white line-clamp-2">
                              {res.title}
                            </p>
                            <p className="text-[11px] text-[#9ca3b5] truncate mt-0.5">
                              {res.channel}
                            </p>
                          </div>
                        </div>

                        {res.kind === "playlist" ? (
                          <button
                            type="button"
                            onClick={() => void handleLoadPlaylistId(res.id, res.title)}
                            className="h-8 px-3 rounded-lg bg-[#e5b869] hover:bg-[#f0ca82] text-[#0d0e12] text-xs font-bold shrink-0 transition-colors"
                          >
                            Load Full Playlist
                          </button>
                        ) : (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={isFull}
                              onClick={() => {
                                const item = createQueueItem(
                                  res.id,
                                  currentUserName,
                                  currentUserId,
                                  {
                                    title: res.title,
                                    channel: res.channel,
                                    duration: res.isLive ? "LIVE" : "YouTube",
                                    isLive: res.isLive,
                                  }
                                );
                                onAddVideo(item, !currentVideoId);
                              }}
                              className="h-8 px-2.5 rounded-lg bg-[#1e212b] hover:bg-[#2a2f3d] border border-[#2d3242] text-xs font-semibold text-white disabled:opacity-45 transition-colors"
                            >
                              Add to Room
                            </button>
                            <button
                              type="button"
                              disabled={isFull && !queue.some((q) => q.id === res.id)}
                              onClick={() => {
                                const existing = queue.find((q) => q.id === res.id);
                                if (existing) {
                                  onPlayVideo(existing.id);
                                  onClose();
                                  return;
                                }
                                const item = createQueueItem(
                                  res.id,
                                  currentUserName,
                                  currentUserId,
                                  {
                                    title: res.title,
                                    channel: res.channel,
                                    duration: res.isLive ? "LIVE" : "YouTube",
                                    isLive: res.isLive,
                                  }
                                );
                                if (onAddVideo(item, true)) {
                                  onClose();
                                }
                              }}
                              className="h-8 px-2.5 rounded-lg bg-[#00c8ff] hover:bg-[#24d3ff] text-[#0d0e12] text-xs font-bold transition-colors"
                            >
                              Play Now
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* Quick Add Curated Fallback (always visible when no API search results) */}
              {apiResults === null && (
                <div className="space-y-2 pt-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#687085]">
                    Quick Add Videos &amp; Live Streams
                  </p>
                  {quickCatalogFiltered.map((vid) => (
                    <div
                      key={vid.id}
                      className="flex items-center gap-3 p-2.5 rounded-xl bg-[#0d0e12]/70 border border-[#242733]"
                    >
                      <div className="relative w-20 aspect-video rounded-lg overflow-hidden bg-[#1e212b] shrink-0">
                        <img
                          src={getYouTubeThumbnail(vid.id)}
                          alt={vid.title}
                          onError={(e) => {
                            e.currentTarget.src =
                              vid.category === "Music"
                                ? "/images/thumb-music.jpg"
                                : "/images/thumb-video.jpg";
                          }}
                          className="w-full h-full object-cover"
                        />
                        {vid.isLive && (
                          <span className="absolute top-1 left-1 inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-rose-600/90 text-[8px] font-bold text-white">
                            <Radio className="w-2 h-2" />
                            LIVE
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-sm font-semibold text-white truncate">
                          {vid.title}
                        </p>
                        <p className="text-[11px] text-[#9ca3b5] truncate">
                          {vid.channel} · {vid.duration}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isFull}
                          onClick={() => {
                            const item = createQueueItem(
                              vid.id,
                              currentUserName,
                              currentUserId,
                              vid
                            );
                            onAddVideo(item, !currentVideoId);
                          }}
                          className="h-8 px-2.5 rounded-lg bg-[#1e212b] hover:bg-[#2a2f3d] border border-[#2d3242] text-xs font-semibold text-white disabled:opacity-45"
                        >
                          <Plus className="w-3.5 h-3.5 inline -mt-0.5 mr-0.5" />
                          Add
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const item = createQueueItem(
                              vid.id,
                              currentUserName,
                              currentUserId,
                              vid
                            );
                            if (onAddVideo(item, true)) {
                              onClose();
                            }
                          }}
                          className="h-8 px-2.5 rounded-lg bg-[#00c8ff] hover:bg-[#24d3ff] text-[#0d0e12] text-xs font-bold"
                        >
                          Play
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: ADD PLAYLIST */}
          {activeTab === "playlist" && (
            <form onSubmit={(e) => void handleAddPlaylistSubmit(e)} className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#0d0e12]/80 border border-[#242733] space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#e5b869]/15 border border-[#e5b869]/30 flex items-center justify-center text-[#e5b869]">
                    <ListVideo className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      Load Full YouTube Playlist
                    </h3>
                    <p className="text-xs text-[#9ca3b5]">
                      Paste any playlist URL (<code className="text-[#e5b869]">?list=PL...</code>) or Playlist ID.
                    </p>
                  </div>
                </div>

                <input
                  type="text"
                  value={playlistInput}
                  onChange={(e) => {
                    setPlaylistInput(e.target.value);
                    setPlaylistError(null);
                  }}
                  placeholder="https://www.youtube.com/playlist?list=PL..."
                  className="w-full h-11 px-3.5 rounded-xl bg-[#171921] border border-[#2d3242] focus:border-[#e5b869] focus:outline-none text-sm text-white placeholder:text-[#687085]"
                />

                {playlistError && (
                  <p role="alert" className="text-xs text-rose-300 font-medium">
                    {playlistError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loadingPlaylist || !playlistInput.trim()}
                  className="w-full h-11 rounded-xl bg-[#e5b869] hover:bg-[#f0ca82] disabled:opacity-50 text-[#0d0e12] text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  {loadingPlaylist && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Load Full Playlist</span>
                </button>
              </div>

              <p className="text-xs text-[#9ca3b5] leading-relaxed px-1">
                {hasApiKey
                  ? "We'll fetch up to 20 videos into the room queue and load the full playlist directly inside the YouTube player for everyone in the room."
                  : "Even without a YouTube API key, the YouTube player loads the entire playlist natively so everyone in the room can watch and skip tracks together."}
              </p>
            </form>
          )}

          {/* TAB 3: PASTE LINK */}
          {activeTab === "paste" && (
            <form onSubmit={(e) => void handlePasteSubmit(e)} className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#0d0e12]/80 border border-[#242733] space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#00c8ff]/15 border border-[#00c8ff]/30 flex items-center justify-center text-[#00c8ff]">
                    <Link2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      Paste YouTube Video or Playlist Link
                    </h3>
                    <p className="text-xs text-[#9ca3b5]">
                      Supports watch URLs, youtu.be, Shorts, Live, and full playlists.
                    </p>
                  </div>
                </div>

                <input
                  type="text"
                  autoFocus
                  value={pasteInput}
                  onChange={(e) => {
                    setPasteInput(e.target.value);
                    setPasteError(null);
                  }}
                  placeholder="https://youtu.be/... or https://youtube.com/playlist?list=..."
                  className="w-full h-11 px-3.5 rounded-xl bg-[#171921] border border-[#2d3242] focus:border-[#00c8ff] focus:outline-none text-sm text-white placeholder:text-[#687085]"
                />

                {pasteInput.trim() && parsedPaste && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-[11px] font-semibold text-emerald-300">
                    <span>
                      Detected:{" "}
                      {parsedPaste.kind === "playlist"
                        ? `Full Playlist (${parsedPaste.playlistId.slice(0, 12)}…)`
                        : `Single Video (${parsedPaste.videoId})`}
                    </span>
                  </div>
                )}

                {pasteError && (
                  <p role="alert" className="text-xs text-rose-300 font-medium">
                    {pasteError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={pasteLoading || !pasteInput.trim()}
                  className="w-full h-11 rounded-xl bg-[#00c8ff] hover:bg-[#24d3ff] disabled:opacity-50 text-[#0d0e12] text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  {pasteLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {parsedPaste?.kind === "playlist"
                      ? "Load Full Playlist"
                      : "Play in Room"}
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 4: QUEUE / PLAYLIST DRAWER */}
          {activeTab === "queue" && (
            <div className="space-y-3">
              {currentPlaylistId && (
                <div className="p-3 rounded-xl bg-[#e5b869]/12 border border-[#e5b869]/30 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#e5b869]">
                      Active Playlist
                    </p>
                    <p className="text-xs sm:text-sm font-semibold text-white truncate">
                      {currentPlaylistTitle || currentPlaylistId}
                    </p>
                    <p className="text-[11px] text-[#9ca3b5]">
                      Track {currentPlaylistIndex + 1}
                      {queue.length > 0 ? ` of ${queue.length}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={onPrevVideo}
                      aria-label="Previous video"
                      className="w-8 h-8 rounded-lg bg-[#0d0e12] hover:bg-white/10 border border-[#2d3242] text-white flex items-center justify-center"
                    >
                      <SkipBack className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={onNextVideo}
                      aria-label="Next video"
                      className="w-8 h-8 rounded-lg bg-[#0d0e12] hover:bg-white/10 border border-[#2d3242] text-white flex items-center justify-center"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {queue.length === 0 ? (
                <div className="py-10 text-center space-y-2.5">
                  <p className="text-sm text-[#9ca3b5]">
                    {currentPlaylistId
                      ? "Playlist is streaming natively in the YouTube player. Use Previous / Next to skip tracks."
                      : "Your room queue is empty. Search YouTube, paste a link, or load a playlist."}
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab("search")}
                    className="inline-flex items-center gap-1.5 px-4 h-9 rounded-xl bg-[#00c8ff] hover:bg-[#24d3ff] text-[#0d0e12] text-xs font-bold"
                  >
                    <Search className="w-3.5 h-3.5" />
                    Search YouTube
                  </button>
                </div>
              ) : (
                queue.map((item, idx) => {
                  const isCurrent = item.id === currentVideoId;
                  return (
                    <div
                      key={item.queueItemId}
                      className={`flex items-center gap-3 p-2.5 rounded-xl border transition-colors ${
                        isCurrent
                          ? "bg-[#00c8ff]/10 border-[#00c8ff]/45"
                          : "bg-[#0d0e12]/70 border-[#242733] hover:border-[#343a4c]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onPlayVideo(item.id);
                          onClose();
                        }}
                        className="relative w-24 aspect-video rounded-lg overflow-hidden bg-[#1e212b] shrink-0 group"
                      >
                        <img
                          src={item.thumbnail}
                          alt={item.title}
                          onError={(e) => {
                            e.currentTarget.src = "/images/thumb-video.jpg";
                          }}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                          <Play className="w-5 h-5 text-white fill-white" />
                        </div>
                        <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/75 text-[9px] font-mono font-semibold text-white">
                          {item.isLive ? "LIVE" : item.duration}
                        </span>
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-mono text-[#687085] shrink-0">
                            {idx + 1}.
                          </span>
                          {isCurrent && (
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#00c8ff] text-[#0d0e12] shrink-0">
                              Playing
                            </span>
                          )}
                          <p className="text-sm font-semibold text-white truncate">
                            {item.title}
                          </p>
                        </div>
                        <p className="text-xs text-[#9ca3b5] mt-0.5 truncate">
                          Added by <span className="text-[#e5b869]">{item.addedBy}</span>
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setPendingDelete(item)}
                        aria-label={`Remove ${item.title}`}
                        className="w-8 h-8 rounded-lg hover:bg-rose-500/15 text-[#9ca3b5] hover:text-rose-400 flex items-center justify-center shrink-0 transition-colors"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      {/* Delete Confirmation Dialog */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          onClick={(e) => {
            e.stopPropagation();
            setPendingDelete(null);
          }}
        >
          <div
            className="animate-modal w-full max-w-sm rounded-2xl bg-[#171921] border border-[#2d3242] p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-white">Delete video</h3>
                <p className="text-sm text-[#9ca3b5] mt-1">
                  Are you sure you want to delete this video?
                </p>
                <p className="text-xs text-[#e5b869] mt-1.5 line-clamp-1">
                  {pendingDelete.title}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="flex-1 h-10 rounded-xl border border-[#242733] hover:bg-white/5 text-sm font-medium text-[#9ca3b5] hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onRemoveVideo(pendingDelete.queueItemId);
                  setPendingDelete(null);
                }}
                className="flex-1 h-10 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-sm font-semibold transition-colors"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
