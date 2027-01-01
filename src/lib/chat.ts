import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  limitToLast,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import type { User } from "firebase/auth";
import {
  getFirebaseDb,
  handleFirestoreError,
  OperationType,
} from "@/lib/firebase";
import type {
  ChatConversation,
  ChatParticipantMeta,
  DirectMessage,
  PublicUserProfile,
} from "@/types/chat";

export const USERNAME_REGEX = /^[a-z0-9_]{3,24}$/;

export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .replace(/^@+/, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "");
}

export function validateUsername(raw: string): {
  valid: boolean;
  value: string;
  error?: string;
} {
  const cleaned = raw.trim().replace(/^@+/, "").toLowerCase();
  if (!cleaned) {
    return { valid: false, value: cleaned, error: "Username is required." };
  }
  if (cleaned.length < 3) {
    return {
      valid: false,
      value: cleaned,
      error: "Username must be at least 3 characters.",
    };
  }
  if (cleaned.length > 24) {
    return {
      valid: false,
      value: cleaned,
      error: "Username must be 24 characters or fewer.",
    };
  }
  if (!USERNAME_REGEX.test(cleaned)) {
    return {
      valid: false,
      value: cleaned,
      error: "Use only lowercase letters, numbers, and underscores (_).",
    };
  }
  return { valid: true, value: cleaned };
}

export function shortIdFromUid(uid: string): string {
  const cleaned = uid.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  return (cleaned.slice(0, 8) || "ZUSTT001").padEnd(8, "0");
}

function deriveInitial(displayName: string): string {
  const src = displayName.trim() || "Z";
  const parts = src.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

function safePhotoUrl(url: string | null | undefined): string {
  if (!url) return "";
  const trimmed = url.trim().slice(0, 2048);
  if (/^https:\/\/[^\s/]+(\/.*)?$/.test(trimmed)) {
    return trimmed;
  }
  return "";
}

function sanitizeBaseHandle(user: User): string {
  const raw =
    user.displayName?.trim() || `zustt_${user.uid.slice(0, 6).toLowerCase()}`;
  const cleaned = raw
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (cleaned.length >= 3) return cleaned.slice(0, 18);
  return `zustt_${user.uid.slice(0, 6).toLowerCase()}`;
}

function toMillis(val: unknown): number | null {
  if (!val) return null;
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
  return null;
}

function docToPublicProfile(raw: Record<string, unknown>): PublicUserProfile {
  const uid = String(raw.uid ?? "");
  const displayName = String(raw.displayName ?? "Zustt User").slice(0, 100);
  const username = String(raw.username ?? "").toLowerCase();
  return {
    uid,
    username,
    shortId: String(raw.shortId ?? shortIdFromUid(uid)).toUpperCase(),
    displayName: displayName || username || "Zustt User",
    photoURL: safePhotoUrl(typeof raw.photoURL === "string" ? raw.photoURL : ""),
    initial: String(raw.initial ?? deriveInitial(displayName)).slice(0, 2).toUpperCase(),
    online: Boolean(raw.online),
    lastSeen: toMillis(raw.lastSeen),
  };
}

export function getChatId(uid1: string, uid2: string): string {
  return [uid1, uid2].sort().join("_");
}

/**
 * Ensures the signed-in user has a unique lowercase `@username` claimed in
 * `usernames/{username}` and mirrored on `users/{uid}`, plus marks them online.
 */
export async function ensureUserDirectoryProfile(
  user: User
): Promise<PublicUserProfile> {
  const db = getFirebaseDb();
  const userRef = doc(db, "users", user.uid);
  const shortId = shortIdFromUid(user.uid);
  const displayName = (user.displayName?.trim() || "Zustt User").slice(0, 100);
  const photoURL = safePhotoUrl(user.photoURL);
  const initial = deriveInitial(displayName);

  let existingUsername = "";
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data() as Record<string, unknown>;
      if (typeof data.username === "string" && USERNAME_REGEX.test(data.username)) {
        existingUsername = data.username;
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
  }

  // If user already has a username, refresh its public profile & online status
  if (existingUsername) {
    const uRef = doc(db, "usernames", existingUsername);
    try {
      const uSnap = await getDoc(uRef);
      if (uSnap.exists() && uSnap.data()?.uid === user.uid) {
        await updateDoc(uRef, {
          shortId,
          displayName,
          photoURL,
          initial,
          online: true,
          lastSeen: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await updateDoc(userRef, {
          shortId,
          photoURL,
          initial,
          online: true,
          lastSeen: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return {
          uid: user.uid,
          username: existingUsername,
          shortId,
          displayName,
          photoURL,
          initial,
          online: true,
          lastSeen: Date.now(),
        };
      }
    } catch {
      // Fall through to claim a fresh unique username below
    }
  }

  // Generate candidate usernames until an atomic claim succeeds
  const base = sanitizeBaseHandle(user);
  const candidates = [
    base,
    `${base.slice(0, 21)}_01`,
    `${base.slice(0, 21)}_02`,
    `${base.slice(0, 18)}_${user.uid.slice(0, 4).toLowerCase()}`,
    `zustt_${user.uid.slice(0, 8).toLowerCase()}`,
  ];

  const oldRef =
    existingUsername && USERNAME_REGEX.test(existingUsername)
      ? doc(db, "usernames", existingUsername)
      : null;

  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    if (!USERNAME_REGEX.test(candidate)) continue;
    const uRef = doc(db, "usernames", candidate);

    try {
      const claimed = await runTransaction(db, async (tx) => {
        const uSnap = await tx.get(uRef);
        let oldOwned = false;
        if (oldRef && existingUsername !== candidate) {
          const oldSnap = await tx.get(oldRef);
          oldOwned = oldSnap.exists() && oldSnap.data()?.uid === user.uid;
        }
        if (uSnap.exists()) {
          if (uSnap.data()?.uid === user.uid) {
            tx.update(uRef, {
              shortId,
              displayName,
              photoURL,
              initial,
              online: true,
              lastSeen: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            if (oldRef && oldOwned) {
              tx.delete(oldRef);
            }
            tx.update(userRef, {
              username: candidate,
              shortId,
              photoURL,
              initial,
              online: true,
              lastSeen: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            return true;
          }
          return false;
        }
        tx.set(uRef, {
          uid: user.uid,
          username: candidate,
          shortId,
          displayName,
          photoURL,
          initial,
          online: true,
          lastSeen: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (oldRef && oldOwned) {
          tx.delete(oldRef);
        }
        tx.update(userRef, {
          username: candidate,
          shortId,
          photoURL,
          initial,
          online: true,
          lastSeen: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return true;
      });

      if (claimed) {
        return {
          uid: user.uid,
          username: candidate,
          shortId,
          displayName,
          photoURL,
          initial,
          online: true,
          lastSeen: Date.now(),
        };
      }
    } catch {
      // Try next candidate
    }
  }

  // Random fallback guaranteed to pass regex with collision check
  let fallback = `z_${user.uid.slice(0, 8).toLowerCase().replace(/[^a-z0-9]/g, "0")}`;
  for (let attempt = 0; attempt < 5; attempt++) {
    const candidate =
      attempt === 0
        ? fallback
        : `z_${Math.random().toString(36).slice(2, 10).replace(/[^a-z0-9]/g, "0")}`;
    const fRef = doc(db, "usernames", candidate);
    try {
      const ok = await runTransaction(db, async (tx) => {
        const snap = await tx.get(fRef);
        if (snap.exists() && snap.data()?.uid !== user.uid) {
          return false;
        }
        let oldOwned = false;
        if (oldRef && existingUsername !== candidate) {
          const oldSnap = await tx.get(oldRef);
          oldOwned = oldSnap.exists() && oldSnap.data()?.uid === user.uid;
        }
        if (snap.exists()) {
          tx.update(fRef, {
            shortId,
            displayName,
            photoURL,
            initial,
            online: true,
            lastSeen: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.set(fRef, {
            uid: user.uid,
            username: candidate,
            shortId,
            displayName,
            photoURL,
            initial,
            online: true,
            lastSeen: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        if (oldRef && oldOwned) {
          tx.delete(oldRef);
        }
        tx.update(userRef, {
          username: candidate,
          shortId,
          photoURL,
          initial,
          online: true,
          lastSeen: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return true;
      });
      if (ok) {
        fallback = candidate;
        break;
      }
    } catch (err) {
      if (attempt === 4) {
        handleFirestoreError(err, OperationType.WRITE, `usernames/${candidate}`);
      }
    }
  }

  return {
    uid: user.uid,
    username: fallback,
    shortId,
    displayName,
    photoURL,
    initial,
    online: true,
    lastSeen: Date.now(),
  };
}

/**
 * Updates user's online/offline status on login, tab visibility changes, or sign-out.
 */
export async function updateUserPresence(
  uid: string,
  username: string,
  online: boolean
): Promise<void> {
  if (!uid) return;
  const db = getFirebaseDb();
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, "users", uid), {
      online,
      lastSeen: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (username && USERNAME_REGEX.test(username)) {
      batch.update(doc(db, "usernames", username), {
        online,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch {
    // Non-critical presence update; fail silently on network/sign-out races
  }
}

/**
 * Atomically updates a user's unique `@username`, releasing the old handle and
 * claiming the new handle inside a single Firestore transaction.
 */
export async function updateUsername(
  user: User,
  currentProfile: PublicUserProfile,
  rawDesired: string
): Promise<{ ok: boolean; profile?: PublicUserProfile; error?: string }> {
  const check = validateUsername(rawDesired);
  if (!check.valid) {
    return { ok: false, error: check.error };
  }

  const nextUsername = check.value;
  if (nextUsername === currentProfile.username) {
    return { ok: true, profile: currentProfile };
  }

  const db = getFirebaseDb();
  const newRef = doc(db, "usernames", nextUsername);
  const oldRef =
    currentProfile.username && USERNAME_REGEX.test(currentProfile.username)
      ? doc(db, "usernames", currentProfile.username)
      : null;
  const userRef = doc(db, "users", user.uid);

  try {
    const taken = await runTransaction(db, async (tx) => {
      const targetSnap = await tx.get(newRef);
      if (targetSnap.exists() && targetSnap.data()?.uid !== user.uid) {
        return true;
      }
      let oldExists = false;
      if (oldRef) {
        const oldSnap = await tx.get(oldRef);
        oldExists = oldSnap.exists() && oldSnap.data()?.uid === user.uid;
      }

      tx.set(newRef, {
        uid: user.uid,
        username: nextUsername,
        shortId: currentProfile.shortId,
        displayName: currentProfile.displayName,
        photoURL: currentProfile.photoURL,
        initial: currentProfile.initial,
        online: true,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (oldRef && oldExists) {
        tx.delete(oldRef);
      }
      tx.update(userRef, {
        username: nextUsername,
        updatedAt: serverTimestamp(),
      });
      return false;
    });

    if (taken) {
      return { ok: false, error: `@${nextUsername} is already taken. Try another.` };
    }

    return {
      ok: true,
      profile: {
        ...currentProfile,
        username: nextUsername,
        online: true,
        lastSeen: Date.now(),
      },
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message.replace(/^Firebase:\s*/i, "")
          : "Could not update username right now.",
    };
  }
}

/**
 * Searches users in real time by `@username` prefix or exact UID / shortId.
 */
export async function searchUsers(
  rawQuery: string,
  excludeUid: string
): Promise<PublicUserProfile[]> {
  const trimmed = rawQuery.trim();
  if (!trimmed) return [];

  const db = getFirebaseDb();
  const col = collection(db, "usernames");
  const lowerHandle = normalizeUsername(trimmed);
  const exactId = trimmed.replace(/^@+/, "");
  const exactShortId = exactId.toUpperCase();

  const results = new Map<string, PublicUserProfile>();
  const tasks: Promise<void>[] = [];

  if (lowerHandle.length >= 1) {
    tasks.push(
      getDocs(
        query(
          col,
          where("username", ">=", lowerHandle),
          where("username", "<=", `${lowerHandle}\uf8ff`),
          limit(10)
        )
      )
        .then((snap) => {
          snap.forEach((d) => {
            const profile = docToPublicProfile(d.data() as Record<string, unknown>);
            if (profile.uid && profile.uid !== excludeUid) {
              results.set(profile.uid, profile);
            }
          });
        })
        .catch((err) => handleFirestoreError(err, OperationType.LIST, "usernames"))
    );
  }

  if (exactId.length >= 6) {
    tasks.push(
      getDocs(query(col, where("uid", "==", exactId), limit(5)))
        .then((snap) => {
          snap.forEach((d) => {
            const profile = docToPublicProfile(d.data() as Record<string, unknown>);
            if (profile.uid && profile.uid !== excludeUid) {
              results.set(profile.uid, profile);
            }
          });
        })
        .catch((err) => handleFirestoreError(err, OperationType.LIST, "usernames"))
    );
  }

  if (/^[A-Z0-9]{6,10}$/.test(exactShortId)) {
    tasks.push(
      getDocs(query(col, where("shortId", "==", exactShortId), limit(5)))
        .then((snap) => {
          snap.forEach((d) => {
            const profile = docToPublicProfile(d.data() as Record<string, unknown>);
            if (profile.uid && profile.uid !== excludeUid) {
              results.set(profile.uid, profile);
            }
          });
        })
        .catch((err) => handleFirestoreError(err, OperationType.LIST, "usernames"))
    );
  }

  await Promise.all(tasks);
  return Array.from(results.values()).slice(0, 10);
}

/**
 * Returns an existing 1-on-1 chat or creates it using deterministic sorted UIDs.
 */
export async function getOrCreateChat(
  me: PublicUserProfile,
  peer: PublicUserProfile
): Promise<string> {
  const db = getFirebaseDb();
  const chatId = getChatId(me.uid, peer.uid);
  const participants = [me.uid, peer.uid].sort() as [string, string];
  const ref = doc(db, "chats", chatId);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const meMeta: ChatParticipantMeta = {
        displayName: me.displayName.slice(0, 100),
        username: me.username.slice(0, 24),
        photoURL: safePhotoUrl(me.photoURL),
        initial: me.initial.slice(0, 2),
      };
      const peerMeta: ChatParticipantMeta = {
        displayName: peer.displayName.slice(0, 100),
        username: peer.username.slice(0, 24),
        photoURL: safePhotoUrl(peer.photoURL),
        initial: peer.initial.slice(0, 2),
      };

      await runTransaction(db, async (tx) => {
        const innerSnap = await tx.get(ref);
        if (innerSnap.exists()) return;
        tx.set(ref, {
          participants,
          participantMeta: {
            [me.uid]: meMeta,
            [peer.uid]: peerMeta,
          },
          lastMessage: "",
          lastMessageId: "",
          lastMessageSenderId: "",
          lastMessageAt: serverTimestamp(),
          unreadCounts: {
            [me.uid]: 0,
            [peer.uid]: 0,
          },
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `chats/${chatId}`);
  }

  return chatId;
}

/**
 * Sends a 1-on-1 message and atomically updates the parent conversation summary + peer unread counter.
 */
export async function sendChatMessage(
  chatId: string,
  sender: PublicUserProfile,
  peerUid: string,
  rawText: string
): Promise<void> {
  const codePoints = Array.from(rawText.trim());
  const text = codePoints.slice(0, 2000).join("");
  if (!text) return;
  const preview = codePoints.slice(0, 500).join("");

  const db = getFirebaseDb();
  const msgRef = doc(collection(db, "chats", chatId, "messages"));
  const chatRef = doc(db, "chats", chatId);

  try {
    const batch = writeBatch(db);
    batch.set(msgRef, {
      senderId: sender.uid,
      text,
      createdAt: serverTimestamp(),
      read: false,
    });
    batch.update(chatRef, {
      [`participantMeta.${sender.uid}`]: {
        displayName: sender.displayName.slice(0, 100),
        username: sender.username.slice(0, 24),
        photoURL: safePhotoUrl(sender.photoURL),
        initial: sender.initial.slice(0, 2),
      },
      lastMessage: preview,
      lastMessageId: msgRef.id,
      lastMessageSenderId: sender.uid,
      lastMessageAt: serverTimestamp(),
      [`unreadCounts.${sender.uid}`]: 0,
      [`unreadCounts.${peerUid}`]: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `chats/${chatId}/messages`);
  }
}

/**
 * Clears the current user's unread count and marks unread peer messages as read.
 */
export async function markChatRead(
  chatId: string,
  myUid: string,
  messages: DirectMessage[]
): Promise<void> {
  const db = getFirebaseDb();
  const chatRef = doc(db, "chats", chatId);

  try {
    const batch = writeBatch(db);
    let touched = false;

    const unreadPeerMsgs = messages.filter(
      (m) => m.senderId !== myUid && !m.read
    );
    for (const msg of unreadPeerMsgs.slice(-50)) {
      batch.update(doc(db, "chats", chatId, "messages", msg.id), {
        read: true,
      });
      touched = true;
    }

    batch.update(chatRef, {
      [`unreadCounts.${myUid}`]: 0,
      updatedAt: serverTimestamp(),
    });
    touched = true;

    if (touched) {
      await batch.commit();
    }
  } catch {
    // Non-critical read receipt race; ignore silently
  }
}

/**
 * Live listener for all conversations involving `myUid`, sorted newest-first client-side.
 */
export function subscribeToChats(
  myUid: string,
  onUpdate: (chats: ChatConversation[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const q = query(
    collection(db, "chats"),
    where("participants", "array-contains", myUid),
    limit(50)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list: ChatConversation[] = [];
      snap.forEach((d) => {
        const raw = d.data() as Record<string, unknown>;
        const participants = Array.isArray(raw.participants)
          ? (raw.participants.map(String) as [string, string])
          : (["", ""] as [string, string]);
        const metaRaw = (raw.participantMeta ?? {}) as Record<
          string,
          Record<string, unknown>
        >;
        const participantMeta: Record<string, ChatParticipantMeta> = {};
        for (const [k, v] of Object.entries(metaRaw)) {
          participantMeta[k] = {
            displayName: String(v?.displayName ?? "Zustt User"),
            username: String(v?.username ?? ""),
            photoURL: safePhotoUrl(
              typeof v?.photoURL === "string" ? v.photoURL : ""
            ),
            initial: String(v?.initial ?? "Z").slice(0, 2).toUpperCase(),
          };
        }
        const unreadRaw = (raw.unreadCounts ?? {}) as Record<string, unknown>;
        const unreadCounts: Record<string, number> = {};
        for (const [k, v] of Object.entries(unreadRaw)) {
          unreadCounts[k] =
            typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0;
        }
        list.push({
          id: d.id,
          participants,
          participantMeta,
          lastMessage: String(raw.lastMessage ?? ""),
          lastMessageId: String(raw.lastMessageId ?? ""),
          lastMessageSenderId: String(raw.lastMessageSenderId ?? ""),
          lastMessageAt: toMillis(raw.lastMessageAt),
          unreadCounts,
          createdAt: toMillis(raw.createdAt),
          updatedAt: toMillis(raw.updatedAt),
        });
      });

      list.sort(
        (a, b) =>
          (b.lastMessageAt ?? b.updatedAt ?? 0) -
          (a.lastMessageAt ?? a.updatedAt ?? 0)
      );
      onUpdate(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, "chats");
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

/**
 * Live listener for the latest 100 messages inside a single 1-on-1 chat.
 */
export function subscribeToMessages(
  chatId: string,
  onUpdate: (messages: DirectMessage[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const q = query(
    collection(db, "chats", chatId, "messages"),
    orderBy("createdAt", "asc"),
    limitToLast(100)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list: DirectMessage[] = [];
      snap.forEach((d) => {
        const raw = d.data() as Record<string, unknown>;
        list.push({
          id: d.id,
          senderId: String(raw.senderId ?? ""),
          text: String(raw.text ?? ""),
          createdAt: toMillis(raw.createdAt),
          read: Boolean(raw.read),
        });
      });
      onUpdate(list);
    },
    (err) => {
      try {
        handleFirestoreError(
          err,
          OperationType.LIST,
          `chats/${chatId}/messages`
        );
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

/**
 * Live online/presence subscription for up to 15 peer usernames visible in the chat list.
 */
export function subscribeToPeerPresence(
  usernames: string[],
  onUpdate: (presenceByUid: Record<string, PublicUserProfile>) => void
): Unsubscribe {
  const unique = Array.from(
    new Set(usernames.filter((u) => u && USERNAME_REGEX.test(u)))
  ).slice(0, 15);

  if (unique.length === 0) {
    return () => undefined;
  }

  const db = getFirebaseDb();
  const stateMap: Record<string, PublicUserProfile> = {};
  const unsubs = unique.map((uname) =>
    onSnapshot(
      doc(db, "usernames", uname),
      (snap) => {
        if (!snap.exists()) return;
        const profile = docToPublicProfile(snap.data() as Record<string, unknown>);
        if (profile.uid) {
          stateMap[profile.uid] = profile;
          onUpdate({ ...stateMap });
        }
      },
      () => {
        // Ignore transient presence listener errors
      }
    )
  );

  return () => {
    unsubs.forEach((fn) => fn());
  };
}

export function formatChatTime(ms: number | null): string {
  if (!ms) return "";
  const date = new Date(ms);
  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();
  if (isToday) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear();
  if (isYesterday) return "Yesterday";
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}
