import * as THREE from 'three';

/**
 * Ultra-quality Attack on Titan procedural VFX library:
 * - Multi-layered realistic torn-flesh regenerating slash wounds
 * - Soft volumetric steam / smoke sprite clouds
 * - Organic glossy wet arterial blood splatter decals
 * - Custom GLSL golden-white Titan Transformation Lightning Pillar
 * - AoT Thunder Spear rocket projectile + Warhammer crystal spikes
 * - Shockwave rings & metallic blade sparks
 */

export function createUltraWoundTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 256);

  // Outer bruised crimson blood smear halo
  ctx.save();
  ctx.translate(256, 128);
  ctx.scale(1.0, 0.44);
  const halo = ctx.createRadialGradient(0, 0, 18, 0, 0, 238);
  halo.addColorStop(0, 'rgba(62, 2, 4, 0.96)');
  halo.addColorStop(0.32, 'rgba(132, 8, 12, 0.80)');
  halo.addColorStop(0.62, 'rgba(98, 4, 8, 0.42)');
  halo.addColorStop(1, 'rgba(40, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, 240, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Jagged outer torn-skin rim
  ctx.fillStyle = '#330204';
  ctx.beginPath();
  ctx.moveTo(16, 128);
  for (let i = 1; i <= 14; i++) {
    const t = i / 15;
    const x = 16 + t * 480;
    const arc = Math.sin(t * Math.PI) * 58;
    const jag = Math.sin(i * 4.7) * 6;
    ctx.lineTo(x, 128 - arc + jag);
  }
  ctx.lineTo(496, 128);
  for (let i = 14; i >= 1; i--) {
    const t = i / 15;
    const x = 16 + t * 480;
    const arc = Math.sin(t * Math.PI) * 58;
    const jag = Math.cos(i * 5.3) * 6;
    ctx.lineTo(x, 128 + arc + jag);
  }
  ctx.closePath();
  ctx.fill();

  // Exposed dark deep cavity shadow
  ctx.fillStyle = '#180102';
  ctx.beginPath();
  ctx.moveTo(38, 128);
  ctx.quadraticCurveTo(256, 56, 474, 128);
  ctx.quadraticCurveTo(256, 200, 38, 128);
  ctx.closePath();
  ctx.fill();

  // Striated wet arterial red muscle tissue inside gash
  const muscleGrad = ctx.createLinearGradient(0, 82, 0, 174);
  muscleGrad.addColorStop(0, '#6e040a');
  muscleGrad.addColorStop(0.5, '#d1121c');
  muscleGrad.addColorStop(1, '#580307');
  ctx.fillStyle = muscleGrad;
  ctx.beginPath();
  ctx.moveTo(56, 128);
  ctx.quadraticCurveTo(256, 76, 456, 128);
  ctx.quadraticCurveTo(256, 180, 56, 128);
  ctx.closePath();
  ctx.fill();

  // Severed pale white-pink tendon/bone fibers crossing the cut
  ctx.strokeStyle = 'rgba(248, 214, 204, 0.72)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 11; i++) {
    const t = (i + 1) / 12;
    const x = 86 + t * 340;
    const h = Math.sin(t * Math.PI) * 28;
    ctx.lineWidth = 2 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(x - 6, 128 - h);
    ctx.quadraticCurveTo(x + (i % 2 === 0 ? 4 : -4), 128, x + 5, 128 + h);
    ctx.stroke();
  }

  // Hot glowing Titan regeneration ember seam down the center
  const ember = ctx.createLinearGradient(82, 128, 430, 128);
  ember.addColorStop(0, 'rgba(255, 86, 42, 0)');
  ember.addColorStop(0.28, 'rgba(255, 124, 62, 0.85)');
  ember.addColorStop(0.5, 'rgba(255, 224, 146, 0.98)');
  ember.addColorStop(0.72, 'rgba(255, 124, 62, 0.85)');
  ember.addColorStop(1, 'rgba(255, 86, 42, 0)');
  ctx.strokeStyle = ember;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(78, 128);
  ctx.quadraticCurveTo(256, 118, 434, 128);
  ctx.stroke();

  // Wet specular rim glint along upper cut lip
  ctx.strokeStyle = 'rgba(255, 200, 190, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(118, 102);
  ctx.quadraticCurveTo(256, 78, 394, 104);
  ctx.stroke();

  // Realistic dripping arterial blood streaks running downward
  for (let i = 0; i < 14; i++) {
    const dx = 94 + i * 24 + Math.sin(i * 3.1) * 5;
    const len = 28 + ((i * 23) % 62);
    const w = 2.5 + (i % 3) * 1.4;
    const dg = ctx.createLinearGradient(dx, 134, dx, 134 + len);
    dg.addColorStop(0, 'rgba(130, 6, 10, 0.92)');
    dg.addColorStop(0.7, 'rgba(92, 4, 8, 0.72)');
    dg.addColorStop(1, 'rgba(60, 2, 4, 0)');
    ctx.strokeStyle = dg;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(dx, 134);
    ctx.quadraticCurveTo(dx + (i % 2 === 0 ? -4 : 4), 134 + len * 0.5, dx + (i % 2 === 0 ? 2 : -2), 134 + len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSoftSteamTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  // Layered painterly translucent cloud puffs (zero harsh circle edge!)
  const lobes = [
    [128, 128, 92, 0.52],
    [94, 114, 62, 0.36],
    [164, 118, 60, 0.34],
    [118, 88, 56, 0.30],
    [142, 162, 62, 0.32],
    [98, 152, 52, 0.25],
    [162, 154, 50, 0.24],
  ];
  for (const [x, y, r, alpha] of lobes) {
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    g.addColorStop(0.55, `rgba(244, 246, 250, ${alpha * 0.5})`);
    g.addColorStop(1, 'rgba(235, 240, 246, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createUltraBloodSplatterTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 98);
  grad.addColorStop(0, 'rgba(48, 2, 4, 0.98)');
  grad.addColorStop(0.45, 'rgba(118, 7, 12, 0.92)');
  grad.addColorStop(0.78, 'rgba(92, 4, 8, 0.52)');
  grad.addColorStop(1, 'rgba(48, 2, 4, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const r = 56 + Math.sin(a * 5 + 0.4) * 20 + Math.cos(a * 9 - 0.8) * 14 + Math.sin(a * 13) * 6;
    const x = 128 + Math.cos(a) * r;
    const y = 128 + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();

  // Radiating arterial splatter rays + satellite drops
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2 + (i % 3) * 0.17;
    const d = 66 + ((i * 29) % 52);
    const rad = 2.5 + ((i * 11) % 9);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(88, 4, 8, 0.88)' : 'rgba(148, 12, 18, 0.78)';
    ctx.beginPath();
    ctx.ellipse(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, rad * 1.4, rad * 0.85, a, 0, Math.PI * 2);
    ctx.fill();
  }

  // Wet crimson sheen highlight
  const sheen = ctx.createRadialGradient(112, 110, 2, 112, 110, 36);
  sheen.addColorStop(0, 'rgba(255, 160, 150, 0.25)');
  sheen.addColorStop(1, 'rgba(255, 120, 120, 0)');
  ctx.fillStyle = sheen;
  ctx.beginPath();
  ctx.arc(112, 110, 36, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSparkTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 60);
  g.addColorStop(0, 'rgba(255, 255, 240, 1)');
  g.addColorStop(0.25, 'rgba(255, 212, 110, 0.92)');
  g.addColorStop(0.6, 'rgba(255, 124, 34, 0.35)');
  g.addColorStop(1, 'rgba(255, 60, 10, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Custom GLSL animated plasma pillar for anime Titan Transformation Lightning!
 */
export function createLightningPillarMaterial(colorHex = 0xffd54f): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uColor: { value: new THREE.Color(colorHex) },
    },
    vertexShader: `
      varying vec2 vUv;
      uniform float uTime;
      void main() {
        vUv = uv;
        vec3 pos = position;
        float jitter = sin(pos.y * 0.85 + uTime * 36.0) * 0.65 + cos(pos.y * 1.9 - uTime * 48.0) * 0.35;
        pos.x += jitter * (1.0 - uv.y * 0.35);
        pos.z += cos(pos.y * 0.72 + uTime * 31.0) * 0.55;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uColor;
      void main() {
        float stripe = pow(abs(sin(vUv.x * 18.84 + uTime * 22.0 + sin(vUv.y * 24.0 - uTime * 18.0) * 2.0)), 3.0);
        float core = pow(max(0.0, 1.0 - abs(vUv.x - 0.5) * 1.9), 1.6);
        float vFade = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.85, vUv.y);
        float alpha = (core * 0.85 + stripe * 0.65) * uIntensity * vFade;
        vec3 col = mix(uColor, vec3(1.0, 0.99, 0.92), core * 0.82);
        gl_FragColor = vec4(col * 1.5, clamp(alpha, 0.0, 0.96));
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Builds an anime-faithful Attack on Titan Thunder Spear rocket projectile.
 */
export function buildThunderSpearMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'ThunderSpear';
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd6e2, metalness: 0.9, roughness: 0.22 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x262f38, metalness: 0.65, roughness: 0.42 });
  const tipMat = new THREE.MeshStandardMaterial({
    color: 0xffd166,
    emissive: new THREE.Color(0xff8c2b),
    emissiveIntensity: 0.55,
    metalness: 0.7,
    roughness: 0.25,
  });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 1.15, 10), darkMat);
  body.rotation.x = Math.PI / 2;
  g.add(body);

  const warhead = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.34, 10), steelMat);
  warhead.rotation.x = -Math.PI / 2;
  warhead.position.z = -0.74;
  g.add(warhead);

  const fuseRing = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.014, 6, 12), tipMat);
  fuseRing.position.z = -0.52;
  g.add(fuseRing);

  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.14, 0.22), steelMat);
    const a = (i / 4) * Math.PI * 2;
    fin.position.set(Math.cos(a) * 0.085, Math.sin(a) * 0.085, 0.46);
    fin.rotation.z = a;
    g.add(fin);
  }

  const flareMat = new THREE.MeshBasicMaterial({
    color: 0xffb347,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flare = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.52, 8), flareMat);
  flare.rotation.x = Math.PI / 2;
  flare.position.z = 0.84;
  g.add(flare);

  return g;
}

/**
 * Builds a jagged crystalline spire for Warhammer Titan & Female Titan spikes.
 */
export function createCrystalSpikeMesh(
  height = 5.5,
  radius = 0.65,
  colorHex = 0xe8f9ff,
  emissiveHex = 0x52dcff
): THREE.Mesh {
  const geo = new THREE.ConeGeometry(radius, height, 6, 2);
  geo.translate(0, height * 0.48, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y > 0.2 && y < height * 0.9) {
      const n = Math.sin(i * 3.7) * 0.12 * radius;
      pos.setX(i, pos.getX(i) + n);
      pos.setZ(i, pos.getZ(i) + Math.cos(i * 4.1) * 0.12 * radius);
    }
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    emissive: new THREE.Color(emissiveHex),
    emissiveIntensity: 0.28,
    roughness: 0.12,
    metalness: 0.15,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.92,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

export function createShockwaveRingMesh(colorHex = 0x7ef5d8, inner = 0.72, outer = 1.0): THREE.Mesh {
  const geo = new THREE.RingGeometry(inner, outer, 36);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.y = 0.16;
  return m;
}
