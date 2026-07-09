import { createLogger, format, transports } from 'winston';
import fs from 'node:fs';
import path from 'path';
import { EventEmitter } from 'events';
import { ENV } from '../config/env.js';

import DailyRotateFile from 'winston-daily-rotate-file';

export const logEmitter = new EventEmitter();

// Ensure logs directory exists
const logDir = 'logs';
if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir);
}

const logger = createLogger({
  level: 'info',
  format: format.combine(
    format.timestamp(),
    format.errors({ stack: true }),
    format.json()
  ),
  transports: [
    new DailyRotateFile({
      filename: path.join(logDir, 'error-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      maxFiles: '7d', // Automatically remove logs older than 7 days
      level: 'error'
    }),
    new DailyRotateFile({
      filename: path.join(logDir, 'combined-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      maxFiles: '7d' // Automatically remove logs older than 7 days
    }),
  ],
});

// Create a custom transport for Socket.IO broadcasting
import Transport from 'winston-transport';
class SocketTransport extends Transport {
  constructor(opts?: any) {
    super(opts);
  }
  log(info: any, callback: () => void) {
    setImmediate(() => {
      // Strip non-serializable Symbol keys from the Winston info object
      const clean: Record<string, any> = {};
      for (const key of Object.keys(info)) {
        if (key !== 'splat') {
          clean[key] = info[key];
        }
      }
      logEmitter.emit('log', clean);
    });
    callback();
  }
}
logger.add(new SocketTransport());

// In development, log to console
if (ENV.NODE_ENV !== 'production') {
  logger.add(
    new transports.Console({
      format: format.combine(
        format.colorize(),
        format.simple()
      ),
    })
  );
}

// Mining-specific logger
export const miningLogger = createLogger({
  level: 'info',
  format: format.combine(
    format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    format.errors({ stack: true }),
    format.printf(({ timestamp, level, message, ...meta }) => {
      let logMessage = `[${timestamp}] ${level.toUpperCase()}: ${message}`;
      if (Object.keys(meta).length > 0) {
        logMessage += ` ${JSON.stringify(meta)}`;
      }
      return logMessage;
    })
  ),
  transports: [
    new DailyRotateFile({
      filename: path.join(logDir, 'error-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      maxFiles: '7d',
      level: 'error'
    }),
  ],
});

// In development, also log mining to console
if (ENV.NODE_ENV !== 'production') {
  miningLogger.add(
    new transports.Console({
      format: format.combine(
        format.colorize(),
        format.printf(({ timestamp, level, message, ...meta }) => {
          let logMessage = `[${timestamp}] ${level}: ${message}`;
          if (Object.keys(meta).length > 0) {
            logMessage += ` ${JSON.stringify(meta)}`;
          }
          return logMessage;
        })
      ),
    })
  );
}

export default logger;
