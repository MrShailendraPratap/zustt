"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useState,
} from "react";
import type {
  AudioSettings,
  ChatMessage,
  PersistedState,
  PlaybackState,
  Room,
  RoomMode,
  RoomSettings,
  RoomTag,
  ToastItem,
  UserProfile,
  VideoItem,
} from "@/types/room";
import {
  buildEmptySeats,
  generateRoomId,
  getThumbnailForTag,
  INITIAL_PERSISTED_STATE,
  LEGACY_MOCK_ROOM_IDS,
} from "@/lib/mock-data";
import { realtimeAdapter, type RealtimeEvent } from "@/lib/realtime";

const STORAGE_KEY = "zustt_state_v4";

type Action =
  | { type: "HYDRATE"; payload: PersistedState }
  | { type: "CREATE_ROOM"; payload: { room: Room } }
  | { type: "ENSURE_ROOM"; payload: { room: Room } }
  | { type: "VISIT_ROOM"; payload: { roomId: string } }
  | { type: "TOGGLE_FOLLOW_ROOM"; payload: { roomId: string } }
  | { type: "UNLOCK_ROOM"; payload: { roomId: string } }
  | { type: "UPDATE_SETTINGS"; payload: { roomId: string; settings: Partial<RoomSettings> } }
  | { type: "SET_QUEUE"; payload: { roomId: string; queue: VideoItem[] } }
  | { type: "ADD_VIDEO"; payload: { roomId: string; item: VideoItem; playNow?: boolean } }
  | { type: "REMOVE_VIDEO"; payload: { roomId: string; queueItemId: string } }
  | {
      type: "LOAD_PLAYLIST";
      payload: {
        roomId: string;
        playlistId: string;
        playlistTitle?: string | null;
        items: VideoItem[];
        initialVideoId?: string | null;
        updatedBy: string;
      };
    }
  | { type: "UPDATE_PLAYBACK"; payload: { roomId: string; playback: Partial<PlaybackState> } }
  | { type: "PLAY_NEXT_VIDEO"; payload: { roomId: string } }
  | { type: "PLAY_PREV_VIDEO"; payload: { roomId: string } }
  | {
      type: "APPLY_REMOTE_ROOM_MEDIA";
      payload: { roomId: string; queue: VideoItem[]; playback: PlaybackState };
    }
  | { type: "SET_ROOM_HOST_ID"; payload: { roomId: string; hostId: string } }
  | { type: "SET_ROOM_MESSAGES_REMOTE"; payload: { roomId: string; messages: ChatMessage[] } }
  | { type: "REORDER_QUEUE"; payload: { roomId: string; queue: VideoItem[] } }
  | { type: "ADD_MESSAGE"; payload: { roomId: string; message: ChatMessage } }
  | { type: "TAKE_SEAT"; payload: { roomId: string; seatIndex: number; user: UserProfile } }
  | { type: "LEAVE_SEAT"; payload: { roomId: string; userId: string } }
  | { type: "KICK_FROM_SEAT"; payload: { roomId: string; seatIndex: number } }
  | { type: "TOGGLE_SEAT_MUTE"; payload: { roomId: string; seatIndex: number } }
  | { type: "TOGGLE_SEAT_LOCK"; payload: { roomId: string; seatIndex: number } }
  | { type: "SET_USER_SPEAKING"; payload: { roomId: string; userId: string; isSpeaking: boolean } }
  | { type: "SET_SEATS_REMOTE"; payload: { roomId: string; seats: Room["seats"] } }
  | { type: "UPDATE_AUDIO"; payload: Partial<AudioSettings> }
  | { type: "DISMISS_BANNER"; payload: { roomId: string } }
  | { type: "ADD_COINS"; payload: { amount: number } }
  | { type: "SET_COLOR_THEME"; payload: { theme: "light" | "dark" } }
  | { type: "SET_WELCOME_BONUS_CLAIMED"; payload: { claimed: boolean } }
  | {
      type: "SET_DAILY_TASK";
      payload: { task: keyof PersistedState["dailyTasks"]; done: boolean };
    }
  | { type: "SET_STUDY_STREAK"; payload: { streak: number } }
  | {
      type: "APPLY_CLOUD_SYNC";
      payload: {
        coins: number;
        welcomeBonusClaimed: boolean;
        theme: "light" | "dark";
        dailyTasks: PersistedState["dailyTasks"];
        studyStreak: number;
      };
    };

function updateRoomById(
  rooms: Room[],
  roomId: string,
  updater: (room: Room) => Room
): Room[] {
  return rooms.map((room) => (room.id === roomId ? updater(room) : room));
}

function appReducer(state: PersistedState, action: Action): PersistedState {
  switch (action.type) {
    case "HYDRATE":
      return action.payload;

    case "CREATE_ROOM": {
      const { room } = action.payload;
      return {
        ...state,
        rooms: [room, ...state.rooms.filter((r) => r.id !== room.id)],
        recentRoomIds: [room.id, ...state.recentRoomIds.filter((id) => id !== room.id)].slice(0, 20),
        joinedRoomIds: [room.id, ...state.joinedRoomIds.filter((id) => id !== room.id)],
        unlockedRoomIds: [room.id, ...state.unlockedRoomIds.filter((id) => id !== room.id)],
      };
    }

    case "ENSURE_ROOM": {
      const exists = state.rooms.some((r) => r.id === action.payload.room.id);
      if (exists) return state;
      return {
        ...state,
        rooms: [action.payload.room, ...state.rooms],
      };
    }

    case "VISIT_ROOM": {
      const { roomId } = action.payload;
      const now = Date.now();
      return {
        ...state,
        rooms: updateRoomById(state.rooms, roomId, (room) => ({
          ...room,
          isJoined: true,
          lastVisitedAt: now,
        })),
        recentRoomIds: [roomId, ...state.recentRoomIds.filter((id) => id !== roomId)].slice(0, 20),
        joinedRoomIds: state.joinedRoomIds.includes(roomId)
          ? state.joinedRoomIds
          : [roomId, ...state.joinedRoomIds],
      };
    }

    case "TOGGLE_FOLLOW_ROOM": {
      const { roomId } = action.payload;
      const isFollowed = state.followedRoomIds.includes(roomId);
      const nextFollowed = isFollowed
        ? state.followedRoomIds.filter((id) => id !== roomId)
        : [roomId, ...state.followedRoomIds];
      return {
        ...state,
        followedRoomIds: nextFollowed,
        rooms: updateRoomById(state.rooms, roomId, (room) => ({
          ...room,
          isFollowed: !isFollowed,
        })),
      };
    }

    case "UNLOCK_ROOM": {
      const { roomId } = action.payload;
      if (state.unlockedRoomIds.includes(roomId)) return state;
      return {
        ...state,
        unlockedRoomIds: [...state.unlockedRoomIds, roomId],
      };
    }

    case "UPDATE_SETTINGS": {
      const { roomId, settings } = action.payload;
      return {
        ...state,
        rooms: updateRoomById(state.rooms, roomId, (room) => {
          const nextSettings = { ...room.settings, ...settings };
          return {
            ...room,
            settings: nextSettings,
            thumbnail:
              settings.tag || settings.mode
                ? getThumbnailForTag(nextSettings.tag, nextSettings.mode)
                : room.thumbnail,
          };
        }),
      };
    }

    case "SET_QUEUE": {
      return {
        ...state,
        rooms: updateRoomById(state.rooms, action.payload.roomId, (room) => ({
          ...room,
          queue: action.payload.queue,
        })),
      };
    }

    case "ADD_VIDEO": {
      const { roomId, item, playNow } = action.payload;
      return {
        ...state,
        rooms: updateRoomById(state.rooms, roomId, (room) => {
          if (room.queue.length >= 20) return room;
          const nextQueue = [...room.queue, item];
          const shouldStart =
            playNow || (!room.playback.currentVideoId && !room.playback.playlistId);
          return {
            ...room,
            queue: nextQueue,
            playback: shouldStart
              ? {
                  currentVideoId: item.id,
                  playlistId: null,
                  playlistTitle: null,
                  playlistIndex: 0,
                  isPlaying: true,
                  currentTime: 0,
                  updatedAt: Date.now(),
                  updatedBy: item.addedBy,
                }
              : room.playback,
          };
        }),
      };
    }

    case "REMOVE_VIDEO": {
      const { roomId, queueItemId } = action.payload;
      return {
        ...state,
        rooms: updateRoomById(state.rooms, roomId, (room) => {
          const removed = room.queue.find((v) => v.queueItemId === queueItemId);
          const nextQueue = room.queue.filter((v) => v.queueItemId !== queueItemId);
          const removedCurrent =
            removed &&
            room.playback.currentVideoId === removed.id &&
            !nextQueue.some((v) => v.id === removed.id);
          return {
            ...room,
            queue: nextQueue,
            playback: removedCurrent
              ? {
                  currentVideoId: nextQueue[0]?.id ?? null,
                  playlistId: nextQueue.length > 0 ? room.playback.playlistId ?? null : null,
                  playlistTitle: nextQueue.length > 0 ? room.playback.playlistTitle ?? null : null,
                  playlistIndex: 0,
                  isPlaying: Boolean(nextQueue[0]),
                  currentTime: 0,
                  updatedAt: Date.now(),
                  updatedBy: state.currentUser.name,
                }
              : room.playback,
          };
        }),
      };
    }

    case "LOAD_PLAYLIST": {
      const { roomId, playlistId, playlistTitle, items, initialVideoId, updatedBy } =
        action.payload;
      const nextQueue = items.slice(0, 20);
      return {
        ...state,
        rooms: updateRoomById(state.rooms, roomId, (room) => ({
          ...room,
          queue: nextQueue,
          playback: {
            currentVideoId: nextQueue[0]?.id ?? initialVideoId ?? null,
            playlistId,
            playlistTitle: playlistTitle ?? null,
            playlistIndex: 0,
            isPlaying: true,
            currentTime: 0,
            updatedAt: Date.now(),
            updatedBy,
          },
        })),
      };
    }

    case "UPDATE_PLAYBACK": {
      const { roomId, playback } = action.payload;
      return {
        ...state,
        rooms: updateRoomById(state.rooms, roomId, (room) => ({
          ...room,
          playback: {
            ...room.playback,
            ...playback,
            updatedAt: Date.now(),
          },
        })),
      };
    }

    case "PLAY_NEXT_VIDEO": {
      const { roomId } = action.payload;
      return {
        ...state,
        rooms: updateRoomById(state.rooms, roomId, (room) => {
          if (room.queue.length === 0) {
            if (room.playback.playlistId) {
              return {
                ...room,
                playback: {
                  ...room.playback,
                  playlistIndex: (room.playback.playlistIndex ?? 0) + 1,
                  isPlaying: true,
                  currentTime: 0,
                  updatedAt: Date.now(),
                  updatedBy: state.currentUser.name,
                },
              };
            }
            return {
              ...room,
              playback: {
                currentVideoId: null,
                playlistId: null,
                playlistTitle: null,
                playlistIndex: 0,
                isPlaying: false,
                currentTime: 0,
                updatedAt: Date.now(),
                updatedBy: state.currentUser.name,
              },
            };
          }
          const currentIdx = room.queue.findIndex(
            (v) => v.id === room.playback.currentVideoId
          );
          const nextIdx = currentIdx >= 0 ? (currentIdx + 1) % room.queue.length : 0;
          const nextVideo = room.queue[nextIdx];
          return {
            ...room,
            playback: {
              ...room.playback,
              currentVideoId: nextVideo.id,
              playlistIndex: nextIdx,
              isPlaying: true,
              currentTime: 0,
              updatedAt: Date.now(),
              updatedBy: state.currentUser.name,
            },
          };
        }),
      };
    }

    case "PLAY_PREV_VIDEO": {
      const { roomId } = action.payload;
      return {
        ...state,
        rooms: updateRoomById(state.rooms, roomId, (room) => {
          if (room.queue.length === 0) {
            if (room.playback.playlistId) {
              return {
                ...room,
                playback: {
                  ...room.playback,
                  playlistIndex: Math.max(0, (room.playback.playlistIndex ?? 0) - 1),
                  isPlaying: true,
                  currentTime: 0,
                  updatedAt: Date.now(),
                  updatedBy: state.currentUser.name,
                },
              };
            }
            return room;
          }
          const currentIdx = room.queue.findIndex(
            (v) => v.id === room.playback.currentVideoId
          );
          const prevIdx =
            currentIdx >= 0
              ? (currentIdx - 1 + room.queue.length) % room.queue.length
              : 0;
          const prevVideo = room.queue[prevIdx];
          return {
            ...room,
            playback: {
              ...room.playback,
              currentVideoId: prevVideo.id,
              playlistIndex: prevIdx,
              isPlaying: true,
              currentTime: 0,
              updatedAt: Date.now(),
              updatedBy: state.currentUser.name,
            },
          };
        }),
      };
    }

    case "APPLY_REMOTE_ROOM_MEDIA": {
      const { roomId, queue, playback } = action.payload;
      return {
        ...state,
        rooms: updateRoomById(state.rooms, roomId, (room) => ({
          ...room,
          queue: queue.slice(0, 20),
          playback,
        })),
      };
    }

    case "SET_ROOM_HOST_ID": {
      const { roomId, hostId } = action.payload;
      if (!hostId) return state;
      return {
        ...state,
        rooms: updateRoomById(state.rooms, roomId, (room) => ({
          ...room,
          hostId,
        })),
      };
    }

    case "SET_ROOM_MESSAGES_REMOTE": {
      const { roomId, messages } = action.payload;
      return {
        ...state,
        rooms: updateRoomById(state.rooms, roomId, (room) => ({
          ...room,
          messages: messages.slice(-200),
        })),
      };
    }

    case "REORDER_QUEUE": {
      const { roomId, queue } = action.payload;
      return {
        ...state,
        rooms: updateRoomById(state.rooms, roomId, (room) => ({
          ...room,
          queue: queue.slice(0, 20).map((item, idx) => ({
            ...item,
            position: idx,
          })),
        })),
      };
    }

    case "ADD_MESSAGE": {
      const { roomId, message } = action.payload;
      return {
        ...state,
        rooms: updateRoomById(state.rooms, roomId, (room) => {
          if (room.messages.some((m) => m.id === message.id)) return room;
          return {
            ...room,
            messages: [...room.messages, message].slice(-200),
          };
        }),
      };
    }

    case "TAKE_SEAT": {
      const { roomId, seatIndex, user } = action.payload;
      return {
        ...state,
        rooms: updateRoomById(state.rooms, roomId, (room) => {
          const target = room.seats[seatIndex];
          if (!target || target.status !== "empty") return room;
          const seats = room.seats.map((seat) => {
            // Leave any previous seat this user occupied
            if (seat.user?.id === user.id && seat.index !== seatIndex) {
              return {
                ...seat,
                status: "empty" as const,
                user: null,
                isMuted: false,
                isSpeaking: false,
              };
            }
            if (seat.index === seatIndex) {
              return {
                ...seat,
                status: "occupied" as const,
                user,
                isMuted: state.audio.micMuted,
                isSpeaking: false,
              };
            }
            return seat;
          });
          return { ...room, seats };
        }),
      };
    }

    case "LEAVE_SEAT": {
      const { roomId, userId } = action.payload;
      return {
        ...state,
        rooms: updateRoomById(state.rooms, roomId, (room) => ({
          ...room,
          seats: room.seats.map((seat) =>
            seat.user?.id === userId
              ? { ...seat, status: "empty", user: null, isMuted: false, isSpeaking: false }
              : seat
          ),
        })),
      };
    }

    case "KICK_FROM_SEAT": {
      const { roomId, seatIndex } = action.payload;
      return {
        ...state,
        rooms: updateRoomById(state.rooms, roomId, (room) => ({
          ...room,
          seats: room.seats.map((seat) =>
            seat.index === seatIndex
              ? { ...seat, status: "empty", user: null, isMuted: false, isSpeaking: false }
              : seat
          ),
        })),
      };
    }

    case "TOGGLE_SEAT_MUTE": {
      const { roomId, seatIndex } = action.payload;
      return {
        ...state,
        rooms: updateRoomById(state.rooms, roomId, (room) => ({
          ...room,
          seats: room.seats.map((seat) =>
            seat.index === seatIndex && seat.status === "occupied"
              ? { ...seat, isMuted: !seat.isMuted, isSpeaking: !seat.isMuted ? false : seat.isSpeaking }
              : seat
          ),
        })),
      };
    }

    case "TOGGLE_SEAT_LOCK": {
      const { roomId, seatIndex } = action.payload;
      return {
        ...state,
        rooms: updateRoomById(state.rooms, roomId, (room) => ({
          ...room,
          seats: room.seats.map((seat) => {
            if (seat.index !== seatIndex) return seat;
            if (seat.status === "locked") {
              return { ...seat, status: "empty", user: null, isMuted: false, isSpeaking: false };
            }
            if (seat.status === "empty") {
              return { ...seat, status: "locked", user: null, isMuted: false, isSpeaking: false };
            }
            return seat;
          }),
        })),
      };
    }

    case "SET_USER_SPEAKING": {
      const { roomId, userId, isSpeaking } = action.payload;
      return {
        ...state,
        rooms: updateRoomById(state.rooms, roomId, (room) => ({
          ...room,
          seats: room.seats.map((seat) =>
            seat.user?.id === userId && !seat.isMuted
              ? { ...seat, isSpeaking }
              : seat
          ),
        })),
      };
    }

    case "SET_SEATS_REMOTE": {
      return {
        ...state,
        rooms: updateRoomById(state.rooms, action.payload.roomId, (room) => ({
          ...room,
          seats: action.payload.seats,
        })),
      };
    }

    case "UPDATE_AUDIO": {
      const nextAudio = { ...state.audio, ...action.payload };
      // Also mirror current user's mic mute state onto any seat they occupy
      const rooms =
        typeof action.payload.micMuted === "boolean"
          ? state.rooms.map((room) => ({
              ...room,
              seats: room.seats.map((seat) =>
                seat.user?.id === state.currentUser.id
                  ? {
                      ...seat,
                      isMuted: action.payload.micMuted!,
                      isSpeaking: action.payload.micMuted ? false : seat.isSpeaking,
                    }
                  : seat
              ),
            }))
          : state.rooms;
      return {
        ...state,
        audio: nextAudio,
        rooms,
      };
    }

    case "DISMISS_BANNER": {
      if (state.dismissedBannerRoomIds.includes(action.payload.roomId)) return state;
      return {
        ...state,
        dismissedBannerRoomIds: [...state.dismissedBannerRoomIds, action.payload.roomId],
      };
    }

    case "ADD_COINS":
      return {
        ...state,
        coins: Math.max(0, state.coins + action.payload.amount),
      };

    case "SET_COLOR_THEME":
      return {
        ...state,
        colorTheme: action.payload.theme,
      };

    case "SET_WELCOME_BONUS_CLAIMED":
      return {
        ...state,
        welcomeBonusClaimed: action.payload.claimed,
      };

    case "SET_DAILY_TASK":
      return {
        ...state,
        dailyTasks: {
          ...state.dailyTasks,
          [action.payload.task]: action.payload.done,
        },
      };

    case "SET_STUDY_STREAK":
      return {
        ...state,
        studyStreak: Math.max(0, Math.round(action.payload.streak)),
      };

    case "APPLY_CLOUD_SYNC":
      return {
        ...state,
        coins: action.payload.coins,
        welcomeBonusClaimed: action.payload.welcomeBonusClaimed,
        colorTheme: action.payload.theme,
        dailyTasks: action.payload.dailyTasks,
        studyStreak: action.payload.studyStreak,
      };

    default:
      return state;
  }
}

interface CreateRoomInput {
  title: string;
  mode: RoomMode;
  tag: RoomTag;
  hasPassword: boolean;
  pin: string;
  id?: string;
  hostId?: string;
  hostName?: string;
}

interface AppContextValue {
  state: PersistedState;
  hydrated: boolean;
  toasts: ToastItem[];
  showToast: (message: string, tone?: ToastItem["tone"]) => void;
  dismissToast: (id: string) => void;
  createRoom: (input: CreateRoomInput) => Room;
  ensureRoomExists: (roomId: string) => Room;
  visitRoom: (roomId: string) => void;
  toggleFollowRoom: (roomId: string) => void;
  unlockRoom: (roomId: string) => void;
  updateRoomSettings: (roomId: string, settings: Partial<RoomSettings>) => void;
  setQueueItems: (roomId: string, queue: VideoItem[]) => void;
  addVideoToQueue: (roomId: string, item: VideoItem, playNow?: boolean) => boolean;
  removeVideoFromQueue: (roomId: string, queueItemId: string) => void;
  loadPlaylist: (
    roomId: string,
    payload: {
      playlistId: string;
      playlistTitle?: string | null;
      items: VideoItem[];
      initialVideoId?: string | null;
    }
  ) => void;
  updatePlayback: (roomId: string, playback: Partial<PlaybackState>) => void;
  playNextVideo: (roomId: string) => void;
  playPreviousVideo: (roomId: string) => void;
  applyRemoteRoomMedia: (
    roomId: string,
    queue: VideoItem[],
    playback: PlaybackState
  ) => void;
  setRemoteRoomHostId: (roomId: string, hostId: string) => void;
  setRemoteRoomMessages: (roomId: string, messages: ChatMessage[]) => void;
  setRemoteRoomSeats: (roomId: string, seats: Room["seats"]) => void;
  reorderQueue: (roomId: string, queue: VideoItem[]) => void;
  sendMessage: (roomId: string, text: string, imageUrl?: string) => void;
  takeSeat: (roomId: string, seatIndex: number) => void;
  leaveSeat: (roomId: string) => void;
  kickFromSeat: (roomId: string, seatIndex: number) => void;
  toggleSeatMute: (roomId: string, seatIndex: number) => void;
  toggleSeatLock: (roomId: string, seatIndex: number) => void;
  updateAudio: (patch: Partial<AudioSettings>) => void;
  dismissBanner: (roomId: string) => void;
  addCoins: (amount: number, reason?: string) => void;
  toggleColorTheme: () => void;
  setWelcomeBonusClaimed: (claimed: boolean) => void;
  setDailyTask: (task: keyof PersistedState["dailyTasks"], done: boolean) => void;
  setStudyStreak: (streak: number) => void;
  applyCloudSync: (data: {
    coins: number;
    welcomeBonusClaimed: boolean;
    theme: "light" | "dark";
    dailyTasks: PersistedState["dailyTasks"];
    studyStreak: number;
  }) => void;
  handleRealtimeEvent: (event: RealtimeEvent) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(appReducer, INITIAL_PERSISTED_STATE);
  const [hydrated, setHydrated] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Hydrate from localStorage on client mount
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedState>;
        if (parsed && typeof parsed === "object") {
          const cleanRooms = Array.isArray(parsed.rooms)
            ? parsed.rooms.filter((r) => r && !LEGACY_MOCK_ROOM_IDS.has(r.id))
            : [];
          const cleanRecent = Array.isArray(parsed.recentRoomIds)
            ? parsed.recentRoomIds.filter((id) => !LEGACY_MOCK_ROOM_IDS.has(id))
            : [];
          const cleanJoined = Array.isArray(parsed.joinedRoomIds)
            ? parsed.joinedRoomIds.filter((id) => !LEGACY_MOCK_ROOM_IDS.has(id))
            : [];
          const cleanFollowed = Array.isArray(parsed.followedRoomIds)
            ? parsed.followedRoomIds.filter((id) => !LEGACY_MOCK_ROOM_IDS.has(id))
            : [];
          dispatch({
            type: "HYDRATE",
            payload: {
              ...INITIAL_PERSISTED_STATE,
              ...parsed,
              rooms: cleanRooms,
              recentRoomIds: cleanRecent,
              joinedRoomIds: cleanJoined,
              followedRoomIds: cleanFollowed,
              audio: {
                ...INITIAL_PERSISTED_STATE.audio,
                ...(parsed.audio ?? {}),
              },
              dailyTasks: {
                ...INITIAL_PERSISTED_STATE.dailyTasks,
                ...(parsed.dailyTasks ?? {}),
              },
              welcomeBonusClaimed:
                typeof parsed.welcomeBonusClaimed === "boolean"
                  ? parsed.welcomeBonusClaimed
                  : INITIAL_PERSISTED_STATE.welcomeBonusClaimed,
              studyStreak:
                typeof parsed.studyStreak === "number"
                  ? parsed.studyStreak
                  : INITIAL_PERSISTED_STATE.studyStreak,
            },
          });
        }
      }
    } catch {
      // Ignore corrupt storage
    } finally {
      setHydrated(true);
    }
  }, []);

  // Persist to localStorage after hydration
  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Quota exceeded (e.g., large uploaded photos); fail gracefully
    }
  }, [state, hydrated]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, tone: ToastItem["tone"] = "info") => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3200);
    },
    []
  );

  const createRoom = useCallback(
    (input: CreateRoomInput): Room => {
      const id = input.id || generateRoomId();
      const user = state.currentUser;
      const effectiveHostId = input.hostId || user.id;
      const effectiveHostName = input.hostName || user.name;
      const room: Room = {
        id,
        hostId: effectiveHostId,
        hostName: effectiveHostName,
        hostInitials: effectiveHostName.slice(0, 2).toUpperCase() || user.initials,
        hostColor: user.avatarColor,
        thumbnail: getThumbnailForTag(input.tag, input.mode),
        viewerCount: 1,
        createdAt: Date.now(),
        isPopular: false,
        isFollowed: true,
        isJoined: true,
        lastVisitedAt: Date.now(),
        settings: {
          title: input.title.trim() || `${user.name}'s ${input.mode} Room`,
          announcement: "Welcome! Be kind, share great videos, and enjoy the watch party.",
          mode: input.mode,
          tag: input.tag,
          theme: "Brief",
          partnerSeatEnabled: true,
          banTextChatting: false,
          banPhotoChatting: false,
          banRedPacket: false,
          hasPassword: input.hasPassword,
          pin: input.pin.replace(/\D/g, "").slice(0, 4).padEnd(4, "2") || "2222",
        },
        seats: buildEmptySeats([
          { index: 0, user: { ...user, role: "HOST" }, isMuted: state.audio.micMuted },
        ]),
        queue: [],
        playback: {
          currentVideoId: null,
          isPlaying: false,
          currentTime: 0,
          updatedAt: Date.now(),
          updatedBy: user.name,
        },
        messages: [
          {
            id: `sys_${Date.now()}`,
            roomId: id,
            type: "system",
            sender: null,
            text: `Room ${id} created by ${user.name}. Share the Video ID to invite friends!`,
            timestamp: Date.now(),
          },
        ],
      };
      dispatch({ type: "CREATE_ROOM", payload: { room } });
      return room;
    },
    [state.currentUser, state.audio.micMuted]
  );

  const ensureRoomExists = useCallback(
    (roomId: string): Room => {
      const existing = state.rooms.find((r) => r.id === roomId);
      if (existing) return existing;
      const cleanId = roomId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 12) || generateRoomId();
      const room: Room = {
        id: cleanId,
        hostId: state.currentUser.id,
        hostName: state.currentUser.name,
        hostInitials: state.currentUser.initials,
        hostColor: state.currentUser.avatarColor,
        thumbnail: "/images/thumb-video.jpg",
        viewerCount: 1,
        createdAt: Date.now(),
        isJoined: true,
        lastVisitedAt: Date.now(),
        settings: {
          title: `Watch Room #${cleanId}`,
          announcement: "Welcome to this synced video & voice room!",
          mode: "Video",
          tag: "Friends",
          theme: "Brief",
          partnerSeatEnabled: true,
          banTextChatting: false,
          banPhotoChatting: false,
          banRedPacket: false,
          hasPassword: false,
          pin: "2222",
        },
        seats: buildEmptySeats([]),
        queue: [],
        playback: {
          currentVideoId: null,
          isPlaying: false,
          currentTime: 0,
          updatedAt: Date.now(),
          updatedBy: state.currentUser.name,
        },
        messages: [],
      };
      dispatch({ type: "ENSURE_ROOM", payload: { room } });
      return room;
    },
    [state.rooms, state.currentUser]
  );

  const visitRoom = useCallback((roomId: string) => {
    dispatch({ type: "VISIT_ROOM", payload: { roomId } });
  }, []);

  const toggleFollowRoom = useCallback(
    (roomId: string) => {
      dispatch({ type: "TOGGLE_FOLLOW_ROOM", payload: { roomId } });
      const wasFollowed = state.followedRoomIds.includes(roomId);
      showToast(wasFollowed ? "Removed from Following" : "Added to Following", "success");
    },
    [state.followedRoomIds, showToast]
  );

  const unlockRoom = useCallback((roomId: string) => {
    dispatch({ type: "UNLOCK_ROOM", payload: { roomId } });
  }, []);

  const updateRoomSettings = useCallback(
    (roomId: string, settings: Partial<RoomSettings>) => {
      dispatch({ type: "UPDATE_SETTINGS", payload: { roomId, settings } });
      const room = state.rooms.find((r) => r.id === roomId);
      if (room) {
        realtimeAdapter.publish({
          type: "settings:update",
          roomId,
          payload: { ...room.settings, ...settings },
        });
      }
    },
    [state.rooms]
  );

  const setQueueItems = useCallback(
    (roomId: string, queue: VideoItem[]) => {
      const clamped = queue.slice(0, 20);
      dispatch({ type: "SET_QUEUE", payload: { roomId, queue: clamped } });
      realtimeAdapter.publish({
        type: "queue:update",
        roomId,
        payload: clamped,
      });
    },
    []
  );

  const addVideoToQueue = useCallback(
    (roomId: string, item: VideoItem, playNow = false): boolean => {
      const room = state.rooms.find((r) => r.id === roomId);
      if (room && room.queue.length >= 20) {
        showToast("Playlist is full (20/20 max).", "warning");
        return false;
      }
      dispatch({ type: "ADD_VIDEO", payload: { roomId, item, playNow } });
      if (room) {
        realtimeAdapter.publish({
          type: "queue:update",
          roomId,
          payload: [...room.queue, item],
        });
      }
      showToast(`Added "${item.title}"`, "success");
      return true;
    },
    [state.rooms, showToast]
  );

  const removeVideoFromQueue = useCallback(
    (roomId: string, queueItemId: string) => {
      dispatch({ type: "REMOVE_VIDEO", payload: { roomId, queueItemId } });
      const room = state.rooms.find((r) => r.id === roomId);
      if (room) {
        realtimeAdapter.publish({
          type: "queue:update",
          roomId,
          payload: room.queue.filter((v) => v.queueItemId !== queueItemId),
        });
      }
      showToast("Removed video from queue", "info");
    },
    [state.rooms, showToast]
  );

  const loadPlaylist = useCallback(
    (
      roomId: string,
      payload: {
        playlistId: string;
        playlistTitle?: string | null;
        items: VideoItem[];
        initialVideoId?: string | null;
      }
    ) => {
      const clamped = payload.items.slice(0, 20);
      const updatedBy = state.currentUser.name;
      dispatch({
        type: "LOAD_PLAYLIST",
        payload: {
          roomId,
          playlistId: payload.playlistId,
          playlistTitle: payload.playlistTitle ?? null,
          items: clamped,
          initialVideoId: payload.initialVideoId ?? null,
          updatedBy,
        },
      });
      realtimeAdapter.publish({
        type: "queue:update",
        roomId,
        payload: clamped,
      });
      realtimeAdapter.publish({
        type: "playback:update",
        roomId,
        payload: {
          currentVideoId: clamped[0]?.id ?? payload.initialVideoId ?? null,
          playlistId: payload.playlistId,
          playlistTitle: payload.playlistTitle ?? null,
          playlistIndex: 0,
          isPlaying: true,
          currentTime: 0,
          updatedAt: Date.now(),
          updatedBy,
        },
      });
    },
    [state.currentUser.name]
  );

  const updatePlayback = useCallback(
    (roomId: string, playback: Partial<PlaybackState>) => {
      dispatch({ type: "UPDATE_PLAYBACK", payload: { roomId, playback } });
      const room = state.rooms.find((r) => r.id === roomId);
      if (room) {
        realtimeAdapter.publish({
          type: "playback:update",
          roomId,
          payload: { ...room.playback, ...playback, updatedAt: Date.now() },
        });
      }
    },
    [state.rooms]
  );

  const playNextVideo = useCallback(
    (roomId: string) => {
      dispatch({ type: "PLAY_NEXT_VIDEO", payload: { roomId } });
      const room = state.rooms.find((r) => r.id === roomId);
      if (!room) return;
      if (room.queue.length > 0) {
        const currentIdx = room.queue.findIndex(
          (v) => v.id === room.playback.currentVideoId
        );
        const nextIdx = currentIdx >= 0 ? (currentIdx + 1) % room.queue.length : 0;
        const next = room.queue[nextIdx];
        realtimeAdapter.publish({
          type: "playback:update",
          roomId,
          payload: {
            ...room.playback,
            currentVideoId: next.id,
            playlistIndex: nextIdx,
            isPlaying: true,
            currentTime: 0,
            updatedAt: Date.now(),
            updatedBy: state.currentUser.name,
          },
        });
        showToast(`Now playing: ${next.title}`, "info");
      } else if (room.playback.playlistId) {
        realtimeAdapter.publish({
          type: "playback:update",
          roomId,
          payload: {
            ...room.playback,
            playlistIndex: (room.playback.playlistIndex ?? 0) + 1,
            isPlaying: true,
            currentTime: 0,
            updatedAt: Date.now(),
            updatedBy: state.currentUser.name,
          },
        });
      }
    },
    [state.rooms, state.currentUser.name, showToast]
  );

  const playPreviousVideo = useCallback(
    (roomId: string) => {
      dispatch({ type: "PLAY_PREV_VIDEO", payload: { roomId } });
      const room = state.rooms.find((r) => r.id === roomId);
      if (!room) return;
      if (room.queue.length > 0) {
        const currentIdx = room.queue.findIndex(
          (v) => v.id === room.playback.currentVideoId
        );
        const prevIdx =
          currentIdx >= 0
            ? (currentIdx - 1 + room.queue.length) % room.queue.length
            : 0;
        const prev = room.queue[prevIdx];
        realtimeAdapter.publish({
          type: "playback:update",
          roomId,
          payload: {
            ...room.playback,
            currentVideoId: prev.id,
            playlistIndex: prevIdx,
            isPlaying: true,
            currentTime: 0,
            updatedAt: Date.now(),
            updatedBy: state.currentUser.name,
          },
        });
        showToast(`Now playing: ${prev.title}`, "info");
      } else if (room.playback.playlistId) {
        realtimeAdapter.publish({
          type: "playback:update",
          roomId,
          payload: {
            ...room.playback,
            playlistIndex: Math.max(0, (room.playback.playlistIndex ?? 0) - 1),
            isPlaying: true,
            currentTime: 0,
            updatedAt: Date.now(),
            updatedBy: state.currentUser.name,
          },
        });
      }
    },
    [state.rooms, state.currentUser.name, showToast]
  );

  const applyRemoteRoomMedia = useCallback(
    (roomId: string, queue: VideoItem[], playback: PlaybackState) => {
      dispatch({
        type: "APPLY_REMOTE_ROOM_MEDIA",
        payload: { roomId, queue, playback },
      });
    },
    []
  );

  const setRemoteRoomHostId = useCallback((roomId: string, hostId: string) => {
    dispatch({
      type: "SET_ROOM_HOST_ID",
      payload: { roomId, hostId },
    });
  }, []);

  const setRemoteRoomMessages = useCallback(
    (roomId: string, messages: ChatMessage[]) => {
      dispatch({
        type: "SET_ROOM_MESSAGES_REMOTE",
        payload: { roomId, messages },
      });
    },
    []
  );

  const setRemoteRoomSeats = useCallback(
    (roomId: string, seats: Room["seats"]) => {
      dispatch({
        type: "SET_SEATS_REMOTE",
        payload: { roomId, seats },
      });
    },
    []
  );

  const reorderQueue = useCallback((roomId: string, queue: VideoItem[]) => {
    dispatch({
      type: "REORDER_QUEUE",
      payload: { roomId, queue },
    });
  }, []);

  const sendMessage = useCallback(
    (roomId: string, text: string, imageUrl?: string) => {
      const mentions = Array.from(text.matchAll(/@([A-Za-z0-9_'\s]{2,20}?)(?=\s|$|[,.!?])/g)).map(
        (m) => m[1].trim()
      );
      const room = state.rooms.find((r) => r.id === roomId);
      const isHost = room?.hostId === state.currentUser.id;
      const message: ChatMessage = {
        id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        roomId,
        type: imageUrl ? "photo" : "text",
        sender: {
          ...state.currentUser,
          role: isHost ? "HOST" : state.currentUser.role,
        },
        text: text.trim(),
        imageUrl,
        timestamp: Date.now(),
        mentions,
      };
      dispatch({ type: "ADD_MESSAGE", payload: { roomId, message } });
      realtimeAdapter.publish({
        type: "chat:message",
        roomId,
        payload: message,
      });
    },
    [state.currentUser, state.rooms]
  );

  const takeSeat = useCallback(
    (roomId: string, seatIndex: number) => {
      const room = state.rooms.find((r) => r.id === roomId);
      const isHost = room?.hostId === state.currentUser.id;
      dispatch({
        type: "TAKE_SEAT",
        payload: {
          roomId,
          seatIndex,
          user: { ...state.currentUser, role: isHost ? "HOST" : state.currentUser.role },
        },
      });
      showToast(`Seated in Seat #${seatIndex + 1}`, "success");
    },
    [state.currentUser, state.rooms, showToast]
  );

  const leaveSeat = useCallback(
    (roomId: string) => {
      dispatch({ type: "LEAVE_SEAT", payload: { roomId, userId: state.currentUser.id } });
      showToast("Left voice seat", "info");
    },
    [state.currentUser.id, showToast]
  );

  const kickFromSeat = useCallback(
    (roomId: string, seatIndex: number) => {
      dispatch({ type: "KICK_FROM_SEAT", payload: { roomId, seatIndex } });
      showToast(`Removed user from Seat #${seatIndex + 1}`, "warning");
    },
    [showToast]
  );

  const toggleSeatMute = useCallback(
    (roomId: string, seatIndex: number) => {
      const room = state.rooms.find((r) => r.id === roomId);
      const seat = room?.seats[seatIndex];
      dispatch({ type: "TOGGLE_SEAT_MUTE", payload: { roomId, seatIndex } });
      if (seat?.user?.id === state.currentUser.id) {
        dispatch({ type: "UPDATE_AUDIO", payload: { micMuted: !seat.isMuted } });
      }
    },
    [state.rooms, state.currentUser.id]
  );

  const toggleSeatLock = useCallback(
    (roomId: string, seatIndex: number) => {
      const room = state.rooms.find((r) => r.id === roomId);
      const seat = room?.seats[seatIndex];
      dispatch({ type: "TOGGLE_SEAT_LOCK", payload: { roomId, seatIndex } });
      showToast(
        seat?.status === "locked"
          ? `Unlocked Seat #${seatIndex + 1}`
          : `Locked Seat #${seatIndex + 1}`,
        "info"
      );
    },
    [state.rooms, showToast]
  );

  const updateAudio = useCallback((patch: Partial<AudioSettings>) => {
    dispatch({ type: "UPDATE_AUDIO", payload: patch });
  }, []);

  const dismissBanner = useCallback((roomId: string) => {
    dispatch({ type: "DISMISS_BANNER", payload: { roomId } });
  }, []);

  // Sync light/dark class on <html> and persist fast-boot key
  useEffect(() => {
    if (!hydrated) return;
    const root = document.documentElement;
    if (state.colorTheme === "dark") {
      root.classList.remove("light");
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
      root.classList.add("light");
    }
    try {
      window.localStorage.setItem("zustt_color_theme", state.colorTheme);
    } catch {
      // ignore storage errors
    }
  }, [state.colorTheme, hydrated]);

  const addCoins = useCallback(
    (amount: number, reason?: string) => {
      dispatch({ type: "ADD_COINS", payload: { amount } });
      showToast(reason ? `${reason} (+${amount} coins)` : `+${amount} bonus coins claimed!`, "success");
    },
    [showToast]
  );

  const toggleColorTheme = useCallback(() => {
    const next = state.colorTheme === "dark" ? "light" : "dark";
    dispatch({ type: "SET_COLOR_THEME", payload: { theme: next } });
  }, [state.colorTheme]);

  const setWelcomeBonusClaimed = useCallback((claimed: boolean) => {
    dispatch({ type: "SET_WELCOME_BONUS_CLAIMED", payload: { claimed } });
  }, []);

  const setDailyTask = useCallback(
    (task: keyof PersistedState["dailyTasks"], done: boolean) => {
      dispatch({ type: "SET_DAILY_TASK", payload: { task, done } });
    },
    []
  );

  const setStudyStreak = useCallback((streak: number) => {
    dispatch({ type: "SET_STUDY_STREAK", payload: { streak } });
  }, []);

  const applyCloudSync = useCallback(
    (data: {
      coins: number;
      welcomeBonusClaimed: boolean;
      theme: "light" | "dark";
      dailyTasks: PersistedState["dailyTasks"];
      studyStreak: number;
    }) => {
      dispatch({ type: "APPLY_CLOUD_SYNC", payload: data });
    },
    []
  );

  const handleRealtimeEvent = useCallback((event: RealtimeEvent) => {
    switch (event.type) {
      case "chat:message":
        dispatch({
          type: "ADD_MESSAGE",
          payload: { roomId: event.roomId, message: event.payload },
        });
        break;
      case "playback:update":
        dispatch({
          type: "UPDATE_PLAYBACK",
          payload: { roomId: event.roomId, playback: event.payload },
        });
        break;
      case "queue:update":
        dispatch({
          type: "SET_QUEUE",
          payload: { roomId: event.roomId, queue: event.payload },
        });
        break;
      case "seats:update":
        dispatch({
          type: "SET_SEATS_REMOTE",
          payload: { roomId: event.roomId, seats: event.payload },
        });
        break;
      case "settings:update":
        dispatch({
          type: "UPDATE_SETTINGS",
          payload: { roomId: event.roomId, settings: event.payload },
        });
        break;
    }
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      state,
      hydrated,
      toasts,
      showToast,
      dismissToast,
      createRoom,
      ensureRoomExists,
      visitRoom,
      toggleFollowRoom,
      unlockRoom,
      updateRoomSettings,
      setQueueItems,
      addVideoToQueue,
      removeVideoFromQueue,
      loadPlaylist,
      updatePlayback,
      playNextVideo,
      playPreviousVideo,
      applyRemoteRoomMedia,
      setRemoteRoomHostId,
      setRemoteRoomMessages,
      setRemoteRoomSeats,
      reorderQueue,
      sendMessage,
      takeSeat,
      leaveSeat,
      kickFromSeat,
      toggleSeatMute,
      toggleSeatLock,
      updateAudio,
      dismissBanner,
      addCoins,
      toggleColorTheme,
      setWelcomeBonusClaimed,
      setDailyTask,
      setStudyStreak,
      applyCloudSync,
      handleRealtimeEvent,
    }),
    [
      state,
      hydrated,
      toasts,
      showToast,
      dismissToast,
      createRoom,
      ensureRoomExists,
      visitRoom,
      toggleFollowRoom,
      unlockRoom,
      updateRoomSettings,
      setQueueItems,
      addVideoToQueue,
      removeVideoFromQueue,
      loadPlaylist,
      updatePlayback,
      playNextVideo,
      playPreviousVideo,
      applyRemoteRoomMedia,
      setRemoteRoomHostId,
      setRemoteRoomMessages,
      setRemoteRoomSeats,
      reorderQueue,
      sendMessage,
      takeSeat,
      leaveSeat,
      kickFromSeat,
      toggleSeatMute,
      toggleSeatLock,
      updateAudio,
      dismissBanner,
      addCoins,
      toggleColorTheme,
      setWelcomeBonusClaimed,
      setDailyTask,
      setStudyStreak,
      applyCloudSync,
      handleRealtimeEvent,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
