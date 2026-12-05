import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REMOTION_ROOT = path.resolve(__dirname, "..");
const HYPERFRAMES_ASSET_ABS = path.resolve(
  REMOTION_ROOT,
  "../hyperframes/act01_pipeline/assets/act1/act01_gun_oneshot.mp4",
);

const ENTRY_FILE = "src/index.ts";
const COMPOSITION_ID = "Act01GunOneShot";
const OUTPUT_REL = "public/assets/act1/act01_gun_oneshot.mp4";
const OUTPUT_ABS = path.join(REMOTION_ROOT, OUTPUT_REL);

fs.mkdirSync(path.dirname(OUTPUT_ABS), { recursive: true });
fs.mkdirSync(path.dirname(HYPERFRAMES_ASSET_ABS), { recursive: true });

const baseArgs = [
  "remotion",
  "render",
  ENTRY_FILE,
  COMPOSITION_ID,
  OUTPUT_REL,
  "--codec=h264",
  "--crf=16",
  "--pixel-format=yuv420p",
  "--overwrite",
];

function runRender(glBackend) {
  console.log(
    `[render-act01-gun-oneshot] Rendering ${COMPOSITION_ID} (170f @ 30fps) with --gl=${glBackend}...`,
  );
  execFileSync("npx", [...baseArgs, `--gl=${glBackend}`], {
    cwd: REMOTION_ROOT,
    stdio: "inherit",
  });
}

const startMs = Date.now();
try {
  runRender("angle");
} catch {
  console.warn(
    "[render-act01-gun-oneshot] --gl=angle failed, falling back to --gl=swiftshader...",
  );
  runRender("swiftshader");
}
const elapsedSec = ((Date.now() - startMs) / 1000).toFixed(2);

if (!fs.existsSync(OUTPUT_ABS)) {
  throw new Error(`Expected output file missing: ${OUTPUT_ABS}`);
}

fs.copyFileSync(OUTPUT_ABS, HYPERFRAMES_ASSET_ABS);

const stat = fs.statSync(OUTPUT_ABS);
console.log(
  `[render-act01-gun-oneshot] Output created: ${OUTPUT_REL} (${stat.size} bytes) in ${elapsedSec}s`,
);
console.log(
  `[render-act01-gun-oneshot] Synced copy to: ${HYPERFRAMES_ASSET_ABS}`,
);
