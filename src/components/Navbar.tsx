"use client";

import React from "react";
import { Search, Plus } from "lucide-react";
import type { LobbyTab, RelatedSubTab } from "@/types/room";

interface NavbarProps {
  lobbyTab: LobbyTab;
  relatedSubTab: RelatedSubTab;
  onSelectTab: (tab: LobbyTab) => void;
  onSelectSubTab: (sub: RelatedSubTab) => void;
  onOpenSearch: () => void;
  onOpenCreate: () => void;
}

const LOBBY_TABS: LobbyTab[] = ["Related", "All", "Popular"];
const RELATED_SUB_TABS: RelatedSubTab[] = ["Recents", "I joined", "Following"];

function VelvetCrest() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M12 2L20.5 12L12 22L3.5 12L12 2Z"
        stroke="#d4af6a"
        strokeWidth="1.25"
        fill="rgba(212, 175, 106, 0.08)"
      />
      <path
        d="M12 6.5L16.2 12L12 17.5L7.8 12L12 6.5Z"
        stroke="#e8c98e"
        strokeWidth="1"
        fill="rgba(232, 201, 142, 0.16)"
      />
      <circle cx="12" cy="12" r="1.4" fill="#d4af6a" />
    </svg>
  );
}

export function Navbar({
  lobbyTab,
  relatedSubTab,
  onSelectTab,
  onSelectSubTab,
  onOpenSearch,
  onOpenCreate,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 bg-[#090a0d]/85 backdrop-blur-md border-b border-[rgba(212,175,106,0.16)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-[70px] flex items-center justify-between gap-3">
        {/* Left: Classic Serif Brand Mark + Minimal Antique-Gold Crest */}
        <a
          href="#"
          onClick={(e) => {
            e.preventDefault();
            onSelectTab("All");
          }}
          className="flex items-center gap-2.5 shrink-0 group focus:outline-none"
        >
          <VelvetCrest />
          <span className="font-editorial text-xl sm:text-[22px] tracking-tight text-[#f6f3ec] leading-none">
            Velvet<span className="italic text-[#e8c98e]">Salon</span>
          </span>
        </a>

        {/* Center: Primary Navigation Tabs */}
        <nav
          aria-label="Primary salon navigation"
          className="hidden md:flex items-center gap-7"
        >
          {LOBBY_TABS.map((tab) => {
            const active = lobbyTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => onSelectTab(tab)}
                className={`relative py-2 text-[13px] tracking-[0.04em] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? "text-[#e8c98e]"
                    : "text-[#a8a399] hover:text-[#f6f3ec]"
                }`}
              >
                {tab}
                {active && (
                  <span className="absolute left-0 right-0 -bottom-[21px] h-[1.5px] bg-gradient-to-r from-transparent via-[#d4af6a] to-transparent" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Right: Search ID + Primary Antique-Gold Create Room Button */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            className="inline-flex items-center gap-2 h-9 sm:h-10 px-3 sm:px-4 rounded-full bg-[#111319] hover:bg-[#1a1d26] border border-[rgba(212,175,106,0.2)] hover:border-[rgba(212,175,106,0.45)] text-xs sm:text-[13px] font-medium text-[#d9d4c9] hover:text-[#f6f3ec] transition-all"
          >
            <Search className="w-3.5 h-3.5 text-[#d4af6a]" />
            <span className="hidden sm:inline">Search ID</span>
          </button>

          <button
            type="button"
            onClick={onOpenCreate}
            className="inline-flex items-center gap-1.5 h-9 sm:h-10 px-3.5 sm:px-4.5 rounded-full bg-gradient-to-b from-[#e8c98e] to-[#cfa65d] hover:from-[#eed49f] hover:to-[#d7b16a] text-[#090a0d] text-xs sm:text-[13px] font-semibold tracking-[0.01em] shadow-[0_6px_24px_rgba(212,175,106,0.2)] transition-all active:scale-[0.98]"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Create Room</span>
          </button>
        </div>
      </div>

      {/* Mobile Primary Tabs Strip */}
      <div className="md:hidden border-t border-[rgba(212,175,106,0.1)] bg-[#090a0d]/95">
        <div className="max-w-7xl mx-auto px-4 h-11 flex items-center justify-center gap-6">
          {LOBBY_TABS.map((tab) => {
            const active = lobbyTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => onSelectTab(tab)}
                className={`relative h-full px-1 text-xs font-medium tracking-[0.04em] transition-colors ${
                  active ? "text-[#e8c98e]" : "text-[#a8a399]"
                }`}
              >
                {tab}
                {active && (
                  <span className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#d4af6a]" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Related Sub-Tabs Strip */}
      {lobbyTab === "Related" && (
        <div className="border-t border-[rgba(212,175,106,0.12)] bg-[#0d0f14]/95">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-11 flex items-center md:justify-center gap-2 overflow-x-auto no-scrollbar">
            {RELATED_SUB_TABS.map((sub) => {
              const active = relatedSubTab === sub;
              return (
                <button
                  key={sub}
                  type="button"
                  onClick={() => onSelectSubTab(sub)}
                  className={`px-3.5 h-7 rounded-full text-xs font-medium tracking-wide transition-all whitespace-nowrap border ${
                    active
                      ? "bg-[#d4af6a]/14 border-[rgba(212,175,106,0.5)] text-[#e8c98e]"
                      : "border-transparent text-[#a8a399] hover:text-[#f6f3ec]"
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
  );
}
