import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";

const rootDir = process.cwd();
const gatewayPort = process.env.GATEWAY_PORT || "3000";
const clientPort = process.env.CLIENT_PORT || "3001";
const authPort = process.env.AUTH_SERVICE_PORT || "4001";
const chatPort = process.env.CHAT_SERVICE_PORT || "4002";
const adminPort = process.env.ADMIN_SERVICE_PORT || "4003";

console.log("[microservices] Starting all services, client UI, and api_gateway...");

const children: ChildProcess[] = [];

function startProcess(
  name: string,
  command: string,
  args: string[],
  cwd: string,
  env: Record<string, string | undefined>
) {
  const proc = spawn(command, args, {
    cwd,
    stdio: "inherit",
    env: { ...process.env, ...env },
  });
  proc.on("exit", (code) => {
    console.log(`[${name}] exited with code ${code ?? 0}`);
    stopAll();
    process.exit(code ?? 0);
  });
  children.push(proc);
  return proc;
}

function stopAll() {
  for (const child of children) {
    if (!child.killed) {
      child.kill("SIGTERM");
    }
  }
}

startProcess(
  "auth-service",
  "npx",
  ["tsx", "watch", "--env-file-if-exists=../../.env", "src/server.ts"],
  path.join(rootDir, "services/auth-service"),
  { PORT: authPort }
);

startProcess(
  "chat-service",
  "npx",
  ["tsx", "watch", "--env-file-if-exists=../../.env", "src/server.ts"],
  path.join(rootDir, "services/chat-service"),
  { PORT: chatPort }
);

startProcess(
  "admin-service",
  "npx",
  ["tsx", "watch", "--env-file-if-exists=../../.env", "src/server.ts"],
  path.join(rootDir, "services/admin-service"),
  {
    PORT: adminPort,
    NEXT_PUBLIC_APP_URL:
      process.env.NEXT_PUBLIC_APP_URL || `http://localhost:${gatewayPort}`,
  }
);

startProcess(
  "client",
  "npx",
  ["next", "dev", "-p", clientPort],
  path.join(rootDir, "client"),
  {
    PORT: clientPort,
    NEXTAUTH_URL:
      process.env.NEXTAUTH_URL || `http://localhost:${gatewayPort}`,
    NEXT_PUBLIC_APP_URL:
      process.env.NEXT_PUBLIC_APP_URL || `http://localhost:${gatewayPort}`,
  }
);

startProcess(
  "api_gateway",
  "npx",
  ["tsx", "--env-file-if-exists=../.env", "index.ts"],
  path.join(rootDir, "api_gateway"),
  {
    GATEWAY_PORT: gatewayPort,
    CLIENT_SERVICE_URL: `http://localhost:${clientPort}`,
    AUTH_SERVICE_URL: `http://localhost:${authPort}`,
    CHAT_SERVICE_URL: `http://localhost:${chatPort}`,
    ADMIN_SERVICE_URL: `http://localhost:${adminPort}`,
  }
);

process.on("SIGINT", () => {
  stopAll();
  process.exit(0);
});
process.on("SIGTERM", () => {
  stopAll();
  process.exit(0);
});

