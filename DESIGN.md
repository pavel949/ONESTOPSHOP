# DESIGN.md — moved

The design and voice source of truth is now **[docs/destination-in-a-box/design-and-voice.md](docs/destination-in-a-box/design-and-voice.md)** (myUNO — design and voice, v1.1, 2026-12-18, part of the Destination in a Box program pack).

The previous "One-Stop Abroad" design document is obsolete: it described the old brand, a 72 px header with four links, a trust strip and a dark admin sidebar that no longer exist. The live product is **myUNO**; the brand change is recorded in `docs/myuno-brand-audit.md`.

Rules that apply to every PR:

1. Use only token classes from `src/index.css` `@theme` (`bg-brand`, `text-ink`, `rounded-card`). No hex values, no `bg-[#...]`, no raw Tailwind palette classes.
2. Every user-visible string goes through `t('RU', 'EN')`; new status words follow design-and-voice §9.7.
3. New token or primitive → add it to design-and-voice §4/§7 and to `src/index.css` / `src/components/ui/` in the same PR.
4. `npm run test:design` must pass (forbidden patterns are counted against `scripts/design-baseline.json`; the count may not grow).
