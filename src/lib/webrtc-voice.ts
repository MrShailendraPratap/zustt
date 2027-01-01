import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase";

export type SignalKind = "offer" | "answer" | "ice";

const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

interface PeerEntry {
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement;
  pendingIce: RTCIceCandidateInit[];
  remoteDescSet: boolean;
  makingOffer: boolean;
  source?: MediaStreamAudioSourceNode;
  analyser?: AnalyserNode;
  data?: Uint8Array<ArrayBuffer>;
  isSpeaking?: boolean;
}

export interface VoiceMeshOptions {
  roomId: string;
  myUid: string;
  onSpeakingChange?: (speaking: boolean) => void;
  onRemoteSpeakingChange?: (peerUid: string, speaking: boolean) => void;
  onError?: (message: string) => void;
}

/**
 * Peer-to-peer WebRTC audio mesh for seated Voice Stage members,
 * using Firestore (`rooms/{roomId}/signals`) for signaling and public Google STUN servers.
 */
export class RoomVoiceMesh {
  private roomId: string;
  private myUid: string;
  private onSpeakingChange?: (speaking: boolean) => void;
  private onRemoteSpeakingChange?: (peerUid: string, speaking: boolean) => void;
  private onError?: (message: string) => void;

  private peers = new Map<string, PeerEntry>();
  private allowedPeerUids = new Set<string>();
  private mutedPeerUids = new Set<string>();
  private amISeated = false;
  private localStream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private localSource: MediaStreamAudioSourceNode | null = null;
  private localAnalyser: AnalyserNode | null = null;
  private localData: Uint8Array<ArrayBuffer> | null = null;
  private analyserTimer: number | null = null;
  private unsubSignals: Unsubscribe | null = null;
  private voiceMuted = false;
  private voiceVolume = 85;
  private micMuted = true;
  private destroyed = false;
  private lastSpeaking = false;

  constructor(options: VoiceMeshOptions) {
    this.roomId = options.roomId;
    this.myUid = options.myUid;
    this.onSpeakingChange = options.onSpeakingChange;
    this.onRemoteSpeakingChange = options.onRemoteSpeakingChange;
    this.onError = options.onError;
  }

  start(): void {
    // Signal listener is now started dynamically when the user takes a Voice Stage seat.
  }

  private startSignalListener(): void {
    if (this.unsubSignals || this.destroyed) return;
    const db = getFirebaseDb();
    const q = query(
      collection(db, "rooms", this.roomId, "signals"),
      where("toUid", "==", this.myUid),
      limit(50)
    );

    this.unsubSignals = onSnapshot(
      q,
      (snap) => {
        for (const change of snap.docChanges()) {
          if (change.type !== "added") continue;
          const data = change.doc.data() as Record<string, unknown>;
          const fromUid = String(data.fromUid ?? "");
          const type = String(data.type ?? "") as SignalKind;
          const rawPayload = String(data.payload ?? "");
          void this.handleSignal(change.doc.id, fromUid, type, rawPayload);
        }
      },
      () => {
        // Ignore transient listener disconnects
      }
    );
  }

  private stopSignalListener(): void {
    this.unsubSignals?.();
    this.unsubSignals = null;
  }

  setSpeaker(muted: boolean, volume: number): void {
    this.voiceMuted = muted;
    this.voiceVolume = Math.max(0, Math.min(100, volume));
    this.peers.forEach(({ audioEl }, peerUid) => {
      const effectiveMuted = this.voiceMuted || this.mutedPeerUids.has(peerUid);
      audioEl.muted = effectiveMuted;
      audioEl.volume = effectiveMuted ? 0 : this.voiceVolume / 100;
    });
  }

  setMutedPeerUids(peerUids: string[]): void {
    this.mutedPeerUids = new Set(peerUids.filter(Boolean));
    this.peers.forEach((entry, peerUid) => {
      const peerMuted = this.mutedPeerUids.has(peerUid);
      const effectiveMuted = this.voiceMuted || peerMuted;
      entry.audioEl.muted = effectiveMuted;
      entry.audioEl.volume = effectiveMuted ? 0 : this.voiceVolume / 100;
      if (peerMuted && entry.isSpeaking) {
        entry.isSpeaking = false;
        this.onRemoteSpeakingChange?.(peerUid, false);
      }
    });
  }

  private stopLocalAudio(): void {
    try {
      this.localSource?.disconnect();
    } catch {
      // ignore
    }
    this.localSource = null;
    this.localAnalyser = null;
    this.localData = null;

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      this.localStream = null;
    }

    this.peers.forEach(({ pc }) => {
      for (const sender of pc.getSenders()) {
        if (sender.track?.kind === "audio") {
          void sender.replaceTrack(null).catch(() => undefined);
        }
      }
    });

    this.reportSpeaking(false);
  }

  async setMicMuted(muted: boolean): Promise<boolean> {
    this.micMuted = muted;
    if (muted) {
      this.stopLocalAudio();
      return true;
    }

    const ok = await this.ensureLocalAudio();
    if (!ok || this.micMuted || this.destroyed) {
      if (!ok) this.micMuted = true;
      this.stopLocalAudio();
      return false;
    }

    this.localStream?.getAudioTracks().forEach((track) => {
      track.enabled = true;
    });
    return true;
  }

  syncSeatedPeers(peerUids: string[], amISeated: boolean): void {
    if (this.destroyed) return;
    this.amISeated = amISeated;

    const targetSet = new Set(
      amISeated ? peerUids.filter((uid) => uid && uid !== this.myUid) : []
    );
    this.allowedPeerUids = targetSet;

    // Close departed peers (or all peers if we left the Voice Stage)
    for (const uid of Array.from(this.peers.keys())) {
      if (!targetSet.has(uid)) {
        this.closePeer(uid);
      }
    }

    if (!amISeated) {
      this.stopSignalListener();
      this.stopLocalAudio();
      return;
    }

    this.startSignalListener();

    // Create connections for new seated peers (lower UID initiates offer to avoid glare)
    for (const peerUid of targetSet) {
      if (this.peers.has(peerUid)) continue;
      const entry = this.getOrCreatePeer(peerUid);
      if (this.myUid < peerUid) {
        void this.createAndSendOffer(peerUid, entry);
      }
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.unsubSignals?.();
    this.unsubSignals = null;
    if (this.analyserTimer !== null) {
      window.clearInterval(this.analyserTimer);
      this.analyserTimer = null;
    }

    this.stopLocalAudio();

    for (const uid of Array.from(this.peers.keys())) {
      this.closePeer(uid);
    }

    try {
      void this.audioContext?.close();
    } catch {
      // ignore
    }
    this.audioContext = null;
  }

  private async ensureLocalAudio(): Promise<boolean> {
    if (
      this.localStream &&
      this.localStream.getAudioTracks().some((t) => t.readyState === "live")
    ) {
      return true;
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      this.onError?.("Microphone access is not supported in this browser.");
      return false;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (this.destroyed || this.micMuted || !this.amISeated) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }
      this.localStream = stream;

      // Re-attach fresh audio track to every existing peer sender cleanly
      const audioTrack = stream.getAudioTracks()[0];
      if (audioTrack) {
        for (const [peerUid, entry] of this.peers.entries()) {
          const audioTransceiver = entry.pc
            .getTransceivers()
            .find(
              (t) =>
                t.receiver.track?.kind === "audio" ||
                t.sender.track?.kind === "audio"
            );
          if (audioTransceiver) {
            const needsOffer = audioTransceiver.direction !== "sendrecv";
            audioTransceiver.direction = "sendrecv";
            await audioTransceiver.sender.replaceTrack(audioTrack).catch(() => undefined);
            if (needsOffer) {
              void this.createAndSendOffer(peerUid, entry);
            }
          } else {
            entry.pc.addTrack(audioTrack, stream);
            void this.createAndSendOffer(peerUid, entry);
          }
        }
      }

      this.attachLocalAnalyser(stream);
      return true;
    } catch {
      this.onError?.("Microphone permission denied. Enable mic access to speak.");
      return false;
    }
  }

  resumeRemoteAudio(): void {
    if (this.audioContext?.state === "suspended") {
      void this.audioContext.resume().catch(() => undefined);
    }
    this.peers.forEach(({ audioEl }, peerUid) => {
      if (audioEl.srcObject && !this.voiceMuted && !this.mutedPeerUids.has(peerUid)) {
        void audioEl.play().catch(() => {
          // ignore if still blocked
        });
      }
    });
  }

  private ensureAudioContext(): AudioContext | null {
    if (this.destroyed) return null;
    if (this.audioContext) {
      if (this.audioContext.state === "suspended") {
        void this.audioContext.resume().catch(() => undefined);
      }
      return this.audioContext;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.audioContext = new AudioCtx();
      return this.audioContext;
    } catch {
      return null;
    }
  }

  private ensureAnalyserLoop(): void {
    if (this.analyserTimer !== null || this.destroyed) return;
    const SPEECH_THRESHOLD = 18;
    this.analyserTimer = window.setInterval(() => {
      if (this.destroyed) return;

      // Local microphone speaking level
      if (this.localAnalyser && this.localData && !this.micMuted && this.amISeated) {
        this.localAnalyser.getByteFrequencyData(this.localData);
        let sum = 0;
        for (let i = 0; i < this.localData.length; i += 1) sum += this.localData[i];
        this.reportSpeaking(sum / this.localData.length > SPEECH_THRESHOLD);
      } else {
        this.reportSpeaking(false);
      }

      // Remote peer WebRTC speaking levels
      this.peers.forEach((entry, peerUid) => {
        if (!entry.analyser || !entry.data) return;
        if (this.mutedPeerUids.has(peerUid)) {
          if (entry.isSpeaking) {
            entry.isSpeaking = false;
            this.onRemoteSpeakingChange?.(peerUid, false);
          }
          return;
        }
        entry.analyser.getByteFrequencyData(entry.data);
        let sum = 0;
        for (let i = 0; i < entry.data.length; i += 1) sum += entry.data[i];
        const speaking = sum / entry.data.length > SPEECH_THRESHOLD;
        if (speaking !== Boolean(entry.isSpeaking)) {
          entry.isSpeaking = speaking;
          this.onRemoteSpeakingChange?.(peerUid, speaking);
        }
      });
    }, 100);
  }

  private attachLocalAnalyser(stream: MediaStream): void {
    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    try {
      this.localSource?.disconnect();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      this.localSource = source;
      this.localAnalyser = analyser;
      this.localData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      this.ensureAnalyserLoop();
    } catch {
      // Speaking detector is optional
    }
  }

  private attachRemoteAnalyser(peerUid: string, entry: PeerEntry, stream: MediaStream): void {
    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    try {
      entry.source?.disconnect();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      entry.source = source;
      entry.analyser = analyser;
      entry.data = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      entry.isSpeaking = false;
      this.ensureAnalyserLoop();
    } catch {
      // Speaking detector is optional
    }
    void peerUid;
  }

  private reportSpeaking(speaking: boolean): void {
    if (speaking === this.lastSpeaking) return;
    this.lastSpeaking = speaking;
    this.onSpeakingChange?.(speaking);
  }

  private getOrCreatePeer(peerUid: string): PeerEntry {
    const existing = this.peers.get(peerUid);
    if (existing) return existing;

    const effectiveMuted = this.voiceMuted || this.mutedPeerUids.has(peerUid);
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const audioEl = document.createElement("audio");
    audioEl.autoplay = true;
    audioEl.setAttribute("playsinline", "true");
    audioEl.muted = effectiveMuted;
    audioEl.volume = effectiveMuted ? 0 : this.voiceVolume / 100;
    audioEl.style.display = "none";
    document.body.appendChild(audioEl);

    const entry: PeerEntry = {
      pc,
      audioEl,
      pendingIce: [],
      remoteDescSet: false,
      makingOffer: false,
    };

    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((track) => {
        pc.addTrack(track, this.localStream!);
      });
    } else {
      // Pre-allocate sendrecv audio transceiver so unmuting later only needs replaceTrack()
      try {
        pc.addTransceiver("audio", { direction: "sendrecv" });
      } catch {
        // ignore older browsers
      }
    }

    pc.onicecandidate = (event) => {
      if (!event.candidate || this.destroyed) return;
      void this.sendSignal(peerUid, "ice", event.candidate.toJSON());
    };

    pc.ontrack = (event) => {
      const [remoteStream] = event.streams;
      if (!remoteStream) return;
      const trackMuted = this.voiceMuted || this.mutedPeerUids.has(peerUid);
      audioEl.srcObject = remoteStream;
      audioEl.muted = trackMuted;
      audioEl.volume = trackMuted ? 0 : this.voiceVolume / 100;
      void audioEl.play().catch(() => {
        // Browser may require a user gesture before unmuted autoplay
      });
      this.attachRemoteAnalyser(peerUid, entry, remoteStream);
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed" && this.myUid < peerUid && !this.destroyed) {
        void this.createAndSendOffer(peerUid, entry);
      }
    };

    this.peers.set(peerUid, entry);
    return entry;
  }

  private async createAndSendOffer(peerUid: string, entry: PeerEntry): Promise<void> {
    if (this.destroyed || entry.makingOffer) return;
    try {
      entry.makingOffer = true;
      const offer = await entry.pc.createOffer({ offerToReceiveAudio: true });
      if (entry.pc.signalingState !== "stable" && entry.pc.signalingState !== "have-local-offer") {
        return;
      }
      await entry.pc.setLocalDescription(offer);
      await this.sendSignal(peerUid, "offer", entry.pc.localDescription ?? offer);
    } catch {
      // ignore race conditions on rapid seat changes
    } finally {
      entry.makingOffer = false;
    }
  }

  private async handleSignal(
    signalDocId: string,
    fromUid: string,
    type: SignalKind,
    rawPayload: string
  ): Promise<void> {
    const db = getFirebaseDb();
    // Delete consumed signal doc promptly so the subcollection stays clean
    const cleanup = () =>
      deleteDoc(doc(db, "rooms", this.roomId, "signals", signalDocId)).catch(() => undefined);

    if (
      !fromUid ||
      fromUid === this.myUid ||
      this.destroyed ||
      !this.amISeated ||
      !this.allowedPeerUids.has(fromUid)
    ) {
      await cleanup();
      return;
    }

    let payload: unknown;
    try {
      payload = JSON.parse(rawPayload);
    } catch {
      await cleanup();
      return;
    }

    const entry = this.getOrCreatePeer(fromUid);

    try {
      if (type === "offer") {
        const polite = this.myUid < fromUid;
        const offerCollision =
          entry.makingOffer || entry.pc.signalingState !== "stable";
        if (offerCollision && !polite) {
          return;
        }
        if (offerCollision && polite) {
          try {
            await entry.pc.setLocalDescription({ type: "rollback" });
          } catch {
            // ignore if rollback unsupported
          }
        }
        await entry.pc.setRemoteDescription(
          new RTCSessionDescription(payload as RTCSessionDescriptionInit)
        );
        entry.remoteDescSet = true;
        // Attach local mic track if already active so answer carries our audio too
        if (this.localStream) {
          const audioTrack = this.localStream.getAudioTracks()[0];
          if (audioTrack) {
            const audioTransceiver = entry.pc
              .getTransceivers()
              .find((t) => t.receiver.track?.kind === "audio" || t.sender.track?.kind === "audio");
            if (audioTransceiver) {
              audioTransceiver.direction = "sendrecv";
              await audioTransceiver.sender.replaceTrack(audioTrack);
            }
          }
        }
        await this.flushIce(entry);
        const answer = await entry.pc.createAnswer();
        await entry.pc.setLocalDescription(answer);
        await this.sendSignal(fromUid, "answer", entry.pc.localDescription ?? answer);
      } else if (type === "answer") {
        if (entry.pc.signalingState === "have-local-offer") {
          await entry.pc.setRemoteDescription(
            new RTCSessionDescription(payload as RTCSessionDescriptionInit)
          );
          entry.remoteDescSet = true;
          await this.flushIce(entry);
        }
      } else if (type === "ice") {
        const candidate = payload as RTCIceCandidateInit;
        if (entry.remoteDescSet) {
          await entry.pc.addIceCandidate(new RTCIceCandidate(candidate));
        } else {
          entry.pendingIce.push(candidate);
        }
      }
    } catch {
      // Ignore stale SDP/ICE race errors
    } finally {
      await cleanup();
    }
  }

  private async flushIce(entry: PeerEntry): Promise<void> {
    while (entry.pendingIce.length > 0) {
      const next = entry.pendingIce.shift();
      if (!next) continue;
      try {
        await entry.pc.addIceCandidate(new RTCIceCandidate(next));
      } catch {
        // ignore stale candidate
      }
    }
  }

  private async sendSignal(
    toUid: string,
    type: SignalKind,
    payload: unknown
  ): Promise<void> {
    if (
      this.destroyed ||
      !this.amISeated ||
      !toUid ||
      toUid === this.myUid ||
      !this.allowedPeerUids.has(toUid)
    ) {
      return;
    }
    try {
      const serialized = JSON.stringify(payload);
      const maxLen = type === "ice" ? 2048 : 16000;
      if (!serialized || serialized.length > maxLen) return;
      const db = getFirebaseDb();
      await addDoc(collection(db, "rooms", this.roomId, "signals"), {
        fromUid: this.myUid,
        toUid,
        type,
        payload: serialized,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Ignore transient signaling errors
    }
  }

  private closePeer(peerUid: string): void {
    const entry = this.peers.get(peerUid);
    if (!entry) return;
    this.peers.delete(peerUid);
    if (entry.isSpeaking) {
      entry.isSpeaking = false;
      this.onRemoteSpeakingChange?.(peerUid, false);
    }
    try {
      entry.source?.disconnect();
    } catch {
      // ignore
    }
    entry.source = undefined;
    entry.analyser = undefined;
    entry.data = undefined;
    try {
      entry.pc.close();
    } catch {
      // ignore
    }
    try {
      entry.audioEl.srcObject = null;
      entry.audioEl.remove();
    } catch {
      // ignore
    }
  }
}
