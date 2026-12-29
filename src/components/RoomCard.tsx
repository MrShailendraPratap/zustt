"use client";

import React from "react";
import { Users, Lock, Heart } from "lucide-react";
import type { Room } from "@/types/room";
import { Avatar } from "@/components/Avatar";

interface RoomCardProps {
  room: Room;
  isFollowed: boolean;
  onJoin: (room: Room) => void;
  onToggleFollow: (roomId: string) => void;
}

export function RoomCard({
  room,
  isFollowed,
  onJoin,
  onToggleFollow,
}: RoomCardProps) {
  const occupiedCount = room.seats.filter((s) => s.status === "occupied").length;

  return (
    <article
      onClick={() => onJoin(room)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onJoin(room);
        }
      }}
      className="group relative flex flex-col rounded-2xl bg-[#171921] border border-[#242733] hover:border-[#374056] overflow-hidden cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_34px_rgba(0,0,0,0.45)] focus:outline-none focus:ring-2 focus:ring-[#00c8ff]"
    >
      {/* Thumbnail */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0d0e12]">
        <img
          src={room.thumbnail}
          alt={room.settings.title}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#171921] via-black/20 to-black/30" />

        {/* Top row badges */}
        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-md border border-white/10 text-[11px] font-semibold text-white">
              <span className="w-1.5 h-1.5 rounded-full bg-[#00c8ff] animate-pulse" />
              {room.settings.mode}
            </span>
            {room.settings.hasPassword && (
              <span
                title="PIN protected"
                className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-black/65 backdrop-blur-md border border-[#e5b869]/40 text-[#e5b869]"
              >
                <Lock className="w-3 h-3" />
              </span>
            )}
          </div>

          <button
            type="button"
            aria-label={isFollowed ? "Unfollow room" : "Follow room"}
            onClick={(e) => {
              e.stopPropagation();
              onToggleFollow(room.id);
            }}
            className={`w-7 h-7 rounded-full flex items-center justify-center backdrop-blur-md border transition-colors ${
              isFollowed
                ? "bg-[#e5b869]/20 border-[#e5b869]/50 text-[#e5b869]"
                : "bg-black/50 border-white/10 text-white/75 hover:text-white"
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${isFollowed ? "fill-[#e5b869]" : ""}`} />
          </button>
        </div>

        {/* Bottom overlay: tag + live viewers */}
        <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
          <span className="px-2 py-0.5 rounded-md bg-[#171921]/85 border border-[#2d3242] text-[11px] font-medium text-[#e5b869]">
            {room.settings.tag}
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/60 backdrop-blur-md text-[11px] font-medium text-white tabular-nums">
            <Users className="w-3 h-3 text-[#00c8ff]" />
            {room.viewerCount}
          </span>
        </div>
      </div>

      {/* Info footer */}
      <div className="p-3.5 flex flex-col gap-2.5 flex-1">
        <h3 className="text-sm font-semibold text-[#f5f7fb] leading-snug line-clamp-2 group-hover:text-white transition-colors">
          {room.settings.title}
        </h3>

        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2 min-w-0">
            <Avatar
              initials={room.hostInitials}
              color={room.hostColor}
              ringColor="#e5b869"
              size="xs"
            />
            <span className="text-xs text-[#9ca3b5] truncate">{room.hostName}</span>
          </div>
          <span className="text-[11px] font-mono text-[#687085] shrink-0">
            {occupiedCount}/12 seats
          </span>
        </div>
      </div>
    </article>
  );
}
