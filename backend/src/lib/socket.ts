import { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env, getOrigin } from '../config/env';

let io: SocketIOServer | null = null;

export function initSocket(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: getOrigin(env.FRONTEND_URL),
      credentials: true,
    },
  });

  io.use((socket, next) => {
    try {
      const rawCookie = socket.handshake.headers.cookie || '';
      const cookies = parseCookieHeader(rawCookie);
      const token = cookies[env.COOKIE_NAME];
      if (!token) {
        return next(new Error('Unauthorized'));
      }
      const payload = jwt.verify(token, env.JWT_SECRET) as {
        adminId: string;
        businessId: string;
        role: string;
      };
      socket.data.adminId = payload.adminId;
      socket.data.businessId = payload.businessId;
      socket.data.role = payload.role;
      return next();
    } catch {
      return next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const businessId = socket.data.businessId as string;
    if (businessId) {
      socket.join(`business:${businessId}`);
    }
    socket.on('subscribe:campaign', (campaignId: string) => {
      if (typeof campaignId === 'string' && campaignId.length > 0) {
        socket.join(`campaign:${campaignId}`);
      }
    });
    socket.on('unsubscribe:campaign', (campaignId: string) => {
      if (typeof campaignId === 'string' && campaignId.length > 0) {
        socket.leave(`campaign:${campaignId}`);
      }
    });
  });

  return io;
}

function parseCookieHeader(header: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    out[key] = val;
  }
  return out;
}

export function getSocket(): SocketIOServer | null {
  return io;
}

export function emitBusinessEvent(businessId: string, event: string, payload: unknown): void {
  if (!io) return;
  io.to(`business:${businessId}`).emit(event, payload);
}

export function emitCampaignEvent(
  businessId: string,
  campaignId: string,
  event: string,
  payload: unknown,
): void {
  if (!io) return;
  io.to(`business:${businessId}`).emit(event, payload);
  io.to(`campaign:${campaignId}`).emit(event, payload);
}
