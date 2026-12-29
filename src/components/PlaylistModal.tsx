"use client";

import React, { useMemo, useState } from "react";
import {
  X,
  Link2,
  Search,
  Plus,
  Play,
  Radio,
  Trash2,
  ListMusic,
} from "lucide-react";
import type { VideoItem } from "@/types/room";
import {
  createQueueItem,
  extractYouTubeId,
  getYouTubeThumbnail,
  QUICK_ADD_CATALOG,
} from "@/lib/youtube";

interface PlaylistModalProps {
  open: boolean;
  onClose: () => void;
  queue: VideoItem[];
  currentVideoId: string | null;
  currentUserName: string;
  currentUserId: string;
  onAddVideo: (item: VideoItem, playNow?: boolean) => boolean;
  onRemoveVideo: (queueItemId: string) => void;
  onPlayVideo: (videoId: string) => void;
  onShowToast: (message: string, tone?: "info" | "success" | "warning" | "error") => void;
}

export function PlaylistModal({
  open,
  onClose,
  queue,
  currentVideoId,
  currentUserName,
  currentUserId,
  onAddVideo,
  onRemoveVideo,
  onPlayVideo,
  onShowToast,
}: PlaylistModalProps) {
  const [linkInput, setLinkInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [pendingDelete, setPendingDelete] = useState<VideoItem | null>(null);
  const [activeView, setActiveView] = useState<"queue" | "discover">("queue");

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return QUICK_ADD_CATALOG;
    return QUICK_ADD_CATALOG.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.channel.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  if (!open) return null;

  const isFull = queue.length >= 20;

  const handlePasteAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (isFull) {
      onShowToast("Queue limit reached (20/20).", "warning");
      return;
    }
    const videoId = extractYouTubeId(linkInput);
    if (!videoId) {
      onShowToast("Enter a valid YouTube URL or 11-character video ID.", "warning");
      return;
    }
    const item = createQueueItem(videoId, currentUserName, currentUserId);
    const added = onAddVideo(item, !currentVideoId);
    if (added) {
      setLinkInput("");
      setActiveView("queue");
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
        aria-label="Playlist and Queue"
        className="animate-sheet-up sm:animate-modal w-full sm:max-w-xl h-[86vh] sm:h-[82vh] max-h-[700px] rounded-t-2xl sm:rounded-2xl bg-[#171921]/96 border border-[#2a2e3d] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#242733] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#e5b869]/15 border border-[#e5b869]/30 flex items-center justify-center text-[#e5b869]">
              <ListMusic className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">Playlist / Queue</h2>
              <p className="text-xs text-[#9ca3b5]">Add YouTube videos or live streams</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="px-2.5 py-1 rounded-full bg-[#0d0e12] border border-[#242733] text-xs font-mono font-semibold text-[#e5b869]">
              {queue.length}/20
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close playlist modal"
              className="p-1.5 rounded-lg text-[#9ca3b5] hover:text-white hover:bg-white/5 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Paste YouTube link bar */}
        <form
          onSubmit={handlePasteAdd}
          className="px-5 py-3.5 bg-[#12141b] border-b border-[#242733] flex items-center gap-2 shrink-0"
        >
          <div className="relative flex-1 min-w-0">
            <Link2 className="w-4 h-4 text-[#687085] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={linkInput}
              onChange={(e) => setLinkInput(e.target.value)}
              placeholder="Paste link (YouTube URL or Video ID)"
              className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#0d0e12] border border-[#242733] focus:border-[#00c8ff] focus:outline-none text-sm text-white placeholder:text-[#687085]"
            />
          </div>
          <button
            type="submit"
            disabled={isFull}
            className="h-10 px-4 rounded-xl bg-[#00c8ff] hover:bg-[#24d3ff] disabled:bg-[#242733] text-[#0d0e12] disabled:text-[#687085] text-sm font-bold shrink-0 transition-colors"
          >
            Add
          </button>
        </form>

        {/* Tabs */}
        <div className="px-5 pt-3 pb-2 flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveView("queue")}
            className={`px-3.5 h-8 rounded-full text-xs font-semibold border transition-colors ${
              activeView === "queue"
                ? "bg-[#00c8ff]/16 border-[#00c8ff] text-[#00c8ff]"
                : "bg-[#0d0e12] border-[#242733] text-[#9ca3b5] hover:text-white"
            }`}
          >
            Queued ({queue.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveView("discover")}
            className={`px-3.5 h-8 rounded-full text-xs font-semibold border transition-colors ${
              activeView === "discover"
                ? "bg-[#e5b869]/18 border-[#e5b869] text-[#e5b869]"
                : "bg-[#0d0e12] border-[#242733] text-[#9ca3b5] hover:text-white"
            }`}
          >
            Quick Add Search
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 pb-5 space-y-2.5">
          {activeView === "queue" ? (
            <>
              {queue.length === 0 ? (
                <div className="py-10 text-center space-y-2.5">
                  <p className="text-sm text-[#9ca3b5]">
                    Your room queue is empty. Paste a YouTube link above or pick from Quick Add.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveView("discover")}
                    className="inline-flex items-center gap-1.5 px-4 h-9 rounded-xl bg-[#1e212b] hover:bg-[#272c3a] border border-[#2d3242] text-xs font-semibold text-[#e5b869]"
                  >
                    <Search className="w-3.5 h-3.5" />
                    Browse Quick Add
                  </button>
                </div>
              ) : (
                queue.map((item) => {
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
            </>
          ) : (
            <div className="space-y-3 pt-1">
              <div className="relative">
                <Search className="w-4 h-4 text-[#687085] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search quick-add videos & live streams..."
                  className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#0d0e12] border border-[#242733] focus:border-[#e5b869] focus:outline-none text-sm text-white placeholder:text-[#687085]"
                />
              </div>

              <div className="space-y-2">
                {searchResults.map((vid) => {
                  const alreadyInQueue = queue.some((q) => q.id === vid.id);
                  return (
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
                        className={`inline-flex items-center gap-1 h-8 px-3 rounded-lg text-xs font-semibold shrink-0 transition-colors ${
                          alreadyInQueue
                            ? "bg-[#1e212b] text-[#e5b869] border border-[#e5b869]/30 hover:bg-[#272b38]"
                            : "bg-[#00c8ff] hover:bg-[#24d3ff] text-[#0d0e12]"
                        }`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {alreadyInQueue ? "Add again" : "Add"}
                      </button>
                    </div>
                  );
                })}
                {searchResults.length === 0 && (
                  <p className="text-center py-6 text-xs text-[#9ca3b5]">
                    No quick-add matches. Try pasting a YouTube URL at the top!
                  </p>
                )}
              </div>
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
