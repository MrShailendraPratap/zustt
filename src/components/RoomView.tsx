"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Users,
  MoreHorizontal,
  Copy,
  Check,
  Volume2,
  UserPlus,
  Lock,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { realtimeAdapter } from "@/lib/realtime";
import { YouTubePlayer } from "@/components/YouTubePlayer";
import { VoiceStage } from "@/components/VoiceStage";
import { ChatPanel } from "@/components/ChatPanel";
import { PlaylistModal } from "@/components/PlaylistModal";
import { RoomFunctionDrawer } from "@/components/RoomFunctionDrawer";
import { RoomSettingsModal } from "@/components/RoomSettingsModal";
import { VolumeSheet } from "@/components/VolumeSheet";
import { ShareSheet } from "@/components/ShareSheet";
import { ReportModal } from "@/components/ReportModal";
import { PinPromptModal } from "@/components/PinPromptModal";
import type { RoomTheme } from "@/types/room";

const THEME_CLASS: Record<RoomTheme, string> = {
  Brief: "room-theme-brief",
  Midnight: "room-theme-midnight",
  Emerald: "room-theme-emerald",
  Sunset: "room-theme-sunset",
};

export function RoomView() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const roomId = typeof params?.id === "string" ? params.id : "";

  const {
    state,
    hydrated,
    showToast,
    ensureRoomExists,
    visitRoom,
    unlockRoom,
    updateRoomSettings,
    addVideoToQueue,
    removeVideoFromQueue,
    updatePlayback,
    playNextVideo,
    sendMessage,
    takeSeat,
    leaveSeat,
    kickFromSeat,
    toggleSeatMute,
    toggleSeatLock,
    updateAudio,
    dismissBanner,
    toggleColorTheme,
    handleRealtimeEvent,
  } = useApp();

  const [playlistOpen, setPlaylistOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [draftText, setDraftText] = useState("");
  const [copiedId, setCopiedId] = useState(false);

  const room = useMemo(
    () => state.rooms.find((r) => r.id === roomId) ?? null,
    [state.rooms, roomId]
  );

  // Ensure room exists once hydrated and record visit
  useEffect(() => {
    if (!hydrated || !roomId) return;
    if (!state.rooms.some((r) => r.id === roomId)) {
      ensureRoomExists(roomId);
    }
    visitRoom(roomId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, roomId]);

  // Connect modular real-time adapter for cross-tab/live event sync
  useEffect(() => {
    if (!roomId) return;
    realtimeAdapter.connect(roomId);
    const unsubscribe = realtimeAdapter.subscribe(roomId, handleRealtimeEvent);
    return () => {
      unsubscribe();
      realtimeAdapter.disconnect(roomId);
    };
  }, [roomId, handleRealtimeEvent]);

  if (!hydrated || !room) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-sky-50 via-white to-slate-50 dark:from-[#0B132B] dark:via-[#0E1730] dark:to-[#090F22] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3.5">
          <img
            src="/icons/zustt-logo.png"
            alt="Zustt"
            className="w-12 h-12 rounded-xl object-contain animate-pulse shadow-md"
          />
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            Entering room...
          </p>
        </div>
      </div>
    );
  }

  const isHost = room.hostId === state.currentUser.id;
  const needsPin =
    room.settings.hasPassword &&
    !isHost &&
    !state.unlockedRoomIds.includes(room.id);

  const bannerDismissed = state.dismissedBannerRoomIds.includes(room.id);
  const themeClass = THEME_CLASS[room.settings.theme] ?? "room-theme-brief";
  const isDark = state.colorTheme === "dark";

  const handleCopyRoomId = async () => {
    try {
      await navigator.clipboard.writeText(room.id);
      setCopiedId(true);
      showToast(`Copied Video ID: ${room.id}`, "success");
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      showToast(`Video ID: ${room.id}`, "info");
    }
  };

  return (
    <div className={`min-h-screen lg:h-screen lg:overflow-hidden flex flex-col text-slate-900 dark:text-slate-100 transition-colors duration-300 ${themeClass}`}>
      {/* Top Room Header Bar */}
      <header className="sticky top-0 z-40 h-15 sm:h-16 px-3 sm:px-5 bg-white/85 dark:bg-[#0B132B]/85 backdrop-blur-xl border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => router.push("/")}
            aria-label="Back to lobby"
            className="w-9 h-9 rounded-full bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 border border-slate-200 dark:border-white/10 flex items-center justify-center text-slate-700 dark:text-white shrink-0 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <h1 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                {room.settings.title}
              </h1>
              {room.settings.hasPassword && (
                <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              )}
            </div>
            <div className="flex items-center gap-2 mt-0.5">
              <button
                type="button"
                onClick={handleCopyRoomId}
                className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-cyan-400 transition-colors"
              >
                Video ID: {room.id}
                {copiedId ? (
                  <Check className="w-3 h-3 text-emerald-500" />
                ) : (
                  <Copy className="w-2.5 h-2.5" />
                )}
              </button>
              <span className="hidden sm:inline-block px-2 py-0.5 rounded-full bg-sky-100 dark:bg-cyan-500/15 text-blue-700 dark:text-cyan-300 text-[10px] font-bold">
                {room.settings.mode}
              </span>
              <span className="hidden sm:inline-block px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                {room.settings.tag}
              </span>
            </div>
          </div>
        </div>

        {/* Right Header Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <span
            title="Online members"
            className="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-full bg-slate-100 dark:bg-white/10 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-800 dark:text-white tabular-nums"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <Users className="w-3.5 h-3.5 text-slate-500 dark:text-slate-300" />
            {room.viewerCount}
          </span>

          <button
            type="button"
            onClick={toggleColorTheme}
            aria-label="Toggle Light/Dark Theme"
            className="w-9 h-9 rounded-full bg-slate-100 dark:bg-white/10 border border-slate-200 dark:border-white/10 flex items-center justify-center text-base hover:scale-105 active:scale-95 transition"
          >
            <span>{isDark ? "☀️" : "🌙"}</span>
          </button>

          <button
            type="button"
            onClick={() => setShareOpen(true)}
            aria-label="Invite friends"
            className="hidden sm:flex items-center justify-center w-9 h-9 rounded-full bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 transition-colors"
          >
            <UserPlus className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setVolumeOpen(true)}
            aria-label="Volume controls"
            className="hidden sm:flex items-center justify-center w-9 h-9 rounded-full bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 transition-colors"
          >
            <Volume2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open room function drawer"
            className="w-9 h-9 rounded-full bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 border border-slate-200 dark:border-white/10 flex items-center justify-center text-slate-800 dark:text-white transition-colors"
          >
            <MoreHorizontal className="w-4.5 h-4.5" />
          </button>
        </div>
      </header>

      {/* Main Responsive Stage + Side Chat Panel */}
      <main className="flex-1 min-h-0 flex flex-col lg:flex-row lg:overflow-hidden">
        {/* Left: Centered Room Stage (Player + 12-Seat Voice Stage) */}
        <div className="flex-1 min-w-0 lg:overflow-y-auto px-3 sm:px-5 lg:px-6 py-3 sm:py-4">
          <div className="max-w-3xl mx-auto space-y-3.5 sm:space-y-4">
            <YouTubePlayer
              playback={room.playback}
              queue={room.queue}
              volume={state.audio.videoVolume}
              muted={state.audio.videoMuted}
              onOpenQueue={() => setPlaylistOpen(true)}
              onTogglePlay={(isPlaying) =>
                updatePlayback(room.id, {
                  isPlaying,
                  updatedBy: state.currentUser.name,
                })
              }
              onNext={() => playNextVideo(room.id)}
              onOpenVolume={() => setVolumeOpen(true)}
            />

            <VoiceStage
              seats={room.seats}
              currentUserId={state.currentUser.id}
              hostId={room.hostId}
              partnerSeatEnabled={room.settings.partnerSeatEnabled}
              onTakeSeat={(seatIndex) => takeSeat(room.id, seatIndex)}
              onLeaveSeat={() => leaveSeat(room.id)}
              onKickSeat={(seatIndex) => kickFromSeat(room.id, seatIndex)}
              onToggleMuteSeat={(seatIndex) => toggleSeatMute(room.id, seatIndex)}
              onToggleLockSeat={(seatIndex) => toggleSeatLock(room.id, seatIndex)}
              onMentionUser={(name) => {
                setDraftText((prev) =>
                  prev.includes(`@${name}`) ? prev : `${prev}${prev ? " " : ""}@${name} `
                );
              }}
            />
          </div>
        </div>

        {/* Right: Side Chat Panel (Desktop) / Stacked (Mobile) */}
        <div className="w-full lg:w-[370px] xl:w-[400px] shrink-0 px-3 sm:px-5 lg:px-0 pb-4 lg:pb-0 lg:h-full">
          <ChatPanel
            messages={room.messages}
            announcement={room.settings.announcement}
            bannerDismissed={bannerDismissed}
            onDismissBanner={() => dismissBanner(room.id)}
            banTextChatting={room.settings.banTextChatting}
            banPhotoChatting={room.settings.banPhotoChatting}
            isHost={isHost}
            voiceMuted={state.audio.voiceMuted}
            micMuted={state.audio.micMuted}
            draftText={draftText}
            onDraftChange={setDraftText}
            onToggleSpeaker={() => {
              const next = !state.audio.voiceMuted;
              updateAudio({ voiceMuted: next });
              showToast(next ? "Room speaker muted" : "Room speaker unmuted", "info");
            }}
            onToggleMic={() => {
              const next = !state.audio.micMuted;
              updateAudio({ micMuted: next });
              showToast(next ? "Microphone muted" : "Microphone unmuted", "info");
            }}
            onSendMessage={(text, imageUrl) => sendMessage(room.id, text, imageUrl)}
            onShowToast={showToast}
          />
        </div>
      </main>

      {/* Modals & Drawers */}
      <PlaylistModal
        open={playlistOpen}
        onClose={() => setPlaylistOpen(false)}
        queue={room.queue}
        currentVideoId={room.playback.currentVideoId}
        currentUserName={state.currentUser.name}
        currentUserId={state.currentUser.id}
        onAddVideo={(item, playNow) => addVideoToQueue(room.id, item, playNow)}
        onRemoveVideo={(queueItemId) => removeVideoFromQueue(room.id, queueItemId)}
        onPlayVideo={(videoId) => {
          updatePlayback(room.id, {
            currentVideoId: videoId,
            isPlaying: true,
            currentTime: 0,
            updatedBy: state.currentUser.name,
          });
        }}
        onShowToast={showToast}
      />

      <RoomFunctionDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        currentMode={room.settings.mode}
        onSwitchMode={(mode) => {
          updateRoomSettings(room.id, { mode });
          showToast(`Switched room mode to ${mode}`, "success");
        }}
        onInvite={() => setShareOpen(true)}
        onSettings={() => setSettingsOpen(true)}
        onVolume={() => setVolumeOpen(true)}
        onReport={() => setReportOpen(true)}
        onExit={() => router.push("/")}
      />

      <RoomSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={room.settings}
        onSave={(patch) => {
          updateRoomSettings(room.id, patch);
          showToast("Room settings updated", "success");
        }}
      />

      <VolumeSheet
        open={volumeOpen}
        onClose={() => setVolumeOpen(false)}
        audio={state.audio}
        onChange={updateAudio}
      />

      <ShareSheet
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        roomId={room.id}
        roomTitle={room.settings.title}
        onShowToast={showToast}
      />

      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        roomId={room.id}
        onShowToast={showToast}
      />

      <PinPromptModal
        open={needsPin}
        roomTitle={room.settings.title}
        expectedPin={room.settings.pin}
        onClose={() => router.push("/")}
        onUnlock={() => {
          unlockRoom(room.id);
          showToast("Room unlocked!", "success");
        }}
      />
    </div>
  );
}
