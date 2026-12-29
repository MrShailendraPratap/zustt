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
      className="fixed top-16 left-1/2 -translate-x-1/2 z-[120] flex flex-col gap-2 w-[calc(100%-2rem)] max-w-sm pointer-events-none"
    >
      {toasts.map((toast) => {
        const icon =
          toast.tone === "success" ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-500 dark:text-cyan-400 shrink-0" />
          ) : toast.tone === "warning" ? (
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
          ) : toast.tone === "error" ? (
            <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-sky-500 shrink-0" />
          );

        return (
          <div
            key={toast.id}
            className="pointer-events-auto animate-modal flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-white/95 dark:bg-[#0B132B]/95 backdrop-blur-xl border border-slate-200 dark:border-white/15 shadow-lg text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100"
          >
            {icon}
            <span className="flex-1 leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
