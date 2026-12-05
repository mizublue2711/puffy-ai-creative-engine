import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { chromium } from 'playwright';

const execFileAsync = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEBAPP_DIR = path.resolve(__dirname, '..');
const ROOT_DIR = path.resolve(WEBAPP_DIR, '..');
const OUT_DIR = path.join(ROOT_DIR, 'pipelines', 'remotion', 'public', 'assets', 'act4');
const OUT_FILE = path.join(OUT_DIR, 'macro_foam_dent_closeup.mp4');

const PREVIEW_PORT = Number(process.env.CAPTURE_PORT || 4185);
const SERVER_URL = process.env.WEBAPP_URL || `http://127.0.0.1:${PREVIEW_PORT}/`;

const WIDTH = 1920;
const HEIGHT = 1080;
const FPS = 30;
const TOTAL_FRAMES = 180; // 6.000s @ 30fps

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeInOutSine = (t) => -(Math.cos(Math.PI * clamp(t, 0, 1)) - 1) / 2;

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
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Timed out waiting for Vite server at ${url}`);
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
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited with code ${code}: ${stderr.slice(-800)}`));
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
    '-show_entries', 'stream=codec_name,pix_fmt,color_space,width,height,r_frame_rate,nb_frames:format=duration,size',
    '-of', 'json',
    filePath,
  ]);
  return JSON.parse(stdout);
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });

  let serverProc = null;
  const alreadyRunning = await isServerReachable(SERVER_URL);
  if (!alreadyRunning) {
    console.log(`[capture_act4_macro] Starting Vite preview server on port ${PREVIEW_PORT}...`);
    serverProc = spawn(
      'npx',
      ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PREVIEW_PORT), '--strictPort'],
      { cwd: WEBAPP_DIR, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    serverProc.stderr?.on('data', (chunk) => {
      const msg = chunk.toString().trim();
      if (msg) console.error(`[vite-preview] ${msg}`);
    });
    await waitForServer(SERVER_URL);
  } else {
    console.log(`[capture_act4_macro] Reusing running server at ${SERVER_URL}`);
  }

  let browser;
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
    page.on('pageerror', (err) => console.error('[pageerror]', err.message));

    console.log(`[capture_act4_macro] Loading ${SERVER_URL}...`);
    await page.goto(SERVER_URL, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    await page.waitForFunction(() => Boolean(window.__PUFFY_ACT4_MACRO_CAPTURE__), {
      timeout: 30_000,
    });
    await page.evaluate(
      ({ w, h }) => window.__PUFFY_ACT4_MACRO_CAPTURE__.prepare({ width: w, height: h }),
      { w: WIDTH, h: HEIGHT },
    );

    // Allow PBR normal/roughness maps to settle
    await page.waitForTimeout(800);

    console.log(
      `[capture_act4_macro] Recording ${TOTAL_FRAMES} frames (6.0s @ 30fps, 45° macro 0.6m) -> ${OUT_FILE}`,
    );
    const { proc, done } = spawnFfmpegEncoder(OUT_FILE);

    const dt = 1 / FPS;
    const targetPos = [0, 0.24, 0];

    for (let f = 0; f < TOTAL_FRAMES; f++) {
      // Deterministic action cycle:
      // f0..29: rest | f30..59: press 70mm dent | f60..89: hold | f90..149: viscoelastic rebound | f150..179: rest
      if (f === 30) {
        await page.evaluate(() => window.__PUFFY_ACT4_MACRO_CAPTURE__.pressDent(0.07));
      } else if (f === 90) {
        await page.evaluate(() => window.__PUFFY_ACT4_MACRO_CAPTURE__.releaseDent());
      }

      // 45° macro camera ~0.6m from mattress center with subtle dolly-in during dent hold
      const u = easeInOutSine(f / (TOTAL_FRAMES - 1));
      const dist = lerp(0.64, 0.56, Math.sin(u * Math.PI));
      const angle = Math.PI / 4; // 45 deg elevation
      const camPos = [
        lerp(0.18, -0.14, u),
        targetPos[1] + Math.sin(angle) * dist,
        Math.cos(angle) * dist,
      ];

      const dataUrl = await page.evaluate(
        ({ elapsedSec, dt, camPos, targetPos }) => {
          return window.__PUFFY_ACT4_MACRO_CAPTURE__.renderFrame(
            elapsedSec,
            dt,
            camPos,
            targetPos,
            40,
          );
        },
        { elapsedSec: f * dt, dt, camPos, targetPos },
      );

      await writeToStream(proc.stdin, decodeJpegDataUrl(dataUrl));

      if ((f + 1) % 30 === 0 || f === TOTAL_FRAMES - 1) {
        console.log(`  [capture_act4_macro] frame ${f + 1}/${TOTAL_FRAMES}`);
      }
    }

    proc.stdin.end();
    await done;

    const stat = await fs.stat(OUT_FILE);
    const probe = await probeVideo(OUT_FILE);
    const stream = probe.streams?.[0] ?? {};
    const duration = Number(probe.format?.duration ?? 0);

    if (stat.size <= 0 || stream.width !== WIDTH || stream.height !== HEIGHT) {
      throw new Error(
        `Validation failed: size=${stat.size}, dims=${stream.width}x${stream.height}`,
      );
    }

    console.log(
      `✓ Exported ${OUT_FILE} | ${(stat.size / (1024 * 1024)).toFixed(2)} MB | ${stream.width}x${stream.height} | ${duration.toFixed(2)}s | ${stream.codec_name} (${stream.pix_fmt}, ${stream.color_space})`,
    );
  } finally {
    if (browser) await browser.close();
    if (serverProc) serverProc.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error('[capture_act4_macro] FAILED:', err);
  process.exit(1);
});
