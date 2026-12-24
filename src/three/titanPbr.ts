import * as THREE from 'three';

interface TitanPbrTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

const texCache = new Map<string, TitanPbrTextureSet>();
let cachedContactShadowTex: THREE.CanvasTexture | null = null;

function hash2d(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Generates a linear tangent-space normal map from a grayscale height canvas using Sobel filtering.
 */
function buildNormalMapFromCanvas(heightCanvas: HTMLCanvasElement, strength: number, maxAniso: number): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, w, h).data;

  const nCanvas = document.createElement('canvas');
  nCanvas.width = w;
  nCanvas.height = h;
  const nCtx = nCanvas.getContext('2d')!;
  const dst = nCtx.createImageData(w, h);

  const sample = (px: number, py: number) => {
    const cx = (px + w) % w;
    const cy = (py + h) % h;
    return src[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      dst.data[idx] = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
      dst.data[idx + 1] = Math.round(((-dy * invLen) * 0.5 + 0.5) * 255);
      dst.data[idx + 2] = Math.round(((dz * invLen) * 0.5 + 0.5) * 255);
      dst.data[idx + 3] = 255;
    }
  }
  nCtx.putImageData(dst, 0, 0);

  const tex = new THREE.CanvasTexture(nCanvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, Math.max(1, maxAniso || 1));
  return tex;
}

function finalizeLinearTex(canvas: HTMLCanvasElement, maxAniso: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, Math.max(1, maxAniso || 1));
  return tex;
}

function finalizeColorTex(canvas: HTMLCanvasElement, maxAniso: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, Math.max(1, maxAniso || 1));
  return tex;
}

/**
 * Injects subtle vertical anatomical AO gradient + soft warm/cool subsurface rim light
 * directly into MeshStandardMaterial / MeshPhysicalMaterial while preserving full PBR shadows.
 */
export function applyTitanRimAndAoShader(
  mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  rimColorHex: number,
  rimStrength: number,
  aoBottom = 0.68,
  keyTag = 'default'
): void {
  const rimCol = new THREE.Color(rimColorHex);
  mat.customProgramCacheKey = () => `titan-pbr-${keyTag}-${rimColorHex.toString(16)}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTitanRimColor = { value: rimCol };
    shader.uniforms.uTitanRimStrength = { value: rimStrength };
    shader.uniforms.uTitanAoBottom = { value: aoBottom };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vTitanLocalY;
        varying vec3 vTitanViewPos;
        varying vec3 vTitanViewNormal;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vTitanLocalY = position.y;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 mvTitanPos = modelViewMatrix * vec4(transformed, 1.0);
        vTitanViewPos = -mvTitanPos.xyz;
        vTitanViewNormal = normalize(normalMatrix * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uTitanRimColor;
        uniform float uTitanRimStrength;
        uniform float uTitanAoBottom;
        varying float vTitanLocalY;
        varying vec3 vTitanViewPos;
        varying vec3 vTitanViewNormal;`
      )
      .replace(
        '#include <dithering_fragment>',
        `float aoGrad = mix(uTitanAoBottom, 1.06, smoothstep(-1.4, 2.2, vTitanLocalY));
        gl_FragColor.rgb *= clamp(aoGrad, 0.58, 1.08);
        vec3 nView = normalize(vTitanViewNormal);
        vec3 vDir = normalize(vTitanViewPos);
        float rimFresnel = pow(1.0 - max(dot(nView, vDir), 0.0), 2.8);
        gl_FragColor.rgb += uTitanRimColor * rimFresnel * uTitanRimStrength;
        #include <dithering_fragment>`
      );
  };
  mat.needsUpdate = true;
}

/**
 * Generates matched albedo + tangent-space normal + roughness maps for realistic exposed Titan muscle.
 */
function getMuscleTextureSet(
  cacheKey: string,
  baseHex: string,
  deepHex: string,
  fasciaHex: string,
  maxAniso: number
): TitanPbrTextureSet {
  const cached = texCache.get(cacheKey);
  if (cached) return cached;

  const size = 512;
  const cMap = document.createElement('canvas');
  cMap.width = cMap.height = size;
  const cCtx = cMap.getContext('2d')!;

  const hMap = document.createElement('canvas');
  hMap.width = hMap.height = size;
  const hCtx = hMap.getContext('2d')!;

  const rMap = document.createElement('canvas');
  rMap.width = rMap.height = size;
  const rCtx = rMap.getContext('2d')!;

  // Base fill
  cCtx.fillStyle = baseHex;
  cCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#707070';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#8d8d8d'; // ~0.55 base roughness
  rCtx.fillRect(0, 0, size, size);

  // Broad organic tissue tone variation (eliminates flat plastic look)
  for (let i = 0; i < 90; i++) {
    const x = hash2d(i, 1.3) * size;
    const y = hash2d(i, 4.7) * size;
    const r = 34 + hash2d(i, 9.1) * 52;
    const dark = i % 2 === 0;
    const g = cCtx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, dark ? 'rgba(28,4,4,0.28)' : 'rgba(224,108,92,0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    cCtx.fillStyle = g;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();

    const hg = hCtx.createRadialGradient(x, y, 2, x, y, r);
    hg.addColorStop(0, dark ? 'rgba(40,40,40,0.25)' : 'rgba(210,210,210,0.22)');
    hg.addColorStop(1, 'rgba(128,128,128,0)');
    hCtx.fillStyle = hg;
    hCtx.beginPath();
    hCtx.arc(x, y, r, 0, Math.PI * 2);
    hCtx.fill();
  }

  // Sculpted flowing anatomical muscle fiber bundles (high-frequency ridges + wet fascia valleys)
  const bundles = 28;
  for (let b = 0; b < bundles; b++) {
    const bx = (b / bundles) * size;
    const bw = size / bundles;
    const swayPhase = b * 0.65;
    for (let f = 0; f < 9; f++) {
      const fx = bx + (f / 9) * bw;
      const isEdge = f === 0;
      const isCenter = f === 4;
      const lineW = isEdge ? 2.1 : 1.35;

      cCtx.strokeStyle = isEdge ? fasciaHex : isCenter ? baseHex : deepHex;
      cCtx.globalAlpha = isEdge ? 0.34 : isCenter ? 0.25 : 0.42;
      cCtx.lineWidth = lineW;
      cCtx.beginPath();

      hCtx.strokeStyle = isEdge ? '#343434' : isCenter ? '#d2d2d2' : '#969696';
      hCtx.globalAlpha = isEdge ? 0.65 : 0.42;
      hCtx.lineWidth = isEdge ? 2.6 : 1.6;
      hCtx.beginPath();

      rCtx.strokeStyle = isEdge ? '#c8c8c8' : isCenter ? '#525252' : '#7a7a7a'; // wet ridge specular vs matte crease
      rCtx.globalAlpha = 0.45;
      rCtx.lineWidth = lineW + 0.5;
      rCtx.beginPath();

      for (let y = 0; y <= size; y += 24) {
        const dx = Math.sin(y * 0.0122 + swayPhase) * 7.5 + Math.sin(y * 0.0245 + b) * 2.5;
        const px = fx + dx;
        if (y === 0) {
          cCtx.moveTo(px, y);
          hCtx.moveTo(px, y);
          rCtx.moveTo(px, y);
        } else {
          cCtx.lineTo(px, y);
          hCtx.lineTo(px, y);
          rCtx.lineTo(px, y);
        }
      }
      cCtx.stroke();
      hCtx.stroke();
      rCtx.stroke();
    }
  }
  cCtx.globalAlpha = hCtx.globalAlpha = rCtx.globalAlpha = 1;

  // Fine glistening capillary veins crossing fascia
  for (let v = 0; v < 22; v++) {
    const startX = hash2d(v, 2.2) * size;
    const startY = hash2d(v, 6.4) * size;
    cCtx.strokeStyle = 'rgba(42, 6, 8, 0.28)';
    cCtx.lineWidth = 0.9;
    cCtx.beginPath();
    cCtx.moveTo(startX, startY);
    for (let s = 1; s <= 5; s++) {
      cCtx.lineTo(
        startX + (hash2d(v, s * 3.1) - 0.5) * 44,
        startY + s * 22
      );
    }
    cCtx.stroke();
  }

  const set: TitanPbrTextureSet = {
    map: finalizeColorTex(cMap, maxAniso),
    normalMap: buildNormalMapFromCanvas(hMap, 2.8, maxAniso),
    roughnessMap: finalizeLinearTex(rMap, maxAniso),
  };
  texCache.set(cacheKey, set);
  return set;
}

/**
 * Generates organic warm Titan skin PBR maps with subtle subcutaneous redness and micro-pores.
 */
function getSkinTextureSet(
  cacheKey: string,
  baseHex: string,
  undertoneHex: string,
  maxAniso: number
): TitanPbrTextureSet {
  const cached = texCache.get(cacheKey);
  if (cached) return cached;

  const size = 512;
  const cMap = document.createElement('canvas');
  cMap.width = cMap.height = size;
  const cCtx = cMap.getContext('2d')!;

  const hMap = document.createElement('canvas');
  hMap.width = hMap.height = size;
  const hCtx = hMap.getContext('2d')!;

  const rMap = document.createElement('canvas');
  rMap.width = rMap.height = size;
  const rCtx = rMap.getContext('2d')!;

  cCtx.fillStyle = baseHex;
  cCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#9a9a9a';
  rCtx.fillRect(0, 0, size, size);

  // Subtle dermal blotches & warm blood undertone transitions
  for (let i = 0; i < 120; i++) {
    const x = hash2d(i, 3.7) * size;
    const y = hash2d(i, 8.2) * size;
    const r = 24 + hash2d(i, 1.9) * 58;
    const g = cCtx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, i % 3 === 0 ? undertoneHex : 'rgba(255,232,216,0.09)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    cCtx.fillStyle = g;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();
  }

  // Subtle anatomical muscle shading beneath skin
  for (let i = 0; i < 42; i++) {
    const x = (i / 42) * size;
    cCtx.strokeStyle = 'rgba(72, 32, 22, 0.09)';
    cCtx.lineWidth = 4.2;
    hCtx.strokeStyle = i % 2 === 0 ? 'rgba(175,175,175,0.22)' : 'rgba(85,85,85,0.22)';
    hCtx.lineWidth = 5.5;
    rCtx.strokeStyle = i % 2 === 0 ? '#7c7c7c' : '#b2b2b2';
    rCtx.lineWidth = 4.5;
    cCtx.beginPath();
    hCtx.beginPath();
    rCtx.beginPath();
    for (let y = 0; y <= size; y += 32) {
      const px = x + Math.sin(y * 0.012 + i * 0.6) * 8;
      if (y === 0) {
        cCtx.moveTo(px, y);
        hCtx.moveTo(px, y);
        rCtx.moveTo(px, y);
      } else {
        cCtx.lineTo(px, y);
        hCtx.lineTo(px, y);
        rCtx.lineTo(px, y);
      }
    }
    cCtx.stroke();
    hCtx.stroke();
    rCtx.stroke();
  }

  // Micro skin grain
  for (let i = 0; i < 2400; i++) {
    const x = hash2d(i, 5.1) * size;
    const y = hash2d(i, 2.9) * size;
    hCtx.fillStyle = i % 2 === 0 ? 'rgba(200,200,200,0.25)' : 'rgba(60,60,60,0.25)';
    hCtx.fillRect(x, y, 2, 2);
  }

  const set: TitanPbrTextureSet = {
    map: finalizeColorTex(cMap, maxAniso),
    normalMap: buildNormalMapFromCanvas(hMap, 1.85, maxAniso),
    roughnessMap: finalizeLinearTex(rMap, maxAniso),
  };
  texCache.set(cacheKey, set);
  return set;
}

/**
 * Generates hardened bone/armor plate PBR maps with weathered pitting, fracture seams & satin edge highlights.
 */
function getArmorTextureSet(
  cacheKey: string,
  baseHex: string,
  seamHex: string,
  maxAniso: number
): TitanPbrTextureSet {
  const cached = texCache.get(cacheKey);
  if (cached) return cached;

  const size = 512;
  const cMap = document.createElement('canvas');
  cMap.width = cMap.height = size;
  const cCtx = cMap.getContext('2d')!;

  const hMap = document.createElement('canvas');
  hMap.width = hMap.height = size;
  const hCtx = hMap.getContext('2d')!;

  const rMap = document.createElement('canvas');
  rMap.width = rMap.height = size;
  const rCtx = rMap.getContext('2d')!;

  cCtx.fillStyle = baseHex;
  cCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#929292';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#6c6c6c'; // semi-gloss hardened bone
  rCtx.fillRect(0, 0, size, size);

  // Subtle calcified marbling
  for (let i = 0; i < 85; i++) {
    const x = hash2d(i, 7.1) * size;
    const y = hash2d(i, 3.3) * size;
    const r = 20 + hash2d(i, 5.9) * 44;
    const g = cCtx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(92,76,58,0.14)' : 'rgba(255,252,244,0.2)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    cCtx.fillStyle = g;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();
  }

  // Horizontal bone grain laminations & etched wear lines
  for (let i = 0; i < 36; i++) {
    const y = (i / 36) * size;
    const deep = i % 6 === 0;
    cCtx.strokeStyle = deep ? seamHex : 'rgba(88,72,54,0.18)';
    cCtx.lineWidth = deep ? 2.1 : 1.0;
    hCtx.strokeStyle = deep ? '#2c2c2c' : '#646464';
    hCtx.lineWidth = deep ? 2.8 : 1.2;
    rCtx.strokeStyle = deep ? '#d0d0d0' : '#8a8a8a';
    rCtx.lineWidth = deep ? 2.6 : 1.2;
    cCtx.beginPath();
    hCtx.beginPath();
    rCtx.beginPath();
    for (let x = 0; x <= size; x += 32) {
      const dy = Math.sin(x * 0.015 + i * 0.7) * 5;
      if (x === 0) {
        cCtx.moveTo(x, y + dy);
        hCtx.moveTo(x, y + dy);
        rCtx.moveTo(x, y + dy);
      } else {
        cCtx.lineTo(x, y + dy);
        hCtx.lineTo(x, y + dy);
        rCtx.lineTo(x, y + dy);
      }
    }
    cCtx.stroke();
    hCtx.stroke();
    rCtx.stroke();
  }

  // Fine combat chips & pitting
  for (let i = 0; i < 180; i++) {
    const x = hash2d(i, 12.1) * size;
    const y = hash2d(i, 18.4) * size;
    const r = 1.5 + hash2d(i, 1.4) * 4.5;
    hCtx.fillStyle = '#383838';
    hCtx.beginPath();
    hCtx.arc(x, y, r, 0, Math.PI * 2);
    hCtx.fill();
    rCtx.fillStyle = '#bcbcbc';
    rCtx.beginPath();
    rCtx.arc(x, y, r + 1, 0, Math.PI * 2);
    rCtx.fill();
  }

  const set: TitanPbrTextureSet = {
    map: finalizeColorTex(cMap, maxAniso),
    normalMap: buildNormalMapFromCanvas(hMap, 2.4, maxAniso),
    roughnessMap: finalizeLinearTex(rMap, maxAniso),
  };
  texCache.set(cacheKey, set);
  return set;
}

/**
 * Generates layered shaggy fur PBR maps for the Beast Titan.
 */
function getFurTextureSet(maxAniso: number): TitanPbrTextureSet {
  const key = 'beast-fur';
  const cached = texCache.get(key);
  if (cached) return cached;

  const size = 512;
  const cMap = document.createElement('canvas');
  cMap.width = cMap.height = size;
  const cCtx = cMap.getContext('2d')!;

  const hMap = document.createElement('canvas');
  hMap.width = hMap.height = size;
  const hCtx = hMap.getContext('2d')!;

  const rMap = document.createElement('canvas');
  rMap.width = rMap.height = size;
  const rCtx = rMap.getContext('2d')!;

  cCtx.fillStyle = '#311d12';
  cCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#383838';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#dcdcdc';
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 2400; i++) {
    const x = hash2d(i, 4.1) * size;
    const y = hash2d(i, 9.7) * size;
    const len = 18 + hash2d(i, 2.3) * 26;
    const dx = (hash2d(i, 7.6) - 0.5) * 9;
    const bright = i % 5 === 0;
    const dark = i % 3 === 0;

    cCtx.strokeStyle = bright ? '#6e4931' : dark ? '#1f110a' : '#4a2e1d';
    cCtx.lineWidth = bright ? 1.8 : 2.4;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(x + dx, y + len);
    cCtx.stroke();

    hCtx.strokeStyle = bright ? '#e0e0e0' : dark ? '#585858' : '#a0a0a0';
    hCtx.lineWidth = 2.4;
    hCtx.beginPath();
    hCtx.moveTo(x, y);
    hCtx.lineTo(x + dx, y + len);
    hCtx.stroke();

    rCtx.strokeStyle = bright ? '#a8a8a8' : '#eaeaea';
    rCtx.lineWidth = 2.2;
    rCtx.beginPath();
    rCtx.moveTo(x, y);
    rCtx.lineTo(x + dx, y + len);
    rCtx.stroke();
  }

  const set: TitanPbrTextureSet = {
    map: finalizeColorTex(cMap, maxAniso),
    normalMap: buildNormalMapFromCanvas(hMap, 3.0, maxAniso),
    roughnessMap: finalizeLinearTex(rMap, maxAniso),
  };
  texCache.set(key, set);
  return set;
}

/**
 * Generates cool porcelain armor PBR maps with subtle anatomical panel seams for the Warhammer Titan.
 */
function getPorcelainTextureSet(maxAniso: number): TitanPbrTextureSet {
  const key = 'warhammer-porcelain';
  const cached = texCache.get(key);
  if (cached) return cached;

  const size = 512;
  const cMap = document.createElement('canvas');
  cMap.width = cMap.height = size;
  const cCtx = cMap.getContext('2d')!;

  const hMap = document.createElement('canvas');
  hMap.width = hMap.height = size;
  const hCtx = hMap.getContext('2d')!;

  const rMap = document.createElement('canvas');
  rMap.width = rMap.height = size;
  const rCtx = rMap.getContext('2d')!;

  cCtx.fillStyle = '#d3dce8';
  cCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#989898';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#4c4c4c'; // smooth ceramic clearcoat base
  rCtx.fillRect(0, 0, size, size);

  // Subtle cool slate shading sweeps
  for (let i = 0; i < 40; i++) {
    const x = hash2d(i, 6.2) * size;
    const y = hash2d(i, 2.8) * size;
    const r = 40 + hash2d(i, 8.9) * 60;
    const g = cCtx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(130,152,182,0.18)' : 'rgba(248,252,255,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    cCtx.fillStyle = g;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();
  }

  // Sculpted Warhammer fibrous crystal plate seams
  for (let i = 0; i < 24; i++) {
    const x = (i / 24) * size;
    cCtx.strokeStyle = 'rgba(92,116,144,0.38)';
    cCtx.lineWidth = 2.0;
    hCtx.strokeStyle = '#383838';
    hCtx.lineWidth = 2.8;
    rCtx.strokeStyle = '#b4b4b4';
    rCtx.lineWidth = 2.5;
    cCtx.beginPath();
    hCtx.beginPath();
    rCtx.beginPath();
    cCtx.moveTo(x, 0);
    hCtx.moveTo(x, 0);
    rCtx.moveTo(x, 0);
    cCtx.bezierCurveTo(x + 18, 170, x - 18, 340, x, size);
    hCtx.bezierCurveTo(x + 18, 170, x - 18, 340, x, size);
    rCtx.bezierCurveTo(x + 18, 170, x - 18, 340, x, size);
    cCtx.stroke();
    hCtx.stroke();
    rCtx.stroke();
  }

  const set: TitanPbrTextureSet = {
    map: finalizeColorTex(cMap, maxAniso),
    normalMap: buildNormalMapFromCanvas(hMap, 2.2, maxAniso),
    roughnessMap: finalizeLinearTex(rMap, maxAniso),
  };
  texCache.set(key, set);
  return set;
}

export function createMusclePbrMaterial(
  key: string,
  baseHex: string,
  deepHex: string,
  fasciaHex: string,
  rimColorHex: number,
  maxAniso: number
): THREE.MeshPhysicalMaterial {
  const tex = getMuscleTextureSet(key, baseHex, deepHex, fasciaHex, maxAniso);
  const mat = new THREE.MeshPhysicalMaterial({
    map: tex.map,
    normalMap: tex.normalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: tex.roughnessMap,
    roughness: 0.72,
    metalness: 0.04,
    clearcoat: 0.28,
    clearcoatRoughness: 0.42,
  });
  applyTitanRimAndAoShader(mat, rimColorHex, 0.22, 0.66, `muscle-${key}`);
  return mat;
}

export function createSkinPbrMaterial(
  key: string,
  baseHex: string,
  undertoneHex: string,
  rimColorHex: number,
  maxAniso: number,
  roughness = 0.76
): THREE.MeshStandardMaterial {
  const tex = getSkinTextureSet(key, baseHex, undertoneHex, maxAniso);
  const mat = new THREE.MeshStandardMaterial({
    map: tex.map,
    normalMap: tex.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: tex.roughnessMap,
    roughness,
    metalness: 0.02,
  });
  applyTitanRimAndAoShader(mat, rimColorHex, 0.16, 0.7, `skin-${key}`);
  return mat;
}

export function createArmorPbrMaterial(
  key: string,
  baseHex: string,
  seamHex: string,
  rimColorHex: number,
  maxAniso: number,
  roughness = 0.56,
  metalness = 0.16
): THREE.MeshPhysicalMaterial {
  const tex = getArmorTextureSet(key, baseHex, seamHex, maxAniso);
  const mat = new THREE.MeshPhysicalMaterial({
    map: tex.map,
    normalMap: tex.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: tex.roughnessMap,
    roughness,
    metalness,
    clearcoat: 0.18,
    clearcoatRoughness: 0.36,
  });
  applyTitanRimAndAoShader(mat, rimColorHex, 0.18, 0.74, `armor-${key}`);
  return mat;
}

export function createBeastFurMaterial(maxAniso: number): THREE.MeshPhysicalMaterial {
  const tex = getFurTextureSet(maxAniso);
  const mat = new THREE.MeshPhysicalMaterial({
    map: tex.map,
    normalMap: tex.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: tex.roughnessMap,
    roughness: 0.94,
    metalness: 0.0,
    sheen: 0.55,
    sheenColor: new THREE.Color(0x8e6244),
    sheenRoughness: 0.78,
  });
  applyTitanRimAndAoShader(mat, 0xd9a066, 0.16, 0.62, 'beast-fur');
  return mat;
}

export function createPorcelainMaterial(maxAniso: number): THREE.MeshPhysicalMaterial {
  const tex = getPorcelainTextureSet(maxAniso);
  const mat = new THREE.MeshPhysicalMaterial({
    map: tex.map,
    normalMap: tex.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: tex.roughnessMap,
    roughness: 0.38,
    metalness: 0.08,
    clearcoat: 0.65,
    clearcoatRoughness: 0.24,
  });
  applyTitanRimAndAoShader(mat, 0x89ecff, 0.24, 0.76, 'warhammer-porcelain');
  return mat;
}

/**
 * Adds a grounded radial contact shadow disc underneath a Titan so feet/limbs never look floaty.
 */
export function attachContactShadow(root: THREE.Group, radius: number, opacity = 0.44): THREE.Mesh {
  if (!cachedContactShadowTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    g.addColorStop(0, 'rgba(6,8,12,0.92)');
    g.addColorStop(0.5, 'rgba(6,8,12,0.45)');
    g.addColorStop(1, 'rgba(6,8,12,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    cachedContactShadowTex = new THREE.CanvasTexture(c);
  }
  const geo = new THREE.CircleGeometry(radius, 28);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: cachedContactShadowTex,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'GroundContactShadow';
  mesh.position.y = 0.04;
  root.add(mesh);
  return mesh;
}
