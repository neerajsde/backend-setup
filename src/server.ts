import http from "http";
import os from "os";
import chalk from "chalk";
import app from "./app.js";
import { ENV } from "./config/env.js";
import { connectRedis } from "./config/redis.config.js";
import { initSocket } from "./socket/socket.server.js";

/* ── HTTP server ── */
const server = http.createServer(app);
initSocket(server);

/* ── Start listening ── */
const port = ENV.PORT;
const host = ENV.HOST || "127.0.0.1";

server.listen(port, host, () => {
    console.clear();
    console.log(chalk.gray("──────────────────────────────────────"));
    console.log(chalk.greenBright.bold("🚀 Server Started Successfully\n"));
    console.log(`${chalk.cyan("📍 URL:")}      ${chalk.white(`http://localhost:${port}`)}`);
    console.log(`${chalk.cyan("📄 DOCS:")}     ${chalk.white(`http://localhost:${port}/docs`)}`);
    console.log(`${chalk.cyan("🌍 ENV:")}      ${chalk.yellow(ENV.NODE_ENV)}`);
    console.log(`${chalk.cyan("🧠 Node:")}     ${process.version}`);
    console.log(`${chalk.cyan("💻 Platform:")} ${os.platform()} (${os.arch()})`);
    console.log(`${chalk.cyan("🕒 Time:")}     ${new Date().toLocaleString()}`);
    console.log(chalk.gray("──────────────────────────────────────"));
});

/* ── Connect Redis ── */
connectRedis();
