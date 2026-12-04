/**
 * LegoSpatialTuner — Reusable on-canvas GUI tuner & Dual-Canvas Audit HUD
 * for HyperFrames parametric stages (1920x1080 @ 30fps).
 *
 * Usage:
 *   window.LegoSpatialTuner.init({
 *     params: { offsetX: 0, offsetY: 0, scale: 1, gap: 24, padding: 48 },
 *     schema: {
 *       offsetX: { min: -400, max: 400, step: 1, label: 'Offset X' },
 *       offsetY: { min: -400, max: 400, step: 1, label: 'Offset Y' },
 *       scale:   { min: 0.25, max: 2.0, step: 0.01, label: 'Scale' },
 *       gap:     { min: 0, max: 160, step: 1, label: 'Gap' },
 *       padding: { min: 0, max: 200, step: 1, label: 'Padding' },
 *     },
 *     targetSelector: '[data-tuner-target]',
 *     onChange: (nextParams) => { ... }
 *   });
 */
(function (global) {
  'use strict';

  const TWEAKPANE_CDN = 'https://cdn.jsdelivr.net/npm/tweakpane@4.0.5/dist/tweakpane.min.js';

  const DEFAULT_PARAMS = {
    offsetX: 0,
    offsetY: 0,
    scale: 1,
    gap: 24,
    padding: 48,
    auditHud: false,
  };

  const DEFAULT_SCHEMA = {
    offsetX: { min: -600, max: 600, step: 1, label: 'Offset X (px)' },
    offsetY: { min: -400, max: 400, step: 1, label: 'Offset Y (px)' },
    scale: { min: 0.25, max: 2.5, step: 0.01, label: 'Scale' },
    gap: { min: 0, max: 200, step: 1, label: 'Gap (px)' },
    padding: { min: 0, max: 240, step: 1, label: 'Padding (px)' },
  };

  function injectStyles() {
    if (document.getElementById('lego-spatial-tuner-styles')) return;
    const style = document.createElement('style');
    style.id = 'lego-spatial-tuner-styles';
    style.textContent = `
      #lego-tuner-dock {
        position: fixed;
        top: 16px;
        right: 16px;
        z-index: 99999;
        width: 296px;
        background: rgba(11, 13, 17, 0.78);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        border: 1px solid rgba(0, 229, 255, 0.28);
        border-radius: 10px;
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55);
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        color: #E6F1FF;
        overflow: hidden;
        transition: opacity 0.18s ease, transform 0.18s ease;
      }
      #lego-tuner-dock.is-collapsed #lego-tuner-body {
        display: none;
      }
      #lego-tuner-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 8px 12px;
        background: rgba(0, 229, 255, 0.08);
        border-bottom: 1px solid rgba(0, 229, 255, 0.18);
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        cursor: pointer;
        user-select: none;
      }
      #lego-tuner-header span.badge {
        color: #00E5FF;
      }
      #lego-tuner-toggle {
        background: transparent;
        border: 1px solid rgba(0, 229, 255, 0.35);
        color: #00E5FF;
        border-radius: 4px;
        font-size: 10px;
        padding: 2px 6px;
        cursor: pointer;
      }
      #lego-tuner-body {
        padding: 8px;
      }
      #lego-tuner-actions {
        display: flex;
        gap: 6px;
        margin-top: 8px;
      }
      .lego-tuner-btn {
        flex: 1;
        padding: 7px 10px;
        border-radius: 6px;
        border: 1px solid rgba(0, 229, 255, 0.4);
        background: rgba(0, 229, 255, 0.12);
        color: #E6F1FF;
        font-family: inherit;
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
        transition: background 0.15s ease;
      }
      .lego-tuner-btn:hover {
        background: rgba(0, 229, 255, 0.24);
      }
      #lego-audit-hud {
        position: fixed;
        inset: 0;
        width: 1920px;
        height: 1080px;
        pointer-events: none;
        z-index: 99990;
        display: none;
      }
      #lego-audit-hud.is-active {
        display: block;
      }
      #lego-audit-grid {
        position: absolute;
        inset: 0;
        background-image:
          linear-gradient(to right, rgba(0, 229, 255, 0.10) 1px, transparent 1px),
          linear-gradient(to bottom, rgba(0, 229, 255, 0.10) 1px, transparent 1px);
        background-size: 50px 50px;
      }
      #lego-audit-axis-x {
        position: absolute;
        left: 960px;
        top: 0;
        bottom: 0;
        width: 1px;
        background: rgba(255, 64, 129, 0.75);
      }
      #lego-audit-axis-y {
        position: absolute;
        top: 540px;
        left: 0;
        right: 0;
        height: 1px;
        background: rgba(255, 64, 129, 0.45);
      }
      #lego-audit-axis-label {
        position: absolute;
        left: 966px;
        top: 10px;
        font-family: ui-monospace, monospace;
        font-size: 11px;
        color: #FF4081;
        background: rgba(11, 13, 17, 0.85);
        padding: 2px 6px;
        border-radius: 4px;
      }
      .lego-bbox-overlay {
        position: absolute;
        border: 1px dashed #00E5FF;
        background: rgba(0, 229, 255, 0.04);
        box-sizing: border-box;
      }
      .lego-bbox-label {
        position: absolute;
        top: -20px;
        left: 0;
        background: rgba(11, 13, 17, 0.9);
        color: #00E5FF;
        border: 1px solid rgba(0, 229, 255, 0.4);
        font-family: ui-monospace, monospace;
        font-size: 10px;
        padding: 1px 5px;
        border-radius: 3px;
        white-space: nowrap;
      }
    `;
    document.head.appendChild(style);
  }

  function createAuditHud() {
    let hud = document.getElementById('lego-audit-hud');
    if (hud) return hud;

    hud = document.createElement('div');
    hud.id = 'lego-audit-hud';
    hud.innerHTML = `
      <div id="lego-audit-grid"></div>
      <div id="lego-audit-axis-x"></div>
      <div id="lego-audit-axis-y"></div>
      <div id="lego-audit-axis-label">X: 960px | Y: 540px | 50px Grid</div>
      <div id="lego-audit-bboxes"></div>
    `;
    document.body.appendChild(hud);
    return hud;
  }

  function refreshBBoxes(targetSelector) {
    const container = document.getElementById('lego-audit-bboxes');
    const hud = document.getElementById('lego-audit-hud');
    if (!container || !hud || !hud.classList.contains('is-active')) return;

    container.innerHTML = '';
    const targets = document.querySelectorAll(targetSelector || '[data-tuner-target]');
    targets.forEach((el, idx) => {
      const rect = el.getBoundingClientRect();
      const id = el.getAttribute('data-tuner-id') || el.id || `node-${idx}`;
      const box = document.createElement('div');
      box.className = 'lego-bbox-overlay';
      box.style.left = `${rect.left}px`;
      box.style.top = `${rect.top}px`;
      box.style.width = `${rect.width}px`;
      box.style.height = `${rect.height}px`;

      const label = document.createElement('div');
      label.className = 'lego-bbox-label';
      label.textContent = `${id} | x:${Math.round(rect.left)} y:${Math.round(rect.top)} w:${Math.round(rect.width)} h:${Math.round(rect.height)}`;
      box.appendChild(label);
      container.appendChild(box);
    });
  }

  function applyDefaultTransform(params, targetSelector) {
    const targets = document.querySelectorAll(targetSelector || '[data-tuner-target]');
    targets.forEach((el) => {
      el.style.transform = `translate3d(${params.offsetX}px, ${params.offsetY}px, 0) scale(${params.scale})`;
      el.style.gap = `${params.gap}px`;
      el.style.padding = `${params.padding}px`;
    });
  }

  async function init(options = {}) {
    injectStyles();
    const params = Object.assign({}, DEFAULT_PARAMS, options.params || {});
    const schema = Object.assign({}, DEFAULT_SCHEMA, options.schema || {});
    const targetSelector = options.targetSelector || '[data-tuner-target]';
    const onChange = typeof options.onChange === 'function' ? options.onChange : null;

    const hud = createAuditHud();

    // Build floating dock
    let dock = document.getElementById('lego-tuner-dock');
    if (dock) dock.remove();
    dock = document.createElement('div');
    dock.id = 'lego-tuner-dock';
    dock.innerHTML = `
      <div id="lego-tuner-header">
        <span class="badge">Spatial Tuner HUD</span>
        <button id="lego-tuner-toggle" type="button" title="Toggle Dock (H)">H</button>
      </div>
      <div id="lego-tuner-body">
        <div id="lego-tuner-pane"></div>
        <div id="lego-tuner-actions">
          <button id="lego-copy-json" class="lego-tuner-btn" type="button">📋 Copy Config JSON</button>
        </div>
      </div>
    `;
    document.body.appendChild(dock);

    const toggleCollapse = () => dock.classList.toggle('is-collapsed');
    document.getElementById('lego-tuner-toggle').addEventListener('click', (e) => {
      e.stopPropagation();
      toggleCollapse();
    });
    document.getElementById('lego-tuner-header').addEventListener('click', toggleCollapse);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'h' || e.key === 'H') {
        if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
        toggleCollapse();
      }
    });

    const syncState = () => {
      hud.classList.toggle('is-active', Boolean(params.auditHud));
      if (onChange) {
        onChange({ ...params });
      } else {
        applyDefaultTransform(params, targetSelector);
      }
      refreshBBoxes(targetSelector);
    };

    const copyBtn = document.getElementById('lego-copy-json');
    copyBtn.addEventListener('click', async () => {
      const exportObj = { ...params };
      delete exportObj.auditHud;
      const jsonText = JSON.stringify(exportObj, null, 2);
      try {
        await navigator.clipboard.writeText(jsonText);
        copyBtn.textContent = '✅ Copied JSON!';
      } catch (_err) {
        console.log('[LegoSpatialTuner Config JSON]', jsonText);
        copyBtn.textContent = '📋 Logged to Console';
      }
      setTimeout(() => {
        copyBtn.textContent = '📋 Copy Config JSON';
      }, 1600);
    });

    // Load Tweakpane v4 ESM
    const paneMount = document.getElementById('lego-tuner-pane');
    try {
      const { Pane } = await import(TWEAKPANE_CDN);
      const pane = new Pane({ container: paneMount });

      Object.keys(schema).forEach((key) => {
        if (!(key in params)) return;
        const cfg = schema[key];
        pane.addBinding(params, key, cfg).on('change', syncState);
      });

      pane.addBinding(params, 'auditHud', { label: 'Audit HUD (50px)' }).on('change', syncState);
    } catch (err) {
      // Fallback lightweight native sliders if CDN is unreachable
      paneMount.innerHTML = '<div style="font-size:10px;color:#94A3B8;margin-bottom:6px;">Offline fallback controls</div>';
      Object.keys(schema).forEach((key) => {
        if (!(key in params)) return;
        const cfg = schema[key];
        const row = document.createElement('label');
        row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;font-size:11px;margin:4px 0;gap:8px;';
        row.innerHTML = `<span>${cfg.label || key}</span><input type="range" min="${cfg.min}" max="${cfg.max}" step="${cfg.step}" value="${params[key]}" style="width:130px;">`;
        row.querySelector('input').addEventListener('input', (e) => {
          params[key] = parseFloat(e.target.value);
          syncState();
        });
        paneMount.appendChild(row);
      });
      const hudRow = document.createElement('label');
      hudRow.style.cssText = 'display:flex;justify-content:space-between;align-items:center;font-size:11px;margin-top:6px;';
      hudRow.innerHTML = `<span>Audit HUD (50px)</span><input type="checkbox" ${params.auditHud ? 'checked' : ''}>`;
      hudRow.querySelector('input').addEventListener('change', (e) => {
        params.auditHud = e.target.checked;
        syncState();
      });
      paneMount.appendChild(hudRow);
    }

    syncState();
    return { params, refreshBBoxes: () => refreshBBoxes(targetSelector) };
  }

  global.LegoSpatialTuner = { init };
})(window);
