import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import {
  RoomRegistry,
  SERVER_HOST_ID,
  type ClientMessage,
  type ServerMessage,
} from './src/game/multiplayerProtocol.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json());

  // Allow CORS on API endpoints so shared previews & iframes never fail preflight
  app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  const registry = new RoomRegistry();
  const socketsByPlayer = new Map<string, WebSocket>();
  const httpClients = new Map<string, { queue: ServerMessage[]; lastPollAt: number }>();

  const deliverToPlayer = (playerId: string, msg: ServerMessage) => {
    const ws = socketsByPlayer.get(playerId);
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
      return;
    }
    const hc = httpClients.get(playerId);
    if (hc) {
      // Replace older queued race:sync so HTTP polling clients always receive only the freshest race frame
      if (msg.type === 'race:sync') {
        const idx = hc.queue.findIndex((queued) => queued.type === 'race:sync');
        if (idx !== -1) {
          hc.queue[idx] = msg;
          return;
        }
      }
      if (hc.queue.length >= 100) hc.queue.shift();
      hc.queue.push(msg);
    }
  };

  const broadcastToRoom = (roomCode: string, msg: ServerMessage, excludePlayerId?: string) => {
    const players = registry.getRoomPlayers(roomCode);
    for (const p of players) {
      if (excludePlayerId && p.id === excludePlayerId) continue;
      deliverToPlayer(p.id, msg);
    }
  };

  const handleDisconnect = (playerId: string) => {
    socketsByPlayer.delete(playerId);
    httpClients.delete(playerId);
    const left = registry.leaveRoom(playerId);
    if (left) {
      left.partyUpdates?.updatedPlayers.forEach((p) => {
        broadcastToRoom(left.roomCode, { type: 'player:updated', roomCode: left.roomCode, player: p });
      });
      broadcastToRoom(left.roomCode, {
        type: 'player:left',
        roomCode: left.roomCode,
        playerId,
        hostId: left.hostId,
      });
    }
  };

  const handleClientMessage = (playerId: string, msg: ClientMessage) => {
    if (!msg || typeof msg !== 'object' || !('type' in msg)) return;

    if (msg.type === 'ping') {
      deliverToPlayer(playerId, {
        type: 'pong',
        ts: typeof msg.ts === 'number' ? msg.ts : Date.now(),
      });
      return;
    }

    if (msg.type === 'room:join') {
      const result = registry.joinRoom(playerId, msg.roomCode, {
        name: msg.player?.name,
        classId: msg.player?.classId,
        zone: msg.player?.zone,
        x: msg.player?.x,
        y: msg.player?.y,
        z: msg.player?.z,
        yaw: msg.player?.yaw,
        hp: msg.player?.hp,
        maxHp: msg.player?.maxHp,
      });
      if (!result.ok) {
        deliverToPlayer(playerId, { type: 'room:error', message: result.message });
        return;
      }
      if (result.leftRoom) {
        broadcastToRoom(result.leftRoom.roomCode, {
          type: 'player:left',
          roomCode: result.leftRoom.roomCode,
          playerId,
          hostId: result.leftRoom.hostId,
        });
      }
      deliverToPlayer(playerId, {
        type: 'room:init',
        roomCode: result.roomCode,
        selfId: playerId,
        players: result.snapshot,
        hostId: result.hostId,
        dayTime: result.dayTime,
        raceSnapshot: result.raceSnapshot,
      });
      broadcastToRoom(
        result.roomCode,
        {
          type: 'player:joined',
          roomCode: result.roomCode,
          player: result.player,
        },
        playerId
      );
      return;
    }

    if (msg.type === 'player:update') {
      const updated = registry.updatePlayer(playerId, msg.state ?? {});
      if (!updated) return;
      broadcastToRoom(
        updated.roomCode,
        {
          type: 'player:updated',
          roomCode: updated.roomCode,
          player: updated.player,
        },
        playerId
      );
      return;
    }

    if (msg.type === 'seat:claim') {
      const res = registry.claimSeat(playerId, msg.seatId);
      if (!res.ok) {
        deliverToPlayer(playerId, { type: 'seat:result', ok: false, seatId: res.seatId, message: res.message });
        return;
      }
      deliverToPlayer(playerId, { type: 'seat:result', ok: true, seatId: res.seatId, seatSlot: res.seatSlot });
      broadcastToRoom(res.roomCode, {
        type: 'player:updated',
        roomCode: res.roomCode,
        player: res.player,
      });
      return;
    }

    if (msg.type === 'seat:release') {
      const rel = registry.releaseSeat(playerId);
      if (rel) {
        broadcastToRoom(rel.roomCode, {
          type: 'player:updated',
          roomCode: rel.roomCode,
          player: rel.player,
        });
      }
      return;
    }

    if (msg.type === 'party:invite') {
      const inv = registry.inviteToParty(playerId, msg.targetId);
      if (!inv.ok) {
        deliverToPlayer(playerId, { type: 'party:error', message: inv.message });
        return;
      }
      deliverToPlayer(inv.targetId, {
        type: 'party:invited',
        fromId: inv.fromId,
        fromName: inv.fromName,
      });
      return;
    }

    if (msg.type === 'party:respond') {
      const res = registry.respondPartyInvite(playerId, msg.fromId, Boolean(msg.accept));
      if (!res.ok) {
        deliverToPlayer(playerId, { type: 'party:error', message: res.message });
        return;
      }
      if (!res.accepted) {
        deliverToPlayer(msg.fromId, { type: 'party:error', message: 'Party invite declined.' });
        return;
      }
      res.updatedPlayers.forEach((p) => {
        broadcastToRoom(res.roomCode, { type: 'player:updated', roomCode: res.roomCode, player: p });
      });
      res.memberIds.forEach((mid) => {
        deliverToPlayer(mid, { type: 'party:updated', partyId: res.partyId, memberIds: res.memberIds });
      });
      return;
    }

    if (msg.type === 'party:leave') {
      const left = registry.leaveParty(playerId);
      if (!left) return;
      left.updatedPlayers.forEach((p) => {
        broadcastToRoom(left.roomCode, { type: 'player:updated', roomCode: left.roomCode, player: p });
      });
      deliverToPlayer(playerId, { type: 'party:updated', partyId: null, memberIds: [] });
      left.remainingMemberIds.forEach((mid) => {
        deliverToPlayer(mid, {
          type: 'party:updated',
          partyId: left.oldPartyId,
          memberIds: left.remainingMemberIds,
        });
      });
      return;
    }

    if (msg.type === 'party:missionProgress') {
      const credit = registry.getPartyCreditTargets(
        playerId,
        msg.questKey,
        msg.stage,
        msg.rewardCredits
      );
      if (!credit) return;
      credit.targetIds.forEach((tid) => {
        deliverToPlayer(tid, {
          type: 'party:missionCredit',
          questKey: credit.questKey,
          stage: credit.stage,
          byName: credit.byName,
          rewardCredits: credit.rewardCredits,
        });
      });
      return;
    }

    if (msg.type === 'player:shot') {
      const shot = registry.recordShot(playerId, msg.zone, msg.origin, msg.dir, msg.colorHex);
      if (!shot) return;
      broadcastToRoom(
        shot.roomCode,
        {
          type: 'player:shot',
          roomCode: shot.roomCode,
          shot: shot.shot,
        },
        playerId
      );
      return;
    }

    if (msg.type === 'race:bet') {
      const res = registry.placeRaceBet(playerId, msg.racerId, msg.amount);
      if (!res.ok) {
        deliverToPlayer(playerId, { type: 'race:betResult', ok: false, message: res.message });
        return;
      }
      deliverToPlayer(playerId, { type: 'race:betResult', ok: true, bet: res.bet });
      return;
    }

    if (msg.type === 'race:start') {
      const started = registry.startRace(playerId);
      if (started && started.ok) {
        broadcastToRoom(started.roomCode, {
          type: 'race:sync',
          roomCode: started.roomCode,
          snapshot: started.snapshot,
        });
      }
      return;
    }

    if (msg.type === 'room:leave') {
      const left = registry.leaveRoom(playerId);
      if (left) {
        left.partyUpdates?.updatedPlayers.forEach((p) => {
          broadcastToRoom(left.roomCode, { type: 'player:updated', roomCode: left.roomCode, player: p });
        });
        broadcastToRoom(left.roomCode, {
          type: 'player:left',
          roomCode: left.roomCode,
          playerId,
          hostId: left.hostId,
        });
      }
    }
  };

  // Authoritative Server Host loop: drives Tatooine clock, Mos Espa podraces & bet settlements independently of any browser
  const raceTickTimer = setInterval(() => {
    const roomUpdates = registry.stepRooms(0.1);
    for (const upd of roomUpdates) {
      broadcastToRoom(upd.roomCode, {
        type: 'race:sync',
        roomCode: upd.roomCode,
        snapshot: upd.snapshot,
      });
      for (const settlement of upd.settlements) {
        deliverToPlayer(settlement.playerId, {
          type: 'race:betSettled',
          settlement,
        });
      }
    }
  }, 100);
  raceTickTimer.unref?.();

  // Prune stale HTTP-polling players & expired empty rooms
  const pruneTimer = setInterval(() => {
    const now = Date.now();
    const cutoff = now - 16000;
    httpClients.forEach((hc, pid) => {
      if (hc.lastPollAt < cutoff) {
        handleDisconnect(pid);
      }
    });
    registry.pruneExpiredRooms(now);
  }, 5000);
  pruneTimer.unref?.();

  // Health & room lookup endpoints
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, serverHosted: true, hostId: SERVER_HOST_ID, rooms: registry.getRoomCount() });
  });

  app.get('/api/rooms/:code', (req, res) => {
    res.json(registry.getRoomInfo(String(req.params.code || '')));
  });

  // HTTP Polling Fallback Multiplayer Endpoints (resilient when WS upgrades fail on proxies)
  app.post('/api/mp/join', (req, res) => {
    const body = req.body ?? {};
    const existingId = typeof body.playerId === 'string' && body.playerId.length >= 6 && body.playerId.length <= 24
      ? body.playerId
      : crypto.randomUUID().slice(0, 12);
    if (!httpClients.has(existingId)) {
      httpClients.set(existingId, { queue: [], lastPollAt: Date.now() });
    } else {
      const hc = httpClients.get(existingId)!;
      hc.lastPollAt = Date.now();
    }
    handleClientMessage(existingId, {
      type: 'room:join',
      roomCode: String(body.roomCode || ''),
      player: body.player,
    });
    const hc = httpClients.get(existingId);
    const events = hc ? hc.queue.splice(0, hc.queue.length) : [];
    res.json({ ok: true, playerId: existingId, events });
  });

  app.post('/api/mp/send', (req, res) => {
    const body = req.body ?? {};
    const pid = typeof body.playerId === 'string' ? body.playerId : '';
    const hc = httpClients.get(pid);
    if (!pid || !hc) {
      res.status(404).json({ ok: false, message: 'HTTP multiplayer session expired.' });
      return;
    }
    hc.lastPollAt = Date.now();
    if (body.msg && typeof body.msg === 'object') {
      handleClientMessage(pid, body.msg as ClientMessage);
    }
    const events = hc.queue.splice(0, hc.queue.length);
    res.json({ ok: true, events });
  });

  app.get('/api/mp/poll', (req, res) => {
    const pid = typeof req.query.playerId === 'string' ? req.query.playerId : '';
    const hc = httpClients.get(pid);
    if (!pid || !hc) {
      res.status(404).json({ ok: false, message: 'HTTP multiplayer session expired.' });
      return;
    }
    hc.lastPollAt = Date.now();
    const events = hc.queue.splice(0, hc.queue.length);
    res.json({ ok: true, events });
  });

  app.post('/api/mp/leave', (req, res) => {
    const pid = typeof req.body?.playerId === 'string' ? req.body.playerId : '';
    if (pid) handleDisconnect(pid);
    res.json({ ok: true });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws: WebSocket) => {
    const playerId = crypto.randomUUID().slice(0, 12);
    socketsByPlayer.set(playerId, ws);

    ws.on('message', (rawBuf) => {
      let msg: ClientMessage | null = null;
      try {
        msg = JSON.parse(rawBuf.toString()) as ClientMessage;
      } catch {
        deliverToPlayer(playerId, { type: 'room:error', message: 'Invalid JSON payload.' });
        return;
      }
      handleClientMessage(playerId, msg);
    });

    ws.on('close', () => {
      handleDisconnect(playerId);
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.use((_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[OuterRimServer] Listening on http://0.0.0.0:${PORT} (WebSocket /ws + HTTP /api/mp fallback)`);
  });
}

startServer().catch((err) => {
  console.error('[OuterRimServer] Fatal error:', err);
  process.exit(1);
});
