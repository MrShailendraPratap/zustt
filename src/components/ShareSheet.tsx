"use client";

import React, { useMemo, useState } from "react";
import {
  X,
  Search,
  Copy,
  Check,
  MessageCircle,
  Share2,
  Send,
  Globe,
  Camera,
} from "lucide-react";
import { INVITE_FRIENDS } from "@/lib/mock-data";
import { Avatar } from "@/components/Avatar";

interface ShareSheetProps {
  open: boolean;
  onClose: () => void;
  roomId: string;
  roomTitle: string;
  onShowToast: (message: string, tone?: "info" | "success" | "warning" | "error") => void;
}

export function ShareSheet({
  open,
  onClose,
  roomId,
  roomTitle,
  onShowToast,
}: ShareSheetProps) {
  const [query, setQuery] = useState("");
  const [invitedIds, setInvitedIds] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  const friends = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return INVITE_FRIENDS;
    return INVITE_FRIENDS.filter(
      (f) => f.name.toLowerCase().includes(q) || f.id.includes(q)
    );
  }, [query]);

  if (!open) return null;

  const getRoomUrl = () => {
    if (typeof window !== "undefined") {
      return `${window.location.origin}/room/${roomId}`;
    }
    return `https://zustt.vercel.app/room/${roomId}`;
  };

  const handleCopyLink = async () => {
    const url = getRoomUrl();
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      onShowToast("Room link copied to clipboard!", "success");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onShowToast(`Link: ${url}`, "info");
    }
  };

  const handleSharePlatform = async (platform: string) => {
    const url = getRoomUrl();
    const text = `Join my watch party "${roomTitle}" (Video ID: ${roomId}) on VelvetSalon!`;
    if (platform === "WhatsApp") {
      window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, "_blank", "noopener,noreferrer");
      return;
    }
    if (platform === "X") {
      window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, "_blank", "noopener,noreferrer");
      return;
    }
    if (platform === "Facebook") {
      window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`, "_blank", "noopener,noreferrer");
      return;
    }
    if (platform === "More" && typeof navigator !== "undefined" && "share" in navigator) {
      try {
        await navigator.share({ title: roomTitle, text, url });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    await handleCopyLink();
    onShowToast(`Copied invite link for ${platform}`, "success");
  };

  const shortcuts = [
    { name: "WhatsApp", icon: <MessageCircle className="w-5 h-5" />, tone: "text-emerald-400 bg-emerald-500/15 border-emerald-500/25" },
    { name: "X", icon: <Send className="w-5 h-5" />, tone: "text-white bg-white/10 border-white/20" },
    { name: "Instagram", icon: <Camera className="w-5 h-5" />, tone: "text-[#e5b869] bg-[#e5b869]/15 border-[#e5b869]/25" },
    { name: "Facebook", icon: <Globe className="w-5 h-5" />, tone: "text-[#00c8ff] bg-[#00c8ff]/15 border-[#00c8ff]/25" },
    { name: "More", icon: <Share2 className="w-5 h-5" />, tone: "text-[#9ca3b5] bg-white/8 border-white/15" },
  ];

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up sm:animate-modal w-full sm:max-w-md max-h-[85vh] rounded-t-3xl sm:rounded-2xl bg-[#171921]/96 backdrop-blur-xl border border-[#2a2e3d] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#242733] flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-base font-bold text-white">Invite Friends</h2>
            <p className="text-xs text-[#9ca3b5] font-mono">Video ID: {roomId}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share sheet"
            className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-[#9ca3b5] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto">
          {/* Copy room link */}
          <div className="flex items-center gap-2 p-2 pl-3.5 rounded-xl bg-[#0d0e12] border border-[#242733]">
            <span className="flex-1 text-xs font-mono text-[#9ca3b5] truncate">
              {`/room/${roomId}`}
            </span>
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#00c8ff] hover:bg-[#24d3ff] text-[#0d0e12] text-xs font-bold shrink-0 transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? "Copied" : "Copy Link"}
            </button>
          </div>

          {/* Search nickname */}
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#687085] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search nickname..."
                className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#0d0e12] border border-[#242733] focus:border-[#00c8ff] focus:outline-none text-sm text-white placeholder:text-[#687085]"
              />
            </div>

            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {friends.map((friend) => {
                const invited = invitedIds.includes(friend.id);
                return (
                  <div
                    key={friend.id}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#0d0e12]/65 border border-[#242733]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar
                        initials={friend.initials}
                        color={friend.avatarColor}
                        ringColor={friend.isOnline ? "#00c8ff" : "#3a4054"}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{friend.name}</p>
                        <p className="text-[11px] text-[#687085]">
                          {friend.isOnline ? "Online now" : "Offline"}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={invited}
                      onClick={() => {
                        setInvitedIds((prev) => [...prev, friend.id]);
                        onShowToast(`Invitation sent to ${friend.name}`, "success");
                      }}
                      className={`h-8 px-3.5 rounded-full text-xs font-semibold transition-colors ${
                        invited
                          ? "bg-[#1e212b] text-[#9ca3b5] cursor-default"
                          : "bg-[#e5b869] hover:bg-[#ecc783] text-[#0d0e12]"
                      }`}
                    >
                      {invited ? "Invited" : "Invite"}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Share shortcuts */}
          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#9ca3b5]">
              Share via
            </p>
            <div className="grid grid-cols-5 gap-2">
              {shortcuts.map((sc) => (
                <button
                  key={sc.name}
                  type="button"
                  onClick={() => handleSharePlatform(sc.name)}
                  className="flex flex-col items-center gap-1.5 group"
                >
                  <span
                    className={`w-11 h-11 rounded-2xl border flex items-center justify-center transition-transform group-hover:-translate-y-0.5 ${sc.tone}`}
                  >
                    {sc.icon}
                  </span>
                  <span className="text-[10px] text-[#9ca3b5] group-hover:text-white truncate max-w-full">
                    {sc.name}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
