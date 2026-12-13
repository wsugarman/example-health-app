import type { PermissionRequest } from "@github/copilot-sdk";
import { describe, expect, it } from "vitest";
import { allowChartToolsOnly } from "./copilotAssistant";

const decide = (request: Partial<PermissionRequest>) =>
  allowChartToolsOnly(
    request as PermissionRequest,
    {} as Parameters<typeof allowChartToolsOnly>[1],
  );

describe("allowChartToolsOnly", () => {
  it("approves the read-only chart tools", () => {
    expect(
      decide({ kind: "custom-tool", toolName: "list_medications" } as Partial<PermissionRequest>),
    ).toEqual({
      kind: "approve-once",
    });
  });

  it("rejects shell commands, file writes, and unknown tools", () => {
    for (const request of [
      { kind: "shell", fullCommandText: "rm -rf /" },
      { kind: "write", fileName: "data/patients/x.json" },
      { kind: "custom-tool", toolName: "delete_patient" },
    ]) {
      expect(decide(request as Partial<PermissionRequest>)).toMatchObject({ kind: "reject" });
    }
  });
});
