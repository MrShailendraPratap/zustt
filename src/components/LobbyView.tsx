"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  Plus,
  Mic2,
  PlayCircle,
  Radio,
  Sparkles,
  ArrowRight,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import type { CategoryFilter, LobbyTab, RelatedSubTab, Room } from "@/types/room";
import { RoomCard } from "@/components/RoomCard";
import { SearchModal } from "@/components/SearchModal";
import { CreateRoomModal } from "@/components/CreateRoomModal";
import { PinPromptModal } from "@/components/PinPromptModal";
import { Avatar } from "@/components/Avatar";

const LOBBY_TABS: LobbyTab[] = ["Related", "All", "Popular"];
const RELATED_SUB_TABS: RelatedSubTab[] = ["Recents", "I joined", "Following"];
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
  const { state, hydrated, toggleFollowRoom, unlockRoom } = useApp();

  const [lobbyTab, setLobbyTab] = useState<LobbyTab>("All");
  const [relatedSubTab, setRelatedSubTab] = useState<RelatedSubTab>("Recents");
  const [category, setCategory] = useState<CategoryFilter>("All");
  const [searchOpen, setSearchOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [pendingPinRoom, setPendingPinRoom] = useState<Room | null>(null);

  const filteredRooms = useMemo(() => {
    let base: Room[] = [...state.rooms];

    if (lobbyTab === "Related") {
      if (relatedSubTab === "Recents") {
        const order = new Map(state.recentRoomIds.map((id, i) => [id, i]));
        base = base
          .filter((r) => order.has(r.id))
          .sort((a, b) => (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999));
      } else if (relatedSubTab === "I joined") {
        base = base.filter(
          (r) => state.joinedRoomIds.includes(r.id) || r.hostId === state.currentUser.id
        );
      } else {
        base = base.filter((r) => state.followedRoomIds.includes(r.id));
      }
    } else if (lobbyTab === "Popular") {
      base = base
        .filter((r) => r.isPopular || r.viewerCount >= 80)
        .sort((a, b) => b.viewerCount - a.viewerCount);
    }

    if (category !== "All") {
      if (category === "Video") {
        base = base.filter(
          (r) => r.settings.mode === "Video" || r.queue.length > 0
        );
      } else {
        base = base.filter((r) => r.settings.tag === category);
      }
    }

    return base;
  }, [
    state.rooms,
    state.recentRoomIds,
    state.joinedRoomIds,
    state.followedRoomIds,
    state.currentUser.id,
    lobbyTab,
    relatedSubTab,
    category,
  ]);

  const handleJoinRoom = (room: Room) => {
    const needsPin =
      room.settings.hasPassword &&
      room.hostId !== state.currentUser.id &&
      !state.unlockedRoomIds.includes(room.id);

    if (needsPin) {
      setPendingPinRoom(room);
      return;
    }
    router.push(`/room/${room.id}`);
  };

  const recentRoom = useMemo(() => {
    const firstId = state.recentRoomIds[0];
    return state.rooms.find((r) => r.id === firstId) ?? null;
  }, [state.recentRoomIds, state.rooms]);

  const totalOnline = useMemo(
    () => state.rooms.reduce((sum, r) => sum + r.viewerCount, 0),
    [state.rooms]
  );

  return (
    <div className="min-h-screen bg-[#0d0e12] text-[#f5f7fb] flex flex-col">
      {/* Top Sticky Navigation Bar */}
      <header className="sticky top-0 z-40 bg-[#0d0e12]/88 backdrop-blur-xl border-b border-[#242733]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Brand + Primary Tabs */}
          <div className="flex items-center gap-4 sm:gap-7 min-w-0">
            <div className="flex items-center gap-2.5 shrink-0">
              <img
                src="/icons/icon-192.png"
                alt="VibeRoom"
                className="w-8 h-8 rounded-xl border border-white/10 shadow-sm"
              />
              <span className="font-bold tracking-tight text-base sm:text-lg text-white hidden sm:inline">
                Vibe<span className="text-[#00c8ff]">Room</span>
              </span>
            </div>

            <nav aria-label="Discover tabs" className="flex items-center gap-1 sm:gap-2">
              {LOBBY_TABS.map((tab) => {
                const active = lobbyTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setLobbyTab(tab)}
                    className={`relative px-3 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                      active ? "text-white" : "text-[#9ca3b5] hover:text-white"
                    }`}
                  >
                    {tab}
                    {active && (
                      <span className="absolute left-3 right-3 bottom-0 h-0.5 rounded-full bg-[#00c8ff]" />
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Right actions */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search rooms or users"
              className="w-10 h-10 rounded-full bg-[#171921] hover:bg-[#1e212b] border border-[#242733] flex items-center justify-center text-[#9ca3b5] hover:text-[#00c8ff] transition-colors"
            >
              <Search className="w-4 h-4" />
            </button>

            <div className="hidden sm:flex items-center gap-2 pl-1 pr-3 py-1 rounded-full bg-[#171921] border border-[#242733]">
              <Avatar
                initials={state.currentUser.initials}
                color={state.currentUser.avatarColor}
                ringColor={state.currentUser.avatarRing}
                size="xs"
              />
              <span className="text-xs font-medium text-[#e5e7eb] max-w-[100px] truncate">
                {state.currentUser.name}
              </span>
            </div>
          </div>
        </div>

        {/* Related Sub-tabs strip */}
        {lobbyTab === "Related" && (
          <div className="border-t border-[#1e212b] bg-[#0d0e12]/95">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 h-11 flex items-center gap-2 overflow-x-auto no-scrollbar">
              {RELATED_SUB_TABS.map((sub) => {
                const active = relatedSubTab === sub;
                return (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setRelatedSubTab(sub)}
                    className={`px-3.5 py-1 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                      active
                        ? "bg-[#e5b869]/18 text-[#e5b869] border border-[#e5b869]/40"
                        : "text-[#9ca3b5] hover:text-white border border-transparent"
                    }`}
                  >
                    {sub}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-6">
        {/* Prominent Create Voice Room Card + Quick Resume */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 relative overflow-hidden rounded-2xl bg-[#171921] border border-[#242733] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-20 -right-12 w-64 h-64 rounded-full bg-[#00c8ff]/12 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 left-12 w-56 h-56 rounded-full bg-[#e5b869]/10 blur-3xl"
            />

            <div className="relative space-y-2 max-w-xl">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#e5b869]">
                <Radio className="w-3.5 h-3.5 text-[#00c8ff]" />
                <span>{totalOnline.toLocaleString()} listeners active right now</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                Host a synced watch party &amp; voice stage
              </h1>
              <p className="text-sm text-[#9ca3b5] leading-relaxed">
                Queue YouTube videos or live streams, invite up to 12 speakers on gold-ring
                seats, and chat live together in one room.
              </p>
            </div>

            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-12 px-5 rounded-xl bg-[#00c8ff] hover:bg-[#24d3ff] text-[#0d0e12] text-sm font-bold shadow-[0_8px_28px_rgba(0,200,255,0.28)] transition-all active:scale-[0.98]"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                Create Voice Room
              </button>
            </div>
          </div>

          {/* Quick resume card */}
          <div className="lg:col-span-4 rounded-2xl bg-[#171921] border border-[#242733] p-5 flex flex-col justify-between gap-4">
            {recentRoom ? (
              <>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9ca3b5]">
                    <PlayCircle className="w-3.5 h-3.5 text-[#00c8ff]" />
                    Jump back in
                  </span>
                  <span className="text-[11px] font-mono text-[#687085]">
                    ID: {recentRoom.id}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <img
                    src={recentRoom.thumbnail}
                    alt={recentRoom.settings.title}
                    className="w-16 h-11 rounded-lg object-cover border border-[#242733] shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">
                      {recentRoom.settings.title}
                    </p>
                    <p className="text-xs text-[#9ca3b5]">
                      {recentRoom.viewerCount} online · {recentRoom.settings.mode}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleJoinRoom(recentRoom)}
                  className="w-full h-10 rounded-xl bg-[#1e212b] hover:bg-[#262a37] border border-[#2d3242] text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors"
                >
                  Rejoin Room
                  <ArrowRight className="w-4 h-4 text-[#00c8ff]" />
                </button>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center text-center h-full py-2 gap-2">
                <Mic2 className="w-6 h-6 text-[#e5b869]" />
                <p className="text-sm font-medium text-white">No recent rooms yet</p>
                <p className="text-xs text-[#9ca3b5]">
                  Join any room below or launch your own stage.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Category Filter Pills */}
        <section className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 max-w-full">
            {CATEGORY_PILLS.map((pill) => {
              const active = category === pill;
              return (
                <button
                  key={pill}
                  type="button"
                  onClick={() => setCategory(pill)}
                  className={`px-4 h-9 rounded-full text-sm font-medium border transition-all whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-[#00c8ff]/16 border-[#00c8ff] text-[#00c8ff]"
                      : "bg-[#171921] border-[#242733] text-[#9ca3b5] hover:text-white hover:border-[#343a4c]"
                  }`}
                >
                  {pill}
                </button>
              );
            })}
          </div>

          <span className="text-xs text-[#687085] font-medium">
            {filteredRooms.length} {filteredRooms.length === 1 ? "room" : "rooms"} live
          </span>
        </section>

        {/* Active Room Grid */}
        <section>
          {!hydrated ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-64 rounded-2xl bg-[#171921] border border-[#242733] animate-pulse"
                />
              ))}
            </div>
          ) : filteredRooms.length === 0 ? (
            <div className="rounded-2xl bg-[#171921] border border-[#242733] p-12 text-center flex flex-col items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-[#00c8ff]/10 border border-[#00c8ff]/20 flex items-center justify-center text-[#00c8ff]">
                <Sparkles className="w-6 h-6" />
              </div>
              <h2 className="text-base font-semibold text-white">No rooms match this filter</h2>
              <p className="text-sm text-[#9ca3b5] max-w-sm">
                Try switching categories or create a brand-new Video Voice Room to kick things off.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCategory("All");
                  setLobbyTab("All");
                }}
                className="mt-1 px-4 h-9 rounded-xl bg-[#1e212b] hover:bg-[#272b38] border border-[#2d3242] text-sm font-medium text-white transition-colors"
              >
                Show All Rooms
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredRooms.map((room) => (
                <RoomCard
                  key={room.id}
                  room={room}
                  isFollowed={state.followedRoomIds.includes(room.id)}
                  onJoin={handleJoinRoom}
                  onToggleFollow={toggleFollowRoom}
                />
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Modals */}
      <SearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
      <CreateRoomModal open={createOpen} onClose={() => setCreateOpen(false)} />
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
