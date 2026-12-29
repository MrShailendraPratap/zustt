"use client";

import React, { useState } from "react";
import { Lock, X } from "lucide-react";

interface PinPromptModalProps {
  open: boolean;
  roomTitle: string;
  expectedPin: string;
  onClose: () => void;
  onUnlock: () => void;
}

export function PinPromptModal({
  open,
  roomTitle,
  expectedPin,
  onClose,
  onUnlock,
}: PinPromptModalProps) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pin.trim() === expectedPin) {
      setError("");
      setPin("");
      onUnlock();
    } else {
      setError("Incorrect 4-digit PIN. Please try again.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="animate-modal w-full max-w-sm rounded-2xl bg-[#171921]/95 border border-[#2a2e3d] shadow-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#e5b869]/15 border border-[#e5b869]/30 flex items-center justify-center text-[#e5b869]">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">Room PIN Required</h2>
              <p className="text-xs text-[#9ca3b5] line-clamp-1">{roomTitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-[#9ca3b5] hover:text-white hover:bg-white/5 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="join-room-pin"
              className="block text-xs font-medium text-[#9ca3b5] mb-1.5"
            >
              Enter 4-digit PIN
            </label>
            <input
              id="join-room-pin"
              type="password"
              inputMode="numeric"
              maxLength={4}
              autoFocus
              value={pin}
              onChange={(e) => {
                setPin(e.target.value.replace(/\D/g, "").slice(0, 4));
                setError("");
              }}
              placeholder="••••"
              className="w-full h-12 px-4 rounded-xl bg-[#0d0e12] border border-[#242733] focus:border-[#00c8ff] focus:outline-none text-center font-mono text-xl tracking-[0.5em] text-white placeholder:text-[#687085]"
            />
            {error && <p className="mt-2 text-xs text-rose-400">{error}</p>}
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-10 rounded-xl border border-[#242733] bg-transparent hover:bg-white/5 text-sm font-medium text-[#9ca3b5] hover:text-white transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 h-10 rounded-xl bg-[#00c8ff] hover:bg-[#22d3ff] text-[#0d0e12] text-sm font-semibold transition-colors"
            >
              Unlock &amp; Join
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
