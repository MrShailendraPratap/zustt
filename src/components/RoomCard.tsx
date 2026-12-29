"use client";

import React from "react";
import { Users, Lock, Heart } from "lucide-react";
import type { Room } from "@/types/room";
import { Avatar } from "@/components/Avatar";

interface RoomCardProps {
  room: Room;
  isFollowed: boolean;
  onSelect: (room: Room) => void;
  onToggleFollow: (roomId: string) => void;
}

export function RoomCard({
  room,
  isFollowed,
  onSelect,
  onToggleFollow,
}: RoomCardProps) {
  const occupiedSeats = room.seats.filter((s) => s.status === "occupied" && s.user);
  const stackUsers = occupiedSeats.slice(0, 4);
  const extraCount = Math.max(0, occupiedSeats.length - 4);

  return (
    <article
      onClick={() => onSelect(room)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(room);
        }
      }}
      className="group relative flex flex-col rounded-[18px] bg-[#111319] hover:bg-[#1a1d26] border border-[rgba(212,175,106,0.16)] hover:border-[rgba(212,175,106,0.4)] overflow-hidden cursor-pointer transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_18px_44px_rgba(0,0,0,0.52)] focus:outline-none focus:ring-2 focus:ring-[#d4af6a]/60"
    >
      {/* Subtle Cinema Thumbnail Header */}
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#090a0d]">
        <img
          src={room.thumbnail}
          alt={room.settings.title}
          className="w-full h-full object-cover opacity-85 transition-transform duration-700 ease-out group-hover:scale-105 group-hover:opacity-95"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#111319] via-[#090a0d]/25 to-[#090a0d]/35 group-hover:from-[#1a1d26] transition-colors duration-300" />

        {/* Top Badges */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#090a0d]/75 backdrop-blur-md border border-[#2dd4ff]/28 text-[10px] font-semibold tracking-[0.06em] uppercase text-[#2dd4ff]">
              <span className="inline-flex items-end gap-[2px] h-2.5" aria-hidden="true">
                <span className="eq-bar !h-2" />
                <span className="eq-bar !h-2.5" />
                <span className="eq-bar !h-1.5" />
              </span>
              Live
            </span>
            {room.settings.hasPassword && (
              <span
                title="PIN protected"
                className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#090a0d]/75 backdrop-blur-md border border-[rgba(212,175,106,0.45)] text-[#e8c98e]"
              >
                <Lock className="w-3 h-3" />
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#090a0d]/75 backdrop-blur-md border border-white/10 text-[11px] font-medium text-[#f6f3ec] tabular-nums">
              <Users className="w-3 h-3 text-[#2dd4ff]" />
              {room.viewerCount}
            </span>
            <button
              type="button"
              aria-label={isFollowed ? "Unfollow room" : "Follow room"}
              onClick={(e) => {
                e.stopPropagation();
                onToggleFollow(room.id);
              }}
              className={`w-7 h-7 rounded-full flex items-center justify-center backdrop-blur-md border transition-colors ${
                isFollowed
                  ? "bg-[#d4af6a]/20 border-[rgba(212,175,106,0.55)] text-[#e8c98e]"
                  : "bg-[#090a0d]/65 border-white/10 text-[#a8a399] hover:text-[#f6f3ec]"
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${isFollowed ? "fill-[#e8c98e]" : ""}`} />
            </button>
          </div>
        </div>

        {/* Bottom Overlay: Category Tag + Mode */}
        <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2">
          <span className="px-2.5 py-0.5 rounded-full bg-[#090a0d]/80 backdrop-blur-md border border-[rgba(212,175,106,0.28)] text-[10px] font-semibold tracking-[0.06em] uppercase text-[#e8c98e]">
            {room.settings.tag}
          </span>
          <span className="text-[10px] font-medium tracking-wider uppercase text-[#c7c2b8]/90">
            {room.settings.mode}
          </span>
        </div>
      </div>

      {/* Editorial Body */}
      <div className="p-4 sm:p-5 flex flex-col gap-3 flex-1">
        <div className="space-y-1.5">
          <p className="text-[10px] font-mono tracking-[0.08em] uppercase text-[#8a867e]">
            Video ID · <span className="text-[#d4af6a]">{room.id}</span>
          </p>
          <h3 className="font-editorial text-lg leading-snug text-[#f6f3ec] group-hover:text-[#e8c98e] transition-colors line-clamp-2">
            {room.settings.title}
          </h3>
        </div>

        <div className="gold-hairline opacity-60 mt-auto" />

        {/* Mini Avatar Stack + Host Name */}
        <div className="flex items-center justify-between gap-3 pt-0.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex items-center -space-x-2 shrink-0">
              {stackUsers.length > 0 ? (
                stackUsers.map((seat) => (
                  <Avatar
                    key={seat.index}
                    initials={seat.user!.initials}
                    color={seat.user!.avatarColor}
                    ringColor={seat.isSpeaking && !seat.isMuted ? "#2dd4ff" : "#d4af6a"}
                    size="xs"
                  />
                ))
              ) : (
                <Avatar
                  initials={room.hostInitials}
                  color={room.hostColor}
                  ringColor="#d4af6a"
                  size="xs"
                />
              )}
              {extraCount > 0 && (
                <span className="w-7 h-7 rounded-full bg-[#1a1d26] border border-[rgba(212,175,106,0.35)] flex items-center justify-center text-[9px] font-semibold text-[#e8c98e]">
                  +{extraCount}
                </span>
              )}
            </div>
            <span className="text-xs text-[#a8a399] truncate">{room.hostName}</span>
          </div>

          <span className="text-[11px] font-mono text-[#8a867e] shrink-0 tabular-nums">
            {occupiedSeats.length}/12
          </span>
        </div>
      </div>
    </article>
  );
}
