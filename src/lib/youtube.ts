import type { VideoItem } from "@/types/room";

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const YOUTUBE_PLAYLIST_REGEX = /^(PL|UU|FL|RD|OLAK5uy_|LL)[a-zA-Z0-9_-]{10,60}$/;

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

/**
 * Extracts a YouTube playlist ID from a playlist URL, watch?v=...&list=... URL,
 * or raw playlist ID (e.g. PL..., UU..., OLAK5uy_..., RD...).
 */
export function extractYouTubePlaylistId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (YOUTUBE_PLAYLIST_REGEX.test(trimmed)) {
    return trimmed;
  }

  try {
    const withProtocol = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const url = new URL(withProtocol);
    const host = url.hostname.replace(/^www\./i, "").toLowerCase();

    if (
      host === "youtube.com" ||
      host === "m.youtube.com" ||
      host === "music.youtube.com" ||
      host === "youtube-nocookie.com" ||
      host === "youtu.be"
    ) {
      const listParam = url.searchParams.get("list");
      if (listParam && /^[a-zA-Z0-9_-]{10,64}$/.test(listParam)) {
        return listParam;
      }
    }
  } catch {
    return null;
  }

  return null;
}

export type ParsedYouTubeInput =
  | { kind: "playlist"; playlistId: string; videoId: string | null }
  | { kind: "video"; videoId: string }
  | null;

/**
 * Auto-detects whether a pasted string is a YouTube playlist link/ID or single video link/ID.
 */
export function parseYouTubeInput(input: string): ParsedYouTubeInput {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const playlistId = extractYouTubePlaylistId(trimmed);
  const videoId = extractYouTubeId(trimmed);

  // If the link explicitly points to a playlist (e.g. /playlist?list=... or raw PL... or ?list=...), treat as playlist
  if (playlistId) {
    return { kind: "playlist", playlistId, videoId };
  }
  if (videoId) {
    return { kind: "video", videoId };
  }
  return null;
}

export function getYouTubeThumbnail(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

export function getYouTubeApiKey(): string {
  if (typeof process === "undefined") return "";
  return (
    process.env.NEXT_PUBLIC_YOUTUBE_API_KEY?.trim() ||
    process.env.VITE_YOUTUBE_API_KEY?.trim() ||
    ""
  );
}

export interface YouTubeSearchResult {
  id: string;
  kind: "video" | "playlist";
  title: string;
  channel: string;
  thumbnail: string;
  isLive?: boolean;
  duration?: string;
  publishedAt?: string;
}

function formatIsoDuration(iso: string): string {
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return "";
  const hours = Number(match[1] ?? 0);
  const mins = Number(match[2] ?? 0);
  const secs = Number(match[3] ?? 0);
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

/**
 * Fetches live YouTube Data API v3 search results (maxResults=12).
 * For video searches, performs a batch `videos?part=contentDetails` lookup to attach durations.
 */
export async function searchYouTubeApi(
  query: string,
  type: "video" | "playlist"
): Promise<{ results: YouTubeSearchResult[]; error?: string; missingKey?: boolean }> {
  const apiKey = getYouTubeApiKey();
  if (!apiKey) {
    return { results: [], missingKey: true };
  }

  const q = query.trim();
  if (!q) {
    return { results: [] };
  }

  try {
    const params = new URLSearchParams({
      part: "snippet",
      type,
      maxResults: "12",
      q,
      key: apiKey,
    });
    const res = await fetch(
      `https://www.googleapis.com/youtube/v3/search?${params.toString()}`
    );
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      const message =
        data?.error?.message || `YouTube search failed (HTTP ${res.status}).`;
      return { results: [], error: message };
    }

    const data = (await res.json()) as {
      items?: Array<{
        id?: { videoId?: string; playlistId?: string };
        snippet?: {
          title?: string;
          channelTitle?: string;
          publishedAt?: string;
          liveBroadcastContent?: string;
          thumbnails?: {
            high?: { url?: string };
            medium?: { url?: string };
            default?: { url?: string };
          };
        };
      }>;
    };

    const results: YouTubeSearchResult[] = [];
    for (const item of data.items ?? []) {
      const id =
        type === "video" ? item.id?.videoId : item.id?.playlistId;
      if (!id) continue;
      const snip = item.snippet;
      const thumbnail =
        snip?.thumbnails?.high?.url ||
        snip?.thumbnails?.medium?.url ||
        snip?.thumbnails?.default?.url ||
        (type === "video" ? getYouTubeThumbnail(id) : "/images/thumb-video.jpg");

      const isLive = type === "video" && snip?.liveBroadcastContent === "live";
      results.push({
        id,
        kind: type,
        title: decodeHtmlEntities(snip?.title || `YouTube ${type} (${id})`),
        channel: decodeHtmlEntities(snip?.channelTitle || "YouTube"),
        thumbnail,
        isLive,
        duration: isLive ? "LIVE" : undefined,
        publishedAt: snip?.publishedAt,
      });
    }

    // Batch-fetch exact video durations for non-live video results
    if (type === "video" && results.length > 0) {
      const ids = results.map((r) => r.id).join(",");
      try {
        const durParams = new URLSearchParams({
          part: "contentDetails",
          id: ids,
          key: apiKey,
        });
        const durRes = await fetch(
          `https://www.googleapis.com/youtube/v3/videos?${durParams.toString()}`
        );
        if (durRes.ok) {
          const durData = (await durRes.json()) as {
            items?: Array<{
              id?: string;
              contentDetails?: { duration?: string };
            }>;
          };
          const durMap = new Map<string, string>();
          for (const entry of durData.items ?? []) {
            if (!entry.id || !entry.contentDetails?.duration) continue;
            const formatted = formatIsoDuration(entry.contentDetails.duration);
            if (formatted && formatted !== "0:00") {
              durMap.set(entry.id, formatted);
            }
          }
          for (const r of results) {
            if (!r.isLive && durMap.has(r.id)) {
              r.duration = durMap.get(r.id);
            }
          }
        }
      } catch {
        // Duration lookup is best-effort; keep search results even if it fails
      }
    }

    return { results };
  } catch {
    return {
      results: [],
      error: "Network error while searching YouTube. Please try again.",
    };
  }
}

/**
 * Fetches up to 20 items from a YouTube playlist using YouTube Data API v3 (`playlistItems`).
 * If no API key is configured, returns `missingKey: true` so the player can fall back
 * cleanly to native YouTube IFrame playlist embedding (`listType: 'playlist'`).
 */
export async function fetchYouTubePlaylistItems(
  playlistId: string,
  addedBy: string,
  addedById: string
): Promise<{
  items: VideoItem[];
  playlistTitle?: string;
  missingKey?: boolean;
  error?: string;
}> {
  const apiKey = getYouTubeApiKey();
  if (!apiKey) {
    return { items: [], missingKey: true };
  }

  try {
    const itemsParams = new URLSearchParams({
      part: "snippet,contentDetails",
      playlistId,
      maxResults: "20",
      key: apiKey,
    });
    const metaParams = new URLSearchParams({
      part: "snippet",
      id: playlistId,
      key: apiKey,
    });

    const [itemsRes, metaRes] = await Promise.all([
      fetch(`https://www.googleapis.com/youtube/v3/playlistItems?${itemsParams.toString()}`),
      fetch(`https://www.googleapis.com/youtube/v3/playlists?${metaParams.toString()}`),
    ]);

    if (!itemsRes.ok) {
      const errData = await itemsRes.json().catch(() => null);
      return {
        items: [],
        error:
          errData?.error?.message ||
          `Could not fetch playlist items (HTTP ${itemsRes.status}).`,
      };
    }

    const itemsData = (await itemsRes.json()) as {
      items?: Array<{
        snippet?: {
          title?: string;
          videoOwnerChannelTitle?: string;
          channelTitle?: string;
          resourceId?: { videoId?: string };
          thumbnails?: {
            medium?: { url?: string };
            high?: { url?: string };
            default?: { url?: string };
          };
        };
      }>;
    };

    let playlistTitle: string | undefined;
    if (metaRes.ok) {
      const metaData = (await metaRes.json()) as {
        items?: Array<{ snippet?: { title?: string } }>;
      };
      const rawTitle = metaData.items?.[0]?.snippet?.title;
      if (rawTitle) playlistTitle = decodeHtmlEntities(rawTitle);
    }

    const items: VideoItem[] = [];
    for (const entry of itemsData.items ?? []) {
      const vidId = entry.snippet?.resourceId?.videoId;
      if (!vidId || !YOUTUBE_ID_REGEX.test(vidId)) continue;
      const title = entry.snippet?.title ?? "";
      if (title === "Deleted video" || title === "Private video") continue;
      items.push(
        createQueueItem(vidId, addedBy, addedById, {
          title: decodeHtmlEntities(title || `YouTube Video (${vidId})`),
          channel: decodeHtmlEntities(
            entry.snippet?.videoOwnerChannelTitle ||
              entry.snippet?.channelTitle ||
              "YouTube"
          ),
          duration: "Playlist",
          isLive: false,
        })
      );
      if (items.length >= 20) break;
    }

    return { items, playlistTitle };
  } catch {
    return {
      items: [],
      error: "Network error while loading playlist items.",
    };
  }
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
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
