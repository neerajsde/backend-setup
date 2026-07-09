import express from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import compression from "compression";
import rateLimit from "express-rate-limit";
import cors from "cors";
import logger from "./middlewares/logger.js";
import swaggerUi from "swagger-ui-express";
import { ENV } from "./config/env.js";
import { swaggerSpec } from "./config/swagger.js";
import apiRoutes from "./routes/api.routes.js";
import { errorMiddleware } from "./middlewares/error.middleware.js";
import { getHealthStats } from "./utils/health.js";
import { getClientIp, getDeviceInfo } from "./utils/request.js";
import "./workers/index.js";

const app = express();

app.use(helmet());
app.use(logger);
app.use(express.json());
app.use(cookieParser());
app.use(cors({
  origin: ENV.ALLOWED_ORIGINS.split(","),
  methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: true,
}));

// Global rate limiting
const globalRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000, // limit each IP to 1000 requests per windowMs
  message: {
    error: 'Too many requests from this IP, please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// In production behind reverse proxy (Nginx, ALB, Cloudflare, etc.),
// trust proxy headers so req.ip returns the real client IP.
app.set("trust proxy", ENV.NODE_ENV === "production" ? true : "127.0.0.1");
app.use(globalRateLimit);

app.use(compression());

// Swagger documentation
app.use("/docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// Root info route
app.get("/", (req, res) => {
    const device = getDeviceInfo(req);
    const ip = getClientIp(req);

    res.status(200).json({
        success: true,
        api: { name: "Last Min Delivery Backend API", version: ENV.API_VERSION, status: "running" },
        client: { ip, device },
        navigation: { documentation: "/docs", health_check: "/health" },
        message: "🚀 Welcome to the Last Min Delivery Backend API",
        timestamp: new Date().toLocaleString("en-IN"),
    });
});

// Health check route
app.get("/health", async (_req, res) => {
    const stats = await getHealthStats();
    res.status(stats.status === "ok" ? 200 : 503).json(stats);
});

app.use("/api/v1", apiRoutes);
app.use(errorMiddleware);

export default app;