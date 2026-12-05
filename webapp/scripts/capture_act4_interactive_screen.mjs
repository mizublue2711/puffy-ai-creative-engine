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
const OUT_FILE = path.join(OUT_DIR, 'screen_tactile_rebound_demo.mp4');

const PREVIEW_PORT = Number(process.env.CAPTURE_PORT || 4184);
const SERVER_URL = process.env.WEBAPP_URL || `http://127.0.0.1:${PREVIEW_PORT}/`;

const WIDTH = 1920;
const HEIGHT = 1080;
const FPS = 30;
const TOTAL_FRAMES = 180; // 6.000s @ 30fps

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeInOutCubic = (t) => {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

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

async function injectMacOsCursor(page) {
  await page.evaluate(() => {
    if (document.getElementById('act4-macos-cursor')) return;
    const style = document.createElement('style');
    style.textContent = `
      #act4-macos-cursor {
        position: fixed;
        top: 0;
        left: 0;
        width: 32px;
        height: 32px;
        pointer-events: none;
        z-index: 2147483647;
        transform: translate3d(-100px, -100px, 0);
        filter: drop-shadow(0 3px 6px rgba(0, 0, 0, 0.45));
        transition: none;
      }
      #act4-macos-cursor[data-pressed="true"] svg {
        transform: scale(0.9);
      }
      #act4-click-ring {
        position: fixed;
        top: 0;
        left: 0;
        width: 44px;
        height: 44px;
        margin-left: -22px;
        margin-top: -22px;
        border-radius: 50%;
        border: 2.5px solid rgba(255, 255, 255, 0.9);
        background: rgba(56, 189, 248, 0.22);
        box-shadow: 0 0 18px rgba(56, 189, 248, 0.55);
        pointer-events: none;
        z-index: 2147483646;
        opacity: 0;
        transform: translate3d(-100px, -100px, 0) scale(0.6);
      }
    `;
    document.head.appendChild(style);

    const ring = document.createElement('div');
    ring.id = 'act4-click-ring';
    document.body.appendChild(ring);

    const cursor = document.createElement('div');
    cursor.id = 'act4-macos-cursor';
    cursor.innerHTML = `
      <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path
          d="M5.2 2.4L22.8 14.3L14.4 15.5L18.1 23.2L14.6 24.9L10.9 17.2L5.2 21.8V2.4Z"
          fill="#0B0D11"
          stroke="#FFFFFF"
          stroke-width="1.8"
          stroke-linejoin="round"
        />
      </svg>
    `;
    document.body.appendChild(cursor);
  });
}

async function updateCursorVisual(page, x, y, pressed, ringStrength = 0) {
  await page.evaluate(
    ({ x, y, pressed, ringStrength }) => {
      const cursor = document.getElementById('act4-macos-cursor');
      const ring = document.getElementById('act4-click-ring');
      if (cursor) {
        cursor.style.transform = `translate3d(${(x - 4).toFixed(1)}px, ${(y - 2).toFixed(1)}px, 0)`;
        cursor.setAttribute('data-pressed', pressed ? 'true' : 'false');
      }
      if (ring) {
        ring.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${(0.72 + ringStrength * 0.45).toFixed(3)})`;
        ring.style.opacity = ringStrength.toFixed(3);
      }
    },
    { x, y, pressed, ringStrength },
  );
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });

  let serverProc = null;
  const alreadyRunning = await isServerReachable(SERVER_URL);
  if (!alreadyRunning) {
    console.log(`[capture_act4] Starting Vite preview server on port ${PREVIEW_PORT}...`);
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
    console.log(`[capture_act4] Reusing running server at ${SERVER_URL}`);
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

    console.log(`[capture_act4] Loading ${SERVER_URL}...`);
    await page.goto(SERVER_URL, { waitUntil: 'networkidle', timeout: 60_000 });
    await page.waitForSelector('canvas', { timeout: 30_000 });
    await page.waitForTimeout(1000);

    // 1. Switch directly into Bedroom Sanctuary so Puffy Royal 14" & BedroomConfiguratorDock are visible at Frame 0
    const bedroomNavBtn = page
      .locator('.showroom-header-bar button')
      .filter({ hasText: /bedroom|sanctuary|phòng ngủ/i })
      .first();
    if (await bedroomNavBtn.isVisible().catch(() => false)) {
      await bedroomNavBtn.click();
    }

    await page.waitForSelector('.bedroom-config-dock-root', { timeout: 25_000 });

    // Ensure Puffy Royal 14" is active in the dock
    const royalBtn = page
      .locator('[aria-label="Mattress Model Variant"] button')
      .filter({ hasText: /^Royal$/i })
      .first();
    if (await royalBtn.isVisible().catch(() => false)) {
      const isSelected = await royalBtn.getAttribute('data-selected');
      if (isSelected !== 'true') {
        await royalBtn.click();
      }
    }

    // Ensure initial set is Kyoto (Zen) so clicking Milan (Royal) at f150..180 produces a clear live transition
    const kyotoBtn = page
      .locator('[aria-label="Set Presets (1-Click Pairing)"] button')
      .filter({ hasText: /kyoto/i })
      .first();
    if (await kyotoBtn.isVisible().catch(() => false)) {
      await kyotoBtn.click();
      await page.waitForTimeout(400);
      // Re-select Royal 14" after Zen Kyoto preset (Zen Kyoto defaults to Cloud)
      if (await royalBtn.isVisible().catch(() => false)) {
        await royalBtn.click();
      }
    }

    // Wait for bedroom environment, PBR textures & camera flight to settle completely
    console.log('[capture_act4] Settling Bedroom Sanctuary & Puffy Royal 14" PBR textures...');
    await page.waitForTimeout(3200);

    // Locate Modern Milan ("Milan (Royal)") button center coordinates for Frame 150..180 click
    const milanBtn = page
      .locator('[aria-label="Set Presets (1-Click Pairing)"] button')
      .filter({ hasText: /milan/i })
      .first();
    const milanBox = await milanBtn.boundingBox();
    if (!milanBox) {
      throw new Error('Could not locate "Modern Milan" button in BedroomConfiguratorDock');
    }
    const milanX = milanBox.x + milanBox.width * 0.5;
    const milanY = milanBox.y + milanBox.height * 0.5;

    // Mattress target coordinates (center of Puffy Royal 14" quilted top in Bedroom Sanctuary)
    const startX = 1360;
    const startY = 310;
    const hitX = 960;
    const hitY = 545;
    const liftX = 1130;
    const liftY = 395;

    await injectMacOsCursor(page);
    await updateCursorVisual(page, startX, startY, false, 0);
    await page.mouse.move(startX, startY);

    console.log(
      `[capture_act4] Recording ${TOTAL_FRAMES} frames (${(TOTAL_FRAMES / FPS).toFixed(1)}s @ ${FPS}fps) -> ${OUT_FILE}`,
    );
    const { proc, done } = spawnFfmpegEncoder(OUT_FILE);

    let isMouseDown = false;
    let milanClicked = false;

    for (let f = 0; f < TOTAL_FRAMES; f++) {
      let cx = startX;
      let cy = startY;
      let pressed = false;
      let ringStrength = 0;

      if (f < 30) {
        // Frame 0..29: Showcase Puffy Royal 14" + frosted BedroomConfiguratorDock
        const t = easeInOutCubic(f / 29);
        cx = lerp(startX + 40, startX, t);
        cy = lerp(startY - 20, startY, t);
      } else if (f < 60) {
        // Frame 30..59: macOS cursor glides onto mattress center, clicks down at f52 for 70mm dent
        const moveT = easeInOutCubic(clamp((f - 30) / 20, 0, 1));
        cx = lerp(startX, hitX, moveT);
        cy = lerp(startY, hitY, moveT);

        if (f < 52) {
          await page.mouse.move(cx, cy);
        } else {
          if (!isMouseDown) {
            await page.mouse.move(hitX, hitY);
            await page.mouse.down();
            isMouseDown = true;
          }
          pressed = true;
          ringStrength = clamp(1 - (f - 52) / 14, 0.25, 0.95);
        }
      } else if (f < 90) {
        // Frame 60..89: Hold click at mattress center so 70mm dent sculpts clearly on PBR diamond quilt
        cx = hitX;
        cy = hitY;
        pressed = true;
        ringStrength = 0.28 + 0.08 * Math.sin((f - 60) * 0.25);
      } else if (f < 150) {
        // Frame 90..149: Release click & lift cursor; viscoelastic rebound (damp 2.2) slowly restores surface
        if (isMouseDown) {
          await page.mouse.up();
          isMouseDown = false;
        }
        const liftT = easeInOutCubic(clamp((f - 90) / 28, 0, 1));
        cx = lerp(hitX, liftX, liftT);
        cy = lerp(hitY, liftY, liftT);
        await page.mouse.move(cx, cy);
      } else {
        // Frame 150..179: Glide to BedroomConfiguratorDock and click 'Modern Milan'
        const dockT = easeInOutCubic(clamp((f - 150) / 14, 0, 1));
        cx = lerp(liftX, milanX, dockT);
        cy = lerp(liftY, milanY, dockT);
        await page.mouse.move(cx, cy);

        if (f >= 164 && !milanClicked) {
          await page.mouse.click(milanX, milanY);
          milanClicked = true;
        }
        if (f >= 164 && f <= 169) {
          pressed = true;
          ringStrength = clamp(1 - (f - 164) / 6, 0, 0.95);
        }
      }

      await updateCursorVisual(page, cx, cy, pressed, ringStrength);

      // Let Three.js RAF tick ~33ms (1 frame at 30fps) so dent & viscoelastic rebound advance naturally
      await page.waitForTimeout(33);

      const jpegBuf = await page.screenshot({
        type: 'jpeg',
        quality: 95,
      });
      await writeToStream(proc.stdin, jpegBuf);

      if ((f + 1) % 30 === 0 || f === TOTAL_FRAMES - 1) {
        console.log(`  [capture_act4] frame ${f + 1}/${TOTAL_FRAMES}`);
      }
    }

    if (isMouseDown) {
      await page.mouse.up();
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
  console.error('[capture_act4] FAILED:', err);
  process.exit(1);
});
