import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import { signInAnonymously, type User } from "firebase/auth";
import { getFirebaseAuth, getFirebaseDb } from "@/lib/firebase";
import type {
  ChatMessage,
  PlaybackQuality,
  PlaybackState,
  RoomMode,
  RoomTag,
  Seat,
  VideoItem,
} from "@/types/room";
import { buildEmptySeats, generateRoomId } from "@/lib/mock-data";

export type RoomDocStatus = "active" | "closed";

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
  hostName: string;
  title: string;
  mode: RoomMode;
  tag: RoomTag;
  status: RoomDocStatus;
  isPrivate: boolean;
  expiresAt?: number;
}

export interface RoomMemberPresence {
  uid: string;
  displayName: string;
  name: string;
  initial: string;
  avatarColor: string;
  isHost: boolean;
  seatIndex: number;
  hostMuted?: boolean;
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

export interface RoomDirectoryInfo {
  roomId: string;
  title: string;
  mode: RoomMode;
  tag: RoomTag;
  hostName: string;
  status: RoomDocStatus;
  isPrivate: boolean;
  updatedAt: number;
  expiresAt?: number;
}

export const ROOM_TTL_MS = 24 * 60 * 60 * 1000;

export function isRoomExpiredAt(expiresAt?: number, nowMs = Date.now()): boolean {
  return typeof expiresAt === "number" && Number.isFinite(expiresAt) && expiresAt > 0 && expiresAt <= nowMs;
}

export type LookupRoomResult =
  | { status: "active"; info: RoomDirectoryInfo }
  | { status: "closed" }
  | { status: "missing" }
  | { status: "error" };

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
const VALID_MODES: RoomMode[] = ["Normal", "Auction", "Video", "Games"];
const VALID_TAGS: RoomTag[] = ["Friends", "Music", "Game", "Chats"];

let pendingAnonPromise: Promise<User | null> | null = null;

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

export function extractRoomIdFromInput(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return "";

  // Match ?room=6085657 or /room/6085657 inside pasted links
  const queryMatch = trimmed.match(/[?&]room=([a-zA-Z0-9_-]{7,32})/);
  if (queryMatch?.[1]) return safeRoomId(queryMatch[1]);

  const pathMatch = trimmed.match(/\/room\/([a-zA-Z0-9_-]{7,32})/);
  if (pathMatch?.[1]) return safeRoomId(pathMatch[1]);

  // Direct ID entry
  return safeRoomId(trimmed);
}

export function getGuestDisplayLabel(uid: string): { name: string; initials: string } {
  const suffix = uid.replace(/[^a-zA-Z0-9]/g, "").slice(-4).toUpperCase() || "0001";
  if (typeof window !== "undefined") {
    try {
      const existing = window.sessionStorage.getItem("zustt_guest_label");
      if (existing) {
        return { name: existing, initials: existing.replace(/\s+/g, "").slice(0, 2).toUpperCase() || "GU" };
      }
      const label = `Guest_${suffix}`;
      window.sessionStorage.setItem("zustt_guest_label", label);
      return { name: label, initials: "G" + suffix.slice(-1) };
    } catch {
      // ignore storage errors
    }
  }
  return { name: `Guest_${suffix}`, initials: "G" + suffix.slice(-1) };
}

/**
 * Ensures the browser has a Firebase Auth identity (either a signed-in user
 * or a temporary anonymous guest session) so Firestore rules remain authenticated.
 */
export async function ensureRoomAuthUser(
  onError?: (message: string) => void
): Promise<User | null> {
  const auth = getFirebaseAuth();
  if (auth.currentUser) return auth.currentUser;

  if (!pendingAnonPromise) {
    pendingAnonPromise = signInAnonymously(auth)
      .then((cred) => cred.user)
      .catch((err: unknown) => {
        const code =
          err && typeof err === "object" && "code" in err
            ? String((err as { code?: unknown }).code)
            : "";
        if (
          code === "auth/admin-restricted-operation" ||
          code === "auth/operation-not-allowed"
        ) {
          onError?.(
            "Guest room access requires Anonymous Sign-In enabled in Firebase Auth, or please sign in with Email/Google."
          );
        } else {
          onError?.("Could not connect to live room authentication. Please sign in.");
        }
        return null;
      })
      .finally(() => {
        pendingAnonPromise = null;
      });
  }

  return pendingAnonPromise;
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

function safeMode(m: unknown): RoomMode {
  return typeof m === "string" && VALID_MODES.includes(m as RoomMode)
    ? (m as RoomMode)
    : "Video";
}

function safeTag(t: unknown): RoomTag {
  return typeof t === "string" && VALID_TAGS.includes(t as RoomTag)
    ? (t as RoomTag)
    : "Friends";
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

function toOptionalMillis(val: unknown): number | undefined {
  if (val === undefined || val === null) return undefined;
  if (val instanceof Timestamp) return val.toMillis();
  if (
    typeof val === "object" &&
    val !== null &&
    "toMillis" in val &&
    typeof (val as { toMillis: unknown }).toMillis === "function"
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === "number" && Number.isFinite(val) && val > 0) return val;
  return undefined;
}

function mapRoomMedia(raw: Record<string, unknown>, fallbackRoomId = ""): SyncedRoomMedia {
  const hostName = String(raw.hostName ?? raw.updatedBy ?? "Host");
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
    updatedBy: String(raw.updatedBy ?? hostName),
    updatedByUid: String(raw.updatedByUid ?? ""),
    updatedAt: toMillis(raw.updatedAt),
    hostId: String(raw.hostId ?? ""),
    hostName,
    title: String(raw.title ?? (fallbackRoomId ? `Watch Room #${fallbackRoomId}` : "Watch Room")),
    mode: safeMode(raw.mode),
    tag: safeTag(raw.tag),
    status: raw.status === "closed" ? "closed" : "active",
    isPrivate: Boolean(raw.isPrivate),
    expiresAt: toOptionalMillis(raw.expiresAt),
  };
}

/**
 * Deterministic per-room salted PBKDF2-SHA256 hex digest (100,000 iterations) via Web Crypto API.
 * Used both when creating a private room secret and when proving knowledge of the password on join.
 */
export async function hashRoomPassword(password: string, roomId: string): Promise<string> {
  const cleanRoomId = safeRoomId(roomId);
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    enc.encode(password.trim()),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const salt = enc.encode(`zustt-room-v2:${cleanRoomId}`);
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations: 100000,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  );
  return Array.from(new Uint8Array(bits))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Real-time subscription to ALL active, non-expired rooms in the PII-free/UID-free `roomDirectory` collection.
 * Closed or expired rooms disappear immediately; expired IDs are passed to `onExpired` for cleanup.
 */
export function subscribeToActiveLiveRooms(
  onUpdate: (rooms: RoomDirectoryInfo[]) => void,
  onError?: (err: unknown) => void,
  onExpired?: (expiredRoomIds: string[]) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const q = query(
    collection(db, "roomDirectory"),
    where("status", "==", "active"),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const nowMs = Date.now();
      const expiredIds: string[] = [];
      const rooms: RoomDirectoryInfo[] = [];

      for (const d of snap.docs) {
        const raw = d.data() as Record<string, unknown>;
        const roomId = String(raw.roomId ?? d.id);
        if (!ROOM_ID_RE.test(roomId)) continue;
        const status: RoomDocStatus = raw.status === "closed" ? "closed" : "active";
        const expiresAt = toOptionalMillis(raw.expiresAt);
        if (isRoomExpiredAt(expiresAt, nowMs)) {
          expiredIds.push(roomId);
          continue;
        }
        if (status !== "active") continue;
        rooms.push({
          roomId,
          title: String(raw.title ?? `Watch Room #${d.id}`),
          mode: safeMode(raw.mode),
          tag: safeTag(raw.tag),
          hostName: String(raw.hostName ?? "Host"),
          status,
          isPrivate: Boolean(raw.isPrivate),
          updatedAt: toMillis(raw.updatedAt),
          expiresAt,
        });
      }

      rooms.sort((a, b) => b.updatedAt - a.updatedAt);
      if (expiredIds.length > 0) {
        onExpired?.(expiredIds);
      }
      onUpdate(rooms);
    },
    (err) => {
      onError?.(err);
    }
  );
}

/**
 * Strictly checks whether a room exists and is still active via the PII-free,
 * UID-free, hash-free `roomDirectory/{roomId}` doc. NEVER creates a room or exposes UIDs/hashes.
 */
export async function lookupExistingRoom(roomId: string): Promise<LookupRoomResult> {
  const cleanId = safeRoomId(roomId);
  if (!cleanId) return { status: "missing" };

  try {
    const db = getFirebaseDb();
    const snap = await getDoc(doc(db, "roomDirectory", cleanId));
    if (!snap.exists()) return { status: "missing" };
    const raw = snap.data() as Record<string, unknown>;
    const status: RoomDocStatus = raw.status === "closed" ? "closed" : "active";
    const expiresAt = toOptionalMillis(raw.expiresAt);
    if (isRoomExpiredAt(expiresAt)) {
      return { status: "closed" };
    }
    if (status === "closed") return { status: "closed" };
    return {
      status: "active",
      info: {
        roomId: cleanId,
        title: String(raw.title ?? `Watch Room #${cleanId}`),
        mode: safeMode(raw.mode),
        tag: safeTag(raw.tag),
        hostName: String(raw.hostName ?? "Host"),
        status,
        isPrivate: Boolean(raw.isPrivate),
        updatedAt: toMillis(raw.updatedAt),
        expiresAt,
      },
    };
  } catch (err) {
    console.warn("Room lookup failed:", err);
    return { status: "error" };
  }
}

/**
 * Returns true if the caller is already inside `rooms/{roomId}.memberIds` (host or returning member).
 */
export async function isAlreadyRoomMemberOrHost(roomId: string): Promise<boolean> {
  const cleanId = safeRoomId(roomId);
  if (!cleanId) return false;
  try {
    const db = getFirebaseDb();
    const snap = await getDoc(doc(db, "rooms", cleanId));
    if (!snap.exists()) return false;
    const raw = snap.data() as Record<string, unknown>;
    const expiresAt = toOptionalMillis(raw.expiresAt);
    return raw.status !== "closed" && !isRoomExpiredAt(expiresAt);
  } catch {
    return false;
  }
}

/**
 * Generates a unique 7-digit Room ID checked against Firestore `roomDirectory`
 * with getDoc(), then atomically creates `rooms/{roomId}`, `roomDirectory/{roomId}`,
 * and (when private) non-readable `rooms/{roomId}/secrets/access`.
 */
export async function createUniqueFirestoreRoom(
  user: User,
  hostName: string,
  meta: {
    title: string;
    mode: RoomMode;
    tag: RoomTag;
    isPrivate?: boolean;
    password?: string;
  }
): Promise<{ ok: true; roomId: string; media: SyncedRoomMedia } | { ok: false; error: string }> {
  const db = getFirebaseDb();
  const safeHostName = safeDisplayName(hostName, user);
  const safeTitle = (meta.title.trim() || `${safeHostName}'s ${meta.mode} Room`).slice(0, 80);
  const isPrivate = Boolean(meta.isPrivate);
  const rawPassword = meta.password?.trim() ?? "";

  if (isPrivate && !/^\d{4}$/.test(rawPassword)) {
    return { ok: false, error: "Password must be exactly 4 digits." };
  }

  let chosenId = "";
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const candidate = generateRoomId();
    try {
      const existing = await getDoc(doc(db, "roomDirectory", candidate));
      if (!existing.exists()) {
        chosenId = candidate;
        break;
      }
    } catch (err) {
      console.warn("Room ID uniqueness check failed:", err);
      return { ok: false, error: "Could not verify a unique Room ID. Please try again." };
    }
  }

  if (!chosenId) {
    return { ok: false, error: "Could not allocate a unique Room ID. Please retry." };
  }

  const mode = safeMode(meta.mode);
  const tag = safeTag(meta.tag);
  const passwordHash = isPrivate ? await hashRoomPassword(rawPassword, chosenId) : "";
  const expiresAtMs = Date.now() + ROOM_TTL_MS;
  const expiresAtTs = Timestamp.fromMillis(expiresAtMs);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, "rooms", chosenId), {
      roomId: chosenId,
      hostId: user.uid,
      hostName: safeHostName,
      title: safeTitle,
      mode,
      tag,
      status: "active",
      isPrivate,
      memberIds: [user.uid],
      videoId: "",
      playlistId: "",
      playlistTitle: "",
      playlistIndex: 0,
      isPlaying: false,
      currentTime: 0,
      quality: "default",
      updatedBy: safeHostName,
      updatedByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      expiresAt: expiresAtTs,
    });
    batch.set(doc(db, "roomDirectory", chosenId), {
      roomId: chosenId,
      title: safeTitle,
      mode,
      tag,
      hostName: safeHostName,
      isPrivate,
      status: "active",
      updatedAt: serverTimestamp(),
      expiresAt: expiresAtTs,
    });
    if (isPrivate && passwordHash) {
      batch.set(doc(db, "rooms", chosenId, "secrets", "access"), {
        passwordHash,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return {
      ok: true,
      roomId: chosenId,
      media: {
        videoId: "",
        playlistId: "",
        playlistTitle: "",
        playlistIndex: 0,
        isPlaying: false,
        currentTime: 0,
        quality: "default",
        updatedBy: safeHostName,
        updatedByUid: user.uid,
        updatedAt: Date.now(),
        hostId: user.uid,
        hostName: safeHostName,
        title: safeTitle,
        mode,
        tag,
        status: "active",
        isPrivate,
        expiresAt: expiresAtMs,
      },
    };
  } catch (err) {
    console.warn("Create Firestore room failed:", err);
    return { ok: false, error: "Could not create room in the cloud. Please try again." };
  }
}

/**
 * Joins an EXISTING active Firestore room (`rooms/{roomId}`).
 * First checks PII-free `roomDirectory/{roomId}` and NEVER creates a new room.
 * If the room is private and caller is not already a member/host, returns `password_required`
 * WITHOUT adding them to `memberIds` or `members`.
 */
export async function joinExistingRoom(
  roomId: string,
  user: User
): Promise<
  | { ok: true; media: SyncedRoomMedia }
  | { ok: false; reason: "password_required"; info: RoomDirectoryInfo }
  | { ok: false; reason: "not_found" | "closed" | "error" }
> {
  const cleanId = safeRoomId(roomId);
  if (!cleanId) return { ok: false, reason: "not_found" };

  const lookup = await lookupExistingRoom(cleanId);
  if (lookup.status === "missing") return { ok: false, reason: "not_found" };
  if (lookup.status === "closed") return { ok: false, reason: "closed" };
  if (lookup.status === "error") return { ok: false, reason: "error" };

  const db = getFirebaseDb();
  const ref = doc(db, "rooms", cleanId);

  try {
    // Returning member / host path (already in memberIds — host skips password!)
    const snap = await getDoc(ref);
    if (!snap.exists()) return { ok: false, reason: "not_found" };
    const media = mapRoomMedia(snap.data() as Record<string, unknown>, cleanId);
    if (media.status === "closed") return { ok: false, reason: "closed" };
    return { ok: true, media };
  } catch (err: unknown) {
    const code =
      err && typeof err === "object" && "code" in err
        ? String((err as { code?: unknown }).code)
        : "";
    if (code !== "permission-denied") {
      console.warn("Unable to read existing room:", err);
      return { ok: false, reason: "error" };
    }
  }

  // Non-member attempting to enter a private room: block immediately before writing memberIds
  if (lookup.info.isPrivate) {
    return { ok: false, reason: "password_required", info: lookup.info };
  }

  // Public room first-time join path: append caller UID to memberIds, then read room state
  try {
    await updateDoc(ref, {
      memberIds: arrayUnion(user.uid),
      updatedAt: serverTimestamp(),
    });
    const snap = await getDoc(ref);
    if (!snap.exists()) return { ok: false, reason: "not_found" };
    const media = mapRoomMedia(snap.data() as Record<string, unknown>, cleanId);
    if (media.status === "closed") return { ok: false, reason: "closed" };
    return { ok: true, media };
  } catch (err) {
    console.warn("Unable to join existing room:", err);
    return { ok: false, reason: "error" };
  }
}

/**
 * Verifies a private room password atomically via `joinProofs/{uid}` inside Firestore Rules
 * (the client never reads `passwordHash`), then adds the caller to `rooms/{roomId}.memberIds`.
 */
export async function joinPrivateRoomWithPassword(
  roomId: string,
  user: User,
  password: string
): Promise<
  | { ok: true; media: SyncedRoomMedia }
  | { ok: false; reason: "wrong_password" | "not_found" | "closed" | "error" }
> {
  const cleanId = safeRoomId(roomId);
  if (!cleanId) return { ok: false, reason: "not_found" };

  const lookup = await lookupExistingRoom(cleanId);
  if (lookup.status === "missing") return { ok: false, reason: "not_found" };
  if (lookup.status === "closed") return { ok: false, reason: "closed" };
  if (lookup.status === "error") return { ok: false, reason: "error" };

  const db = getFirebaseDb();
  const roomRef = doc(db, "rooms", cleanId);
  const hash = await hashRoomPassword(password, cleanId);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, "rooms", cleanId, "joinProofs", user.uid), {
      uid: user.uid,
      hash,
      updatedAt: serverTimestamp(),
    });
    batch.update(roomRef, {
      memberIds: arrayUnion(user.uid),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err: unknown) {
    const code =
      err && typeof err === "object" && "code" in err
        ? String((err as { code?: unknown }).code)
        : "";
    if (code === "permission-denied") {
      return { ok: false, reason: "wrong_password" };
    }
    console.warn("Private room join failed:", err);
    return { ok: false, reason: "error" };
  }

  try {
    const snap = await getDoc(roomRef);
    if (!snap.exists()) return { ok: false, reason: "not_found" };
    const media = mapRoomMedia(snap.data() as Record<string, unknown>, cleanId);
    if (media.status === "closed") return { ok: false, reason: "closed" };
    return { ok: true, media };
  } catch (err) {
    console.warn("Private room read after unlock failed:", err);
    return { ok: false, reason: "error" };
  }
}

/**
 * Closes a room (both `rooms/{roomId}` and `roomDirectory/{roomId}`) when the Host exits/ends it,
 * and best-effort clears occupied seats.
 */
export async function closeRoom(
  roomId: string,
  hostUid: string,
  seats: Seat[] = []
): Promise<boolean> {
  const cleanId = safeRoomId(roomId);
  if (!cleanId || !hostUid) return false;
  const db = getFirebaseDb();
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, "rooms", cleanId), {
      status: "closed",
      closedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, "roomDirectory", cleanId), {
      status: "closed",
      updatedAt: serverTimestamp(),
    });
    for (const seat of seats) {
      if (seat.status === "occupied" && seat.user?.id) {
        batch.delete(doc(db, "rooms", cleanId, "seats", String(seat.index)));
        batch.update(doc(db, "rooms", cleanId, "members", seat.user.id), {
          seatIndex: -1,
          lastSeen: serverTimestamp(),
        });
      }
    }
    await batch.commit();
    return true;
  } catch {
    // Fallback: ensure room and directory status are marked closed even if a seat/member changed concurrently
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, "rooms", cleanId), {
        status: "closed",
        closedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, "roomDirectory", cleanId), {
        status: "closed",
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return true;
    } catch (err) {
      console.warn("Failed to close room:", err);
      return false;
    }
  }
}

async function deleteSubcollectionBounded(
  roomId: string,
  subName: string,
  batchSize: number,
  options?: { onlyToUid?: string; maxRounds?: number }
): Promise<{ ids: string[]; complete: boolean }> {
  const db = getFirebaseDb();
  const maxRounds = options?.maxRounds ?? 25;
  const collectedIds: string[] = [];
  for (let round = 0; round < maxRounds; round += 1) {
    let snap;
    try {
      const colRef = collection(db, "rooms", roomId, subName);
      const q = options?.onlyToUid
        ? query(colRef, where("toUid", "==", options.onlyToUid), limit(batchSize))
        : query(colRef, limit(batchSize));
      snap = await getDocs(q);
    } catch {
      return { ids: collectedIds, complete: false };
    }
    if (snap.empty) return { ids: collectedIds, complete: true };
    const batch = writeBatch(db);
    for (const d of snap.docs) {
      collectedIds.push(d.id);
      batch.delete(d.ref);
    }
    try {
      await batch.commit();
    } catch {
      return { ids: collectedIds, complete: false };
    }
    if (snap.size < batchSize) return { ids: collectedIds, complete: true };
  }
  return { ids: collectedIds, complete: false };
}

const cleanupInFlight = new Set<string>();

/**
 * Host-only permanent deletion of a room and its subcollections (`seats`, `members`,
 * `messages`, `queue`, host-addressed `signals`, `bans`, `mutes`, `joinProofs`,
 * `secrets/access`, `rooms/{roomId}`, and `roomDirectory/{roomId}`).
 * Non-hosts exit immediately without attempting destructive reads or deletes.
 * Marks status `closed` FIRST so all connected members disconnect immediately before
 * subcollection and root docs are removed, and keeps root docs intact if a subcollection
 * could not be fully cleared to prevent orphaned data or roomId reuse.
 */
export async function deleteRoomCompletely(
  roomId: string,
  callerUid: string,
  isExpiredCleanup = false,
  seats: Seat[] = []
): Promise<boolean> {
  const cleanId = safeRoomId(roomId);
  if (!cleanId || !callerUid) return false;
  if (cleanupInFlight.has(cleanId)) return false;
  cleanupInFlight.add(cleanId);

  const db = getFirebaseDb();
  try {
    // 1. Verify caller is the room host and collect memberIds for joinProofs cleanup
    const knownUids = new Set<string>([callerUid]);
    for (const seat of seats) {
      if (seat.status === "occupied" && seat.user?.id) {
        knownUids.add(seat.user.id);
      }
    }
    let roomHostId = "";
    let roomStatus: RoomDocStatus = "active";
    let roomIsPrivate = false;
    try {
      const roomSnap = await getDoc(doc(db, "rooms", cleanId));
      if (!roomSnap.exists()) return false;
      const raw = roomSnap.data() as Record<string, unknown>;
      roomHostId = String(raw.hostId ?? "");
      roomStatus = raw.status === "closed" ? "closed" : "active";
      roomIsPrivate = Boolean(raw.isPrivate);
      if (Array.isArray(raw.memberIds)) {
        for (const uid of raw.memberIds) {
          if (typeof uid === "string" && uid) knownUids.add(uid);
        }
      }
    } catch {
      return false;
    }

    if (!roomHostId || roomHostId !== callerUid) {
      return false;
    }

    // 2. Always close an active room first so peers disconnect immediately
    if (roomStatus === "active" && !isExpiredCleanup) {
      await closeRoom(cleanId, callerUid, seats);
    }

    // 3. Delete all subcollections in bounded chunks respecting Firestore list limits
    const subcollections: Array<[string, number]> = [
      ["seats", 12],
      ["messages", 50],
      ["queue", 20],
      ["mutes", 50],
      ["bans", 100],
      ["members", 50],
    ];
    let allSubcollectionsCleared = true;
    for (const [name, size] of subcollections) {
      const res = await deleteSubcollectionBounded(cleanId, name, size);
      if (name === "members" || name === "bans") {
        for (const id of res.ids) knownUids.add(id);
      }
      if (!res.complete) {
        allSubcollectionsCleared = false;
      }
    }

    // Clean only signals addressed to the host (peer-only privacy rule preserved)
    await deleteSubcollectionBounded(cleanId, "signals", 50, {
      onlyToUid: callerUid,
      maxRounds: 5,
    });

    // 4. Delete non-readable joinProofs/{uid} by known UIDs on private rooms
    if (roomIsPrivate) {
      for (const uid of knownUids) {
        await deleteDoc(doc(db, "rooms", cleanId, "joinProofs", uid)).catch(() => undefined);
      }
    }

    // 5. Do not delete root docs if a subcollection wasn't fully cleared (avoids orphans/reuse)
    if (!allSubcollectionsCleared) {
      return false;
    }

    // 6. Delete secrets/access (if private), root room, and directory docs atomically last
    //    so a transient failure rolls back cleanly without stranding the room on retry.
    const finalBatch = writeBatch(db);
    if (roomIsPrivate) {
      finalBatch.delete(doc(db, "rooms", cleanId, "secrets", "access"));
    }
    finalBatch.delete(doc(db, "rooms", cleanId));
    finalBatch.delete(doc(db, "roomDirectory", cleanId));
    await finalBatch.commit();
    return true;
  } catch {
    return false;
  } finally {
    cleanupInFlight.delete(cleanId);
  }
}

/**
 * Host-only removal of a non-host member UID from `rooms/{roomId}` and `members/{targetUid}`
 * so abusive or stale UIDs cannot exhaust the 50-member room cap.
 */
export async function hostRemoveRoomMember(
  roomId: string,
  targetUid: string,
  seatIndex: number | null = null
): Promise<boolean> {
  const cleanId = safeRoomId(roomId);
  if (!cleanId || !targetUid) return false;
  const db = getFirebaseDb();

  let resolvedSeat = seatIndex;
  let roomIsPrivate = false;
  try {
    const [memberSnap, roomSnap] = await Promise.all([
      getDoc(doc(db, "rooms", cleanId, "members", targetUid)),
      getDoc(doc(db, "rooms", cleanId)),
    ]);
    if (memberSnap.exists()) {
      const rawSeat = (memberSnap.data() as Record<string, unknown>).seatIndex;
      if (typeof rawSeat === "number" && Number.isInteger(rawSeat)) {
        resolvedSeat = rawSeat;
      }
    }
    if (roomSnap.exists()) {
      roomIsPrivate = Boolean((roomSnap.data() as Record<string, unknown>).isPrivate);
    }
  } catch {
    // Use passed seatIndex and default roomIsPrivate = false if fresh read fails
  }

  const commitRemove = async (
    includeSeatDelete: boolean,
    includeMemberDelete: boolean,
    includeJoinProofDelete: boolean
  ) => {
    const batch = writeBatch(db);
    if (includeSeatDelete && resolvedSeat !== null && resolvedSeat >= 0 && resolvedSeat <= 11) {
      batch.delete(doc(db, "rooms", cleanId, "seats", String(resolvedSeat)));
    }
    if (includeMemberDelete) {
      batch.delete(doc(db, "rooms", cleanId, "members", targetUid));
    }
    if (includeJoinProofDelete) {
      batch.delete(doc(db, "rooms", cleanId, "joinProofs", targetUid));
    }
    batch.set(doc(db, "rooms", cleanId, "bans", targetUid), {
      uid: targetUid,
      bannedAt: serverTimestamp(),
    });
    batch.update(doc(db, "rooms", cleanId), {
      memberIds: arrayRemove(targetUid),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  };

  const hasSeat = resolvedSeat !== null && resolvedSeat >= 0 && resolvedSeat <= 11;
  const attempts: Array<[boolean, boolean, boolean]> = [
    ...(roomIsPrivate
      ? [
          [hasSeat, true, true] as [boolean, boolean, boolean],
          [false, true, true] as [boolean, boolean, boolean],
        ]
      : []),
    [hasSeat, true, false],
    [false, true, false],
    [false, false, false],
  ];

  for (const [incSeat, incMember, incProof] of attempts) {
    try {
      await commitRemove(incSeat, incMember, incProof);
      return true;
    } catch {
      // Try next narrower cleanup combination
    }
  }

  console.warn("Host remove member failed for all cleanup attempts");
  return false;
}

/* =========================
   LIVE MEMBER PRESENCE
   ========================= */

export async function upsertRoomMember(
  roomId: string,
  actor: RoomActor,
  isHost = false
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
        name: displayName,
        displayName,
        initial: safeInitials(actor.initials, displayName),
        avatarColor: safeColor(actor.avatarColor),
        isHost: Boolean(isHost),
        lastSeen: serverTimestamp(),
      });
      return;
    }
    let isPersistentlyMuted = false;
    try {
      const muteSnap = await getDoc(doc(db, "rooms", cleanId, "mutes", actor.user.uid));
      isPersistentlyMuted = muteSnap.exists();
    } catch {
      isPersistentlyMuted = false;
    }
    await setDoc(ref, {
      uid: actor.user.uid,
      name: displayName,
      displayName,
      initial: safeInitials(actor.initials, displayName),
      avatarColor: safeColor(actor.avatarColor),
      isHost: Boolean(isHost),
      seatIndex: -1,
      hostMuted: isPersistentlyMuted,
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
        const label = String(raw.displayName ?? raw.name ?? "Member");
        return {
          uid: String(raw.uid ?? d.id),
          displayName: label,
          name: label,
          initial: String(raw.initial ?? label.slice(0, 2).toUpperCase()),
          avatarColor: safeColor(String(raw.avatarColor ?? "#0ea5e9")),
          isHost: Boolean(raw.isHost),
          seatIndex:
            typeof raw.seatIndex === "number" && Number.isInteger(raw.seatIndex)
              ? raw.seatIndex
              : -1,
          hostMuted: Boolean(raw.hostMuted),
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
  onRoomClosed?: () => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const cleanId = safeRoomId(roomId);
  if (!cleanId) return () => undefined;

  const db = getFirebaseDb();
  const ref = doc(db, "rooms", cleanId);

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onRoomClosed?.();
        return;
      }
      const raw = snap.data() as Record<string, unknown>;
      if (raw.status === "closed") {
        onRoomClosed?.();
        return;
      }
      const expiresAt = toOptionalMillis(raw.expiresAt);
      if (isRoomExpiredAt(expiresAt)) {
        onRoomClosed?.();
        return;
      }
      if (snap.metadata.hasPendingWrites) return;
      onUpdate(mapRoomMedia(raw, cleanId));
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
  onError?: (message: string) => void,
  preserveHostMuted = false
): Promise<boolean> {
  const cleanId = safeRoomId(roomId);
  if (!cleanId || seatIndex < 0 || seatIndex > 11) return false;
  const db = getFirebaseDb();
  const displayName = safeDisplayName(actor.displayName, actor.user);
  const hostMutedFlag = Boolean(preserveHostMuted);
  const effectiveMuted = hostMutedFlag || Boolean(isMuted);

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
      isMuted: effectiveMuted,
      hostMuted: hostMutedFlag,
      isSpeaking: false,
      joinedAt: serverTimestamp(),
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
    // Ignore if seat was released or host-muted
  }
}

export async function setRoomSeatHostMuted(
  roomId: string,
  seatIndex: number,
  occupantUid: string,
  hostMuted: boolean
): Promise<void> {
  const cleanId = safeRoomId(roomId);
  if (!cleanId || !occupantUid || seatIndex < 0 || seatIndex > 11) return;
  try {
    const db = getFirebaseDb();
    const batch = writeBatch(db);
    const muteRef = doc(db, "rooms", cleanId, "mutes", occupantUid);
    if (hostMuted) {
      batch.set(muteRef, {
        uid: occupantUid,
        mutedAt: serverTimestamp(),
      });
    } else {
      batch.delete(muteRef);
    }
    batch.update(doc(db, "rooms", cleanId, "members", occupantUid), {
      hostMuted: Boolean(hostMuted),
      lastSeen: serverTimestamp(),
    });
    batch.update(
      doc(db, "rooms", cleanId, "seats", String(seatIndex)),
      hostMuted
        ? {
            hostMuted: true,
            isMuted: true,
            isSpeaking: false,
            updatedAt: serverTimestamp(),
          }
        : {
            hostMuted: false,
            updatedAt: serverTimestamp(),
          }
    );
    await batch.commit();
  } catch {
    // Host-only operation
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
          hostMuted: false,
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
            hostMuted: false,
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
          const hostMuted = Boolean(raw.hostMuted);
          const isMuted = hostMuted || Boolean(raw.isMuted);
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
            isMuted,
            hostMuted,
            isSpeaking: Boolean(raw.isSpeaking) && !isMuted,
            isPartnerSeat: idx === 1,
          };
        }
      }
      onUpdate(seats);
    },
    () => undefined
  );
}
