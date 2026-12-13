import { existsSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { createAssistant } from "./ai/createAssistant";
import { createApp } from "./app";
import { PatientRepository } from "./fhir/patientRepository";

const rootDir = fileURLToPath(new URL("../..", import.meta.url));
const production = process.argv.includes("--production");

if (existsSync(path.join(rootDir, ".env"))) {
  process.loadEnvFile(path.join(rootDir, ".env"));
}
const port = Number(process.env.PORT ?? 3000);

const repository = await PatientRepository.loadFromDirectory(
  path.join(rootDir, "data", "patients"),
);
const assistant = await createAssistant({
  setting: process.argv.includes("--demo") ? "demo" : process.env.ASSISTANT_PROVIDER,
  model: process.env.COPILOT_MODEL,
  log: (message) => console.warn(`⚠️  ${message}`),
});

const server = http.createServer();
let ui: express.RequestHandler[];

if (production) {
  const clientDir = path.join(rootDir, "dist", "client");
  if (!existsSync(clientDir)) {
    throw new Error('No production build found. Run "npm run build" first.');
  }
  const indexHtml = path.join(clientDir, "index.html");
  ui = [
    express.static(clientDir),
    (req, res, next) => (req.method === "GET" ? res.sendFile(indexHtml) : next()),
  ];
} else {
  // In development, Vite serves the React app with hot reload from the same server and port.
  const { createServer } = await import("vite");
  const vite = await createServer({
    configFile: path.join(rootDir, "vite.config.ts"),
    server: { middlewareMode: true, hmr: { server } },
    appType: "spa",
  });
  ui = [vite.middlewares];
}

const app = createApp({ repository, assistant, ui });
server.on("request", app);

server.listen(port, () => {
  const status = assistant.status();
  console.log(`\n  🩺 Example Health is running at http://localhost:${port}`);
  console.log(
    `  🤖 Assistant: ${status.provider === "copilot" ? `GitHub Copilot — ${status.detail}` : status.detail}`,
  );
  console.log(`  📋 Loaded ${repository.list().length} patients\n`);
});

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  server.close();
  await assistant.dispose().catch((error: unknown) => console.error(error));
  process.exit(0);
}
process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());
