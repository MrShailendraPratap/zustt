"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  Link2,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { realtimeAdapter } from "@/lib/realtime";
import {
  addRoomQueueItem,
  claimRoomSeat,
  ensureRoomJoined,
  leaveRoomMember,
  leaveRoomSeat,
  publishRoomPlayback,
  removeRoomQueueItem,
  reorderRoomQueueItems,
  replaceRoomQueueItems,
  sendRoomChatMessage,
  setRoomSeatLocked,
  subscribeToRoomMembers,
  subscribeToRoomMessages,
  subscribeToRoomPlayback,
  subscribeToRoomQueue,
  subscribeToRoomSeats,
  updateRoomSeatMic,
  updateRoomSeatSpeaking,
  upsertRoomMember,
  type RoomActor,
  type RoomMemberPresence,
} from "@/lib/room-sync";
import { RoomVoiceMesh } from "@/lib/webrtc-voice";
import { YouTubePlayer } from "@/components/YouTubePlayer";
import { VoiceStage } from "@/components/VoiceStage";
import { ChatPanel } from "@/components/ChatPanel";
import { PlaylistModal, type PickerTab } from "@/components/PlaylistModal";
import { RoomFunctionDrawer } from "@/components/RoomFunctionDrawer";
import { RoomSettingsModal } from "@/components/RoomSettingsModal";
import { VolumeSheet } from "@/components/VolumeSheet";
import { ShareSheet } from "@/components/ShareSheet";
import { ReportModal } from "@/components/ReportModal";
import { PinPromptModal } from "@/components/PinPromptModal";
import type { PlaybackQuality, PlaybackState, RoomTheme, VideoItem } from "@/types/room";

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
    reorderQueue,
    loadPlaylist,
    updatePlayback,
    playNextVideo,
    playPreviousVideo,
    applyRemoteRoomMedia,
    setRemoteRoomHostId,
    setRemoteRoomMessages,
    setRemoteRoomSeats,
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

  const { user, userProfile } = useAuth();

  const [playlistOpen, setPlaylistOpen] = useState(false);
  const [pickerTab, setPickerTab] = useState<PickerTab>("search");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [draftText, setDraftText] = useState("");
  const [copiedId, setCopiedId] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [cloudSyncState, setCloudSyncState] = useState<{
    key: string;
    hostId: string;
    members: RoomMemberPresence[];
  }>({ key: "", hostId: "", members: [] });

  const lastPlaybackFpRef = useRef<string>("");
  const lastQueueFpRef = useRef<string>("");
  const latestQueueRef = useRef<VideoItem[]>([]);
  const latestPlaybackRef = useRef<PlaybackState | null>(null);
  const mySeatIndexRef = useRef<number | null>(null);
  const lastRemoteMicMutedRef = useRef<boolean | null>(null);
  const isHostRef = useRef<boolean>(false);
  const voiceMeshRef = useRef<RoomVoiceMesh | null>(null);

  const room = useMemo(
    () => state.rooms.find((r) => r.id === roomId) ?? null,
    [state.rooms, roomId]
  );

  useEffect(() => {
    latestQueueRef.current = room?.queue ?? [];
    latestPlaybackRef.current = room?.playback ?? null;
  }, [room?.queue, room?.playback]);

  const activeSyncKey = user && roomId ? `${user.uid}:${roomId}` : "";
  const syncedWithCloud = Boolean(activeSyncKey && cloudSyncState.key === activeSyncKey);
  const remoteHostId = syncedWithCloud ? cloudSyncState.hostId : "";
  const liveMembers = syncedWithCloud ? cloudSyncState.members : [];

  const actorName =
    userProfile?.displayName || user?.displayName || state.currentUser.name;

  const profileInitial = userProfile?.initial?.trim() ?? "";
  const actorInitials = profileInitial
    ? profileInitial.slice(0, 2).toUpperCase()
    : (() => {
        const parts = actorName.trim().split(/[\s._-]+/).filter(Boolean);
        if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
        return actorName.trim().slice(0, 2).toUpperCase() || state.currentUser.initials;
      })();

  const roomActor = useMemo<RoomActor | null>(() => {
    if (!user) return null;
    return {
      user,
      displayName: actorName,
      initials: actorInitials,
      avatarColor: state.currentUser.avatarColor,
      level: state.currentUser.level,
    };
  }, [user, actorName, actorInitials, state.currentUser.avatarColor, state.currentUser.level]);

  const effectiveUserId = user?.uid || state.currentUser.id;
  const effectiveHostId =
    user && remoteHostId ? remoteHostId : room?.hostId ?? state.currentUser.id;
  const isSyncedRoom = Boolean(user && syncedWithCloud && remoteHostId);
  const isHost = user && remoteHostId
    ? user.uid === remoteHostId
    : room
    ? room.hostId === state.currentUser.id
    : false;

  useEffect(() => {
    isHostRef.current = isHost;
  }, [isHost]);

  const buildPlaybackFp = useCallback(
    (playback: PlaybackState) =>
      JSON.stringify({
        videoId: playback.currentVideoId ?? "",
        playlistId: playback.playlistId ?? "",
        playlistTitle: playback.playlistTitle ?? "",
        playlistIndex: playback.playlistIndex ?? 0,
        isPlaying: Boolean(playback.isPlaying),
        quality: playback.quality ?? "default",
        timeBucket: Math.floor(playback.currentTime || 0),
      }),
    []
  );

  const buildQueueFp = useCallback(
    (queue: VideoItem[]) => queue.map((v) => v.queueItemId).join("|"),
    []
  );

  const syncPlaybackToCloud = useCallback(
    (nextPlayback: PlaybackState) => {
      if (!user || !roomId) return;
      if (isSyncedRoom && !isHost) return;
      lastPlaybackFpRef.current = buildPlaybackFp(nextPlayback);
      void publishRoomPlayback(roomId, user, actorName, nextPlayback, (msg) =>
        showToast(msg, "warning")
      );
    },
    [user, roomId, actorName, isSyncedRoom, isHost, buildPlaybackFp, showToast]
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

  // Connect modular real-time adapter for local cross-tab events (guest fallback)
  useEffect(() => {
    if (!roomId) return;
    realtimeAdapter.connect(roomId);
    const unsubscribe = realtimeAdapter.subscribe(roomId, handleRealtimeEvent);
    return () => {
      unsubscribe();
      realtimeAdapter.disconnect(roomId);
    };
  }, [roomId, handleRealtimeEvent]);

  // Real-time Firestore room sync: membership, playback, queue, chat, and voice seats
  useEffect(() => {
    if (!hydrated || !roomId || !user || !roomActor) return;

    const syncKey = `${user.uid}:${roomId}`;
    let cancelled = false;
    let joinedSuccessfully = false;
    let unsubMembers: (() => void) | null = null;
    let unsubPlayback: (() => void) | null = null;
    let unsubQueue: (() => void) | null = null;
    let unsubMessages: (() => void) | null = null;
    let unsubSeats: (() => void) | null = null;

    const cleanupPresence = () => {
      if (!joinedSuccessfully) return;
      const seatIdx = mySeatIndexRef.current;
      mySeatIndexRef.current = null;
      lastRemoteMicMutedRef.current = null;
      void leaveRoomMember(roomId, user.uid, isHostRef.current, seatIdx);
    };

    const handlePageExit = () => {
      cleanupPresence();
    };

    window.addEventListener("beforeunload", handlePageExit);
    window.addEventListener("pagehide", handlePageExit);

    void ensureRoomJoined(roomId, user, actorName, latestPlaybackRef.current ?? undefined).then(
      async ({ joined, hostId, playback: initialMedia }) => {
        if (cancelled || !joined) return;
        joinedSuccessfully = true;
        isHostRef.current = hostId ? user.uid === hostId : false;

        setCloudSyncState({ key: syncKey, hostId, members: [] });
        if (hostId) {
          setRemoteRoomHostId(roomId, hostId);
        }

        if (initialMedia) {
          const initialPlayback: PlaybackState = {
            currentVideoId: initialMedia.videoId || null,
            playlistId: initialMedia.playlistId || null,
            playlistTitle: initialMedia.playlistTitle || null,
            playlistIndex: initialMedia.playlistIndex,
            isPlaying: initialMedia.isPlaying,
            currentTime: initialMedia.currentTime,
            quality: initialMedia.quality,
            updatedAt: initialMedia.updatedAt,
            updatedBy: initialMedia.updatedBy,
          };
          lastPlaybackFpRef.current = buildPlaybackFp(initialPlayback);
          applyRemoteRoomMedia(roomId, latestQueueRef.current, initialPlayback);
        }

        await upsertRoomMember(roomId, roomActor);
        if (cancelled) return;

        unsubMembers = subscribeToRoomMembers(roomId, (members) => {
          setCloudSyncState((prev) =>
            prev.key === syncKey ? { ...prev, members } : prev
          );
        });

        unsubPlayback = subscribeToRoomPlayback(roomId, (media) => {
          if (media.hostId) {
            setCloudSyncState((prev) =>
              prev.key === syncKey ? { ...prev, hostId: media.hostId } : prev
            );
            setRemoteRoomHostId(roomId, media.hostId);
          }
          const nextPlayback: PlaybackState = {
            currentVideoId: media.videoId || null,
            playlistId: media.playlistId || null,
            playlistTitle: media.playlistTitle || null,
            playlistIndex: media.playlistIndex,
            isPlaying: media.isPlaying,
            currentTime: media.currentTime,
            quality: media.quality,
            updatedAt: media.updatedAt,
            updatedBy: media.updatedBy,
          };
          const fp = buildPlaybackFp(nextPlayback);
          if (fp === lastPlaybackFpRef.current) return;
          lastPlaybackFpRef.current = fp;
          applyRemoteRoomMedia(roomId, latestQueueRef.current, nextPlayback);
        });

        unsubQueue = subscribeToRoomQueue(roomId, (remoteQueue) => {
          const fp = buildQueueFp(remoteQueue);
          if (fp === lastQueueFpRef.current) return;
          lastQueueFpRef.current = fp;
          if (!latestPlaybackRef.current) return;
          applyRemoteRoomMedia(roomId, remoteQueue, latestPlaybackRef.current);
        });

        unsubMessages = subscribeToRoomMessages(roomId, (remoteMessages) => {
          setRemoteRoomMessages(roomId, remoteMessages);
        });

        unsubSeats = subscribeToRoomSeats(roomId, (remoteSeats) => {
          const mine = remoteSeats.find((s) => s.user?.id === user.uid);
          mySeatIndexRef.current = mine ? mine.index : null;
          setRemoteRoomSeats(roomId, remoteSeats);
          const peerUids = remoteSeats
            .filter((s) => s.status === "occupied" && s.user?.id)
            .map((s) => s.user!.id);
          voiceMeshRef.current?.syncSeatedPeers(peerUids, Boolean(mine));
          const remoteMuted = mine ? Boolean(mine.isMuted) : null;
          const prevRemoteMuted = lastRemoteMicMutedRef.current;
          lastRemoteMicMutedRef.current = remoteMuted;
          if (remoteMuted === true && prevRemoteMuted !== true) {
            void voiceMeshRef.current?.setMicMuted(true);
            updateAudio({ micMuted: true });
          }
        });
      }
    );

    return () => {
      cancelled = true;
      window.removeEventListener("beforeunload", handlePageExit);
      window.removeEventListener("pagehide", handlePageExit);
      unsubMembers?.();
      unsubPlayback?.();
      unsubQueue?.();
      unsubMessages?.();
      unsubSeats?.();
      cleanupPresence();
    };
  }, [
    hydrated,
    roomId,
    user,
    roomActor,
    actorName,
    buildPlaybackFp,
    buildQueueFp,
    applyRemoteRoomMedia,
    setRemoteRoomHostId,
    setRemoteRoomMessages,
    setRemoteRoomSeats,
    updateAudio,
  ]);

  // WebRTC peer-to-peer audio mesh lifecycle
  useEffect(() => {
    if (!hydrated || !roomId || !user) return;

    const mesh = new RoomVoiceMesh({
      roomId,
      myUid: user.uid,
      onSpeakingChange: (speaking) => {
        if (mySeatIndexRef.current !== null) {
          void updateRoomSeatSpeaking(roomId, mySeatIndexRef.current, speaking);
        }
      },
      onError: (msg) => {
        showToast(msg, "warning");
      },
    });
    mesh.setSpeaker(state.audio.voiceMuted, state.audio.voiceVolume);
    mesh.start();
    voiceMeshRef.current = mesh;

    return () => {
      mesh.destroy();
      if (voiceMeshRef.current === mesh) {
        voiceMeshRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, roomId, user?.uid, showToast]);

  // Mirror local speaker mute/volume into WebRTC remote audio elements
  useEffect(() => {
    voiceMeshRef.current?.setSpeaker(state.audio.voiceMuted, state.audio.voiceVolume);
  }, [state.audio.voiceMuted, state.audio.voiceVolume]);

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

  const needsPin =
    room.settings.hasPassword &&
    !isHost &&
    !state.unlockedRoomIds.includes(room.id);

  const bannerDismissed = state.dismissedBannerRoomIds.includes(room.id);
  const themeClass = THEME_CLASS[room.settings.theme] ?? "room-theme-brief";
  const isDark = state.colorTheme === "dark";
  const displayedMemberCount =
    syncedWithCloud && liveMembers.length > 0 ? liveMembers.length : room.viewerCount;

  const guardHostAction = (): boolean => {
    if (isSyncedRoom && !isHost) {
      showToast("Only the room host can control synced playback.", "warning");
      return false;
    }
    return true;
  };

  const handleCopyRoomId = async () => {
    try {
      await navigator.clipboard.writeText(room.id);
      setCopiedId(true);
      showToast(`Copied Room ID: ${room.id}`, "success");
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      showToast(`Room ID: ${room.id}`, "info");
    }
  };

  const handleCopyLink = async () => {
    const shareUrl = `${window.location.origin}/room/${room.id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      showToast("Copied room invite link!", "success");
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      showToast(shareUrl, "info");
    }
  };

  const openPicker = (tab: PickerTab) => {
    setPickerTab(tab);
    setPlaylistOpen(true);
  };

  const handleTogglePlay = (isPlaying: boolean, currentTime?: number) => {
    if (!guardHostAction()) return;
    const sec =
      typeof currentTime === "number" && Number.isFinite(currentTime)
        ? Math.max(0, currentTime)
        : room.playback.currentTime;
    const nextPlayback: PlaybackState = {
      ...room.playback,
      isPlaying,
      currentTime: sec,
      updatedBy: actorName,
      updatedAt: Date.now(),
    };
    updatePlayback(room.id, { isPlaying, currentTime: sec, updatedBy: actorName });
    syncPlaybackToCloud(nextPlayback);
  };

  const handleSeek = (seconds: number) => {
    if (!guardHostAction()) return;
    const sec = Math.max(0, seconds);
    const nextPlayback: PlaybackState = {
      ...room.playback,
      currentTime: sec,
      updatedBy: actorName,
      updatedAt: Date.now(),
    };
    updatePlayback(room.id, { currentTime: sec, updatedBy: actorName });
    syncPlaybackToCloud(nextPlayback);
  };

  const handleQualityChange = (quality: PlaybackQuality) => {
    if (!guardHostAction()) return;
    const nextPlayback: PlaybackState = {
      ...room.playback,
      quality,
      updatedBy: actorName,
      updatedAt: Date.now(),
    };
    updatePlayback(room.id, { quality, updatedBy: actorName });
    syncPlaybackToCloud(nextPlayback);
    showToast(
      `Playback quality set to ${quality === "default" ? "Auto" : quality.replace("hd", "")}`,
      "info"
    );
  };

  const handleAddVideo = (item: VideoItem, playNow = false): boolean => {
    if (!guardHostAction()) return false;
    const position = room.queue.length;
    const added = addVideoToQueue(room.id, item, playNow);
    if (!added) return false;
    const nextQueue = [...room.queue, item];
    const shouldStart =
      playNow || (!room.playback.currentVideoId && !room.playback.playlistId);
    if (user) {
      lastQueueFpRef.current = buildQueueFp(nextQueue);
      void addRoomQueueItem(room.id, user, actorName, item, position, (msg) =>
        showToast(msg, "warning")
      );
    }
    if (shouldStart) {
      syncPlaybackToCloud({
        currentVideoId: item.id,
        playlistId: null,
        playlistTitle: null,
        playlistIndex: 0,
        isPlaying: true,
        currentTime: 0,
        quality: room.playback.quality ?? "default",
        updatedAt: Date.now(),
        updatedBy: actorName,
      });
    }
    return true;
  };

  const handleLoadPlaylist = (payload: {
    playlistId: string;
    playlistTitle?: string;
    items: VideoItem[];
    initialVideoId?: string | null;
  }) => {
    if (!guardHostAction()) return;
    const nextQueue = payload.items.slice(0, 20);
    const nextPlayback: PlaybackState = {
      currentVideoId: nextQueue[0]?.id ?? payload.initialVideoId ?? null,
      playlistId: payload.playlistId,
      playlistTitle: payload.playlistTitle ?? null,
      playlistIndex: 0,
      isPlaying: true,
      currentTime: 0,
      quality: room.playback.quality ?? "default",
      updatedAt: Date.now(),
      updatedBy: actorName,
    };
    loadPlaylist(room.id, payload);
    if (user) {
      lastQueueFpRef.current = buildQueueFp(nextQueue);
      void replaceRoomQueueItems(
        room.id,
        user,
        actorName,
        room.queue,
        nextQueue,
        (msg) => showToast(msg, "warning")
      );
    }
    syncPlaybackToCloud(nextPlayback);
  };

  const handleRemoveVideo = (queueItemId: string) => {
    if (!guardHostAction()) return;
    const removed = room.queue.find((v) => v.queueItemId === queueItemId);
    const nextQueue = room.queue.filter((v) => v.queueItemId !== queueItemId);
    const removedCurrent =
      removed &&
      room.playback.currentVideoId === removed.id &&
      !nextQueue.some((v) => v.id === removed.id);
    removeVideoFromQueue(room.id, queueItemId);
    if (user) {
      lastQueueFpRef.current = buildQueueFp(nextQueue);
      void removeRoomQueueItem(room.id, queueItemId, (msg) =>
        showToast(msg, "warning")
      );
    }
    if (removedCurrent) {
      syncPlaybackToCloud({
        currentVideoId: nextQueue[0]?.id ?? null,
        playlistId: nextQueue.length > 0 ? room.playback.playlistId ?? null : null,
        playlistTitle: nextQueue.length > 0 ? room.playback.playlistTitle ?? null : null,
        playlistIndex: 0,
        isPlaying: Boolean(nextQueue[0]),
        currentTime: 0,
        quality: room.playback.quality ?? "default",
        updatedAt: Date.now(),
        updatedBy: actorName,
      });
    }
  };

  const handleReorderQueue = (nextQueue: VideoItem[]) => {
    if (!guardHostAction()) return;
    reorderQueue(room.id, nextQueue);
    if (user) {
      lastQueueFpRef.current = buildQueueFp(nextQueue);
      void reorderRoomQueueItems(room.id, nextQueue, (msg) =>
        showToast(msg, "warning")
      );
    }
  };

  const handlePlayVideo = (videoId: string) => {
    if (!guardHostAction()) return;
    const idx = room.queue.findIndex((v) => v.id === videoId);
    const nextPlayback: PlaybackState = {
      ...room.playback,
      currentVideoId: videoId,
      playlistIndex: idx >= 0 ? idx : 0,
      isPlaying: true,
      currentTime: 0,
      updatedAt: Date.now(),
      updatedBy: actorName,
    };
    updatePlayback(room.id, {
      currentVideoId: videoId,
      playlistIndex: idx >= 0 ? idx : 0,
      isPlaying: true,
      currentTime: 0,
      updatedBy: actorName,
    });
    syncPlaybackToCloud(nextPlayback);
  };

  const handlePrevVideo = () => {
    if (!guardHostAction()) return;
    playPreviousVideo(room.id);
    if (room.queue.length > 0) {
      const currentIdx = room.queue.findIndex(
        (v) => v.id === room.playback.currentVideoId
      );
      const prevIdx =
        currentIdx >= 0
          ? (currentIdx - 1 + room.queue.length) % room.queue.length
          : 0;
      const prevVideo = room.queue[prevIdx];
      syncPlaybackToCloud({
        ...room.playback,
        currentVideoId: prevVideo.id,
        playlistIndex: prevIdx,
        isPlaying: true,
        currentTime: 0,
        updatedAt: Date.now(),
        updatedBy: actorName,
      });
    } else if (room.playback.playlistId) {
      syncPlaybackToCloud({
        ...room.playback,
        playlistIndex: Math.max(0, (room.playback.playlistIndex ?? 0) - 1),
        isPlaying: true,
        currentTime: 0,
        updatedAt: Date.now(),
        updatedBy: actorName,
      });
    }
  };

  const handleNextVideo = () => {
    if (!guardHostAction()) return;
    playNextVideo(room.id);
    if (room.queue.length > 0) {
      const currentIdx = room.queue.findIndex(
        (v) => v.id === room.playback.currentVideoId
      );
      const nextIdx = currentIdx >= 0 ? (currentIdx + 1) % room.queue.length : 0;
      const nextVideo = room.queue[nextIdx];
      syncPlaybackToCloud({
        ...room.playback,
        currentVideoId: nextVideo.id,
        playlistIndex: nextIdx,
        isPlaying: true,
        currentTime: 0,
        updatedAt: Date.now(),
        updatedBy: actorName,
      });
    } else if (room.playback.playlistId) {
      syncPlaybackToCloud({
        ...room.playback,
        playlistIndex: (room.playback.playlistIndex ?? 0) + 1,
        isPlaying: true,
        currentTime: 0,
        updatedAt: Date.now(),
        updatedBy: actorName,
      });
    }
  };

  const handleToggleSpeaker = () => {
    const next = !state.audio.voiceMuted;
    updateAudio({ voiceMuted: next });
    voiceMeshRef.current?.setSpeaker(next, state.audio.voiceVolume);
    showToast(next ? "Room speaker muted" : "Room speaker unmuted", "info");
  };

  const handleToggleMic = async () => {
    const nextMuted = !state.audio.micMuted;
    if (voiceMeshRef.current) {
      const ok = await voiceMeshRef.current.setMicMuted(nextMuted);
      if (!ok) {
        updateAudio({ micMuted: true });
        if (mySeatIndexRef.current !== null && user) {
          void updateRoomSeatMic(room.id, mySeatIndexRef.current, true);
        }
        return;
      }
    }
    updateAudio({ micMuted: nextMuted });
    if (mySeatIndexRef.current !== null && user) {
      void updateRoomSeatMic(room.id, mySeatIndexRef.current, nextMuted);
    }
    showToast(nextMuted ? "Microphone muted" : "Microphone unmuted", "info");
  };

  const handleTakeSeat = (seatIndex: number) => {
    if (user && roomActor) {
      void claimRoomSeat(
        room.id,
        seatIndex,
        roomActor,
        isHost,
        state.audio.micMuted,
        mySeatIndexRef.current,
        (msg) => showToast(msg, "warning")
      ).then((ok) => {
        if (ok) {
          mySeatIndexRef.current = seatIndex;
          showToast(`Joined Voice Seat #${seatIndex + 1}`, "success");
        }
      });
      return;
    }
    takeSeat(room.id, seatIndex);
  };

  const handleLeaveSeat = () => {
    if (user) {
      if (mySeatIndexRef.current !== null) {
        void leaveRoomSeat(room.id, mySeatIndexRef.current, user.uid);
        mySeatIndexRef.current = null;
        showToast("Left voice seat", "info");
      }
      return;
    }
    leaveSeat(room.id);
  };

  const handleKickSeat = (seatIndex: number) => {
    if (user) {
      const seat = room.seats[seatIndex];
      void leaveRoomSeat(room.id, seatIndex, seat?.user?.id);
      showToast(`Removed user from Seat #${seatIndex + 1}`, "warning");
      return;
    }
    kickFromSeat(room.id, seatIndex);
  };

  const handleToggleMuteSeat = (seatIndex: number) => {
    if (user) {
      const seat = room.seats[seatIndex];
      if (!seat || seat.status !== "occupied") return;
      const isSelf = seat.user?.id === user.uid;
      if (!isSelf) {
        if (!isHost) return;
        if (seat.isMuted) {
          showToast("Only the seated user can unmute their own microphone.", "info");
          return;
        }
        void updateRoomSeatMic(room.id, seatIndex, true);
        showToast(`Muted ${seat.user?.name ?? "member"}`, "info");
        return;
      }
      const nextMuted = !seat.isMuted;
      void updateRoomSeatMic(room.id, seatIndex, nextMuted);
      updateAudio({ micMuted: nextMuted });
      void voiceMeshRef.current?.setMicMuted(nextMuted);
      return;
    }
    toggleSeatMute(room.id, seatIndex);
  };

  const handleToggleLockSeat = (seatIndex: number) => {
    if (user) {
      const seat = room.seats[seatIndex];
      const nextLocked = seat?.status !== "locked";
      void setRoomSeatLocked(room.id, seatIndex, nextLocked, seat?.user?.id);
      showToast(
        nextLocked ? `Locked Seat #${seatIndex + 1}` : `Unlocked Seat #${seatIndex + 1}`,
        "info"
      );
      return;
    }
    toggleSeatLock(room.id, seatIndex);
  };

  const handleSendMessage = (text: string, imageUrl?: string) => {
    if (user && roomActor) {
      void sendRoomChatMessage(room.id, roomActor, isHost, text, imageUrl, (msg) =>
        showToast(msg, "warning")
      );
      return;
    }
    sendMessage(room.id, text, imageUrl);
  };

  return (
    <div className={`min-h-screen md:h-screen md:overflow-hidden flex flex-col text-slate-900 dark:text-slate-100 transition-colors duration-300 ${themeClass}`}>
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
            <div className="flex items-center gap-1.5 sm:gap-2 mt-0.5">
              <button
                type="button"
                onClick={handleCopyRoomId}
                title="Copy Room ID"
                className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-cyan-400 transition-colors"
              >
                Video ID: {room.id}
                {copiedId ? (
                  <Check className="w-3 h-3 text-emerald-500" />
                ) : (
                  <Copy className="w-2.5 h-2.5" />
                )}
              </button>
              <button
                type="button"
                onClick={handleCopyLink}
                title="Copy shareable room link"
                aria-label="Copy room link"
                className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-white/10 hover:bg-sky-100 dark:hover:bg-cyan-500/20 text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-cyan-300 transition-colors"
              >
                {copiedLink ? (
                  <Check className="w-2.5 h-2.5 text-emerald-500" />
                ) : (
                  <Link2 className="w-2.5 h-2.5" />
                )}
                <span className="hidden sm:inline">Copy Link</span>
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
            {displayedMemberCount}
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
      <main className="flex-1 min-h-0 flex flex-col md:flex-row md:overflow-hidden">
        {/* Left: Centered Room Stage (Player + 12-Seat Voice Stage) */}
        <div className="flex-1 min-w-0 md:overflow-y-auto px-3 sm:px-5 md:px-6 py-3 sm:py-4">
          <div className="max-w-3xl mx-auto space-y-3.5 sm:space-y-4">
            <YouTubePlayer
              playback={room.playback}
              queue={room.queue}
              volume={state.audio.videoVolume}
              muted={state.audio.videoMuted}
              isHost={isHost}
              isSyncedRoom={isSyncedRoom}
              onOpenPicker={() => openPicker("search")}
              onOpenQueue={() => openPicker("queue")}
              onTogglePlay={handleTogglePlay}
              onSeek={handleSeek}
              onQualityChange={handleQualityChange}
              onPrev={handlePrevVideo}
              onNext={handleNextVideo}
              onOpenVolume={() => setVolumeOpen(true)}
            />

            <VoiceStage
              seats={room.seats}
              currentUserId={effectiveUserId}
              hostId={effectiveHostId}
              partnerSeatEnabled={room.settings.partnerSeatEnabled}
              onTakeSeat={handleTakeSeat}
              onLeaveSeat={handleLeaveSeat}
              onKickSeat={handleKickSeat}
              onToggleMuteSeat={handleToggleMuteSeat}
              onToggleLockSeat={handleToggleLockSeat}
              onMentionUser={(name) => {
                setDraftText((prev) =>
                  prev.includes(`@${name}`) ? prev : `${prev}${prev ? " " : ""}@${name} `
                );
              }}
            />
          </div>
        </div>

        {/* Right: Side Chat Panel (Desktop >= 768px) / Stacked (Mobile) */}
        <div className="w-full md:w-[300px] lg:w-[360px] xl:w-[400px] shrink-0 px-3 sm:px-5 md:px-0 pb-4 md:pb-0 md:h-full">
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
            onToggleSpeaker={handleToggleSpeaker}
            onToggleMic={() => void handleToggleMic()}
            onSendMessage={handleSendMessage}
            onShowToast={showToast}
          />
        </div>
      </main>

      {/* Modals & Drawers */}
      <PlaylistModal
        open={playlistOpen}
        initialTab={pickerTab}
        onClose={() => setPlaylistOpen(false)}
        queue={room.queue}
        currentVideoId={room.playback.currentVideoId}
        currentPlaylistId={room.playback.playlistId ?? null}
        currentPlaylistTitle={room.playback.playlistTitle ?? null}
        currentPlaylistIndex={room.playback.playlistIndex ?? 0}
        currentUserName={actorName}
        currentUserId={effectiveUserId}
        isHost={!isSyncedRoom || isHost}
        onAddVideo={handleAddVideo}
        onLoadPlaylist={handleLoadPlaylist}
        onRemoveVideo={handleRemoveVideo}
        onReorderQueue={handleReorderQueue}
        onPlayVideo={handlePlayVideo}
        onPrevVideo={handlePrevVideo}
        onNextVideo={handleNextVideo}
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
        onCopyLink={handleCopyLink}
        onCopyRoomId={handleCopyRoomId}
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
