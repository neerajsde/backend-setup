import swaggerJSDoc from "swagger-jsdoc";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ENV } from "./env.js";

// Resolve paths relative to this file's location so they work in both
// development (tsx running from src/) and production (node running from dist/)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const srcDir = path.resolve(__dirname, "..");

const swaggerOptions = {
  definition: {
    openapi: "3.0.0",
    info: {
      title: "Last Min Delivery API",
      version: "1.0.0",
      description: "Complete REST API documentation for Last Min Delivery - An on-demand last-minute delivery platform.",
      contact: {
        name: "Last Min Delivery Team",
        url: "https://lastmindelivery.com",
      },
    },
    servers: [
      {
        url: "/",
        description: "Current Server",
      },
      ...(ENV.BACKEND_URL ? [{
        url: ENV.BACKEND_URL,
        description: `Production (${ENV.NODE_ENV})`,
      }] : []),
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
          description: "JWT token obtained after successful login",
        },
      },
      schemas: {
        Error: {
          type: "object",
          properties: {
            error: {
              type: "string",
            },
            message: {
              type: "string",
            },
            statusCode: {
              type: "number",
            },
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  },
  apis: [
    path.join(srcDir, "routes", "**", "*.{ts,js}"),
    path.join(srcDir, "modules", "**", "*.{ts,js}"),
  ],
};

export const swaggerSpec = swaggerJSDoc(swaggerOptions);
