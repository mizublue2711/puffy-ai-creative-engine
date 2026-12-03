import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');
const OUT_DIR = path.join(ROOT_DIR, 'pipelines/remotion/public/assets/act1');
const DEV_PORT = Number(process.env.CAPTURE_PORT || 4179);
const DEV_URL = `http://127.0.0.1:${DEV_PORT}/`;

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

function decodePngDataUrl(dataUrl) {
  const prefix = 'data:image/png;base64,';
  if (!dataUrl.startsWith(prefix)) {
    throw new Error(`Expected PNG data URL, received: ${dataUrl.slice(0, 64)}`);
  }
  return Buffer.from(dataUrl.slice(prefix.length), 'base64');
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });

  let devServerProc = null;
  const alreadyRunning = await isServerReachable(DEV_URL);
  if (!alreadyRunning) {
    console.log(`[capture_act1_passes] Starting Vite dev server on port ${DEV_PORT}...`);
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
    console.log(`[capture_act1_passes] Reusing running dev server at ${DEV_URL}`);
  }

  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      args: [
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-webgl',
        '--ignore-gpu-blocklist',
      ],
    });

    const context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    page.on('pageerror', (err) => {
      console.error('[pageerror]', err.message);
    });

    console.log(`[capture_act1_passes] Loading ${DEV_URL}...`);
    await page.goto(DEV_URL, { waitUntil: 'networkidle', timeout: 60_000 });

    await page.waitForFunction(
      () => typeof window.__PUFFY_ACT1_CAPTURE__ === 'function',
      { timeout: 30_000 },
    );

    // Allow procedural textures, HDRI, and initial WebGL frames to settle
    await page.waitForTimeout(2500);

    console.log('[capture_act1_passes] Executing synchronous 3-pass capture (1920x1080, hero45, FOV 60)...');
    const result = await page.evaluate(async () => {
      return window.__PUFFY_ACT1_CAPTURE__({ width: 1920, height: 1080, fov: 60 });
    });

    const entries = [
      ['pass01_meadow_clean.png', result.pass01_meadow_clean],
      ['pass02_sheep_flock.png', result.pass02_sheep_flock],
      ['pass03_mattress_pad.png', result.pass03_mattress_pad],
    ];

    for (const [filename, dataUrl] of entries) {
      const buf = decodePngDataUrl(dataUrl);
      const outPath = path.join(OUT_DIR, filename);
      await fs.writeFile(outPath, buf);
      console.log(`✓ Wrote ${outPath} (${(buf.length / 1024).toFixed(1)} KB)`);
    }
  } finally {
    if (browser) await browser.close();
    if (devServerProc) {
      devServerProc.kill('SIGTERM');
    }
  }
}

main().catch((err) => {
  console.error('[capture_act1_passes] FAILED:', err);
  process.exit(1);
});
