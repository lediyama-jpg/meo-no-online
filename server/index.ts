import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Server } from 'socket.io';
import { RoomManager, RoomManagerOptions } from './RoomManager';
import { ClientToServerEvents, ServerToClientEvents } from './protocol';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

export function createGameServer(options?: RoomManagerOptions) {
  const distDir = path.resolve(process.cwd(), 'dist');
  const hasBuiltDist = fs.existsSync(path.join(distDir, 'index.html'));

  let manager: RoomManager;

  const httpServer = http.createServer((req, res) => {
    const reqUrl = req.url ?? '/';
    const pathname = reqUrl.split('?')[0];

    if (pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          ok: true,
          rooms: manager ? manager.getRoomCount() : 0,
        })
      );
      return;
    }

    if (hasBuiltDist && (req.method === 'GET' || req.method === 'HEAD')) {
      const safeRel = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
      const candidate = path.join(distDir, safeRel === '/' ? 'index.html' : safeRel);
      const filePath =
        candidate.startsWith(distDir) &&
        fs.existsSync(candidate) &&
        fs.statSync(candidate).isFile()
          ? candidate
          : path.join(distDir, 'index.html');

      const ext = path.extname(filePath).toLowerCase();
      const relServed = path.relative(distDir, filePath).replace(/\\/g, '/');
      const cacheControl =
        ext === '.html'
          ? 'no-cache'
          : relServed.startsWith('assets/')
            ? 'public, max-age=31536000, immutable'
            : relServed.startsWith('cards/') || relServed.startsWith('avatars/')
              ? 'public, max-age=86400'
              : 'public, max-age=3600';

      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
        'Cache-Control': cacheControl,
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      fs.createReadStream(filePath).pipe(res);
      return;
    }

    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(
      JSON.stringify({
        service: 'meo-no-online-server',
        status: 'running',
      })
    );
  });

  const corsOrigin = process.env.CORS_ORIGIN || true;
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: {
      origin: corsOrigin,
      methods: ['GET', 'POST'],
    },
  });

  manager = new RoomManager(
    (socketId, payload) => {
      io.to(socketId).emit('room:state', payload);
    },
    {
      ...options,
      onSocketClosed: (socketId, reason) => {
        io.to(socketId).emit('room:closed', { reason });
        options?.onSocketClosed?.(socketId, reason);
      },
    },
    (socketId, hoverPayload) => {
      io.to(socketId).emit('room:steal_hover', hoverPayload);
    }
  );

  io.on('connection', (socket) => {
    socket.on('room:create', (payload, ack) => {
      const res = manager.createRoom(socket.id, payload?.name ?? '', payload?.avatar ?? '');
      ack?.(res);
    });

    socket.on('room:join', (payload, ack) => {
      const res = manager.joinRoom(
        socket.id,
        payload?.roomCode ?? '',
        payload?.name ?? '',
        payload?.avatar ?? ''
      );
      ack?.(res);
    });

    socket.on('room:reconnect', (payload, ack) => {
      const res = manager.reconnectPlayer(
        socket.id,
        payload?.roomCode ?? '',
        payload?.playerId ?? '',
        payload?.reconnectToken ?? ''
      );
      ack?.(res);
    });

    socket.on('room:leave', (ack) => {
      const res = manager.leaveRoom(socket.id);
      ack?.(res);
    });

    socket.on('room:action', (payload, ack) => {
      const res = manager.handleClientAction(socket.id, payload);
      if (!res.ok && res.error) {
        socket.emit('room:error', { message: res.error });
      }
      ack?.(res);
    });

    socket.on('room:steal_hover', (payload) => {
      manager.handleStealHover(socket.id, payload?.cardIndex ?? null);
    });

    socket.on('disconnect', () => {
      manager.handleDisconnect(socket.id);
    });
  });

  return {
    httpServer,
    io,
    manager,
    close: () =>
      new Promise<void>((resolve) => {
        manager.dispose();
        io.close(() => {
          resolve();
        });
      }),
  };
}

const isMainModule =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainModule) {
  const port = Number(process.env.PORT) || 3001;
  const server = createGameServer();
  server.httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Mèo Nổ Online server listening on http://0.0.0.0:${port}`);
  });
}
