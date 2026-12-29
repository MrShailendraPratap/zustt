"use client";

import React, { useRef, useState } from "react";
import { X, Flag, Upload, Film, ShieldAlert } from "lucide-react";
import type { ReportEvidence } from "@/types/room";
import { REPORT_REASONS } from "@/lib/mock-data";

interface ReportModalProps {
  open: boolean;
  onClose: () => void;
  roomId: string;
  onShowToast: (message: string, tone?: "info" | "success" | "warning" | "error") => void;
}

export function ReportModal({ open, onClose, roomId, onShowToast }: ReportModalProps) {
  const [selectedReason, setSelectedReason] = useState<string>("");
  const [details, setDetails] = useState("");
  const [evidence, setEvidence] = useState<ReportEvidence[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const handleEvidenceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;

    const remaining = Math.max(0, 4 - evidence.length);
    const slice = files.slice(0, remaining);

    slice.forEach((file) => {
      const isVideo = file.type.startsWith("video/");
      const url = URL.createObjectURL(file);
      setEvidence((prev) =>
        prev.length >= 4
          ? prev
          : [
              ...prev,
              {
                id: `ev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                name: file.name,
                type: isVideo ? "video" : "image",
                url,
              },
            ]
      );
    });
  };

  const handleRemoveEvidence = (id: string) => {
    setEvidence((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReason) {
      onShowToast("Please select a report reason first.", "warning");
      return;
    }

    evidence.forEach((item) => URL.revokeObjectURL(item.url));
    setEvidence([]);
    setDetails("");
    setSelectedReason("");
    onShowToast(`Report submitted for Room #${roomId}. Thank you for helping keep VelvetSalon safe.`, "success");
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/72 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Report Room"
        className="animate-sheet-up sm:animate-modal w-full sm:max-w-lg max-h-[90vh] rounded-t-2xl sm:rounded-2xl bg-[#171921]/96 border border-[#2a2e3d] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#242733] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <Flag className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">Report Room</h2>
              <p className="text-xs text-[#9ca3b5] font-mono">Video ID: {roomId}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report modal"
            className="p-1.5 rounded-lg text-[#9ca3b5] hover:text-white hover:bg-white/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Reason radio list */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#9ca3b5] mb-2.5">
              Select Reason
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {REPORT_REASONS.map((reason) => {
                const active = selectedReason === reason.id;
                return (
                  <label
                    key={reason.id}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border cursor-pointer text-sm transition-colors ${
                      active
                        ? "bg-[#00c8ff]/12 border-[#00c8ff] text-white"
                        : "bg-[#0d0e12]/70 border-[#242733] text-[#cfd6e6] hover:border-[#343a4c]"
                    }`}
                  >
                    <input
                      type="radio"
                      name="report-reason"
                      value={reason.id}
                      checked={active}
                      onChange={() => setSelectedReason(reason.id)}
                      className="sr-only"
                    />
                    <span
                      className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        active ? "border-[#00c8ff]" : "border-[#687085]"
                      }`}
                    >
                      {active && <span className="w-2 h-2 rounded-full bg-[#00c8ff]" />}
                    </span>
                    <span className="truncate">{reason.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Details textarea */}
          <div>
            <label
              htmlFor="report-details"
              className="block text-xs font-semibold uppercase tracking-wider text-[#9ca3b5] mb-2"
            >
              Details
            </label>
            <textarea
              id="report-details"
              rows={3}
              maxLength={500}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Describe what happened so our moderation team can review accurately..."
              className="w-full p-3 rounded-xl bg-[#0d0e12] border border-[#242733] focus:border-[#00c8ff] focus:outline-none text-sm text-white placeholder:text-[#687085] resize-none"
            />
          </div>

          {/* Evidence upload zone */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#9ca3b5]">
                Evidence (Images / Videos)
              </p>
              <span className="text-xs font-mono text-[#e5b869]">{evidence.length}/4</span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*"
              multiple
              onChange={handleEvidenceChange}
              className="hidden"
            />

            <div className="grid grid-cols-4 gap-2.5">
              {evidence.map((item) => (
                <div
                  key={item.id}
                  className="relative aspect-square rounded-xl overflow-hidden bg-[#0d0e12] border border-[#2a2e3d]"
                >
                  {item.type === "video" ? (
                    <div className="w-full h-full flex flex-col items-center justify-center text-[#00c8ff] p-1">
                      <Film className="w-5 h-5" />
                      <span className="text-[9px] text-[#9ca3b5] mt-1 truncate max-w-full">
                        {item.name}
                      </span>
                    </div>
                  ) : (
                    <img
                      src={item.url}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => handleRemoveEvidence(item.id)}
                    aria-label={`Remove ${item.name}`}
                    className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 text-white flex items-center justify-center"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}

              {evidence.length < 4 && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="aspect-square rounded-xl border-2 border-dashed border-[#2d3242] hover:border-[#00c8ff] bg-[#0d0e12]/60 hover:bg-[#00c8ff]/5 flex flex-col items-center justify-center gap-1 text-[#9ca3b5] hover:text-[#00c8ff] transition-colors"
                >
                  <Upload className="w-4 h-4" />
                  <span className="text-[10px] font-medium">Upload</span>
                </button>
              )}
            </div>
          </div>

          {/* Disclaimer */}
          <div className="rounded-xl bg-[#e5b869]/8 border border-[#e5b869]/22 p-3 flex items-start gap-2.5 text-xs text-[#e5b869]/90 leading-relaxed">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <p>
              False or malicious reports may lead to temporary restrictions on your account.
              All reports are reviewed confidentially by our trust &amp; safety team.
            </p>
          </div>

          <button
            type="submit"
            className="w-full h-11 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-sm font-bold transition-colors"
          >
            Submit
          </button>
        </form>
      </div>
    </div>
  );
}
