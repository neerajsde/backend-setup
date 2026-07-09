import { Server as HTTPServer } from "http";
import { Server, Socket } from "socket.io";
import { parseCookie } from "cookie";
import jwt from "jsonwebtoken";

import { ENV } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import { redisClient } from "../config/redis.config.js";
import { SOCKET_KEYS } from "../constants/redisKeys.js";
import logger, { logEmitter } from "../utils/logger.js";

/* ── Types ── */

interface JwtPayload {
  id: string;
  email?: string;
  socket_id?: string;
  sessionId: string;
}

interface SocketData {
  user: JwtPayload;
}

interface MessageData {
  conversationId: string;
  content: string;
}

// Typed socket: data shape is declared via the generic, no need to extend Socket
type AppSocket = Socket<any, any, any, SocketData>;

let ioInstance: Server | null = null;

/**
 * Get the Socket.IO server instance (for emitting from outside socket handlers)
 */
export const getIO = (): Server | null => ioInstance;

export const initSocket = (server: HTTPServer) => {
  const allowedOrigins = ENV.ALLOWED_ORIGINS
    ? ENV.ALLOWED_ORIGINS.split(",").map((o) => o.trim())
    : ["http://localhost:3000"];

  const io = new Server<any, any, any, SocketData>(server, {
    cors: {
      origin: allowedOrigins,
      methods: ["GET", "POST"],
      credentials: true,
    },
  });

  ioInstance = io;

  /* ── Auth middleware ── */
  io.use((socket: AppSocket, next) => {
    try {
      let token: string | undefined = socket.handshake.auth?.token;

      if (!token && socket.handshake.headers.cookie) {
        const cookies = parseCookie(socket.handshake.headers.cookie);
        token = cookies.token;
      }

      if (!token) return next(new Error("Unauthorized"));

      let decoded: JwtPayload | null = null;

      try {
        decoded = jwt.verify(token, ENV.JWT_ACCESS_SECRET) as JwtPayload;
      } catch {
        return next(new Error("Invalid Token"));
      }

      decoded.socket_id = socket.id;
      socket.data.user = decoded;

      next();
    } catch {
      next(new Error("Invalid Token"));
    }
  });

  /* ── Connection handler ── */
  io.on("connection", async (socket: AppSocket) => {
    logger.info(`User connected: ${socket.id}`);

    // Save presence — non-blocking
    saveConnection(socket).catch(() => { });

    /** JOIN CONVERSATION */
    socket.on("join_conversation", (conversationId: string) => {
      socket.join(conversationId);
      logger.info(`User ${socket.data.user?.id} joined conversation ${conversationId}`);
    });

    /** JOIN ANALYTICS DASHBOARD ROOM */
    socket.on("join_analytics", () => {
      socket.join("analytics_dashboard");
      logger.info(`User ${socket.data.user?.id} joined analytics dashboard room`);
    });

    socket.on("leave_analytics", () => {
      socket.leave("analytics_dashboard");
      logger.info(`User ${socket.data.user?.id} left analytics dashboard room`);
    });

    /** JOIN SERVER LOGS ROOM */
    socket.on("join_server_logs", () => {
      socket.join("server_logs");
      logger.info(`Session ${socket.data.user?.sessionId} joined server logs room`);
    });

    socket.on("leave_server_logs", () => {
      socket.leave("server_logs");
      logger.info(`Session ${socket.data.user?.sessionId} left server logs room`);
    });

    /** SEND MESSAGE */
    socket.on("send_message", async (data: MessageData) => {
      if (!socket.data.user) return;

      const message = {
        conversationId: data.conversationId,
        senderId: socket.data.user.id,
        content: data.content,
        createdAt: new Date(),
      };

      io.to(data.conversationId).emit("receive_message", message);
    });

    /** DISCONNECT */
    socket.on("disconnect", async () => {
      logger.info(`User disconnected: ${socket.id}`);
      await deleteConnection(socket);
    });
  });

  // Broadcast server logs over socket
  logEmitter.on("log", (logData) => {
    io.to("server_logs").emit("server_log", logData);
  });
};

/* ── Presence helpers ── */

async function getSessionOwner(
  sessionId: string,
  purpose: "save" | "delete",
): Promise<string | null> {
  const newPresence = purpose === "save" ? "online" : "offline";

  const userSession = await prisma.userSession.findUnique({
    where: { id: sessionId },
    select: {
      userId: true,
      user: { select: { presence: true } },
    },
  });

  if (userSession) {
    if (userSession.user.presence !== newPresence) {
      await prisma.user.update({
        where: { id: userSession.userId },
        data: { presence: newPresence },
      });
    }
    return userSession.userId;
  }

  return null;
}

async function saveConnection(socket: AppSocket): Promise<boolean> {
  const { sessionId, socket_id } = socket.data.user ?? {};
  if (!sessionId || !socket_id) return false;

  try {
    const ownerId = await getSessionOwner(sessionId, "save");
    if (!ownerId) return false;

    await redisClient.set(SOCKET_KEYS.saveSocketId(ownerId, sessionId), socket_id);
    return true;
  } catch (error) {
    logger.error(`Save connection error: ${error}`);
    return false;
  }
}

async function deleteConnection(socket: AppSocket): Promise<boolean> {
  const { sessionId } = socket.data.user ?? {};
  if (!sessionId) return false;

  try {
    const ownerId = await getSessionOwner(sessionId, "delete");
    if (!ownerId) return false;

    await redisClient.del(SOCKET_KEYS.saveSocketId(ownerId, sessionId));
    return true;
  } catch (error) {
    logger.error(`Delete connection error: ${error}`);
    return false;
  }
}
