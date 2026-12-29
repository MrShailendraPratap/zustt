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
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Room PIN Required"
        className="animate-modal w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 shadow-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-300">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Room PIN Required
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                {roomTitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="join-room-pin"
              className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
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
              className="w-full h-12 px-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/15 focus:border-sky-500 focus:outline-none text-center font-mono text-xl tracking-[0.5em] text-slate-900 dark:text-white placeholder:text-slate-400"
            />
            {error && <p className="mt-2 text-xs text-rose-500">{error}</p>}
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-10 rounded-2xl bg-slate-100 dark:bg-slate-800 text-sm font-display font-bold text-slate-700 dark:text-slate-200 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 h-10 rounded-2xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-sm font-display font-bold transition-colors"
            >
              Unlock &amp; Join
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
