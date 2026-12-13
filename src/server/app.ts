import express, { type ErrorRequestHandler, type RequestHandler } from "express";
import type { ChatAssistant } from "./ai/assistant";
import type { PatientRepository } from "./fhir/patientRepository";
import { chatRouter } from "./routes/chat";
import { patientsRouter } from "./routes/patients";

export interface AppDependencies {
  repository: PatientRepository;
  assistant: ChatAssistant;
  /** Injectable clock so tests can pin "today" (used for ages and trends). */
  now?: () => Date;
  /** Middleware that serves the React UI (Vite in development, static files in production). */
  ui?: RequestHandler[];
}

/** Builds the Express app: the JSON API, then the UI, then a JSON error handler. */
export function createApp({
  repository,
  assistant,
  now = () => new Date(),
  ui = [],
}: AppDependencies) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "32kb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });
  app.use("/api", patientsRouter(repository, now));
  app.use("/api", chatRouter(repository, assistant));
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Not found" });
  });
  if (ui.length > 0) app.use(ui);

  const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
    console.error(error);
    if (res.headersSent) {
      res.end();
      return;
    }
    const status = typeof error?.status === "number" ? error.status : 500;
    res.status(status).json({ error: status === 500 ? "Internal server error" : error.message });
  };
  app.use(errorHandler);

  return app;
}
