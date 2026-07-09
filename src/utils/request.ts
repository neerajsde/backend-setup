import type { Request } from "express";
import { UAParser } from "ua-parser-js";

export const getClientIp = (req: Request): string => {
  let ip =
    (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() ||
    (req.headers["x-real-ip"] as string) ||
    req.ip ||
    req.socket.remoteAddress ||
    "";

  if (!ip) return "unknown";

  // Convert IPv6 localhost
  if (ip === "::1") return "127.0.0.1";

  // Convert IPv6-mapped IPv4 (::ffff:127.0.0.1)
  if (ip.startsWith("::ffff:")) {
    ip = ip.replace("::ffff:", "");
  }

  return ip;
};

export const getDeviceInfo = (req: Request) => {
  const parser = new UAParser(req.headers["user-agent"] as string);
  const result = parser.getResult();

  return {
    deviceName: result.device.model || result.device.type || "Desktop",
    deviceType: result.device.type || "desktop",
    os: `${result.os.name ?? "Unknown"} ${result.os.version ?? ""}`,
    browser: `${result.browser.name ?? "Unknown"} ${result.browser.version ?? ""
      }`,
    userAgent: req.headers["user-agent"] as string,
    ip: getClientIp(req),
  };
};