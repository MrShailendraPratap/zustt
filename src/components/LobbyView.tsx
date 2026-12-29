"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { useApp } from "@/context/AppContext";
import type {
  CategoryFilter,
  LobbyTab,
  RelatedSubTab,
  Room,
  RoomMode,
} from "@/types/room";
import { Navbar } from "@/components/Navbar";
import { HeroSpotlight } from "@/components/HeroSpotlight";
import { RoomCard } from "@/components/RoomCard";
import { SearchModal } from "@/components/SearchModal";
import { CreateRoomModal } from "@/components/CreateRoomModal";
import { RoomPreviewDrawer } from "@/components/RoomPreviewDrawer";
import { PinPromptModal } from "@/components/PinPromptModal";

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
  const { state, hydrated, toggleFollowRoom, unlockRoom, showToast } = useApp();

  const [lobbyTab, setLobbyTab] = useState<LobbyTab>("All");
  const [relatedSubTab, setRelatedSubTab] = useState<RelatedSubTab>("Recents");
  const [category, setCategory] = useState<CategoryFilter>("All");
  const [searchOpen, setSearchOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [createInitialMode, setCreateInitialMode] = useState<RoomMode>("Video");
  const [previewRoom, setPreviewRoom] = useState<Room | null>(null);
  const [pendingPinRoom, setPendingPinRoom] = useState<Room | null>(null);

  const featuredRoom = useMemo(() => {
    return (
      state.rooms.find((r) => r.isFeatured) ??
      state.rooms.find((r) => r.id === "9402817") ??
      state.rooms[0]
    );
  }, [state.rooms]);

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

  // Keep preview drawer hydrated with live room changes
  const activePreviewRoom = previewRoom
    ? state.rooms.find((r) => r.id === previewRoom.id) ?? previewRoom
    : null;

  const handleEnterRoom = (room: Room) => {
    const needsPin =
      room.settings.hasPassword &&
      room.hostId !== state.currentUser.id &&
      !state.unlockedRoomIds.includes(room.id);

    if (needsPin) {
      setPreviewRoom(null);
      setPendingPinRoom(room);
      return;
    }
    setPreviewRoom(null);
    router.push(`/room/${room.id}`);
  };

  const handleOpenCreateWithMode = (mode: RoomMode) => {
    setCreateInitialMode(mode);
    setCreateOpen(true);
  };

  const handleCopyId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      showToast(`Copied Video ID: ${id}`, "success");
    } catch {
      showToast(`Video ID: ${id}`, "info");
    }
  };

  return (
    <div className="min-h-screen bg-[#090a0d] text-[#f6f3ec] flex flex-col">
      <Navbar
        lobbyTab={lobbyTab}
        relatedSubTab={relatedSubTab}
        onSelectTab={setLobbyTab}
        onSelectSubTab={setRelatedSubTab}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenCreate={() => handleOpenCreateWithMode("Video")}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 lg:py-10 space-y-8 sm:space-y-10">
        {/* Hero Spotlight Lounge */}
        {featuredRoom && (
          <HeroSpotlight
            featuredRoom={featuredRoom}
            onJoinScreening={(room) => setPreviewRoom(room)}
            onQuickCreate={handleOpenCreateWithMode}
          />
        )}

        {/* Delicate 1px gold divider */}
        <div className="gold-hairline" aria-hidden="true" />

        {/* Category Filter Strip */}
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1">
              <p className="text-[11px] uppercase tracking-[0.2em] font-semibold text-[#d4af6a]">
                Curated Salons
              </p>
              <h2 className="font-editorial text-2xl sm:text-3xl text-[#f6f3ec]">
                {lobbyTab === "Related"
                  ? relatedSubTab
                  : lobbyTab === "Popular"
                  ? "Most Attended Tonight"
                  : "All Open Rooms"}
              </h2>
            </div>

            <span className="text-xs text-[#8a867e] font-medium tabular-nums">
              {filteredRooms.length} {filteredRooms.length === 1 ? "salon" : "salons"} on air
            </span>
          </div>

          <div
            role="tablist"
            aria-label="Filter rooms by category"
            className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
          >
            {CATEGORY_PILLS.map((pill) => {
              const active = category === pill;
              return (
                <button
                  key={pill}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategory(pill)}
                  className={`relative px-4.5 h-9.5 rounded-full text-xs sm:text-[13px] font-medium tracking-wide border transition-all whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-[#d4af6a]/14 border-[#d4af6a] text-[#e8c98e] shadow-[0_0_20px_rgba(212,175,106,0.12)]"
                      : "bg-[#111319] border-[rgba(212,175,106,0.16)] text-[#a8a399] hover:text-[#f6f3ec] hover:border-[rgba(212,175,106,0.34)]"
                  }`}
                >
                  {pill}
                </button>
              );
            })}
          </div>
        </section>

        {/* Classic 3-Column Room Cards Grid */}
        <section>
          {!hydrated ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 lg:gap-6">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-80 rounded-[18px] bg-[#111319] border border-[rgba(212,175,106,0.12)] animate-pulse"
                />
              ))}
            </div>
          ) : filteredRooms.length === 0 ? (
            <div className="rounded-[22px] bg-[#111319] border border-[rgba(212,175,106,0.18)] p-12 text-center flex flex-col items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-[#d4af6a]/12 border border-[rgba(212,175,106,0.3)] flex items-center justify-center text-[#e8c98e]">
                <Sparkles className="w-5 h-5" />
              </div>
              <h3 className="font-editorial text-xl text-[#f6f3ec]">
                No salons match this selection
              </h3>
              <p className="text-sm text-[#a8a399] max-w-sm">
                Switch categories or host a private screening of your own.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCategory("All");
                  setLobbyTab("All");
                }}
                className="mt-2 px-5 h-9.5 rounded-full bg-[#1a1d26] hover:bg-[#232735] border border-[rgba(212,175,106,0.3)] text-xs font-semibold text-[#e8c98e] transition-colors"
              >
                View All Salons
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 lg:gap-6">
              {filteredRooms.map((room) => (
                <RoomCard
                  key={room.id}
                  room={room}
                  isFollowed={state.followedRoomIds.includes(room.id)}
                  onSelect={(selected) => setPreviewRoom(selected)}
                  onToggleFollow={toggleFollowRoom}
                />
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Subtle Editorial Footer */}
      <footer className="mt-8 border-t border-[rgba(212,175,106,0.14)] bg-[#090a0d]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#8a867e]">
          <div className="flex items-center gap-2">
            <img
              src="/icons/zustt-logo.png"
              alt="Zustt logo"
              className="w-6 h-6 rounded-md object-contain shrink-0"
            />
            <p className="font-editorial text-sm text-[#d4af6a]">
              Zus<span className="italic text-[#e8c98e]">tt</span>
            </p>
          </div>
          <p>Obsidian Video &amp; Voice Watch-Party Lounge · Synced YouTube Screening</p>
        </div>
      </footer>

      {/* Modals & Slide-Over Preview Drawer */}
      <SearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectRoom={(room) => setPreviewRoom(room)}
      />

      <CreateRoomModal
        open={createOpen}
        initialMode={createInitialMode}
        onClose={() => setCreateOpen(false)}
        onCreated={(room) => {
          setLobbyTab("All");
          setCategory("All");
          setPreviewRoom(room);
        }}
      />

      <RoomPreviewDrawer
        room={activePreviewRoom}
        onClose={() => setPreviewRoom(null)}
        onEnterRoom={handleEnterRoom}
        onCopyId={handleCopyId}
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
