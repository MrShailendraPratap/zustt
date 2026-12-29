import React, { Suspense } from "react";
import { RoomView } from "@/components/RoomView";

export default function RoomPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-gradient-to-b from-sky-50 via-white to-slate-50 dark:from-[#0B132B] dark:via-[#0E1730] dark:to-[#090F22] flex items-center justify-center p-6">
          <div className="flex flex-col items-center gap-3.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/zustt-logo.png"
              alt="Zustt"
              className="w-12 h-12 rounded-xl object-contain animate-pulse shadow-md"
            />
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              Loading room...
            </p>
          </div>
        </div>
      }
    >
      <RoomView />
    </Suspense>
  );
}
