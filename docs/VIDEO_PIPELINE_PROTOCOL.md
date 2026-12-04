# VIDEO_PIPELINE_PROTOCOL.md — Dual-Engine Video-as-Code Governance

### 1. Dual-Engine Division of Labor
- **HyperFrames (HTML5 + CSS Flexbox/Grid + GSAP)**: Dedicated to 2D UI layouts, Kinetic Typography, Node Pipeline Graphs, HUD telemetry, and 2.5D viewport tracking. Lives in `pipelines/hyperframes/`.
- **Remotion (React + Master Compositor)**: Dedicated to Master Timeline orchestration, 3D Camera stages (e.g. Act01WoolMeadowStage 4-tier glass slates), and audio/video final encoding. Lives in `pipelines/remotion/`.
- Remotion consumes HyperFrames outputs as pristine `<Video />` assets.

### 2. Timebase & Seam Quality Gate
- Standard: 30 FPS progressive, 1920x1080 resolution, background #0B0D11.
- Zero Black Frame Tolerance: Total duration in seconds must strictly equal frames / 30.

### 3. HyperFrames GSAP Deterministic Execution Rule
- All GSAP timelines MUST use `{ paused: true }` and bind to `window.__timelines[compositionId]`.
- Zero Wall-Clock Dependence: Never use un-paused requestAnimationFrame, setInterval, or setTimeout for visual states.
- Font Pre-loading: Pre-load local fonts or gate with `document.fonts.ready` before binding timelines to prevent FOUT.

### 4. Typography & Creative Freedom
- Kinetic typography, HUD metrics, and commercial copy in video pipelines are graphic motion elements. They are EXEMPT from `webapp/src/i18n/translations.ts`.

### 5. Verification Commands
- HyperFrames: `npx hyperframes preview <path>` or `npx hyperframes render <path> --output <out.mp4> --fps 30`.
- Remotion: `npm --prefix pipelines/remotion run build --if-present`.
- PROHIBITED: Running `npm --prefix webapp run build` to verify video code.
