"use client";

import React, { useState } from "react";
import { X, Lock, Mic, Gavel, PlaySquare, Gamepad2, Sparkles, Loader2 } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { ROOM_MODES, ROOM_TAGS } from "@/lib/mock-data";
import {
  createUniqueFirestoreRoom,
  ensureRoomAuthUser,
  getGuestDisplayLabel,
} from "@/lib/room-sync";
import type { Room, RoomMode, RoomTag } from "@/types/room";

interface CreateRoomModalProps {
  open: boolean;
  initialMode?: RoomMode;
  onClose: () => void;
  onCreated?: (room: Room) => void;
}

const MODE_ICON: Record<RoomMode, React.ReactNode> = {
  Normal: <Mic className="w-4 h-4" />,
  Auction: <Gavel className="w-4 h-4" />,
  Video: <PlaySquare className="w-4 h-4" />,
  Games: <Gamepad2 className="w-4 h-4" />,
};

export function CreateRoomModal({
  open,
  initialMode = "Video",
  onClose,
  onCreated,
}: CreateRoomModalProps) {
  if (!open) return null;
  return (
    <CreateRoomForm
      key={initialMode}
      initialMode={initialMode}
      onClose={onClose}
      onCreated={onCreated}
    />
  );
}

function CreateRoomForm({
  initialMode,
  onClose,
  onCreated,
}: Omit<CreateRoomModalProps, "open">) {
  const { createRoom, showToast } = useApp();
  const { user, userProfile } = useAuth();

  const [title, setTitle] = useState("");
  const [hasPassword, setHasPassword] = useState(false);
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState("");
  const [mode, setMode] = useState<RoomMode>(initialMode ?? "Video");
  const [tag, setTag] = useState<RoomTag>("Friends");
  const [creating, setCreating] = useState(false);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;

    const cleanPassword = pin.replace(/\D/g, "").slice(0, 4);
    if (hasPassword && cleanPassword.length !== 4) {
      setPinError("Password must be exactly 4 digits");
      return;
    }
    setPinError("");

    setCreating(true);
    const authUser = await ensureRoomAuthUser((msg) => showToast(msg, "warning"));
    if (!authUser) {
      setCreating(false);
      return;
    }

    const hostName = user
      ? userProfile?.displayName || user.displayName || "Host"
      : getGuestDisplayLabel(authUser.uid).name;

    const finalTitle = title.trim() || `${tag} ${mode} Room`;
    const cloudRes = await createUniqueFirestoreRoom(authUser, hostName, {
      title: finalTitle,
      mode,
      tag,
      isPrivate: hasPassword,
      password: hasPassword ? cleanPassword : "",
    });

    if (!cloudRes.ok) {
      showToast(cloudRes.error, "error");
      setCreating(false);
      return;
    }

    const room = createRoom({
      id: cloudRes.roomId,
      hostId: authUser.uid,
      hostName,
      title: finalTitle,
      mode,
      tag,
      hasPassword,
      pin: "",
    });

    setCreating(false);
    onClose();
    onCreated?.(room);
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Create Room"
        className="animate-modal w-full max-w-md max-h-[90vh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="shrink-0 flex items-center justify-between px-5 py-4 text-white"
          style={{
            background: "linear-gradient(135deg, #0ea5e9 0%, #2563eb 100%)",
          }}
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold leading-tight">
                Create Live / Video Room
              </h2>
              <p className="text-[11px] text-white/85">
                Generates a unique 7-digit Room ID
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create room modal"
            className="w-8 h-8 rounded-full bg-black/20 hover:bg-black/35 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Room Title */}
          <div>
            <label
              htmlFor="create-room-title"
              className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Room Title
            </label>
            <input
              id="create-room-title"
              type="text"
              maxLength={48}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Pomodoro & Math Revision"
              className="w-full h-11 px-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 focus:border-sky-500 focus:outline-none text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
            />
          </div>

          {/* Private Room toggle + password */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-white/10 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Lock className="w-4 h-4 text-amber-500" />
                <div>
                  <p className="text-sm font-semibold text-slate-800 dark:text-white">
                    Private Room
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Require a password to enter
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={hasPassword}
                aria-label="Toggle private room password"
                onClick={() => setHasPassword((prev) => !prev)}
                className={`relative w-11 h-6 rounded-full transition-colors duration-200 ${
                  hasPassword ? "bg-sky-500" : "bg-slate-300 dark:bg-slate-600"
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform duration-200 ${
                    hasPassword ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>

            {hasPassword && (
              <div className="pt-2.5 border-t border-slate-200 dark:border-white/10 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <label
                    htmlFor="create-room-pin"
                    className="text-xs text-slate-600 dark:text-slate-300 font-semibold shrink-0"
                  >
                    Password
                  </label>
                  <input
                    id="create-room-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={pin}
                    onChange={(e) => {
                      setPin(e.target.value.replace(/\D/g, "").slice(0, 4));
                      setPinError("");
                    }}
                    placeholder="4-digit PIN"
                    className="flex-1 max-w-[190px] h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/15 focus:border-sky-500 focus:outline-none text-sm font-mono tracking-[0.25em] text-center text-slate-900 dark:text-cyan-300 placeholder:font-sans placeholder:tracking-normal"
                  />
                </div>
                {pinError && (
                  <p role="alert" className="text-xs font-medium text-rose-500 text-right">
                    {pinError}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Room Mode Selector */}
          <div>
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-2">
              Room Mode
            </p>
            <div className="grid grid-cols-2 gap-2">
              {ROOM_MODES.map((item) => {
                const active = mode === item.mode;
                return (
                  <button
                    key={item.mode}
                    type="button"
                    onClick={() => setMode(item.mode)}
                    className={`relative p-3 rounded-2xl border text-left transition-all ${
                      active
                        ? "bg-sky-50 dark:bg-cyan-500/15 border-sky-500 dark:border-cyan-400"
                        : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-white/10"
                    }`}
                  >
                    {item.isNew && (
                      <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-full bg-amber-400 text-amber-950 text-[9px] font-bold">
                        NEW
                      </span>
                    )}
                    <div
                      className={`w-8 h-8 rounded-xl mb-1.5 flex items-center justify-center ${
                        active
                          ? "bg-blue-600 dark:bg-cyan-400 text-white dark:text-slate-950"
                          : "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {MODE_ICON[item.mode]}
                    </div>
                    <p className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {item.mode}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {item.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Room Tag Pills */}
          <div>
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-2">
              Room Tag
            </p>
            <div className="flex flex-wrap gap-2">
              {ROOM_TAGS.map((t) => {
                const active = tag === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTag(t)}
                    className={`px-3.5 h-8 rounded-full text-xs font-semibold border transition-all ${
                      active
                        ? "bg-blue-600 dark:bg-cyan-500 border-blue-600 dark:border-cyan-500 text-white dark:text-slate-950"
                        : "bg-white dark:bg-slate-800 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2.5 pt-2">
            <button
              type="button"
              disabled={creating}
              onClick={onClose}
              className="flex-1 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sm font-display font-bold text-slate-700 dark:text-slate-200 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="flex-[1.5] h-11 rounded-2xl bg-gradient-to-r from-blue-600 to-cyan-500 disabled:opacity-60 text-white text-sm font-display font-bold shadow-md hover:opacity-95 active:scale-95 transition-all inline-flex items-center justify-center gap-2"
            >
              {creating && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{creating ? "Creating..." : "Confirm"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
