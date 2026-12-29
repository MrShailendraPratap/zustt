"use client";

import React, { useState } from "react";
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

  const [title, setTitle] = useState("");
  const [hasPassword, setHasPassword] = useState(false);
  const [pin, setPin] = useState("2222");
  const [mode, setMode] = useState<RoomMode>(initialMode ?? "Video");
  const [tag, setTag] = useState<RoomTag>("Friends");

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPin = pin.replace(/\D/g, "").slice(0, 4);
    if (hasPassword && cleanPin.length !== 4) {
      showToast("Please enter a valid 4-digit PIN.", "warning");
      return;
    }

    const room = createRoom({
      title: title.trim() || `${tag} ${mode} Salon`,
      mode,
      tag,
      hasPassword,
      pin: hasPassword ? cleanPin : "2222",
    });

    showToast(`Salon #${room.id} is now live at the top of the lounge!`, "success");
    onClose();
    onCreated?.(room);
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Create Voice Room"
        className="animate-modal w-full max-w-lg max-h-[90vh] flex flex-col rounded-[22px] bg-[#111319]/96 border border-[rgba(212,175,106,0.24)] shadow-[0_28px_90px_rgba(0,0,0,0.75)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-6 py-4 bg-[#111319] border-b border-[rgba(212,175,106,0.14)]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#d4af6a]/14 border border-[rgba(212,175,106,0.35)] flex items-center justify-center text-[#e8c98e]">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-editorial text-lg text-[#f6f3ec] leading-tight">
                Create Voice Room
              </h2>
              <p className="text-[11px] text-[#a8a399]">
                Generates a unique 7-digit Video ID
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create room modal"
            className="w-8 h-8 rounded-full bg-[#1a1d26] hover:bg-[#222633] text-[#a8a399] hover:text-[#f6f3ec] flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Room Title */}
          <div>
            <label
              htmlFor="create-room-title"
              className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d4af6a] mb-2"
            >
              Room Title
            </label>
            <input
              id="create-room-title"
              type="text"
              maxLength={48}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Late Night Jazz & Cinema Salon"
              className="w-full h-11 px-4 rounded-xl bg-[#090a0d] border border-[rgba(212,175,106,0.2)] focus:border-[#d4af6a] focus:outline-none text-sm text-[#f6f3ec] placeholder:text-[#6f6c66]"
            />
          </div>

          {/* Password toggle + PIN */}
          <div className="rounded-xl bg-[#090a0d]/85 border border-[rgba(212,175,106,0.16)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Lock className="w-4 h-4 text-[#d4af6a]" />
                <div>
                  <p className="text-sm font-medium text-[#f6f3ec]">Password Protection</p>
                  <p className="text-xs text-[#6f6c66]">Require a 4-digit PIN to enter</p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={hasPassword}
                aria-label="Toggle room password"
                onClick={() => setHasPassword((prev) => !prev)}
                className={`relative w-11 h-6 rounded-full transition-colors duration-200 ${
                  hasPassword ? "bg-[#d4af6a]" : "bg-[#242733]"
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-[#090a0d] shadow transition-transform duration-200 ${
                    hasPassword ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>

            {hasPassword && (
              <div className="pt-2.5 border-t border-[rgba(212,175,106,0.12)] flex items-center justify-between gap-4">
                <label htmlFor="create-room-pin" className="text-xs text-[#a8a399] font-medium">
                  4-Digit PIN
                </label>
                <input
                  id="create-room-pin"
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  className="w-32 h-10 px-3 rounded-lg bg-[#111319] border border-[rgba(212,175,106,0.3)] focus:border-[#e8c98e] focus:outline-none text-center font-mono text-base tracking-[0.35em] text-[#e8c98e]"
                />
              </div>
            )}
          </div>

          {/* Room Mode Selector */}
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d4af6a] mb-2.5">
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
                        ? "bg-[#d4af6a]/14 border-[#d4af6a] shadow-[0_0_24px_rgba(212,175,106,0.12)]"
                        : "bg-[#090a0d]/70 border-[rgba(212,175,106,0.16)] hover:border-[rgba(212,175,106,0.38)]"
                    }`}
                  >
                    {item.isNew && (
                      <span className="absolute top-2.5 right-2.5 px-1.5 py-0.5 rounded-full bg-[#d4af6a] text-[#090a0d] text-[9px] font-bold tracking-wider">
                        NEW
                      </span>
                    )}
                    <div
                      className={`w-8 h-8 rounded-lg mb-2 flex items-center justify-center ${
                        active
                          ? "bg-[#d4af6a] text-[#090a0d]"
                          : "bg-[#1a1d26] text-[#a8a399]"
                      }`}
                    >
                      {MODE_ICON[item.mode]}
                    </div>
                    <p
                      className={`text-sm font-semibold ${
                        active ? "text-[#f6f3ec]" : "text-[#d9d4c9]"
                      }`}
                    >
                      {item.mode}
                    </p>
                    <p className="text-[11px] text-[#8a867e] mt-0.5">{item.subtitle}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Room Tag Pills */}
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d4af6a] mb-2.5">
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
                    className={`px-4 h-9 rounded-full text-xs font-medium border transition-all ${
                      active
                        ? "bg-[#d4af6a]/18 border-[#d4af6a] text-[#e8c98e]"
                        : "bg-[#090a0d] border-[rgba(212,175,106,0.16)] text-[#a8a399] hover:text-[#f6f3ec] hover:border-[rgba(212,175,106,0.35)]"
                    }`}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-11 rounded-full border border-[rgba(212,175,106,0.22)] hover:bg-[#1a1d26] text-sm font-medium text-[#c7c2b8] hover:text-[#f6f3ec] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-[1.5] h-11 rounded-full bg-gradient-to-b from-[#e8c98e] to-[#cfa65d] hover:from-[#f0d7a6] hover:to-[#d8b26e] text-[#090a0d] text-sm font-semibold shadow-[0_8px_24px_rgba(212,175,106,0.25)] transition-all"
            >
              Confirm
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
