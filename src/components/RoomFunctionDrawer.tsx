"use client";

import React from "react";
import {
  X,
  Mic,
  Gavel,
  PlaySquare,
  Gamepad2,
  UserPlus,
  Settings,
  Volume2,
  Flag,
  LogOut,
  Link2,
  Hash,
} from "lucide-react";
import type { RoomMode } from "@/types/room";
import { ROOM_MODES } from "@/lib/mock-data";

interface RoomFunctionDrawerProps {
  open: boolean;
  onClose: () => void;
  currentMode: RoomMode;
  isHost?: boolean;
  onSwitchMode: (mode: RoomMode) => void;
  onCopyLink?: () => void;
  onCopyRoomId?: () => void;
  onInvite: () => void;
  onSettings: () => void;
  onVolume: () => void;
  onReport: () => void;
  onExit: () => void;
}

const MODE_ICON: Record<RoomMode, React.ReactNode> = {
  Normal: <Mic className="w-4 h-4" />,
  Auction: <Gavel className="w-4 h-4" />,
  Video: <PlaySquare className="w-4 h-4" />,
  Games: <Gamepad2 className="w-4 h-4" />,
};

export function RoomFunctionDrawer({
  open,
  onClose,
  currentMode,
  isHost = false,
  onSwitchMode,
  onCopyLink,
  onCopyRoomId,
  onInvite,
  onSettings,
  onVolume,
  onReport,
  onExit,
}: RoomFunctionDrawerProps) {
  if (!open) return null;

  const actions = [
    ...(onCopyLink
      ? [
          {
            label: "Copy Link",
            icon: <Link2 className="w-5 h-5" />,
            color: "text-[#00c8ff] bg-[#00c8ff]/12 border-[#00c8ff]/25",
            onClick: () => {
              onCopyLink();
              onClose();
            },
          },
        ]
      : []),
    ...(onCopyRoomId
      ? [
          {
            label: "Copy Room ID",
            icon: <Hash className="w-5 h-5" />,
            color: "text-[#e5b869] bg-[#e5b869]/12 border-[#e5b869]/25",
            onClick: () => {
              onCopyRoomId();
              onClose();
            },
          },
        ]
      : []),
    {
      label: "Invite Friends",
      icon: <UserPlus className="w-5 h-5" />,
      color: "text-[#00c8ff] bg-[#00c8ff]/12 border-[#00c8ff]/25",
      onClick: () => {
        onClose();
        onInvite();
      },
    },
    {
      label: "Settings",
      icon: <Settings className="w-5 h-5" />,
      color: "text-[#e5b869] bg-[#e5b869]/12 border-[#e5b869]/25",
      onClick: () => {
        onClose();
        onSettings();
      },
    },
    {
      label: "Volume",
      icon: <Volume2 className="w-5 h-5" />,
      color: "text-[#f5f7fb] bg-white/8 border-white/15",
      onClick: () => {
        onClose();
        onVolume();
      },
    },
    {
      label: "Report Room",
      icon: <Flag className="w-5 h-5" />,
      color: "text-amber-300 bg-amber-500/12 border-amber-500/25",
      onClick: () => {
        onClose();
        onReport();
      },
    },
    {
      label: isHost ? "End Room" : "Leave Room",
      icon: <LogOut className="w-5 h-5" />,
      color: "text-rose-400 bg-rose-500/12 border-rose-500/25",
      onClick: () => {
        onClose();
        onExit();
      },
    },
  ];

  return (
    <div
      className="fixed inset-0 z-[85] flex items-end sm:items-center sm:justify-end bg-black/68 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up w-full sm:w-96 sm:h-full rounded-t-3xl sm:rounded-none bg-[#171921]/95 backdrop-blur-xl border-t sm:border-t-0 sm:border-l border-[#2a2e3d] p-5 sm:p-6 shadow-2xl flex flex-col gap-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white">Room Menu</h2>
            <p className="text-xs text-[#9ca3b5]">Switch mode or manage room controls</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close room menu"
            className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-[#9ca3b5] hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#9ca3b5]">
            Room Mode
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            {ROOM_MODES.map((item) => {
              const active = currentMode === item.mode;
              return (
                <button
                  key={item.mode}
                  type="button"
                  onClick={() => onSwitchMode(item.mode)}
                  className={`relative flex items-center gap-2.5 p-3 rounded-xl border text-left transition-all ${
                    active
                      ? "bg-[#00c8ff]/14 border-[#00c8ff] text-white"
                      : "bg-[#0d0e12]/70 border-[#242733] text-[#9ca3b5] hover:border-[#343a4c] hover:text-white"
                  }`}
                >
                  <span
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      active ? "bg-[#00c8ff] text-[#0d0e12]" : "bg-[#1e212b] text-[#9ca3b5]"
                    }`}
                  >
                    {MODE_ICON[item.mode]}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold leading-tight">{item.mode}</p>
                    {item.isNew && (
                      <span className="text-[9px] font-bold text-[#e5b869]">NEW</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Action Grid */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#9ca3b5]">
            Quick Actions
          </p>
          <div className="grid grid-cols-3 sm:grid-cols-2 gap-2.5">
            {actions.map((action) => (
              <button
                key={action.label}
                type="button"
                onClick={action.onClick}
                className="flex flex-col items-center justify-center gap-2 p-3.5 rounded-2xl bg-[#0d0e12]/70 hover:bg-[#1e212b] border border-[#242733] hover:border-[#343a4c] transition-all text-center"
              >
                <span
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center ${action.color}`}
                >
                  {action.icon}
                </span>
                <span className="text-xs font-medium text-[#e5e7eb] leading-tight">
                  {action.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
