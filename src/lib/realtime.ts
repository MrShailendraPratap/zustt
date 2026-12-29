import type { ChatMessage, PlaybackState, RoomSettings, Seat, VideoItem } from "@/types/room";

export type RealtimeEvent =
  | { type: "chat:message"; roomId: string; payload: ChatMessage }
  | { type: "playback:update"; roomId: string; payload: PlaybackState }
  | { type: "queue:update"; roomId: string; payload: VideoItem[] }
  | { type: "seats:update"; roomId: string; payload: Seat[] }
  | { type: "settings:update"; roomId: string; payload: RoomSettings }
  | { type: "presence:ping"; roomId: string; payload: { userId: string; name: string; ts: number } };

export type RealtimeListener = (event: RealtimeEvent) => void;

/**
 * Clean real-time transport interface designed to be swapped cleanly to
 * Supabase Realtime, Firebase Realtime Database / Firestore, or LiveKit/Agora.
 */
export interface RealtimeAdapter {
  readonly providerName: string;
  connect(roomId: string): void;
  disconnect(roomId: string): void;
  publish(event: RealtimeEvent): void;
  subscribe(roomId: string, listener: RealtimeListener): () => void;
}

/**
 * Local mock real-time adapter. Uses an in-process pub/sub emitter paired with
 * BroadcastChannel so multiple tabs of the app stay synchronized locally.
 */
class LocalMockRealtimeAdapter implements RealtimeAdapter {
  readonly providerName = "local-mock";
  private channels = new Map<string, Set<RealtimeListener>>();
  private broadcast: BroadcastChannel | null = null;
  private activeRoomIds = new Set<string>();

  private ensureBroadcast() {
    if (typeof window === "undefined") return null;
    if (!this.broadcast && "BroadcastChannel" in window) {
      this.broadcast = new BroadcastChannel("velvetsalon_realtime_v1");
      this.broadcast.onmessage = (msg: MessageEvent<RealtimeEvent>) => {
        if (!msg.data?.roomId) return;
        this.emitLocal(msg.data);
      };
    }
    return this.broadcast;
  }

  private emitLocal(event: RealtimeEvent) {
    const listeners = this.channels.get(event.roomId);
    if (!listeners) return;
    listeners.forEach((listener) => listener(event));
  }

  connect(roomId: string): void {
    this.activeRoomIds.add(roomId);
    this.ensureBroadcast();
  }

  disconnect(roomId: string): void {
    this.activeRoomIds.delete(roomId);
    if (this.activeRoomIds.size === 0 && this.broadcast) {
      this.broadcast.close();
      this.broadcast = null;
    }
  }

  publish(event: RealtimeEvent): void {
    // Deliver locally to listeners in other components
    this.emitLocal(event);
    // Sync across open browser tabs in the same origin
    const bc = this.ensureBroadcast();
    if (bc) {
      try {
        bc.postMessage(event);
      } catch {
        // Ignore non-cloneable payload issues in mock mode
      }
    }
  }

  subscribe(roomId: string, listener: RealtimeListener): () => void {
    let listeners = this.channels.get(roomId);
    if (!listeners) {
      listeners = new Set();
      this.channels.set(roomId, listeners);
    }
    listeners.add(listener);

    return () => {
      const current = this.channels.get(roomId);
      if (!current) return;
      current.delete(listener);
      if (current.size === 0) {
        this.channels.delete(roomId);
      }
    };
  }
}

export const realtimeAdapter: RealtimeAdapter = new LocalMockRealtimeAdapter();
