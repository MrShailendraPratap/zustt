export type RoomMode = "Normal" | "Auction" | "Video" | "Games";

export type RoomTag = "Friends" | "Music" | "Game" | "Chats";

export type CategoryFilter = "All" | "Friends" | "Music" | "Video" | "Game" | "Chats";

export type LobbyTab = "Related" | "All" | "Popular";

export type RelatedSubTab = "Recents" | "I joined" | "Following";

export type RoomTheme = "Brief" | "Midnight" | "Emerald" | "Sunset";

export type SeatStatus = "empty" | "occupied" | "locked";

export interface UserProfile {
  id: string;
  name: string;
  initials: string;
  avatarColor: string;
  avatarRing: string;
  level: number;
  role?: "HOST" | "MOD" | "VIP" | "MEMBER";
  isOnline: boolean;
  bio?: string;
}

export interface Seat {
  index: number; // 0..11
  status: SeatStatus;
  user: UserProfile | null;
  isMuted: boolean;
  hostMuted?: boolean;
  isSpeaking: boolean;
  isPartnerSeat?: boolean;
}

export type PlaybackQuality =
  | "default"
  | "hd1080"
  | "hd720"
  | "large"
  | "medium"
  | "small";

export interface VideoItem {
  id: string; // YouTube 11-char video ID
  queueItemId: string;
  title: string;
  channel: string;
  duration: string;
  isLive?: boolean;
  thumbnail: string;
  addedBy: string;
  addedById: string;
  addedAt: number;
  position?: number;
}

export interface PlaybackState {
  currentVideoId: string | null;
  playlistId?: string | null;
  playlistTitle?: string | null;
  playlistIndex?: number;
  isPlaying: boolean;
  currentTime: number;
  quality?: PlaybackQuality;
  updatedAt: number;
  updatedBy: string;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  type: "text" | "photo" | "system";
  sender: UserProfile | null;
  text: string;
  imageUrl?: string;
  timestamp: number;
  mentions?: string[];
}

export interface RoomSettings {
  title: string;
  announcement: string;
  mode: RoomMode;
  tag: RoomTag;
  theme: RoomTheme;
  partnerSeatEnabled: boolean;
  banTextChatting: boolean;
  banPhotoChatting: boolean;
  banRedPacket: boolean;
  hasPassword: boolean;
  pin: string;
}

export interface Room {
  id: string; // 7-digit ID
  hostId: string;
  hostName: string;
  hostInitials: string;
  hostColor: string;
  thumbnail: string;
  viewerCount: number;
  createdAt: number;
  isPopular?: boolean;
  isFeatured?: boolean;
  description?: string;
  isFollowed?: boolean;
  isJoined?: boolean;
  lastVisitedAt?: number;
  settings: RoomSettings;
  seats: Seat[];
  queue: VideoItem[];
  playback: PlaybackState;
  messages: ChatMessage[];
}

export interface ReportReasonOption {
  id: string;
  label: string;
}

export interface ReportEvidence {
  id: string;
  name: string;
  type: "image" | "video";
  url: string;
}

export interface ToastItem {
  id: string;
  message: string;
  tone?: "info" | "success" | "warning" | "error";
}

export interface AudioSettings {
  videoVolume: number; // 0..100
  videoMuted: boolean;
  voiceVolume: number; // 0..100
  voiceMuted: boolean;
  micMuted: boolean;
}

export type ColorTheme = "light" | "dark";

export interface DailyTasks {
  openDashboard: boolean;
  checkRanking: boolean;
  joinVideoRoom: boolean;
}

export interface PersistedState {
  currentUser: UserProfile;
  rooms: Room[];
  recentRoomIds: string[];
  joinedRoomIds: string[];
  followedRoomIds: string[];
  audio: AudioSettings;
  unlockedRoomIds: string[];
  dismissedBannerRoomIds: string[];
  coins: number;
  colorTheme: ColorTheme;
  welcomeBonusClaimed: boolean;
  dailyTasks: DailyTasks;
  studyStreak: number;
}
