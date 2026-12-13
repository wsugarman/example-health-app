---
applyTo: "src/client/**"
---

# Client (React + Vite) guidelines

- Function components and hooks only. Keep state local; there is no global state library.
- Fetch data through `src/client/api.ts`; components never call `fetch` directly.
- Import API types from `src/shared/types.ts`. Never import from `src/server`.
- Each chart section is a card in `components/chart/` built on the shared `Card` component and
  registered in `ChartView.tsx`. Handle the empty state ("No … recorded.") in every card.
- Dates go through `formatDate()` in `format.ts`.
- Styling: add classes to `styles.css` and reuse the CSS variables (`--color-*`, `--radius`, `--shadow`).
  Use the danger, warning, and ok colors for clinical status so meaning stays consistent.
- Accessibility: use semantic elements (`section`, `table`, `button`), label icon-only controls, and
  never rely on color alone (pair a color with text such as "H" or "High").
- Render AI output with `react-markdown` only. Never use `dangerouslySetInnerHTML`.
