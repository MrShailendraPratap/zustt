"use client";

import React from "react";

interface AvatarProps {
  initials: string;
  color: string;
  ringColor?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
  speaking?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps["size"]>, string> = {
  xs: "w-7 h-7 text-[10px]",
  sm: "w-9 h-9 text-xs",
  md: "w-11 h-11 text-sm",
  lg: "w-12 h-12 text-sm sm:w-14 sm:h-14 sm:text-base",
  xl: "w-16 h-16 text-lg",
};

export function Avatar({
  initials,
  color,
  ringColor = "#e5b869",
  size = "md",
  className = "",
  speaking = false,
}: AvatarProps) {
  return (
    <div
      className={`relative shrink-0 rounded-full flex items-center justify-center font-bold tracking-wide text-[#f5f7fb] select-none transition-all duration-200 ${SIZE_CLASSES[size]} ${
        speaking ? "seat-speaking" : ""
      } ${className}`}
      style={{
        background: `radial-gradient(circle at 30% 25%, rgba(255,255,255,0.16), transparent 60%), ${color}`,
        boxShadow: speaking ? undefined : `0 0 0 2px ${ringColor}`,
      }}
    >
      {initials.slice(0, 2).toUpperCase()}
    </div>
  );
}
