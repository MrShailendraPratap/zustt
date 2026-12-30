import {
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
import type { PlaybackState, VideoItem } from "@/types/room";

export interface SyncedRoomMedia {
  videoId: string;
  playlistId: string;
  playlistTitle: string;
  playlistIndex: number;
  isPlaying: boolean;
  currentTime: number;
  updatedBy: string;
  updatedByUid: string;
  updatedAt: number;
  hostId: string;
}

const ROOM_ID_RE = /^[a-zA-Z0-9_-]{7,32}$/;
const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const PLAYLIST_ID_RE = /^[a-zA-Z0-9_-]{10,64}$/;
const YT_THUMB_RE = /^https:\/\/(i[0-9]?\.ytimg\.com|img\.youtube\.com)\/[a-zA-Z0-9_./?=&-]+$/;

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

function safeThumbnail(url: unknown): string {
  if (typeof url !== "string") return "";
  const trimmed = url.trim().slice(0, 512);
  return YT_THUMB_RE.test(trimmed) ? trimmed : "";
}

function safeQueueItemId(raw: string, videoId: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
  return cleaned || `q_${videoId}_${Date.now()}`;
}

function isValidQueueVideo(item: VideoItem): boolean {
  return Boolean(item && typeof item.id === "string" && VIDEO_ID_RE.test(item.id));
}

/**
 * Ensures the signed-in user is a member of `rooms/{roomId}`:
 * - If the room already exists and the user is a member: returns immediately.
 * - If the room does not exist: creates it with the caller as `hostId` and `memberIds: [uid]`.
 * - If the room exists and caller is not yet a member: appends caller's UID via the self-join rule.
 */
export async function ensureRoomJoined(
  roomId: string,
  user: User,
  displayName: string,
  initialPlayback?: PlaybackState
): Promise<boolean> {
  const cleanId = safeRoomId(roomId);
  if (!cleanId) return false;

  const db = getFirebaseDb();
  const ref = doc(db, "rooms", cleanId);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return true;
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
      updatedBy: safeDisplayName(displayName, user),
      updatedByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true;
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
        return true;
      } catch (joinErr) {
        console.warn("Unable to join room sync doc:", joinErr);
        return false;
      }
    }
    console.warn("Room sync initialization skipped:", err);
    return false;
  }
}

/**
 * Publishes playback/playlist metadata to `rooms/{roomId}`.
 * Queued videos live in the `/rooms/{roomId}/queue/{queueItemId}` subcollection.
 */
export async function publishRoomPlayback(
  roomId: string,
  user: User,
  displayName: string,
  playback: PlaybackState,
  onError?: (message: string) => void
): Promise<void> {
  const cleanId = safeRoomId(roomId);
  if (!cleanId) return;

  const ok = await ensureRoomJoined(cleanId, user, displayName, playback);
  if (!ok) {
    onError?.("Could not connect to room sync.");
    return;
  }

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

  try {
    await updateDoc(ref, {
      videoId,
      playlistId,
      playlistTitle: String(playback.playlistTitle ?? "").slice(0, 200),
      playlistIndex,
      isPlaying: Boolean(playback.isPlaying),
      currentTime,
      updatedBy: safeDisplayName(displayName, user),
      updatedByUid: user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn("Room playback sync write failed:", err);
    onError?.("Room playback sync failed. Changes remain local.");
  }
}

/**
 * Adds a single validated video to `/rooms/{roomId}/queue/{queueItemId}`.
 */
export async function addRoomQueueItem(
  roomId: string,
  user: User,
  displayName: string,
  item: VideoItem,
  onError?: (message: string) => void
): Promise<void> {
  const cleanId = safeRoomId(roomId);
  if (!cleanId || !isValidQueueVideo(item)) return;

  const ok = await ensureRoomJoined(cleanId, user, displayName);
  if (!ok) return;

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
      addedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn("Room queue add failed:", err);
    onError?.("Could not sync queued video to the room.");
  }
}

/**
 * Removes a video from `/rooms/{roomId}/queue/{queueItemId}`.
 * Allowed for the item creator or the room host per Firestore rules.
 */
export async function removeRoomQueueItem(
  roomId: string,
  queueItemId: string,
  onError?: (message: string) => void
): Promise<void> {
  const cleanId = safeRoomId(roomId);
  const cleanItemId = queueItemId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
  if (!cleanId || !cleanItemId) return;

  const db = getFirebaseDb();
  const ref = doc(db, "rooms", cleanId, "queue", cleanItemId);

  try {
    await deleteDoc(ref);
  } catch (err) {
    console.warn("Room queue remove failed:", err);
    onError?.("Only the video owner or room host can remove this synced item.");
  }
}

/**
 * Replaces the room queue in Firestore with up to 20 playlist items in a batch.
 */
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

  const ok = await ensureRoomJoined(cleanId, user, displayName);
  if (!ok) return;

  const db = getFirebaseDb();
  const batch = writeBatch(db);
  const validNext = nextItems.filter(isValidQueueVideo).slice(0, 20);
  const existingIds = new Set<string>();

  for (const old of existingItems) {
    const cleanOldId = old.queueItemId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
    if (!cleanOldId) continue;
    existingIds.add(cleanOldId);
    if (old.addedById && old.addedById !== user.uid) continue;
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
      addedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    console.warn("Room playlist queue batch sync failed:", err);
    onError?.("Could not sync all playlist items to the room.");
  }
}

/**
 * Subscribes to live playback/playlist metadata on `rooms/{roomId}`.
 */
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
      const raw = snap.data() as Record<string, unknown>;
      onUpdate({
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
        updatedBy: String(raw.updatedBy ?? "Member"),
        updatedByUid: String(raw.updatedByUid ?? ""),
        updatedAt: toMillis(raw.updatedAt),
        hostId: String(raw.hostId ?? ""),
      });
    },
    (err) => {
      onError?.(err);
    }
  );
}

/**
 * Subscribes to up to 20 queued videos in `/rooms/{roomId}/queue`.
 */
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
    orderBy("addedAt", "asc"),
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
