---
applyTo: "**/*.test.ts,**/*.test.tsx"
---

# Test guidelines

- Use Vitest (`describe`, `it`, `expect` imported from `vitest`). Name tests after behavior:
  `it("flags patient-reported medications")`.
- Server/API tests: build the app with `createApp({ repository, assistant: new DemoAssistant(), now })`
  and exercise it with `supertest`. Load real bundles with `PatientRepository.loadFromDirectory`.
- Pin "today" (for example `new Date("2026-12-01T12:00:00Z")`); ages and trends depend on it.
- Client tests: React Testing Library. Query by role or label text (`getByRole("button", { name: … })`),
  not CSS classes. Mock `../api` with `vi.mock` instead of mocking `fetch`.
- Never call the real Copilot service in tests.
- Prefer a few focused tests that would fail if the behavior broke over many shallow ones.
