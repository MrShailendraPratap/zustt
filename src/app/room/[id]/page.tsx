import React, { Suspense } from "react";
import { RoomView } from "@/components/RoomView";

export default function RoomPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#090a0d] flex items-center justify-center p-6">
          <div className="flex flex-col items-center gap-3.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/zustt-logo.png"
              alt="Zustt"
              className="w-12 h-12 rounded-xl object-contain animate-pulse"
            />
            <p className="text-sm text-[#a8a399]">Loading room...</p>
          </div>
        </div>
      }
    >
      <RoomView />
    </Suspense>
  );
}
