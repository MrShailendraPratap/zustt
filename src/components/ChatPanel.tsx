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
  draftText,
  onDraftChange,
  onToggleSpeaker,
  onToggleMic,
  onSendMessage,
  onShowToast,
}: ChatPanelProps) {
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const textDisabled = banTextChatting && !isHost;
  const photoDisabled = banPhotoChatting && !isHost;

  useEffect(() => {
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
        onSendMessage("", reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <aside
      aria-label="Live room chat"
      className="flex flex-col h-full min-h-[380px] lg:min-h-0 rounded-2xl lg:rounded-none bg-[#171921]/88 lg:bg-[#14161e]/92 backdrop-blur-xl border border-[#242733] lg:border-y-0 lg:border-r-0 lg:border-l overflow-hidden"
    >
      {/* Panel Header */}
      <div className="px-4 h-12 border-b border-[#242733] flex items-center justify-between shrink-0">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#9ca3b5]">
          Live Chat
        </span>
        {(banTextChatting || banPhotoChatting) && (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#e5b869]/15 text-[#e5b869]">
            <Lock className="w-2.5 h-2.5" />
            Moderated
          </span>
        )}
      </div>

      {/* Scrollable Feed */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3">
        {/* Dismissible System Welcome Banner */}
        {!bannerDismissed && (
          <div className="relative rounded-xl bg-[#00c8ff]/8 border border-[#00c8ff]/25 p-3 pr-8 text-xs leading-relaxed text-[#cfd6e6]">
            <button
              type="button"
              onClick={onDismissBanner}
              aria-label="Dismiss welcome notice"
              className="absolute top-2.5 right-2.5 text-[#9ca3b5] hover:text-white transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#00c8ff] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-[#00c8ff]">Community Guidelines</p>
                <p className="text-[#9ca3b5]">
                  Welcome to VelvetSalon! Be respectful, keep voice chats friendly, and avoid
                  sharing sensitive personal info. Violations may be reported via the room menu.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Room Announcement */}
        {announcement.trim() && (
          <div className="rounded-xl bg-[#e5b869]/8 border border-[#e5b869]/22 px-3 py-2 flex items-start gap-2 text-xs text-[#e5b869]">
            <Megaphone className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <p className="leading-snug text-[#f2dfb9]">{announcement}</p>
          </div>
        )}

        {/* Messages */}
        {messages.map((msg) => {
          if (msg.type === "system" || !msg.sender) {
            return (
              <div key={msg.id} className="text-center py-1">
                <span className="inline-block px-3 py-1 rounded-full bg-white/5 text-[11px] text-[#9ca3b5]">
                  {msg.text}
                </span>
              </div>
            );
          }

          const roleBadgeColor =
            msg.sender.role === "HOST"
              ? "bg-[#e5b869]/20 text-[#e5b869] border-[#e5b869]/30"
              : msg.sender.role === "MOD"
              ? "bg-[#00c8ff]/18 text-[#00c8ff] border-[#00c8ff]/30"
              : "bg-white/8 text-[#9ca3b5] border-white/10";

          return (
            <div key={msg.id} className="flex items-start gap-2.5 group">
              <Avatar
                initials={msg.sender.initials}
                color={msg.sender.avatarColor}
                ringColor={msg.sender.role === "HOST" ? "#e5b869" : "#2d3242"}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap mb-1">
                  <span className="text-xs font-semibold text-white truncate max-w-[140px]">
                    {msg.sender.name}
                  </span>
                  {msg.sender.role && msg.sender.role !== "MEMBER" && (
                    <span
                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded border leading-none ${roleBadgeColor}`}
                    >
                      {msg.sender.role}
                    </span>
                  )}
                  <span className="text-[9px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[#1e212b] text-[#e5b869] leading-none">
                    LV.{msg.sender.level}
                  </span>
                  <span className="text-[10px] text-[#687085] ml-auto opacity-80">
                    {formatTime(msg.timestamp)}
                  </span>
                </div>

                {msg.text && (
                  <p className="inline-block max-w-full rounded-2xl rounded-tl-sm bg-[#1e212b] border border-[#272b39] px-3 py-2 text-xs sm:text-[13px] leading-relaxed text-[#e9edf5] break-words">
                    {renderMessageWithMentions(msg.text)}
                  </p>
                )}

                {msg.imageUrl && (
                  <button
                    type="button"
                    onClick={() => setLightboxUrl(msg.imageUrl!)}
                    className="block mt-1 rounded-xl overflow-hidden border border-[#2a2e3d] max-w-[210px] hover:opacity-95 transition-opacity"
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
        className="p-2.5 sm:p-3 border-t border-[#242733] bg-[#0f1117]/95 flex items-center gap-1.5 sm:gap-2 shrink-0"
      >
        <button
          type="button"
          onClick={onToggleSpeaker}
          aria-label={voiceMuted ? "Unmute room speaker" : "Mute room speaker"}
          title={voiceMuted ? "Unmute speaker" : "Mute speaker"}
          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 border transition-colors ${
            voiceMuted
              ? "bg-rose-500/15 border-rose-500/35 text-rose-400"
              : "bg-[#171921] border-[#242733] text-[#9ca3b5] hover:text-white"
          }`}
        >
          {voiceMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={onToggleMic}
          aria-label={micMuted ? "Unmute microphone" : "Mute microphone"}
          title={micMuted ? "Unmute mic" : "Mute mic"}
          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 border transition-colors ${
            micMuted
              ? "bg-rose-500/15 border-rose-500/35 text-rose-400"
              : "bg-[#00c8ff]/15 border-[#00c8ff]/40 text-[#00c8ff]"
          }`}
        >
          {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>

        <input
          type="text"
          value={draftText}
          disabled={textDisabled}
          onChange={(e) => onDraftChange(e.target.value)}
          placeholder={textDisabled ? "Text chat banned by host" : "Type..."}
          className="flex-1 min-w-0 h-9 px-3.5 rounded-full bg-[#171921] border border-[#242733] focus:border-[#00c8ff] focus:outline-none text-sm text-white placeholder:text-[#687085] disabled:opacity-55 disabled:cursor-not-allowed"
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
              ? "bg-[#171921] border-[#242733] text-[#687085] opacity-55 cursor-not-allowed"
              : "bg-[#171921] border-[#242733] text-[#9ca3b5] hover:text-[#e5b869]"
          }`}
        >
          <ImagePlus className="w-4 h-4" />
        </button>

        <button
          type="submit"
          disabled={textDisabled || !draftText.trim()}
          aria-label="Send message"
          className="w-9 h-9 rounded-full bg-[#00c8ff] hover:bg-[#22d3ff] disabled:bg-[#242733] text-[#0d0e12] disabled:text-[#687085] flex items-center justify-center shrink-0 transition-colors"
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
