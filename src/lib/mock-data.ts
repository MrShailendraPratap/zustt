import type {
  PersistedState,
  ReportReasonOption,
  Room,
  RoomMode,
  RoomTag,
  RoomTheme,
  Seat,
  UserProfile,
} from "@/types/room";
import { createQueueItem } from "@/lib/youtube";

export const CURRENT_USER: UserProfile = {
  id: "8492014",
  name: "Alex Rivera",
  initials: "AR",
  avatarColor: "#0e4d64",
  avatarRing: "#00c8ff",
  level: 14,
  role: "MEMBER",
  isOnline: true,
  bio: "Night owl DJ, film buff & watch-party host.",
};

export const MOCK_USERS: UserProfile[] = [
  {
    id: "1029384",
    name: "Maya Lin",
    initials: "ML",
    avatarColor: "#3b2f1e",
    avatarRing: "#e5b869",
    level: 28,
    role: "HOST",
    isOnline: true,
    bio: "Curating cozy midnight lo-fi & cinema nights.",
  },
  {
    id: "2948102",
    name: "Devon Brooks",
    initials: "DB",
    avatarColor: "#143d4c",
    avatarRing: "#00c8ff",
    level: 19,
    role: "MOD",
    isOnline: true,
    bio: "Co-op games, anime OSTs, and voice chill.",
  },
  {
    id: "3819204",
    name: "Priya Nair",
    initials: "PN",
    avatarColor: "#263638",
    avatarRing: "#e5b869",
    level: 22,
    role: "VIP",
    isOnline: true,
    bio: "Always bringing fresh playlists & trivia.",
  },
  {
    id: "4910283",
    name: "Kenji Sato",
    initials: "KS",
    avatarColor: "#1d2d44",
    avatarRing: "#00c8ff",
    level: 17,
    isOnline: true,
    bio: "City pop, indie trailers, late talks.",
  },
  {
    id: "5720193",
    name: "Sofia Gomez",
    initials: "SG",
    avatarColor: "#3c292b",
    avatarRing: "#e5b869",
    level: 16,
    isOnline: true,
    bio: "Movie nights and acoustic sessions.",
  },
  {
    id: "6839201",
    name: "Liam O'Connor",
    initials: "LO",
    avatarColor: "#1d3a34",
    avatarRing: "#00c8ff",
    level: 12,
    isOnline: false,
    bio: "Sound designer hanging in music rooms.",
  },
  {
    id: "7492018",
    name: "Nadia Kim",
    initials: "NK",
    avatarColor: "#322b3d",
    avatarRing: "#e5b869",
    level: 25,
    role: "VIP",
    isOnline: true,
    bio: "Host of Late Lounge & trivia nights.",
  },
  {
    id: "8910384",
    name: "Omar Haddad",
    initials: "OH",
    avatarColor: "#1c333f",
    avatarRing: "#00c8ff",
    level: 15,
    isOnline: true,
    bio: "Esports highlights & synthwave streams.",
  },
];

export const INVITE_FRIENDS: UserProfile[] = MOCK_USERS.slice(0, 7);

export const REPORT_REASONS: ReportReasonOption[] = [
  { id: "pornographic", label: "Pornographic" },
  { id: "illegal", label: "Illegal or Violence" },
  { id: "political", label: "Politically Sensitive" },
  { id: "verbal_abuse", label: "Verbal Abuse" },
  { id: "trouble_making", label: "Trouble making" },
  { id: "gambling", label: "Gambling" },
  { id: "minors", label: "Harmful to Minors" },
  { id: "bullying", label: "Bullying" },
  { id: "scam", label: "Scam" },
  { id: "others", label: "Others" },
];

export const ROOM_MODES: {
  mode: RoomMode;
  subtitle: string;
  isNew?: boolean;
}[] = [
  { mode: "Normal", subtitle: "Classic voice stage" },
  { mode: "Auction", subtitle: "Live bids & spotlight" },
  { mode: "Video", subtitle: "Synced YouTube cinema" },
  { mode: "Games", subtitle: "Party trivia & play", isNew: true },
];

export const ROOM_TAGS: RoomTag[] = ["Friends", "Music", "Game", "Chats"];

export const ROOM_THEMES: {
  theme: RoomTheme;
  label: string;
  swatch: string;
  description: string;
}[] = [
  {
    theme: "Brief",
    label: "Brief",
    swatch: "linear-gradient(135deg, #0d0e12 0%, #171921 100%)",
    description: "Clean obsidian stage",
  },
  {
    theme: "Midnight",
    label: "Midnight",
    swatch: "linear-gradient(135deg, #081224 0%, #0e2538 100%)",
    description: "Deep cyan night glow",
  },
  {
    theme: "Emerald",
    label: "Emerald",
    swatch: "linear-gradient(135deg, #071916 0%, #10322b 100%)",
    description: "Calm pine ambient",
  },
  {
    theme: "Sunset",
    label: "Sunset",
    swatch: "linear-gradient(135deg, #1b1116 0%, #33221a 100%)",
    description: "Warm amber dusk",
  },
];

export function buildEmptySeats(
  occupied: Array<{ index: number; user: UserProfile; isMuted?: boolean; isSpeaking?: boolean }>,
  lockedIndices: number[] = []
): Seat[] {
  return Array.from({ length: 12 }, (_, index) => {
    const match = occupied.find((entry) => entry.index === index);
    if (match) {
      return {
        index,
        status: "occupied",
        user: match.user,
        isMuted: match.isMuted ?? false,
        isSpeaking: match.isSpeaking ?? false,
        isPartnerSeat: index === 1,
      };
    }
    return {
      index,
      status: lockedIndices.includes(index) ? "locked" : "empty",
      user: null,
      isMuted: false,
      isSpeaking: false,
      isPartnerSeat: index === 1,
    };
  });
}

export function getThumbnailForTag(tag: RoomTag, mode?: RoomMode): string {
  if (mode === "Auction") return "/images/thumb-auction.jpg";
  if (mode === "Games") return "/images/thumb-games.jpg";
  switch (tag) {
    case "Music":
      return "/images/thumb-music.jpg";
    case "Game":
      return "/images/thumb-games.jpg";
    case "Friends":
      return "/images/thumb-friends.jpg";
    case "Chats":
      return "/images/thumb-chats.jpg";
    default:
      return "/images/thumb-video.jpg";
  }
}

export function generateRoomId(): string {
  return String(Math.floor(1000000 + Math.random() * 9000000));
}

const now = Date.now();

export const INITIAL_ROOMS: Room[] = [
  {
    id: "9402817",
    hostId: MOCK_USERS[0].id,
    hostName: MOCK_USERS[0].name,
    hostInitials: MOCK_USERS[0].initials,
    hostColor: "#2d2316",
    thumbnail: "/images/hero-midnight-space.jpg",
    viewerCount: 218,
    createdAt: now - 1000 * 60 * 110,
    isPopular: true,
    isFeatured: true,
    description:
      "Settle into the velvet lounge for curated 4K cosmos documentaries, ambient score essays, and quiet late-night voice commentary across twelve seats.",
    isFollowed: true,
    isJoined: true,
    lastVisitedAt: now - 1000 * 60 * 5,
    settings: {
      title: "Midnight Space & Science Shorts",
      announcement:
        "Tonight's double feature: deep-space visuals, open cinema shorts, and relaxed voice commentary.",
      mode: "Video",
      tag: "Friends",
      theme: "Midnight",
      partnerSeatEnabled: true,
      banTextChatting: false,
      banPhotoChatting: false,
      banRedPacket: false,
      hasPassword: false,
      pin: "2222",
    },
    seats: buildEmptySeats(
      [
        { index: 0, user: MOCK_USERS[0], isSpeaking: true },
        { index: 1, user: MOCK_USERS[6], isSpeaking: false },
        { index: 2, user: MOCK_USERS[2], isSpeaking: true },
        { index: 3, user: MOCK_USERS[3], isMuted: true },
        { index: 4, user: MOCK_USERS[1], isMuted: false },
        { index: 5, user: MOCK_USERS[4], isMuted: true },
      ],
      [11]
    ),
    queue: [
      createQueueItem("LXb3EKWsInQ", MOCK_USERS[0].name, MOCK_USERS[0].id),
      createQueueItem("aqz-KE-bpKQ", MOCK_USERS[6].name, MOCK_USERS[6].id),
      createQueueItem("eRsGyueVLvQ", MOCK_USERS[2].name, MOCK_USERS[2].id),
    ],
    playback: {
      currentVideoId: "LXb3EKWsInQ",
      isPlaying: false,
      currentTime: 0,
      updatedAt: now - 1000 * 60 * 4,
      updatedBy: MOCK_USERS[0].name,
    },
    messages: [
      {
        id: "ms1",
        roomId: "9402817",
        type: "text",
        sender: MOCK_USERS[0],
        text: "Welcome to Zustt's featured midnight screening. Take any open gold seat to join on voice.",
        timestamp: now - 1000 * 60 * 18,
      },
      {
        id: "ms2",
        roomId: "9402817",
        type: "text",
        sender: MOCK_USERS[6],
        text: "@Maya Lin the 4K visuals look extraordinary tonight. Queued Sintel for after this!",
        timestamp: now - 1000 * 60 * 9,
        mentions: ["Maya Lin"],
      },
    ],
  },
  {
    id: "7428193",
    hostId: MOCK_USERS[0].id,
    hostName: MOCK_USERS[0].name,
    hostInitials: MOCK_USERS[0].initials,
    hostColor: MOCK_USERS[0].avatarColor,
    thumbnail: "/images/thumb-video.jpg",
    viewerCount: 148,
    createdAt: now - 1000 * 60 * 95,
    isPopular: true,
    isFollowed: true,
    isJoined: true,
    lastVisitedAt: now - 1000 * 60 * 12,
    settings: {
      title: "Midnight Cinema Club — 4K Shorts & chill",
      announcement: "Drop your favorite animated short in the queue! Keep mic muted when eating.",
      mode: "Video",
      tag: "Friends",
      theme: "Midnight",
      partnerSeatEnabled: true,
      banTextChatting: false,
      banPhotoChatting: false,
      banRedPacket: false,
      hasPassword: false,
      pin: "2222",
    },
    seats: buildEmptySeats(
      [
        { index: 0, user: MOCK_USERS[0], isSpeaking: true },
        { index: 1, user: MOCK_USERS[1], isMuted: false, isSpeaking: false },
        { index: 2, user: MOCK_USERS[2], isMuted: true },
        { index: 3, user: MOCK_USERS[3], isSpeaking: false },
        { index: 4, user: MOCK_USERS[4], isMuted: true },
      ],
      [11]
    ),
    queue: [
      createQueueItem("aqz-KE-bpKQ", MOCK_USERS[0].name, MOCK_USERS[0].id),
      createQueueItem("eRsGyueVLvQ", MOCK_USERS[1].name, MOCK_USERS[1].id),
      createQueueItem("LXb3EKWsInQ", MOCK_USERS[2].name, MOCK_USERS[2].id),
    ],
    playback: {
      currentVideoId: "aqz-KE-bpKQ",
      isPlaying: false,
      currentTime: 0,
      updatedAt: now - 1000 * 60 * 5,
      updatedBy: MOCK_USERS[0].name,
    },
    messages: [
      {
        id: "m1",
        roomId: "7428193",
        type: "text",
        sender: MOCK_USERS[0],
        text: "Welcome everyone! Grab a seat on stage and drop suggestions in the queue.",
        timestamp: now - 1000 * 60 * 15,
      },
      {
        id: "m2",
        roomId: "7428193",
        type: "text",
        sender: MOCK_USERS[1],
        text: "@Maya Lin Sintel is up next — still one of the best open shorts ever made.",
        timestamp: now - 1000 * 60 * 10,
        mentions: ["Maya Lin"],
      },
      {
        id: "m3",
        roomId: "7428193",
        type: "text",
        sender: MOCK_USERS[2],
        text: "Audio sounds super crisp tonight. Ready when you hit play!",
        timestamp: now - 1000 * 60 * 4,
      },
    ],
  },
  {
    id: "5182940",
    hostId: MOCK_USERS[6].id,
    hostName: MOCK_USERS[6].name,
    hostInitials: MOCK_USERS[6].initials,
    hostColor: MOCK_USERS[6].avatarColor,
    thumbnail: "/images/thumb-music.jpg",
    viewerCount: 284,
    createdAt: now - 1000 * 60 * 180,
    isPopular: true,
    isFollowed: true,
    isJoined: false,
    lastVisitedAt: now - 1000 * 60 * 45,
    settings: {
      title: "Afterhours Lo-Fi Radio & Focus Room",
      announcement: "24/7 mellow beats. Hop on seat 1-6 if you want to co-study or chat softly.",
      mode: "Video",
      tag: "Music",
      theme: "Brief",
      partnerSeatEnabled: true,
      banTextChatting: false,
      banPhotoChatting: false,
      banRedPacket: false,
      hasPassword: false,
      pin: "2222",
    },
    seats: buildEmptySeats(
      [
        { index: 0, user: MOCK_USERS[6], isSpeaking: true },
        { index: 2, user: MOCK_USERS[3], isMuted: true },
        { index: 3, user: MOCK_USERS[5], isMuted: true },
        { index: 5, user: MOCK_USERS[7], isSpeaking: false },
      ],
      []
    ),
    queue: [
      createQueueItem("jfKfPfyJRdk", MOCK_USERS[6].name, MOCK_USERS[6].id),
      createQueueItem("4xDzrJKXOOY", MOCK_USERS[3].name, MOCK_USERS[3].id),
      createQueueItem("5qap5aO4i9A", MOCK_USERS[7].name, MOCK_USERS[7].id),
    ],
    playback: {
      currentVideoId: "jfKfPfyJRdk",
      isPlaying: false,
      currentTime: 0,
      updatedAt: now - 1000 * 60 * 2,
      updatedBy: MOCK_USERS[6].name,
    },
    messages: [
      {
        id: "m21",
        roomId: "5182940",
        type: "text",
        sender: MOCK_USERS[6],
        text: "Pour some coffee or tea — lo-fi stream is live all evening.",
        timestamp: now - 1000 * 60 * 30,
      },
      {
        id: "m22",
        roomId: "5182940",
        type: "text",
        sender: MOCK_USERS[3],
        text: "@Nadia Kim queued synthwave radio for when we switch vibes.",
        timestamp: now - 1000 * 60 * 11,
        mentions: ["Nadia Kim"],
      },
    ],
  },
  {
    id: "6391042",
    hostId: MOCK_USERS[1].id,
    hostName: MOCK_USERS[1].name,
    hostInitials: MOCK_USERS[1].initials,
    hostColor: MOCK_USERS[1].avatarColor,
    thumbnail: "/images/thumb-games.jpg",
    viewerCount: 92,
    createdAt: now - 1000 * 60 * 60,
    isPopular: true,
    isFollowed: false,
    isJoined: true,
    settings: {
      title: "Late Squad Queue — Trailers & Trivia",
      announcement: "Friday tournament warmup! New Games mode active.",
      mode: "Games",
      tag: "Game",
      theme: "Emerald",
      partnerSeatEnabled: false,
      banTextChatting: false,
      banPhotoChatting: false,
      banRedPacket: true,
      hasPassword: false,
      pin: "2222",
    },
    seats: buildEmptySeats(
      [
        { index: 0, user: MOCK_USERS[1], isSpeaking: true },
        { index: 1, user: MOCK_USERS[7], isSpeaking: true },
        { index: 4, user: MOCK_USERS[4], isMuted: false },
      ],
      [10, 11]
    ),
    queue: [
      createQueueItem("ysz5S6PUM-U", MOCK_USERS[1].name, MOCK_USERS[1].id),
    ],
    playback: {
      currentVideoId: "ysz5S6PUM-U",
      isPlaying: false,
      currentTime: 0,
      updatedAt: now - 1000 * 60 * 20,
      updatedBy: MOCK_USERS[1].name,
    },
    messages: [
      {
        id: "m31",
        roomId: "6391042",
        type: "text",
        sender: MOCK_USERS[1],
        text: "Drop in if you want to play round 2 of music-intro trivia!",
        timestamp: now - 1000 * 60 * 8,
      },
    ],
  },
  {
    id: "8840219",
    hostId: MOCK_USERS[4].id,
    hostName: MOCK_USERS[4].name,
    hostInitials: MOCK_USERS[4].initials,
    hostColor: MOCK_USERS[4].avatarColor,
    thumbnail: "/images/thumb-friends.jpg",
    viewerCount: 64,
    createdAt: now - 1000 * 60 * 42,
    isPopular: false,
    isFollowed: true,
    isJoined: false,
    settings: {
      title: "Rooftop Sunset Watch & Catch-Up",
      announcement: "Chill Sunday hangout with friends. Pick any YouTube link!",
      mode: "Video",
      tag: "Friends",
      theme: "Sunset",
      partnerSeatEnabled: true,
      banTextChatting: false,
      banPhotoChatting: false,
      banRedPacket: false,
      hasPassword: false,
      pin: "2222",
    },
    seats: buildEmptySeats([
      { index: 0, user: MOCK_USERS[4], isSpeaking: false },
      { index: 1, user: MOCK_USERS[2], isSpeaking: true },
    ]),
    queue: [],
    playback: {
      currentVideoId: null,
      isPlaying: false,
      currentTime: 0,
      updatedAt: now - 1000 * 60 * 42,
      updatedBy: MOCK_USERS[4].name,
    },
    messages: [
      {
        id: "m41",
        roomId: "8840219",
        type: "text",
        sender: MOCK_USERS[4],
        text: "Room is open! Somebody pick the first video to watch together.",
        timestamp: now - 1000 * 60 * 22,
      },
    ],
  },
  {
    id: "3917504",
    hostId: MOCK_USERS[2].id,
    hostName: MOCK_USERS[2].name,
    hostInitials: MOCK_USERS[2].initials,
    hostColor: MOCK_USERS[2].avatarColor,
    thumbnail: "/images/thumb-chats.jpg",
    viewerCount: 118,
    createdAt: now - 1000 * 60 * 115,
    isPopular: true,
    isFollowed: false,
    isJoined: false,
    settings: {
      title: "Designers & Builders Late Voice Chat",
      announcement: "Open mic feedback session on side projects & AI tools.",
      mode: "Normal",
      tag: "Chats",
      theme: "Brief",
      partnerSeatEnabled: false,
      banTextChatting: false,
      banPhotoChatting: false,
      banRedPacket: false,
      hasPassword: false,
      pin: "2222",
    },
    seats: buildEmptySeats([
      { index: 0, user: MOCK_USERS[2], isSpeaking: true },
      { index: 2, user: MOCK_USERS[0], isMuted: false },
      { index: 3, user: MOCK_USERS[6], isMuted: true },
    ]),
    queue: [
      createQueueItem("M7lc1UVf-VE", MOCK_USERS[2].name, MOCK_USERS[2].id),
    ],
    playback: {
      currentVideoId: "M7lc1UVf-VE",
      isPlaying: false,
      currentTime: 0,
      updatedAt: now - 1000 * 60 * 18,
      updatedBy: MOCK_USERS[2].name,
    },
    messages: [
      {
        id: "m51",
        roomId: "3917504",
        type: "text",
        sender: MOCK_USERS[2],
        text: "Grab seat 1–12 if you want to share what you're building this week.",
        timestamp: now - 1000 * 60 * 14,
      },
    ],
  },
  {
    id: "9051283",
    hostId: MOCK_USERS[7].id,
    hostName: MOCK_USERS[7].name,
    hostInitials: MOCK_USERS[7].initials,
    hostColor: MOCK_USERS[7].avatarColor,
    thumbnail: "/images/thumb-auction.jpg",
    viewerCount: 41,
    createdAt: now - 1000 * 60 * 28,
    isPopular: false,
    isFollowed: false,
    isJoined: false,
    settings: {
      title: "VIP Spotlight & Track Auction (PIN: 2222)",
      announcement: "Private warm-up lounge. Winner picks the next hour's playlist!",
      mode: "Auction",
      tag: "Music",
      theme: "Sunset",
      partnerSeatEnabled: true,
      banTextChatting: false,
      banPhotoChatting: false,
      banRedPacket: false,
      hasPassword: true,
      pin: "2222",
    },
    seats: buildEmptySeats(
      [
        { index: 0, user: MOCK_USERS[7], isSpeaking: true },
        { index: 1, user: MOCK_USERS[5], isMuted: false },
      ],
      [6, 7, 8, 9, 10, 11]
    ),
    queue: [
      createQueueItem("4xDzrJKXOOY", MOCK_USERS[7].name, MOCK_USERS[7].id),
    ],
    playback: {
      currentVideoId: "4xDzrJKXOOY",
      isPlaying: false,
      currentTime: 0,
      updatedAt: now - 1000 * 60 * 12,
      updatedBy: MOCK_USERS[7].name,
    },
    messages: [
      {
        id: "m61",
        roomId: "9051283",
        type: "text",
        sender: MOCK_USERS[7],
        text: "Welcome to the auction room — pin is 2222 for test joins.",
        timestamp: now - 1000 * 60 * 9,
      },
    ],
  },
];

export const LEGACY_MOCK_ROOM_IDS = new Set([
  "9402817",
  "7428193",
  "5182940",
  "6391042",
  "8840219",
  "9051283",
]);

export const INITIAL_PERSISTED_STATE: PersistedState = {
  currentUser: {
    ...CURRENT_USER,
    name: "Zustt Learner",
    initials: "ZL",
    id: "884012",
    level: 12,
  },
  rooms: [],
  recentRoomIds: [],
  joinedRoomIds: [],
  followedRoomIds: [],
  audio: {
    videoVolume: 75,
    videoMuted: false,
    voiceVolume: 85,
    voiceMuted: false,
    micMuted: false,
  },
  unlockedRoomIds: [],
  dismissedBannerRoomIds: [],
  coins: 65,
  colorTheme: "light",
  welcomeBonusClaimed: false,
  dailyTasks: {
    openDashboard: true,
    checkRanking: true,
    joinVideoRoom: false,
  },
  studyStreak: 7,
};
