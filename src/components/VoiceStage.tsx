"use client";

import React, { useState } from "react";
import {
  Plus,
  Lock,
  Mic,
  MicOff,
  UserX,
  User,
  AtSign,
  Crown,
  HeartHandshake,
  Unlock,
  LogOut,
  X,
} from "lucide-react";
import type { Seat, UserProfile } from "@/types/room";
import { Avatar } from "@/components/Avatar";

interface VoiceStageProps {
  seats: Seat[];
  currentUserId: string;
  hostId: string;
  partnerSeatEnabled: boolean;
  onTakeSeat: (seatIndex: number) => void;
  onLeaveSeat: () => void;
  onKickSeat: (seatIndex: number) => void;
  onToggleMuteSeat: (seatIndex: number) => void;
  onToggleLockSeat: (seatIndex: number) => void;
  onMentionUser: (name: string) => void;
}

export function VoiceStage({
  seats,
  currentUserId,
  hostId,
  partnerSeatEnabled,
  onTakeSeat,
  onLeaveSeat,
  onKickSeat,
  onToggleMuteSeat,
  onToggleLockSeat,
  onMentionUser,
}: VoiceStageProps) {
  const [selectedSeatIndex, setSelectedSeatIndex] = useState<number | null>(null);
  const [profileModalUser, setProfileModalUser] = useState<UserProfile | null>(null);

  const isCurrentUserHost = currentUserId === hostId;
  const selectedSeat =
    selectedSeatIndex !== null ? seats[selectedSeatIndex] ?? null : null;

  const handleSeatClick = (seat: Seat) => {
    if (seat.status === "empty") {
      onTakeSeat(seat.index);
      return;
    }
    if (seat.status === "locked") {
      if (isCurrentUserHost) {
        onToggleLockSeat(seat.index);
      } else {
        setSelectedSeatIndex(seat.index);
      }
      return;
    }
    setSelectedSeatIndex(seat.index);
  };

  return (
    <section
      aria-label="12-seat voice stage"
      className="rounded-2xl bg-[#171921]/80 backdrop-blur-md border border-[#242733] p-3.5 sm:p-4"
    >
      <div className="flex items-center justify-between mb-2.5">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#9ca3b5]">
            Voice Stage
          </h2>
          <span className="text-[11px] font-mono text-[#e5b869] bg-[#e5b869]/12 border border-[#e5b869]/25 px-1.5 py-0.5 rounded-md">
            {seats.filter((s) => s.status === "occupied").length}/12
          </span>
        </div>
        <span className="text-[11px] text-[#687085] hidden sm:inline">
          Tap any empty seat to join on mic
        </span>
      </div>

      {/* 2 rows of 6 circular gold-bordered seats */}
      <div className="grid grid-cols-6 gap-y-3 gap-x-1.5 sm:gap-x-3">
        {seats.map((seat) => {
          const isMe = seat.user?.id === currentUserId;
          const isHostSeat = seat.user?.id === hostId;
          const isPartnerSlot = partnerSeatEnabled && seat.index === 1;

          return (
            <button
              key={seat.index}
              type="button"
              onClick={() => handleSeatClick(seat)}
              className="group flex flex-col items-center gap-1.5 focus:outline-none min-w-0"
              aria-label={
                seat.status === "occupied" && seat.user
                  ? `Seat ${seat.index + 1}, ${seat.user.name}`
                  : seat.status === "locked"
                  ? `Seat ${seat.index + 1}, locked`
                  : `Seat ${seat.index + 1}, empty — click to sit`
              }
            >
              <div className="relative">
                {seat.status === "occupied" && seat.user ? (
                  <>
                    <Avatar
                      initials={seat.user.initials}
                      color={seat.user.avatarColor}
                      ringColor={isMe ? "#00c8ff" : "#e5b869"}
                      size="lg"
                      speaking={seat.isSpeaking && !seat.isMuted}
                    />
                    {/* Host crown */}
                    {isHostSeat && (
                      <span
                        title="Host"
                        className="absolute -top-1.5 -right-1 w-4.5 h-4.5 rounded-full bg-[#e5b869] text-[#0d0e12] flex items-center justify-center shadow"
                      >
                        <Crown className="w-2.5 h-2.5 stroke-[2.5]" />
                      </span>
                    )}
                    {/* Partner badge */}
                    {isPartnerSlot && !isHostSeat && (
                      <span
                        title="Partner Seat"
                        className="absolute -top-1.5 -right-1 w-4.5 h-4.5 rounded-full bg-[#00c8ff] text-[#0d0e12] flex items-center justify-center shadow"
                      >
                        <HeartHandshake className="w-2.5 h-2.5 stroke-[2.5]" />
                      </span>
                    )}
                    {/* Mic status dot */}
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 w-4.5 h-4.5 rounded-full border-2 border-[#171921] flex items-center justify-center ${
                        seat.isMuted
                          ? "bg-rose-500 text-white"
                          : "bg-[#0d0e12] text-[#00c8ff]"
                      }`}
                    >
                      {seat.isMuted ? (
                        <MicOff className="w-2.5 h-2.5" />
                      ) : (
                        <Mic className="w-2.5 h-2.5" />
                      )}
                    </span>
                  </>
                ) : seat.status === "locked" ? (
                  <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#0d0e12]/80 border-2 border-[#e5b869]/45 flex items-center justify-center text-[#e5b869]/75 group-hover:border-[#e5b869] transition-colors">
                    <Lock className="w-4 h-4" />
                  </div>
                ) : (
                  <div className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#0d0e12]/55 border-2 border-[#e5b869]/55 group-hover:border-[#00c8ff] group-hover:bg-[#00c8ff]/10 flex items-center justify-center text-[#e5b869]/80 group-hover:text-[#00c8ff] transition-all">
                    <Plus className="w-4 h-4 sm:w-5 sm:h-5" />
                    {isPartnerSlot && (
                      <span className="absolute -top-1.5 -right-1 w-4.5 h-4.5 rounded-full bg-[#171921] border border-[#e5b869]/60 text-[#e5b869] flex items-center justify-center">
                        <HeartHandshake className="w-2.5 h-2.5" />
                      </span>
                    )}
                  </div>
                )}
              </div>

              <span
                className={`text-[10px] sm:text-xs max-w-full truncate font-medium ${
                  seat.status === "occupied"
                    ? isMe
                      ? "text-[#00c8ff]"
                      : "text-[#e5e7eb]"
                    : "text-[#687085]"
                }`}
              >
                {seat.status === "occupied" && seat.user
                  ? isMe
                    ? "You"
                    : seat.user.name.split(" ")[0]
                  : seat.status === "locked"
                  ? "Locked"
                  : isPartnerSlot
                  ? "Partner"
                  : `Seat ${seat.index + 1}`}
              </span>
            </button>
          );
        })}
      </div>

      {/* Seat Action Menu Modal */}
      {selectedSeat && (
        <div
          className="fixed inset-0 z-[85] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/65 backdrop-blur-sm"
          onClick={() => setSelectedSeatIndex(null)}
        >
          <div
            className="animate-sheet-up sm:animate-modal w-full sm:max-w-xs rounded-t-2xl sm:rounded-2xl bg-[#171921] border border-[#2a2e3d] p-5 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#242733]">
              {selectedSeat.status === "occupied" && selectedSeat.user ? (
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar
                    initials={selectedSeat.user.initials}
                    color={selectedSeat.user.avatarColor}
                    ringColor="#e5b869"
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">
                      {selectedSeat.user.name}
                    </p>
                    <p className="text-[11px] text-[#9ca3b5] font-mono">
                      Seat #{selectedSeat.index + 1} · ID: {selectedSeat.user.id}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-white">
                  <Lock className="w-4 h-4 text-[#e5b869]" />
                  <span className="text-sm font-semibold">
                    Seat #{selectedSeat.index + 1} Locked
                  </span>
                </div>
              )}
              <button
                type="button"
                onClick={() => setSelectedSeatIndex(null)}
                aria-label="Close seat menu"
                className="p-1.5 rounded-lg text-[#9ca3b5] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedSeat.status === "occupied" && selectedSeat.user ? (
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setProfileModalUser(selectedSeat.user);
                    setSelectedSeatIndex(null);
                  }}
                  className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-[#0d0e12]/70 hover:bg-[#1e212b] text-sm text-white transition-colors"
                >
                  <User className="w-4 h-4 text-[#00c8ff]" />
                  View Profile
                </button>

                {selectedSeat.user.id !== currentUserId && (
                  <button
                    type="button"
                    onClick={() => {
                      onMentionUser(selectedSeat.user!.name);
                      setSelectedSeatIndex(null);
                    }}
                    className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-[#0d0e12]/70 hover:bg-[#1e212b] text-sm text-white transition-colors"
                  >
                    <AtSign className="w-4 h-4 text-[#e5b869]" />
                    Mention in Chat
                  </button>
                )}

                {(selectedSeat.user.id === currentUserId || isCurrentUserHost) && (
                  <button
                    type="button"
                    onClick={() => {
                      onToggleMuteSeat(selectedSeat.index);
                      setSelectedSeatIndex(null);
                    }}
                    className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-[#0d0e12]/70 hover:bg-[#1e212b] text-sm text-white transition-colors"
                  >
                    {selectedSeat.isMuted ? (
                      <Mic className="w-4 h-4 text-[#00c8ff]" />
                    ) : (
                      <MicOff className="w-4 h-4 text-[#e5b869]" />
                    )}
                    {selectedSeat.isMuted ? "Unmute Mic" : "Mute Mic"}
                  </button>
                )}

                {selectedSeat.user.id === currentUserId && (
                  <button
                    type="button"
                    onClick={() => {
                      onLeaveSeat();
                      setSelectedSeatIndex(null);
                    }}
                    className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-rose-500/12 hover:bg-rose-500/20 text-sm text-rose-300 transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    Stand up
                  </button>
                )}

                {isCurrentUserHost && selectedSeat.user.id !== currentUserId && (
                  <button
                    type="button"
                    onClick={() => {
                      onKickSeat(selectedSeat.index);
                      setSelectedSeatIndex(null);
                    }}
                    className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-rose-500/12 hover:bg-rose-500/20 text-sm text-rose-300 transition-colors"
                  >
                    <UserX className="w-4 h-4" />
                    Kick from Seat
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-[#9ca3b5]">
                  This voice seat is currently locked by the room host.
                </p>
                {isCurrentUserHost && (
                  <button
                    type="button"
                    onClick={() => {
                      onToggleLockSeat(selectedSeat.index);
                      setSelectedSeatIndex(null);
                    }}
                    className="w-full flex items-center justify-center gap-2 h-10 rounded-xl bg-[#00c8ff] text-[#0d0e12] text-sm font-semibold"
                  >
                    <Unlock className="w-4 h-4" />
                    Unlock Seat
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* User Profile Mini-Modal */}
      {profileModalUser && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
          onClick={() => setProfileModalUser(null)}
        >
          <div
            className="animate-modal w-full max-w-xs rounded-2xl bg-[#171921] border border-[#2a2e3d] p-6 text-center shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center">
              <Avatar
                initials={profileModalUser.initials}
                color={profileModalUser.avatarColor}
                ringColor="#e5b869"
                size="xl"
              />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">{profileModalUser.name}</h3>
              <p className="text-xs font-mono text-[#9ca3b5] mt-0.5">
                User ID: {profileModalUser.id}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2">
              {profileModalUser.role && (
                <span className="px-2 py-0.5 rounded-full bg-[#00c8ff]/15 text-[#00c8ff] text-[10px] font-bold">
                  {profileModalUser.role}
                </span>
              )}
              <span className="px-2 py-0.5 rounded-full bg-[#e5b869]/15 text-[#e5b869] text-[10px] font-bold">
                LV.{profileModalUser.level}
              </span>
            </div>
            {profileModalUser.bio && (
              <p className="text-xs text-[#9ca3b5] leading-relaxed">{profileModalUser.bio}</p>
            )}
            <button
              type="button"
              onClick={() => setProfileModalUser(null)}
              className="w-full h-10 mt-2 rounded-xl bg-[#1e212b] hover:bg-[#272b38] border border-[#2d3242] text-sm font-semibold text-white transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
