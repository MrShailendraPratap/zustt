"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  Send,
  ArrowLeft,
  MessageSquare,
  Check,
  CheckCheck,
  LogIn,
  Loader2,
  X,
  UserPlus,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  formatChatTime,
  getOrCreateChat,
  markChatRead,
  searchUsers,
  sendChatMessage,
  subscribeToChats,
  subscribeToMessages,
  subscribeToPeerPresence,
} from "@/lib/chat";
import type {
  ChatConversation,
  ChatParticipantMeta,
  DirectMessage,
  PublicUserProfile,
} from "@/types/chat";

function UserAvatar({
  photoURL,
  initial,
  name,
  online,
  size = "md",
}: {
  photoURL?: string;
  initial: string;
  name: string;
  online?: boolean;
  size?: "sm" | "md" | "lg";
}) {
  const dim =
    size === "sm"
      ? "w-9 h-9 text-xs"
      : size === "lg"
      ? "w-12 h-12 text-sm"
      : "w-11 h-11 text-xs";

  return (
    <div className={`relative shrink-0 ${dim.split(" ").slice(0, 2).join(" ")}`}>
      {photoURL ? (
        <img
          src={photoURL}
          alt={name}
          className={`${dim} rounded-full object-cover ring-2 ring-cyan-400/50 bg-slate-200 dark:bg-slate-700`}
        />
      ) : (
        <div
          className={`${dim} rounded-full bg-gradient-to-br from-[#0B1942] via-blue-600 to-cyan-500 text-white font-display font-bold flex items-center justify-center ring-2 ring-cyan-400/40 shadow-sm`}
        >
          {initial.slice(0, 2).toUpperCase()}
        </div>
      )}
      {typeof online === "boolean" && (
        <span
          aria-label={online ? "Online" : "Offline"}
          className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white dark:border-[#0B132B] ${
            online ? "bg-emerald-400" : "bg-slate-300 dark:bg-slate-600"
          }`}
        />
      )}
    </div>
  );
}

export function ChatsView() {
  const { user, userProfile, openAuthModal } = useAuth();

  const [chats, setChats] = useState<ChatConversation[]>([]);
  const [chatsLoading, setChatsLoading] = useState(true);
  const [chatsError, setChatsError] = useState<string | null>(null);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [mobileShowChat, setMobileShowChat] = useState(false);

  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<PublicUserProfile[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [startingChatUid, setStartingChatUid] = useState<string | null>(null);

  const [presenceByUid, setPresenceByUid] = useState<
    Record<string, PublicUserProfile>
  >({});

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Subscribe to current user's conversations
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const unsub = subscribeToChats(
      user.uid,
      (list) => {
        if (cancelled) return;
        setChats(list);
        setChatsLoading(false);
        setChatsError(null);
      },
      (err) => {
        if (cancelled) return;
        setChatsLoading(false);
        setChatsError(
          err instanceof Error ? err.message : "Could not load conversations."
        );
      }
    );
    return () => {
      cancelled = true;
      unsub();
    };
  }, [user]);

  // Live peer online/offline presence for visible conversations
  const peerUsernamesKey = useMemo(() => {
    if (!user) return "";
    const names = chats
      .map((c) => {
        const peerUid = c.participants.find((p) => p !== user.uid);
        return peerUid ? c.participantMeta[peerUid]?.username ?? "" : "";
      })
      .filter(Boolean)
      .slice(0, 15);
    return Array.from(new Set(names)).sort().join(",");
  }, [chats, user]);

  useEffect(() => {
    if (!user || !peerUsernamesKey) return;
    const unsub = subscribeToPeerPresence(
      peerUsernamesKey.split(","),
      (map) => setPresenceByUid(map)
    );
    return unsub;
  }, [user, peerUsernamesKey]);

  // Subscribe to messages for the active chat
  useEffect(() => {
    if (!user || !activeChatId) return;
    let cancelled = false;
    const loadingTimer = window.setTimeout(() => {
      if (!cancelled) setMessagesLoading(true);
    }, 0);

    const unsub = subscribeToMessages(
      activeChatId,
      (list) => {
        if (cancelled) return;
        window.clearTimeout(loadingTimer);
        setMessages(list);
        setMessagesLoading(false);
      },
      () => {
        if (cancelled) return;
        window.clearTimeout(loadingTimer);
        setMessagesLoading(false);
      }
    );

    return () => {
      cancelled = true;
      window.clearTimeout(loadingTimer);
      unsub();
    };
  }, [user, activeChatId]);

  // Auto-scroll to newest message
  useEffect(() => {
    if (!activeChatId || messages.length === 0) return;
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, activeChatId]);

  // Mark unread messages as read while viewing the active chat
  useEffect(() => {
    if (!user || !activeChatId) return;
    const active = chats.find((c) => c.id === activeChatId);
    const hasUnreadCount = (active?.unreadCounts[user.uid] ?? 0) > 0;
    const hasUnreadMsg = messages.some((m) => m.senderId !== user.uid && !m.read);
    if (!hasUnreadCount && !hasUnreadMsg) return;
    void markChatRead(activeChatId, user.uid, messages);
  }, [user, activeChatId, chats, messages]);

  // Debounced real-time Firestore search by @username prefix or exact UID / shortId
  useEffect(() => {
    if (!user) return;
    const q = searchInput.trim();
    if (!q) {
      const clearTimer = window.setTimeout(() => {
        setSearchResults([]);
        setSearchError(null);
        setSearching(false);
      }, 0);
      return () => window.clearTimeout(clearTimer);
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        const res = await searchUsers(q, user.uid);
        if (cancelled) return;
        setSearchResults(res);
      } catch {
        if (cancelled) return;
        setSearchError("Search failed. Please try again.");
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchInput, user]);

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) ?? null,
    [chats, activeChatId]
  );

  const getPeerInfo = (
    chat: ChatConversation
  ): { uid: string; meta: ChatParticipantMeta; online: boolean; lastSeen: number | null } => {
    const peerUid = chat.participants.find((p) => p !== user?.uid) ?? "";
    const stored = chat.participantMeta[peerUid] ?? {
      displayName: "Zustt User",
      username: "",
      photoURL: "",
      initial: "ZU",
    };
    const live = presenceByUid[peerUid];
    return {
      uid: peerUid,
      meta: live
        ? {
            displayName: live.displayName || stored.displayName,
            username: live.username || stored.username,
            photoURL: live.photoURL || stored.photoURL,
            initial: live.initial || stored.initial,
          }
        : stored,
      online: Boolean(live?.online),
      lastSeen: live?.lastSeen ?? null,
    };
  };

  const handleStartChatWith = async (peer: PublicUserProfile) => {
    if (!user || !userProfile) {
      openAuthModal("signin");
      return;
    }
    setStartingChatUid(peer.uid);
    try {
      const chatId = await getOrCreateChat(userProfile, peer);
      setPresenceByUid((prev) => ({ ...prev, [peer.uid]: peer }));
      setSearchInput("");
      setSearchResults([]);
      setActiveChatId(chatId);
      setMobileShowChat(true);
      setSendError(null);
    } catch {
      setSearchError("Could not start conversation. Please try again.");
    } finally {
      setStartingChatUid(null);
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!user || !userProfile || !activeChat) return;
    const text = draft.trim();
    if (!text || sending) return;

    const peer = getPeerInfo(activeChat);
    if (!peer.uid) return;

    setSending(true);
    setSendError(null);
    setDraft("");
    try {
      await sendChatMessage(activeChat.id, userProfile, peer.uid, text);
    } catch {
      setDraft(text);
      setSendError("Message failed to send. Please check your connection.");
    } finally {
      setSending(false);
    }
  };

  // Guest Mode UI — prompt Sign In before searching friends or messaging
  if (!user) {
    return (
      <section className="space-y-5">
        <h2 className="font-display text-2xl sm:text-3xl font-bold">Chats</h2>

        <button
          type="button"
          onClick={() => openAuthModal("signin")}
          className="w-full flex items-center gap-3 pl-4 pr-4 py-3 rounded-2xl bg-white dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-sm text-slate-400 shadow-sm hover:border-cyan-400 transition text-left"
        >
          <Search className="w-4 h-4 shrink-0" />
          <span>Search by @username or User ID...</span>
        </button>

        <div className="rounded-3xl p-8 bg-white dark:bg-white/5 border border-slate-200/70 dark:border-white/10 shadow-[0_8px_30px_-6px_rgba(15,23,42,0.08)] text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-600 text-white flex items-center justify-center shadow-lg">
            <MessageSquare className="w-8 h-8" />
          </div>
          <div className="space-y-1.5 max-w-sm mx-auto">
            <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Sign In to Start Chatting
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              Get your unique <span className="font-semibold text-blue-600 dark:text-cyan-400">@username</span>, search friends in real time, and send instant 1-on-1 messages across all your devices.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openAuthModal("signin")}
            className="inline-flex items-center gap-2 bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-display font-bold text-sm px-6 py-3 rounded-2xl shadow-md hover:opacity-95 active:scale-95 transition"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign In / Create Account</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold">Chats</h2>
          {userProfile?.username && (
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Your handle:{" "}
              <span className="font-semibold text-blue-600 dark:text-cyan-400">
                @{userProfile.username}
              </span>
            </p>
          )}
        </div>
      </div>

      {/* Main Responsive Split Container */}
      <div className="rounded-3xl bg-white dark:bg-white/5 border border-slate-200/70 dark:border-white/10 shadow-[0_8px_30px_-6px_rgba(15,23,42,0.08)] overflow-hidden grid grid-cols-1 md:grid-cols-[220px_1fr] lg:grid-cols-[250px_1fr] xl:grid-cols-[310px_1fr] min-h-[540px] max-h-[calc(100vh-200px)] md:h-[min(620px,calc(100vh-210px))]">
        {/* LEFT PANE: Search + Conversation List */}
        <div
          className={`flex flex-col min-h-0 border-r border-slate-200/70 dark:border-white/10 ${
            mobileShowChat ? "hidden md:flex" : "flex"
          }`}
        >
          {/* Search Input */}
          <div className="p-3 border-b border-slate-100 dark:border-white/10 space-y-2">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by @username or User ID..."
                className="w-full pl-9 pr-9 py-2.5 rounded-2xl bg-slate-100/90 dark:bg-white/5 border border-transparent focus:border-cyan-400 focus:bg-white dark:focus:bg-[#0E1730] outline-none text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 transition"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput("");
                    setSearchResults([]);
                    setSearchError(null);
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-slate-200 dark:bg-white/15 flex items-center justify-center text-slate-500 dark:text-slate-300"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Real-Time Search Results */}
            {searchInput.trim().length > 0 && (
              <div className="max-h-60 overflow-y-auto rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-white/10 p-1.5 space-y-1">
                {searching ? (
                  <div className="flex items-center justify-center gap-2 py-4 text-xs text-slate-500 dark:text-slate-400">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Searching users...</span>
                  </div>
                ) : searchError ? (
                  <p className="py-3 px-2 text-center text-xs text-rose-600 dark:text-rose-300">
                    {searchError}
                  </p>
                ) : searchResults.length === 0 ? (
                  <p className="py-4 px-2 text-center text-xs text-slate-500 dark:text-slate-400">
                    No matching users found for &ldquo;{searchInput.trim()}&rdquo;
                  </p>
                ) : (
                  searchResults.map((result) => (
                    <div
                      key={result.uid}
                      className="flex items-center justify-between gap-2.5 p-2 rounded-xl hover:bg-white dark:hover:bg-white/10 transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar
                          photoURL={result.photoURL}
                          initial={result.initial}
                          name={result.displayName}
                          online={result.online}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {result.displayName}
                          </p>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            @{result.username} • ID: {result.shortId}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={startingChatUid === result.uid || !userProfile}
                        onClick={() => void handleStartChatWith(result)}
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-[11px] font-bold shadow-sm hover:opacity-95 active:scale-95 transition disabled:opacity-50"
                      >
                        {startingChatUid === result.uid ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <UserPlus className="w-3 h-3" />
                        )}
                        <span>Chat</span>
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Conversation List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {chatsLoading ? (
              <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-500 dark:text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading chats...</span>
              </div>
            ) : chatsError ? (
              <div className="p-4 text-center text-xs text-rose-600 dark:text-rose-300">
                {chatsError}
              </div>
            ) : chats.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-2">
                <div className="text-3xl">💬</div>
                <p className="font-display font-bold text-sm text-slate-800 dark:text-white">
                  No chats yet
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Search a friend&apos;s <span className="font-semibold">@username</span> or User ID above to start a real-time chat.
                </p>
              </div>
            ) : (
              chats.map((chat) => {
                const peer = getPeerInfo(chat);
                const unread = chat.unreadCounts[user.uid] ?? 0;
                const isSelected = chat.id === activeChatId;
                const sentByMe = chat.lastMessageSenderId === user.uid;

                return (
                  <button
                    key={chat.id}
                    type="button"
                    onClick={() => {
                      setActiveChatId(chat.id);
                      setMobileShowChat(true);
                      setSendError(null);
                    }}
                    className={`w-full text-left p-2.5 rounded-2xl flex items-center gap-3 transition ${
                      isSelected
                        ? "bg-sky-100/80 dark:bg-cyan-500/15 ring-1 ring-sky-200 dark:ring-cyan-400/30"
                        : "hover:bg-slate-100/80 dark:hover:bg-white/5"
                    }`}
                  >
                    <UserAvatar
                      photoURL={peer.meta.photoURL}
                      initial={peer.meta.initial}
                      name={peer.meta.displayName}
                      online={peer.online}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                          {peer.meta.displayName}
                        </p>
                        <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                          {formatChatTime(chat.lastMessageAt ?? chat.updatedAt)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {chat.lastMessage
                            ? `${sentByMe ? "You: " : ""}${chat.lastMessage}`
                            : peer.meta.username
                            ? `@${peer.meta.username}`
                            : "Say hello!"}
                        </p>
                        {unread > 0 && (
                          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                            {unread > 99 ? "99+" : unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT PANE: Active 1-on-1 Chat Window */}
        <div
          className={`flex flex-col min-h-0 bg-slate-50/60 dark:bg-[#090F22]/60 ${
            mobileShowChat ? "flex" : "hidden md:flex"
          }`}
        >
          {!activeChat ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2.5">
              <div className="w-14 h-14 rounded-2xl bg-sky-100 dark:bg-cyan-500/15 text-blue-600 dark:text-cyan-300 flex items-center justify-center">
                <MessageSquare className="w-7 h-7" />
              </div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Select a conversation
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs">
                Pick a recent chat on the left or search by @username or User ID to start messaging instantly.
              </p>
            </div>
          ) : (() => {
            const peer = getPeerInfo(activeChat);
            return (
              <>
                {/* Chat Header */}
                <div className="px-4 py-3 bg-white/90 dark:bg-[#0B132B]/90 border-b border-slate-200/70 dark:border-white/10 flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => setMobileShowChat(false)}
                    aria-label="Back to conversations"
                    className="md:hidden w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <UserAvatar
                    photoURL={peer.meta.photoURL}
                    initial={peer.meta.initial}
                    name={peer.meta.displayName}
                    online={peer.online}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                      {peer.meta.displayName}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {peer.meta.username ? `@${peer.meta.username} • ` : ""}
                      {peer.online ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          Online
                        </span>
                      ) : peer.lastSeen ? (
                        `Last seen ${formatChatTime(peer.lastSeen)}`
                      ) : (
                        "Offline"
                      )}
                    </p>
                  </div>
                </div>

                {/* Messages Feed */}
                <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2.5">
                  {messagesLoading ? (
                    <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-500 dark:text-slate-400">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Loading messages...</span>
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="py-12 text-center space-y-1.5">
                      <p className="text-sm font-display font-bold text-slate-700 dark:text-slate-200">
                        Say hi to {peer.meta.displayName}! 👋
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Messages are delivered live across devices.
                      </p>
                    </div>
                  ) : (
                    messages.map((msg) => {
                      const isMine = msg.senderId === user.uid;
                      return (
                        <div
                          key={msg.id}
                          className={`flex ${isMine ? "justify-end" : "justify-start"}`}
                        >
                          <div
                            className={`max-w-[78%] rounded-2xl px-3.5 py-2 shadow-sm ${
                              isMine
                                ? "bg-gradient-to-br from-blue-600 to-cyan-500 text-white rounded-br-md"
                                : "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200/70 dark:border-white/10 rounded-bl-md"
                            }`}
                          >
                            <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">
                              {msg.text}
                            </p>
                            <div
                              className={`flex items-center justify-end gap-1 mt-1 text-[10px] ${
                                isMine ? "text-white/80" : "text-slate-400"
                              }`}
                            >
                              <span>{formatChatTime(msg.createdAt) || "Sending..."}</span>
                              {isMine &&
                                (msg.read ? (
                                  <CheckCheck className="w-3.5 h-3.5 text-cyan-100" />
                                ) : (
                                  <Check className="w-3 h-3 text-white/75" />
                                ))}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Message Composer */}
                <form
                  onSubmit={handleSend}
                  className="p-3 bg-white/95 dark:bg-[#0B132B]/95 border-t border-slate-200/70 dark:border-white/10 space-y-1.5 shrink-0"
                >
                  {sendError && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-300 px-1">
                      {sendError}
                    </p>
                  )}
                  <div className="flex items-end gap-2">
                    <textarea
                      rows={1}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          void handleSend();
                        }
                      }}
                      maxLength={2000}
                      placeholder="Type a message..."
                      className="flex-1 resize-none max-h-28 px-4 py-2.5 rounded-2xl bg-slate-100/90 dark:bg-white/5 border border-transparent focus:border-cyan-400 focus:bg-white dark:focus:bg-[#0E1730] outline-none text-sm text-slate-900 dark:text-white placeholder:text-slate-400 transition"
                    />
                    <button
                      type="submit"
                      disabled={!draft.trim() || sending}
                      aria-label="Send message"
                      className="w-10 h-10 rounded-2xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white flex items-center justify-center shadow-md hover:opacity-95 active:scale-95 transition disabled:opacity-45 shrink-0"
                    >
                      {sending ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </form>
              </>
            );
          })()}
        </div>
      </div>
    </section>
  );
}
