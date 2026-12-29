"use client";

import React, { useState } from "react";
import { Search, Hash, User, X, ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useApp } from "@/context/AppContext";
import { MOCK_USERS } from "@/lib/mock-data";
import { Avatar } from "@/components/Avatar";

interface SearchModalProps {
  open: boolean;
  onClose: () => void;
}

export function SearchModal({ open, onClose }: SearchModalProps) {
  const router = useRouter();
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
        onClose();
        setQuery("");
        router.push(`/room/${exactRoom.id}`);
        return;
      }
      if (/^\d{4,10}$/.test(trimmed)) {
        const room = ensureRoomExists(trimmed);
        showToast(`Joining Room #${room.id}`, "success");
        onClose();
        setQuery("");
        router.push(`/room/${room.id}`);
        return;
      }
      if (matchingRooms.length > 0) {
        onClose();
        setQuery("");
        router.push(`/room/${matchingRooms[0].id}`);
        return;
      }
      setError("No room found. Enter a numeric Room ID (e.g. 7428193).");
      return;
    }

    // User ID search
    const foundUser =
      MOCK_USERS.find((u) => u.id === trimmed) ||
      (state.currentUser.id === trimmed ? state.currentUser : null) ||
      matchingUsers[0];

    if (foundUser) {
      setMatchedUser(foundUser);
      showToast(`Found user ${foundUser.name}`, "success");
    } else {
      setMatchedUser(null);
      setError("No user found matching that User ID.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search rooms or users"
        className="animate-modal w-full max-w-md rounded-2xl bg-[#171921]/95 border border-[#2a2e3d] shadow-[0_24px_80px_rgba(0,0,0,0.65)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#00c8ff]/15 flex items-center justify-center text-[#00c8ff]">
              <Search className="w-4 h-4" />
            </div>
            <h2 className="text-base font-semibold text-white">Search</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search modal"
            className="p-1.5 rounded-lg text-[#9ca3b5] hover:text-white hover:bg-white/5 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 mb-4">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0d0e12] border border-[#242733]">
            <button
              type="button"
              onClick={() => {
                setActiveTab("room");
                setMatchedUser(null);
                setError("");
              }}
              className={`h-9 rounded-lg text-sm font-medium flex items-center justify-center gap-1.5 transition-all ${
                activeTab === "room"
                  ? "bg-[#1e212b] text-[#00c8ff] shadow-sm border border-[#2d3242]"
                  : "text-[#9ca3b5] hover:text-white border border-transparent"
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
              className={`h-9 rounded-lg text-sm font-medium flex items-center justify-center gap-1.5 transition-all ${
                activeTab === "user"
                  ? "bg-[#1e212b] text-[#00c8ff] shadow-sm border border-[#2d3242]"
                  : "text-[#9ca3b5] hover:text-white border border-transparent"
              }`}
            >
              <User className="w-3.5 h-3.5" />
              User ID
            </button>
          </div>
        </div>

        <form onSubmit={handleConfirm} className="px-5 pb-5 space-y-4">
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
                  ? "Enter 7-digit Room ID (e.g. 7428193)"
                  : "Enter User ID or name (e.g. 1029384)"
              }
              className="w-full h-11 px-4 rounded-xl bg-[#0d0e12] border border-[#242733] focus:border-[#00c8ff] focus:outline-none text-sm text-white placeholder:text-[#687085] font-mono"
            />
            {error && <p className="mt-2 text-xs text-rose-400">{error}</p>}
          </div>

          {/* Quick suggestions */}
          {activeTab === "room" && matchingRooms.length > 0 && (
            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              <p className="text-[11px] uppercase tracking-wider text-[#687085] font-medium">
                Matching rooms
              </p>
              {matchingRooms.slice(0, 4).map((room) => (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    setQuery("");
                    router.push(`/room/${room.id}`);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0d0e12]/70 hover:bg-[#1e212b] border border-[#242733] text-left transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm text-white truncate">{room.settings.title}</p>
                    <p className="text-xs text-[#9ca3b5] font-mono">ID: {room.id}</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#00c8ff] shrink-0" />
                </button>
              ))}
            </div>
          )}

          {activeTab === "user" && !matchedUser && matchingUsers.length > 0 && (
            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              <p className="text-[11px] uppercase tracking-wider text-[#687085] font-medium">
                Matching users
              </p>
              {matchingUsers.slice(0, 3).map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setMatchedUser(u)}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[#0d0e12]/70 hover:bg-[#1e212b] border border-[#242733] text-left transition-colors"
                >
                  <Avatar initials={u.initials} color={u.avatarColor} ringColor={u.avatarRing} size="xs" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-white truncate">{u.name}</p>
                    <p className="text-xs text-[#9ca3b5] font-mono">ID: {u.id}</p>
                  </div>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#e5b869]/15 text-[#e5b869] font-semibold">
                    LV.{u.level}
                  </span>
                </button>
              ))}
            </div>
          )}

          {matchedUser && (
            <div className="rounded-xl bg-[#0d0e12] border border-[#2d3242] p-3.5 flex items-center gap-3">
              <Avatar
                initials={matchedUser.initials}
                color={matchedUser.avatarColor}
                ringColor={matchedUser.avatarRing}
                size="md"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-white truncate">{matchedUser.name}</p>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#e5b869]/15 text-[#e5b869] font-semibold">
                    LV.{matchedUser.level}
                  </span>
                </div>
                <p className="text-xs text-[#9ca3b5] font-mono">User ID: {matchedUser.id}</p>
                {matchedUser.bio && (
                  <p className="text-xs text-[#687085] mt-0.5 line-clamp-1">{matchedUser.bio}</p>
                )}
              </div>
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                  matchedUser.isOnline
                    ? "bg-[#00c8ff]/15 text-[#00c8ff]"
                    : "bg-white/5 text-[#687085]"
                }`}
              >
                {matchedUser.isOnline ? "Online" : "Offline"}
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
              className="flex-1 h-10 rounded-xl border border-[#242733] bg-transparent hover:bg-white/5 text-sm font-medium text-[#9ca3b5] hover:text-white transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 h-10 rounded-xl bg-[#00c8ff] hover:bg-[#22d3ff] text-[#0d0e12] text-sm font-semibold transition-colors"
            >
              Confirm
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
