"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  Plus,
  X,
  Lock,
  BookOpen,
  MessageSquare,
  Compass,
  User,
  Play,
  LogIn,
  LogOut,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import type { CategoryFilter, Room, RoomMode } from "@/types/room";
import { Avatar } from "@/components/Avatar";
import { SyncStatusBadge } from "@/components/SyncStatusBadge";
import { ChatsView } from "@/components/ChatsView";
import { ProfileIdentityCard } from "@/components/ProfileIdentityCard";
import { CreateRoomModal } from "@/components/CreateRoomModal";
import { JoinRoomModal } from "@/components/JoinRoomModal";
import { SearchModal } from "@/components/SearchModal";
import { PinPromptModal } from "@/components/PinPromptModal";
import {
  deleteRoomCompletely,
  ensureRoomAuthUser,
  extractRoomIdFromInput,
  isAlreadyRoomMemberOrHost,
  isRoomExpiredAt,
  joinPrivateRoomWithPassword,
  lookupExistingRoom,
  subscribeToActiveLiveRooms,
  type RoomDirectoryInfo,
} from "@/lib/room-sync";

type ShellTab = "zustt" | "study" | "chats" | "discover" | "me";

interface AppModalState {
  title: string;
  desc: string;
  gradient: string;
  emoji: string;
  badge?: string;
  primaryLabel: string;
  onPrimary: () => void;
}

const STUDY_GRADIENTS = [
  "linear-gradient(135deg, #0ea5e9 0%, #2563eb 100%)",
  "linear-gradient(135deg, #ec4899 0%, #f97316 100%)",
  "linear-gradient(135deg, #10b981 0%, #0d9488 100%)",
  "linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)",
  "linear-gradient(135deg, #4f46e5 0%, #7c3aed 55%, #ec4899 100%)",
  "linear-gradient(135deg, #f59e0b 0%, #ef4444 100%)",
];

const STUDY_EMOJIS = ["⏳", "📝", "💻", "🎧", "📺", "💬"];

const CATEGORY_PILLS: CategoryFilter[] = [
  "All",
  "Friends",
  "Music",
  "Video",
  "Game",
  "Chats",
];

export function LobbyView() {
  const router = useRouter();
  const {
    state,
    hydrated,
    addCoins,
    toggleColorTheme,
    setWelcomeBonusClaimed,
    setDailyTask,
    unlockRoom,
    showToast,
  } = useApp();
  const { user, userProfile, syncStatus, syncError, totalUnread, openAuthModal, logOut } =
    useAuth();

  const [activeTab, setActiveTab] = useState<ShellTab>("zustt");
  const [category, setCategory] = useState<CategoryFilter>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [welcomeVisible, setWelcomeVisible] = useState(true);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [modal, setModal] = useState<AppModalState | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [createInitialMode, setCreateInitialMode] = useState<RoomMode>("Video");
  const [searchOpen, setSearchOpen] = useState(false);
  const [pendingPinRoom, setPendingPinRoom] = useState<Room | null>(null);
  const [pendingPasswordRoom, setPendingPasswordRoom] = useState<RoomDirectoryInfo | null>(null);
  const [liveRooms, setLiveRooms] = useState<RoomDirectoryInfo[]>([]);

  const mobileProfileMenuRef = useRef<HTMLDivElement>(null);
  const desktopProfileMenuRef = useRef<HTMLDivElement>(null);
  const checkedRoomParamRef = useRef<string | null>(null);
  const cleanedExpiredIdsRef = useRef<Set<string>>(new Set());

  // Real-time subscription to active, non-expired Firestore rooms ONLY (never mock/sample rooms)
  useEffect(() => {
    let cancelled = false;
    let unsub: (() => void) | null = null;

    const cleanupExpiredOnce = (ids: string[]) => {
      for (const id of ids) {
        if (cleanedExpiredIdsRef.current.has(id)) continue;
        cleanedExpiredIdsRef.current.add(id);
        void deleteRoomCompletely(id, user?.uid ?? "", true);
      }
    };

    void (async () => {
      const authUser = user ?? (await ensureRoomAuthUser());
      if (cancelled || !authUser) return;
      unsub = subscribeToActiveLiveRooms(
        (rooms) => {
          if (!cancelled) setLiveRooms(rooms);
        },
        () => {
          if (!cancelled) setLiveRooms([]);
        },
        (expiredIds) => {
          if (!cancelled) cleanupExpiredOnce(expiredIds);
        }
      );
    })();

    const expiryTimer = window.setInterval(() => {
      const nowMs = Date.now();
      setLiveRooms((prev) => {
        const expiredIds: string[] = [];
        const active: RoomDirectoryInfo[] = [];
        for (const r of prev) {
          if (isRoomExpiredAt(r.expiresAt, nowMs)) {
            expiredIds.push(r.roomId);
          } else {
            active.push(r);
          }
        }
        if (expiredIds.length > 0) {
          cleanupExpiredOnce(expiredIds);
          return active;
        }
        return prev;
      });
    }, 30000);

    return () => {
      cancelled = true;
      window.clearInterval(expiryTimer);
      unsub?.();
    };
  }, [user]);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        mobileProfileMenuRef.current?.contains(target) ||
        desktopProfileMenuRef.current?.contains(target)
      ) {
        return;
      }
      setProfileMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [profileMenuOpen]);

  // Support shareable links like https://zustt.vercel.app/?room=6085657 (StrictMode-safe)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const rawParam = new URLSearchParams(window.location.search).get("room")?.trim() ?? "";
    if (!rawParam) return;
    if (checkedRoomParamRef.current === rawParam) return;
    checkedRoomParamRef.current = rawParam;

    const cleanId = extractRoomIdFromInput(rawParam);
    if (!cleanId) {
      window.history.replaceState(null, "", "/");
      showToast("Room not found or has ended", "error");
      return;
    }

    let cancelled = false;
    void (async () => {
      const authUser = await ensureRoomAuthUser((msg) => {
        if (!cancelled) showToast(msg, "warning");
      });
      if (cancelled) return;
      if (!authUser) {
        window.history.replaceState(null, "", "/");
        return;
      }
      const res = await lookupExistingRoom(cleanId);
      if (cancelled) return;
      if (res.status === "active") {
        if (res.info.isPrivate) {
          const alreadyMember = await isAlreadyRoomMemberOrHost(cleanId);
          if (cancelled) return;
          if (!alreadyMember) {
            window.history.replaceState(null, "", "/");
            setPendingPasswordRoom(res.info);
            return;
          }
        }
        router.replace(`/room/${encodeURIComponent(cleanId)}`);
        return;
      }
      window.history.replaceState(null, "", "/");
      showToast("Room not found or has ended", "error");
    })();

    return () => {
      cancelled = true;
    };
  }, [router, showToast]);

  const isDark = state.colorTheme === "dark";

  const accountName = useMemo(() => {
    if (user?.displayName?.trim()) return user.displayName.trim();
    if (user?.email) return user.email.split("@")[0];
    return state.currentUser.name;
  }, [user, state.currentUser.name]);

  const accountInitials = useMemo(() => {
    if (user) {
      const src = user.displayName?.trim() || user.email || "Z";
      const parts = src.split(/[\s._-]+/).filter(Boolean);
      if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
      return src.slice(0, 2).toUpperCase();
    }
    return state.currentUser.initials;
  }, [user, state.currentUser.initials]);

  const completedTasksCount =
    Number(state.dailyTasks.openDashboard) +
    Number(state.dailyTasks.checkRanking) +
    Number(state.dailyTasks.joinVideoRoom);

  const filteredLiveRooms = useMemo(() => {
    let base = liveRooms;
    if (category !== "All") {
      if (category === "Video") {
        base = base.filter((r) => r.mode === "Video");
      } else {
        base = base.filter((r) => r.tag === category);
      }
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      base = base.filter(
        (r) =>
          r.title.toLowerCase().includes(q) ||
          r.hostName.toLowerCase().includes(q) ||
          r.roomId.includes(q) ||
          r.tag.toLowerCase().includes(q)
      );
    }
    return base;
  }, [liveRooms, category, searchQuery]);

  const primaryLiveRoom = liveRooms[0] ?? null;

  const closeModal = () => setModal(null);

  const openInfoModal = (
    title: string,
    desc: string,
    emoji: string,
    gradient = "linear-gradient(135deg,#0B1942,#2563eb)"
  ) => {
    setModal({
      title,
      desc,
      emoji,
      gradient,
      primaryLabel: "Awesome",
      onPrimary: closeModal,
    });
  };

  const openCoinModal = () => {
    setModal({
      title: "Zustt Coins",
      desc: `Current balance: ${state.coins} coins.\nTap below to claim a quick +50 daily bonus!`,
      emoji: "🪙",
      gradient: "linear-gradient(135deg,#f59e0b,#ea580c)",
      primaryLabel: "Claim +50 Coins",
      onPrimary: () => {
        addCoins(50, "Daily bonus claimed");
        closeModal();
      },
    });
  };

  const openWelcomeModal = () => {
    const claimed = state.welcomeBonusClaimed;
    setModal({
      title: "Welcome To Zustt room",
      desc: claimed
        ? "You have already claimed your +100 starter coins. Enjoy studying!"
        : "Welcome aboard! Claim your +100 starter coins to jumpstart your study streak.",
      emoji: "🎁",
      gradient: "linear-gradient(135deg,#06b6d4,#2563eb)",
      primaryLabel: claimed ? "Close" : "Claim +100 Coins",
      onPrimary: () => {
        if (claimed) {
          closeModal();
          return;
        }
        setWelcomeBonusClaimed(true);
        setWelcomeVisible(false);
        addCoins(100, "Starter gift claimed");
        openInfoModal(
          "Gift Claimed!",
          "+100 starter coins have been added to your Zustt wallet.",
          "✨",
          "linear-gradient(135deg,#10b981,#0ea5e9)"
        );
      },
    });
  };

  const handleEnterRoom = (room: Room) => {
    const needsPin =
      room.settings.hasPassword &&
      room.hostId !== state.currentUser.id &&
      !state.unlockedRoomIds.includes(room.id);

    closeModal();
    if (needsPin) {
      setPendingPinRoom(room);
      return;
    }
    router.push(`/room/${room.id}`);
  };

  const handleClickLiveRoom = async (info: RoomDirectoryInfo) => {
    if (!info.isPrivate) {
      router.push(`/room/${info.roomId}`);
      return;
    }
    const authUser = user ?? (await ensureRoomAuthUser((msg) => showToast(msg, "warning")));
    if (!authUser) {
      showToast("Please sign in to join this private room.", "error");
      return;
    }
    const alreadyMember = await isAlreadyRoomMemberOrHost(info.roomId);
    if (alreadyMember) {
      router.push(`/room/${info.roomId}`);
      return;
    }
    setPendingPasswordRoom(info);
  };

  const openRoomModal = (room: Room, idx = 0) => {
    const gradient =
      room.settings.mode === "Video" && room.isFeatured
        ? "linear-gradient(135deg, #4f46e5 0%, #7c3aed 50%, #ec4899 100%)"
        : STUDY_GRADIENTS[idx % STUDY_GRADIENTS.length];
    const emoji =
      room.settings.tag === "Music"
        ? "🎧"
        : room.settings.tag === "Game"
        ? "🎮"
        : room.settings.mode === "Video"
        ? "📺"
        : STUDY_EMOJIS[idx % STUDY_EMOJIS.length];

    setModal({
      title: room.settings.title,
      desc: `${room.description ?? room.settings.announcement}\n\nHost: ${room.hostName} • Video ID: ${room.id} • ${room.viewerCount} online`,
      gradient,
      emoji,
      badge: `${room.viewerCount} Online`,
      primaryLabel: "Enter Room",
      onPrimary: () => {
        if (!state.dailyTasks.joinVideoRoom) {
          setDailyTask("joinVideoRoom", true);
          addCoins(50, "Joined room task bonus");
        } else {
          addCoins(20, "Joined room bonus");
        }
        handleEnterRoom(room);
      },
    });
  };

  const handleOpenCreate = (mode: RoomMode = "Video") => {
    setCreateInitialMode(mode);
    setCreateOpen(true);
  };

  const switchTab = (tab: ShellTab) => {
    setActiveTab(tab);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const navBtnClass = (tab: ShellTab) =>
    activeTab === tab
      ? "w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition-all bg-sky-100/80 dark:bg-cyan-500/15 text-blue-700 dark:text-cyan-300 shadow-sm"
      : "w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition-all text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5";

  return (
    <div className="min-h-screen max-w-[1600px] mx-auto flex relative">
      {/* 1. LEFT FIXED SIDEBAR (Desktop >= 768px, proportional width on md/lg/xl) */}
      <aside className="hidden md:flex sticky top-0 left-0 z-30 h-screen w-[184px] lg:w-[220px] xl:w-[240px] shrink-0 bg-white/92 dark:bg-[#0B132B]/95 backdrop-blur-xl border-r border-slate-200/70 dark:border-white/10 flex-col justify-between p-3 lg:p-4">
        <div className="space-y-6">
          {/* Brand Header (Custom Uploaded Zustt Logo) */}
          <button
            type="button"
            onClick={() => switchTab("zustt")}
            className="w-full flex items-center gap-3 px-2 py-2 rounded-2xl hover:bg-sky-50 dark:hover:bg-white/5 transition text-left"
          >
            <img
              src="/icons/zustt-logo.png"
              alt="Zustt logo"
              className="w-10 h-10 rounded-xl object-contain shadow-md shrink-0"
            />
            <div>
              <span className="font-display text-2xl font-bold tracking-tight bg-gradient-to-r from-[#0B1942] via-blue-600 to-cyan-500 dark:from-white dark:via-cyan-300 dark:to-orange-300 bg-clip-text text-transparent">
                Zustt
              </span>
              <p className="text-[11px] font-medium text-slate-400 -mt-1">
                Study &amp; Video Hub
              </p>
            </div>
          </button>

          {/* Primary Navigation Tabs */}
          <nav aria-label="Sidebar navigation" className="space-y-1.5">
            <button
              type="button"
              onClick={() => switchTab("zustt")}
              className={navBtnClass("zustt")}
            >
              <span className="flex items-center gap-3">
                <img
                  src="/icons/zustt-logo.png"
                  alt=""
                  className="w-5 h-5 shrink-0 rounded-md object-contain"
                />
                <span>Zustt</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => switchTab("study")}
              className={navBtnClass("study")}
            >
              <span className="flex items-center gap-3">
                <BookOpen className="w-5 h-5 shrink-0" />
                <span>Live Room</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => switchTab("chats")}
              className={navBtnClass("chats")}
            >
              <span className="flex items-center gap-3">
                <MessageSquare className="w-5 h-5 shrink-0" />
                <span>Chats</span>
              </span>
              {user ? (
                totalUnread > 0 && (
                  <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[11px] font-bold flex items-center justify-center shadow-sm">
                    {totalUnread > 99 ? "99+" : totalUnread}
                  </span>
                )
              ) : (
                <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[11px] font-bold flex items-center justify-center shadow-sm">
                  2
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => switchTab("discover")}
              className={navBtnClass("discover")}
            >
              <span className="flex items-center gap-3">
                <Compass className="w-5 h-5 shrink-0" />
                <span>Discover</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => switchTab("me")}
              className={navBtnClass("me")}
            >
              <span className="flex items-center gap-3">
                <User className="w-5 h-5 shrink-0" />
                <span>Me</span>
              </span>
            </button>
          </nav>
        </div>

        {/* Bottom Account Sync & Theme Switch */}
        <div className="pt-3 border-t border-slate-200/70 dark:border-white/10 space-y-2.5">
          <div className="rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 p-2.5 space-y-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-full bg-[#0B1942] dark:bg-cyan-500 text-white dark:text-slate-950 text-[11px] font-bold flex items-center justify-center shrink-0">
                {accountInitials}
              </span>
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                  {user ? accountName : "Guest Mode"}
                </p>
                <div className="flex items-center gap-1.5 min-w-0">
                  <SyncStatusBadge status={syncStatus} compact className="shrink-0" />
                  {user?.email && (
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      {user.email}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {user ? (
              <button
                type="button"
                onClick={logOut}
                className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-xl bg-white dark:bg-white/10 hover:bg-rose-50 dark:hover:bg-rose-500/20 border border-slate-200/80 dark:border-white/10 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:text-rose-600 dark:hover:text-rose-300 transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal("signin")}
                className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-[11px] font-bold shadow-sm hover:opacity-95 active:scale-[0.99] transition"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={toggleColorTheme}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200/70 dark:hover:bg-white/10 transition text-sm font-semibold text-slate-700 dark:text-slate-200"
          >
            <span className="flex items-center gap-2.5">
              <span className="text-base">{isDark ? "☀️" : "🌙"}</span>
              <span>{isDark ? "Light Mode" : "Dark Mode"}</span>
            </span>
            <span className="w-9 h-5 rounded-full bg-slate-300 dark:bg-cyan-500 p-0.5 flex items-center transition-colors">
              <span
                className={`w-4 h-4 rounded-full bg-white shadow transform transition-transform ${
                  isDark ? "translate-x-4" : "translate-x-0"
                }`}
              />
            </span>
          </button>
        </div>
      </aside>

      {/* 2. CENTER MAIN AREA (Fluid) */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Header Bar (< lg) — Clean avatar, coin pill, Season, Events, Theme toggle */}
        <header className="md:hidden sticky top-0 z-30 backdrop-blur-md bg-white/88 dark:bg-[#0B132B]/88 border-b border-slate-200/60 dark:border-white/10 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2 max-w-md mx-auto">
            <div className="flex items-center gap-2.5">
              <div ref={mobileProfileMenuRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((prev) => !prev)}
                  aria-label="Open account menu"
                  aria-expanded={profileMenuOpen}
                  className="relative shrink-0 focus:outline-none"
                >
                  <img
                    src="/images/avatar-ranking.jpg"
                    alt={accountName}
                    className="w-10 h-10 rounded-full object-cover ring-2 ring-cyan-400 shadow-sm bg-white"
                  />
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-[#0B132B] ${
                      syncStatus === "syncing"
                        ? "bg-sky-400"
                        : syncStatus === "error"
                        ? "bg-rose-500"
                        : "bg-emerald-400"
                    }`}
                  />
                </button>

                {profileMenuOpen && (
                  <div className="absolute left-0 top-12 w-60 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 shadow-xl p-3 space-y-2.5 z-50">
                    <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100 dark:border-white/10">
                      <span className="w-8 h-8 rounded-full bg-[#0B1942] dark:bg-cyan-500 text-white dark:text-slate-950 text-xs font-bold flex items-center justify-center shrink-0">
                        {accountInitials}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {user ? accountName : "Guest Mode"}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {user?.email ?? "Sign in to sync across devices"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        Cloud Sync
                      </span>
                      <SyncStatusBadge status={syncStatus} compact />
                    </div>
                    {syncError && (
                      <p className="text-[10px] text-rose-600 dark:text-rose-300 truncate" title={syncError}>
                        {syncError}
                      </p>
                    )}

                    <div className="space-y-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          switchTab("me");
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200/70 dark:hover:bg-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 transition"
                      >
                        <User className="w-3.5 h-3.5" />
                        <span>View Profile</span>
                      </button>

                      {user ? (
                        <button
                          type="button"
                          onClick={() => {
                            setProfileMenuOpen(false);
                            void logOut();
                          }}
                          className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 text-xs font-bold text-rose-700 dark:text-rose-300 transition"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Sign Out</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setProfileMenuOpen(false);
                            openAuthModal("signin");
                          }}
                          className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-xs font-bold text-white shadow-sm hover:opacity-95 transition"
                        >
                          <LogIn className="w-3.5 h-3.5" />
                          <span>Sign In</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={openCoinModal}
                title="Manage & claim Zustt Coins"
                className="flex items-center gap-1.5 bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-500/20 dark:to-orange-500/20 border border-amber-200 dark:border-amber-400/30 rounded-full px-2.5 py-1 shadow-sm active:scale-95 transition"
              >
                <span className="w-5 h-5 rounded-full bg-gradient-to-br from-amber-300 to-orange-500 flex items-center justify-center text-[11px] font-black text-white shadow-inner">
                  🪙
                </span>
                <span className="font-display font-bold text-sm text-amber-900 dark:text-amber-200 tabular-nums">
                  {hydrated ? state.coins : 65}
                </span>
                <span className="w-4 h-4 rounded-full bg-orange-500 text-white text-xs font-black flex items-center justify-center leading-none">
                  +
                </span>
              </button>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() =>
                  openInfoModal(
                    "Season Pass",
                    "Complete daily study streaks to unlock exclusive avatars and badge frames!",
                    "🏆"
                  )
                }
                className="flex flex-col items-center px-2 py-1 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 transition"
              >
                <span className="text-lg leading-none">🎄</span>
                <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 mt-0.5">
                  Season
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  openInfoModal(
                    "Live Events",
                    "Join weekend Quiz & Focus Marathons to win extra rewards!",
                    "⭐"
                  )
                }
                className="flex flex-col items-center px-2 py-1 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 transition"
              >
                <span className="text-lg leading-none">⭐</span>
                <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 mt-0.5">
                  Events
                </span>
              </button>

              <button
                type="button"
                onClick={toggleColorTheme}
                aria-label="Toggle Light/Dark Theme"
                className="w-9 h-9 rounded-full bg-slate-100 dark:bg-white/10 border border-slate-200 dark:border-white/10 flex items-center justify-center text-lg active:scale-95 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <span>{isDark ? "☀️" : "🌙"}</span>
              </button>
            </div>
          </div>
        </header>

        {/* Desktop Sticky Top Header Bar (md+ >= 768px) — Search, Coin Pill, Profile Pill Dropdown */}
        <header className="hidden md:flex sticky top-0 z-30 h-[72px] backdrop-blur-xl bg-white/82 dark:bg-[#0B132B]/82 border-b border-slate-200/70 dark:border-white/10 px-4 lg:px-6 xl:px-8 items-center justify-between gap-3 lg:gap-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!searchQuery.trim()) {
                setSearchOpen(true);
              } else {
                setActiveTab("study");
              }
            }}
            className="relative flex-1 max-w-xl"
          >
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search study rooms, friends, tasks..."
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-slate-100/90 dark:bg-white/5 border border-transparent focus:border-cyan-400 focus:bg-white dark:focus:bg-[#0E1730] outline-none text-sm transition text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
            />
          </form>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={openCoinModal}
              title="Manage & claim Zustt Coins"
              className="flex items-center gap-2 bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-500/15 dark:to-orange-500/15 border border-amber-200/90 dark:border-amber-400/30 rounded-full pl-2 pr-2.5 py-1.5 shadow-sm hover:scale-105 active:scale-95 transition"
            >
              <span className="w-6 h-6 rounded-full bg-gradient-to-br from-amber-300 to-orange-500 flex items-center justify-center text-xs shadow-inner">
                🪙
              </span>
              <span className="font-display font-bold text-sm text-amber-900 dark:text-amber-200 tabular-nums">
                {hydrated ? state.coins : 65}
              </span>
              <span className="w-5 h-5 rounded-full bg-orange-500 text-white text-xs font-black flex items-center justify-center leading-none">
                +
              </span>
            </button>

            <div ref={desktopProfileMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((prev) => !prev)}
                aria-expanded={profileMenuOpen}
                aria-label="Open account menu"
                className="flex items-center gap-2 min-[900px]:gap-2.5 pl-1 pr-1 min-[900px]:pl-1.5 min-[900px]:pr-3 py-1 rounded-full bg-white dark:bg-white/5 border border-slate-200/80 dark:border-white/10 shadow-sm hover:border-sky-300 dark:hover:border-cyan-400/40 transition"
              >
                <Avatar
                  initials={accountInitials}
                  color="#0B1942"
                  ringColor="#22d3ee"
                  size="xs"
                  className="!w-8 !h-8 !text-xs"
                />
                <span className="hidden min-[900px]:inline text-sm font-semibold text-slate-700 dark:text-slate-200 max-w-[120px] truncate">
                  {accountName}
                </span>
                <span className="hidden min-[900px]:inline-flex">
                  <SyncStatusBadge status={syncStatus} compact />
                </span>
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 top-12 w-64 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 shadow-xl p-3.5 space-y-3 z-50">
                  <div className="flex items-center gap-2.5 pb-2.5 border-b border-slate-100 dark:border-white/10">
                    <Avatar
                      initials={accountInitials}
                      color="#0B1942"
                      ringColor="#22d3ee"
                      size="xs"
                      className="!w-9 !h-9 !text-xs shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {user ? accountName : "Guest Mode"}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {user?.email ?? "Sign in to sync across devices"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Sync Status
                    </span>
                    <SyncStatusBadge status={syncStatus} compact />
                  </div>
                  {syncError && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-300 truncate" title={syncError}>
                      {syncError}
                    </p>
                  )}

                  <div className="space-y-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        switchTab("me");
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200/70 dark:hover:bg-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 transition"
                    >
                      <User className="w-3.5 h-3.5" />
                      <span>View Profile (Me)</span>
                    </button>

                    {user ? (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          void logOut();
                        }}
                        className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 text-xs font-bold text-rose-700 dark:text-rose-300 transition"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Sign Out</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          openAuthModal("signin");
                        }}
                        className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-xs font-bold text-white shadow-sm hover:opacity-95 transition"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        <span>Sign In / Create Account</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content Panel */}
        <main className="flex-1 w-full max-w-md md:max-w-none mx-auto px-4 pt-5 pb-32 md:p-5 lg:p-6 xl:p-8 md:pb-10 space-y-6">
          {/* TAB: ZUSTT (Main Dashboard) */}
          {activeTab === "zustt" && (
            <section className="space-y-6">
              {/* Dismissible Welcome Popup Banner — Desktop Top (md+ >= 768px) */}
              {welcomeVisible && !state.welcomeBonusClaimed && (
                <div className="hidden md:flex relative overflow-hidden rounded-3xl bg-gradient-to-r from-cyan-400 via-sky-500 to-blue-600 text-white p-4 lg:p-5 shadow-[0_12px_32px_-4px_rgba(56,189,248,0.35)] items-center justify-between gap-3 lg:gap-4 border border-white/30">
                  <button
                    type="button"
                    onClick={openWelcomeModal}
                    className="flex items-center gap-3 lg:gap-4 cursor-pointer flex-1 text-left min-w-0"
                  >
                    <div className="w-11 h-11 lg:w-12 lg:h-12 rounded-2xl bg-amber-300 text-amber-950 font-display font-bold text-sm flex flex-col items-center justify-center shadow-md shrink-0 animate-float">
                      <span className="text-lg leading-none">✉️</span>
                      <span className="text-[9px] tracking-wider">HI~</span>
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-display text-base lg:text-xl font-bold leading-tight drop-shadow-sm truncate">
                        Welcome To Zustt room
                      </h2>
                      <p className="text-xs lg:text-sm text-white/90 font-medium mt-0.5">
                        Tap to open your welcome gift &amp; claim{" "}
                        <span className="font-bold text-amber-200">
                          +100 starter coins
                        </span>
                        !
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-2 shrink-0 self-center">
                    <button
                      type="button"
                      onClick={openWelcomeModal}
                      className="bg-white text-blue-700 font-display font-bold text-xs lg:text-sm px-3.5 lg:px-4 py-2 rounded-full shadow hover:bg-sky-50 active:scale-95 transition whitespace-nowrap"
                    >
                      Claim Gift
                    </button>
                    <button
                      type="button"
                      onClick={() => setWelcomeVisible(false)}
                      aria-label="Dismiss banner"
                      className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/35 flex items-center justify-center text-sm font-bold transition"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              )}

              {/* MOBILE (< 768px): Exact 3 Circular Quick-Action Buttons matching reference image */}
              <div className="md:hidden grid grid-cols-3 gap-3 text-center pt-3">
                {/* Ranking */}
                <button
                  type="button"
                  onClick={() =>
                    openInfoModal(
                      "Global Ranking",
                      "Top Focus Leaders this week:\n\n1. Aarav — 28h 40m\n2. Priya — 24h 15m\n3. Kabir — 21h 50m\n4. Ananya — 19h 10m",
                      "👑",
                      "linear-gradient(135deg,#8b5cf6,#ec4899)"
                    )
                  }
                  className="flex flex-col items-center group focus:outline-none"
                >
                  <div className="relative w-[78px] h-[78px] rounded-full p-[3.5px] bg-gradient-to-tr from-[#f6b192] via-[#b886f8] to-[#38bdf8] shadow-[0_8px_20px_-4px_rgba(15,23,42,0.16)] group-active:scale-95 transition">
                    <span
                      aria-hidden="true"
                      className="absolute -top-3 left-1/2 -translate-x-1/2 text-[22px] leading-none drop-shadow z-10"
                    >
                      👑
                    </span>
                    <img
                      src="/images/avatar-ranking.jpg"
                      alt="Ranking"
                      className="w-full h-full rounded-full object-cover bg-[#ffd6e0]"
                    />
                  </div>
                  <span className="text-[13px] font-bold text-slate-700 dark:text-slate-200 mt-2.5">
                    Ranking
                  </span>
                </button>

                {/* Tasks */}
                <button
                  type="button"
                  onClick={() =>
                    openInfoModal(
                      "Daily Tasks",
                      "Complete tasks to earn bonus Zustt coins:\n\n• Finish 1 Study Session (+100 coins)\n• Join a Video Room (+50 coins)\n• Send a HI~ greeting (+30 coins)",
                      "📋",
                      "linear-gradient(135deg,#0ea5e9,#2563eb)"
                    )
                  }
                  className="flex flex-col items-center group focus:outline-none"
                >
                  <div className="relative w-[78px] h-[78px] rounded-full p-[3.5px] bg-gradient-to-tr from-[#38bdf8] via-[#4e8df7] to-[#6366f1] shadow-[0_8px_20px_-4px_rgba(15,23,42,0.16)] group-active:scale-95 transition">
                    <span className="absolute top-0 right-0.5 w-4 h-4 rounded-full bg-rose-500 border-2 border-white dark:border-[#0B132B] z-10" />
                    <div className="w-full h-full rounded-full bg-white dark:bg-slate-800 flex items-center justify-center text-[36px] leading-none">
                      📋
                    </div>
                  </div>
                  <span className="text-[13px] font-bold text-slate-700 dark:text-slate-200 mt-2.5">
                    Tasks
                  </span>
                </button>

                {/* Friends */}
                <button
                  type="button"
                  onClick={() =>
                    openInfoModal(
                      "Friends Online",
                      "Active Study Buddies:\n\n• Ananya — In Live Room\n• Rohan — In Video Room\n• Sneha — Online now",
                      "👥",
                      "linear-gradient(135deg,#10b981,#06b6d4)"
                    )
                  }
                  className="flex flex-col items-center group focus:outline-none"
                >
                  <div className="relative w-[78px] h-[78px] rounded-full p-[3.5px] bg-gradient-to-tr from-[#2dd4bf] to-[#06b6d4] shadow-[0_8px_20px_-4px_rgba(15,23,42,0.16)] group-active:scale-95 transition">
                    <img
                      src="/images/avatar-friends.jpg"
                      alt="Friends"
                      className="w-full h-full rounded-full object-cover bg-[#d8dcfa]"
                    />
                  </div>
                  <span className="text-[13px] font-bold text-slate-700 dark:text-slate-200 mt-2.5">
                    Friends
                  </span>
                </button>
              </div>

              {/* MOBILE (< 768px): Exact Study Row + Video Room Banner matching reference image */}
              <div className="md:hidden space-y-4 pt-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-[26px] font-bold tracking-tight text-slate-900 dark:text-white leading-none">
                    Study
                  </h2>
                  <button
                    type="button"
                    onClick={() => switchTab("study")}
                    className="inline-flex items-center gap-1.5 bg-white dark:bg-white/10 border border-slate-200/90 dark:border-white/15 rounded-full px-4 py-2 text-[13px] font-semibold text-slate-700 dark:text-slate-100 shadow-sm active:scale-95 transition"
                  >
                    <span>📚</span>
                    <span>Live Room</span>
                  </button>
                </div>

                <div
                  className="banner-shine relative w-full overflow-hidden rounded-[28px] p-5 sm:p-6 shadow-[0_12px_28px_-6px_rgba(88,68,236,0.34)] border border-white/25 space-y-4"
                  style={{
                    background:
                      "linear-gradient(135deg, #4f46e5 0%, #7c3aed 50%, #ec4899 100%)",
                  }}
                >
                  <div className="relative z-10 flex items-start justify-between gap-3">
                    <div className="space-y-2.5 min-w-0 flex-1">
                      <div className="inline-flex items-center gap-2 bg-white/20 backdrop-blur-md text-white font-display font-bold text-[11px] uppercase tracking-wider px-3 py-1 rounded-full">
                        <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
                        <span>LIVE HD</span>
                      </div>
                      <h3 className="font-display text-[26px] font-bold text-white leading-tight drop-shadow">
                        Video Room
                      </h3>
                    </div>

                    {/* Decorative Play Badge Graphic (matching desktop) */}
                    <div
                      aria-hidden="true"
                      className="shrink-0 animate-float select-none"
                    >
                      <div className="w-20 h-20 rounded-[1.5rem] bg-white/15 backdrop-blur-lg border border-white/30 flex items-center justify-center shadow-2xl">
                        <div className="w-12 h-12 rounded-full bg-gradient-to-br from-amber-300 to-orange-500 flex items-center justify-center shadow-xl">
                          <Play className="w-6 h-6 text-white fill-current ml-0.5" />
                        </div>
                      </div>
                    </div>
                  </div>

                  <p className="relative z-10 text-[13px] text-white/90 font-medium leading-relaxed">
                    Join live study &amp; video hangouts. Watch synced YouTube videos,
                    take a voice seat, and keep your focus streak alive!
                  </p>

                  <div className="relative z-10 flex flex-wrap items-center gap-2.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setJoinOpen(true)}
                      className="inline-flex items-center gap-2 bg-white text-indigo-700 font-display font-bold text-sm px-4 py-2.5 rounded-2xl shadow-lg hover:bg-amber-50 active:scale-95 transition"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>Join Room</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenCreate("Video")}
                      className="inline-flex items-center gap-1.5 bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/30 text-white font-display font-semibold text-sm px-4 py-2.5 rounded-2xl active:scale-95 transition"
                    >
                      <Plus className="w-4 h-4 stroke-[2.5]" />
                      <span>Create Room</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* DESKTOP (md+ >= 768px): Top Row 3 Quick-Action Cards (Ranking, Tasks, Friends) */}
              <div className="hidden md:grid grid-cols-3 gap-2.5 lg:gap-4">
                <button
                  type="button"
                  onClick={() =>
                    openInfoModal(
                      "Global Ranking",
                      "Top Focus Leaders this week:\n\n1. Aarav — 28h 40m\n2. Priya — 24h 15m\n3. Kabir — 21h 50m\n4. Ananya — 19h 10m",
                      "👑",
                      "linear-gradient(135deg,#8b5cf6,#ec4899)"
                    )
                  }
                  className="group text-center min-[1100px]:text-left rounded-3xl p-3 lg:p-4 xl:p-5 bg-white dark:bg-white/5 border border-slate-200/70 dark:border-white/10 shadow-[0_8px_30px_-6px_rgba(15,23,42,0.08)] hover:shadow-[0_10px_25px_-5px_rgba(15,23,42,0.12)] hover:-translate-y-0.5 transition-all flex flex-col min-[1100px]:flex-row items-center gap-2 lg:gap-3 xl:gap-4"
                >
                  <div className="w-11 h-11 lg:w-12 lg:h-12 xl:w-14 xl:h-14 rounded-2xl bg-gradient-to-br from-amber-300 via-purple-500 to-fuchsia-500 flex items-center justify-center text-xl xl:text-2xl shadow-md shrink-0 group-hover:scale-105 transition">
                    👑
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display text-sm lg:text-base xl:text-lg font-bold text-slate-900 dark:text-white">
                      Ranking
                    </h3>
                    <p className="text-[11px] xl:text-xs text-slate-500 dark:text-slate-400">
                      You are #14 globally
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    openInfoModal(
                      "Daily Tasks",
                      "Complete tasks to earn bonus Zustt coins:\n\n• Finish 1 Study Session (+100 coins)\n• Join a Video Room (+50 coins)\n• Send a HI~ greeting (+30 coins)",
                      "📋",
                      "linear-gradient(135deg,#0ea5e9,#2563eb)"
                    )
                  }
                  className="group text-center min-[1100px]:text-left rounded-3xl p-3 lg:p-4 xl:p-5 bg-white dark:bg-white/5 border border-slate-200/70 dark:border-white/10 shadow-[0_8px_30px_-6px_rgba(15,23,42,0.08)] hover:shadow-[0_10px_25px_-5px_rgba(15,23,42,0.12)] hover:-translate-y-0.5 transition-all flex flex-col min-[1100px]:flex-row items-center gap-2 lg:gap-3 xl:gap-4 relative"
                >
                  <span className="absolute top-3 right-3 w-2.5 h-2.5 rounded-full bg-rose-500" />
                  <div className="w-11 h-11 lg:w-12 lg:h-12 xl:w-14 xl:h-14 rounded-2xl bg-gradient-to-br from-sky-400 to-indigo-600 flex items-center justify-center text-xl xl:text-2xl shadow-md shrink-0 group-hover:scale-105 transition">
                    📋
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display text-sm lg:text-base xl:text-lg font-bold text-slate-900 dark:text-white">
                      Tasks
                    </h3>
                    <p className="text-[11px] xl:text-xs text-slate-500 dark:text-slate-400">
                      2 of 3 completed today
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    openInfoModal(
                      "Friends Online",
                      "Active Study Buddies:\n\n• Ananya — In Live Room\n• Rohan — In Video Room\n• Sneha — Online now",
                      "👥",
                      "linear-gradient(135deg,#10b981,#06b6d4)"
                    )
                  }
                  className="group text-center min-[1100px]:text-left rounded-3xl p-3 lg:p-4 xl:p-5 bg-white dark:bg-white/5 border border-slate-200/70 dark:border-white/10 shadow-[0_8px_30px_-6px_rgba(15,23,42,0.08)] hover:shadow-[0_10px_25px_-5px_rgba(15,23,42,0.12)] hover:-translate-y-0.5 transition-all flex flex-col min-[1100px]:flex-row items-center gap-2 lg:gap-3 xl:gap-4"
                >
                  <div className="w-11 h-11 lg:w-12 lg:h-12 xl:w-14 xl:h-14 rounded-2xl bg-gradient-to-br from-emerald-400 to-cyan-500 flex items-center justify-center text-xl xl:text-2xl shadow-md shrink-0 group-hover:scale-105 transition">
                    👥
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display text-sm lg:text-base xl:text-lg font-bold text-slate-900 dark:text-white">
                      Friends
                    </h3>
                    <p className="text-[11px] xl:text-xs text-slate-500 dark:text-slate-400">
                      3 friends online now
                    </p>
                  </div>
                </button>
              </div>

              {/* DESKTOP (md+ >= 768px): Section Header Study + Live Room Button */}
              <div className="hidden md:flex items-center justify-between gap-4 pt-2 flex-wrap">
                <div>
                  <h2 className="font-display text-2xl xl:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                    Study
                  </h2>
                  <p className="text-xs xl:text-sm text-slate-500 dark:text-slate-400">
                    Collaborate, focus, and learn together in real time
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => switchTab("study")}
                  className="flex items-center gap-2 bg-gradient-to-r from-[#0B1942] to-blue-700 dark:from-cyan-500 dark:to-blue-600 text-white font-display font-semibold text-xs xl:text-sm px-4 xl:px-5 py-2 xl:py-2.5 rounded-2xl shadow-md hover:scale-105 active:scale-95 transition"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Live Room</span>
                </button>
              </div>

              {/* DESKTOP (md+ >= 768px): Featured Banner Video Room */}
              <div
                className="hidden md:flex banner-shine relative overflow-hidden rounded-[2rem] p-5 lg:p-7 xl:p-10 shadow-[0_10px_25px_-5px_rgba(15,23,42,0.16)] border border-white/25 items-center justify-between gap-4 lg:gap-6"
                style={{
                  background:
                    "linear-gradient(135deg, #4f46e5 0%, #7c3aed 50%, #ec4899 100%)",
                }}
              >
                <div className="space-y-2.5 lg:space-y-3 max-w-lg relative z-10 min-w-0">
                  <div className="inline-flex items-center gap-2 bg-white/20 backdrop-blur-md text-white font-display font-bold text-xs uppercase tracking-wider px-3 py-1 rounded-full">
                    <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
                    <span>Live HD</span>
                  </div>
                  <h3 className="font-display text-2xl lg:text-3xl xl:text-4xl font-bold text-white drop-shadow">
                    Video Room
                  </h3>
                  <p className="text-xs lg:text-sm xl:text-base text-white/90 font-medium leading-relaxed">
                    Join live study &amp; video hangouts. Watch synced YouTube videos,
                    take a voice seat, and keep your focus streak alive!
                  </p>
                  <div className="pt-1.5 flex flex-wrap items-center gap-2.5 lg:gap-3">
                    <button
                      type="button"
                      onClick={() => setJoinOpen(true)}
                      className="inline-flex items-center gap-2 bg-white text-indigo-700 font-display font-bold text-xs lg:text-sm xl:text-base px-4 lg:px-6 py-2.5 lg:py-3 rounded-2xl shadow-lg hover:bg-amber-50 hover:scale-105 active:scale-95 transition"
                    >
                      <Play className="w-4 h-4 lg:w-5 lg:h-5 fill-current" />
                      <span>Join Room</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenCreate("Video")}
                      className="inline-flex items-center gap-1.5 lg:gap-2 bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/30 text-white font-display font-semibold text-xs lg:text-sm px-4 lg:px-5 py-2.5 lg:py-3 rounded-2xl transition"
                    >
                      <Plus className="w-4 h-4 stroke-[2.5]" />
                      <span>Create Room</span>
                    </button>
                  </div>
                </div>

                {/* Decorative Play Badge Graphic */}
                <div className="relative z-10 self-center shrink-0 animate-float">
                  <div className="w-20 h-20 lg:w-28 lg:h-28 xl:w-40 xl:h-40 rounded-[1.5rem] lg:rounded-[2rem] bg-white/15 backdrop-blur-lg border border-white/30 flex items-center justify-center shadow-2xl">
                    <div className="w-12 h-12 lg:w-18 lg:h-18 xl:w-24 xl:h-24 rounded-full bg-gradient-to-br from-amber-300 to-orange-500 flex items-center justify-center shadow-xl">
                      <Play className="w-6 h-6 lg:w-9 lg:h-9 xl:w-11 xl:h-11 text-white fill-current ml-0.5 lg:ml-1" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Live Active Rooms Grid — hidden completely when 0 active rooms exist */}
              {liveRooms.length > 0 && (
                <div className="space-y-4 pt-1">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                      Live Rooms
                    </h3>
                    <button
                      type="button"
                      onClick={() => switchTab("study")}
                      className="text-xs font-bold text-blue-600 dark:text-cyan-400 hover:underline"
                    >
                      View all →
                    </button>
                  </div>

                  <div className="grid grid-cols-1 min-[860px]:grid-cols-2 gap-3.5 xl:gap-4">
                    {liveRooms.slice(0, 4).map((liveRoom, idx) => (
                      <button
                        key={liveRoom.roomId}
                        type="button"
                        onClick={() => void handleClickLiveRoom(liveRoom)}
                        className="text-left cursor-pointer rounded-3xl p-5 text-white shadow-[0_10px_25px_-5px_rgba(15,23,42,0.12)] hover:-translate-y-1 transition-all flex items-center justify-between gap-3"
                        style={{
                          background: STUDY_GRADIENTS[idx % STUDY_GRADIENTS.length],
                        }}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
                              LIVE
                            </span>
                            {liveRoom.isPrivate && (
                              <span
                                title="Private room — password required"
                                className="inline-flex items-center justify-center w-6 h-5 rounded-full bg-amber-300/25 border border-amber-200/40"
                              >
                                <Lock className="w-3 h-3 text-amber-200" />
                              </span>
                            )}
                          </div>
                          <h4 className="font-display text-lg font-bold mt-2 truncate">
                            {liveRoom.title}
                          </h4>
                          <p className="text-xs text-white/85 mt-0.5 truncate">
                            Host: {liveRoom.hostName} • {liveRoom.mode} • ID: {liveRoom.roomId}
                          </p>
                        </div>
                        <span className="text-4xl sm:text-5xl shrink-0 select-none">
                          {STUDY_EMOJIS[idx % STUDY_EMOJIS.length]}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* TAB: STUDY ROOM */}
          {activeTab === "study" && (
            <section className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold">
                    Live Room
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Pick a live room or create your own focus session
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenCreate("Video")}
                  className="bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-display font-bold text-sm px-5 py-2.5 rounded-2xl shadow-md hover:scale-105 active:scale-95 transition"
                >
                  + Create Room
                </button>
              </div>

              {/* Category Filter Pills */}
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                {CATEGORY_PILLS.map((pill) => {
                  const active = category === pill;
                  return (
                    <button
                      key={pill}
                      type="button"
                      onClick={() => setCategory(pill)}
                      className={`px-4 h-9 rounded-full text-xs font-bold border transition shrink-0 ${
                        active
                          ? "bg-blue-600 dark:bg-cyan-500 border-blue-600 dark:border-cyan-500 text-white dark:text-slate-950 shadow-sm"
                          : "bg-white dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {pill}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredLiveRooms.length === 0 ? (
                  <div className="md:col-span-2 rounded-3xl p-10 text-center bg-white dark:bg-white/5 border border-slate-200/70 dark:border-white/10 space-y-3">
                    <p className="font-display font-bold text-lg text-slate-800 dark:text-white">
                      No active live rooms right now
                    </p>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                      {category !== "All" || searchQuery.trim()
                        ? "Try resetting filters or start your own live room."
                        : "Be the first to host a live video or voice room!"}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                      {(category !== "All" || searchQuery.trim()) && (
                        <button
                          type="button"
                          onClick={() => {
                            setCategory("All");
                            setSearchQuery("");
                          }}
                          className="h-9 px-4 rounded-full bg-slate-100 dark:bg-white/10 text-xs font-bold text-slate-700 dark:text-slate-200"
                        >
                          Reset filters
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenCreate("Video")}
                        className="h-9 px-4 rounded-full bg-gradient-to-r from-cyan-500 to-blue-600 text-xs font-bold text-white shadow-sm"
                      >
                        + Create Room
                      </button>
                    </div>
                  </div>
                ) : (
                  filteredLiveRooms.map((liveRoom, idx) => (
                    <button
                      key={liveRoom.roomId}
                      type="button"
                      onClick={() => void handleClickLiveRoom(liveRoom)}
                      className="text-left cursor-pointer rounded-3xl p-6 text-white shadow-[0_10px_25px_-5px_rgba(15,23,42,0.12)] hover:-translate-y-1 transition-all flex items-center justify-between gap-3"
                      style={{
                        background: STUDY_GRADIENTS[idx % STUDY_GRADIENTS.length],
                      }}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
                            LIVE
                          </span>
                          {liveRoom.isPrivate && (
                            <span
                              title="Private room — 4-digit PIN required"
                              className="inline-flex items-center justify-center w-6 h-5 rounded-full bg-amber-300/25 border border-amber-200/40"
                            >
                              <Lock className="w-3 h-3 text-amber-200" />
                            </span>
                          )}
                        </div>
                        <h3 className="font-display text-xl font-bold mt-2 truncate">
                          {liveRoom.title}
                        </h3>
                        <p className="text-xs text-white/85 mt-1 truncate">
                          Host: {liveRoom.hostName} • {liveRoom.tag} • ID: {liveRoom.roomId}
                        </p>
                      </div>
                      <span className="text-5xl shrink-0 select-none">
                        {STUDY_EMOJIS[idx % STUDY_EMOJIS.length]}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </section>
          )}

          {/* TAB: CHATS */}
          {activeTab === "chats" && <ChatsView />}

          {/* TAB: DISCOVER */}
          {activeTab === "discover" && (
            <section className="space-y-6">
              <h2 className="font-display text-2xl sm:text-3xl font-bold">Discover</h2>
              <div className="rounded-3xl p-8 bg-white dark:bg-white/5 border border-slate-200/70 dark:border-white/10 shadow-[0_8px_30px_-6px_rgba(15,23,42,0.08)] text-center space-y-3">
                <div className="text-5xl">🧭</div>
                <h3 className="font-display text-xl font-bold">
                  Find New Study Communities
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Connect with learners preparing for the same goals. Join live Video
                  Rooms and Live Rooms tailored for focus.
                </p>
                <div className="pt-1 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => switchTab("study")}
                    className="inline-flex items-center gap-2 bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-display font-bold text-sm px-6 py-2.5 rounded-2xl shadow-md hover:scale-105 transition"
                  >
                    Browse Live Rooms
                  </button>
                  <button
                    type="button"
                    onClick={() => setSearchOpen(true)}
                    className="inline-flex items-center gap-2 bg-slate-100 dark:bg-white/10 text-slate-800 dark:text-white font-display font-bold text-sm px-6 py-2.5 rounded-2xl transition"
                  >
                    Search by Room ID
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* TAB: ME */}
          {activeTab === "me" && (
            <section className="space-y-6">
              <div className="rounded-3xl p-6 sm:p-8 bg-gradient-to-br from-[#0B1942] via-blue-700 to-cyan-500 text-white shadow-[0_10px_25px_-5px_rgba(15,23,42,0.16)] flex flex-col sm:flex-row items-center gap-6">
                <Avatar
                  initials={accountInitials}
                  color="#2563eb"
                  ringColor="rgba(255,255,255,0.65)"
                  size="xl"
                  className="!w-24 !h-24 !text-2xl shadow-xl"
                />
                <div className="text-center sm:text-left">
                  <h2 className="font-display text-2xl sm:text-3xl font-bold">
                    {accountName}
                  </h2>
                  <p className="text-sm text-white/85 mt-1">
                    {user?.email
                      ? `${userProfile?.username ? `@${userProfile.username} • ` : ""}${user.email}`
                      : `ID: ${state.currentUser.id} • Level ${state.currentUser.level} Focus Scholar`}
                  </p>
                  <div className="flex flex-wrap justify-center sm:justify-start gap-2.5 mt-3 text-xs font-semibold">
                    <span className="bg-white/20 backdrop-blur px-3 py-1 rounded-full">
                      142 Friends
                    </span>
                    <span className="bg-white/20 backdrop-blur px-3 py-1 rounded-full">
                      34h Focused
                    </span>
                    <span className="bg-amber-300/25 border border-amber-200/40 px-3 py-1 rounded-full">
                      {state.studyStreak} Day Streak 🔥
                    </span>
                  </div>
                </div>
              </div>

              <ProfileIdentityCard />

              <div className="rounded-3xl bg-white dark:bg-white/5 border border-slate-200/70 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/10 shadow-[0_8px_30px_-6px_rgba(15,23,42,0.08)] overflow-hidden">
                <button
                  type="button"
                  onClick={toggleColorTheme}
                  className="w-full px-5 py-4 flex items-center justify-between text-sm font-semibold hover:bg-slate-50 dark:hover:bg-white/5 transition"
                >
                  <span>Appearance</span>
                  <span className="text-xs font-bold text-blue-600 dark:text-cyan-400">
                    {isDark ? "🌙 Dark Mode" : "☀️ Light Mode"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  className="w-full px-5 py-4 flex items-center justify-between text-sm font-semibold hover:bg-slate-50 dark:hover:bg-white/5 transition"
                >
                  <span>Find Room or User ID</span>
                  <Search className="w-4 h-4 text-slate-400" />
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenCreate("Video")}
                  className="w-full px-5 py-4 flex items-center justify-between text-sm font-semibold hover:bg-slate-50 dark:hover:bg-white/5 transition"
                >
                  <span>Create a Live / Video Room</span>
                  <Plus className="w-4 h-4 text-blue-600 dark:text-cyan-400" />
                </button>
              </div>
            </section>
          )}
        </main>
      </div>

      {/* 3. RIGHT CONTEXTUAL SIDEBAR (Desktop >= 768px, proportional width on md/lg/xl) */}
      <aside className="hidden md:flex flex-col w-[210px] lg:w-[255px] xl:w-[300px] shrink-0 sticky top-0 h-screen overflow-y-auto border-l border-slate-200/70 dark:border-white/10 bg-white/70 dark:bg-[#0B132B]/70 backdrop-blur-xl p-3 lg:p-4 xl:p-5 space-y-5 xl:space-y-6">
        {/* Active Live Room Status Card */}
        <div className="rounded-3xl p-4 xl:p-5 bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-[0_10px_25px_-5px_rgba(15,23,42,0.14)] space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[10px] xl:text-[11px] font-bold uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <span
                className={`w-2 h-2 rounded-full ${
                  primaryLiveRoom ? "bg-emerald-300 animate-pulse" : "bg-white/60"
                }`}
              />
              {primaryLiveRoom ? "Live Now" : "Live Rooms"}
            </span>
            <span className="text-[11px] xl:text-xs font-semibold text-white/90 whitespace-nowrap shrink-0">
              {liveRooms.length} active
            </span>
          </div>
          <div>
            <h3 className="font-display text-lg font-bold">
              {primaryLiveRoom ? "Active Live Room" : "No Live Rooms Yet"}
            </h3>
            <p className="text-xs text-white/85 mt-0.5 truncate">
              {primaryLiveRoom
                ? primaryLiveRoom.title
                : "No active live rooms right now"}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              primaryLiveRoom
                ? void handleClickLiveRoom(primaryLiveRoom)
                : handleOpenCreate("Video")
            }
            className="w-full py-2.5 rounded-xl bg-white text-blue-700 font-display font-bold text-sm hover:bg-sky-50 active:scale-95 transition shadow-sm"
          >
            {primaryLiveRoom ? "Enter Room" : "Create Room"}
          </button>
        </div>

        {/* Quick Daily Tasks Checklist */}
        <div className="rounded-3xl p-5 bg-white dark:bg-white/5 border border-slate-200/70 dark:border-white/10 shadow-[0_8px_30px_-6px_rgba(15,23,42,0.08)] space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Daily Tasks
            </h3>
            <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
              {completedTasksCount}/3 Done
            </span>
          </div>
          <ul className="space-y-2.5 text-sm">
            <li>
              <button
                type="button"
                onClick={() =>
                  setDailyTask("openDashboard", !state.dailyTasks.openDashboard)
                }
                className={`w-full text-left flex items-center gap-2.5 transition ${
                  state.dailyTasks.openDashboard
                    ? "text-slate-400 line-through"
                    : "text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-cyan-400"
                }`}
              >
                {state.dailyTasks.openDashboard ? (
                  <span className="w-5 h-5 rounded-lg bg-emerald-500 text-white flex items-center justify-center text-xs shrink-0">
                    ✓
                  </span>
                ) : (
                  <span className="w-5 h-5 rounded-lg border-2 border-slate-300 dark:border-slate-500 shrink-0" />
                )}
                <span>Open Zustt dashboard</span>
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() =>
                  setDailyTask("checkRanking", !state.dailyTasks.checkRanking)
                }
                className={`w-full text-left flex items-center gap-2.5 transition ${
                  state.dailyTasks.checkRanking
                    ? "text-slate-400 line-through"
                    : "text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-cyan-400"
                }`}
              >
                {state.dailyTasks.checkRanking ? (
                  <span className="w-5 h-5 rounded-lg bg-emerald-500 text-white flex items-center justify-center text-xs shrink-0">
                    ✓
                  </span>
                ) : (
                  <span className="w-5 h-5 rounded-lg border-2 border-slate-300 dark:border-slate-500 shrink-0" />
                )}
                <span>Check global ranking</span>
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() =>
                  primaryLiveRoom
                    ? void handleClickLiveRoom(primaryLiveRoom)
                    : handleOpenCreate("Video")
                }
                className={`w-full text-left flex items-center gap-2.5 transition ${
                  state.dailyTasks.joinVideoRoom
                    ? "text-slate-400 line-through"
                    : "text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-cyan-400"
                }`}
              >
                {state.dailyTasks.joinVideoRoom ? (
                  <span className="w-5 h-5 rounded-lg bg-emerald-500 text-white flex items-center justify-center text-xs shrink-0">
                    ✓
                  </span>
                ) : (
                  <span className="w-5 h-5 rounded-lg border-2 border-slate-300 dark:border-slate-500 shrink-0" />
                )}
                <span className="font-medium">Join a Video Room (+50)</span>
              </button>
            </li>
          </ul>
        </div>

        {/* Online Friends List */}
        <div className="rounded-3xl p-5 bg-white dark:bg-white/5 border border-slate-200/70 dark:border-white/10 shadow-[0_8px_30px_-6px_rgba(15,23,42,0.08)] space-y-3.5">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Online Friends
          </h3>
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="relative shrink-0">
                  <Avatar
                    initials="AN"
                    color="#ec4899"
                    ringColor="#ffffff"
                    size="sm"
                  />
                  <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-white dark:border-[#0B132B]" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                    Ananya
                  </p>
                  <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">
                    In Live Room
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  primaryLiveRoom
                    ? void handleClickLiveRoom(primaryLiveRoom)
                    : handleOpenCreate("Video")
                }
                className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-sky-50 dark:bg-cyan-500/15 text-blue-600 dark:text-cyan-300 hover:bg-sky-100 transition"
              >
                {primaryLiveRoom ? "Join" : "Host"}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="relative shrink-0">
                  <Avatar
                    initials="RO"
                    color="#6366f1"
                    ringColor="#ffffff"
                    size="sm"
                  />
                  <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-white dark:border-[#0B132B]" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                    Rohan
                  </p>
                  <p className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium">
                    In Video Room
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  primaryLiveRoom
                    ? void handleClickLiveRoom(primaryLiveRoom)
                    : handleOpenCreate("Video")
                }
                className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-sky-50 dark:bg-cyan-500/15 text-blue-600 dark:text-cyan-300 hover:bg-sky-100 transition"
              >
                {primaryLiveRoom ? "Join" : "Host"}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="relative shrink-0">
                  <Avatar
                    initials="SN"
                    color="#14b8a6"
                    ringColor="#ffffff"
                    size="sm"
                  />
                  <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-white dark:border-[#0B132B]" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                    Sneha
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                    Online now
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  openInfoModal(
                    "Hi Sneha!",
                    "Sent a friendly HI~ wave to Sneha.",
                    "👋",
                    "linear-gradient(135deg,#0ea5e9,#2563eb)"
                  )
                }
                className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-200 transition"
              >
                HI~
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Fixed Bottom Navigation Bar (< 768px only) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0B132B]/95 backdrop-blur-lg border-t border-slate-200/80 dark:border-white/10 px-2 py-2 shadow-2xl"
      >
        <div className="grid grid-cols-4 items-center text-center max-w-md mx-auto">
          <button
            type="button"
            onClick={() => switchTab("zustt")}
            className={`flex flex-col items-center gap-0.5 py-1 transition ${
              activeTab === "zustt"
                ? "text-blue-600 dark:text-cyan-400"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            <img
              src="/icons/zustt-logo.png"
              alt="Zustt"
              className="w-6 h-6 rounded-md object-contain shadow-sm"
            />
            <span className="text-[10px] font-bold">Zustt</span>
          </button>

          <button
            type="button"
            onClick={() => switchTab("study")}
            className={`relative flex flex-col items-center gap-0.5 py-1 transition ${
              activeTab === "study"
                ? "text-blue-600 dark:text-cyan-400"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            <span className="absolute top-0.5 right-6 w-2 h-2 rounded-full bg-rose-500" />
            <span className="text-xl leading-none">📚</span>
            <span className="text-[10px] font-semibold">Live Room</span>
          </button>

          <button
            type="button"
            onClick={() => switchTab("chats")}
            className={`relative flex flex-col items-center gap-0.5 py-1 transition ${
              activeTab === "chats"
                ? "text-blue-600 dark:text-cyan-400"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            {user ? (
              totalUnread > 0 && (
                <span className="absolute -top-0.5 right-5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">
                  {totalUnread > 99 ? "99+" : totalUnread}
                </span>
              )
            ) : (
              <span className="absolute -top-0.5 right-5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">
                2
              </span>
            )}
            <span className="text-xl leading-none">💬</span>
            <span className="text-[10px] font-semibold">Chats</span>
          </button>

          <button
            type="button"
            onClick={() => switchTab("me")}
            className={`flex flex-col items-center gap-0.5 py-1 transition ${
              activeTab === "me"
                ? "text-blue-600 dark:text-cyan-400"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            <span className="text-xl leading-none">👤</span>
            <span className="text-[10px] font-semibold">Me</span>
          </button>
        </div>
      </nav>

      {/* Interactive Modal */}
      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
          onClick={closeModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={modal.title}
            onClick={(e) => e.stopPropagation()}
            className="animate-modal w-full max-w-md rounded-3xl overflow-hidden bg-white dark:bg-slate-900 shadow-2xl border border-white/20"
          >
            <div
              className="p-6 text-white text-center relative"
              style={{ background: modal.gradient }}
            >
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close modal"
                className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-black/20 hover:bg-black/40 text-white font-bold flex items-center justify-center transition"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="text-5xl mb-2 drop-shadow-lg">{modal.emoji}</div>
              {modal.badge && (
                <span className="inline-block text-[10px] font-bold uppercase tracking-wider bg-white/25 px-2.5 py-0.5 rounded-full mb-1">
                  {modal.badge}
                </span>
              )}
              <h3 className="font-display text-2xl font-bold drop-shadow">
                {modal.title}
              </h3>
            </div>
            <div className="p-6 space-y-5">
              <p className="text-sm text-slate-600 dark:text-slate-300 text-center whitespace-pre-line leading-relaxed">
                {modal.desc}
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={modal.onPrimary}
                  className="flex-1 bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-display font-bold py-3 rounded-2xl shadow-md hover:opacity-95 active:scale-95 transition"
                >
                  {modal.primaryLabel}
                </button>
                <button
                  type="button"
                  onClick={closeModal}
                  className="flex-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-display font-bold py-3 rounded-2xl hover:bg-slate-200 dark:hover:bg-slate-700 transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Existing Real Modals */}
      <CreateRoomModal
        open={createOpen}
        initialMode={createInitialMode}
        onClose={() => setCreateOpen(false)}
        onCreated={(room) => {
          showToast(`Room #${room.id} created!`, "success");
          router.push(`/room/${room.id}`);
        }}
      />

      <JoinRoomModal
        open={joinOpen}
        onClose={() => setJoinOpen(false)}
        onJoinedRoom={(id) => router.push(`/room/${id}`)}
        onRequirePassword={(info) => setPendingPasswordRoom(info)}
        onShowToast={showToast}
      />

      <SearchModal
        open={searchOpen}
        liveRooms={liveRooms}
        onClose={() => setSearchOpen(false)}
        onSelectRoom={(room) => openRoomModal(room, 0)}
        onJoinRoomId={(id) => router.push(`/room/${id}`)}
      />

      <PinPromptModal
        open={Boolean(pendingPasswordRoom)}
        roomTitle={pendingPasswordRoom?.title ?? ""}
        onClose={() => setPendingPasswordRoom(null)}
        onVerifyPassword={async (password) => {
          if (!pendingPasswordRoom) return false;
          const authUser =
            user ?? (await ensureRoomAuthUser((msg) => showToast(msg, "warning")));
          if (!authUser) return false;
          const res = await joinPrivateRoomWithPassword(
            pendingPasswordRoom.roomId,
            authUser,
            password
          );
          if (res.ok) return true;
          if (res.reason === "not_found" || res.reason === "closed") {
            setPendingPasswordRoom(null);
            showToast("Room not found or has ended", "error");
          }
          return false;
        }}
        onUnlock={() => {
          if (pendingPasswordRoom) {
            const targetId = pendingPasswordRoom.roomId;
            unlockRoom(targetId);
            setPendingPasswordRoom(null);
            router.push(`/room/${targetId}`);
          }
        }}
      />

      <PinPromptModal
        open={Boolean(pendingPinRoom)}
        roomTitle={pendingPinRoom?.settings.title ?? ""}
        expectedPin={pendingPinRoom?.settings.pin ?? "2222"}
        onClose={() => setPendingPinRoom(null)}
        onUnlock={() => {
          if (pendingPinRoom) {
            unlockRoom(pendingPinRoom.id);
            const targetId = pendingPinRoom.id;
            setPendingPinRoom(null);
            router.push(`/room/${targetId}`);
          }
        }}
      />
    </div>
  );
}
