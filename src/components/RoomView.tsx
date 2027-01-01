"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import type { User } from "firebase/auth";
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
  Crown,
  LogOut,
  X,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { realtimeAdapter } from "@/lib/realtime";
import {
  addRoomQueueItem,
  claimRoomSeat,
  deleteRoomCompletely,
  ensureRoomAuthUser,
  getGuestDisplayLabel,
  hostRemoveRoomMember,
  isRoomExpiredAt,
  joinExistingRoom,
  joinPrivateRoomWithPassword,
  leaveRoomMember,
  leaveRoomSeat,
  publishRoomPlayback,
  removeRoomQueueItem,
  reorderRoomQueueItems,
  replaceRoomQueueItems,
  sendRoomChatMessage,
  setRoomSeatHostMuted,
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
  type RoomDirectoryInfo,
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

  const [roomAuthUser, setRoomAuthUser] = useState<User | null>(null);
  const [joinStatus, setJoinStatus] = useState<
    "checking" | "password_required" | "joined" | "error"
  >("checking");
  const [passwordGateInfo, setPasswordGateInfo] = useState<RoomDirectoryInfo | null>(null);
  const [unlockNonce, setUnlockNonce] = useState(0);
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const [pickerTab, setPickerTab] = useState<PickerTab>("search");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [membersPopoverOpen, setMembersPopoverOpen] = useState(false);
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const [endingRoom, setEndingRoom] = useState(false);
  const [draftText, setDraftText] = useState("");
  const [copiedId, setCopiedId] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [localSpeaking, setLocalSpeaking] = useState(false);
  const [speakingPeers, setSpeakingPeers] = useState<Record<string, boolean>>({});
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
  const myHostMutedRef = useRef<boolean>(false);
  const lastRemoteMicMutedRef = useRef<boolean | null>(null);
  const lastRemoteHostMutedRef = useRef<boolean | null>(null);
  const isHostRef = useRef<boolean>(false);
  const voiceMeshRef = useRef<RoomVoiceMesh | null>(null);
  const seatedStateRef = useRef<{
    peerUids: string[];
    mutedPeerUids: string[];
    amISeated: boolean;
  }>({
    peerUids: [],
    mutedPeerUids: [],
    amISeated: false,
  });
  const memberMutedUidsRef = useRef<string[]>([]);
  const seatMutedUidsRef = useRef<string[]>([]);
  const explicitlyLeavingRef = useRef<boolean>(false);
  const joinAttemptIdRef = useRef<number>(0);
  const cleanupTimerRef = useRef<number | null>(null);
  const roomExpiresAtRef = useRef<number | undefined>(undefined);
  const membersPopoverRef = useRef<HTMLDivElement>(null);

  const room = useMemo(
    () => state.rooms.find((r) => r.id === roomId) ?? null,
    [state.rooms, roomId]
  );

  useEffect(() => {
    latestQueueRef.current = room?.queue ?? [];
    latestPlaybackRef.current = room?.playback ?? null;
  }, [room?.queue, room?.playback]);

  useEffect(() => {
    if (!membersPopoverOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (membersPopoverRef.current?.contains(e.target as Node)) return;
      setMembersPopoverOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [membersPopoverOpen]);

  const activeUser = user ?? roomAuthUser;
  const activeSyncKey = activeUser && roomId ? `${activeUser.uid}:${roomId}` : "";
  const syncedWithCloud = Boolean(
    joinStatus === "joined" && activeSyncKey && cloudSyncState.key === activeSyncKey
  );
  const remoteHostId = syncedWithCloud ? cloudSyncState.hostId : "";
  const liveMembers = syncedWithCloud ? cloudSyncState.members : [];

  const guestIdentity = useMemo(
    () => (activeUser && !user ? getGuestDisplayLabel(activeUser.uid) : null),
    [activeUser, user]
  );

  const actorName = user
    ? userProfile?.displayName || user.displayName || state.currentUser.name
    : guestIdentity?.name ?? state.currentUser.name;

  const actorInitials = user
    ? (() => {
        const profileInitial = userProfile?.initial?.trim() ?? "";
        if (profileInitial) return profileInitial.slice(0, 2).toUpperCase();
        const parts = actorName.trim().split(/[\s._-]+/).filter(Boolean);
        if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
        return actorName.trim().slice(0, 2).toUpperCase() || state.currentUser.initials;
      })()
    : guestIdentity?.initials ?? state.currentUser.initials;

  const roomActor = useMemo<RoomActor | null>(() => {
    if (!activeUser) return null;
    return {
      user: activeUser,
      displayName: actorName,
      initials: actorInitials,
      avatarColor: state.currentUser.avatarColor,
      level: state.currentUser.level,
    };
  }, [activeUser, actorName, actorInitials, state.currentUser.avatarColor, state.currentUser.level]);

  const roomActorRef = useRef<RoomActor | null>(roomActor);
  const presenceActorRef = useRef<RoomActor | null>(null);
  useEffect(() => {
    roomActorRef.current = roomActor;
  }, [roomActor]);

  const effectiveUserId = activeUser?.uid || state.currentUser.id;
  const effectiveHostId =
    activeUser && remoteHostId ? remoteHostId : room?.hostId ?? state.currentUser.id;
  const isSyncedRoom = Boolean(activeUser && syncedWithCloud && remoteHostId);
  const isHost =
    activeUser && remoteHostId
      ? activeUser.uid === remoteHostId
      : room
      ? room.hostId === effectiveUserId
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
      if (!activeUser || !roomId) return;
      if (isSyncedRoom && !isHost) return;
      lastPlaybackFpRef.current = buildPlaybackFp(nextPlayback);
      void publishRoomPlayback(roomId, activeUser, actorName, nextPlayback, (msg) =>
        showToast(msg, "warning")
      );
    },
    [activeUser, roomId, actorName, isSyncedRoom, isHost, buildPlaybackFp, showToast]
  );

  // Connect modular real-time adapter for local cross-tab events
  useEffect(() => {
    if (!roomId) return;
    realtimeAdapter.connect(roomId);
    const unsubscribe = realtimeAdapter.subscribe(roomId, handleRealtimeEvent);
    return () => {
      unsubscribe();
      realtimeAdapter.disconnect(roomId);
    };
  }, [roomId, handleRealtimeEvent]);

  // StrictMode-safe Firestore verification, presence, playback, queue, chat, and voice seat listeners
  useEffect(() => {
    if (!hydrated || !roomId) return;

    // Cancel any pending StrictMode unmount cleanup from immediate remount
    if (cleanupTimerRef.current !== null) {
      window.clearTimeout(cleanupTimerRef.current);
      cleanupTimerRef.current = null;
    }

    explicitlyLeavingRef.current = false;
    const attemptId = ++joinAttemptIdRef.current;
    let cancelled = false;
    let joinedSuccessfully = false;
    let activeUid = "";
    let unsubMembers: (() => void) | null = null;
    let unsubPlayback: (() => void) | null = null;
    let unsubQueue: (() => void) | null = null;
    let unsubMessages: (() => void) | null = null;
    let unsubSeats: (() => void) | null = null;

    const cleanupPresenceImmediate = () => {
      if (!joinedSuccessfully || !activeUid || explicitlyLeavingRef.current) return;
      const seatIdx = mySeatIndexRef.current;
      mySeatIndexRef.current = null;
      lastRemoteMicMutedRef.current = null;
      void leaveRoomMember(roomId, activeUid, isHostRef.current, seatIdx);
    };

    const handlePageExit = () => {
      cleanupPresenceImmediate();
    };

    const handleRoomClosedByHost = () => {
      if (cancelled || explicitlyLeavingRef.current) return;
      explicitlyLeavingRef.current = true;
      voiceMeshRef.current?.destroy();
      voiceMeshRef.current = null;
      memberMutedUidsRef.current = [];
      seatMutedUidsRef.current = [];
      seatedStateRef.current = { peerUids: [], mutedPeerUids: [], amISeated: false };
      mySeatIndexRef.current = null;
      showToast("This room has ended", "warning");
      router.replace("/");
    };

    const expiryTimer = window.setInterval(() => {
      if (cancelled || explicitlyLeavingRef.current) return;
      if (isRoomExpiredAt(roomExpiresAtRef.current)) {
        if (isHostRef.current && activeUid) {
          void deleteRoomCompletely(roomId, activeUid, true);
        }
        handleRoomClosedByHost();
      }
    }, 15000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        // Never pause on hidden; gently ensure remote WebRTC audio resumes on return
        voiceMeshRef.current?.resumeRemoteAudio();
      }
    };

    window.addEventListener("beforeunload", handlePageExit);
    window.addEventListener("pagehide", handlePageExit);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    void (async () => {
      const authUser =
        user ??
        (await ensureRoomAuthUser((msg) => {
          if (!cancelled) showToast(msg, "warning");
        }));

      if (cancelled || attemptId !== joinAttemptIdRef.current) return;

      if (!authUser) {
        setJoinStatus("error");
        showToast("Please sign in to join a live room.", "error");
        router.replace("/");
        return;
      }

      setRoomAuthUser(authUser);
      activeUid = authUser.uid;

      const joinRes = await joinExistingRoom(roomId, authUser);
      if (cancelled || attemptId !== joinAttemptIdRef.current) return;

      if (!joinRes.ok) {
        if (joinRes.reason === "password_required") {
          setPasswordGateInfo(joinRes.info);
          setJoinStatus("password_required");
          return;
        }
        setJoinStatus("error");
        const errorMsg =
          joinRes.reason === "not_found" || joinRes.reason === "closed"
            ? "Room not found or has ended"
            : "Could not join room. Please try again.";
        showToast(errorMsg, "error");
        router.replace("/");
        return;
      }

      setPasswordGateInfo(null);
      joinedSuccessfully = true;
      const initialMedia = joinRes.media;
      const amHost = Boolean(initialMedia.hostId && authUser.uid === initialMedia.hostId);
      isHostRef.current = amHost;
      roomExpiresAtRef.current = initialMedia.expiresAt;
      if (isRoomExpiredAt(initialMedia.expiresAt)) {
        if (amHost) {
          void deleteRoomCompletely(roomId, authUser.uid, true);
        }
        handleRoomClosedByHost();
        return;
      }
      const syncKey = `${authUser.uid}:${roomId}`;

      // Keep the browser URL shareable as /?room=<id>
      if (typeof window !== "undefined") {
        const expected = `/?room=${encodeURIComponent(roomId)}`;
        if (`${window.location.pathname}${window.location.search}` !== expected) {
          window.history.replaceState(null, "", expected);
        }
      }

      // Ensure local room state exists ONLY after Firestore confirms it is active
      ensureRoomExists(roomId);
      visitRoom(roomId);
      updateRoomSettings(roomId, {
        title: initialMedia.title,
        mode: initialMedia.mode,
        tag: initialMedia.tag,
        hasPassword: Boolean(initialMedia.isPrivate),
      });

      setCloudSyncState({
        key: syncKey,
        hostId: initialMedia.hostId,
        members: [],
      });

      if (initialMedia.hostId) {
        setRemoteRoomHostId(roomId, initialMedia.hostId);
      }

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

      const fallbackGuest = getGuestDisplayLabel(authUser.uid);
      const actorForPresence: RoomActor = roomActorRef.current?.user.uid === authUser.uid
        ? roomActorRef.current
        : {
            user: authUser,
            displayName: user
              ? userProfile?.displayName || user.displayName || state.currentUser.name
              : fallbackGuest.name,
            initials: user
              ? (() => {
                  const pInit = userProfile?.initial?.trim() ?? "";
                  if (pInit) return pInit.slice(0, 2).toUpperCase();
                  const label = userProfile?.displayName || user.displayName || state.currentUser.name;
                  const parts = label.trim().split(/[\s._-]+/).filter(Boolean);
                  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
                  return label.trim().slice(0, 2).toUpperCase() || state.currentUser.initials;
                })()
              : fallbackGuest.initials,
            avatarColor: state.currentUser.avatarColor,
            level: state.currentUser.level,
          };

      presenceActorRef.current = null;
      await upsertRoomMember(roomId, actorForPresence, amHost);
      presenceActorRef.current = actorForPresence;
      if (cancelled || attemptId !== joinAttemptIdRef.current) return;
      setJoinStatus("joined");

      unsubMembers = subscribeToRoomMembers(roomId, (members) => {
        setCloudSyncState((prev) =>
          prev.key === syncKey ? { ...prev, members } : prev
        );
        memberMutedUidsRef.current = members
          .filter((m) => m.hostMuted)
          .map((m) => m.uid);
        const combinedMuted = Array.from(
          new Set([...memberMutedUidsRef.current, ...seatMutedUidsRef.current])
        );
        seatedStateRef.current = {
          ...seatedStateRef.current,
          mutedPeerUids: combinedMuted,
        };
        voiceMeshRef.current?.setMutedPeerUids(combinedMuted);

        const myMemberDoc = members.find((m) => m.uid === authUser.uid);
        if (myMemberDoc) {
          const memberHostMuted = Boolean(myMemberDoc.hostMuted);
          const prevHostMuted = lastRemoteHostMutedRef.current;
          myHostMutedRef.current = memberHostMuted;
          lastRemoteHostMutedRef.current = memberHostMuted;
          if (memberHostMuted) {
            void voiceMeshRef.current?.setMicMuted(true);
            updateAudio({ micMuted: true });
            setLocalSpeaking(false);
            if (prevHostMuted === false) {
              showToast("Host has muted your mic", "warning");
            }
          } else if (prevHostMuted === true) {
            showToast("Host unlocked your microphone", "info");
          }
        }
      });

      unsubPlayback = subscribeToRoomPlayback(
        roomId,
        (media) => {
          if (media.expiresAt) {
            roomExpiresAtRef.current = media.expiresAt;
            if (isRoomExpiredAt(media.expiresAt)) {
              if (isHostRef.current) {
                void deleteRoomCompletely(roomId, authUser.uid, true);
              }
              handleRoomClosedByHost();
              return;
            }
          }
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
        },
        handleRoomClosedByHost,
        (err) => {
          const code =
            err && typeof err === "object" && "code" in err
              ? String((err as { code?: unknown }).code)
              : "";
          if (code === "permission-denied" && !explicitlyLeavingRef.current && !cancelled) {
            explicitlyLeavingRef.current = true;
            voiceMeshRef.current?.destroy();
            voiceMeshRef.current = null;
            memberMutedUidsRef.current = [];
            seatMutedUidsRef.current = [];
            seatedStateRef.current = { peerUids: [], mutedPeerUids: [], amISeated: false };
            mySeatIndexRef.current = null;
            showToast("You were removed from the room", "warning");
            router.replace("/");
          }
        }
      );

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
        const mine = remoteSeats.find((s) => s.user?.id === authUser.uid);
        mySeatIndexRef.current = mine ? mine.index : null;
        setRemoteRoomSeats(roomId, remoteSeats);
        const peerUids = remoteSeats
          .filter((s) => s.status === "occupied" && s.user?.id)
          .map((s) => s.user!.id);
        seatMutedUidsRef.current = remoteSeats
          .filter((s) => s.status === "occupied" && s.user?.id && (s.hostMuted || s.isMuted))
          .map((s) => s.user!.id);
        const combinedMuted = Array.from(
          new Set([...memberMutedUidsRef.current, ...seatMutedUidsRef.current])
        );
        seatedStateRef.current = {
          peerUids,
          mutedPeerUids: combinedMuted,
          amISeated: Boolean(mine),
        };
        voiceMeshRef.current?.setMutedPeerUids(combinedMuted);
        voiceMeshRef.current?.syncSeatedPeers(peerUids, Boolean(mine));

        const remoteHostMuted = mine ? Boolean(mine.hostMuted) : myHostMutedRef.current;
        if (mine) {
          const prevHostMuted = lastRemoteHostMutedRef.current;
          myHostMutedRef.current = remoteHostMuted;
          lastRemoteHostMutedRef.current = remoteHostMuted;
          if (remoteHostMuted) {
            void voiceMeshRef.current?.setMicMuted(true);
            updateAudio({ micMuted: true });
            setLocalSpeaking(false);
            if (prevHostMuted === false) {
              showToast("Host has muted your mic", "warning");
            }
          }
        }

        const remoteMuted = mine ? Boolean(mine.isMuted) : null;
        const prevRemoteMuted = lastRemoteMicMutedRef.current;
        lastRemoteMicMutedRef.current = remoteMuted;

        if (!remoteHostMuted && remoteMuted === true && prevRemoteMuted !== true) {
          void voiceMeshRef.current?.setMicMuted(true);
          updateAudio({ micMuted: true });
          setLocalSpeaking(false);
        }
      });
    })();

    return () => {
      cancelled = true;
      window.clearInterval(expiryTimer);
      window.removeEventListener("beforeunload", handlePageExit);
      window.removeEventListener("pagehide", handlePageExit);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      unsubMembers?.();
      unsubPlayback?.();
      unsubQueue?.();
      unsubMessages?.();
      unsubSeats?.();
      if (joinedSuccessfully && activeUid && !explicitlyLeavingRef.current) {
        const seatIdx = mySeatIndexRef.current;
        const uidSnapshot = activeUid;
        const hostSnapshot = isHostRef.current;
        // Debounce presence removal slightly so React StrictMode double-mounts don't drop presence
        cleanupTimerRef.current = window.setTimeout(() => {
          cleanupTimerRef.current = null;
          if (explicitlyLeavingRef.current) return;
          mySeatIndexRef.current = null;
          myHostMutedRef.current = false;
          lastRemoteMicMutedRef.current = null;
          lastRemoteHostMutedRef.current = null;
          void leaveRoomMember(roomId, uidSnapshot, hostSnapshot, seatIdx);
        }, 150);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, roomId, user?.uid, unlockNonce]);

  // WebRTC peer-to-peer audio mesh lifecycle (persists across StrictMode & only mounts after room unlock/join)
  const activeUid = activeUser?.uid ?? "";
  useEffect(() => {
    if (!hydrated || !roomId || !activeUid || joinStatus !== "joined") return;

    const mesh = new RoomVoiceMesh({
      roomId,
      myUid: activeUid,
      onSpeakingChange: (speaking) => {
        setLocalSpeaking(speaking);
        if (mySeatIndexRef.current !== null && !myHostMutedRef.current) {
          void updateRoomSeatSpeaking(roomId, mySeatIndexRef.current, speaking);
        }
      },
      onRemoteSpeakingChange: (peerUid, speaking) => {
        setSpeakingPeers((prev) => {
          if (Boolean(prev[peerUid]) === speaking) return prev;
          return { ...prev, [peerUid]: speaking };
        });
      },
      onError: (msg) => {
        showToast(msg, "warning");
      },
    });
    mesh.setSpeaker(state.audio.voiceMuted, state.audio.voiceVolume);
    mesh.setMutedPeerUids(seatedStateRef.current.mutedPeerUids);
    mesh.start();
    voiceMeshRef.current = mesh;

    // Immediately re-sync peers if seats snapshot arrived before mesh mounted
    if (seatedStateRef.current.amISeated || seatedStateRef.current.peerUids.length > 0) {
      mesh.setMutedPeerUids(seatedStateRef.current.mutedPeerUids);
      mesh.syncSeatedPeers(
        seatedStateRef.current.peerUids,
        seatedStateRef.current.amISeated
      );
    }

    return () => {
      mesh.destroy();
      setLocalSpeaking(false);
      setSpeakingPeers({});
      if (voiceMeshRef.current === mesh) {
        voiceMeshRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, roomId, activeUid, joinStatus, showToast]);

  // Mirror local speaker mute/volume into WebRTC remote audio elements
  useEffect(() => {
    voiceMeshRef.current?.setSpeaker(state.audio.voiceMuted, state.audio.voiceVolume);
  }, [state.audio.voiceMuted, state.audio.voiceVolume]);

  if (joinStatus === "password_required" && passwordGateInfo) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-sky-50 via-white to-slate-50 dark:from-[#0B132B] dark:via-[#0E1730] dark:to-[#090F22] flex items-center justify-center p-6">
        <PinPromptModal
          open
          roomTitle={passwordGateInfo.title}
          onClose={() => router.replace("/")}
          onVerifyPassword={async (password) => {
            const authUser =
              activeUser ??
              (await ensureRoomAuthUser((msg) => showToast(msg, "warning")));
            if (!authUser) return false;
            const res = await joinPrivateRoomWithPassword(
              passwordGateInfo.roomId,
              authUser,
              password
            );
            if (res.ok) return true;
            if (res.reason === "not_found" || res.reason === "closed") {
              showToast("Room not found or has ended", "error");
              router.replace("/");
            }
            return false;
          }}
          onUnlock={() => {
            unlockRoom(passwordGateInfo.roomId);
            setPasswordGateInfo(null);
            setJoinStatus("checking");
            setUnlockNonce((n) => n + 1);
          }}
        />
      </div>
    );
  }

  if (!hydrated || joinStatus !== "joined" || !room) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-sky-50 via-white to-slate-50 dark:from-[#0B132B] dark:via-[#0E1730] dark:to-[#090F22] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3.5">
          <img
            src="/icons/zustt-logo.png"
            alt="Zustt"
            className="w-12 h-12 rounded-xl object-contain animate-pulse shadow-md"
          />
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            {joinStatus === "error" ? "Returning to lobby..." : "Entering room..."}
          </p>
        </div>
      </div>
    );
  }

  const bannerDismissed = state.dismissedBannerRoomIds.includes(room.id);
  const themeClass = THEME_CLASS[room.settings.theme] ?? "room-theme-brief";
  const isDark = state.colorTheme === "dark";
  const displayedMemberCount =
    syncedWithCloud && liveMembers.length > 0 ? liveMembers.length : 1;

  const guardHostAction = (): boolean => {
    if (isSyncedRoom && !isHost) {
      showToast("Only the room host can control synced playback.", "warning");
      return false;
    }
    return true;
  };

  const handleRequestExit = () => {
    if (isHost) {
      setConfirmEndOpen(true);
      return;
    }
    explicitlyLeavingRef.current = true;
    const seatIdx = mySeatIndexRef.current;
    mySeatIndexRef.current = null;
    memberMutedUidsRef.current = [];
            seatMutedUidsRef.current = [];
            seatedStateRef.current = { peerUids: [], mutedPeerUids: [], amISeated: false };
    voiceMeshRef.current?.destroy();
    voiceMeshRef.current = null;
    if (activeUser) {
      void leaveRoomMember(room.id, activeUser.uid, false, seatIdx);
    }
    router.push("/");
  };

  const handleConfirmEndRoom = async () => {
    if (endingRoom) return;
    setEndingRoom(true);
    explicitlyLeavingRef.current = true;
    memberMutedUidsRef.current = [];
    seatMutedUidsRef.current = [];
    seatedStateRef.current = { peerUids: [], mutedPeerUids: [], amISeated: false };
    mySeatIndexRef.current = null;
    voiceMeshRef.current?.destroy();
    voiceMeshRef.current = null;
    if (activeUser) {
      await deleteRoomCompletely(room.id, activeUser.uid, false, room.seats);
    }
    setEndingRoom(false);
    setConfirmEndOpen(false);
    showToast("This room has ended", "info");
    router.push("/");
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
    const shareUrl = `${window.location.origin}/?room=${room.id}`;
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
    showToast(
      `Quality set to ${quality === "default" ? "Auto" : quality.replace("hd", "")} (your device)`,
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
    if (activeUser) {
      lastQueueFpRef.current = buildQueueFp(nextQueue);
      void addRoomQueueItem(room.id, activeUser, actorName, item, position, (msg) =>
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
    if (activeUser) {
      lastQueueFpRef.current = buildQueueFp(nextQueue);
      void replaceRoomQueueItems(
        room.id,
        activeUser,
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
    if (activeUser) {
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
    if (activeUser) {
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
    if (!next) voiceMeshRef.current?.resumeRemoteAudio();
    showToast(next ? "Room speaker muted" : "Room speaker unmuted", "info");
  };

  const handleToggleMic = async () => {
    if (myHostMutedRef.current) {
      showToast("Host has muted your mic", "warning");
      return;
    }
    const nextMuted = !state.audio.micMuted;
    if (voiceMeshRef.current) {
      const ok = await voiceMeshRef.current.setMicMuted(nextMuted);
      if (!ok) {
        updateAudio({ micMuted: true });
        if (mySeatIndexRef.current !== null && activeUser) {
          void updateRoomSeatMic(room.id, mySeatIndexRef.current, true);
        }
        return;
      }
    }
    updateAudio({ micMuted: nextMuted });
    if (mySeatIndexRef.current !== null && activeUser) {
      void updateRoomSeatMic(room.id, mySeatIndexRef.current, nextMuted);
    }
    showToast(nextMuted ? "Microphone muted" : "Microphone unmuted", "info");
  };

  const handleTakeSeat = (seatIndex: number) => {
    voiceMeshRef.current?.resumeRemoteAudio();
    const actor = presenceActorRef.current ?? roomActor;
    if (activeUser && actor) {
      const preserveHostMuted = Boolean(myHostMutedRef.current);
      void claimRoomSeat(
        room.id,
        seatIndex,
        actor,
        isHost,
        preserveHostMuted,
        mySeatIndexRef.current,
        (msg) => showToast(msg, "warning"),
        preserveHostMuted
      ).then(async (ok) => {
        if (!ok) return;
        mySeatIndexRef.current = seatIndex;
        showToast(`Joined Voice Seat #${seatIndex + 1}`, "success");
        if (preserveHostMuted) {
          updateAudio({ micMuted: true });
          void voiceMeshRef.current?.setMicMuted(true);
          return;
        }
        // Request microphone immediately when joining a seat
        if (voiceMeshRef.current) {
          const micOk = await voiceMeshRef.current.setMicMuted(false);
          if (!micOk) {
            updateAudio({ micMuted: true });
            void updateRoomSeatMic(room.id, seatIndex, true);
          } else {
            updateAudio({ micMuted: false });
          }
        }
      });
      return;
    }
    takeSeat(room.id, seatIndex);
  };

  const handleLeaveSeat = () => {
    if (activeUser) {
      if (mySeatIndexRef.current !== null) {
        void leaveRoomSeat(room.id, mySeatIndexRef.current, activeUser.uid);
        mySeatIndexRef.current = null;
        void voiceMeshRef.current?.setMicMuted(true);
        updateAudio({ micMuted: true });
        setLocalSpeaking(false);
        showToast("Left voice seat", "info");
      }
      return;
    }
    leaveSeat(room.id);
  };

  const handleKickSeat = (seatIndex: number) => {
    if (activeUser) {
      const seat = room.seats[seatIndex];
      void leaveRoomSeat(room.id, seatIndex, seat?.user?.id);
      showToast(`Removed user from Seat #${seatIndex + 1}`, "warning");
      return;
    }
    kickFromSeat(room.id, seatIndex);
  };

  const handleToggleMuteSeat = (seatIndex: number) => {
    if (activeUser) {
      const seat = room.seats[seatIndex];
      if (!seat || seat.status !== "occupied" || !seat.user) return;
      const isSelf = seat.user.id === activeUser.uid;
      if (!isSelf) {
        if (!isHost) return;
        const nextHostMuted = !seat.hostMuted;
        void setRoomSeatHostMuted(room.id, seatIndex, seat.user.id, nextHostMuted);
        showToast(
          nextHostMuted
            ? `Muted ${seat.user.name}'s mic`
            : `Allowed ${seat.user.name} to use mic`,
          "info"
        );
        return;
      }
      if (seat.hostMuted || myHostMutedRef.current) {
        showToast("Host has muted your mic", "warning");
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
    if (activeUser) {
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
    const actor = presenceActorRef.current ?? roomActor;
    if (activeUser && actor) {
      void sendRoomChatMessage(room.id, actor, isHost, text, imageUrl, (msg) =>
        showToast(msg, "warning")
      );
      return;
    }
    sendMessage(room.id, text, imageUrl);
  };

  const mySeat = room.seats.find((s) => s.user?.id === effectiveUserId) ?? null;
  const myMember = liveMembers.find((m) => m.uid === effectiveUserId) ?? null;
  const myHostMuted = Boolean(mySeat?.hostMuted || myMember?.hostMuted);
  const mergedSeats = room.seats.map((seat) => {
    if (seat.status !== "occupied" || !seat.user) return seat;
    if (seat.isMuted || seat.hostMuted) {
      return { ...seat, isSpeaking: false };
    }
    const uid = seat.user.id;
    const instantSpeaking =
      uid === effectiveUserId ? localSpeaking : Boolean(speakingPeers[uid]);
    return instantSpeaking || seat.isSpeaking
      ? { ...seat, isSpeaking: true }
      : seat;
  });

  return (
    <div className={`min-h-screen md:h-screen md:overflow-hidden flex flex-col text-slate-900 dark:text-slate-100 transition-colors duration-300 ${themeClass}`}>
      {/* Top Room Header Bar */}
      <header className="sticky top-0 z-40 h-15 sm:h-16 px-3 sm:px-5 bg-white/85 dark:bg-[#0B132B]/85 backdrop-blur-xl border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={handleRequestExit}
            aria-label={isHost ? "End room" : "Leave room"}
            title={isHost ? "End Room" : "Leave Room"}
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
          <div className="relative" ref={membersPopoverRef}>
            <button
              type="button"
              onClick={() => setMembersPopoverOpen((prev) => !prev)}
              title="View online members"
              className="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-full bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-800 dark:text-white tabular-nums transition-colors"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <Users className="w-3.5 h-3.5 text-slate-500 dark:text-slate-300" />
              {displayedMemberCount}
            </button>

            {membersPopoverOpen && (
              <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 shadow-2xl p-3 z-50">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100 dark:border-white/10">
                  <span className="text-xs font-bold text-slate-800 dark:text-white">
                    Online ({displayedMemberCount})
                  </span>
                  <button
                    type="button"
                    onClick={() => setMembersPopoverOpen(false)}
                    aria-label="Close members list"
                    className="w-5 h-5 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center text-slate-500"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
                <ul className="max-h-56 overflow-y-auto space-y-2">
                  {liveMembers.length === 0 ? (
                    <li className="text-xs text-slate-500 dark:text-slate-400 py-2 text-center">
                      Syncing members...
                    </li>
                  ) : (
                    liveMembers.map((m) => (
                      <li key={m.uid} className="flex items-center gap-2.5">
                        <span
                          className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                          style={{ backgroundColor: m.avatarColor }}
                        >
                          {m.initial}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                            {m.displayName}
                            {m.uid === activeUid ? " (You)" : ""}
                          </p>
                        </div>
                        {(m.isHost || m.uid === effectiveHostId) ? (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 shrink-0">
                            <Crown className="w-2.5 h-2.5" />
                            HOST
                          </span>
                        ) : isHost && m.uid !== activeUid ? (
                          <button
                            type="button"
                            onClick={() => {
                              void hostRemoveRoomMember(
                                room.id,
                                m.uid,
                                m.seatIndex >= 0 ? m.seatIndex : null
                              ).then((ok) => {
                                if (ok) {
                                  showToast(`Removed ${m.displayName} from room`, "info");
                                }
                              });
                            }}
                            title={`Remove ${m.displayName}`}
                            aria-label={`Remove ${m.displayName}`}
                            className="w-6 h-6 rounded-full hover:bg-rose-500/15 text-slate-400 hover:text-rose-500 flex items-center justify-center shrink-0 transition-colors"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        ) : null}
                      </li>
                    ))
                  )}
                </ul>
              </div>
            )}
          </div>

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
              roomTitle={room.settings.title}
              volume={state.audio.videoVolume}
              muted={state.audio.videoMuted}
              voiceVolume={state.audio.voiceVolume}
              voiceMuted={state.audio.voiceMuted}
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
              onVideoVolumeChange={(val) =>
                updateAudio({ videoVolume: val, videoMuted: val === 0 })
              }
              onVideoMuteToggle={() =>
                updateAudio({ videoMuted: !state.audio.videoMuted })
              }
              onVoiceVolumeChange={(val) =>
                updateAudio({ voiceVolume: val, voiceMuted: val === 0 })
              }
              onVoiceMuteToggle={() =>
                updateAudio({ voiceMuted: !state.audio.voiceMuted })
              }
            />

            <VoiceStage
              seats={mergedSeats}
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
        <div className="w-full md:w-[300px] lg:w-[360px] xl:w-[400px] shrink-0 px-3 sm:px-5 md:px-0 pb-4 md:pb-0 md:h-full md:min-h-0">
          <ChatPanel
            messages={room.messages}
            announcement={room.settings.announcement}
            bannerDismissed={bannerDismissed}
            onDismissBanner={() => dismissBanner(room.id)}
            banTextChatting={room.settings.banTextChatting}
            banPhotoChatting={room.settings.banPhotoChatting}
            isHost={isHost}
            voiceMuted={state.audio.voiceMuted}
            micMuted={state.audio.micMuted || myHostMuted}
            micLockedByHost={myHostMuted}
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
        isHost={isHost}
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
        onExit={handleRequestExit}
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

      {/* Host End Room Confirmation Modal */}
      {confirmEndOpen && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm"
          onClick={() => !endingRoom && setConfirmEndOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="End room confirmation"
            className="animate-modal w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 shadow-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
                <LogOut className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  End room for everyone?
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  All members and voice seats will be disconnected.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={endingRoom}
                onClick={() => setConfirmEndOpen(false)}
                className="flex-1 h-10 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={endingRoom}
                onClick={() => void handleConfirmEndRoom()}
                className="flex-1 h-10 rounded-2xl bg-rose-500 hover:bg-rose-600 disabled:opacity-60 text-xs font-bold text-white shadow-md transition-colors"
              >
                {endingRoom ? "Ending..." : "End Room"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
