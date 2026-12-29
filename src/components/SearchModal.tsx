"use client";

import React, { useState } from "react";
import { Search, Hash, User, X, ArrowRight } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { MOCK_USERS } from "@/lib/mock-data";
import { Avatar } from "@/components/Avatar";
import type { Room } from "@/types/room";

interface SearchModalProps {
  open: boolean;
  onClose: () => void;
  onSelectRoom?: (room: Room) => void;
}

export function SearchModal({ open, onClose, onSelectRoom }: SearchModalProps) {
  const { state, ensureRoomExists, showToast } = useApp();
  const [activeTab, setActiveTab] = useState<"room" | "user">("room");
  const [query, setQuery] = useState("");
  const [matchedUser, setMatchedUser] = useState<(typeof MOCK_USERS)[number] | null>(null);
  const [error, setError] = useState("");

  if (!open) return null;

  const trimmed = query.trim();

  const matchingRooms =
    activeTab === "room" && trimmed
      ? state.rooms.filter(
          (r) =>
            r.id.includes(trimmed) ||
            r.settings.title.toLowerCase().includes(trimmed.toLowerCase())
        )
      : [];

  const matchingUsers =
    activeTab === "user" && trimmed
      ? MOCK_USERS.filter(
          (u) =>
            u.id.includes(trimmed) ||
            u.name.toLowerCase().includes(trimmed.toLowerCase())
        )
      : [];

  const pickRoom = (room: Room) => {
    setQuery("");
    setError("");
    onClose();
    if (onSelectRoom) {
      onSelectRoom(room);
    }
  };

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!trimmed) {
      setError(activeTab === "room" ? "Please enter a Room ID." : "Please enter a User ID.");
      return;
    }

    if (activeTab === "room") {
      const exactRoom = state.rooms.find(
        (r) => r.id === trimmed || r.settings.title.toLowerCase() === trimmed.toLowerCase()
      );
      if (exactRoom) {
        pickRoom(exactRoom);
        return;
      }
      if (/^\d{4,10}$/.test(trimmed)) {
        const room = ensureRoomExists(trimmed);
        showToast(`Opened preview for Room #${room.id}`, "success");
        pickRoom(room);
        return;
      }
      if (matchingRooms.length > 0) {
        pickRoom(matchingRooms[0]);
        return;
      }
      setError("No salon found. Try a numeric Video ID like 9402817.");
      return;
    }

    const foundUser =
      MOCK_USERS.find((u) => u.id === trimmed) ||
      (state.currentUser.id === trimmed ? state.currentUser : null) ||
      matchingUsers[0];

    if (foundUser) {
      setMatchedUser(foundUser);
      showToast(`Found member ${foundUser.name}`, "success");
    } else {
      setMatchedUser(null);
      setError("No member found matching that User ID.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search rooms or users"
        className="animate-modal w-full max-w-md rounded-[22px] bg-[#111319]/96 border border-[rgba(212,175,106,0.24)] shadow-[0_28px_90px_rgba(0,0,0,0.75)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 pt-5 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#d4af6a]/14 border border-[rgba(212,175,106,0.3)] flex items-center justify-center text-[#e8c98e]">
              <Search className="w-4 h-4" />
            </div>
            <h2 className="font-editorial text-lg text-[#f6f3ec]">Search Salon</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search modal"
            className="w-8 h-8 rounded-full bg-[#1a1d26] hover:bg-[#222633] text-[#a8a399] hover:text-[#f6f3ec] flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 mb-4">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-[#090a0d] border border-[rgba(212,175,106,0.16)]">
            <button
              type="button"
              onClick={() => {
                setActiveTab("room");
                setMatchedUser(null);
                setError("");
              }}
              className={`h-8.5 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                activeTab === "room"
                  ? "bg-[#1a1d26] text-[#e8c98e] border border-[rgba(212,175,106,0.32)]"
                  : "text-[#a8a399] hover:text-[#f6f3ec] border border-transparent"
              }`}
            >
              <Hash className="w-3.5 h-3.5" />
              Room ID
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("user");
                setMatchedUser(null);
                setError("");
              }}
              className={`h-8.5 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                activeTab === "user"
                  ? "bg-[#1a1d26] text-[#e8c98e] border border-[rgba(212,175,106,0.32)]"
                  : "text-[#a8a399] hover:text-[#f6f3ec] border border-transparent"
              }`}
            >
              <User className="w-3.5 h-3.5" />
              User ID
            </button>
          </div>
        </div>

        <form onSubmit={handleConfirm} className="px-6 pb-6 space-y-4">
          <div>
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setError("");
                setMatchedUser(null);
              }}
              placeholder={
                activeTab === "room"
                  ? "Enter 7-digit Room ID (e.g. 9402817)"
                  : "Enter User ID or name (e.g. 1029384)"
              }
              className="w-full h-11 px-4 rounded-xl bg-[#090a0d] border border-[rgba(212,175,106,0.2)] focus:border-[#d4af6a] focus:outline-none text-sm text-[#f6f3ec] placeholder:text-[#6f6c66] font-mono"
            />
            {error && <p className="mt-2 text-xs text-rose-400">{error}</p>}
          </div>

          {/* Live Room Matches */}
          {activeTab === "room" && matchingRooms.length > 0 && (
            <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
              <p className="text-[10px] uppercase tracking-[0.14em] text-[#8a867e] font-semibold">
                Matching Salons
              </p>
              {matchingRooms.slice(0, 4).map((room) => (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => pickRoom(room)}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#090a0d]/80 hover:bg-[#1a1d26] border border-[rgba(212,175,106,0.16)] text-left transition-colors"
                >
                  <div className="min-w-0">
                    <p className="font-editorial text-sm text-[#f6f3ec] truncate">
                      {room.settings.title}
                    </p>
                    <p className="text-[11px] text-[#a8a399] font-mono">
                      Video ID: {room.id}
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#d4af6a] shrink-0" />
                </button>
              ))}
            </div>
          )}

          {/* Live User Matches */}
          {activeTab === "user" && !matchedUser && matchingUsers.length > 0 && (
            <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
              <p className="text-[10px] uppercase tracking-[0.14em] text-[#8a867e] font-semibold">
                Matching Members
              </p>
              {matchingUsers.slice(0, 3).map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setMatchedUser(u)}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[#090a0d]/80 hover:bg-[#1a1d26] border border-[rgba(212,175,106,0.16)] text-left transition-colors"
                >
                  <Avatar
                    initials={u.initials}
                    color={u.avatarColor}
                    ringColor={u.isOnline ? "#2dd4ff" : "#d4af6a"}
                    size="xs"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-[#f6f3ec] truncate">{u.name}</p>
                    <p className="text-[11px] text-[#a8a399] font-mono">ID: {u.id}</p>
                  </div>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#d4af6a]/15 text-[#e8c98e] font-semibold">
                    LV.{u.level}
                  </span>
                </button>
              ))}
            </div>
          )}

          {matchedUser && (
            <div className="rounded-xl bg-[#090a0d] border border-[rgba(212,175,106,0.28)] p-3.5 flex items-center gap-3">
              <Avatar
                initials={matchedUser.initials}
                color={matchedUser.avatarColor}
                ringColor={matchedUser.isOnline ? "#2dd4ff" : "#d4af6a"}
                size="md"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-[#f6f3ec] truncate">
                    {matchedUser.name}
                  </p>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#d4af6a]/15 text-[#e8c98e] font-semibold">
                    LV.{matchedUser.level}
                  </span>
                </div>
                <p className="text-[11px] text-[#a8a399] font-mono">
                  User ID: {matchedUser.id}
                </p>
                {matchedUser.bio && (
                  <p className="text-xs text-[#6f6c66] mt-0.5 line-clamp-1">
                    {matchedUser.bio}
                  </p>
                )}
              </div>
              <span
                className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                  matchedUser.isOnline
                    ? "bg-[#2dd4ff]/15 text-[#2dd4ff]"
                    : "bg-white/5 text-[#8a867e]"
                }`}
              >
                {matchedUser.isOnline && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#2dd4ff]" />
                )}
                {matchedUser.isOnline ? "Live" : "Offline"}
              </span>
            </div>
          )}

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setMatchedUser(null);
                setError("");
                onClose();
              }}
              className="flex-1 h-10 rounded-full border border-[rgba(212,175,106,0.22)] hover:bg-[#1a1d26] text-sm font-medium text-[#c7c2b8] hover:text-[#f6f3ec] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 h-10 rounded-full bg-gradient-to-b from-[#e8c98e] to-[#cfa65d] hover:from-[#f0d7a6] hover:to-[#d8b26e] text-[#090a0d] text-sm font-semibold transition-all"
            >
              Confirm
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
