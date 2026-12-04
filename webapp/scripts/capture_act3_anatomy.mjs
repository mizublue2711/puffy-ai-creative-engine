import { chromium } from 'playwright';
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PUFFY_10_LAYERS,
  PUFFY_MODEL_CONFIGS,
} from '../src/components/canvas/puffy-hero-3d/puffyLayersData.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEBAPP_DIR = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(WEBAPP_DIR, '..');
const OUT_DIR = path.join(REPO_ROOT, 'pipelines', 'remotion', 'public', 'assets', 'act3');

const WIDTH = 1920;
const HEIGHT = 1080;
const FPS = 30;
const PREVIEW_PORT = 4179;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeInOutSine = (t) => -(Math.cos(Math.PI * clamp(t, 0, 1)) - 1) / 2;
const easeInOutQuart = (t) => {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
};

async function waitForServer(url, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for server at ${url}`);
}

function startPreviewServer() {
  const proc = spawn(
    'npx',
    ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PREVIEW_PORT), '--strictPort'],
    {
      cwd: WEBAPP_DIR,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  proc.stdout.on('data', () => {});
  proc.stderr.on('data', (d) => {
    const msg = d.toString().trim();
    if (msg) console.error(`[vite-preview] ${msg}`);
  });
  return proc;
}

async function encodeClipWithFfmpeg(outPath, frameCount, renderFrame) {
  const args = [
    '-y',
    '-f', 'image2pipe',
    '-vcodec', 'png',
    '-r', String(FPS),
    '-i', '-',
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', '18',
    '-pix_fmt', 'yuv420p',
    '-colorspace', 'bt709',
    '-color_primaries', 'bt709',
    '-color_trc', 'bt709',
    '-color_range', 'tv',
    '-g', '15',
    '-movflags', '+faststart',
    '-r', String(FPS),
    outPath,
  ];

  const ff = spawn('ffmpeg', args, { stdio: ['pipe', 'ignore', 'pipe'] });
  let stderrLog = '';
  ff.stderr.on('data', (chunk) => {
    stderrLog += chunk.toString();
  });

  const closePromise = new Promise((resolve, reject) => {
    ff.on('error', reject);
    ff.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited with code ${code}:\n${stderrLog}`));
    });
  });

  for (let f = 0; f < frameCount; f++) {
    const dataUrl = await renderFrame(f, frameCount);
    const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
    const buf = Buffer.from(base64, 'base64');
    if (!ff.stdin.write(buf)) {
      await new Promise((resolve) => ff.stdin.once('drain', resolve));
    }
  }

  ff.stdin.end();
  await closePromise;
}

function buildManifest(clipsMeta) {
  const royalCfg = PUFFY_MODEL_CONFIGS.royal;
  return {
    act: 'act3',
    model: 'puffy-royal',
    profileHeight: `${royalCfg.profileHeightInches}"`,
    firmnessScore: `${royalCfg.firmnessScore.toFixed(1)} / 10 (${royalCfg.firmnessLabel})`,
    resolution: `${WIDTH}x${HEIGHT}`,
    fps: FPS,
    generatedAt: new Date().toISOString(),
    craftMetrics: [
      { label: 'Cooler Sleep', value: '10x', sub: 'Faster Heat Dissipation' },
      { label: '5-Zone Support', value: 'Cloud Breeze™', sub: 'Sculpted Pressure Relief' },
      { label: 'Responsive Comfort', value: '99.4%', sub: 'Reflexive Foam Rebound' },
      { label: 'Craftsmanship', value: '10 Layers', sub: '14" Profile · Made in USA' },
    ],
    layers: PUFFY_10_LAYERS.map((layer) => ({
      id: layer.id,
      name: layer.name,
      thickness: layer.badgeLabel,
      shortDesc: layer.description,
      keyBenefit: layer.benefits.map((b) => b.label).join(' · '),
    })),
    clips: clipsMeta,
  };
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const externalUrl = process.env.WEBAPP_URL;
  const serverUrl = externalUrl ?? `http://127.0.0.1:${PREVIEW_PORT}`;
  const serverProc = externalUrl ? null : startPreviewServer();

  let browser;
  try {
    await waitForServer(serverUrl);
    console.log(`[act3] Connected to ${serverUrl}`);

    browser = await chromium.launch({
      headless: true,
      args: ['--enable-webgl', '--ignore-gpu-blocklist'],
    });

    const context = await browser.newContext({
      viewport: { width: WIDTH, height: HEIGHT },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    await page.goto(serverUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => Boolean(window.__PUFFY_ACT3_CAPTURE__), {
      timeout: 30000,
    });
    await page.evaluate(
      ({ w, h }) => window.__PUFFY_ACT3_CAPTURE__.prepare({ width: w, height: h }),
      { w: WIDTH, h: HEIGHT },
    );
    console.log('[act3] Dark Tech Studio (#0B0D11) & Puffy Royal 14" locked.');

    const clipsMeta = [];

    // -----------------------------------------------------------------------
    // CLIP 01: Core Explosion Bloom (90 frames / 3.0s @ 30fps)
    // -----------------------------------------------------------------------
    const clip01File = 'clip01_core_explosion_bloom.mp4';
    const clip01Path = path.join(OUT_DIR, clip01File);
    console.log(`[act3] Capturing ${clip01File} (90f)...`);
    await encodeClipWithFfmpeg(clip01Path, 90, async (f) => {
      const explodeT = f < 60 ? easeOutCubic(f / 59) : 1.0;
      const camT = easeInOutSine(f / 89);
      const camPos = [
        lerp(2.75, 2.55, camT),
        lerp(0.42, 1.58, camT),
        lerp(3.55, 3.35, camT),
      ];
      const targetPos = [0, lerp(0.02, 0.54, camT), 0];
      return page.evaluate(
        ({ explodeT, camPos, targetPos }) => {
          const b = window.__PUFFY_ACT3_CAPTURE__;
          b.setExplodedProgress(explodeT);
          return b.renderFrame(camPos, targetPos, 42);
        },
        { explodeT, camPos, targetPos },
      );
    });
    clipsMeta.push({
      id: 'clip01_core_explosion_bloom',
      file: clip01File,
      frames: 90,
      fps: FPS,
      durationSec: 3,
      width: WIDTH,
      height: HEIGHT,
      codec: 'h264',
      bytes: fs.statSync(clip01Path).size,
    });

    // -----------------------------------------------------------------------
    // CLIP 02: Hero Coils & Cloud Breeze Macro Inspection (120 frames / 4.0s)
    // -----------------------------------------------------------------------
    const clip02File = 'clip02_hero_coils_inspection.mp4';
    const clip02Path = path.join(OUT_DIR, clip02File);
    console.log(`[act3] Capturing ${clip02File} (120f)...`);
    await encodeClipWithFfmpeg(clip02Path, 120, async (f) => {
      const slideT = easeOutCubic(clamp(f / 28, 0, 1));
      const slideX = slideT * 0.75;
      const u = f / 119;
      const camEase = easeInOutSine(u);
      const angle = lerp(0.72, -0.22, camEase);
      const radius = lerp(2.35, 1.72, camEase);
      const targetPos = [lerp(0.18, 0.44, slideT), 0.44, 0.08];
      const camPos = [
        targetPos[0] + Math.sin(angle) * radius,
        lerp(0.88, 0.56, camEase),
        targetPos[2] + Math.cos(angle) * radius,
      ];
      return page.evaluate(
        ({ slideX, camPos, targetPos }) => {
          const b = window.__PUFFY_ACT3_CAPTURE__;
          b.setExplodedProgress(1.0);
          b.setLayerSlideOut(7, slideX);
          b.setLayerSlideOut(6, slideX * 0.65);
          return b.renderFrame(camPos, targetPos, 36);
        },
        { slideX, camPos, targetPos },
      );
    });
    clipsMeta.push({
      id: 'clip02_hero_coils_inspection',
      file: clip02File,
      frames: 120,
      fps: FPS,
      durationSec: 4,
      width: WIDTH,
      height: HEIGHT,
      codec: 'h264',
      bytes: fs.statSync(clip02Path).size,
    });

    // Reset X slide-out before Clip 03
    await page.evaluate(() => {
      const b = window.__PUFFY_ACT3_CAPTURE__;
      b.setLayerSlideOut(7, 0);
      b.setLayerSlideOut(6, 0);
    });

    // -----------------------------------------------------------------------
    // CLIP 03: Magnetic Snap Back (90 frames / 3.0s @ 30fps)
    // -----------------------------------------------------------------------
    const clip03File = 'clip03_magnetic_snap_back.mp4';
    const clip03Path = path.join(OUT_DIR, clip03File);
    console.log(`[act3] Capturing ${clip03File} (90f)...`);
    await encodeClipWithFfmpeg(clip03Path, 90, async (f) => {
      let explodeT;
      if (f < 15) {
        // Subtle magnetic anticipation lift
        explodeT = lerp(1.0, 1.03, easeInOutSine(f / 14));
      } else if (f <= 68) {
        const t = (f - 15) / 53;
        explodeT = clamp(1.03 * (1 - easeInOutQuart(t)), 0, 1.05);
      } else {
        explodeT = 0.0;
      }

      const camT = easeInOutSine(f / 89);
      const camPos = [
        lerp(2.55, 2.45, camT),
        lerp(1.58, 0.88, camT),
        lerp(3.35, 3.15, camT),
      ];
      const targetPos = [0, lerp(0.54, 0.0, camT), 0];

      return page.evaluate(
        ({ explodeT, camPos, targetPos }) => {
          const b = window.__PUFFY_ACT3_CAPTURE__;
          b.setExplodedProgress(explodeT);
          return b.renderFrame(camPos, targetPos, 42);
        },
        { explodeT, camPos, targetPos },
      );
    });
    clipsMeta.push({
      id: 'clip03_magnetic_snap_back',
      file: clip03File,
      frames: 90,
      fps: FPS,
      durationSec: 3,
      width: WIDTH,
      height: HEIGHT,
      codec: 'h264',
      bytes: fs.statSync(clip03Path).size,
    });

    // -----------------------------------------------------------------------
    // Write act3_manifest.json
    // -----------------------------------------------------------------------
    const manifestPath = path.join(OUT_DIR, 'act3_manifest.json');
    const manifest = buildManifest(clipsMeta);
    fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    console.log(`[act3] Wrote ${manifestPath}`);

    // Quick ffprobe sanity check
    for (const c of clipsMeta) {
      const p = path.join(OUT_DIR, c.file);
      const out = execSync(
        `ffprobe -v error -select_streams v:0 -show_entries stream=codec_name,pix_fmt,color_space,color_range,width,height,r_frame_rate,nb_frames -of json "${p}"`,
        { encoding: 'utf8' },
      );
      console.log(`[ffprobe] ${c.file}: ${out.replace(/\s+/g, ' ').trim()}`);
    }
  } finally {
    if (browser) await browser.close();
    if (serverProc) serverProc.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error('[act3] Capture failed:', err);
  process.exit(1);
});
