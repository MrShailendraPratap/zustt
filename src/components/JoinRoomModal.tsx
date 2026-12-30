"use client";

import React, { useState } from "react";
import { X, Hash, Loader2, LogIn } from "lucide-react";
import {
  ensureRoomAuthUser,
  extractRoomIdFromInput,
  isAlreadyRoomMemberOrHost,
  lookupExistingRoom,
  type RoomDirectoryInfo,
} from "@/lib/room-sync";

interface JoinRoomModalProps {
  open: boolean;
  onClose: () => void;
  onJoinedRoom: (roomId: string) => void;
  onRequirePassword?: (info: RoomDirectoryInfo) => void;
  onShowToast: (
    message: string,
    tone?: "info" | "success" | "warning" | "error"
  ) => void;
}

export function JoinRoomModal({
  open,
  onClose,
  onJoinedRoom,
  onRequirePassword,
  onShowToast,
}: JoinRoomModalProps) {
  if (!open) return null;
  return (
    <JoinRoomForm
      onClose={onClose}
      onJoinedRoom={onJoinedRoom}
      onRequirePassword={onRequirePassword}
      onShowToast={onShowToast}
    />
  );
}

function JoinRoomForm({
  onClose,
  onJoinedRoom,
  onRequirePassword,
  onShowToast,
}: Omit<JoinRoomModalProps, "open">) {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const roomId = extractRoomIdFromInput(input);
    if (!roomId) {
      setError("Enter a valid 7-digit Room ID or paste a full Zustt room link.");
      return;
    }

    setLoading(true);
    try {
      const authUser = await ensureRoomAuthUser((msg) => onShowToast(msg, "warning"));
      if (!authUser) {
        setError("Please sign in to join a live room.");
        setLoading(false);
        return;
      }

      const result = await lookupExistingRoom(roomId);
      if (result.status !== "active") {
        setError("Room not found or has ended");
        onShowToast("Room not found or has ended", "error");
        setLoading(false);
        return;
      }

      if (result.info.isPrivate) {
        const alreadyMember = await isAlreadyRoomMemberOrHost(roomId);
        if (!alreadyMember && onRequirePassword) {
          setInput("");
          setLoading(false);
          onClose();
          onRequirePassword(result.info);
          return;
        }
      }

      setInput("");
      setLoading(false);
      onClose();
      onJoinedRoom(roomId);
    } catch {
      setError("Could not check room status. Please try again.");
      onShowToast("Could not check room status. Please try again.", "error");
      setLoading(false);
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
        aria-label="Join Room"
        className="animate-modal w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between px-5 py-4 text-white"
          style={{
            background: "linear-gradient(135deg, #4f46e5 0%, #7c3aed 55%, #ec4899 100%)",
          }}
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center">
              <LogIn className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold leading-tight">
                Join Room
              </h2>
              <p className="text-[11px] text-white/85">
                Enter a Room ID or paste an invite link
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close join room modal"
            className="w-8 h-8 rounded-full bg-black/20 hover:bg-black/35 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4">
          <div>
            <label
              htmlFor="join-room-id"
              className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Room ID or Link
            </label>
            <div className="relative">
              <Hash className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="join-room-id"
                type="text"
                autoFocus
                disabled={loading}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  setError("");
                }}
                placeholder="Enter 7-digit Room ID"
                className="w-full h-11 pl-10 pr-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 focus:border-indigo-500 focus:outline-none text-sm font-mono text-slate-900 dark:text-white placeholder:text-slate-400 placeholder:font-sans"
              />
            </div>
            {error && (
              <p role="alert" className="mt-2 text-xs font-medium text-rose-500">
                {error}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={loading}
              onClick={onClose}
              className="flex-1 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sm font-display font-bold text-slate-700 dark:text-slate-200 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="flex-[1.4] h-11 rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-pink-500 disabled:opacity-55 text-white text-sm font-display font-bold shadow-md hover:opacity-95 active:scale-95 transition-all inline-flex items-center justify-center gap-2"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{loading ? "Joining..." : "Join"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
