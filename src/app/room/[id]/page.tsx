import React, { Suspense } from "react";
import { RoomView } from "@/components/RoomView";

export default function RoomPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0d0e12] flex items-center justify-center p-6">
          <div className="flex flex-col items-center gap-3">
            <div className="w-10 h-10 rounded-full border-2 border-[#00c8ff]/30 border-t-[#00c8ff] animate-spin" />
            <p className="text-sm text-[#9ca3b5]">Loading room...</p>
          </div>
        </div>
      }
    >
      <RoomView />
    </Suspense>
  );
}
