"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Volume2,
  VolumeX,
  Mic,
  MicOff,
  ImagePlus,
  Send,
  ShieldCheck,
  X,
  Megaphone,
  Lock,
} from "lucide-react";
import type { ChatMessage } from "@/types/room";
import { Avatar } from "@/components/Avatar";

interface ChatPanelProps {
  messages: ChatMessage[];
  announcement: string;
  bannerDismissed: boolean;
  onDismissBanner: () => void;
  banTextChatting: boolean;
  banPhotoChatting: boolean;
  isHost: boolean;
  voiceMuted: boolean;
  micMuted: boolean;
  micLockedByHost?: boolean;
  draftText: string;
  onDraftChange: (value: string) => void;
  onToggleSpeaker: () => void;
  onToggleMic: () => void;
  onSendMessage: (text: string, imageUrl?: string) => void;
  onShowToast: (message: string, tone?: "info" | "success" | "warning" | "error") => void;
}

function renderMessageWithMentions(text: string) {
  const parts = text.split(/(@[A-Za-z0-9_']+(?:\s[A-Za-z0-9_']+)?)/g);
  return parts.map((part, idx) =>
    part.startsWith("@") ? (
      <span
        key={idx}
        className="text-[#00c8ff] font-semibold bg-[#00c8ff]/10 px-1 rounded"
      >
        {part}
      </span>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

function formatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

export function ChatPanel({
  messages,
  announcement,
  bannerDismissed,
  onDismissBanner,
  banTextChatting,
  banPhotoChatting,
  isHost,
  voiceMuted,
  micMuted,
  micLockedByHost = false,
  draftText,
  onDraftChange,
  onToggleSpeaker,
  onToggleMic,
  onSendMessage,
  onShowToast,
}: ChatPanelProps) {
  const feedRef = useRef<HTMLDivElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const textDisabled = banTextChatting && !isHost;
  const photoDisabled = banPhotoChatting && !isHost;

  const handleFeedScroll = () => {
    const el = feedRef.current;
    if (!el) return;
    isNearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  useEffect(() => {
    if (!isNearBottomRef.current) return;
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (textDisabled) {
      onShowToast("Text chatting is currently disabled by the host.", "warning");
      return;
    }
    const clean = draftText.trim();
    if (!clean) return;
    isNearBottomRef.current = true;
    onSendMessage(clean);
    onDraftChange("");
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (photoDisabled) {
      onShowToast("Photo chatting is currently disabled by the host.", "warning");
      return;
    }
    if (!file.type.startsWith("image/")) {
      onShowToast("Please select an image file.", "warning");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        isNearBottomRef.current = true;
        onSendMessage("", reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <aside
      aria-label="Live room chat"
      className="flex flex-col h-[400px] md:h-full min-h-0 rounded-3xl lg:rounded-none bg-white/90 dark:bg-[#0E1730]/92 backdrop-blur-xl border border-slate-200 dark:border-white/10 lg:border-y-0 lg:border-r-0 lg:border-l overflow-hidden shadow-sm lg:shadow-none"
    >
      {/* Panel Header */}
      <div className="px-4 h-12 border-b border-slate-200 dark:border-white/10 flex items-center justify-between shrink-0">
        <span className="font-display text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
          Live Chat
        </span>
        {(banTextChatting || banPhotoChatting) && (
          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300">
            <Lock className="w-2.5 h-2.5" />
            Moderated
          </span>
        )}
      </div>

      {/* Scrollable Feed */}
      <div
        ref={feedRef}
        onScroll={handleFeedScroll}
        className="flex-1 min-h-0 max-h-[320px] md:max-h-none overflow-y-auto px-3.5 py-3 space-y-3"
      >
        {/* Dismissible System Welcome Banner */}
        {!bannerDismissed && (
          <div className="relative rounded-2xl bg-sky-50 dark:bg-cyan-500/10 border border-sky-200 dark:border-cyan-400/25 p-3 pr-8 text-xs leading-relaxed">
            <button
              type="button"
              onClick={onDismissBanner}
              aria-label="Dismiss welcome notice"
              className="absolute top-2.5 right-2.5 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-sky-600 dark:text-cyan-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-display font-bold text-sky-700 dark:text-cyan-300">
                  Community Guidelines
                </p>
                <p className="text-slate-600 dark:text-slate-300">
                  Welcome to Zustt! Be respectful, keep voice chats friendly, and avoid
                  sharing sensitive personal info. Violations may be reported via the room menu.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Room Announcement */}
        {announcement.trim() && (
          <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-400/25 px-3 py-2 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200">
            <Megaphone className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <p className="leading-snug">{announcement}</p>
          </div>
        )}

        {/* Messages */}
        {messages.map((msg) => {
          if (msg.type === "system" || !msg.sender) {
            return (
              <div key={msg.id} className="text-center py-1">
                <span className="inline-block px-3 py-1 rounded-full bg-slate-100 dark:bg-white/10 text-[11px] text-slate-600 dark:text-slate-300">
                  {msg.text}
                </span>
              </div>
            );
          }

          const roleBadgeColor =
            msg.sender.role === "HOST"
              ? "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-400/30"
              : msg.sender.role === "MOD"
              ? "bg-sky-100 text-sky-700 border-sky-200 dark:bg-cyan-500/20 dark:text-cyan-300 dark:border-cyan-400/30"
              : "bg-slate-100 text-slate-600 border-slate-200 dark:bg-white/10 dark:text-slate-300 dark:border-white/10";

          return (
            <div key={msg.id} className="flex items-start gap-2.5 group">
              <Avatar
                initials={msg.sender.initials}
                color={msg.sender.avatarColor}
                ringColor={msg.sender.role === "HOST" ? "#f59e0b" : "#94a3b8"}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap mb-1">
                  <span className="text-xs font-bold text-slate-900 dark:text-white truncate max-w-[140px]">
                    {msg.sender.name}
                  </span>
                  {msg.sender.role && msg.sender.role !== "MEMBER" && (
                    <span
                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded border leading-none ${roleBadgeColor}`}
                    >
                      {msg.sender.role}
                    </span>
                  )}
                  <span className="text-[9px] font-mono font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-amber-600 dark:text-amber-300 leading-none">
                    LV.{msg.sender.level}
                  </span>
                  <span className="text-[10px] text-slate-400 ml-auto">
                    {formatTime(msg.timestamp)}
                  </span>
                </div>

                {msg.text && (
                  <p className="inline-block max-w-full rounded-2xl rounded-tl-sm bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-white/10 px-3 py-2 text-xs sm:text-[13px] leading-relaxed text-slate-800 dark:text-slate-100 break-words">
                    {renderMessageWithMentions(msg.text)}
                  </p>
                )}

                {msg.imageUrl && (
                  <button
                    type="button"
                    onClick={() => setLightboxUrl(msg.imageUrl!)}
                    className="block mt-1 rounded-xl overflow-hidden border border-slate-200 dark:border-white/15 max-w-[210px] hover:opacity-95 transition-opacity"
                  >
                    <img
                      src={msg.imageUrl}
                      alt="Shared chat photo"
                      className="w-full max-h-48 object-cover"
                    />
                  </button>
                )}
              </div>
            </div>
          );
        })}
        <div ref={scrollEndRef} />
      </div>

      {/* Bottom Input Bar */}
      <form
        onSubmit={handleSubmit}
        className="p-2.5 sm:p-3 border-t border-slate-200 dark:border-white/10 bg-slate-50/95 dark:bg-[#0B132B]/95 flex items-center gap-1.5 sm:gap-2 shrink-0"
      >
        <button
          type="button"
          onClick={onToggleSpeaker}
          aria-label={voiceMuted ? "Unmute room speaker" : "Mute room speaker"}
          title={voiceMuted ? "Unmute speaker" : "Mute speaker"}
          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 border transition-colors ${
            voiceMuted
              ? "bg-rose-100 border-rose-200 text-rose-500 dark:bg-rose-500/20 dark:border-rose-400/35 dark:text-rose-400"
              : "bg-white dark:bg-white/10 border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-200"
          }`}
        >
          {voiceMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={onToggleMic}
          aria-label={
            micLockedByHost
              ? "Microphone muted by host"
              : micMuted
              ? "Unmute microphone"
              : "Mute microphone"
          }
          title={
            micLockedByHost
              ? "Host has muted your mic"
              : micMuted
              ? "Unmute mic"
              : "Mute mic"
          }
          className={`relative w-9 h-9 rounded-full flex items-center justify-center shrink-0 border transition-colors ${
            micLockedByHost || micMuted
              ? "bg-rose-100 border-rose-200 text-rose-500 dark:bg-rose-500/20 dark:border-rose-400/35 dark:text-rose-400"
              : "bg-sky-100 border-sky-200 text-sky-600 dark:bg-cyan-500/20 dark:border-cyan-400/40 dark:text-cyan-300"
          }`}
        >
          {micLockedByHost || micMuted ? (
            <MicOff className="w-4 h-4" />
          ) : (
            <Mic className="w-4 h-4" />
          )}
          {micLockedByHost && (
            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white border border-white dark:border-[#0B132B] flex items-center justify-center">
              <Lock className="w-2.5 h-2.5" />
            </span>
          )}
        </button>

        <input
          type="text"
          value={draftText}
          disabled={textDisabled}
          onChange={(e) => onDraftChange(e.target.value)}
          placeholder={textDisabled ? "Text chat banned by host" : "Type..."}
          className="flex-1 min-w-0 h-9 px-3.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/15 focus:border-sky-500 focus:outline-none text-sm text-slate-900 dark:text-white placeholder:text-slate-400 disabled:opacity-55 disabled:cursor-not-allowed"
        />

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => {
            if (photoDisabled) {
              onShowToast("Photo chatting is currently disabled by the host.", "warning");
              return;
            }
            fileInputRef.current?.click();
          }}
          aria-label="Send photo"
          title={photoDisabled ? "Photo chat banned by host" : "Attach photo"}
          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 border transition-colors ${
            photoDisabled
              ? "bg-white dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-300 dark:text-slate-600 cursor-not-allowed"
              : "bg-white dark:bg-white/10 border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-200 hover:text-amber-500"
          }`}
        >
          <ImagePlus className="w-4 h-4" />
        </button>

        <button
          type="submit"
          disabled={textDisabled || !draftText.trim()}
          aria-label="Send message"
          className="w-9 h-9 rounded-full bg-gradient-to-r from-blue-600 to-cyan-500 disabled:from-slate-300 disabled:to-slate-300 dark:disabled:from-slate-700 dark:disabled:to-slate-700 text-white disabled:text-slate-500 flex items-center justify-center shrink-0 transition-colors"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>

      {/* Photo Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="Close image preview"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Full preview"
            className="max-w-full max-h-[85vh] rounded-2xl border border-white/10 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </aside>
  );
}
