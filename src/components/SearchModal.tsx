"use client";

import React, { useState } from "react";
import { Search, Hash, User, X, ArrowRight, Loader2 } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { MOCK_USERS } from "@/lib/mock-data";
import {
  ensureRoomAuthUser,
  extractRoomIdFromInput,
  lookupExistingRoom,
  type RoomDirectoryInfo,
} from "@/lib/room-sync";
import { Avatar } from "@/components/Avatar";
import type { Room } from "@/types/room";

interface SearchModalProps {
  open: boolean;
  liveRooms?: RoomDirectoryInfo[];
  onClose: () => void;
  onSelectRoom?: (room: Room) => void;
  onJoinRoomId?: (roomId: string) => void;
}

export function SearchModal({
  open,
  liveRooms = [],
  onClose,
  onSelectRoom,
  onJoinRoomId,
}: SearchModalProps) {
  const { state, showToast } = useApp();
  const [activeTab, setActiveTab] = useState<"room" | "user">("room");
  const [query, setQuery] = useState("");
  const [matchedUser, setMatchedUser] = useState<(typeof MOCK_USERS)[number] | null>(null);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);

  if (!open) return null;

  const trimmed = query.trim();

  const matchingRooms =
    activeTab === "room" && trimmed
      ? liveRooms.filter(
          (r) =>
            r.roomId.includes(trimmed) ||
            r.title.toLowerCase().includes(trimmed.toLowerCase())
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

  const pickRoom = (room: RoomDirectoryInfo) => {
    setQuery("");
    setError("");
    onClose();
    if (onJoinRoomId) {
      onJoinRoomId(room.roomId);
      return;
    }
    const existingLocal = state.rooms.find((r) => r.id === room.roomId);
    if (existingLocal) onSelectRoom?.(existingLocal);
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (checking) return;
    setError("");

    if (!trimmed) {
      setError(activeTab === "room" ? "Please enter a Room ID." : "Please enter a User ID.");
      return;
    }

    if (activeTab === "room") {
      const candidateId = extractRoomIdFromInput(trimmed);
      if (candidateId) {
        setChecking(true);
        const authUser = await ensureRoomAuthUser((msg) => showToast(msg, "warning"));
        if (!authUser) {
          setChecking(false);
          setError("Please sign in to look up a live room.");
          return;
        }
        const res = await lookupExistingRoom(candidateId);
        setChecking(false);
        if (res.status !== "active") {
          setError("Room not found or has ended");
          showToast("Room not found or has ended", "error");
          return;
        }
        setQuery("");
        setError("");
        onClose();
        if (onJoinRoomId) {
          onJoinRoomId(candidateId);
          return;
        }
        const existingLocal = state.rooms.find((r) => r.id === candidateId);
        if (existingLocal) onSelectRoom?.(existingLocal);
        return;
      }
      if (matchingRooms.length > 0) {
        pickRoom(matchingRooms[0]);
        return;
      }
      setError("Room not found or has ended");
      return;
    }

    const foundUser =
      MOCK_USERS.find((u) => u.id === trimmed) ||
      (state.currentUser.id === trimmed ? state.currentUser : null) ||
      matchingUsers[0];

    if (foundUser) {
      setMatchedUser(foundUser);
      showToast(`Found ${foundUser.name}`, "success");
    } else {
      setMatchedUser(null);
      setError("No user found matching that User ID.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search rooms or users"
        className="animate-modal w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between px-5 py-4 text-white"
          style={{ background: "linear-gradient(135deg, #0ea5e9 0%, #6366f1 100%)" }}
        >
          <div className="flex items-center gap-2">
            <Search className="w-4.5 h-4.5" />
            <h2 className="font-display text-lg font-bold">Search ID</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search modal"
            className="w-8 h-8 rounded-full bg-black/20 hover:bg-black/35 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => {
                setActiveTab("room");
                setMatchedUser(null);
                setError("");
              }}
              className={`h-9 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                activeTab === "room"
                  ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-cyan-400 shadow-sm"
                  : "text-slate-500 dark:text-slate-400"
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
              className={`h-9 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                activeTab === "user"
                  ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-cyan-400 shadow-sm"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              <User className="w-3.5 h-3.5" />
              User ID
            </button>
          </div>

          <form onSubmit={handleConfirm} className="space-y-3.5">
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
                className="w-full h-11 px-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 focus:border-sky-500 focus:outline-none text-sm text-slate-900 dark:text-white placeholder:text-slate-400 font-mono"
              />
              {error && <p className="mt-2 text-xs text-rose-500">{error}</p>}
            </div>

            {activeTab === "room" && matchingRooms.length > 0 && (
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {matchingRooms.slice(0, 4).map((room) => (
                  <button
                    key={room.roomId}
                    type="button"
                    onClick={() => pickRoom(room)}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-slate-50 dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-white/10 text-left transition"
                  >
                    <div className="min-w-0">
                      <p className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                        {room.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                        ID: {room.roomId}
                        {room.isPrivate ? " • Private" : ""}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-sky-500 shrink-0" />
                  </button>
                ))}
              </div>
            )}

            {matchedUser && (
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 p-3 flex items-center gap-3">
                <Avatar
                  initials={matchedUser.initials}
                  color={matchedUser.avatarColor}
                  ringColor="#22d3ee"
                  size="md"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                    {matchedUser.name}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                    ID: {matchedUser.id} • LV.{matchedUser.level}
                  </p>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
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
                className="flex-1 h-10 rounded-2xl bg-slate-100 dark:bg-slate-800 text-sm font-display font-bold text-slate-700 dark:text-slate-200 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={checking}
                className="flex-1 h-10 rounded-2xl bg-gradient-to-r from-blue-600 to-cyan-500 disabled:opacity-60 text-white text-sm font-display font-bold shadow-md transition inline-flex items-center justify-center gap-1.5"
              >
                {checking && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{checking ? "Checking..." : "Confirm"}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
