import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import type { User } from "firebase/auth";
import { getFirebaseDb } from "@/lib/firebase";
import type {
  ChatMessage,
  PlaybackQuality,
  PlaybackState,
  Seat,
  VideoItem,
} from "@/types/room";
import { buildEmptySeats } from "@/lib/mock-data";

export interface SyncedRoomMedia {
  videoId: string;
  playlistId: string;
  playlistTitle: string;
  playlistIndex: number;
  isPlaying: boolean;
  currentTime: number;
  quality: PlaybackQuality;
  updatedBy: string;
  updatedByUid: string;
  updatedAt: number;
  hostId: string;
}

export interface RoomMemberPresence {
  uid: string;
  displayName: string;
  initial: string;
  avatarColor: string;
  seatIndex: number;
  joinedAt: number;
  lastSeen: number;
}

export interface RoomActor {
  user: User;
  displayName: string;
  initials: string;
  avatarColor: string;
  level: number;
}

const ROOM_ID_RE = /^[a-zA-Z0-9_-]{7,32}$/;
const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const PLAYLIST_ID_RE = /^[a-zA-Z0-9_-]{10,64}$/;
const YT_THUMB_RE = /^https:\/\/(i[0-9]?\.ytimg\.com|img\.youtube\.com)\/[a-zA-Z0-9_./?=&-]+$/;
const HTTPS_URL_RE = /^https:\/\/[^\s/]+(\/.*)?$/;
const DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const VALID_QUALITIES: PlaybackQuality[] = [
  "default",
  "hd1080",
  "hd720",
  "large",
  "medium",
  "small",
];

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (
    typeof val === "object" &&
    val !== null &&
    "toMillis" in val &&
    typeof (val as { toMillis: unknown }).toMillis === "function"
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === "number" && Number.isFinite(val)) return val;
  return Date.now();
}

function safeRoomId(roomId: string): string {
  const cleaned = roomId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32);
  return ROOM_ID_RE.test(cleaned) ? cleaned : "";
}

function safeDisplayName(displayName: string, user: User): string {
  const trimmed = String(displayName || user.displayName || "Zustt User").trim();
  return (trimmed || "Zustt User").slice(0, 100);
}

function safeInitials(raw: string, fallbackName: string): string {
  const cleaned = raw.trim().slice(0, 2).toUpperCase();
  if (cleaned) return cleaned;
  return fallbackName.trim().slice(0, 2).toUpperCase() || "ZU";
}

function safeColor(color: string): string {
  return /^#[0-9a-fA-F]{3,8}$/.test(color) ? color : "#0ea5e9";
}

function safeQuality(q: unknown): PlaybackQuality {
  return typeof q === "string" && VALID_QUALITIES.includes(q as PlaybackQuality)
    ? (q as PlaybackQuality)
    : "default";
}

function safeThumbnail(url: unknown): string {
  if (typeof url !== "string") return "";
  const trimmed = url.trim().slice(0, 512);
  return YT_THUMB_RE.test(trimmed) ? trimmed : "";
}

function safeChatImageUrl(url?: string): string {
  if (!url) return "";
  const trimmed = url.trim();
  if (trimmed.length <= 2048 && HTTPS_URL_RE.test(trimmed)) return trimmed;
  if (trimmed.length <= 60000 && DATA_IMAGE_RE.test(trimmed)) return trimmed;
  return "";
}

function safeQueueItemId(raw: string, videoId: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
  return cleaned || `q_${videoId}_${Date.now()}`;
}

function isValidQueueVideo(item: VideoItem): boolean {
  return Boolean(item && typeof item.id === "string" && VIDEO_ID_RE.test(item.id));
}

function mapRoomMedia(raw: Record<string, unknown>): SyncedRoomMedia {
  return {
    videoId: String(raw.videoId ?? ""),
    playlistId: String(raw.playlistId ?? ""),
    playlistTitle: String(raw.playlistTitle ?? ""),
    playlistIndex:
      typeof raw.playlistIndex === "number" && Number.isFinite(raw.playlistIndex)
        ? Math.max(0, Math.round(raw.playlistIndex))
        : 0,
    isPlaying: Boolean(raw.isPlaying),
    currentTime:
      typeof raw.currentTime === "number" && Number.isFinite(raw.currentTime)
        ? Math.max(0, raw.currentTime)
        : 0,
    quality: safeQuality(raw.quality),
    updatedBy: String(raw.updatedBy ?? "Member"),
    updatedByUid: String(raw.updatedByUid ?? ""),
    updatedAt: toMillis(raw.updatedAt),
    hostId: String(raw.hostId ?? ""),
  };
}

/**
 * Ensures the signed-in user is a member of `rooms/{roomId}` and returns
 * the authoritative `hostId` and current room playback snapshot.
 */
export async function ensureRoomJoined(
  roomId: string,
  user: User,
  displayName: string,
  initialPlayback?: PlaybackState
): Promise<{ joined: boolean; hostId: string; playback: SyncedRoomMedia | null }> {
  const cleanId = safeRoomId(roomId);
  if (!cleanId) return { joined: false, hostId: "", playback: null };

  const db = getFirebaseDb();
  const ref = doc(db, "rooms", cleanId);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = mapRoomMedia(snap.data() as Record<string, unknown>);
      return { joined: true, hostId: data.hostId, playback: data };
    }

    const videoId =
      initialPlayback?.currentVideoId && VIDEO_ID_RE.test(initialPlayback.currentVideoId)
        ? initialPlayback.currentVideoId
        : "";
    const playlistId =
      initialPlayback?.playlistId && PLAYLIST_ID_RE.test(initialPlayback.playlistId)
        ? initialPlayback.playlistId
        : "";
    const playlistIndex =
      typeof initialPlayback?.playlistIndex === "number" &&
      Number.isFinite(initialPlayback.playlistIndex)
        ? Math.max(0, Math.min(2000, Math.round(initialPlayback.playlistIndex)))
        : 0;
    const currentTime =
      typeof initialPlayback?.currentTime === "number" &&
      Number.isFinite(initialPlayback.currentTime)
        ? Math.max(0, Math.min(86400, initialPlayback.currentTime))
        : 0;
    const quality = safeQuality(initialPlayback?.quality);
    const updatedBy = safeDisplayName(displayName, user);

    await setDoc(ref, {
      roomId: cleanId,
      hostId: user.uid,
      memberIds: [user.uid],
      videoId,
      playlistId,
      playlistTitle: String(initialPlayback?.playlistTitle ?? "").slice(0, 200),
      playlistIndex,
      isPlaying: Boolean(initialPlayback?.isPlaying),
      currentTime,
      quality,
      updatedBy,
      updatedByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      joined: true,
      hostId: user.uid,
      playback: {
        videoId,
        playlistId,
        playlistTitle: String(initialPlayback?.playlistTitle ?? "").slice(0, 200),
        playlistIndex,
        isPlaying: Boolean(initialPlayback?.isPlaying),
        currentTime,
        quality,
        updatedBy,
        updatedByUid: user.uid,
        updatedAt: Date.now(),
        hostId: user.uid,
      },
    };
  } catch (err) {
    const code =
      err && typeof err === "object" && "code" in err
        ? String((err as { code?: unknown }).code)
        : "";
    if (code === "permission-denied") {
      try {
        await updateDoc(ref, {
          memberIds: arrayUnion(user.uid),
          updatedAt: serverTimestamp(),
        });
        const snap = await getDoc(ref);
        if (snap.exists()) {
          const data = mapRoomMedia(snap.data() as Record<string, unknown>);
          return { joined: true, hostId: data.hostId, playback: data };
        }
        return { joined: true, hostId: "", playback: null };
      } catch (joinErr) {
        console.warn("Unable to join room sync doc:", joinErr);
        return { joined: false, hostId: "", playback: null };
      }
    }
    console.warn("Room sync initialization skipped:", err);
    return { joined: false, hostId: "", playback: null };
  }
}

/* =========================
   LIVE MEMBER PRESENCE
   ========================= */

export async function upsertRoomMember(
  roomId: string,
  actor: RoomActor
): Promise<void> {
  const cleanId = safeRoomId(roomId);
  if (!cleanId) return;
  const db = getFirebaseDb();
  const displayName = safeDisplayName(actor.displayName, actor.user);
  const ref = doc(db, "rooms", cleanId, "members", actor.user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        displayName,
        initial: safeInitials(actor.initials, displayName),
        avatarColor: safeColor(actor.avatarColor),
        lastSeen: serverTimestamp(),
      });
      return;
    }
    await setDoc(ref, {
      uid: actor.user.uid,
      displayName,
      initial: safeInitials(actor.initials, displayName),
      avatarColor: safeColor(actor.avatarColor),
      seatIndex: -1,
      joinedAt: serverTimestamp(),
      lastSeen: serverTimestamp(),
    });
  } catch (err) {
    console.warn("Room member presence write skipped:", err);
  }
}

export async function leaveRoomMember(
  roomId: string,
  uid: string,
  isHost = false,
  seatIndex: number | null = null
): Promise<void> {
  const cleanId = safeRoomId(roomId);
  if (!cleanId || !uid) return;
  const db = getFirebaseDb();

  const commitLeave = async (includeSeatDelete: boolean) => {
    const batch = writeBatch(db);
    if (includeSeatDelete && seatIndex !== null && seatIndex >= 0 && seatIndex <= 11) {
      batch.delete(doc(db, "rooms", cleanId, "seats", String(seatIndex)));
    }
    batch.delete(doc(db, "rooms", cleanId, "members", uid));
    if (!isHost) {
      batch.update(doc(db, "rooms", cleanId), {
        memberIds: arrayRemove(uid),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  };

  try {
    await commitLeave(seatIndex !== null && seatIndex >= 0 && seatIndex <= 11);
  } catch {
    // Retry without deleting a potentially stale/kicked seat so memberIds never leaks a slot
    if (seatIndex !== null && seatIndex >= 0 && seatIndex <= 11) {
      try {
        await commitLeave(false);
        return;
      } catch {
        // Fall through if members/{uid} does not exist
      }
    }
    if (!isHost) {
      try {
        await updateDoc(doc(db, "rooms", cleanId), {
          memberIds: arrayRemove(uid),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // ignore if already removed
      }
      return;
    }
    try {
      await deleteDoc(doc(db, "rooms", cleanId, "members", uid));
    } catch {
      // ignore
    }
  }
}

export function subscribeToRoomMembers(
  roomId: string,
  onUpdate: (members: RoomMemberPresence[]) => void
): Unsubscribe {
  const cleanId = safeRoomId(roomId);
  if (!cleanId) return () => undefined;
  const db = getFirebaseDb();
  const q = query(collection(db, "rooms", cleanId, "members"), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const members: RoomMemberPresence[] = snap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          uid: String(raw.uid ?? d.id),
          displayName: String(raw.displayName ?? "Member"),
          initial: String(raw.initial ?? "M"),
          avatarColor: safeColor(String(raw.avatarColor ?? "#0ea5e9")),
          seatIndex:
            typeof raw.seatIndex === "number" && Number.isInteger(raw.seatIndex)
              ? raw.seatIndex
              : -1,
          joinedAt: toMillis(raw.joinedAt),
          lastSeen: toMillis(raw.lastSeen),
        };
      });
      onUpdate(members);
    },
    () => undefined
  );
}

/* =========================
   HOST-ONLY PLAYBACK SYNC
   ========================= */

export async function publishRoomPlayback(
  roomId: string,
  user: User,
  displayName: string,
  playback: PlaybackState,
  onError?: (message: string) => void
): Promise<void> {
  const cleanId = safeRoomId(roomId);
  if (!cleanId) return;

  const db = getFirebaseDb();
  const ref = doc(db, "rooms", cleanId);
  const videoId =
    playback.currentVideoId && VIDEO_ID_RE.test(playback.currentVideoId)
      ? playback.currentVideoId
      : "";
  const playlistId =
    playback.playlistId && PLAYLIST_ID_RE.test(playback.playlistId)
      ? playback.playlistId
      : "";
  const playlistIndex =
    typeof playback.playlistIndex === "number" && Number.isFinite(playback.playlistIndex)
      ? Math.max(0, Math.min(2000, Math.round(playback.playlistIndex)))
      : 0;
  const currentTime =
    typeof playback.currentTime === "number" && Number.isFinite(playback.currentTime)
      ? Math.max(0, Math.min(86400, playback.currentTime))
      : 0;
  const quality = safeQuality(playback.quality);

  try {
    await updateDoc(ref, {
      videoId,
      playlistId,
      playlistTitle: String(playback.playlistTitle ?? "").slice(0, 200),
      playlistIndex,
      isPlaying: Boolean(playback.isPlaying),
      currentTime,
      quality,
      updatedBy: safeDisplayName(displayName, user),
      updatedByUid: user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn("Room playback sync write failed:", err);
    onError?.("Only the room host can control synced playback.");
  }
}

export function subscribeToRoomPlayback(
  roomId: string,
  onUpdate: (media: SyncedRoomMedia) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const cleanId = safeRoomId(roomId);
  if (!cleanId) return () => undefined;

  const db = getFirebaseDb();
  const ref = doc(db, "rooms", cleanId);

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists() || snap.metadata.hasPendingWrites) return;
      onUpdate(mapRoomMedia(snap.data() as Record<string, unknown>));
    },
    (err) => {
      onError?.(err);
    }
  );
}

/* =========================
   HOST-ONLY QUEUE SUBCOLLECTION
   ========================= */

export async function addRoomQueueItem(
  roomId: string,
  user: User,
  displayName: string,
  item: VideoItem,
  position: number,
  onError?: (message: string) => void
): Promise<void> {
  const cleanId = safeRoomId(roomId);
  if (!cleanId || !isValidQueueVideo(item)) return;

  const db = getFirebaseDb();
  const docId = safeQueueItemId(item.queueItemId, item.id);
  const ref = doc(db, "rooms", cleanId, "queue", docId);

  try {
    await setDoc(ref, {
      id: item.id,
      queueItemId: docId,
      title: String(item.title || "YouTube Video").trim().slice(0, 200) || "YouTube Video",
      channel: String(item.channel || "YouTube").trim().slice(0, 120) || "YouTube",
      duration: String(item.duration || "YouTube").trim().slice(0, 24) || "YouTube",
      isLive: Boolean(item.isLive),
      thumbnail: safeThumbnail(item.thumbnail),
      addedBy: safeDisplayName(displayName, user),
      addedById: user.uid,
      position: Math.max(0, Math.min(19, Math.round(position))),
      addedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn("Room queue add failed:", err);
    onError?.("Only the room host can add videos to the queue.");
  }
}

export async function removeRoomQueueItem(
  roomId: string,
  queueItemId: string,
  onError?: (message: string) => void
): Promise<void> {
  const cleanId = safeRoomId(roomId);
  const cleanItemId = queueItemId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
  if (!cleanId || !cleanItemId) return;

  try {
    const db = getFirebaseDb();
    await deleteDoc(doc(db, "rooms", cleanId, "queue", cleanItemId));
  } catch (err) {
    console.warn("Room queue remove failed:", err);
    onError?.("Only the room host can remove videos from the queue.");
  }
}

export async function reorderRoomQueueItems(
  roomId: string,
  orderedQueue: VideoItem[],
  onError?: (message: string) => void
): Promise<void> {
  const cleanId = safeRoomId(roomId);
  if (!cleanId || orderedQueue.length === 0) return;

  try {
    const db = getFirebaseDb();
    const batch = writeBatch(db);
    orderedQueue.slice(0, 20).forEach((item, idx) => {
      const cleanItemId = item.queueItemId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
      if (!cleanItemId) return;
      batch.update(doc(db, "rooms", cleanId, "queue", cleanItemId), {
        position: Math.max(0, Math.min(19, idx)),
      });
    });
    await batch.commit();
  } catch (err) {
    console.warn("Room queue reorder failed:", err);
    onError?.("Only the room host can reorder the queue.");
  }
}

export async function replaceRoomQueueItems(
  roomId: string,
  user: User,
  displayName: string,
  existingItems: VideoItem[],
  nextItems: VideoItem[],
  onError?: (message: string) => void
): Promise<void> {
  const cleanId = safeRoomId(roomId);
  if (!cleanId) return;

  const db = getFirebaseDb();
  const batch = writeBatch(db);
  const validNext = nextItems.filter(isValidQueueVideo).slice(0, 20);
  const existingIds = new Set<string>();

  for (const old of existingItems) {
    const cleanOldId = old.queueItemId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
    if (!cleanOldId) continue;
    existingIds.add(cleanOldId);
    batch.delete(doc(db, "rooms", cleanId, "queue", cleanOldId));
  }

  const batchStamp = Date.now().toString(36);
  for (let i = 0; i < validNext.length; i += 1) {
    const item = validNext[i];
    const baseId = safeQueueItemId(item.queueItemId, item.id);
    const docId = existingIds.has(baseId)
      ? `q_${item.id}_${batchStamp}_${i}`.slice(0, 80)
      : baseId;
    batch.set(doc(db, "rooms", cleanId, "queue", docId), {
      id: item.id,
      queueItemId: docId,
      title: String(item.title || "YouTube Video").trim().slice(0, 200) || "YouTube Video",
      channel: String(item.channel || "YouTube").trim().slice(0, 120) || "YouTube",
      duration: String(item.duration || "YouTube").trim().slice(0, 24) || "YouTube",
      isLive: Boolean(item.isLive),
      thumbnail: safeThumbnail(item.thumbnail),
      addedBy: safeDisplayName(displayName, user),
      addedById: user.uid,
      position: Math.max(0, Math.min(19, i)),
      addedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    console.warn("Room playlist queue batch sync failed:", err);
    onError?.("Only the room host can replace the playlist queue.");
  }
}

export function subscribeToRoomQueue(
  roomId: string,
  onUpdate: (queue: VideoItem[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const cleanId = safeRoomId(roomId);
  if (!cleanId) return () => undefined;

  const db = getFirebaseDb();
  const q = query(
    collection(db, "rooms", cleanId, "queue"),
    orderBy("position", "asc"),
    limit(20)
  );

  return onSnapshot(
    q,
    (snap) => {
      if (snap.metadata.hasPendingWrites) return;
      const items: VideoItem[] = snap.docs
        .map((d) => {
          const entry = d.data() as Record<string, unknown>;
          return {
            id: String(entry.id ?? ""),
            queueItemId: String(entry.queueItemId ?? d.id),
            title: String(entry.title ?? "YouTube Video"),
            channel: String(entry.channel ?? "YouTube"),
            duration: String(entry.duration ?? "YouTube"),
            isLive: Boolean(entry.isLive),
            thumbnail: safeThumbnail(entry.thumbnail),
            addedBy: String(entry.addedBy ?? "Member"),
            addedById: String(entry.addedById ?? ""),
            position:
              typeof entry.position === "number" && Number.isFinite(entry.position)
                ? entry.position
                : 0,
            addedAt: toMillis(entry.addedAt),
          };
        })
        .filter(isValidQueueVideo);
      onUpdate(items);
    },
    (err) => {
      onError?.(err);
    }
  );
}

/* =========================
   REAL-TIME LIVE ROOM CHAT
   ========================= */

export async function sendRoomChatMessage(
  roomId: string,
  actor: RoomActor,
  isHost: boolean,
  text: string,
  imageUrl?: string,
  onError?: (message: string) => void
): Promise<boolean> {
  const cleanId = safeRoomId(roomId);
  if (!cleanId) return false;
  const cleanText = text.trim().slice(0, 2000);
  const safeImg = safeChatImageUrl(imageUrl);
  if (imageUrl && !safeImg) {
    onError?.("Image is too large for live room chat (max ~45KB).");
    return false;
  }
  if (!cleanText && !safeImg) return false;

  const senderName = safeDisplayName(actor.displayName, actor.user);

  try {
    const db = getFirebaseDb();
    await addDoc(collection(db, "rooms", cleanId, "messages"), {
      senderId: actor.user.uid,
      senderName,
      senderInitial: safeInitials(actor.initials, senderName),
      senderColor: safeColor(actor.avatarColor),
      senderRole: isHost ? "HOST" : "MEMBER",
      senderLevel: Math.max(1, Math.min(999, Math.round(actor.level || 1))),
      text: cleanText,
      imageUrl: safeImg,
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    console.warn("Room chat send failed:", err);
    onError?.("Could not send chat message. Please try again.");
    return false;
  }
}

export function subscribeToRoomMessages(
  roomId: string,
  onUpdate: (messages: ChatMessage[]) => void
): Unsubscribe {
  const cleanId = safeRoomId(roomId);
  if (!cleanId) return () => undefined;

  const db = getFirebaseDb();
  const q = query(
    collection(db, "rooms", cleanId, "messages"),
    orderBy("createdAt", "desc"),
    limit(50)
  );

  return onSnapshot(
    q,
    (snap) => {
      const messages: ChatMessage[] = snap.docs
        .map((d) => {
          const raw = d.data() as Record<string, unknown>;
          const role: "HOST" | "MOD" | "VIP" | "MEMBER" =
            raw.senderRole === "HOST" ||
            raw.senderRole === "MOD" ||
            raw.senderRole === "VIP"
              ? raw.senderRole
              : "MEMBER";
          const senderColor = safeColor(String(raw.senderColor ?? "#0ea5e9"));
          const senderName = String(raw.senderName ?? "Member");
          const img = String(raw.imageUrl ?? "");
          return {
            id: d.id,
            roomId: cleanId,
            type: img ? ("photo" as const) : ("text" as const),
            sender: {
              id: String(raw.senderId ?? ""),
              name: senderName,
              initials: safeInitials(String(raw.senderInitial ?? ""), senderName),
              avatarColor: senderColor,
              avatarRing: role === "HOST" ? "#f59e0b" : "#94a3b8",
              level:
                typeof raw.senderLevel === "number" && Number.isFinite(raw.senderLevel)
                  ? raw.senderLevel
                  : 1,
              role,
              isOnline: true,
            },
            text: String(raw.text ?? ""),
            imageUrl: img || undefined,
            timestamp: toMillis(raw.createdAt),
          };
        })
        .reverse();
      onUpdate(messages);
    },
    () => undefined
  );
}

/* =========================
   REAL-TIME VOICE STAGE SEATS
   ========================= */

export async function claimRoomSeat(
  roomId: string,
  seatIndex: number,
  actor: RoomActor,
  isHost: boolean,
  isMuted: boolean,
  previousSeatIndex: number | null,
  onError?: (message: string) => void
): Promise<boolean> {
  const cleanId = safeRoomId(roomId);
  if (!cleanId || seatIndex < 0 || seatIndex > 11) return false;
  const db = getFirebaseDb();
  const displayName = safeDisplayName(actor.displayName, actor.user);

  const commitClaim = async (includePrevDelete: boolean) => {
    const batch = writeBatch(db);
    if (includePrevDelete && previousSeatIndex !== null && previousSeatIndex !== seatIndex) {
      batch.delete(doc(db, "rooms", cleanId, "seats", String(previousSeatIndex)));
    }
    batch.set(doc(db, "rooms", cleanId, "seats", String(seatIndex)), {
      seatIndex,
      status: "occupied",
      uid: actor.user.uid,
      name: displayName,
      initials: safeInitials(actor.initials, displayName),
      avatarColor: safeColor(actor.avatarColor),
      level: Math.max(1, Math.min(999, Math.round(actor.level || 1))),
      role: isHost ? "HOST" : "MEMBER",
      isMuted: Boolean(isMuted),
      isSpeaking: false,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, "rooms", cleanId, "members", actor.user.uid), {
      seatIndex,
      lastSeen: serverTimestamp(),
    });
    await batch.commit();
  };

  try {
    await commitClaim(previousSeatIndex !== null && previousSeatIndex !== seatIndex);
    return true;
  } catch (err) {
    // If previous seat was already removed by a concurrent host kick, retry standalone
    if (previousSeatIndex !== null && previousSeatIndex !== seatIndex) {
      try {
        await commitClaim(false);
        return true;
      } catch (retryErr) {
        console.warn("Seat claim retry failed:", retryErr);
      }
    } else {
      console.warn("Seat claim failed:", err);
    }
    onError?.("That seat is already taken or locked.");
    return false;
  }
}

export async function leaveRoomSeat(
  roomId: string,
  seatIndex: number,
  occupantUid?: string
): Promise<void> {
  const cleanId = safeRoomId(roomId);
  if (!cleanId || seatIndex < 0 || seatIndex > 11) return;
  try {
    const db = getFirebaseDb();
    const batch = writeBatch(db);
    batch.delete(doc(db, "rooms", cleanId, "seats", String(seatIndex)));
    if (occupantUid) {
      batch.update(doc(db, "rooms", cleanId, "members", occupantUid), {
        seatIndex: -1,
        lastSeen: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch {
    // Fallback delete in case member doc was already cleaned up
    try {
      const db = getFirebaseDb();
      await deleteDoc(doc(db, "rooms", cleanId, "seats", String(seatIndex)));
    } catch {
      // Best-effort cleanup
    }
  }
}

export async function updateRoomSeatMic(
  roomId: string,
  seatIndex: number,
  isMuted: boolean
): Promise<void> {
  const cleanId = safeRoomId(roomId);
  if (!cleanId || seatIndex < 0 || seatIndex > 11) return;
  try {
    const db = getFirebaseDb();
    await updateDoc(doc(db, "rooms", cleanId, "seats", String(seatIndex)), {
      isMuted: Boolean(isMuted),
      isSpeaking: false,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore if seat was released
  }
}

export async function updateRoomSeatSpeaking(
  roomId: string,
  seatIndex: number,
  isSpeaking: boolean
): Promise<void> {
  const cleanId = safeRoomId(roomId);
  if (!cleanId || seatIndex < 0 || seatIndex > 11) return;
  try {
    const db = getFirebaseDb();
    await updateDoc(doc(db, "rooms", cleanId, "seats", String(seatIndex)), {
      isSpeaking: Boolean(isSpeaking),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore transient speaking updates
  }
}

export async function setRoomSeatLocked(
  roomId: string,
  seatIndex: number,
  locked: boolean,
  occupantUid?: string
): Promise<void> {
  const cleanId = safeRoomId(roomId);
  if (!cleanId || seatIndex < 0 || seatIndex > 11) return;
  const db = getFirebaseDb();
  const ref = doc(db, "rooms", cleanId, "seats", String(seatIndex));
  try {
    if (locked) {
      const commitLock = async (includeOccupantReset: boolean) => {
        const batch = writeBatch(db);
        batch.set(ref, {
          seatIndex,
          status: "locked",
          uid: "",
          name: "",
          initials: "",
          avatarColor: "#0ea5e9",
          level: 1,
          role: "MEMBER",
          isMuted: true,
          isSpeaking: false,
          updatedAt: serverTimestamp(),
        });
        if (includeOccupantReset && occupantUid) {
          batch.update(doc(db, "rooms", cleanId, "members", occupantUid), {
            seatIndex: -1,
            lastSeen: serverTimestamp(),
          });
        }
        await batch.commit();
      };
      try {
        await commitLock(Boolean(occupantUid));
      } catch {
        if (occupantUid) {
          await commitLock(false);
        }
      }
    } else {
      await deleteDoc(ref);
    }
  } catch {
    // Host-only operation
  }
}

export function subscribeToRoomSeats(
  roomId: string,
  onUpdate: (seats: Seat[]) => void
): Unsubscribe {
  const cleanId = safeRoomId(roomId);
  if (!cleanId) return () => undefined;

  const db = getFirebaseDb();
  const q = query(collection(db, "rooms", cleanId, "seats"), limit(12));

  return onSnapshot(
    q,
    (snap) => {
      const seats = buildEmptySeats([]);
      for (const d of snap.docs) {
        const raw = d.data() as Record<string, unknown>;
        const idx =
          typeof raw.seatIndex === "number" && Number.isFinite(raw.seatIndex)
            ? raw.seatIndex
            : Number(d.id);
        if (!Number.isInteger(idx) || idx < 0 || idx > 11) continue;

        if (raw.status === "locked") {
          seats[idx] = {
            index: idx,
            status: "locked",
            user: null,
            isMuted: true,
            isSpeaking: false,
            isPartnerSeat: idx === 1,
          };
        } else if (raw.status === "occupied" && raw.uid) {
          const role =
            raw.role === "HOST" || raw.role === "MOD" || raw.role === "VIP"
              ? raw.role
              : "MEMBER";
          const color = safeColor(String(raw.avatarColor ?? "#0ea5e9"));
          const name = String(raw.name ?? "Member");
          seats[idx] = {
            index: idx,
            status: "occupied",
            user: {
              id: String(raw.uid),
              name,
              initials: safeInitials(String(raw.initials ?? ""), name),
              avatarColor: color,
              avatarRing: role === "HOST" ? "#f59e0b" : "#0ea5e9",
              level:
                typeof raw.level === "number" && Number.isFinite(raw.level)
                  ? raw.level
                  : 1,
              role,
              isOnline: true,
            },
            isMuted: Boolean(raw.isMuted),
            isSpeaking: Boolean(raw.isSpeaking) && !Boolean(raw.isMuted),
            isPartnerSeat: idx === 1,
          };
        }
      }
      onUpdate(seats);
    },
    () => undefined
  );
}
