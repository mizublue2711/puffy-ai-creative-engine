import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { chromium } from 'playwright';

const execFileAsync = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');
const OUT_DIR = path.join(ROOT_DIR, 'pipelines/remotion/public/assets/act2');
const DEV_PORT = Number(process.env.CAPTURE_PORT || 4181);
const DEV_URL = `http://127.0.0.1:${DEV_PORT}/`;

const WIDTH = 1920;
const HEIGHT = 1080;
const FPS = 30;
const DURATION_SEC = 8;
const TOTAL_FRAMES = FPS * DURATION_SEC; // 240 frames = 8.000s @ 30fps

const STYLE_ALIAS_MAP = {
  japandi: 'japandi',
  nordic: 'nordic-coastal',
  mid_century: 'mid-century',
  urban_loft: 'urban-loft',
};

const MANIFEST = [
  { id: 'shot01_classic_japandi_cloud', room: 'classic', style: 'japandi', bedFrame: 'kyoto', mattress: 'cloud' },
  { id: 'shot02_modern_nordic_lux', room: 'modern', style: 'nordic', bedFrame: 'solace', mattress: 'lux' },
  { id: 'shot03_classic_midcentury_royal', room: 'classic', style: 'mid_century', bedFrame: 'milan', mattress: 'royal' },
  { id: 'shot04_modern_urban_cloud', room: 'modern', style: 'urban_loft', bedFrame: 'kyoto', mattress: 'cloud' },
  { id: 'shot05_classic_nordic_lux', room: 'classic', style: 'nordic', bedFrame: 'solace', mattress: 'lux' },
  { id: 'shot06_modern_japandi_royal', room: 'modern', style: 'japandi', bedFrame: 'milan', mattress: 'royal' },
  { id: 'shot07_classic_urban_lux', room: 'classic', style: 'urban_loft', bedFrame: 'solace', mattress: 'lux' },
  { id: 'shot08_hero_classic_japandi_royal', room: 'classic', style: 'japandi', bedFrame: 'milan', mattress: 'royal' },
];

function isServerReachable(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 500);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1500, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForServer(url, timeoutMs = 45_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await isServerReachable(url)) return;
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for Vite dev server at ${url}`);
}

function decodeJpegDataUrl(dataUrl) {
  const prefix = 'data:image/jpeg;base64,';
  if (!dataUrl.startsWith(prefix)) {
    throw new Error(`Expected JPEG data URL, received: ${dataUrl.slice(0, 64)}`);
  }
  return Buffer.from(dataUrl.slice(prefix.length), 'base64');
}

function spawnFfmpegEncoder(outPath) {
  const args = [
    '-y',
    '-f', 'image2pipe',
    '-vcodec', 'mjpeg',
    '-framerate', String(FPS),
    '-i', '-',
    '-vf', 'scale=in_range=pc:out_range=tv,format=yuv420p',
    '-c:v', 'libx264',
    '-profile:v', 'high',
    '-level', '4.1',
    '-preset', 'fast',
    '-crf', '16',
    '-pix_fmt', 'yuv420p',
    '-color_range', 'tv',
    '-colorspace', 'bt709',
    '-color_primaries', 'bt709',
    '-color_trc', 'bt709',
    '-g', '15',
    '-keyint_min', '15',
    '-sc_threshold', '0',
    '-movflags', '+faststart',
    '-an',
    outPath,
  ];
  const proc = spawn('ffmpeg', args, { stdio: ['pipe', 'ignore', 'pipe'] });
  let stderr = '';
  proc.stderr.on('data', (chunk) => {
    stderr += chunk.toString();
  });
  const done = new Promise((resolve, reject) => {
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`ffmpeg exited with code ${code}: ${stderr.slice(-600)}`));
      }
    });
  });
  return { proc, done };
}

async function writeToStream(stream, buffer) {
  if (!stream.write(buffer)) {
    await new Promise((resolve) => stream.once('drain', resolve));
  }
}

async function probeVideo(filePath) {
  const { stdout } = await execFileAsync('ffprobe', [
    '-v', 'error',
    '-select_streams', 'v:0',
    '-show_entries', 'stream=codec_name,width,height,r_frame_rate:format=duration,size',
    '-of', 'json',
    filePath,
  ]);
  return JSON.parse(stdout);
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });

  let devServerProc = null;
  const alreadyRunning = await isServerReachable(DEV_URL);
  if (!alreadyRunning) {
    console.log(`[capture_act2] Starting Vite dev server on port ${DEV_PORT}...`);
    devServerProc = spawn(
      'npm',
      ['--prefix', 'webapp', 'run', 'dev', '--', '--host', '127.0.0.1', '--port', String(DEV_PORT), '--strictPort'],
      { cwd: ROOT_DIR, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    devServerProc.stderr?.on('data', (chunk) => {
      const msg = chunk.toString().trim();
      if (msg) console.error(`[vite] ${msg}`);
    });
    await waitForServer(DEV_URL);
  } else {
    console.log(`[capture_act2] Reusing running dev server at ${DEV_URL}`);
  }

  let browser;
  const manifestEntries = [];

  try {
    browser = await chromium.launch({
      headless: true,
      args: [
        '--use-gl=angle',
        '--use-angle=metal',
        '--enable-webgl',
        '--ignore-gpu-blocklist',
      ],
    });

    const context = await browser.newContext({
      viewport: { width: WIDTH, height: HEIGHT },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    page.on('pageerror', (err) => {
      console.error('[pageerror]', err.message);
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error' || msg.type() === 'warning') {
        console.log(`[browser:${msg.type()}]`, msg.text());
      }
    });

    console.log(`[capture_act2] Loading ${DEV_URL}...`);
    await page.goto(DEV_URL, { waitUntil: 'networkidle', timeout: 60_000 });

    await page.waitForFunction(
      () => typeof window.__PUFFY_ACT2_CAPTURE__?.prepare === 'function',
      { timeout: 30_000 },
    );

    // Hide all UI docks, headers, and overlays for a pure 1920x1080 canvas
    await page.addStyleTag({
      content: `
        .showroom-header,
        .scene-capture-dock,
        .bedroom-configurator-dock,
        .canvas-top-bar,
        .dock-container,
        .intro-linen-backdrop,
        .intro-idle-cta-wrap,
        .intro-skip-pill,
        .intro-scroll-hint,
        .gallery-trust-overlay,
        .reference-cutout-preview,
        #intro-curtain {
          display: none !important;
          opacity: 0 !important;
          pointer-events: none !important;
        }
        .puffy-floating-hero-3d canvas {
          position: fixed !important;
          inset: 0 !important;
          width: ${WIDTH}px !important;
          height: ${HEIGHT}px !important;
          z-index: 99999 !important;
        }
      `,
    });

    // Allow initial WebGL HDRI and textures to settle
    await page.waitForTimeout(1500);

    for (let i = 0; i < MANIFEST.length; i++) {
      const shot = MANIFEST[i];
      const registryStyle = STYLE_ALIAS_MAP[shot.style];
      if (!registryStyle) {
        throw new Error(`Unknown style "${shot.style}" in shot "${shot.id}"`);
      }

      const outFilename = `${shot.id}.mp4`;
      const outPath = path.join(OUT_DIR, outFilename);
      console.log(`\n[capture_act2] (${i + 1}/${MANIFEST.length}) Preparing ${shot.id} (${shot.room} / ${registryStyle} / ${shot.bedFrame} / ${shot.mattress})...`);

      await page.evaluate(
        async (params) => {
          await window.__PUFFY_ACT2_CAPTURE__.prepare(params);
        },
        {
          room: shot.room,
          style: registryStyle,
          bedFrame: shot.bedFrame,
          mattress: shot.mattress,
          width: WIDTH,
          height: HEIGHT,
        },
      );

      // Settle textures/art swaps
      await page.waitForTimeout(600);

      const { proc, done } = spawnFfmpegEncoder(outPath);

      for (let frameIdx = 0; frameIdx < TOTAL_FRAMES; frameIdx++) {
        const progress = frameIdx / (TOTAL_FRAMES - 1);
        const dataUrl = await page.evaluate((p) => {
          return window.__PUFFY_ACT2_CAPTURE__.renderFrame(p);
        }, progress);
        const jpegBuf = decodeJpegDataUrl(dataUrl);
        await writeToStream(proc.stdin, jpegBuf);
        if ((frameIdx + 1) % 60 === 0 || frameIdx === TOTAL_FRAMES - 1) {
          console.log(`  [${shot.id}] frame ${frameIdx + 1}/${TOTAL_FRAMES}`);
        }
      }

      proc.stdin.end();
      await done;

      const stat = await fs.stat(outPath);
      const probe = await probeVideo(outPath);
      const streamInfo = probe.streams?.[0] ?? {};
      const durationActual = Number(probe.format?.duration ?? 0);

      if (stat.size <= 0 || streamInfo.width !== WIDTH || streamInfo.height !== HEIGHT) {
        throw new Error(
          `Validation failed for ${outFilename}: size=${stat.size}, dims=${streamInfo.width}x${streamInfo.height}`,
        );
      }

      console.log(
        `✓ ${outFilename} | ${(stat.size / (1024 * 1024)).toFixed(2)} MB | ${streamInfo.width}x${streamInfo.height} | ${durationActual.toFixed(2)}s | ${streamInfo.codec_name}`,
      );

      manifestEntries.push({
        id: shot.id,
        file: outFilename,
        room: shot.room,
        style: shot.style,
        registryStyle,
        bedFrame: shot.bedFrame,
        mattress: shot.mattress,
        width: streamInfo.width,
        height: streamInfo.height,
        fps: FPS,
        frames: TOTAL_FRAMES,
        durationSec: Number(durationActual.toFixed(3)),
        bytes: stat.size,
        codec: streamInfo.codec_name,
        cameraTrajectory: 'BEDROOM_SPLINE -> BEDROOM_TARGET',
      });
    }

    const manifestDoc = {
      act: 'act2',
      cameraLock: 'startCinematicFlight() BEDROOM_SPLINE -> BEDROOM_TARGET (power2.inOut)',
      resolution: `${WIDTH}x${HEIGHT}`,
      fps: FPS,
      durationSec: DURATION_SEC,
      generatedAt: new Date().toISOString(),
      shots: manifestEntries,
    };

    const manifestPath = path.join(OUT_DIR, 'act2_manifest.json');
    await fs.writeFile(manifestPath, JSON.stringify(manifestDoc, null, 2) + '\n', 'utf-8');
    console.log(`\n✓ Wrote manifest: ${manifestPath}`);
  } finally {
    if (browser) await browser.close();
    if (devServerProc) {
      devServerProc.kill('SIGTERM');
    }
  }
}

main().catch((err) => {
  console.error('[capture_act2] FAILED:', err);
  process.exit(1);
});
