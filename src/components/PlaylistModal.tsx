"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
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
  Compass,
  Mic,
  MicOff,
  ArrowUp,
  ArrowDown,
  Lock,
} from "lucide-react";
import type { VideoItem } from "@/types/room";
import {
  createQueueItem,
  extractYouTubePlaylistId,
  fetchYouTubePlaylistItems,
  getYouTubeApiKey,
  parseYouTubeInput,
  searchYouTubeApi,
  type YouTubeSearchResult,
} from "@/lib/youtube";

const QUICK_CATEGORIES = [
  "Music",
  "Study",
  "Lo-fi",
  "Live",
  "Gaming",
  "Podcasts",
  "Coding",
  "News",
];

function formatRelativeTime(iso?: string): string {
  if (!iso) return "";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks}w ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  const years = Math.floor(days / 365);
  return `${years}y ago`;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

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
  isHost?: boolean;
  onAddVideo: (item: VideoItem, playNow?: boolean) => boolean;
  onLoadPlaylist: (payload: {
    playlistId: string;
    playlistTitle?: string;
    items: VideoItem[];
    initialVideoId?: string | null;
  }) => void;
  onRemoveVideo: (queueItemId: string) => void;
  onReorderQueue?: (nextQueue: VideoItem[]) => void;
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
  isHost = true,
  onAddVideo,
  onLoadPlaylist,
  onRemoveVideo,
  onReorderQueue,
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
  const [hasSearched, setHasSearched] = useState(false);
  const [showCategories, setShowCategories] = useState(false);
  const [listening, setListening] = useState(false);
  const [hasApiKey] = useState(() => Boolean(getYouTubeApiKey()));
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const [playlistInput, setPlaylistInput] = useState("");
  const [loadingPlaylist, setLoadingPlaylist] = useState(false);
  const [playlistError, setPlaylistError] = useState<string | null>(null);

  const [pasteInput, setPasteInput] = useState("");
  const [pasteLoading, setPasteLoading] = useState(false);
  const [pasteError, setPasteError] = useState<string | null>(null);

  const [pendingDelete, setPendingDelete] = useState<VideoItem | null>(null);

  const isFull = queue.length >= 20;

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore cleanup errors
      }
    };
  }, []);

  const parsedPaste = useMemo(() => parseYouTubeInput(pasteInput), [pasteInput]);

  const handleBack = () => {
    if (activeTab === "paste" || activeTab === "playlist") {
      setActiveTab("search");
      return;
    }
    onClose();
  };

  const handleClearSearch = () => {
    setSearchQuery("");
    setHasSearched(false);
    setApiResults(null);
    setSearchError(null);
  };

  const handleSearch = async (
    e?: React.FormEvent,
    nextType?: "video" | "playlist",
    queryOverride?: string
  ) => {
    e?.preventDefault();
    const typeToUse = nextType ?? searchType;
    const q = (queryOverride ?? searchQuery).trim();
    if (!q) {
      handleClearSearch();
      return;
    }
    if (queryOverride !== undefined) {
      setSearchQuery(queryOverride);
    }
    setHasSearched(true);
    setShowCategories(false);
    if (!hasApiKey) {
      setApiResults(null);
      setSearchError(null);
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

  const handleVoiceSearch = () => {
    if (typeof window === "undefined") return;
    if (listening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }

    const speechWindow = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Recognition =
      speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      onShowToast("Voice search is not supported in this browser.", "info");
      return;
    }

    try {
      const recognition = new Recognition();
      recognition.lang = "en-US";
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim() ?? "";
        if (transcript) {
          void handleSearch(undefined, searchType, transcript);
        }
      };
      recognition.onerror = () => {
        setListening(false);
        onShowToast("Could not capture voice input. Please try again.", "warning");
      };
      recognition.onend = () => {
        setListening(false);
      };
      recognitionRef.current = recognition;
      setListening(true);
      recognition.start();
    } catch {
      setListening(false);
      onShowToast("Microphone access unavailable for voice search.", "warning");
    }
  };

  const handleLoadPlaylistId = async (
    playlistId: string,
    titleHint?: string,
    initialVideoId?: string | null
  ) => {
    if (!isHost) {
      onShowToast("Only the room host can load playlists.", "warning");
      return;
    }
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
    if (!isHost) {
      onShowToast("Only the room host can load playlists.", "warning");
      return;
    }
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
    if (!isHost) {
      onShowToast("Only the room host can add or play videos.", "warning");
      return;
    }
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

        {/* Non-Host Lock Notice */}
        {!isHost && (
          <div className="px-4 py-2 bg-amber-500/12 border-b border-amber-500/25 flex items-center gap-2 text-xs font-medium text-amber-200 shrink-0">
            <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Synced with Host — Only the host can add, remove, or reorder videos.</span>
          </div>
        )}

        {/* Scrollable Body */}
        <div
          className={`flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3.5 ${
            activeTab === "search" ? "bg-[#0f0f0f]" : ""
          }`}
        >
          {/* TAB 1: OFFICIAL YOUTUBE-STYLE SEARCH */}
          {activeTab === "search" && !hasSearched && !searching && (
            <div className="min-h-full flex flex-col items-center justify-center py-8 px-1 space-y-6">
              {/* Centered Red YouTube Play Logo */}
              <div
                aria-hidden="true"
                className="w-[72px] h-[50px] rounded-[14px] bg-[#FF0000] flex items-center justify-center shadow-[0_8px_28px_-6px_rgba(255,0,0,0.55)] select-none"
              >
                <Play className="w-7 h-7 fill-white text-white ml-1" />
              </div>

              {/* Pill-shaped Dark Search Bar with Compass (Explore) & Mic (Voice Search) */}
              <div className="w-full max-w-md space-y-3">
                <form
                  onSubmit={(e) => void handleSearch(e)}
                  className="flex items-center gap-1.5 h-12 px-2 rounded-full bg-[#212121] border border-white/10 focus-within:border-white/25 transition-colors shadow-sm"
                >
                  <button
                    type="button"
                    onClick={() => setShowCategories((prev) => !prev)}
                    aria-label="Explore quick categories"
                    title="Explore categories"
                    className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      showCategories
                        ? "bg-white/15 text-white"
                        : "text-[#aaaaaa] hover:text-white hover:bg-white/10"
                    }`}
                  >
                    <Compass className="w-5 h-5" />
                  </button>

                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search YouTube"
                    className="flex-1 min-w-0 bg-transparent text-[15px] text-[#f1f1f1] placeholder:text-[#888888] focus:outline-none px-1"
                  />

                  {searchQuery && (
                    <button
                      type="button"
                      onClick={handleClearSearch}
                      aria-label="Clear search"
                      className="w-8 h-8 rounded-full text-[#aaaaaa] hover:text-white hover:bg-white/10 flex items-center justify-center shrink-0 transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleVoiceSearch}
                    aria-label={listening ? "Stop voice search" : "Search with voice"}
                    title={listening ? "Listening…" : "Search with voice"}
                    className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      listening
                        ? "bg-[#FF0000] text-white animate-pulse"
                        : "bg-white/8 text-[#f1f1f1] hover:bg-white/15"
                    }`}
                  >
                    {listening ? (
                      <MicOff className="w-4 h-4" />
                    ) : (
                      <Mic className="w-4 h-4" />
                    )}
                  </button>
                </form>

                {/* Optional Quick Category Chips (toggled by Compass icon) */}
                {showCategories && (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                    {QUICK_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => void handleSearch(undefined, searchType, cat)}
                        className="px-3.5 h-8 rounded-full bg-[#212121] hover:bg-[#303030] border border-white/10 text-xs font-medium text-[#f1f1f1] transition-colors"
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                )}

                {listening && (
                  <p className="text-center text-xs font-medium text-[#ff6b6b]">
                    Listening… speak your search query
                  </p>
                )}
              </div>

              {/* Official YouTube-Style Rounded Dark Empty Card */}
              <div className="w-full max-w-md rounded-2xl bg-[#212121] border border-white/[0.06] px-6 py-7 text-center space-y-2 shadow-sm">
                <h3 className="text-lg font-bold text-[#f1f1f1] tracking-tight">
                  Try searching to get started
                </h3>
                <p className="text-[13px] text-[#aaaaaa] leading-relaxed">
                  Start watching videos to help us build a feed of videos that you&apos;ll love.
                </p>
              </div>
            </div>
          )}

          {/* TAB 1: SEARCH RESULTS STATE */}
          {activeTab === "search" && (hasSearched || searching) && (
            <div className="space-y-3.5">
              {/* Top Compact YouTube Pill Search Bar */}
              <form
                onSubmit={(e) => void handleSearch(e)}
                className="flex items-center gap-2"
              >
                <div className="flex-1 min-w-0 flex items-center gap-1 h-11 px-2.5 rounded-full bg-[#212121] border border-white/10 focus-within:border-white/25 transition-colors">
                  <Search className="w-4 h-4 text-[#aaaaaa] shrink-0 ml-1" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search YouTube"
                    className="flex-1 min-w-0 bg-transparent text-sm text-[#f1f1f1] placeholder:text-[#888888] focus:outline-none px-1.5"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={handleClearSearch}
                      aria-label="Clear search and return home"
                      className="w-7 h-7 rounded-full text-[#aaaaaa] hover:text-white hover:bg-white/10 flex items-center justify-center shrink-0 transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleVoiceSearch}
                    aria-label={listening ? "Stop voice search" : "Search with voice"}
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      listening
                        ? "bg-[#FF0000] text-white animate-pulse"
                        : "text-[#f1f1f1] hover:bg-white/10"
                    }`}
                  >
                    {listening ? (
                      <MicOff className="w-4 h-4" />
                    ) : (
                      <Mic className="w-4 h-4" />
                    )}
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={searching}
                  className="h-11 px-4 rounded-full bg-[#212121] hover:bg-[#303030] border border-white/10 disabled:opacity-60 text-[#f1f1f1] text-xs font-semibold shrink-0 transition-colors flex items-center gap-1.5"
                >
                  {searching && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Search</span>
                </button>
              </form>

              {/* Videos | Playlists Filter Chips */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSearchType("video");
                    if (searchQuery.trim()) {
                      void handleSearch(undefined, "video");
                    }
                  }}
                  className={`px-3.5 h-8 rounded-lg text-xs font-medium transition-colors ${
                    searchType === "video"
                      ? "bg-[#f1f1f1] text-[#0f0f0f]"
                      : "bg-[#212121] text-[#f1f1f1] hover:bg-[#303030]"
                  }`}
                >
                  Videos
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSearchType("playlist");
                    if (searchQuery.trim()) {
                      void handleSearch(undefined, "playlist");
                    }
                  }}
                  className={`px-3.5 h-8 rounded-lg text-xs font-medium transition-colors ${
                    searchType === "playlist"
                      ? "bg-[#f1f1f1] text-[#0f0f0f]"
                      : "bg-[#212121] text-[#f1f1f1] hover:bg-[#303030]"
                  }`}
                >
                  Playlists
                </button>
              </div>

              {/* Missing API Key Inline Note */}
              {!hasApiKey && (
                <div className="p-4 rounded-2xl bg-[#212121] border border-white/10 flex items-start gap-3 text-xs text-[#dddddd] leading-relaxed">
                  <Info className="w-4 h-4 text-[#aaaaaa] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-[#f1f1f1]">
                      Live YouTube search requires an API key
                    </p>
                    <p className="text-[#aaaaaa] mt-1">
                      Use{" "}
                      <button
                        type="button"
                        onClick={() => setActiveTab("paste")}
                        className="underline font-semibold text-[#f1f1f1]"
                      >
                        Paste Link
                      </button>{" "}
                      or{" "}
                      <button
                        type="button"
                        onClick={() => setActiveTab("playlist")}
                        className="underline font-semibold text-[#f1f1f1]"
                      >
                        Add Playlist
                      </button>{" "}
                      to watch right away, or add{" "}
                      <code className="px-1.5 py-0.5 rounded bg-black/40 text-[10px] text-[#f1f1f1]">
                        NEXT_PUBLIC_YOUTUBE_API_KEY
                      </code>{" "}
                      in Vercel environment variables to enable live YouTube search.
                    </p>
                  </div>
                </div>
              )}

              {searchError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-2xl bg-rose-500/12 border border-rose-500/30 text-xs text-rose-200"
                >
                  {searchError}
                </div>
              )}

              {/* Loading Skeleton Feed */}
              {searching && (
                <div className="space-y-5 pt-1">
                  {[0, 1].map((idx) => (
                    <div key={idx} className="space-y-2.5 animate-pulse">
                      <div className="w-full aspect-video rounded-xl bg-[#212121]" />
                      <div className="space-y-1.5 px-0.5">
                        <div className="h-4 w-4/5 rounded bg-[#212121]" />
                        <div className="h-3 w-2/5 rounded bg-[#212121]" />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* YouTube Mobile 16:9 Result Cards */}
              {apiResults !== null && !searching && (
                <div className="space-y-5 pt-1 pb-2">
                  {apiResults.length === 0 ? (
                    <div className="rounded-2xl bg-[#212121] border border-white/[0.06] px-6 py-8 text-center space-y-1.5">
                      <p className="text-sm font-semibold text-[#f1f1f1]">
                        No results found
                      </p>
                      <p className="text-xs text-[#aaaaaa]">
                        No YouTube {searchType}s matched &ldquo;{searchQuery.trim()}&rdquo;.
                      </p>
                    </div>
                  ) : (
                    apiResults.map((res) => {
                      const relTime = formatRelativeTime(res.publishedAt);
                      const existing = queue.find((q) => q.id === res.id);
                      const badgeText = res.isLive
                        ? "LIVE"
                        : res.kind === "playlist"
                        ? "PLAYLIST"
                        : res.duration || "";

                      return (
                        <article
                          key={`${res.kind}_${res.id}`}
                          className="space-y-2.5"
                        >
                          {/* Large 16:9 Thumbnail with Duration / LIVE Badge */}
                          <button
                            type="button"
                            onClick={() => {
                              if (res.kind === "playlist") {
                                void handleLoadPlaylistId(res.id, res.title);
                                return;
                              }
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
                                  duration: res.isLive
                                    ? "LIVE"
                                    : res.duration || "YouTube",
                                  isLive: res.isLive,
                                }
                              );
                              if (onAddVideo(item, true)) {
                                onClose();
                              }
                            }}
                            className="group relative block w-full aspect-video rounded-xl overflow-hidden bg-[#212121] text-left focus:outline-none focus:ring-2 focus:ring-white/30"
                          >
                            <img
                              src={res.thumbnail}
                              alt={res.title}
                              onError={(e) => {
                                e.currentTarget.src = "/images/thumb-video.jpg";
                              }}
                              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                            />
                            {badgeText && (
                              <span
                                className={`absolute bottom-2 right-2 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-semibold tracking-tight ${
                                  res.isLive
                                    ? "bg-[#FF0000] text-white"
                                    : res.kind === "playlist"
                                    ? "bg-black/85 text-[#f1f1f1]"
                                    : "bg-black/80 text-white font-mono"
                                }`}
                              >
                                {res.isLive && <Radio className="w-2.5 h-2.5" />}
                                {res.kind === "playlist" && (
                                  <ListVideo className="w-3 h-3" />
                                )}
                                {badgeText}
                              </span>
                            )}
                          </button>

                          {/* Title, Channel Metadata & Compact Actions */}
                          <div className="flex items-start justify-between gap-3 px-0.5">
                            <div className="min-w-0 flex-1">
                              <h4 className="text-[15px] font-medium text-[#f1f1f1] leading-snug line-clamp-2">
                                {res.title}
                              </h4>
                              <p className="text-xs text-[#aaaaaa] mt-1 truncate">
                                {res.channel}
                                {res.isLive
                                  ? " · Live now"
                                  : relTime
                                  ? ` · ${relTime}`
                                  : ""}
                              </p>
                            </div>

                            {res.kind === "playlist" ? (
                              <button
                                type="button"
                                disabled={!isHost}
                                onClick={() =>
                                  void handleLoadPlaylistId(res.id, res.title)
                                }
                                className="h-8 px-3 rounded-full bg-[#f1f1f1] hover:bg-white disabled:opacity-45 disabled:cursor-not-allowed text-[#0f0f0f] text-xs font-semibold shrink-0 transition-colors"
                              >
                                Load Full Playlist
                              </button>
                            ) : (
                              <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                                <button
                                  type="button"
                                  disabled={isFull || !isHost}
                                  onClick={() => {
                                    if (!isHost) return;
                                    const item = createQueueItem(
                                      res.id,
                                      currentUserName,
                                      currentUserId,
                                      {
                                        title: res.title,
                                        channel: res.channel,
                                        duration: res.isLive
                                          ? "LIVE"
                                          : res.duration || "YouTube",
                                        isLive: res.isLive,
                                      }
                                    );
                                    onAddVideo(item, !currentVideoId);
                                  }}
                                  className="inline-flex items-center gap-1 h-8 px-3 rounded-full bg-[#212121] hover:bg-[#303030] border border-white/10 text-xs font-semibold text-[#f1f1f1] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Add</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={(isFull && !existing) || !isHost}
                                  onClick={() => {
                                    if (!isHost) return;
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
                                        duration: res.isLive
                                          ? "LIVE"
                                          : res.duration || "YouTube",
                                        isLive: res.isLive,
                                      }
                                    );
                                    if (onAddVideo(item, true)) {
                                      onClose();
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 h-8 px-3.5 rounded-full bg-[#f1f1f1] hover:bg-white text-[#0f0f0f] text-xs font-semibold disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                                >
                                  <Play className="w-3 h-3 fill-current" />
                                  <span>Play</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </article>
                      );
                    })
                  )}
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
                  disabled={!isHost}
                  value={playlistInput}
                  onChange={(e) => {
                    setPlaylistInput(e.target.value);
                    setPlaylistError(null);
                  }}
                  placeholder="https://www.youtube.com/playlist?list=PL..."
                  className="w-full h-11 px-3.5 rounded-xl bg-[#171921] border border-[#2d3242] focus:border-[#e5b869] focus:outline-none disabled:opacity-50 text-sm text-white placeholder:text-[#687085]"
                />

                {playlistError && (
                  <p role="alert" className="text-xs text-rose-300 font-medium">
                    {playlistError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={!isHost || loadingPlaylist || !playlistInput.trim()}
                  className="w-full h-11 rounded-xl bg-[#e5b869] hover:bg-[#f0ca82] disabled:opacity-50 disabled:cursor-not-allowed text-[#0d0e12] text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  {loadingPlaylist && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{isHost ? "Load Full Playlist" : "Host Only"}</span>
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
                  autoFocus={isHost}
                  disabled={!isHost}
                  value={pasteInput}
                  onChange={(e) => {
                    setPasteInput(e.target.value);
                    setPasteError(null);
                  }}
                  placeholder="https://youtu.be/... or https://youtube.com/playlist?list=..."
                  className="w-full h-11 px-3.5 rounded-xl bg-[#171921] border border-[#2d3242] focus:border-[#00c8ff] focus:outline-none disabled:opacity-50 text-sm text-white placeholder:text-[#687085]"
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
                  disabled={!isHost || pasteLoading || !pasteInput.trim()}
                  className="w-full h-11 rounded-xl bg-[#00c8ff] hover:bg-[#24d3ff] disabled:opacity-50 disabled:cursor-not-allowed text-[#0d0e12] text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  {pasteLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {!isHost
                      ? "Host Only"
                      : parsedPaste?.kind === "playlist"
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
                      disabled={!isHost}
                      onClick={onPrevVideo}
                      aria-label="Previous video"
                      className="w-8 h-8 rounded-lg bg-[#0d0e12] hover:bg-white/10 disabled:opacity-45 disabled:cursor-not-allowed border border-[#2d3242] text-white flex items-center justify-center"
                    >
                      <SkipBack className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={onNextVideo}
                      aria-label="Next video"
                      className="w-8 h-8 rounded-lg bg-[#0d0e12] hover:bg-white/10 disabled:opacity-45 disabled:cursor-not-allowed border border-[#2d3242] text-white flex items-center justify-center"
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
                  {isHost && (
                    <button
                      type="button"
                      onClick={() => setActiveTab("search")}
                      className="inline-flex items-center gap-1.5 px-4 h-9 rounded-xl bg-[#00c8ff] hover:bg-[#24d3ff] text-[#0d0e12] text-xs font-bold"
                    >
                      <Search className="w-3.5 h-3.5" />
                      Search YouTube
                    </button>
                  )}
                </div>
              ) : (
                queue.map((item, idx) => {
                  const isCurrent = item.id === currentVideoId;
                  const moveItem = (dir: -1 | 1) => {
                    if (!isHost || !onReorderQueue) return;
                    const target = idx + dir;
                    if (target < 0 || target >= queue.length) return;
                    const next = [...queue];
                    const [moved] = next.splice(idx, 1);
                    next.splice(target, 0, moved);
                    onReorderQueue(next);
                  };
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
                        disabled={!isHost}
                        onClick={() => {
                          if (!isHost) return;
                          onPlayVideo(item.id);
                          onClose();
                        }}
                        className="relative w-24 aspect-video rounded-lg overflow-hidden bg-[#1e212b] shrink-0 group disabled:cursor-default"
                      >
                        <img
                          src={item.thumbnail}
                          alt={item.title}
                          onError={(e) => {
                            e.currentTarget.src = "/images/thumb-video.jpg";
                          }}
                          className="w-full h-full object-cover"
                        />
                        {isHost && (
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                            <Play className="w-5 h-5 text-white fill-white" />
                          </div>
                        )}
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

                      {isHost && (
                        <div className="flex items-center gap-0.5 shrink-0">
                          {onReorderQueue && queue.length > 1 && (
                            <div className="flex flex-col">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveItem(-1)}
                                aria-label={`Move ${item.title} up`}
                                className="w-6 h-5 rounded hover:bg-white/10 disabled:opacity-30 text-[#9ca3b5] hover:text-white flex items-center justify-center transition-colors"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === queue.length - 1}
                                onClick={() => moveItem(1)}
                                aria-label={`Move ${item.title} down`}
                                className="w-6 h-5 rounded hover:bg-white/10 disabled:opacity-30 text-[#9ca3b5] hover:text-white flex items-center justify-center transition-colors"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => setPendingDelete(item)}
                            aria-label={`Remove ${item.title}`}
                            className="w-8 h-8 rounded-lg hover:bg-rose-500/15 text-[#9ca3b5] hover:text-rose-400 flex items-center justify-center shrink-0 transition-colors"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      )}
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
