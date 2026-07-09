import jwt from "jsonwebtoken";
import type { Request, Response, NextFunction } from "express";
import type { JwtPayload as JwtLibPayload } from "jsonwebtoken";

import type { JwtPayload } from "../types/jwt.types.js";
import type { AuthSession } from "../types/auth.types.js";

import { ENV } from "../config/env.js";
import { asyncHandler } from "../utils/async-handler.js";
import { ApiError } from "../utils/api-error.js";
import { REDIS_KEYS, redisClient } from "../config/redis.config.js";
import { prisma } from "../lib/prisma.js";
import { getClientIp } from "../utils/request.js";

declare global {
    namespace Express {
        interface Request {
            session?: AuthSession;
        }
    }
}

/** Require the user to be authenticated. */
export const verifyUser = asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
    /* ── Token extraction ── */
    const authHeader = req.headers.authorization;
    let token: string | undefined;

    if (authHeader?.startsWith("Bearer ")) {
        token = authHeader.slice(7).trim();
    } else if (req.cookies?.token) {
        token = String(req.cookies.token).trim();
    }

    if (!token) throw new ApiError(401, "Unauthorized");

    /* ── Blacklist check ── */
    if (await redisClient.get(REDIS_KEYS.blacklistToken(token))) {
        throw new ApiError(401, "Token revoked");
    }

    /* ── JWT verify ── */
    let decoded: JwtPayload;
    try {
        decoded = jwt.verify(token, ENV.JWT_ACCESS_SECRET) as JwtPayload & JwtLibPayload;
    } catch (err: any) {
        throw new ApiError(401, err instanceof jwt.TokenExpiredError ? "Token expired" : "Invalid token");
    }

    if (!decoded?.sessionId || decoded.role !== "user") {
        throw new ApiError(401, "Invalid token payload");
    }

    /* ── Fetch & validate session ── */
    const sessionDb = await prisma.userSession.findUnique({
        where: { id: decoded.sessionId },
        select: {
            id: true,
            userId: true,
            deviceName: true,
            deviceType: true,
            os: true,
            browser: true,
            ip: true,
            revokedAt: true,
            expiresAt: true,
        },
    });

    if (!sessionDb || sessionDb.revokedAt || sessionDb.expiresAt < new Date()) {
        throw new ApiError(401, "Session expired");
    }

    /* ── IP check ── */
    const ip = getClientIp(req);
    if (!ip || sessionDb.ip !== ip) {
        throw new ApiError(401, "Session validation failed. Please login again.");
    }

    /* ── Attach session ── */
    req.session = {
        id: sessionDb.id,
        userId: sessionDb.userId,
        deviceName: sessionDb.deviceName,
        deviceType: sessionDb.deviceType,
        os: sessionDb.os,
        browser: sessionDb.browser,
        ipAddress: sessionDb.ip,
        role: "user",
        token,
    };

    next();
});

/**
 * Tries to authenticate the request and populate `req.session`.
 * Never throws — silently skips if authentication fails.
 */
export const tryAuthenticate = asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
    try {
        const authHeader = req.headers.authorization;
        let token: string | undefined;

        if (authHeader?.startsWith("Bearer ")) {
            token = authHeader.slice(7).trim();
        } else if (req.cookies?.token) {
            token = String(req.cookies.token).trim();
        }

        if (!token) return next();

        if (await redisClient.get(REDIS_KEYS.blacklistToken(token))) return next();

        let decoded: any;
        try {
            decoded = jwt.verify(token, ENV.JWT_ACCESS_SECRET);
        } catch {
            return next();
        }

        if (!decoded?.sessionId || decoded.role !== "user") return next();

        const sessionDb = await prisma.userSession.findUnique({
            where: { id: decoded.sessionId },
        });

        if (!sessionDb || sessionDb.revokedAt || sessionDb.expiresAt < new Date()) return next();

        req.session = {
            id: sessionDb.id,
            userId: sessionDb.userId,
            deviceName: sessionDb.deviceName,
            deviceType: sessionDb.deviceType,
            os: sessionDb.os,
            browser: sessionDb.browser,
            ipAddress: sessionDb.ip,
            role: "user",
            token,
        };
    } catch {
        // Silently fail
    }

    next();
});
