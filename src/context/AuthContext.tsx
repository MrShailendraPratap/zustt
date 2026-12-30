"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from "firebase/auth";
import type { Unsubscribe } from "firebase/firestore";
import { useApp } from "@/context/AppContext";
import { getFirebaseAuth, googleProvider } from "@/lib/firebase";
import {
  loadOrInitializeUserSync,
  saveUserSync,
  serializeSyncData,
  subscribeToUserSync,
  type SyncStatus,
  type UserSyncData,
} from "@/lib/user-sync";
import {
  ensureUserDirectoryProfile,
  subscribeToChats,
  updateUsername as updateUsernameInDb,
  updateUserPresence,
} from "@/lib/chat";
import type { PublicUserProfile } from "@/types/chat";

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  showOpenInBrowser?: boolean;
}

interface AuthContextValue {
  user: User | null;
  userProfile: PublicUserProfile | null;
  authReady: boolean;
  syncStatus: SyncStatus;
  syncError: string | null;
  totalUnread: number;
  authModalOpen: boolean;
  openAuthModal: (mode?: "signin" | "signup") => void;
  closeAuthModal: () => void;
  authModalMode: "signin" | "signup";
  signInWithEmail: (email: string, password: string) => Promise<AuthActionResult>;
  signUpWithEmail: (
    email: string,
    password: string,
    displayName?: string
  ) => Promise<AuthActionResult>;
  signInWithGoogle: () => Promise<AuthActionResult>;
  resetPassword: (email: string) => Promise<AuthActionResult>;
  changeUsername: (desired: string) => Promise<AuthActionResult>;
  logOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function formatAuthError(err: unknown): {
  message: string;
  showOpenInBrowser?: boolean;
} {
  const code =
    err && typeof err === "object" && "code" in err
      ? String((err as { code?: unknown }).code)
      : "";

  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
      return { message: "Incorrect email or password. Please try again." };
    case "auth/user-not-found":
      return { message: "No account found with this email address." };
    case "auth/email-already-in-use":
      return {
        message: "An account already exists with this email. Try signing in instead.",
      };
    case "auth/weak-password":
      return { message: "Password must be at least 6 characters long." };
    case "auth/invalid-email":
      return { message: "Please enter a valid email address." };
    case "auth/too-many-requests":
      return {
        message: "Too many attempts. Please wait a moment and try again.",
      };
    case "auth/operation-not-allowed":
      return {
        message:
          "Email/Password sign-in is not enabled yet in Firebase Console. Please enable it under Authentication > Sign-in method, or use Continue with Google.",
      };
    case "auth/network-request-failed":
      return {
        message: "Network error. Please check your connection and try again.",
      };
    case "auth/popup-blocked":
      return {
        message:
          "Popup was blocked by your browser. Please allow popups or open Zustt in a standalone browser tab.",
        showOpenInBrowser: true,
      };
    case "auth/popup-closed-by-user":
      return {
        message: "Sign-in window was closed before completing.",
        showOpenInBrowser: true,
      };
    case "auth/cancelled-popup-request":
      return {
        message: "Another sign-in request was opened. Please try again.",
        showOpenInBrowser: true,
      };
    case "auth/unauthorized-domain":
      return {
        message:
          "This domain is not yet authorized for Google Sign-In. Please open Zustt on zustt.vercel.app or localhost.",
        showOpenInBrowser: true,
      };
    default: {
      const msg =
        err instanceof Error ? err.message : "Authentication failed. Please try again.";
      return { message: msg.replace(/^Firebase:\s*/i, "") };
    }
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { state, hydrated, applyCloudSync, showToast } = useApp();

  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<PublicUserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("guest");
  const [syncError, setSyncError] = useState<string | null>(null);
  const [totalUnread, setTotalUnread] = useState(0);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<"signin" | "signup">("signin");

  const hydratedUidRef = useRef<string | null>(null);
  const userProfileRef = useRef<PublicUserProfile | null>(null);
  const lastSyncedJsonRef = useRef<string>("");
  const latestStateRef = useRef<UserSyncData>({
    coins: state.coins,
    welcomeBonusClaimed: state.welcomeBonusClaimed,
    theme: state.colorTheme,
    dailyTasks: state.dailyTasks,
    studyStreak: state.studyStreak,
  });

  useEffect(() => {
    userProfileRef.current = userProfile;
  }, [userProfile]);

  useEffect(() => {
    latestStateRef.current = {
      coins: state.coins,
      welcomeBonusClaimed: state.welcomeBonusClaimed,
      theme: state.colorTheme,
      dailyTasks: state.dailyTasks,
      studyStreak: state.studyStreak,
    };
  }, [
    state.coins,
    state.welcomeBonusClaimed,
    state.colorTheme,
    state.dailyTasks,
    state.studyStreak,
  ]);

  const currentSyncData: UserSyncData = useMemo(
    () => ({
      coins: state.coins,
      welcomeBonusClaimed: state.welcomeBonusClaimed,
      theme: state.colorTheme,
      dailyTasks: state.dailyTasks,
      studyStreak: state.studyStreak,
    }),
    [
      state.coins,
      state.welcomeBonusClaimed,
      state.colorTheme,
      state.dailyTasks,
      state.studyStreak,
    ]
  );

  // Listen to Firebase Auth state and load/subscribe Firestore user doc + chat unread count
  useEffect(() => {
    if (!hydrated) return;

    const auth = getFirebaseAuth();
    let unsubscribeDoc: Unsubscribe | null = null;
    let unsubscribeChats: Unsubscribe | null = null;
    let cancelled = false;

    const unsubscribeAuth = onAuthStateChanged(auth, async (nextUser) => {
      unsubscribeDoc?.();
      unsubscribeDoc = null;
      unsubscribeChats?.();
      unsubscribeChats = null;

      // Keep anonymous room-guest sessions isolated from account sync, coins, and 1-on-1 Chats
      if (!nextUser || nextUser.isAnonymous) {
        setUser(null);
        setAuthReady(true);
        hydratedUidRef.current = null;
        lastSyncedJsonRef.current = "";
        setUserProfile(null);
        setTotalUnread(0);
        setSyncStatus("guest");
        setSyncError(null);
        return;
      }

      setUser(nextUser);
      setAuthReady(true);

      setSyncStatus("syncing");
      setSyncError(null);

      try {
        const guestSnapshot = latestStateRef.current;
        const resolved = await loadOrInitializeUserSync(nextUser, guestSnapshot);
        if (cancelled) return;

        lastSyncedJsonRef.current = serializeSyncData(resolved);
        hydratedUidRef.current = nextUser.uid;
        applyCloudSync(resolved);
        setSyncStatus("synced");

        // Ensure unique @username & short ID directory entry + mark online
        ensureUserDirectoryProfile(nextUser)
          .then((profile) => {
            if (!cancelled) {
              setUserProfile(profile);
            }
          })
          .catch(() => {
            // Non-blocking: retried on next sign-in or profile action
          });

        // Subscribe for live updates from other devices
        unsubscribeDoc = subscribeToUserSync(
          nextUser,
          resolved,
          (remoteData) => {
            if (cancelled) return;
            const serialized = serializeSyncData(remoteData);
            if (serialized === lastSyncedJsonRef.current) return;
            lastSyncedJsonRef.current = serialized;
            applyCloudSync(remoteData);
            setSyncStatus("synced");
          },
          (err) => {
            if (cancelled) return;
            setSyncStatus("error");
            setSyncError(
              err instanceof Error ? err.message : "Failed to sync from cloud."
            );
          }
        );

        // Live global unread count for sidebar & bottom navbar badges
        unsubscribeChats = subscribeToChats(
          nextUser.uid,
          (chats) => {
            if (cancelled) return;
            const sum = chats.reduce(
              (acc, c) => acc + (c.unreadCounts[nextUser.uid] ?? 0),
              0
            );
            setTotalUnread(sum);
          },
          () => {
            // Ignore transient unread listener error
          }
        );
      } catch (err) {
        if (cancelled) return;
        hydratedUidRef.current = null;
        setSyncStatus("error");
        setSyncError(
          err instanceof Error ? err.message : "Unable to load cloud data."
        );
      }
    });

    return () => {
      cancelled = true;
      unsubscribeDoc?.();
      unsubscribeChats?.();
      unsubscribeAuth();
    };
  }, [hydrated, applyCloudSync]);

  // Presence updates on tab visibility / page hide
  useEffect(() => {
    if (!user || !userProfile?.username) return;
    const uid = user.uid;
    const username = userProfile.username;

    const handleVisibility = () => {
      void updateUserPresence(uid, username, document.visibilityState === "visible");
    };
    const handlePageHide = () => {
      void updateUserPresence(uid, username, false);
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pagehide", handlePageHide);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pagehide", handlePageHide);
    };
  }, [user, userProfile?.username]);

  // Automatically save changes to Firestore when signed in
  useEffect(() => {
    if (!user || !hydrated) return;
    if (hydratedUidRef.current !== user.uid) return;

    const serialized = serializeSyncData(currentSyncData);
    if (serialized === lastSyncedJsonRef.current) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSyncStatus("syncing");
      setSyncError(null);
      try {
        await saveUserSync(user, currentSyncData);
        if (cancelled) return;
        lastSyncedJsonRef.current = serialized;
        setSyncStatus("synced");
      } catch (err) {
        if (cancelled) return;
        setSyncStatus("error");
        setSyncError(
          err instanceof Error ? err.message : "Failed to save changes."
        );
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [user, hydrated, currentSyncData]);

  const openAuthModal = useCallback((mode: "signin" | "signup" = "signin") => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      try {
        await signInWithEmailAndPassword(getFirebaseAuth(), email.trim(), password);
        showToast("Signed in! Syncing your data...", "success");
        setAuthModalOpen(false);
        return { ok: true };
      } catch (err) {
        const formatted = formatAuthError(err);
        return { ok: false, error: formatted.message };
      }
    },
    [showToast]
  );

  const signUpWithEmail = useCallback(
    async (
      email: string,
      password: string,
      displayName?: string
    ): Promise<AuthActionResult> => {
      try {
        const cred = await createUserWithEmailAndPassword(
          getFirebaseAuth(),
          email.trim(),
          password
        );
        const trimmedName = displayName?.trim();
        if (trimmedName) {
          await updateProfile(cred.user, {
            displayName: trimmedName.slice(0, 100),
          });
        }
        showToast("Account created! Cloud sync enabled.", "success");
        setAuthModalOpen(false);
        return { ok: true };
      } catch (err) {
        const formatted = formatAuthError(err);
        return { ok: false, error: formatted.message };
      }
    },
    [showToast]
  );

  const signInWithGoogle = useCallback(async (): Promise<AuthActionResult> => {
    if (typeof window !== "undefined") {
      const standaloneUrl = new URL(window.location.href);
      if (standaloneUrl.hostname === "127.0.0.1") {
        standaloneUrl.hostname = "localhost";
        window.location.replace(standaloneUrl.toString());
        return { ok: false, error: "Redirecting to localhost for Google Sign-In..." };
      }
    }

    try {
      await signInWithPopup(getFirebaseAuth(), googleProvider);
      showToast("Signed in with Google!", "success");
      setAuthModalOpen(false);
      return { ok: true };
    } catch (err) {
      const formatted = formatAuthError(err);
      return {
        ok: false,
        error: formatted.message,
        showOpenInBrowser: formatted.showOpenInBrowser,
      };
    }
  }, [showToast]);

  const resetPassword = useCallback(
    async (email: string): Promise<AuthActionResult> => {
      try {
        await sendPasswordResetEmail(getFirebaseAuth(), email.trim());
        return { ok: true };
      } catch (err) {
        const formatted = formatAuthError(err);
        return { ok: false, error: formatted.message };
      }
    },
    []
  );

  const changeUsername = useCallback(
    async (desired: string): Promise<AuthActionResult> => {
      if (!user) {
        return { ok: false, error: "Please sign in first." };
      }
      const current =
        userProfileRef.current ?? (await ensureUserDirectoryProfile(user));
      const res = await updateUsernameInDb(user, current, desired);
      if (!res.ok || !res.profile) {
        return { ok: false, error: res.error ?? "Unable to update username." };
      }
      setUserProfile(res.profile);
      showToast(`Username updated to @${res.profile.username}`, "success");
      return { ok: true };
    },
    [user, showToast]
  );

  const logOut = useCallback(async () => {
    try {
      const current = userProfileRef.current;
      if (user && current?.username) {
        await updateUserPresence(user.uid, current.username, false);
      }
      await signOut(getFirebaseAuth());
      showToast("Signed out. Switched to Guest Mode.", "info");
    } catch {
      showToast("Unable to sign out right now.", "error");
    }
  }, [user, showToast]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      userProfile,
      authReady,
      syncStatus,
      syncError,
      totalUnread,
      authModalOpen,
      openAuthModal,
      closeAuthModal,
      authModalMode,
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      resetPassword,
      changeUsername,
      logOut,
    }),
    [
      user,
      userProfile,
      authReady,
      syncStatus,
      syncError,
      totalUnread,
      authModalOpen,
      openAuthModal,
      closeAuthModal,
      authModalMode,
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      resetPassword,
      changeUsername,
      logOut,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
