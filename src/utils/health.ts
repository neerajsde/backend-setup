import { prisma } from "../lib/prisma.js";
import { redisClient } from "../config/redis.config.js";
import { ENV } from "../config/env.js";

export const getHealthStats = async () => {
    const uptime = process.uptime();
    const memoryUsage = process.memoryUsage();

    // Helper: race a promise against a timeout
    const withTimeout = <T>(promise: Promise<T>, ms: number): Promise<T> =>
        Promise.race([
            promise,
            new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms)),
        ]);

    // Check database connectivity (3s timeout)
    let dbStatus: { status: string; latency?: string; error?: string } = { status: "disconnected" };
    try {
        const dbStart = Date.now();
        await withTimeout(prisma.$queryRaw`SELECT 1`, 3000);
        dbStatus = { status: "connected", latency: `${Date.now() - dbStart}ms` };
    } catch (err) {
        dbStatus = { status: "disconnected", error: err instanceof Error ? err.message : "unknown" };
    }

    // Check Redis connectivity (3s timeout)
    let redisStatus: { status: string; latency?: string; error?: string } = { status: "disconnected" };
    try {
        const redisStart = Date.now();
        await withTimeout(redisClient.ping(), 3000);
        redisStatus = { status: "connected", latency: `${Date.now() - redisStart}ms` };
    } catch (err) {
        redisStatus = { status: "disconnected", error: err instanceof Error ? err.message : "unknown" };
    }

    const allHealthy = dbStatus.status === "connected" && redisStatus.status === "connected";

    return {
        status: allHealthy ? "ok" : "degraded",
        service: "Last Min Delivery Backend API",
        version: ENV.API_VERSION,
        uptime: `${Math.floor(uptime)} seconds`,
        timestamp: new Date().toISOString(),
        server: {
            memory: {
                rss: memoryUsage.rss,
                heapTotal: memoryUsage.heapTotal,
                heapUsed: memoryUsage.heapUsed
            },
            node_version: process.version
        },
        database: dbStatus,
        redis: redisStatus,
    };
};
