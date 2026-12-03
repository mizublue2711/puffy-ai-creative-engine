# Remotion Capital Primitives

## Scope

Pull these registered items from `CAPITAL-RESOURCES` into `pipelines/remotion/` using `scripts/pull_capital.mjs` with `--adapter=remotion-5tier`:

- `motion.MacCodeEditor`
- `motion.WebsiteShowcase`
- `3d.PhoneDevice3DStage`
- `3d.MacBookPro3DStage`
- `motion.DustField`
- `motion.SpotlightSweep`
- `motion.BlurZoomTransition`
- `motion.DigitRoll`

Add static named exports for the imported components in `pipelines/remotion/src/components/index.ts`.

## Acceptance criteria

- The Capital runner creates physical copies and records SHA-256 entries in `pipelines/remotion/.capital-lock.json`.
- No symlinks are introduced; no frozen assets or `CAPITAL-RESOURCES` files are modified.
- The new components are exported from the Remotion barrel.
- `npm run build` in `pipelines/remotion/` passes.

## Exclusions

- Defer `beat_quantizer.mjs` and `layout_qa_probe.mjs`.
- Do not create a Master Scene or a new schema.
- Do not modify the existing `AGENT.md` worktree change.
