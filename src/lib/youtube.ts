import type { VideoItem } from "@/types/room";

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Extracts a YouTube 11-character video ID from standard watch URLs,
 * short youtu.be links, live URLs, shorts, embeds, or raw IDs.
 */
export function extractYouTubeId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (YOUTUBE_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  try {
    const withProtocol = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const url = new URL(withProtocol);
    const host = url.hostname.replace(/^www\./i, "").toLowerCase();

    if (host === "youtu.be") {
      const candidate = url.pathname.split("/").filter(Boolean)[0];
      return candidate && YOUTUBE_ID_REGEX.test(candidate) ? candidate : null;
    }

    if (
      host === "youtube.com" ||
      host === "m.youtube.com" ||
      host === "music.youtube.com" ||
      host === "youtube-nocookie.com"
    ) {
      const vParam = url.searchParams.get("v");
      if (vParam && YOUTUBE_ID_REGEX.test(vParam)) return vParam;

      const segments = url.pathname.split("/").filter(Boolean);
      const prefixIndex = segments.findIndex((seg) =>
        ["embed", "live", "shorts", "v"].includes(seg)
      );
      if (prefixIndex >= 0 && segments[prefixIndex + 1]) {
        const candidate = segments[prefixIndex + 1];
        return YOUTUBE_ID_REGEX.test(candidate) ? candidate : null;
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function getYouTubeThumbnail(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

export interface CatalogVideo {
  id: string;
  title: string;
  channel: string;
  duration: string;
  isLive?: boolean;
  category: "Music" | "Video" | "Game" | "Chats";
}

/**
 * Curated quick-add YouTube catalog with embeddable videos & live streams.
 */
export const QUICK_ADD_CATALOG: CatalogVideo[] = [
  {
    id: "jfKfPfyJRdk",
    title: "lofi hip hop radio - beats to relax/study to",
    channel: "Lofi Girl",
    duration: "LIVE",
    isLive: true,
    category: "Music",
  },
  {
    id: "4xDzrJKXOOY",
    title: "synthwave radio - beats to chill/game to",
    channel: "Lofi Girl",
    duration: "LIVE",
    isLive: true,
    category: "Music",
  },
  {
    id: "aqz-KE-bpKQ",
    title: "Big Buck Bunny 60fps 4K - Blender Open Movie",
    channel: "Blender",
    duration: "10:34",
    category: "Video",
  },
  {
    id: "eRsGyueVLvQ",
    title: "Sintel - Open Movie Short Film (4K)",
    channel: "Blender Foundation",
    duration: "14:48",
    category: "Video",
  },
  {
    id: "YE7VzlLtp-4",
    title: "Big Buck Bunny - Official Short Film",
    channel: "Blender",
    duration: "09:56",
    category: "Video",
  },
  {
    id: "5qap5aO4i9A",
    title: "Midnight Jazz & Rain - Cozy Ambient Mix",
    channel: "Chilled Sound",
    duration: "LIVE",
    isLive: true,
    category: "Music",
  },
  {
    id: "LXb3EKWsInQ",
    title: "COSTA RICA IN 4K 60fps HDR (Ultra HD)",
    channel: "Jacob + Katie Schwarz",
    duration: "05:13",
    category: "Video",
  },
  {
    id: "ysz5S6PUM-U",
    title: "Late Night Gaming Soundtrack - Focus Beats",
    channel: "Night Arcade",
    duration: "42:10",
    category: "Game",
  },
  {
    id: "M7lc1UVf-VE",
    title: "YouTube Creators Developer Showcase Demo",
    channel: "YouTube Developers",
    duration: "07:21",
    category: "Chats",
  },
  {
    id: "DWcJFNfaw9c",
    title: "Late Night Acoustic Chill Sessions",
    channel: "Studio Afterhours",
    duration: "LIVE",
    isLive: true,
    category: "Music",
  },
];

export function createQueueItem(
  videoId: string,
  addedBy: string,
  addedById: string,
  overrides?: Partial<Pick<VideoItem, "title" | "channel" | "duration" | "isLive">>
): VideoItem {
  const catalogMatch = QUICK_ADD_CATALOG.find((item) => item.id === videoId);
  return {
    id: videoId,
    queueItemId: `q_${videoId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: overrides?.title ?? catalogMatch?.title ?? `YouTube Video (${videoId})`,
    channel: overrides?.channel ?? catalogMatch?.channel ?? "YouTube",
    duration: overrides?.duration ?? catalogMatch?.duration ?? "YouTube",
    isLive: overrides?.isLive ?? catalogMatch?.isLive ?? false,
    thumbnail: getYouTubeThumbnail(videoId),
    addedBy,
    addedById,
    addedAt: Date.now(),
  };
}
