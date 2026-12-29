"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  X,
  Lock,
  Mic,
  Gavel,
  PlaySquare,
  Gamepad2,
  Sparkles,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { ROOM_MODES, ROOM_TAGS } from "@/lib/mock-data";
import type { RoomMode, RoomTag } from "@/types/room";

interface CreateRoomModalProps {
  open: boolean;
  onClose: () => void;
}

const MODE_ICON: Record<RoomMode, React.ReactNode> = {
  Normal: <Mic className="w-4 h-4" />,
  Auction: <Gavel className="w-4 h-4" />,
  Video: <PlaySquare className="w-4 h-4" />,
  Games: <Gamepad2 className="w-4 h-4" />,
};

export function CreateRoomModal({ open, onClose }: CreateRoomModalProps) {
  const router = useRouter();
  const { createRoom, showToast } = useApp();

  const [title, setTitle] = useState("");
  const [hasPassword, setHasPassword] = useState(false);
  const [pin, setPin] = useState("2222");
  const [mode, setMode] = useState<RoomMode>("Video");
  const [tag, setTag] = useState<RoomTag>("Friends");

  if (!open) return null;

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPin = pin.replace(/\D/g, "").slice(0, 4);
    if (hasPassword && cleanPin.length !== 4) {
      showToast("Please enter a valid 4-digit PIN.", "warning");
      return;
    }

    const room = createRoom({
      title: title.trim() || `${tag} ${mode} Lounge`,
      mode,
      tag,
      hasPassword,
      pin: hasPassword ? cleanPin : "2222",
    });

    showToast(`Room #${room.id} created!`, "success");
    setTitle("");
    setHasPassword(false);
    setPin("2222");
    setMode("Video");
    setTag("Friends");
    onClose();
    router.push(`/room/${room.id}`);
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Create Voice Room"
        className="animate-modal w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-[#171921]/95 border border-[#2a2e3d] shadow-[0_24px_80px_rgba(0,0,0,0.7)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-[#171921]/95 backdrop-blur-xl border-b border-[#242733]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#e5b869]/15 border border-[#e5b869]/30 flex items-center justify-center text-[#e5b869]">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">Create Voice Room</h2>
              <p className="text-xs text-[#9ca3b5]">A unique 7-digit Room ID will be generated</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create room modal"
            className="p-1.5 rounded-lg text-[#9ca3b5] hover:text-white hover:bg-white/5 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="p-6 space-y-5">
          {/* Room Title */}
          <div>
            <label
              htmlFor="create-room-title"
              className="block text-xs font-semibold uppercase tracking-wider text-[#9ca3b5] mb-2"
            >
              Room Title
            </label>
            <input
              id="create-room-title"
              type="text"
              maxLength={48}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Late Night Movie Watch Party"
              className="w-full h-11 px-4 rounded-xl bg-[#0d0e12] border border-[#242733] focus:border-[#00c8ff] focus:outline-none text-sm text-white placeholder:text-[#687085]"
            />
          </div>

          {/* Password toggle + PIN */}
          <div className="rounded-xl bg-[#0d0e12]/80 border border-[#242733] p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Lock className="w-4 h-4 text-[#e5b869]" />
                <div>
                  <p className="text-sm font-medium text-white">Password Protection</p>
                  <p className="text-xs text-[#687085]">Require a 4-digit PIN to enter</p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={hasPassword}
                aria-label="Toggle room password"
                onClick={() => setHasPassword((prev) => !prev)}
                className={`relative w-11 h-6 rounded-full transition-colors duration-200 ${
                  hasPassword ? "bg-[#00c8ff]" : "bg-[#2a2e3d]"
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
              <div className="pt-2 border-t border-[#242733] flex items-center justify-between gap-4">
                <label htmlFor="create-room-pin" className="text-xs text-[#9ca3b5] font-medium">
                  4-Digit PIN
                </label>
                <input
                  id="create-room-pin"
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  className="w-32 h-10 px-3 rounded-lg bg-[#171921] border border-[#2d3242] focus:border-[#e5b869] focus:outline-none text-center font-mono text-base tracking-[0.35em] text-[#e5b869]"
                />
              </div>
            )}
          </div>

          {/* Room Mode Selector */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#9ca3b5] mb-2.5">
              Room Mode
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {ROOM_MODES.map((item) => {
                const active = mode === item.mode;
                return (
                  <button
                    key={item.mode}
                    type="button"
                    onClick={() => setMode(item.mode)}
                    className={`relative p-3.5 rounded-xl border text-left transition-all ${
                      active
                        ? "bg-[#00c8ff]/12 border-[#00c8ff] shadow-[0_0_20px_rgba(0,200,255,0.12)]"
                        : "bg-[#0d0e12]/70 border-[#242733] hover:border-[#343a4c]"
                    }`}
                  >
                    {item.isNew && (
                      <span className="absolute top-2.5 right-2.5 px-1.5 py-0.5 rounded-md bg-[#e5b869] text-[#0d0e12] text-[10px] font-extrabold tracking-wide">
                        NEW
                      </span>
                    )}
                    <div
                      className={`w-8 h-8 rounded-lg mb-2 flex items-center justify-center ${
                        active
                          ? "bg-[#00c8ff] text-[#0d0e12]"
                          : "bg-[#1e212b] text-[#9ca3b5]"
                      }`}
                    >
                      {MODE_ICON[item.mode]}
                    </div>
                    <p className={`text-sm font-semibold ${active ? "text-white" : "text-[#e5e7eb]"}`}>
                      {item.mode}
                    </p>
                    <p className="text-[11px] text-[#9ca3b5] mt-0.5">{item.subtitle}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Room Tag Pills */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#9ca3b5] mb-2.5">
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
                    className={`px-4 h-9 rounded-full text-sm font-medium border transition-all ${
                      active
                        ? "bg-[#e5b869]/18 border-[#e5b869] text-[#e5b869]"
                        : "bg-[#0d0e12] border-[#242733] text-[#9ca3b5] hover:text-white hover:border-[#343a4c]"
                    }`}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Footer actions */}
          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-11 rounded-xl border border-[#242733] bg-transparent hover:bg-white/5 text-sm font-medium text-[#9ca3b5] hover:text-white transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-[1.6] h-11 rounded-xl bg-[#00c8ff] hover:bg-[#22d3ff] text-[#0d0e12] text-sm font-bold shadow-[0_6px_24px_rgba(0,200,255,0.28)] transition-all"
            >
              Confirm
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
