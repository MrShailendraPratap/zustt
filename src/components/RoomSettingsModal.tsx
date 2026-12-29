"use client";

import React, { useState } from "react";
import { X, Lock, Check } from "lucide-react";
import type { RoomMode, RoomSettings, RoomTag, RoomTheme } from "@/types/room";
import { ROOM_MODES, ROOM_TAGS, ROOM_THEMES } from "@/lib/mock-data";

interface RoomSettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: RoomSettings;
  onSave: (patch: Partial<RoomSettings>) => void;
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 border-b border-[#242733] last:border-b-0">
      <div>
        <p className="text-sm font-medium text-white">{label}</p>
        <p className="text-xs text-[#687085] mt-0.5">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative w-11 h-6 rounded-full shrink-0 transition-colors duration-200 ${
          checked ? "bg-[#00c8ff]" : "bg-[#2a2e3d]"
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform duration-200 ${
            checked ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
}

export function RoomSettingsModal({
  open,
  onClose,
  settings,
  onSave,
}: RoomSettingsModalProps) {
  if (!open) return null;
  return (
    <RoomSettingsForm
      key={`${settings.title}-${settings.mode}-${settings.tag}-${settings.theme}-${settings.pin}`}
      onClose={onClose}
      settings={settings}
      onSave={onSave}
    />
  );
}

function RoomSettingsForm({
  onClose,
  settings,
  onSave,
}: Omit<RoomSettingsModalProps, "open">) {
  const [title, setTitle] = useState(settings.title);
  const [announcement, setAnnouncement] = useState(settings.announcement);
  const [mode, setMode] = useState<RoomMode>(settings.mode);
  const [tag, setTag] = useState<RoomTag>(settings.tag);
  const [theme, setTheme] = useState<RoomTheme>(settings.theme);
  const [partnerSeatEnabled, setPartnerSeatEnabled] = useState(settings.partnerSeatEnabled);
  const [banTextChatting, setBanTextChatting] = useState(settings.banTextChatting);
  const [banPhotoChatting, setBanPhotoChatting] = useState(settings.banPhotoChatting);
  const [banRedPacket, setBanRedPacket] = useState(settings.banRedPacket);
  const [hasPassword, setHasPassword] = useState(settings.hasPassword);
  const [pin, setPin] = useState(settings.pin);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPin = pin.replace(/\D/g, "").slice(0, 4).padEnd(4, "2");
    onSave({
      title: title.trim() || settings.title,
      announcement: announcement.trim(),
      mode,
      tag,
      theme,
      partnerSeatEnabled,
      banTextChatting,
      banPhotoChatting,
      banRedPacket,
      hasPassword,
      pin: cleanPin,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[85] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/72 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Room Settings"
        className="animate-sheet-up sm:animate-modal w-full sm:max-w-xl max-h-[90vh] rounded-t-2xl sm:rounded-2xl bg-[#171921]/96 border border-[#2a2e3d] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#242733] flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-base font-semibold text-white">Room Settings</h2>
            <p className="text-xs text-[#9ca3b5]">Customize appearance, access, and moderation</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close room settings"
            className="p-1.5 rounded-lg text-[#9ca3b5] hover:text-white hover:bg-white/5 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Title & Announcement */}
          <div className="space-y-3">
            <div>
              <label
                htmlFor="settings-title"
                className="block text-xs font-semibold uppercase tracking-wider text-[#9ca3b5] mb-1.5"
              >
                Title
              </label>
              <input
                id="settings-title"
                type="text"
                maxLength={60}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full h-10 px-3.5 rounded-xl bg-[#0d0e12] border border-[#242733] focus:border-[#00c8ff] focus:outline-none text-sm text-white"
              />
            </div>

            <div>
              <label
                htmlFor="settings-announcement"
                className="block text-xs font-semibold uppercase tracking-wider text-[#9ca3b5] mb-1.5"
              >
                Announcement
              </label>
              <textarea
                id="settings-announcement"
                rows={2}
                maxLength={200}
                value={announcement}
                onChange={(e) => setAnnouncement(e.target.value)}
                placeholder="Share room rules or tonight's watch schedule..."
                className="w-full p-3 rounded-xl bg-[#0d0e12] border border-[#242733] focus:border-[#00c8ff] focus:outline-none text-sm text-white placeholder:text-[#687085] resize-none"
              />
            </div>
          </div>

          {/* Room Mode */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#9ca3b5] mb-2">
              Room Mode
            </p>
            <div className="grid grid-cols-4 gap-2">
              {ROOM_MODES.map((m) => (
                <button
                  key={m.mode}
                  type="button"
                  onClick={() => setMode(m.mode)}
                  className={`h-9 rounded-xl text-xs font-semibold border transition-all ${
                    mode === m.mode
                      ? "bg-[#00c8ff]/16 border-[#00c8ff] text-[#00c8ff]"
                      : "bg-[#0d0e12] border-[#242733] text-[#9ca3b5] hover:text-white"
                  }`}
                >
                  {m.mode}
                </button>
              ))}
            </div>
          </div>

          {/* Room Tag */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#9ca3b5] mb-2">
              Room Tag
            </p>
            <div className="flex flex-wrap gap-2">
              {ROOM_TAGS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTag(t)}
                  className={`px-3.5 h-8 rounded-full text-xs font-semibold border transition-all ${
                    tag === t
                      ? "bg-[#e5b869]/18 border-[#e5b869] text-[#e5b869]"
                      : "bg-[#0d0e12] border-[#242733] text-[#9ca3b5] hover:text-white"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* Room Background Theme Picker */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#9ca3b5] mb-2">
              Room Background
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {ROOM_THEMES.map((item) => {
                const active = theme === item.theme;
                return (
                  <button
                    key={item.theme}
                    type="button"
                    onClick={() => setTheme(item.theme)}
                    className={`relative rounded-xl p-2 border text-left transition-all ${
                      active
                        ? "border-[#00c8ff] bg-[#00c8ff]/10"
                        : "border-[#242733] bg-[#0d0e12] hover:border-[#343a4c]"
                    }`}
                  >
                    <div
                      className="h-12 w-full rounded-lg border border-white/10 mb-2 flex items-center justify-center"
                      style={{ background: item.swatch }}
                    >
                      {active && (
                        <span className="w-5 h-5 rounded-full bg-[#00c8ff] text-[#0d0e12] flex items-center justify-center">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-white">{item.label}</p>
                    <p className="text-[10px] text-[#687085] leading-tight mt-0.5">
                      {item.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Partner Seat & Moderation Toggles */}
          <div className="rounded-xl bg-[#0d0e12]/80 border border-[#242733] px-4">
            <ToggleRow
              label="Partner Seat"
              description="Highlight Seat #2 with a special partner badge"
              checked={partnerSeatEnabled}
              onChange={setPartnerSeatEnabled}
            />
            <ToggleRow
              label="Ban Text Chatting"
              description="Prevent non-host members from sending text messages"
              checked={banTextChatting}
              onChange={setBanTextChatting}
            />
            <ToggleRow
              label="Ban Photo Chatting"
              description="Prevent non-host members from sending images"
              checked={banPhotoChatting}
              onChange={setBanPhotoChatting}
            />
            <ToggleRow
              label="Ban Red Packet"
              description="Disable gift/red-packet drops inside this room"
              checked={banRedPacket}
              onChange={setBanRedPacket}
            />
          </div>

          {/* Password toggle + PIN editor */}
          <div className="rounded-xl bg-[#0d0e12]/80 border border-[#242733] p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Lock className="w-4 h-4 text-[#e5b869]" />
                <div>
                  <p className="text-sm font-medium text-white">Password</p>
                  <p className="text-xs text-[#687085]">Lock room entry behind a 4-digit PIN</p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={hasPassword}
                aria-label="Toggle password lock"
                onClick={() => setHasPassword((prev) => !prev)}
                className={`relative w-11 h-6 rounded-full transition-colors ${
                  hasPassword ? "bg-[#00c8ff]" : "bg-[#2a2e3d]"
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    hasPassword ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>

            {hasPassword && (
              <div className="pt-2 border-t border-[#242733] flex items-center justify-between">
                <label htmlFor="settings-pin" className="text-xs font-medium text-[#9ca3b5]">
                  4-Digit PIN
                </label>
                <input
                  id="settings-pin"
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  className="w-28 h-9 px-3 rounded-lg bg-[#171921] border border-[#2d3242] focus:border-[#e5b869] focus:outline-none text-center font-mono text-base tracking-[0.3em] text-[#e5b869]"
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 pt-1 pb-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-11 rounded-xl border border-[#242733] hover:bg-white/5 text-sm font-medium text-[#9ca3b5] hover:text-white transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-[1.5] h-11 rounded-xl bg-[#00c8ff] hover:bg-[#24d3ff] text-[#0d0e12] text-sm font-bold transition-colors"
            >
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
