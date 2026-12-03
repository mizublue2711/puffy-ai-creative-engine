import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');
const OUT_DIR = path.join(ROOT_DIR, 'pipelines/remotion/public/assets/act0/products');
const DEV_PORT = Number(process.env.CAPTURE_PORT || 4179);
const DEV_URL = `http://127.0.0.1:${DEV_PORT}/`;

const MODELS = ['cloud', 'lux', 'royal'];
const WIDTH = 1920;
const HEIGHT = 1080;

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
    console.log(`[capture_act0_products] Starting Vite dev server on port ${DEV_PORT}...`);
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
    console.log(`[capture_act0_products] Reusing running dev server at ${DEV_URL}`);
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
      viewport: { width: WIDTH, height: HEIGHT },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    page.on('pageerror', (err) => {
      console.error('[pageerror]', err.message);
    });

    console.log(`[capture_act0_products] Loading ${DEV_URL}...`);
    await page.goto(DEV_URL, { waitUntil: 'networkidle', timeout: 60_000 });

    await page.waitForFunction(
      () => typeof window.__PUFFY_ACT0_MODEL_CAPTURE__ === 'function',
      { timeout: 30_000 },
    );

    // Allow procedural textures, HDRI, and initial WebGL frames to settle
    await page.waitForTimeout(2500);

    for (const modelKey of MODELS) {
      console.log(`[capture_act0_products] Hydrating & capturing "${modelKey}" (1920x1080, hero45, FOV 60)...`);

      // Warm-up call triggers lazy PBR texture hydration (badge + sidewall maps)
      await page.evaluate(async (key) => {
        return window.__PUFFY_ACT0_MODEL_CAPTURE__(key, { width: 1920, height: 1080, fov: 60 });
      }, modelKey);

      // Wait for async TextureLoader badge/sidewall PNGs to finish loading and uploading
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(1200);

      const { cleanDataUrl, dirtyDataUrl, stats } = await page.evaluate(async (key) => {
        const cleanUrl = await window.__PUFFY_ACT0_MODEL_CAPTURE__(key, {
          width: 1920,
          height: 1080,
          fov: 60,
        });

        const cleanImg = await new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = (err) => reject(err);
          img.src = cleanUrl;
        });

        // Verify clean alpha stats (corners = 0, center = 255)
        const checkCanvas = document.createElement('canvas');
        checkCanvas.width = 1920;
        checkCanvas.height = 1080;
        const checkCtx = checkCanvas.getContext('2d');
        checkCtx.drawImage(cleanImg, 0, 0, 1920, 1080);
        const cornerTl = checkCtx.getImageData(4, 4, 1, 1).data[3];
        const cornerBr = checkCtx.getImageData(1915, 1075, 1, 1).data[3];
        const centerAlpha = checkCtx.getImageData(960, 540, 1, 1).data[3];

        // Synthesize raw studio wall/floor backdrop (#9CA3AF wall, #D1D5DB floor + subtle concrete grain & horizon seam)
        const dirtyCanvas = document.createElement('canvas');
        dirtyCanvas.width = 1920;
        dirtyCanvas.height = 1080;
        const ctx = dirtyCanvas.getContext('2d');

        const horizonY = Math.round(1080 * 0.32);

        // Upper studio wall (#9CA3AF base with subtle vertical studio falloff)
        const wallGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
        wallGrad.addColorStop(0, '#8E949E');
        wallGrad.addColorStop(0.75, '#9CA3AF');
        wallGrad.addColorStop(1, '#9399A3');
        ctx.fillStyle = wallGrad;
        ctx.fillRect(0, 0, 1920, horizonY);

        // Lower studio concrete floor (#D1D5DB base with subtle perspective gradient)
        const floorGrad = ctx.createLinearGradient(0, horizonY, 0, 1080);
        floorGrad.addColorStop(0, '#C8CDD5');
        floorGrad.addColorStop(0.25, '#D1D5DB');
        floorGrad.addColorStop(1, '#BCC2CC');
        ctx.fillStyle = floorGrad;
        ctx.fillRect(0, horizonY, 1920, 1080 - horizonY);

        // Subtle deterministic concrete/studio grain tile
        const tileSize = 256;
        const grainTile = document.createElement('canvas');
        grainTile.width = tileSize;
        grainTile.height = tileSize;
        const gCtx = grainTile.getContext('2d');
        const gData = gCtx.createImageData(tileSize, tileSize);
        let seed = 1337;
        for (let i = 0; i < gData.data.length; i += 4) {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          const v = 128 + ((seed >>> 24) % 29) - 14;
          gData.data[i] = v;
          gData.data[i + 1] = v;
          gData.data[i + 2] = v;
          gData.data[i + 3] = 18;
        }
        gCtx.putImageData(gData, 0, 0);
        const pattern = ctx.createPattern(grainTile, 'repeat');
        if (pattern) {
          ctx.fillStyle = pattern;
          ctx.fillRect(0, 0, 1920, 1080);
        }

        // Clear horizontal floor/wall seam
        ctx.fillStyle = 'rgba(75, 85, 99, 0.35)';
        ctx.fillRect(0, horizonY - 2, 1920, 4);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.fillRect(0, horizonY + 2, 1920, 2);

        // Soft studio ambient shadow beneath mattress footprint
        const shadowGrad = ctx.createRadialGradient(960, 650, 80, 960, 650, 560);
        shadowGrad.addColorStop(0, 'rgba(31, 41, 55, 0.28)');
        shadowGrad.addColorStop(0.55, 'rgba(31, 41, 55, 0.12)');
        shadowGrad.addColorStop(1, 'rgba(31, 41, 55, 0)');
        ctx.fillStyle = shadowGrad;
        ctx.save();
        ctx.translate(960, 650);
        ctx.scale(1.35, 0.42);
        ctx.translate(-960, -650);
        ctx.fillRect(300, 100, 1320, 1080);
        ctx.restore();

        // Composite pixel-perfect clean 3D mattress cutout on top
        ctx.drawImage(cleanImg, 0, 0, 1920, 1080);

        const dirtyCornerAlpha = ctx.getImageData(4, 4, 1, 1).data[3];
        return {
          cleanDataUrl: cleanUrl,
          dirtyDataUrl: dirtyCanvas.toDataURL('image/png'),
          stats: {
            width: cleanImg.width,
            height: cleanImg.height,
            cornerTl,
            cornerBr,
            centerAlpha,
            dirtyCornerAlpha,
          },
        };
      }, modelKey);

      const cleanBuf = decodePngDataUrl(cleanDataUrl);
      const dirtyBuf = decodePngDataUrl(dirtyDataUrl);

      const cleanPath = path.join(OUT_DIR, `puffy_${modelKey}_45deg_clean.png`);
      const dirtyPath = path.join(OUT_DIR, `puffy_${modelKey}_45deg_dirty.png`);

      await fs.writeFile(cleanPath, cleanBuf);
      await fs.writeFile(dirtyPath, dirtyBuf);

      console.log(
        `✓ ${modelKey}: clean=${(cleanBuf.length / 1024).toFixed(1)} KB, dirty=${(dirtyBuf.length / 1024).toFixed(1)} KB | ${stats.width}x${stats.height} | alpha(tl=${stats.cornerTl}, br=${stats.cornerBr}, center=${stats.centerAlpha}, dirtyTl=${stats.dirtyCornerAlpha})`,
      );
    }
  } finally {
    if (browser) await browser.close();
    if (devServerProc) {
      devServerProc.kill('SIGTERM');
    }
  }
}

main().catch((err) => {
  console.error('[capture_act0_products] FAILED:', err);
  process.exit(1);
});
