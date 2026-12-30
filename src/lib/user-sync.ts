import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from "firebase/firestore";
import type { User } from "firebase/auth";
import type { ColorTheme, DailyTasks } from "@/types/room";
import {
  getFirebaseDb,
  handleFirestoreError,
  OperationType,
} from "@/lib/firebase";

export type SyncStatus = "guest" | "syncing" | "synced" | "error";

export interface UserSyncData {
  coins: number;
  welcomeBonusClaimed: boolean;
  theme: ColorTheme;
  dailyTasks: DailyTasks;
  studyStreak: number;
}

function clampInt(val: unknown, fallback: number, min: number, max: number): number {
  if (typeof val !== "number" || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
}

function sanitizeDailyTasks(raw: unknown, fallback: DailyTasks): DailyTasks {
  if (!raw || typeof raw !== "object") return fallback;
  const obj = raw as Record<string, unknown>;
  return {
    openDashboard:
      typeof obj.openDashboard === "boolean"
        ? obj.openDashboard
        : fallback.openDashboard,
    checkRanking:
      typeof obj.checkRanking === "boolean"
        ? obj.checkRanking
        : fallback.checkRanking,
    joinVideoRoom:
      typeof obj.joinVideoRoom === "boolean"
        ? obj.joinVideoRoom
        : fallback.joinVideoRoom,
  };
}

function sanitizeSyncData(
  raw: Record<string, unknown>,
  fallback: UserSyncData
): UserSyncData {
  return {
    coins: clampInt(raw.coins, fallback.coins, 0, 10000000),
    welcomeBonusClaimed:
      typeof raw.welcomeBonusClaimed === "boolean"
        ? raw.welcomeBonusClaimed
        : fallback.welcomeBonusClaimed,
    theme:
      raw.theme === "dark" || raw.theme === "light" ? raw.theme : fallback.theme,
    dailyTasks: sanitizeDailyTasks(raw.dailyTasks, fallback.dailyTasks),
    studyStreak: clampInt(raw.studyStreak, fallback.studyStreak, 0, 100000),
  };
}

function sanitizeDisplayName(name: string | null | undefined): string {
  return (name ?? "").trim().slice(0, 100);
}

function sanitizeEmail(email: string | null | undefined): string {
  const trimmed = (email ?? "").trim().slice(0, 320);
  if (/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(trimmed)) {
    return trimmed;
  }
  return "";
}

/**
 * Loads the user's cloud sync document on login.
 * If this is a brand-new user with no document yet, initializes it with
 * their current guest values (coins defaulting to 65 when untouched).
 */
export async function loadOrInitializeUserSync(
  user: User,
  guestValues: UserSyncData
): Promise<UserSyncData> {
  const db = getFirebaseDb();
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  if (snap.exists()) {
    return sanitizeSyncData(snap.data() as Record<string, unknown>, guestValues);
  }

  const initial: UserSyncData = {
    coins: clampInt(guestValues.coins, 65, 0, 10000000),
    welcomeBonusClaimed: Boolean(guestValues.welcomeBonusClaimed),
    theme: guestValues.theme === "dark" ? "dark" : "light",
    dailyTasks: sanitizeDailyTasks(guestValues.dailyTasks, {
      openDashboard: true,
      checkRanking: true,
      joinVideoRoom: false,
    }),
    studyStreak: clampInt(guestValues.studyStreak, 7, 0, 100000),
  };

  try {
    await setDoc(ref, {
      uid: user.uid,
      displayName: sanitizeDisplayName(user.displayName),
      email: sanitizeEmail(user.email),
      coins: initial.coins,
      welcomeBonusClaimed: initial.welcomeBonusClaimed,
      theme: initial.theme,
      dailyTasks: initial.dailyTasks,
      studyStreak: initial.studyStreak,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }

  return initial;
}

/**
 * Persists updated sync fields to Firestore without overwriting immutable
 * `uid` or `createdAt` fields (or username/presence fields managed by chat.ts).
 */
export async function saveUserSync(
  user: User,
  data: UserSyncData
): Promise<void> {
  const db = getFirebaseDb();
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);

  try {
    await updateDoc(ref, {
      displayName: sanitizeDisplayName(user.displayName),
      email: sanitizeEmail(user.email),
      coins: clampInt(data.coins, 65, 0, 10000000),
      welcomeBonusClaimed: Boolean(data.welcomeBonusClaimed),
      theme: data.theme === "dark" ? "dark" : "light",
      dailyTasks: sanitizeDailyTasks(data.dailyTasks, {
        openDashboard: true,
        checkRanking: true,
        joinVideoRoom: false,
      }),
      studyStreak: clampInt(data.studyStreak, 7, 0, 100000),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

/**
 * Subscribes to live cloud updates for the signed-in user so changes made
 * on another device appear immediately.
 */
export function subscribeToUserSync(
  user: User,
  fallback: UserSyncData,
  onRemoteUpdate: (data: UserSyncData) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      // Skip echoes from our own local pending writes
      if (snap.metadata.hasPendingWrites) return;
      const sanitized = sanitizeSyncData(
        snap.data() as Record<string, unknown>,
        fallback
      );
      onRemoteUpdate(sanitized);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

export function serializeSyncData(data: UserSyncData): string {
  return JSON.stringify({
    coins: clampInt(data.coins, 65, 0, 10000000),
    welcomeBonusClaimed: Boolean(data.welcomeBonusClaimed),
    theme: data.theme === "dark" ? "dark" : "light",
    dailyTasks: {
      openDashboard: Boolean(data.dailyTasks.openDashboard),
      checkRanking: Boolean(data.dailyTasks.checkRanking),
      joinVideoRoom: Boolean(data.dailyTasks.joinVideoRoom),
    },
    studyStreak: clampInt(data.studyStreak, 7, 0, 100000),
  });
}
