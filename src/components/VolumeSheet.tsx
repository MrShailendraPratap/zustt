"use client";

import React from "react";
import { X, Tv, VolumeX, Volume2, Mic, Headphones } from "lucide-react";
import type { AudioSettings } from "@/types/room";

interface VolumeSheetProps {
  open: boolean;
  onClose: () => void;
  audio: AudioSettings;
  onChange: (patch: Partial<AudioSettings>) => void;
}

export function VolumeSheet({ open, onClose, audio, onChange }: VolumeSheetProps) {
  if (!open) return null;

  const effectiveVideo = audio.videoMuted ? 0 : audio.videoVolume;
  const effectiveVoice = audio.voiceMuted ? 0 : audio.voiceVolume;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/68 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up sm:animate-modal w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#171921]/96 backdrop-blur-xl border border-[#2a2e3d] p-6 shadow-2xl space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white">Volume Controls</h2>
            <p className="text-xs text-[#9ca3b5]">Balance video playback and voice chat independently</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close volume controls"
            className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-[#9ca3b5] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Video Volume Slider */}
        <div className="space-y-3 rounded-2xl bg-[#0d0e12]/80 border border-[#242733] p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Tv className="w-4 h-4 text-[#00c8ff]" />
              <span className="text-sm font-semibold text-white">Video Volume</span>
            </div>
            <span className="text-xs font-mono text-[#00c8ff] font-semibold">
              {effectiveVideo}%
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onChange({ videoMuted: !audio.videoMuted })}
              aria-label={audio.videoMuted ? "Unmute video" : "Mute video"}
              className={`w-9 h-9 rounded-full flex items-center justify-center border shrink-0 transition-colors ${
                audio.videoMuted || audio.videoVolume === 0
                  ? "bg-rose-500/15 border-rose-500/35 text-rose-400"
                  : "bg-[#171921] border-[#2a2e3d] text-[#00c8ff]"
              }`}
            >
              {audio.videoMuted || audio.videoVolume === 0 ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>

            <input
              type="range"
              min={0}
              max={100}
              value={effectiveVideo}
              aria-label="Video Volume"
              onChange={(e) => {
                const next = Number(e.target.value);
                onChange({ videoVolume: next, videoMuted: next === 0 });
              }}
              className="vibe-slider flex-1"
            />
          </div>
        </div>

        {/* Voice Volume Slider */}
        <div className="space-y-3 rounded-2xl bg-[#0d0e12]/80 border border-[#242733] p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Headphones className="w-4 h-4 text-[#e5b869]" />
              <span className="text-sm font-semibold text-white">Voice Volume</span>
            </div>
            <span className="text-xs font-mono text-[#e5b869] font-semibold">
              {effectiveVoice}%
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onChange({ voiceMuted: !audio.voiceMuted })}
              aria-label={audio.voiceMuted ? "Unmute voice chat" : "Mute voice chat"}
              className={`w-9 h-9 rounded-full flex items-center justify-center border shrink-0 transition-colors ${
                audio.voiceMuted || audio.voiceVolume === 0
                  ? "bg-rose-500/15 border-rose-500/35 text-rose-400"
                  : "bg-[#171921] border-[#2a2e3d] text-[#e5b869]"
              }`}
            >
              {audio.voiceMuted || audio.voiceVolume === 0 ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Mic className="w-4 h-4" />
              )}
            </button>

            <input
              type="range"
              min={0}
              max={100}
              value={effectiveVoice}
              aria-label="Voice Volume"
              onChange={(e) => {
                const next = Number(e.target.value);
                onChange({ voiceVolume: next, voiceMuted: next === 0 });
              }}
              className="vibe-slider gold-slider flex-1"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
