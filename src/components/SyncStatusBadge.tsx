"use client";

import React from "react";
import { Cloud, CloudOff, Loader2, CheckCircle2 } from "lucide-react";
import type { SyncStatus } from "@/lib/user-sync";

interface SyncStatusBadgeProps {
  status: SyncStatus;
  compact?: boolean;
  className?: string;
}

export function SyncStatusBadge({
  status,
  compact = false,
  className = "",
}: SyncStatusBadgeProps) {
  if (status === "synced") {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-400/30 text-emerald-700 dark:text-emerald-300 font-semibold ${
          compact ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-0.5 text-[11px]"
        } ${className}`}
      >
        <CheckCircle2 className="w-3 h-3 shrink-0" />
        <span>Synced</span>
      </span>
    );
  }

  if (status === "syncing") {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full bg-sky-50 dark:bg-cyan-500/15 border border-sky-200/80 dark:border-cyan-400/30 text-blue-700 dark:text-cyan-300 font-semibold ${
          compact ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-0.5 text-[11px]"
        } ${className}`}
      >
        <Loader2 className="w-3 h-3 shrink-0 animate-spin" />
        <span>Syncing</span>
      </span>
    );
  }

  if (status === "error") {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full bg-rose-50 dark:bg-rose-500/15 border border-rose-200/80 dark:border-rose-400/30 text-rose-700 dark:text-rose-300 font-semibold ${
          compact ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-0.5 text-[11px]"
        } ${className}`}
      >
        <CloudOff className="w-3 h-3 shrink-0" />
        <span>Sync Error</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-white/10 border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300 font-semibold ${
        compact ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-0.5 text-[11px]"
      } ${className}`}
    >
      <Cloud className="w-3 h-3 shrink-0" />
      <span>Guest</span>
    </span>
  );
}
