"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Plus, X, Lock, Users } from "lucide-react";
import { useApp } from "@/context/AppContext";
import type { CategoryFilter, Room, RoomMode } from "@/types/room";
import { Avatar } from "@/components/Avatar";
import { CreateRoomModal } from "@/components/CreateRoomModal";
import { SearchModal } from "@/components/SearchModal";
import { PinPromptModal } from "@/components/PinPromptModal";

type ShellTab = "home" | "study" | "chats" | "me";

interface AppModalState {
  title: string;
  desc: string;
  gradient: string;
  emoji: string;
  badge: string;
  room?: Room;
}

const STUDY_GRADIENTS = [
  "linear-gradient(135deg, #0ea5e9 0%, #2563eb 100%)",
  "linear-gradient(135deg, #ec4899 0%, #f97316 100%)",
  "linear-gradient(135deg, #4f46e5 0%, #7c3aed 55%, #ec4899 100%)",
  "linear-gradient(135deg, #10b981 0%, #06b6d4 100%)",
  "linear-gradient(135deg, #8b5cf6 0%, #3b82f6 100%)",
  "linear-gradient(135deg, #f59e0b 0%, #ef4444 100%)",
];

const STUDY_EMOJIS = ["⏳", "📝", "📺", "🎧", "🎮", "💬"];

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
    unlockRoom,
    showToast,
  } = useApp();

  const [activeTab, setActiveTab] = useState<ShellTab>("home");
  const [category, setCategory] = useState<CategoryFilter>("All");
  const [toastVisible, setToastVisible] = useState(true);
  const [modal, setModal] = useState<AppModalState | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createInitialMode, setCreateInitialMode] = useState<RoomMode>("Video");
  const [searchOpen, setSearchOpen] = useState(false);
  const [pendingPinRoom, setPendingPinRoom] = useState<Room | null>(null);

  const isDark = state.colorTheme === "dark";

  const filteredRooms = useMemo(() => {
    if (category === "All") return state.rooms;
    if (category === "Video") {
      return state.rooms.filter(
        (r) => r.settings.mode === "Video" || r.queue.length > 0
      );
    }
    return state.rooms.filter((r) => r.settings.tag === category);
  }, [state.rooms, category]);

  const featuredVideoRoom = useMemo(() => {
    return (
      state.rooms.find((r) => r.isFeatured) ??
      state.rooms.find((r) => r.settings.mode === "Video") ??
      state.rooms[0] ??
      null
    );
  }, [state.rooms]);

  const openInfoModal = (title: string, desc: string, emoji: string) => {
    setModal({
      title,
      desc,
      emoji,
      badge: "Zustt",
      gradient: "linear-gradient(135deg, #0ea5e9 0%, #2563eb 100%)",
    });
  };

  const openRoomModal = (room: Room, idx: number) => {
    const gradient =
      room.settings.mode === "Video" && room.isFeatured
        ? "linear-gradient(135deg, #4f46e5 0%, #7c3aed 55%, #ec4899 100%)"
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
      room,
    });
  };

  const handleEnterRoom = (room: Room) => {
    const needsPin =
      room.settings.hasPassword &&
      room.hostId !== state.currentUser.id &&
      !state.unlockedRoomIds.includes(room.id);

    setModal(null);
    if (needsPin) {
      setPendingPinRoom(room);
      return;
    }
    router.push(`/room/${room.id}`);
  };

  const handleAcceptInvite = () => {
    addCoins(100, "Joined Zustt welcome room");
    setToastVisible(false);
    if (featuredVideoRoom) {
      openRoomModal(featuredVideoRoom, 0);
    } else {
      setActiveTab("study");
    }
  };

  const handleOpenCreate = (mode: RoomMode = "Video") => {
    setCreateInitialMode(mode);
    setCreateOpen(true);
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-[#060B19] text-slate-900 dark:text-slate-100 transition-colors duration-300">
      {/* Centered Mobile-First App Shell */}
      <div className="max-w-md mx-auto min-h-screen bg-gradient-to-b from-sky-50 via-white to-slate-50 dark:from-[#0B132B] dark:via-[#0E1730] dark:to-[#090F22] shadow-2xl relative flex flex-col">
        {/* Top Header Bar (No Logo) */}
        <header className="sticky top-0 z-30 backdrop-blur-md bg-white/85 dark:bg-[#0B132B]/85 border-b border-slate-200/70 dark:border-white/10 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            {/* Left: Avatar + Coin Pill */}
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setActiveTab("me")}
                className="relative shrink-0 focus:outline-none"
                aria-label="Open profile"
              >
                <Avatar
                  initials={state.currentUser.initials}
                  color="#7c3aed"
                  ringColor="#22d3ee"
                  size="sm"
                  className="!w-10 !h-10 !text-sm shadow-sm"
                />
                <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-white dark:border-[#0B132B]" />
              </button>

              {/* Coin Pill */}
              <button
                type="button"
                onClick={() => addCoins(50)}
                title="Tap to claim +50 bonus coins"
                className="flex items-center gap-1.5 bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-500/20 dark:to-orange-500/20 border border-amber-200 dark:border-amber-400/30 rounded-full px-2.5 py-1 shadow-sm hover:scale-105 active:scale-95 transition"
              >
                <span className="w-5 h-5 rounded-full bg-gradient-to-br from-amber-300 to-orange-500 flex items-center justify-center text-[11px] font-black text-white shadow-inner">
                  🪙
                </span>
                <span className="font-display font-bold text-sm text-amber-900 dark:text-amber-200 tabular-nums">
                  {hydrated ? state.coins : 120}
                </span>
                <span className="w-4 h-4 rounded-full bg-orange-500 text-white text-xs font-black flex items-center justify-center leading-none">
                  +
                </span>
              </button>
            </div>

            {/* Right: Season, Events, Search, Light/Dark Toggle */}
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
                onClick={() => setSearchOpen(true)}
                title="Search Room ID or User ID"
                aria-label="Search Room ID or User ID"
                className="w-9 h-9 rounded-full bg-slate-100 dark:bg-white/10 border border-slate-200 dark:border-white/10 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:scale-105 active:scale-95 transition"
              >
                <Search className="w-4 h-4" />
              </button>

              <button
                type="button"
                id="themeToggle"
                onClick={toggleColorTheme}
                title="Toggle Light/Dark Theme"
                aria-label="Toggle Light/Dark Theme"
                className="w-9 h-9 rounded-full bg-slate-100 dark:bg-white/10 border border-slate-200 dark:border-white/10 flex items-center justify-center text-lg hover:scale-105 active:scale-95 transition"
              >
                <span>{isDark ? "☀️" : "🌙"}</span>
              </button>
            </div>
          </div>
        </header>

        {/* Main Scrollable Content */}
        <main className="flex-1 px-3.5 pt-4 pb-32 space-y-5">
          {/* TAB: HOME */}
          {activeTab === "home" && (
            <section className="space-y-5">
              {/* Quick Action Circles: Ranking, Tasks, Friends */}
              <div className="grid grid-cols-3 gap-3 text-center pt-1">
                {/* Ranking */}
                <button
                  type="button"
                  onClick={() =>
                    openInfoModal(
                      "Global Ranking",
                      "Top Focus Leaders this week:\n1. Aarav — 28h\n2. Priya — 24h\n3. Kabir — 21h",
                      "👑"
                    )
                  }
                  className="flex flex-col items-center group"
                >
                  <div className="relative w-16 h-16 rounded-full p-1 bg-gradient-to-tr from-amber-400 via-purple-500 to-cyan-400 shadow-[0_8px_20px_-4px_rgba(15,23,42,0.14)] group-hover:scale-105 active:scale-95 transition">
                    <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 text-lg drop-shadow">
                      👑
                    </span>
                    <div className="w-full h-full rounded-full bg-rose-100 dark:bg-purple-900/60 flex items-center justify-center text-2xl">
                      🏅
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 mt-2">
                    Ranking
                  </span>
                </button>

                {/* Tasks */}
                <button
                  type="button"
                  onClick={() =>
                    openInfoModal(
                      "Daily Tasks",
                      "• Complete 1 Study Session (+100 coins)\n• Visit a Study Room (+50 coins)\n• Send a HI~ invite (+30 coins)",
                      "📋"
                    )
                  }
                  className="flex flex-col items-center group"
                >
                  <div className="relative w-16 h-16 rounded-full p-1 bg-gradient-to-tr from-sky-400 to-indigo-500 shadow-[0_8px_20px_-4px_rgba(15,23,42,0.14)] group-hover:scale-105 active:scale-95 transition flex items-center justify-center">
                    <span className="absolute top-0 right-0 w-3.5 h-3.5 rounded-full bg-rose-500 border-2 border-white dark:border-[#0B132B]" />
                    <div className="w-full h-full rounded-full bg-white dark:bg-slate-800 flex items-center justify-center text-3xl">
                      📋
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 mt-2">
                    Tasks
                  </span>
                </button>

                {/* Friends */}
                <button
                  type="button"
                  onClick={() =>
                    openInfoModal(
                      "Friends Online",
                      "• Ananya (In Study Room)\n• Rohan (In Video Room)\n• Sneha (Online)",
                      "👥"
                    )
                  }
                  className="flex flex-col items-center group"
                >
                  <div className="relative w-16 h-16 rounded-full p-1 bg-gradient-to-tr from-emerald-400 to-cyan-500 shadow-[0_8px_20px_-4px_rgba(15,23,42,0.14)] group-hover:scale-105 active:scale-95 transition">
                    <div className="w-full h-full rounded-full bg-indigo-100 dark:bg-emerald-900/60 flex items-center justify-center text-2xl">
                      👥
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 mt-2">
                    Friends
                  </span>
                </button>
              </div>

              {/* Study & Study Room Header */}
              <div className="flex items-center justify-between pt-2">
                <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Study
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab("study")}
                  className="flex items-center gap-1.5 bg-white dark:bg-white/10 border border-slate-200 dark:border-white/15 rounded-full px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-100 shadow-sm hover:bg-sky-50 dark:hover:bg-white/20 active:scale-95 transition"
                >
                  <span>📚</span>
                  <span>Study Room</span>
                </button>
              </div>

              {/* Featured Video Room Banner */}
              <div>
                <button
                  type="button"
                  onClick={() => {
                    if (featuredVideoRoom) {
                      openRoomModal(featuredVideoRoom, 2);
                    } else {
                      handleOpenCreate("Video");
                    }
                  }}
                  className="banner-shine relative w-full text-left overflow-hidden rounded-3xl p-5 shadow-[0_8px_20px_-4px_rgba(15,23,42,0.18)] border-2 border-amber-200/80 dark:border-white/15 hover:scale-[1.01] active:scale-[0.99] transition"
                  style={{
                    background:
                      "linear-gradient(135deg, #4f46e5 0%, #7c3aed 55%, #ec4899 100%)",
                  }}
                >
                  <span className="inline-block bg-amber-300 text-amber-950 font-display font-bold text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-full mb-2 shadow-sm">
                    Live
                  </span>
                  <h3 className="font-display text-2xl font-bold text-white drop-shadow">
                    Video Room
                  </h3>
                  <p className="text-xs text-white/90 font-medium max-w-[68%] mt-1">
                    Study together, watch YouTube in sync &amp; chat live with friends.
                  </p>
                  <div className="absolute right-4 bottom-2 text-6xl drop-shadow-xl animate-float select-none">
                    📺
                  </div>
                </button>
              </div>

              {/* Active Rooms Preview List */}
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Live Rooms
                  </h3>
                  <button
                    type="button"
                    onClick={() => handleOpenCreate("Video")}
                    className="inline-flex items-center gap-1 bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-[11px] font-bold px-3 py-1.5 rounded-full shadow-sm hover:scale-105 active:scale-95 transition"
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                    Create Room
                  </button>
                </div>

                <div className="space-y-2.5">
                  {state.rooms.slice(0, 4).map((room, idx) => (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() => openRoomModal(room, idx)}
                      className="w-full text-left rounded-3xl p-4 text-white shadow-[0_8px_20px_-4px_rgba(15,23,42,0.14)] flex items-center justify-between gap-3 hover:scale-[1.01] active:scale-[0.99] transition"
                      style={{
                        background: STUDY_GRADIENTS[idx % STUDY_GRADIENTS.length],
                      }}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 mb-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider bg-white/25 px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                            <Users className="w-2.5 h-2.5" />
                            {room.viewerCount} Online
                          </span>
                          {room.settings.hasPassword && (
                            <span className="w-4.5 h-4.5 rounded-full bg-black/25 flex items-center justify-center">
                              <Lock className="w-2.5 h-2.5" />
                            </span>
                          )}
                        </div>
                        <h4 className="font-display text-base font-bold leading-snug truncate">
                          {room.settings.title}
                        </h4>
                        <p className="text-[11px] text-white/85 mt-0.5 truncate">
                          Host: {room.hostName} • {room.settings.mode} • ID: {room.id}
                        </p>
                      </div>
                      <div className="text-4xl shrink-0 select-none">
                        {STUDY_EMOJIS[idx % STUDY_EMOJIS.length]}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* TAB: STUDY ROOM */}
          {activeTab === "study" && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  Study Room
                </h2>
                <button
                  type="button"
                  onClick={() => handleOpenCreate("Video")}
                  className="bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-bold px-3.5 py-2 rounded-full shadow-md hover:scale-105 active:scale-95 transition"
                >
                  + Create
                </button>
              </div>

              {/* Category Filter Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {CATEGORY_PILLS.map((pill) => {
                  const active = category === pill;
                  return (
                    <button
                      key={pill}
                      type="button"
                      onClick={() => setCategory(pill)}
                      className={`px-3.5 h-8 rounded-full text-xs font-semibold border transition shrink-0 ${
                        active
                          ? "bg-blue-600 dark:bg-cyan-500 border-blue-600 dark:border-cyan-500 text-white dark:text-slate-950 shadow-sm"
                          : "bg-white dark:bg-white/10 border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-200"
                      }`}
                    >
                      {pill}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-3">
                {filteredRooms.length === 0 ? (
                  <div className="rounded-3xl p-8 text-center bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-white/10">
                    <p className="font-display font-bold text-slate-700 dark:text-slate-200">
                      No rooms in this category yet
                    </p>
                    <button
                      type="button"
                      onClick={() => setCategory("All")}
                      className="mt-3 text-xs font-semibold text-blue-600 dark:text-cyan-400"
                    >
                      Show all rooms
                    </button>
                  </div>
                ) : (
                  filteredRooms.map((room, idx) => (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() => openRoomModal(room, idx)}
                      className="w-full text-left cursor-pointer rounded-3xl p-4 text-white shadow-[0_8px_20px_-4px_rgba(15,23,42,0.14)] flex items-center justify-between gap-3 hover:scale-[1.01] transition"
                      style={{
                        background: STUDY_GRADIENTS[idx % STUDY_GRADIENTS.length],
                      }}
                    >
                      <div className="min-w-0 flex-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider bg-white/20 px-2 py-0.5 rounded-full">
                          {room.viewerCount} Online
                        </span>
                        <h3 className="font-display text-lg font-bold mt-1 truncate">
                          {room.settings.title}
                        </h3>
                        <p className="text-xs text-white/85 truncate">
                          Host: {room.hostName} • {room.settings.tag} • ID: {room.id}
                        </p>
                      </div>
                      <div className="text-4xl shrink-0 select-none">
                        {STUDY_EMOJIS[idx % STUDY_EMOJIS.length]}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </section>
          )}

          {/* TAB: CHATS */}
          {activeTab === "chats" && (
            <section className="space-y-3">
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Chats
              </h2>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() =>
                    openInfoModal(
                      "Zustt Team",
                      "Welcome to Zustt! Start your first Study or Video Room today and claim bonus coins.",
                      "🎉"
                    )
                  }
                  className="w-full text-left cursor-pointer p-3.5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-100 dark:border-white/10 shadow-sm flex items-center justify-between gap-3 hover:bg-sky-50/60 dark:hover:bg-slate-800 transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src="/icons/zustt-logo.png"
                      alt="Zustt"
                      className="w-11 h-11 rounded-full object-contain shrink-0 shadow-sm"
                    />
                    <div className="min-w-0">
                      <h4 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                        Zustt Team
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        Welcome to Zustt! Claim your free starter coins.
                      </p>
                    </div>
                  </div>
                  <span className="w-5 h-5 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                </button>

                {state.rooms.slice(0, 3).map((room) => (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => handleEnterRoom(room)}
                    className="w-full text-left p-3.5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-100 dark:border-white/10 shadow-sm flex items-center gap-3 hover:bg-sky-50/60 dark:hover:bg-slate-800 transition"
                  >
                    <Avatar
                      initials={room.hostInitials}
                      color={room.hostColor}
                      ringColor="#22d3ee"
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <h4 className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                        {room.settings.title}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {room.messages[room.messages.length - 1]?.text ??
                          "Tap to join live room chat"}
                      </p>
                    </div>
                    <span className="text-[10px] font-semibold text-cyan-600 dark:text-cyan-400 shrink-0">
                      {room.viewerCount} live
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* TAB: PROFILE (ME) */}
          {activeTab === "me" && (
            <section className="space-y-4">
              <div className="rounded-3xl p-5 bg-gradient-to-br from-indigo-600 via-blue-600 to-cyan-500 text-white shadow-[0_8px_20px_-4px_rgba(15,23,42,0.18)] flex items-center gap-4">
                <Avatar
                  initials={state.currentUser.initials}
                  color="#4f46e5"
                  ringColor="rgba(255,255,255,0.65)"
                  size="xl"
                  className="shadow-lg"
                />
                <div className="min-w-0">
                  <h2 className="font-display text-xl font-bold truncate">
                    {state.currentUser.name}
                  </h2>
                  <p className="text-xs text-white/85">
                    ID: {state.currentUser.id} • Level {state.currentUser.level}
                  </p>
                  <div className="flex flex-wrap gap-2 mt-2 text-[11px] font-semibold">
                    <span className="bg-white/20 px-2.5 py-0.5 rounded-full">
                      142 Friends
                    </span>
                    <span className="bg-white/20 px-2.5 py-0.5 rounded-full">
                      34h Focused
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-3xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/10 shadow-sm overflow-hidden">
                <button
                  type="button"
                  onClick={toggleColorTheme}
                  className="w-full px-4 py-3.5 flex items-center justify-between text-sm font-medium hover:bg-slate-50 dark:hover:bg-white/5 transition"
                >
                  <span>Appearance</span>
                  <span className="text-xs font-semibold text-blue-600 dark:text-cyan-400">
                    {isDark ? "🌙 Dark Mode" : "☀️ Light Mode"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  className="w-full px-4 py-3.5 flex items-center justify-between text-sm font-medium hover:bg-slate-50 dark:hover:bg-white/5 transition"
                >
                  <span>Find Room or User ID</span>
                  <Search className="w-4 h-4 text-slate-400" />
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenCreate("Video")}
                  className="w-full px-4 py-3.5 flex items-center justify-between text-sm font-medium hover:bg-slate-50 dark:hover:bg-white/5 transition"
                >
                  <span>Create a Study / Video Room</span>
                  <Plus className="w-4 h-4 text-blue-600 dark:text-cyan-400" />
                </button>
              </div>
            </section>
          )}
        </main>

        {/* Floating Welcome Toast */}
        {toastVisible && (
          <div className="fixed bottom-20 left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-[420px] z-30">
            <div className="relative bg-gradient-to-r from-cyan-400 via-sky-400 to-blue-500 text-white rounded-2xl px-4 py-3 shadow-[0_12px_28px_-6px_rgba(11,25,66,0.28)] flex items-center justify-between gap-3 border border-white/40">
              <button
                type="button"
                onClick={handleAcceptInvite}
                className="flex items-center gap-3 cursor-pointer flex-1 min-w-0 text-left"
              >
                <div className="w-10 h-10 rounded-xl bg-amber-300 text-amber-900 flex items-center justify-center text-xl font-bold shadow shrink-0 animate-bounce">
                  📚
                </div>
                <div className="min-w-0">
                  <p className="font-display font-bold text-sm leading-tight drop-shadow-sm truncate">
                    Welcome To Zustt room
                  </p>
                  <p className="text-[10px] font-bold text-white/90">
                    Tap to join live focus session (+100 coins)
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setToastVisible(false)}
                aria-label="Dismiss welcome banner"
                className="w-7 h-7 rounded-full bg-white/25 hover:bg-white/40 flex items-center justify-center text-xs font-bold shrink-0"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {/* Fixed Bottom Navigation Bar */}
        <nav
          aria-label="Bottom navigation"
          className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md z-40 bg-white/95 dark:bg-[#0B132B]/95 backdrop-blur-lg border-t border-slate-200/80 dark:border-white/10 px-2 py-2 shadow-2xl"
        >
          <div className="grid grid-cols-4 items-center text-center">
            <button
              type="button"
              onClick={() => setActiveTab("home")}
              className={`flex flex-col items-center gap-0.5 py-1 transition ${
                activeTab === "home"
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
              onClick={() => setActiveTab("study")}
              className={`relative flex flex-col items-center gap-0.5 py-1 transition ${
                activeTab === "study"
                  ? "text-blue-600 dark:text-cyan-400"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              <span className="absolute top-0.5 right-6 w-2 h-2 rounded-full bg-rose-500" />
              <span className="text-xl leading-none">📚</span>
              <span className="text-[10px] font-semibold">Study Room</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("chats")}
              className={`relative flex flex-col items-center gap-0.5 py-1 transition ${
                activeTab === "chats"
                  ? "text-blue-600 dark:text-cyan-400"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              <span className="absolute -top-0.5 right-5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">
                1
              </span>
              <span className="text-xl leading-none">💬</span>
              <span className="text-[10px] font-semibold">Chats</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("me")}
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
      </div>

      {/* Playful Room / Info Modal */}
      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
          onClick={() => setModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={modal.title}
            onClick={(e) => e.stopPropagation()}
            className="animate-modal w-full max-w-sm rounded-3xl overflow-hidden bg-white dark:bg-slate-900 shadow-2xl border border-white/20"
          >
            <div
              className="p-6 text-white text-center relative"
              style={{ background: modal.gradient }}
            >
              <button
                type="button"
                onClick={() => setModal(null)}
                aria-label="Close modal"
                className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/20 hover:bg-black/40 text-white font-bold flex items-center justify-center transition"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="text-5xl mb-2 drop-shadow-lg">{modal.emoji}</div>
              <span className="inline-block text-[10px] font-bold uppercase tracking-wider bg-white/25 px-2.5 py-0.5 rounded-full mb-1">
                {modal.badge}
              </span>
              <h3 className="font-display text-2xl font-bold drop-shadow">
                {modal.title}
              </h3>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300 text-center whitespace-pre-line leading-relaxed">
                {modal.desc}
              </p>

              <div className="flex gap-2.5">
                {modal.room ? (
                  <button
                    type="button"
                    onClick={() => handleEnterRoom(modal.room!)}
                    className="flex-1 bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-display font-bold py-3 rounded-2xl shadow-md hover:opacity-95 active:scale-95 transition"
                  >
                    Join Now
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      addCoins(25, "Checked activity");
                      setModal(null);
                    }}
                    className="flex-1 bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-display font-bold py-3 rounded-2xl shadow-md hover:opacity-95 active:scale-95 transition"
                  >
                    Claim +25
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setModal(null)}
                  className="flex-1 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-display font-bold py-3 rounded-2xl hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 transition"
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
          openRoomModal(room, 0);
        }}
      />

      <SearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectRoom={(room) => openRoomModal(room, 0)}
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
