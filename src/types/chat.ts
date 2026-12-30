export interface PublicUserProfile {
  uid: string;
  username: string; // lowercase unique handle without @, 3..24 [a-z0-9_]
  shortId: string; // 8-char uppercase alphanumeric ID derived from UID
  displayName: string;
  photoURL: string;
  initial: string;
  online: boolean;
  lastSeen: number | null;
}

export interface ChatParticipantMeta {
  displayName: string;
  username: string;
  photoURL: string;
  initial: string;
}

export interface ChatConversation {
  id: string; // [uid1, uid2].sort().join("_")
  participants: [string, string];
  participantMeta: Record<string, ChatParticipantMeta>;
  lastMessage: string;
  lastMessageId: string;
  lastMessageSenderId: string;
  lastMessageAt: number | null;
  unreadCounts: Record<string, number>;
  createdAt: number | null;
  updatedAt: number | null;
}

export interface DirectMessage {
  id: string;
  senderId: string;
  text: string;
  createdAt: number | null;
  read: boolean;
}
