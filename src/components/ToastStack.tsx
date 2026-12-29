"use client";

import React from "react";
import { CheckCircle2, Info, AlertTriangle, XCircle, X } from "lucide-react";
import { useApp } from "@/context/AppContext";

export function ToastStack() {
  const { toasts, dismissToast } = useApp();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[120] flex flex-col gap-2 w-[calc(100%-2rem)] max-w-sm pointer-events-none"
    >
      {toasts.map((toast) => {
        const icon =
          toast.tone === "success" ? (
            <CheckCircle2 className="w-4 h-4 text-[#2dd4ff] shrink-0" />
          ) : toast.tone === "warning" ? (
            <AlertTriangle className="w-4 h-4 text-[#d4af6a] shrink-0" />
          ) : toast.tone === "error" ? (
            <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-[#a8a399] shrink-0" />
          );

        return (
          <div
            key={toast.id}
            className="pointer-events-auto animate-modal flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-[#111319]/95 backdrop-blur-xl border border-[rgba(212,175,106,0.28)] shadow-[0_14px_40px_rgba(0,0,0,0.6)] text-xs sm:text-sm text-[#f6f3ec]"
          >
            {icon}
            <span className="flex-1 leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="text-[#687085] hover:text-white transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
