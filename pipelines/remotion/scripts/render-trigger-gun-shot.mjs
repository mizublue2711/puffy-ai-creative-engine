import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REMOTION_ROOT = path.resolve(__dirname, "..");

const ENTRY_FILE = "src/index.ts";
const COMPOSITION_ID = "Act01TriggerGunShot";
const OUTPUT_REL = "public/assets/act1/digital_trigger_gun_shot.mp4";
const OUTPUT_ABS = path.join(REMOTION_ROOT, OUTPUT_REL);

fs.mkdirSync(path.dirname(OUTPUT_ABS), { recursive: true });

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
  console.log(`[render-trigger-gun-shot] Rendering ${COMPOSITION_ID} with --gl=${glBackend}...`);
  execFileSync("npx", [...baseArgs, `--gl=${glBackend}`], {
    cwd: REMOTION_ROOT,
    stdio: "inherit",
  });
}

const startMs = Date.now();
try {
  runRender("angle");
} catch (err) {
  console.warn("[render-trigger-gun-shot] --gl=angle failed, falling back to --gl=swiftshader...");
  runRender("swiftshader");
}
const elapsedSec = ((Date.now() - startMs) / 1000).toFixed(2);

if (!fs.existsSync(OUTPUT_ABS)) {
  throw new Error(`Expected output file missing: ${OUTPUT_ABS}`);
}

const stat = fs.statSync(OUTPUT_ABS);
console.log(
  `[render-trigger-gun-shot] Output created: ${OUTPUT_REL} (${stat.size} bytes) in ${elapsedSec}s`,
);
