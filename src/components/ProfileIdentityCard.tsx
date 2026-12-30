"use client";

import React, { useState } from "react";
import { AtSign, Copy, Check, Pencil, Loader2, X, Hash } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { validateUsername } from "@/lib/chat";

export function ProfileIdentityCard() {
  const { user, userProfile, changeUsername } = useAuth();

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<"username" | "id" | null>(null);

  if (!user || !userProfile) return null;

  const copyText = async (value: string, field: "username" | "id") => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateUsername(draft);
    if (!check.valid) {
      setError(check.error ?? "Invalid username.");
      return;
    }
    setSaving(true);
    setError(null);
    const res = await changeUsername(check.value);
    setSaving(false);
    if (!res.ok) {
      setError(res.error ?? "Could not update username.");
      return;
    }
    setEditing(false);
  };

  return (
    <div className="rounded-3xl bg-white dark:bg-white/5 border border-slate-200/70 dark:border-white/10 shadow-[0_8px_30px_-6px_rgba(15,23,42,0.08)] p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
          Chat Handle &amp; User ID
        </h3>
        {!editing && (
          <button
            type="button"
            onClick={() => {
              setDraft(userProfile.username);
              setError(null);
              setEditing(true);
            }}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-sky-50 dark:bg-cyan-500/15 text-blue-600 dark:text-cyan-300 text-xs font-bold hover:bg-sky-100 transition"
          >
            <Pencil className="w-3 h-3" />
            <span>Edit</span>
          </button>
        )}
      </div>

      {editing ? (
        <form onSubmit={handleSave} className="space-y-2.5">
          <div className="relative">
            <AtSign className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value.toLowerCase().replace(/\s+/g, "_"));
                setError(null);
              }}
              maxLength={24}
              placeholder="your_username"
              className="w-full pl-9 pr-4 py-2.5 rounded-2xl bg-slate-100/90 dark:bg-white/5 border border-slate-200 dark:border-white/10 focus:border-cyan-400 focus:bg-white dark:focus:bg-[#0E1730] outline-none text-sm text-slate-900 dark:text-white"
            />
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            3–24 characters. Lowercase letters, numbers, and underscores only.
          </p>
          {error && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-300">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-xs font-bold shadow-sm hover:opacity-95 flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Save Username</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setError(null);
              }}
              className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancel</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Username
              </p>
              <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                @{userProfile.username}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void copyText(`@${userProfile.username}`, "username")}
              aria-label="Copy username"
              className="p-1.5 rounded-xl hover:bg-slate-200/70 dark:hover:bg-white/10 text-slate-500 dark:text-slate-300 shrink-0"
            >
              {copiedField === "username" ? (
                <Check className="w-4 h-4 text-emerald-500" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <Hash className="w-3 h-3" />
                User ID
              </p>
              <p className="text-sm font-bold text-slate-900 dark:text-white truncate font-mono">
                {userProfile.shortId}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void copyText(userProfile.shortId, "id")}
              aria-label="Copy User ID"
              className="p-1.5 rounded-xl hover:bg-slate-200/70 dark:hover:bg-white/10 text-slate-500 dark:text-slate-300 shrink-0"
            >
              {copiedField === "id" ? (
                <Check className="w-4 h-4 text-emerald-500" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
