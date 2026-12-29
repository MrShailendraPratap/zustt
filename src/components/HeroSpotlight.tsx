"use client";

import React from "react";
import {
  PlaySquare,
  Mic,
  Gamepad2,
  Gavel,
  ArrowUpRight,
  Users,
  Sparkles,
} from "lucide-react";
import type { Room, RoomMode } from "@/types/room";
import { Avatar } from "@/components/Avatar";

interface HeroSpotlightProps {
  featuredRoom: Room;
  onJoinScreening: (room: Room) => void;
  onQuickCreate: (mode: RoomMode) => void;
}

const QUICK_MODE_TILES: Array<{
  mode: RoomMode;
  label: string;
  desc: string;
  icon: React.ReactNode;
  isNew?: boolean;
}> = [
  {
    mode: "Video",
    label: "Video",
    desc: "Synced YouTube screening room",
    icon: <PlaySquare className="w-4.5 h-4.5" />,
  },
  {
    mode: "Normal",
    label: "Normal",
    desc: "Intimate 12-seat voice salon",
    icon: <Mic className="w-4.5 h-4.5" />,
  },
  {
    mode: "Games",
    label: "Games",
    desc: "Trivia, prompts & party play",
    icon: <Gamepad2 className="w-4.5 h-4.5" />,
  },
  {
    mode: "Auction",
    label: "Auction",
    desc: "Live spotlight & track bids",
    icon: <Gavel className="w-4.5 h-4.5" />,
    isNew: true,
  },
];

export function HeroSpotlight({
  featuredRoom,
  onJoinScreening,
  onQuickCreate,
}: HeroSpotlightProps) {
  return (
    <section
      aria-label="Featured screening spotlight"
      className="relative"
    >
      {/* Subtle radial ambient glow behind hero spotlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/4 w-[520px] h-[340px] rounded-full bg-[#d4af6a]/[0.07] blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-12 right-12 w-[380px] h-[260px] rounded-full bg-[#2dd4ff]/[0.05] blur-[110px]"
      />

      <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-stretch">
        {/* Left Column: Featured Screening Showcase */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => onJoinScreening(featuredRoom)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onJoinScreening(featuredRoom);
            }
          }}
          className="lg:col-span-8 group relative overflow-hidden rounded-[22px] bg-[#111319] border border-[rgba(212,175,106,0.24)] hover:border-[rgba(232,201,142,0.48)] transition-all duration-300 cursor-pointer min-h-[340px] sm:min-h-[390px] flex flex-col justify-between p-6 sm:p-8 lg:p-9 shadow-[0_24px_70px_rgba(0,0,0,0.55)]"
        >
          {/* Cinema Backdrop Image */}
          <img
            src={featuredRoom.thumbnail}
            alt={featuredRoom.settings.title}
            className="absolute inset-0 w-full h-full object-cover opacity-55 transition-transform duration-700 ease-out group-hover:scale-[1.03]"
          />
          {/* Deep Editorial Gradient Veil */}
          <div className="absolute inset-0 bg-gradient-to-t from-[#090a0d] via-[#090a0d]/72 to-[#090a0d]/42" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#090a0d]/92 via-[#090a0d]/48 to-transparent" />

          {/* Top Bar: LIVE badge with animated cyan equalizer + Video ID */}
          <div className="relative flex items-center justify-between gap-3 flex-wrap">
            <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-[#090a0d]/75 backdrop-blur-md border border-[#2dd4ff]/30">
              <span className="inline-flex items-end gap-[2.5px] h-3" aria-hidden="true">
                <span className="eq-bar" />
                <span className="eq-bar" />
                <span className="eq-bar" />
              </span>
              <span className="text-[11px] font-semibold tracking-[0.08em] uppercase text-[#2dd4ff]">
                Live
              </span>
              <span className="w-1 h-1 rounded-full bg-[#2dd4ff]/70" />
              <span className="text-[11px] font-medium text-[#f6f3ec] tabular-nums">
                {featuredRoom.viewerCount} Listening
              </span>
            </div>

            <span className="text-[11px] font-mono tracking-wider text-[#e8c98e]/85 px-2.5 py-1 rounded-full bg-[#090a0d]/60 backdrop-blur-md border border-[rgba(212,175,106,0.2)]">
              Video ID · {featuredRoom.id}
            </span>
          </div>

          {/* Bottom Editorial Content */}
          <div className="relative mt-auto pt-12 sm:pt-16 space-y-4 max-w-xl">
            <p className="text-[11px] uppercase tracking-[0.2em] font-semibold text-[#d4af6a]">
              Featured Screening
            </p>

            <h1 className="font-editorial text-3xl sm:text-4xl lg:text-[42px] font-semibold leading-[1.1] tracking-tight text-[#f6f3ec]">
              <span className="italic font-medium text-[#e8c98e]">Midnight</span>{" "}
              Space &amp; Science Shorts
            </h1>

            <p className="text-sm text-[#c7c2b8] leading-relaxed max-w-lg">
              {featuredRoom.description ?? featuredRoom.settings.announcement}
            </p>

            <div className="gold-hairline my-1 max-w-md" />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar
                  initials={featuredRoom.hostInitials}
                  color={featuredRoom.hostColor}
                  ringColor="#d4af6a"
                  size="sm"
                  speaking
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#f6f3ec] truncate">
                    Hosted by {featuredRoom.hostName}
                  </p>
                  <p className="text-[11px] text-[#a8a399] inline-flex items-center gap-1.5">
                    <Users className="w-3 h-3 text-[#d4af6a]" />
                    <span>12 Seats · YouTube Synced</span>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onJoinScreening(featuredRoom);
                }}
                className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-full bg-gradient-to-b from-[#e8c98e] to-[#cfa65d] hover:from-[#f0d7a6] hover:to-[#d8b26e] text-[#090a0d] text-xs sm:text-[13px] font-semibold tracking-[0.02em] shadow-[0_8px_28px_rgba(212,175,106,0.25)] transition-all shrink-0 active:scale-[0.98]"
              >
                <span>Join Screening</span>
                <ArrowUpRight className="w-4 h-4 stroke-[2.2]" />
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Host Your Own Screening */}
        <div className="lg:col-span-4 rounded-[22px] bg-[#111319] border border-[rgba(212,175,106,0.18)] p-6 sm:p-7 flex flex-col justify-between gap-5 shadow-[0_20px_50px_rgba(0,0,0,0.4)]">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.18em] font-semibold text-[#d4af6a]">
              <Sparkles className="w-3 h-3" />
              <span>Private Lounge</span>
            </div>
            <h2 className="font-editorial text-2xl sm:text-[26px] leading-tight text-[#f6f3ec]">
              Host Your Own <span className="italic text-[#e8c98e]">Screening</span>
            </h2>
            <p className="text-xs sm:text-[13px] text-[#a8a399] leading-relaxed">
              Choose a salon atmosphere to launch your room with synchronized video and up to
              twelve gold-ring voice seats.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {QUICK_MODE_TILES.map((tile) => (
              <button
                key={tile.mode}
                type="button"
                onClick={() => onQuickCreate(tile.mode)}
                className="group relative flex flex-col items-start gap-2.5 p-3.5 rounded-2xl bg-[#0b0d12] hover:bg-[#1a1d26] border border-[rgba(212,175,106,0.16)] hover:border-[rgba(212,175,106,0.45)] text-left transition-all duration-200 hover:-translate-y-0.5"
              >
                {tile.isNew && (
                  <span className="absolute top-2.5 right-2.5 px-1.5 py-0.5 rounded-full bg-[#d4af6a]/18 border border-[rgba(212,175,106,0.45)] text-[#e8c98e] text-[9px] font-bold tracking-[0.08em]">
                    NEW
                  </span>
                )}
                <span className="w-9 h-9 rounded-xl bg-[#161922] group-hover:bg-[#d4af6a]/15 border border-[rgba(212,175,106,0.2)] flex items-center justify-center text-[#d4af6a] transition-colors">
                  {tile.icon}
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#f6f3ec] group-hover:text-[#e8c98e] transition-colors">
                    {tile.label}
                  </p>
                  <p className="text-[11px] text-[#8a867e] leading-snug mt-0.5">
                    {tile.desc}
                  </p>
                </div>
              </button>
            ))}
          </div>

          <div className="pt-2 border-t border-[rgba(212,175,106,0.12)] flex items-center justify-between text-[11px] text-[#8a867e]">
            <span>Up to 20 queued videos</span>
            <span className="inline-flex items-center gap-1.5 text-[#2dd4ff]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#2dd4ff] animate-pulse" />
              Real-time sync
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
