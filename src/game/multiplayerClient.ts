import Peer, { type DataConnection } from 'peerjs';
import type { ClassId } from './classes';
import type { CompanionDroidConfig } from './droids';
import {
  RoomRegistry,
  normalizeRoomCode,
  routeHostClientMessage,
  type ClientMessage,
  type PartyQuestKey,
  type RemotePlayerState,
  type ServerMessage,
  type ShotEventPayload,
  type SyncZoneId,
} from './multiplayerProtocol';
import type {
  ServerActiveBet,
  ServerBetSettlement,
  ServerRaceSnapshotDTO,
} from './serverRaceSim';

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'offline';
export type MpHostMode = 'host' | 'client' | 'solo';

export interface MultiplayerCallbacks {
  onStatus?: (status: ConnectionStatus) => void;
  onModeChange?: (mode: MpHostMode) => void;
  onInit?: (payload: {
    roomCode: string;
    selfId: string;
    hostId: string;
    players: RemotePlayerState[];
    dayTime?: number;
    raceSnapshot?: ServerRaceSnapshotDTO;
  }) => void;
  onPlayerJoined?: (player: RemotePlayerState) => void;
  onPlayerUpdated?: (player: RemotePlayerState) => void;
  onPlayerLeft?: (playerId: string, hostId: string) => void;
  onPlayerShot?: (shot: ShotEventPayload) => void;
  onSeatResult?: (res: { ok: boolean; seatId: string; seatSlot?: 0 | 1; message?: string }) => void;
  onRaceSync?: (snapshot: ServerRaceSnapshotDTO) => void;
  onRaceBetResult?: (res: { ok: boolean; bet?: Omit<ServerActiveBet, 'playerId'>; message?: string }) => void;
  onRaceBetSettled?: (settlement: ServerBetSettlement) => void;
  onPartyInvited?: (fromId: string, fromName: string) => void;
  onPartyUpdated?: (partyId: string | null, memberIds: string[]) => void;
  onPartyMissionCredit?: (payload: {
    questKey: PartyQuestKey;
    stage: number;
    byName: string;
    rewardCredits: number;
  }) => void;
  onPartyError?: (message: string) => void;
  onError?: (message: string) => void;
}

export interface LocalSyncSnapshot {
  name: string;
  classId: ClassId;
  zone: SyncZoneId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  moving: boolean;
  sprinting: boolean;
  gunDrawn: boolean;
  hp: number;
  maxHp: number;
  companion?: CompanionDroidConfig | null;
}

type BcEnvelope =
  | { dir: 'c2h'; fromId: string; msg: ClientMessage }
  | { dir: 'h2c'; targetId: string | null; excludeId?: string; msg: ServerMessage };

const ROOM_PEER_PREFIX = 'ormk1-';

const RTC_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:global.stun.twilio.com:3478' },
];

function makeLocalId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
}

/**
 * Zero-Backend Host-as-Server P2P Multiplayer Client:
 * - Room Host runs the authoritative RoomRegistry & Podrace simulation directly in-browser.
 * - Uses PeerJS (WebRTC DataChannels) for cross-device / internet room-code play (works on GitHub Pages & Android APK).
 * - Mirrors on BroadcastChannel for instant same-browser multi-tab testing even offline.
 */
export class MultiplayerClient {
  private disposed = false;
  private mode: MpHostMode = 'solo';
  private sessionSeq = 0;
  private currentRoomCode = '';
  private localPlayerId = '';
  private lastJoinSnapshot: LocalSyncSnapshot | null = null;
  private lastSentAt = 0;
  private lastSentKey = '';
  private callbacks: MultiplayerCallbacks;

  // P2P PeerJS state
  private peer: Peer | null = null;
  private clientConn: DataConnection | null = null;
  private bc: BroadcastChannel | null = null;

  // Authoritative Host-as-Server state (populated only when mode === 'host')
  private hostRegistry: RoomRegistry | null = null;
  private hostConns = new Map<string, DataConnection>();
  private hostBcPeers = new Set<string>();
  private hostStepTimer: number | null = null;
  private clientTimeoutTimer: number | null = null;
  private clientHandshakeDone = false;

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
  }

  public getMode(): MpHostMode {
    return this.mode;
  }

  private setMode(next: MpHostMode) {
    if (this.mode !== next) {
      this.mode = next;
      this.callbacks.onModeChange?.(next);
    } else {
      this.callbacks.onModeChange?.(next);
    }
  }

  private teardownTransport(notifyLeave = true) {
    if (this.clientTimeoutTimer !== null) {
      window.clearTimeout(this.clientTimeoutTimer);
      this.clientTimeoutTimer = null;
    }
    if (this.hostStepTimer !== null) {
      window.clearInterval(this.hostStepTimer);
      this.hostStepTimer = null;
    }

    if (notifyLeave && this.currentRoomCode) {
      if (this.mode === 'client') {
        const leaveMsg: ClientMessage = { type: 'room:leave' };
        if (this.clientConn && this.clientConn.open) {
          try {
            this.clientConn.send(leaveMsg);
          } catch {
            // ignore send failure on teardown
          }
        }
        if (this.bc && this.localPlayerId) {
          try {
            const env: BcEnvelope = { dir: 'c2h', fromId: this.localPlayerId, msg: leaveMsg };
            this.bc.postMessage(env);
          } catch {
            // ignore
          }
        }
      } else if (this.mode === 'host' && this.hostRegistry && this.localPlayerId) {
        this.routeHostMsg(this.localPlayerId, { type: 'room:leave' });
      }
    }

    this.hostConns.forEach((conn) => {
      try {
        conn.close();
      } catch {
        // ignore
      }
    });
    this.hostConns.clear();
    this.hostBcPeers.clear();
    this.hostRegistry = null;

    if (this.clientConn) {
      try {
        this.clientConn.close();
      } catch {
        // ignore
      }
      this.clientConn = null;
    }

    if (this.bc) {
      try {
        this.bc.close();
      } catch {
        // ignore
      }
      this.bc = null;
    }

    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }

    this.clientHandshakeDone = false;
  }

  private openBroadcastChannel(roomCode: string): BroadcastChannel | null {
    if (typeof BroadcastChannel === 'undefined') return null;
    try {
      return new BroadcastChannel(`${ROOM_PEER_PREFIX}bc-${roomCode}`);
    } catch {
      return null;
    }
  }

  private dispatchServerToPlayer = (targetId: string, payload: ServerMessage) => {
    if (this.disposed) return;
    if (targetId === this.localPlayerId) {
      this.handleServerMessage(payload);
      return;
    }
    const conn = this.hostConns.get(targetId);
    if (conn && conn.open) {
      try {
        conn.send(payload);
      } catch {
        // ignore transient send errors
      }
      return;
    }
    if (this.bc && this.hostBcPeers.has(targetId)) {
      try {
        const env: BcEnvelope = { dir: 'h2c', targetId, msg: payload };
        this.bc.postMessage(env);
      } catch {
        // ignore
      }
    }
  };

  private broadcastServerToRoom = (
    _roomCode: string,
    payload: ServerMessage,
    excludePlayerId?: string
  ) => {
    if (this.disposed) return;
    if (this.localPlayerId && this.localPlayerId !== excludePlayerId) {
      this.handleServerMessage(payload);
    }
    this.hostConns.forEach((conn, peerPlayerId) => {
      if (peerPlayerId === excludePlayerId || !conn.open) return;
      try {
        conn.send(payload);
      } catch {
        // ignore
      }
    });
    if (this.bc && this.hostBcPeers.size > 0) {
      try {
        const env: BcEnvelope = {
          dir: 'h2c',
          targetId: null,
          excludeId: excludePlayerId,
          msg: payload,
        };
        this.bc.postMessage(env);
      } catch {
        // ignore
      }
    }
  };

  private routeHostMsg(playerId: string, msg: ClientMessage) {
    if (!this.hostRegistry) return;
    routeHostClientMessage(
      this.hostRegistry,
      playerId,
      msg,
      this.dispatchServerToPlayer,
      this.broadcastServerToRoom
    );
  }

  private handleServerMessage(msg: ServerMessage) {
    if (this.disposed) return;
    if (msg.type === 'room:init') {
      this.clientHandshakeDone = true;
      if (this.clientTimeoutTimer !== null) {
        window.clearTimeout(this.clientTimeoutTimer);
        this.clientTimeoutTimer = null;
      }
      this.currentRoomCode = msg.roomCode;
      this.callbacks.onStatus?.('connected');
      this.callbacks.onInit?.({
        roomCode: msg.roomCode,
        selfId: msg.selfId,
        hostId: msg.hostId,
        players: msg.players,
        dayTime: msg.dayTime,
        raceSnapshot: msg.raceSnapshot,
      });
    } else if (msg.type === 'player:joined') {
      this.callbacks.onPlayerJoined?.(msg.player);
    } else if (msg.type === 'player:updated') {
      this.callbacks.onPlayerUpdated?.(msg.player);
    } else if (msg.type === 'player:left') {
      this.callbacks.onPlayerLeft?.(msg.playerId, msg.hostId);
    } else if (msg.type === 'player:shot') {
      this.callbacks.onPlayerShot?.(msg.shot);
    } else if (msg.type === 'seat:result') {
      this.callbacks.onSeatResult?.({
        ok: msg.ok,
        seatId: msg.seatId,
        seatSlot: msg.seatSlot,
        message: msg.message,
      });
    } else if (msg.type === 'race:sync') {
      this.callbacks.onRaceSync?.(msg.snapshot);
    } else if (msg.type === 'race:betResult') {
      this.callbacks.onRaceBetResult?.({
        ok: msg.ok,
        bet: msg.bet,
        message: msg.message,
      });
    } else if (msg.type === 'race:betSettled') {
      this.callbacks.onRaceBetSettled?.(msg.settlement);
    } else if (msg.type === 'party:invited') {
      this.callbacks.onPartyInvited?.(msg.fromId, msg.fromName);
    } else if (msg.type === 'party:updated') {
      this.callbacks.onPartyUpdated?.(msg.partyId, msg.memberIds);
    } else if (msg.type === 'party:missionCredit') {
      this.callbacks.onPartyMissionCredit?.({
        questKey: msg.questKey,
        stage: msg.stage,
        byName: msg.byName,
        rewardCredits: msg.rewardCredits,
      });
    } else if (msg.type === 'party:error') {
      this.callbacks.onPartyError?.(msg.message);
    } else if (msg.type === 'room:error') {
      this.callbacks.onError?.(msg.message);
    }
  }

  /**
   * Starts hosting `rawRoomCode` authoritatively inside this browser tab/app.
   * Friends connect directly to this device by room code over WebRTC (PeerJS) with zero backend server.
   */
  public hostRoom(rawRoomCode: string, snap: LocalSyncSnapshot) {
    if (this.disposed) return;
    const clean = normalizeRoomCode(rawRoomCode);
    const seq = ++this.sessionSeq;
    this.teardownTransport(true);

    this.currentRoomCode = clean;
    this.lastJoinSnapshot = { ...snap };
    this.lastSentKey = '';
    this.localPlayerId = makeLocalId('host');
    this.setMode('host');

    const registry = new RoomRegistry();
    this.hostRegistry = registry;

    // 1. Register local host player immediately so solo/race/world sync runs with zero latency
    this.routeHostMsg(this.localPlayerId, {
      type: 'room:join',
      roomCode: clean,
      player: {
        name: snap.name,
        classId: snap.classId,
        zone: snap.zone,
        x: snap.x,
        y: snap.y,
        z: snap.z,
        yaw: snap.yaw,
        hp: snap.hp,
        maxHp: snap.maxHp,
      },
    });
    if (snap.companion) {
      this.routeHostMsg(this.localPlayerId, {
        type: 'player:update',
        state: { companion: snap.companion },
      });
    }

    // 2. Step authoritative podraces & twin-sun clock at 10 Hz and push to local + connected peers
    this.hostStepTimer = window.setInterval(() => {
      if (this.disposed || this.sessionSeq !== seq || !this.hostRegistry) return;
      const updates = this.hostRegistry.stepRooms(0.1);
      for (const u of updates) {
        this.broadcastServerToRoom(u.roomCode, {
          type: 'race:sync',
          roomCode: u.roomCode,
          snapshot: u.snapshot,
        });
        for (const settle of u.settlements) {
          this.dispatchServerToPlayer(settle.playerId, {
            type: 'race:betSettled',
            settlement: settle,
          });
        }
      }
    }, 100);

    // 3. Same-browser / offline tab bridge
    const bc = this.openBroadcastChannel(clean);
    this.bc = bc;
    if (bc) {
      bc.onmessage = (ev) => {
        if (this.disposed || this.sessionSeq !== seq || this.mode !== 'host') return;
        const env = ev.data as BcEnvelope | undefined;
        if (!env || env.dir !== 'c2h' || !env.fromId) return;
        if (env.msg.type === 'room:join') {
          this.hostBcPeers.add(env.fromId);
        }
        this.routeHostMsg(env.fromId, env.msg);
        if (env.msg.type === 'room:leave') {
          this.hostBcPeers.delete(env.fromId);
        }
      };
    }

    // 4. Internet WebRTC PeerJS listener (`ormk1-<ROOMCODE>`)
    try {
      const peer = new Peer(`${ROOM_PEER_PREFIX}${clean}`, {
        debug: 0,
        config: { iceServers: RTC_ICE_SERVERS },
      });
      this.peer = peer;

      peer.on('connection', (conn) => {
        if (this.disposed || this.sessionSeq !== seq || this.mode !== 'host') {
          try {
            conn.close();
          } catch {
            // ignore
          }
          return;
        }
        const peerPlayerId = conn.peer || makeLocalId('p');
        conn.on('open', () => {
          if (this.disposed || this.sessionSeq !== seq) return;
          this.hostConns.set(peerPlayerId, conn);
        });
        conn.on('data', (raw) => {
          if (this.disposed || this.sessionSeq !== seq) return;
          const msg = (typeof raw === 'string' ? JSON.parse(raw) : raw) as ClientMessage;
          if (!this.hostConns.has(peerPlayerId)) {
            this.hostConns.set(peerPlayerId, conn);
          }
          this.routeHostMsg(peerPlayerId, msg);
        });
        conn.on('close', () => {
          if (this.hostConns.get(peerPlayerId) === conn) {
            this.hostConns.delete(peerPlayerId);
            this.routeHostMsg(peerPlayerId, { type: 'room:leave' });
          }
        });
        conn.on('error', () => {
          if (this.hostConns.get(peerPlayerId) === conn) {
            this.hostConns.delete(peerPlayerId);
            this.routeHostMsg(peerPlayerId, { type: 'room:leave' });
          }
        });
      });

      peer.on('error', (err) => {
        if (this.disposed || this.sessionSeq !== seq) return;
        const errType = (err as { type?: string }).type;
        if (errType === 'unavailable-id') {
          // Someone else is already hosting this room code — connect to them cleanly as a client!
          const snapNow = this.lastJoinSnapshot ?? snap;
          this.joinRoom(clean, snapNow, { preferHost: false });
          return;
        }
        // Signaling unavailable offline; BroadcastChannel + local Host registry keep working smoothly
      });
    } catch {
      // Fallback: BroadcastChannel + local Host still active
    }
  }

  /**
   * Connects to an existing host (`preferHost: false`) or creates & hosts a room (`preferHost: true`).
   */
  public joinRoom(roomCode: string, snap: LocalSyncSnapshot, opts?: { preferHost?: boolean }) {
    if (this.disposed) return;
    const clean = normalizeRoomCode(roomCode);
    if (opts?.preferHost) {
      this.hostRoom(clean, snap);
      return;
    }

    const seq = ++this.sessionSeq;
    this.teardownTransport(true);

    this.currentRoomCode = clean;
    this.lastJoinSnapshot = { ...snap };
    this.lastSentKey = '';
    this.localPlayerId = makeLocalId('cli');
    this.clientHandshakeDone = false;
    this.setMode('client');
    this.callbacks.onStatus?.('connecting');

    const joinMsg: ClientMessage = {
      type: 'room:join',
      roomCode: clean,
      player: {
        name: snap.name,
        classId: snap.classId,
        zone: snap.zone,
        x: snap.x,
        y: snap.y,
        z: snap.z,
        yaw: snap.yaw,
        hp: snap.hp,
        maxHp: snap.maxHp,
      },
    };

    // Guard timeout if host is offline / unreachable
    this.clientTimeoutTimer = window.setTimeout(() => {
      if (this.disposed || this.sessionSeq !== seq || this.clientHandshakeDone) return;
      this.setMode('solo');
      this.callbacks.onStatus?.('offline');
      this.callbacks.onError?.(
        `Could not reach host for room ${clean}. Ask them to keep the game open or tap "Host Room ${clean}".`
      );
    }, 6500);

    // 1. Try same-browser BroadcastChannel first
    const bc = this.openBroadcastChannel(clean);
    this.bc = bc;
    if (bc) {
      bc.onmessage = (ev) => {
        if (this.disposed || this.sessionSeq !== seq || this.mode !== 'client') return;
        const env = ev.data as BcEnvelope | undefined;
        if (!env || env.dir !== 'h2c') return;
        if (env.targetId !== null && env.targetId !== this.localPlayerId) return;
        if (env.excludeId && env.excludeId === this.localPlayerId) return;
        this.handleServerMessage(env.msg);
      };
      try {
        const env: BcEnvelope = { dir: 'c2h', fromId: this.localPlayerId, msg: joinMsg };
        bc.postMessage(env);
      } catch {
        // ignore
      }
    }

    // 2. Connect via WebRTC PeerJS to the room host peer (`ormk1-<ROOMCODE>`)
    try {
      const peer = new Peer({
        debug: 0,
        config: { iceServers: RTC_ICE_SERVERS },
      });
      this.peer = peer;

      peer.on('open', () => {
        if (this.disposed || this.sessionSeq !== seq || this.clientHandshakeDone) return;
        const conn = peer.connect(`${ROOM_PEER_PREFIX}${clean}`, { reliable: true });
        this.clientConn = conn;

        conn.on('open', () => {
          if (this.disposed || this.sessionSeq !== seq) {
            try {
              conn.close();
            } catch {
              // ignore
            }
            return;
          }
          this.callbacks.onStatus?.('connected');
          try {
            conn.send(joinMsg);
            if (snap.companion) {
              conn.send({ type: 'player:update', state: { companion: snap.companion } } satisfies ClientMessage);
            }
          } catch {
            // ignore
          }
        });

        conn.on('data', (raw) => {
          if (this.disposed || this.sessionSeq !== seq) return;
          const msg = (typeof raw === 'string' ? JSON.parse(raw) : raw) as ServerMessage;
          this.handleServerMessage(msg);
        });

        conn.on('close', () => {
          if (this.disposed || this.sessionSeq !== seq) return;
          if (this.clientConn === conn) {
            this.clientConn = null;
            this.setMode('solo');
            this.callbacks.onStatus?.('offline');
            this.callbacks.onError?.(`Host for room ${clean} disconnected.`);
          }
        });

        conn.on('error', () => {
          if (this.disposed || this.sessionSeq !== seq) return;
          this.callbacks.onStatus?.('reconnecting');
        });
      });

      peer.on('error', (err) => {
        if (this.disposed || this.sessionSeq !== seq || this.clientHandshakeDone) return;
        const errType = (err as { type?: string }).type;
        if (errType === 'peer-unavailable') {
          if (this.clientTimeoutTimer !== null) {
            window.clearTimeout(this.clientTimeoutTimer);
            this.clientTimeoutTimer = null;
          }
          this.setMode('solo');
          this.callbacks.onStatus?.('offline');
          this.callbacks.onError?.(
            `No active host found for room ${clean}. Ask your friend to open the game first, or tap Host Room.`
          );
        }
      });
    } catch {
      // Rely on BroadcastChannel / timeout fallback
    }
  }

  private sendRaw(msg: ClientMessage) {
    if (this.disposed || !this.currentRoomCode) return;
    if (this.mode === 'host') {
      if (this.localPlayerId) {
        this.routeHostMsg(this.localPlayerId, msg);
      }
      return;
    }
    if (this.clientConn && this.clientConn.open) {
      try {
        this.clientConn.send(msg);
        return;
      } catch {
        // fall through to BroadcastChannel if available
      }
    }
    if (this.bc && this.localPlayerId) {
      try {
        const env: BcEnvelope = { dir: 'c2h', fromId: this.localPlayerId, msg };
        this.bc.postMessage(env);
      } catch {
        // ignore
      }
    }
  }

  public sendUpdate(snap: LocalSyncSnapshot, force = false) {
    this.lastJoinSnapshot = { ...snap };
    if (!this.currentRoomCode || !this.isConnected()) return;

    const now = performance.now();
    const companionKey = snap.companion ? `${snap.companion.type}:${snap.companion.colorId}` : 'none';
    const importantKey = `${snap.zone}|${snap.classId}|${snap.name}|${snap.gunDrawn ? 1 : 0}|${Math.round(snap.hp)}/${Math.round(snap.maxHp)}|${companionKey}`;
    const poseKey = `${snap.x.toFixed(2)},${snap.y.toFixed(2)},${snap.z.toFixed(2)},${snap.yaw.toFixed(2)},${snap.moving ? 1 : 0},${snap.sprinting ? 1 : 0}`;
    const importantChanged = importantKey !== this.lastSentKey.split('#')[0];

    const minInterval = 60;
    if (!force && !importantChanged && now - this.lastSentAt < minInterval) return;
    const fullKey = `${importantKey}#${poseKey}`;
    if (!force && fullKey === this.lastSentKey && now - this.lastSentAt < 1000) return;

    this.lastSentAt = now;
    this.lastSentKey = fullKey;
    this.sendRaw({
      type: 'player:update',
      state: {
        name: snap.name,
        classId: snap.classId,
        zone: snap.zone,
        x: Number(snap.x.toFixed(3)),
        y: Number(snap.y.toFixed(3)),
        z: Number(snap.z.toFixed(3)),
        yaw: Number(snap.yaw.toFixed(3)),
        moving: snap.moving,
        sprinting: snap.sprinting,
        gunDrawn: snap.gunDrawn,
        hp: Math.round(snap.hp),
        maxHp: Math.round(snap.maxHp),
        companion: snap.companion ?? null,
      },
    });
  }

  public sendShot(zone: SyncZoneId, origin: [number, number, number], dir: [number, number, number], colorHex: number) {
    this.sendRaw({
      type: 'player:shot',
      zone,
      origin,
      dir,
      colorHex,
    });
  }

  public isConnected(): boolean {
    if (!this.currentRoomCode) return false;
    if (this.mode === 'host') return Boolean(this.hostRegistry && this.localPlayerId);
    if (this.mode === 'client') return this.clientHandshakeDone;
    return false;
  }

  public claimSeat(seatId: string): boolean {
    if (!this.isConnected()) return false;
    this.sendRaw({ type: 'seat:claim', seatId });
    return true;
  }

  public releaseSeat() {
    if (!this.isConnected()) return;
    this.sendRaw({ type: 'seat:release' });
  }

  public placeRaceBet(racerId: string, amount: number): boolean {
    if (!this.isConnected()) return false;
    this.sendRaw({ type: 'race:bet', racerId, amount });
    return true;
  }

  public startRace(): boolean {
    if (!this.isConnected()) return false;
    this.sendRaw({ type: 'race:start' });
    return true;
  }

  public inviteToParty(targetId: string) {
    if (!this.isConnected()) return;
    this.sendRaw({ type: 'party:invite', targetId });
  }

  public respondPartyInvite(fromId: string, accept: boolean) {
    if (!this.isConnected()) return;
    this.sendRaw({ type: 'party:respond', fromId, accept });
  }

  public leaveParty() {
    if (!this.isConnected()) return;
    this.sendRaw({ type: 'party:leave' });
  }

  public sendPartyMissionProgress(questKey: PartyQuestKey, stage: number, rewardCredits = 0) {
    if (!this.isConnected()) return;
    this.sendRaw({ type: 'party:missionProgress', questKey, stage, rewardCredits });
  }

  public leaveRoom() {
    this.teardownTransport(true);
    this.currentRoomCode = '';
    this.setMode('solo');
    this.callbacks.onStatus?.('offline');
  }

  public dispose() {
    this.disposed = true;
    this.teardownTransport(true);
  }
}
