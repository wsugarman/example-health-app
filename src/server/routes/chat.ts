import { Router } from "express";
import { z } from "zod";
import type { ChatStreamEvent } from "../../shared/types";
import type { ChatAssistant } from "../ai/assistant";
import type { PatientRepository } from "../fhir/patientRepository";

const chatRequestSchema = z.object({
  message: z.string().trim().min(1, "Message is required").max(4000, "Message is too long"),
  conversationId: z.string().regex(/^[A-Za-z0-9-]{8,64}$/, "Invalid conversationId"),
});

export function chatRouter(repository: PatientRepository, assistant: ChatAssistant): Router {
  const router = Router();

  router.get("/assistant", (_req, res) => {
    res.json(assistant.status());
  });

  /** Streams the answer as server-sent events (one JSON ChatStreamEvent per `data:` line). */
  router.post("/patients/:id/chat", async (req, res) => {
    const record = repository.get(req.params.id);
    if (!record) {
      res.status(404).json({ error: `Patient ${req.params.id} not found` });
      return;
    }
    const parsed = chatRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues.map((issue) => issue.message).join("; ") });
      return;
    }

    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    });
    const controller = new AbortController();
    res.on("close", () => {
      if (!res.writableFinished) controller.abort();
    });
    const send = (event: ChatStreamEvent) => {
      if (!res.writableEnded) res.write(`data: ${JSON.stringify(event)}\n\n`);
    };

    try {
      await assistant.chat({ ...parsed.data, record, signal: controller.signal }, (event) =>
        send(event),
      );
    } catch (error) {
      send({
        type: "error",
        message: error instanceof Error ? error.message : "Something went wrong",
      });
    } finally {
      send({ type: "done" });
      res.end();
    }
  });

  router.delete("/conversations/:conversationId", async (req, res) => {
    await assistant.endConversation(req.params.conversationId);
    res.status(204).end();
  });

  return router;
}
