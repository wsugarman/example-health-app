import { describe, expect, it } from "vitest";
import { isHostAllowed } from "./hostCheck";

describe("isHostAllowed", () => {
  it.each(["localhost:3000", "127.0.0.1:3000", "[::1]:3000", "app.localhost", "10.0.0.5"])(
    "allows local and IP-address hosts like %s",
    (host) => {
      expect(isHostAllowed(host)).toBe(true);
    },
  );

  it.each(["attacker.example:3000", "localhost.attacker.example", "evil.test", "bad host"])(
    "blocks other host names like %s (DNS rebinding)",
    (host) => {
      expect(isHostAllowed(host)).toBe(false);
    },
  );

  it("allows configured hosts, with a leading dot matching subdomains", () => {
    const allowed = ["ehr.example.com", ".app.github.dev"];
    expect(isHostAllowed("ehr.example.com", allowed)).toBe(true);
    expect(isHostAllowed("my-codespace-3000.app.github.dev", allowed)).toBe(true);
    expect(isHostAllowed("other.example.com", allowed)).toBe(false);
  });
});
