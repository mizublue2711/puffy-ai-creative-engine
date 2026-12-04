/* Synchronous config bridge for deterministic HyperFrames sub-compositions */
window.__ACT01_CONFIG__ = {
  global: { fps: 30, width: 1920, height: 1080, backgroundColor: "#0B0D11" },
  scene01_hook: {
    duration: 3.0,
    slamScale: 2.1,
    chunk1: { lines: ["WHAT", "HAPPENS"], start: 0.0, duration: 0.5, fontSize: 160 },
    chunk2: { lines: ["IN THE", "MILLISECOND"], start: 0.5, duration: 0.5, fontSize: 160 },
    chunk3: { lines: ["AFTER", "YOU HIT"], start: 1.0, duration: 0.5, fontSize: 160 },
    triggerKey: { label: "TRIGGER", width: 680, height: 128, appearAt: 1.5, clickAt: 2.53 },
    questionMark: { size: 130, color: "#00E5FF" }
  },
  scene02_pipeline: {
    duration: 6.67,
    trackGapY: 180,
    mattressFillRatio: 0.78,
    lineGlowIntensity: 0.85,
    tracks: [
      {
        id: "track_cloud",
        name: "Cloud",
        rawImage: "assets/products/puffy_cloud_45deg_dirty.png",
        image: "assets/products/puffy_cloud_45deg_clean.png",
        prompt: ["> isolate_mattress --model=cloud", "> ground_shadow --contact=0.0cm"],
        status: "200 OK",
        color: "#00E5FF"
      },
      {
        id: "track_royal",
        name: "Royal",
        rawImage: "assets/products/puffy_royal_45deg_dirty.png",
        image: "assets/products/puffy_royal_45deg_clean.png",
        prompt: ["> isolate_mattress --model=royal", "> preserve_embroidery --strict"],
        status: "200 OK",
        color: "#00E5FF"
      },
      {
        id: "track_lux",
        name: "Lux",
        rawImage: "assets/products/puffy_lux_45deg_dirty.png",
        image: "assets/products/puffy_lux_45deg_clean.png",
        prompt: ["> isolate_mattress --model=lux", "> ground_shadow --verify"],
        status: "FAULT / ANOMALY",
        color: "#FF3366"
      }
    ]
  },
  scene03_anomaly: {
    duration: 5.83,
    rawImage: "assets/products/puffy_lux_45deg_dirty.png",
    mattressImage: "assets/products/puffy_lux_45deg_clean.png",
    shadowGapY: 52,
    alertOffsetX: 0,
    dilemmaOffsetY: 64,
    shadowOffsetCm: "+50.2cm",
    alertBadgeText: "ANOMALY: DECOUPLED SHADOW",
    dilemmaText: "What happens when you don't hit Delete...\nbut dare to press [✨ Enter to Dream]",
    hesitationDuration: 1.2,
    macroDiveDuration: 1.33
  }
};
