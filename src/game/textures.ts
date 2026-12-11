import * as THREE from 'three';

export interface ProceduralTextures {
  asphalt: THREE.CanvasTexture;
  asphaltNormal: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  skyscraper: THREE.CanvasTexture;
  skyscraperNormal: THREE.CanvasTexture;
  artDeco: THREE.CanvasTexture;
  sand: THREE.CanvasTexture;
  sandNormal: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  grassNormal: THREE.CanvasTexture;
  rockNormal: THREE.CanvasTexture;
  oceanNormal: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  chevronRamp: THREE.CanvasTexture;
  dispose: () => void;
}

function configureTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  srgb = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

// Converts a grayscale height canvas into a tangent-space normal map canvas
function heightToNormalCanvas(heightCanvas: HTMLCanvasElement, strength = 2.0): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hctx = heightCanvas.getContext('2d')!;
  const src = hctx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const octx = outCanvas.getContext('2d')!;
  const out = octx.createImageData(w, h);
  const dst = out.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const u = sample(x, y - 1);
      const d = sample(x, y + 1);

      const dx = (l - r) * strength;
      const dy = (u - d) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  octx.putImageData(out, 0, 0);
  return outCanvas;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  const aniso = Math.max(1, Math.min(maxAnisotropy, 8));

  // 1. Realistic Asphalt Albedo + Micro-Aggregate Height + Wet-Look Puddle Roughness
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 512;
  roadCanvas.height = 512;
  const rctx = roadCanvas.getContext('2d')!;

  const roadHeight = document.createElement('canvas');
  roadHeight.width = 512;
  roadHeight.height = 512;
  const rhctx = roadHeight.getContext('2d')!;

  const roadRough = document.createElement('canvas');
  roadRough.width = 512;
  roadRough.height = 512;
  const ructx = roadRough.getContext('2d')!;

  rctx.fillStyle = '#13151b';
  rctx.fillRect(0, 0, 512, 512);
  rhctx.fillStyle = '#808080';
  rhctx.fillRect(0, 0, 512, 512);
  ructx.fillStyle = '#d4d4d4'; // ~0.83 roughness base
  ructx.fillRect(0, 0, 512, 512);

  // Fine asphalt stone grain
  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 16 + Math.floor(Math.random() * 18);
    rctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    rctx.fillRect(x, y, 2, 2);

    const hv = 90 + Math.floor(Math.random() * 85);
    rhctx.fillStyle = `rgb(${hv},${hv},${hv})`;
    rhctx.fillRect(x, y, 2, 2);
  }

  // Polished tire tracks + realistic damp sheen patches (reflects neon & sunset!)
  for (let p = 0; p < 12; p++) {
    const px = 60 + Math.random() * 392;
    const py = Math.random() * 512;
    const rad = 34 + Math.random() * 58;
    const g = ructx.createRadialGradient(px, py, 4, px, py, rad);
    g.addColorStop(0, 'rgba(30, 30, 30, 0.85)'); // glossy damp patch
    g.addColorStop(0.6, 'rgba(75, 75, 75, 0.45)');
    g.addColorStop(1, 'rgba(212, 212, 212, 0)');
    ructx.fillStyle = g;
    ructx.beginPath();
    ructx.arc(px, py, rad, 0, Math.PI * 2);
    ructx.fill();

    const ag = rctx.createRadialGradient(px, py, 4, px, py, rad);
    ag.addColorStop(0, 'rgba(6, 8, 12, 0.5)');
    ag.addColorStop(1, 'rgba(6, 8, 12, 0)');
    rctx.fillStyle = ag;
    rctx.beginPath();
    rctx.arc(px, py, rad, 0, Math.PI * 2);
    rctx.fill();
  }

  // Subtle tire wear lanes
  rctx.fillStyle = 'rgba(6, 7, 10, 0.3)';
  rctx.fillRect(88, 0, 46, 512);
  rctx.fillRect(190, 0, 46, 512);
  rctx.fillRect(276, 0, 46, 512);
  rctx.fillRect(378, 0, 46, 512);

  // Weathered double yellow center line
  rctx.fillStyle = '#b58900';
  rctx.fillRect(249, 0, 5, 512);
  rctx.fillRect(258, 0, 5, 512);

  // Dashed lane lines
  rctx.fillStyle = 'rgba(203, 213, 225, 0.68)';
  for (let y = 14; y < 512; y += 64) {
    rctx.fillRect(132, y, 5, 32);
    rctx.fillRect(375, y, 5, 32);
  }
  // Edge lines
  rctx.fillStyle = 'rgba(203, 213, 225, 0.72)';
  rctx.fillRect(14, 0, 6, 512);
  rctx.fillRect(492, 0, 6, 512);

  const asphalt = configureTexture(roadCanvas, aniso, 1, 16, true);
  const asphaltNormal = configureTexture(heightToNormalCanvas(roadHeight, 2.5), aniso, 1, 16, false);
  const asphaltRoughness = configureTexture(roadRough, aniso, 1, 16, false);

  // 2. Weathered Sidewalk Concrete Grid
  const swCanvas = document.createElement('canvas');
  swCanvas.width = 256;
  swCanvas.height = 256;
  const sctx = swCanvas.getContext('2d')!;
  sctx.fillStyle = '#5e646e';
  sctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const v = 78 + Math.floor(Math.random() * 26);
    sctx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
    sctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  sctx.strokeStyle = 'rgba(25, 29, 36, 0.55)';
  sctx.lineWidth = 3;
  for (let p = 0; p <= 256; p += 64) {
    sctx.beginPath();
    sctx.moveTo(p, 0);
    sctx.lineTo(p, 256);
    sctx.stroke();
    sctx.beginPath();
    sctx.moveTo(0, p);
    sctx.lineTo(256, p);
    sctx.stroke();
  }
  const sidewalk = configureTexture(swCanvas, aniso, 4, 4, true);

  // 3. Modern Glass Skyscraper Curtain Wall + Architectural Mullion Normal Map
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 512;
  skyCanvas.height = 512;
  const kctx = skyCanvas.getContext('2d')!;

  const skyHeight = document.createElement('canvas');
  skyHeight.width = 512;
  skyHeight.height = 512;
  const khctx = skyHeight.getContext('2d')!;

  kctx.fillStyle = '#0d1422';
  kctx.fillRect(0, 0, 512, 512);
  khctx.fillStyle = '#e0e0e0';
  khctx.fillRect(0, 0, 512, 512);

  const cols = 8;
  const rows = 16;
  const cw = 512 / cols;
  const rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cw + 5;
      const y = r * rh + 4;
      const w = cw - 10;
      const h = rh - 8;

      khctx.fillStyle = '#404040';
      khctx.fillRect(x, y, w, h);

      const lit = Math.random();
      if (lit > 0.72) {
        const wg = kctx.createLinearGradient(x, y, x, y + h);
        const topCol = lit > 0.9 ? '#d9b978' : lit > 0.81 ? '#7bb3cf' : '#c08497';
        const botCol = lit > 0.9 ? '#785016' : lit > 0.81 ? '#1e4a66' : '#58223a';
        wg.addColorStop(0, topCol);
        wg.addColorStop(1, botCol);
        kctx.fillStyle = wg;
      } else {
        kctx.fillStyle = '#131d2e';
      }
      kctx.fillRect(x, y, w, h);
    }
  }
  kctx.fillStyle = '#090e18';
  for (let r = 0; r <= rows; r++) {
    kctx.fillRect(0, r * rh - 2, 512, 4);
  }
  const skyscraper = configureTexture(skyCanvas, aniso, 1, 2, true);
  const skyscraperNormal = configureTexture(heightToNormalCanvas(skyHeight, 3.2), aniso, 1, 2, false);

  // 4. Art Deco Ocean Drive Hotel Facade (Muted warm limestone & recessed windows)
  const decoCanvas = document.createElement('canvas');
  decoCanvas.width = 512;
  decoCanvas.height = 512;
  const dctx = decoCanvas.getContext('2d')!;
  dctx.fillStyle = '#b9ab9e';
  dctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4500; i++) {
    const v = 162 + Math.floor(Math.random() * 22);
    dctx.fillStyle = `rgb(${v},${v - 8},${v - 16})`;
    dctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  dctx.fillStyle = '#be5a7d';
  dctx.fillRect(0, 14, 512, 14);
  dctx.fillStyle = '#298396';
  dctx.fillRect(0, 482, 512, 16);
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 6; c++) {
      const y = 50 + r * 72;
      const x = 18 + c * 80;
      dctx.fillStyle = Math.random() > 0.56 ? '#caab5c' : '#1b2432';
      dctx.fillRect(x, y, 52, 46);
      dctx.strokeStyle = '#64748b';
      dctx.lineWidth = 3;
      dctx.strokeRect(x - 2, y - 2, 56, 50);
    }
  }
  const artDeco = configureTexture(decoCanvas, aniso, 1, 1, true);

  // 5. Natural Damp/Dry Leonida Beach Sand + Wind-Rippled Sand Normal Map
  const sandCanvas = document.createElement('canvas');
  sandCanvas.width = 256;
  sandCanvas.height = 256;
  const nctx = sandCanvas.getContext('2d')!;
  nctx.fillStyle = '#c2a678';
  nctx.fillRect(0, 0, 256, 256);

  const sandH = document.createElement('canvas');
  sandH.width = 256;
  sandH.height = 256;
  const shHctx = sandH.getContext('2d')!;
  const sHImg = shHctx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const u = (x / 256) * Math.PI * 2;
      const v = (y / 256) * Math.PI * 2;
      const ripple = Math.sin(u * 6 + Math.sin(v * 2) * 1.4) * 0.25 + (Math.random() - 0.5) * 0.2 + 0.5;
      const val = Math.max(0, Math.min(255, Math.round(ripple * 255)));
      const idx = (y * 256 + x) * 4;
      sHImg.data[idx] = val;
      sHImg.data[idx + 1] = val;
      sHImg.data[idx + 2] = val;
      sHImg.data[idx + 3] = 255;
    }
  }
  shHctx.putImageData(sHImg, 0, 0);

  for (let i = 0; i < 8000; i++) {
    const shade = Math.random() > 0.45 ? '#b39567' : '#d2b88c';
    nctx.fillStyle = shade;
    nctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const sand = configureTexture(sandCanvas, aniso, 12, 24, true);
  const sandNormal = configureTexture(heightToNormalCanvas(sandH, 1.8), aniso, 12, 24, false);

  // 5b. Tropical Island Foliage / Turf Albedo + Micro-Blade Normal Map
  const grassCanvas = document.createElement('canvas');
  grassCanvas.width = 256;
  grassCanvas.height = 256;
  const gctx = grassCanvas.getContext('2d')!;
  gctx.fillStyle = '#255c32';
  gctx.fillRect(0, 0, 256, 256);

  const grassH = document.createElement('canvas');
  grassH.width = 256;
  grassH.height = 256;
  const ghctx = grassH.getContext('2d')!;
  ghctx.fillStyle = '#808080';
  ghctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 9500; i++) {
    const gx = Math.random() * 256;
    const gy = Math.random() * 256;
    const r = 24 + Math.floor(Math.random() * 26);
    const g = 74 + Math.floor(Math.random() * 48);
    const b = 34 + Math.floor(Math.random() * 26);
    gctx.fillStyle = `rgb(${r},${g},${b})`;
    gctx.fillRect(gx, gy, 2, 3);

    const hv = 85 + Math.floor(Math.random() * 110);
    ghctx.fillStyle = `rgb(${hv},${hv},${hv})`;
    ghctx.fillRect(gx, gy, 2, 3);
  }
  const grass = configureTexture(grassCanvas, aniso, 12, 12, true);
  const grassNormal = configureTexture(heightToNormalCanvas(grassH, 2.2), aniso, 12, 12, false);

  // 5c. Limestone Cliff & Ancient Ruin Crag Normal Map
  const rockH = document.createElement('canvas');
  rockH.width = 256;
  rockH.height = 256;
  const rkhctx = rockH.getContext('2d')!;
  const rkImg = rkhctx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const u = (x / 256) * Math.PI * 2;
      const v = (y / 256) * Math.PI * 2;
      const strata =
        Math.sin(v * 5 + Math.sin(u * 2) * 0.8) * 0.3 +
        Math.cos(u * 7 - v * 3) * 0.22 +
        (Math.random() - 0.5) * 0.18 +
        0.5;
      const val = Math.max(0, Math.min(255, Math.round(strata * 255)));
      const idx = (y * 256 + x) * 4;
      rkImg.data[idx] = val;
      rkImg.data[idx + 1] = val;
      rkImg.data[idx + 2] = val;
      rkImg.data[idx + 3] = 255;
    }
  }
  rkhctx.putImageData(rkImg, 0, 0);
  const rockNormal = configureTexture(heightToNormalCanvas(rockH, 3.0), aniso, 4, 4, false);

  // 6. Multi-Scale Procedural Ocean Ripple Normal Map (linear space)
  const oceanH = document.createElement('canvas');
  oceanH.width = 256;
  oceanH.height = 256;
  const ohctx = oceanH.getContext('2d')!;
  const oImg = ohctx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const u = (x / 256) * Math.PI * 2;
      const v = (y / 256) * Math.PI * 2;
      const h =
        Math.sin(u * 3 + v * 2) * 0.26 +
        Math.cos(u * 5 - v * 4) * 0.22 +
        Math.sin(u * 9 + v * 7) * 0.14 +
        Math.cos(u * 14 - v * 11) * 0.08 +
        0.5;
      const val = Math.max(0, Math.min(255, Math.round(h * 255)));
      const idx = (y * 256 + x) * 4;
      oImg.data[idx] = val;
      oImg.data[idx + 1] = val;
      oImg.data[idx + 2] = val;
      oImg.data[idx + 3] = 255;
    }
  }
  ohctx.putImageData(oImg, 0, 0);
  const oceanNormal = configureTexture(heightToNormalCanvas(oceanH, 3.1), aniso, 18, 28, false);

  // 7. Soft Radial Contact Shadow
  const shadCanvas = document.createElement('canvas');
  shadCanvas.width = 128;
  shadCanvas.height = 128;
  const shctx = shadCanvas.getContext('2d')!;
  const grad = shctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.38)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  shctx.fillStyle = grad;
  shctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  // 8. Stunt Ramp Chevron Texture
  const rampCanvas = document.createElement('canvas');
  rampCanvas.width = 256;
  rampCanvas.height = 256;
  const rmctx = rampCanvas.getContext('2d')!;
  rmctx.fillStyle = '#1e293b';
  rmctx.fillRect(0, 0, 256, 256);
  rmctx.strokeStyle = '#f43f5e';
  rmctx.lineWidth = 18;
  for (let y = 32; y < 256; y += 64) {
    rmctx.beginPath();
    rmctx.moveTo(28, y + 36);
    rmctx.lineTo(128, y);
    rmctx.lineTo(228, y + 36);
    rmctx.stroke();
  }
  const chevronRamp = configureTexture(rampCanvas, aniso, 1, 2, true);

  return {
    asphalt,
    asphaltNormal,
    asphaltRoughness,
    sidewalk,
    skyscraper,
    skyscraperNormal,
    artDeco,
    sand,
    sandNormal,
    grass,
    grassNormal,
    rockNormal,
    oceanNormal,
    contactShadow,
    chevronRamp,
    dispose: () => {
      asphalt.dispose();
      asphaltNormal.dispose();
      asphaltRoughness.dispose();
      sidewalk.dispose();
      skyscraper.dispose();
      skyscraperNormal.dispose();
      artDeco.dispose();
      sand.dispose();
      sandNormal.dispose();
      grass.dispose();
      grassNormal.dispose();
      rockNormal.dispose();
      oceanNormal.dispose();
      contactShadow.dispose();
      chevronRamp.dispose();
    },
  };
}
