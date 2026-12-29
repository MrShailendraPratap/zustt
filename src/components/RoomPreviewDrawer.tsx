"use client";

import React from "react";
import {
  X,
  Lock,
  Plus,
  Users,
  Play,
  ArrowRight,
  MicOff,
  Crown,
  TvMinimalPlay,
  Copy,
} from "lucide-react";
import type { Room } from "@/types/room";
import { Avatar } from "@/components/Avatar";
import { getYouTubeThumbnail } from "@/lib/youtube";

interface RoomPreviewDrawerProps {
  room: Room | null;
  onClose: () => void;
  onEnterRoom: (room: Room) => void;
  onCopyId: (id: string) => void;
}

export function RoomPreviewDrawer({
  room,
  onClose,
  onEnterRoom,
  onCopyId,
}: RoomPreviewDrawerProps) {
  if (!room) return null;

  const activeVideo =
    room.queue.find((v) => v.id === room.playback.currentVideoId) ??
    room.queue[0] ??
    null;
  const occupiedCount = room.seats.filter((s) => s.status === "occupied").length;

  return (
    <div
      className="fixed inset-0 z-[85] flex justify-end bg-black/72 backdrop-blur-sm"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Preview ${room.settings.title}`}
        onClick={(e) => e.stopPropagation()}
        className="animate-drawer-right w-full max-w-md h-full bg-[#0e1016]/96 backdrop-blur-xl border-l border-[rgba(212,175,106,0.22)] shadow-[-24px_0_80px_rgba(0,0,0,0.7)] flex flex-col overflow-hidden"
      >
        {/* Drawer Header */}
        <div className="px-6 py-4.5 border-b border-[rgba(212,175,106,0.14)] flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#090a0d] border border-[#2dd4ff]/30 text-[10px] font-semibold tracking-[0.08em] uppercase text-[#2dd4ff]">
                <span className="inline-flex items-end gap-[2px] h-2.5" aria-hidden="true">
                  <span className="eq-bar !h-2" />
                  <span className="eq-bar !h-2.5" />
                  <span className="eq-bar !h-1.5" />
                </span>
                Live · {room.viewerCount}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#d4af6a]/14 border border-[rgba(212,175,106,0.3)] text-[10px] font-semibold uppercase tracking-wide text-[#e8c98e]">
                {room.settings.tag}
              </span>
              {room.settings.hasPassword && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#1a1d26] border border-[rgba(212,175,106,0.4)] text-[10px] font-medium text-[#e8c98e]">
                  <Lock className="w-2.5 h-2.5" />
                  PIN
                </span>
              )}
            </div>

            <h2 className="font-editorial text-xl sm:text-2xl leading-snug text-[#f6f3ec]">
              {room.settings.title}
            </h2>

            <button
              type="button"
              onClick={() => onCopyId(room.id)}
              className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#a8a399] hover:text-[#e8c98e] transition-colors"
            >
              Video ID: {room.id}
              <Copy className="w-3 h-3" />
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close room preview"
            className="w-8 h-8 rounded-full bg-[#171a23] hover:bg-[#1f2330] border border-[rgba(212,175,106,0.2)] flex items-center justify-center text-[#a8a399] hover:text-[#f6f3ec] shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Preview Content */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {/* Mini YouTube Preview Placeholder */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#d4af6a]">
                Screening Preview
              </p>
              <span className="text-[11px] font-mono text-[#8a867e]">
                Queue {room.queue.length}/20
              </span>
            </div>

            <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-[#090a0d] border border-[rgba(212,175,106,0.2)] shadow-lg">
              {activeVideo ? (
                <>
                  <img
                    src={activeVideo.thumbnail || getYouTubeThumbnail(activeVideo.id)}
                    alt={activeVideo.title}
                    onError={(e) => {
                      e.currentTarget.src = room.thumbnail;
                    }}
                    className="w-full h-full object-cover opacity-80"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#090a0d]/95 via-[#090a0d]/25 to-transparent" />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="w-12 h-12 rounded-full bg-[#090a0d]/70 backdrop-blur-md border border-[#d4af6a]/60 flex items-center justify-center text-[#e8c98e] shadow-xl">
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    </span>
                  </div>
                  <div className="absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-[0.12em] text-[#2dd4ff] font-semibold">
                        YouTube Synced
                      </p>
                      <p className="text-xs font-semibold text-[#f6f3ec] truncate mt-0.5">
                        {activeVideo.title}
                      </p>
                    </div>
                    <span className="px-1.5 py-0.5 rounded bg-black/75 text-[9px] font-mono text-[#e8c98e] shrink-0">
                      {activeVideo.isLive ? "LIVE" : activeVideo.duration}
                    </span>
                  </div>
                </>
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-center p-5 bg-[radial-gradient(circle_at_50%_40%,rgba(212,175,106,0.08),transparent_68%)]">
                  <TvMinimalPlay className="w-7 h-7 text-[#d4af6a]/80 mb-2" />
                  <p className="text-xs font-medium text-[#d9d4c9]">
                    No screening queued yet
                  </p>
                  <p className="text-[11px] text-[#8a867e] mt-0.5">
                    Enter the room to paste a YouTube link or live stream
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Room Description / Announcement */}
          {(room.description || room.settings.announcement) && (
            <div className="rounded-xl bg-[#111319] border border-[rgba(212,175,106,0.14)] p-4">
              <p className="text-[10px] uppercase tracking-[0.14em] font-semibold text-[#8a867e] mb-1.5">
                Host Note
              </p>
              <p className="text-xs sm:text-[13px] text-[#c7c2b8] leading-relaxed">
                {room.description ?? room.settings.announcement}
              </p>
            </div>
          )}

          {/* Compact 12-Seat Voice Stage Preview (2 rows of 6) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#d4af6a]">
                Voice Stage Preview
              </p>
              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#a8a399]">
                <Users className="w-3 h-3 text-[#d4af6a]" />
                {occupiedCount}/12 seated
              </span>
            </div>

            <div className="rounded-2xl bg-[#111319] border border-[rgba(212,175,106,0.16)] p-4">
              <div className="grid grid-cols-6 gap-y-3.5 gap-x-1.5">
                {room.seats.map((seat) => {
                  const isHostSeat = seat.user?.id === room.hostId;
                  return (
                    <div
                      key={seat.index}
                      className="flex flex-col items-center gap-1 min-w-0"
                    >
                      <div className="relative">
                        {seat.status === "occupied" && seat.user ? (
                          <>
                            <Avatar
                              initials={seat.user.initials}
                              color={seat.user.avatarColor}
                              ringColor={
                                seat.isSpeaking && !seat.isMuted ? "#2dd4ff" : "#d4af6a"
                              }
                              size="sm"
                              speaking={seat.isSpeaking && !seat.isMuted}
                            />
                            {isHostSeat && (
                              <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#d4af6a] text-[#090a0d] flex items-center justify-center">
                                <Crown className="w-2 h-2 stroke-[2.6]" />
                              </span>
                            )}
                            {seat.isMuted && (
                              <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-rose-500 text-white flex items-center justify-center border border-[#111319]">
                                <MicOff className="w-2 h-2" />
                              </span>
                            )}
                          </>
                        ) : seat.status === "locked" ? (
                          <div className="w-9 h-9 rounded-full bg-[#090a0d] border border-[rgba(212,175,106,0.35)] flex items-center justify-center text-[#d4af6a]/70">
                            <Lock className="w-3.5 h-3.5" />
                          </div>
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-[#090a0d]/60 border border-[rgba(212,175,106,0.4)] flex items-center justify-center text-[#d4af6a]/70">
                            <Plus className="w-3.5 h-3.5" />
                          </div>
                        )}
                      </div>

                      <span className="text-[9px] text-[#8a867e] truncate max-w-full">
                        {seat.status === "occupied" && seat.user
                          ? seat.user.name.split(" ")[0]
                          : seat.status === "locked"
                          ? "Locked"
                          : `Seat ${seat.index + 1}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Host Row */}
          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-2.5 min-w-0">
              <Avatar
                initials={room.hostInitials}
                color={room.hostColor}
                ringColor="#d4af6a"
                size="sm"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#f6f3ec] truncate">
                  {room.hostName}
                </p>
                <p className="text-[11px] text-[#8a867e]">
                  Mode · {room.settings.mode}
                </p>
              </div>
            </div>
            <span className="text-[11px] text-[#a8a399]">
              Theme: <span className="text-[#e8c98e]">{room.settings.theme}</span>
            </span>
          </div>
        </div>

        {/* Sticky Footer CTA */}
        <div className="px-6 py-4 bg-[#090a0d]/95 border-t border-[rgba(212,175,106,0.16)] flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-11 px-4 rounded-full border border-[rgba(212,175,106,0.22)] hover:bg-[#1a1d26] text-xs font-medium text-[#c7c2b8] hover:text-[#f6f3ec] transition-colors"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => onEnterRoom(room)}
            className="flex-1 h-11 rounded-full bg-gradient-to-b from-[#e8c98e] to-[#cfa65d] hover:from-[#f0d7a6] hover:to-[#d8b26e] text-[#090a0d] text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-[0_8px_28px_rgba(212,175,106,0.24)] transition-all active:scale-[0.98]"
          >
            <span>Enter Room</span>
            <ArrowRight className="w-4 h-4 stroke-[2.4]" />
          </button>
        </div>
      </aside>
    </div>
  );
}
