export type AutoRigMode = 'humanoid' | 'quadruped';

export type AutoRigBoneGroup =
  | 'spine'
  | 'head'
  | 'l_arm'
  | 'r_arm'
  | 'l_leg'
  | 'r_leg'
  | 'fl_leg'
  | 'fr_leg'
  | 'bl_leg'
  | 'br_leg'
  | 'tail';

export interface AutoRigBounds {
  width: number;
  height: number;
  depth: number;
}

export interface AutoRigBoneSpec {
  name: string;
  parentIndex: number; // -1 for root
  pos: [number, number, number];
  end: [number, number, number];
  radius: number;
  group: AutoRigBoneGroup;
  side: -1 | 0 | 1;
}

export interface VertexSkinResult {
  indices: [number, number, number, number];
  weights: [number, number, number, number];
}

export function detectPreferredRigMode(bounds: AutoRigBounds): AutoRigMode {
  const h = Math.max(0.001, bounds.height);
  if (bounds.depth / h >= 0.92 && bounds.width / h < 1.15) {
    return 'quadruped';
  }
  return 'humanoid';
}

export interface UprightDetectionResult {
  rx: number;
  ry: number;
  rz: number;
  wasRotated: boolean;
  reason: 'already_upright' | 'lying_z_neg_head' | 'lying_z_pos_head' | 'lying_x_neg_head' | 'lying_x_pos_head';
}

/**
 * Detects if a humanoid GLB was exported lying flat on its back or stomach (e.g., Z-up
 * Blender/Sketchfab exports where Y is chest thickness instead of height) and computes
 * the exact right-handed XYZ Euler rotation (in degrees) to stand it upright (+Y up)
 * with the wider shoulder/arm half pointing UP and the narrower feet half DOWN.
 */
export function detectUprightRotationDeg(
  points: ReadonlyArray<readonly [number, number, number]>
): UprightDetectionResult {
  if (points.length === 0) {
    return { rx: 0, ry: 0, rz: 0, wasRotated: false, reason: 'already_upright' };
  }

  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < points.length; i++) {
    const [x, y, z] = points[i];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }

  const sx = Math.max(1e-5, maxX - minX);
  const sy = Math.max(1e-5, maxY - minY);
  const sz = Math.max(1e-5, maxZ - minZ);
  const maxHoriz = Math.max(sx, sz);

  // If Y is already comparable to or taller than horizontal span, keep it upright
  if (sy >= maxHoriz * 0.58) {
    return { rx: 0, ry: 0, rz: 0, wasRotated: false, reason: 'already_upright' };
  }

  // Helper: compare cross-axis spread in the negative vs positive end regions (outer 15%..100% of each half)
  // For a T-pose / A-pose humanoid:
  // - Along the ARM axis, both halves are symmetric mirrors (asymmetry ~ 0).
  // - Along the SPINE axis, the shoulders+arms end is MUCH wider than the feet/legs end (asymmetry ~ 0.6..0.9).
  const measureAxisAsymmetry = (axis: 'x' | 'z') => {
    const minA = axis === 'x' ? minX : minZ;
    const maxA = axis === 'x' ? maxX : maxZ;
    const midA = (minA + maxA) * 0.5;
    const halfA = Math.max(1e-5, (maxA - minA) * 0.5);

    let negCMin = Infinity, negCMax = -Infinity, negCount = 0;
    let posCMin = Infinity, posCMax = -Infinity, posCount = 0;

    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const a = axis === 'x' ? p[0] : p[2];
      const c = axis === 'x' ? p[2] : p[0];
      const frac = Math.abs(a - midA) / halfA;
      if (frac < 0.15) continue;
      if (a < midA) {
        if (c < negCMin) negCMin = c;
        if (c > negCMax) negCMax = c;
        negCount++;
      } else {
        if (c < posCMin) posCMin = c;
        if (c > posCMax) posCMax = c;
        posCount++;
      }
    }

    const negSpan = negCount > 0 ? Math.max(0, negCMax - negCMin) : 0;
    const posSpan = posCount > 0 ? Math.max(0, posCMax - posCMin) : 0;
    const hi = Math.max(negSpan, posSpan);
    const asym = hi > 1e-4 ? Math.abs(posSpan - negSpan) / hi : 0;
    return {
      asym,
      headAtPos: posSpan >= negSpan,
      length: maxA - minA,
    };
  };

  const xInfo = measureAxisAsymmetry('x');
  const zInfo = measureAxisAsymmetry('z');

  // Prefer whichever axis shows unmistakable shoulder-vs-feet asymmetry; fall back to longer axis
  const useX =
    Math.abs(xInfo.asym - zInfo.asym) > 0.15
      ? xInfo.asym > zInfo.asym
      : xInfo.length >= zInfo.length;

  let rx = 0;
  let ry = 0;
  let rz = 0;
  let reason: UprightDetectionResult['reason'];

  if (useX) {
    // Head at -X: R_z(-90°) maps (-1,0,0) -> (0,+1,0)
    // Head at +X: R_z(+90°) maps (+1,0,0) -> (0,+1,0)
    rz = xInfo.headAtPos ? 90 : -90;
    reason = xInfo.headAtPos ? 'lying_x_pos_head' : 'lying_x_neg_head';
  } else {
    // Head at -Z: R_x(+90°) maps (0,0,-1) -> (0,+1,0)
    // Head at +Z: R_x(-90°) maps (0,0,+1) -> (0,+1,0)
    rx = zInfo.headAtPos ? -90 : 90;
    reason = zInfo.headAtPos ? 'lying_z_pos_head' : 'lying_z_neg_head';
  }

  // After standing the model upright, check if its wide T-pose arms ended up along Z instead of X.
  // For a lying-X model, old Z becomes new Z and old Y (chest thickness) becomes new X -> swap via ry = 90!
  const postWidth = useX ? sy : sx;
  const postDepth = useX ? sz : sy;
  if (postDepth > postWidth * 1.35) {
    ry = 90;
  }

  return { rx, ry, rz, wasRotated: true, reason };
}

/**
 * Generates clean, Godot 4.8 & Blender friendly world-space bone segments for a
 * normalized model centered at X=0, Z=0 and grounded on Y=0.
 */
export function buildAutoRigBoneLayout(
  bounds: AutoRigBounds,
  mode: AutoRigMode = 'humanoid',
  armSpread = 1.0,
  legSpacing = 1.0
): AutoRigBoneSpec[] {
  const h = Math.max(0.05, bounds.height);
  const w = Math.max(0.05, bounds.width);
  const d = Math.max(0.05, bounds.depth);
  const spread = Math.min(1.45, Math.max(0.55, armSpread));
  const lSpace = Math.min(1.5, Math.max(0.55, legSpacing));

  if (mode === 'quadruped') {
    const bodyY = h * 0.56;
    const chestZ = -d * 0.24;
    const hipZ = d * 0.24;
    const shoulderX = w * 0.28 * lSpace;
    const hipX = w * 0.27 * lSpace;
    const rCore = Math.max(h, w) * 0.22;
    const rLimb = Math.max(w * 0.14, h * 0.12);

    return [
      { name: 'Hips', parentIndex: -1, pos: [0, bodyY, hipZ], end: [0, bodyY, 0], radius: rCore, group: 'spine', side: 0 },
      { name: 'Spine', parentIndex: 0, pos: [0, bodyY, 0], end: [0, bodyY + h * 0.03, chestZ], radius: rCore * 1.05, group: 'spine', side: 0 },
      { name: 'Chest', parentIndex: 1, pos: [0, bodyY + h * 0.03, chestZ], end: [0, bodyY + h * 0.08, -d * 0.34], radius: rCore * 1.02, group: 'spine', side: 0 },
      { name: 'Neck', parentIndex: 2, pos: [0, bodyY + h * 0.08, -d * 0.34], end: [0, h * 0.78, -d * 0.42], radius: rCore * 0.68, group: 'head', side: 0 },
      { name: 'Head', parentIndex: 3, pos: [0, h * 0.78, -d * 0.42], end: [0, h * 0.94, -d * 0.48], radius: rCore * 0.75, group: 'head', side: 0 },

      { name: 'FrontLeftUpperLeg', parentIndex: 2, pos: [-shoulderX, bodyY, chestZ], end: [-shoulderX * 1.02, h * 0.28, chestZ], radius: rLimb, group: 'fl_leg', side: -1 },
      { name: 'FrontLeftLowerLeg', parentIndex: 5, pos: [-shoulderX * 1.02, h * 0.28, chestZ], end: [-shoulderX * 1.02, h * 0.06, chestZ], radius: rLimb * 0.85, group: 'fl_leg', side: -1 },
      { name: 'FrontLeftFoot', parentIndex: 6, pos: [-shoulderX * 1.02, h * 0.06, chestZ], end: [-shoulderX * 1.02, 0.01 * h, chestZ - d * 0.08], radius: rLimb * 0.82, group: 'fl_leg', side: -1 },

      { name: 'FrontRightUpperLeg', parentIndex: 2, pos: [shoulderX, bodyY, chestZ], end: [shoulderX * 1.02, h * 0.28, chestZ], radius: rLimb, group: 'fr_leg', side: 1 },
      { name: 'FrontRightLowerLeg', parentIndex: 8, pos: [shoulderX * 1.02, h * 0.28, chestZ], end: [shoulderX * 1.02, h * 0.06, chestZ], radius: rLimb * 0.85, group: 'fr_leg', side: 1 },
      { name: 'FrontRightFoot', parentIndex: 9, pos: [shoulderX * 1.02, h * 0.06, chestZ], end: [shoulderX * 1.02, 0.01 * h, chestZ - d * 0.08], radius: rLimb * 0.82, group: 'fr_leg', side: 1 },

      { name: 'BackLeftUpperLeg', parentIndex: 0, pos: [-hipX, bodyY, hipZ], end: [-hipX * 1.02, h * 0.29, hipZ + d * 0.04], radius: rLimb * 1.05, group: 'bl_leg', side: -1 },
      { name: 'BackLeftLowerLeg', parentIndex: 11, pos: [-hipX * 1.02, h * 0.29, hipZ + d * 0.04], end: [-hipX * 1.02, h * 0.06, hipZ], radius: rLimb * 0.85, group: 'bl_leg', side: -1 },
      { name: 'BackLeftFoot', parentIndex: 12, pos: [-hipX * 1.02, h * 0.06, hipZ], end: [-hipX * 1.02, 0.01 * h, hipZ - d * 0.08], radius: rLimb * 0.82, group: 'bl_leg', side: -1 },

      { name: 'BackRightUpperLeg', parentIndex: 0, pos: [hipX, bodyY, hipZ], end: [hipX * 1.02, h * 0.29, hipZ + d * 0.04], radius: rLimb * 1.05, group: 'br_leg', side: 1 },
      { name: 'BackRightLowerLeg', parentIndex: 14, pos: [hipX * 1.02, h * 0.29, hipZ + d * 0.04], end: [hipX * 1.02, h * 0.06, hipZ], radius: rLimb * 0.85, group: 'br_leg', side: 1 },
      { name: 'BackRightFoot', parentIndex: 15, pos: [hipX * 1.02, h * 0.06, hipZ], end: [hipX * 1.02, 0.01 * h, hipZ - d * 0.08], radius: rLimb * 0.82, group: 'br_leg', side: 1 },

      { name: 'Tail', parentIndex: 0, pos: [0, bodyY + h * 0.04, hipZ + d * 0.08], end: [0, bodyY - h * 0.05, d * 0.46], radius: rLimb * 0.72, group: 'tail', side: 0 },
    ];
  }

  // Standard 19-bone humanoid rig matching AoT Titans & Scouts (facing -Z)
  const hipY = h * 0.50;
  const spineY = h * 0.59;
  const chestY = h * 0.71;
  const neckY = h * 0.82;
  const headY = h * 0.86;
  const shoulderY = h * 0.79;

  const hipX = Math.max(h * 0.065, w * 0.10) * lSpace;
  const shoulderX = Math.max(h * 0.095, w * 0.16) * Math.min(1.2, 0.85 + 0.15 * spread);
  const elbowX = Math.min(w * 0.46, Math.max(shoulderX + h * 0.09, w * 0.30 * spread));
  const wristX = Math.min(w * 0.52, Math.max(elbowX + h * 0.08, w * 0.42 * spread));
  const armDrop = Math.max(0.03, (1.35 - spread) * 0.28); // A-pose drop for lower spread, T-pose level when spread >= 1.25
  const elbowY = shoulderY - h * (0.14 * armDrop + 0.04);
  const wristY = elbowY - h * (0.15 * armDrop + 0.03);
  const handEndY = wristY - h * (0.04 * armDrop + 0.01);

  const rTorso = Math.max(h * 0.11, d * 0.48);
  const rLimb = Math.max(h * 0.055, w * 0.08);

  return [
    { name: 'Hips', parentIndex: -1, pos: [0, hipY, 0], end: [0, spineY, 0], radius: rTorso * 0.95, group: 'spine', side: 0 },
    { name: 'Spine', parentIndex: 0, pos: [0, spineY, 0], end: [0, chestY, 0], radius: rTorso * 0.92, group: 'spine', side: 0 },
    { name: 'Chest', parentIndex: 1, pos: [0, chestY, 0], end: [0, neckY, 0], radius: rTorso * 1.05, group: 'spine', side: 0 },
    { name: 'Neck', parentIndex: 2, pos: [0, neckY, 0], end: [0, headY, 0], radius: rTorso * 0.56, group: 'head', side: 0 },
    { name: 'Head', parentIndex: 3, pos: [0, headY, 0], end: [0, h * 0.985, 0], radius: rTorso * 0.72, group: 'head', side: 0 },

    { name: 'LeftShoulder', parentIndex: 2, pos: [-shoulderX * 0.35, shoulderY + h * 0.01, 0], end: [-shoulderX, shoulderY, 0], radius: rLimb * 1.15, group: 'l_arm', side: -1 },
    { name: 'LeftUpperArm', parentIndex: 5, pos: [-shoulderX, shoulderY, 0], end: [-elbowX, elbowY, 0], radius: rLimb, group: 'l_arm', side: -1 },
    { name: 'LeftForeArm', parentIndex: 6, pos: [-elbowX, elbowY, 0], end: [-wristX, wristY, 0], radius: rLimb * 0.85, group: 'l_arm', side: -1 },
    { name: 'LeftHand', parentIndex: 7, pos: [-wristX, wristY, 0], end: [-wristX - w * 0.055 * spread, handEndY, 0], radius: rLimb * 0.72, group: 'l_arm', side: -1 },

    { name: 'RightShoulder', parentIndex: 2, pos: [shoulderX * 0.35, shoulderY + h * 0.01, 0], end: [shoulderX, shoulderY, 0], radius: rLimb * 1.15, group: 'r_arm', side: 1 },
    { name: 'RightUpperArm', parentIndex: 9, pos: [shoulderX, shoulderY, 0], end: [elbowX, elbowY, 0], radius: rLimb, group: 'r_arm', side: 1 },
    { name: 'RightForeArm', parentIndex: 10, pos: [elbowX, elbowY, 0], end: [wristX, wristY, 0], radius: rLimb * 0.85, group: 'r_arm', side: 1 },
    { name: 'RightHand', parentIndex: 11, pos: [wristX, wristY, 0], end: [wristX + w * 0.055 * spread, handEndY, 0], radius: rLimb * 0.72, group: 'r_arm', side: 1 },

    { name: 'LeftUpperLeg', parentIndex: 0, pos: [-hipX, hipY, 0], end: [-hipX * 1.04, h * 0.27, 0], radius: rLimb * 1.18, group: 'l_leg', side: -1 },
    { name: 'LeftLowerLeg', parentIndex: 13, pos: [-hipX * 1.04, h * 0.27, 0], end: [-hipX * 1.06, h * 0.06, 0], radius: rLimb * 0.96, group: 'l_leg', side: -1 },
    { name: 'LeftFoot', parentIndex: 14, pos: [-hipX * 1.06, h * 0.06, 0], end: [-hipX * 1.06, h * 0.012, -d * 0.22], radius: rLimb * 0.88, group: 'l_leg', side: -1 },

    { name: 'RightUpperLeg', parentIndex: 0, pos: [hipX, hipY, 0], end: [hipX * 1.04, h * 0.27, 0], radius: rLimb * 1.18, group: 'r_leg', side: 1 },
    { name: 'RightLowerLeg', parentIndex: 16, pos: [hipX * 1.04, h * 0.27, 0], end: [hipX * 1.06, h * 0.06, 0], radius: rLimb * 0.96, group: 'r_leg', side: 1 },
    { name: 'RightFoot', parentIndex: 17, pos: [hipX * 1.06, h * 0.06, 0], end: [hipX * 1.06, h * 0.012, -d * 0.22], radius: rLimb * 0.88, group: 'r_leg', side: 1 },
  ];
}

export function pointToSegmentDistSq(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const lenSq = abx * abx + aby * aby + abz * abz;
  let t = 0;
  if (lenSq > 1e-8) {
    t = ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
  }
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const cz = az + abz * t;
  const dx = px - cx;
  const dy = py - cy;
  const dz = pz - cz;
  return dx * dx + dy * dy + dz * dz;
}

/**
 * Computes smooth, normalized top-4 bone influences for a single vertex in normalized model space.
 * Enforces cross-midline isolation so left limbs never pull right limbs.
 */
export function computeVertexSkinWeights(
  px: number,
  py: number,
  pz: number,
  bones: AutoRigBoneSpec[],
  height: number,
  sharpness = 4.2
): VertexSkinResult {
  const eps = 0.0025;
  const scored: Array<{ idx: number; w: number }> = [];
  const midlinePad = Math.max(0.01, height * 0.018);

  for (let i = 0; i < bones.length; i++) {
    const b = bones[i];
    const dist = Math.sqrt(
      pointToSegmentDistSq(px, py, pz, b.pos[0], b.pos[1], b.pos[2], b.end[0], b.end[1], b.end[2])
    );
    let norm = dist / Math.max(0.02, b.radius);

    // Strongly isolate opposite limbs across the X=0 sagittal midline
    if (b.side === -1 && px > midlinePad) {
      norm += 2.6 + (px - midlinePad) * 1.6;
    } else if (b.side === 1 && px < -midlinePad) {
      norm += 2.6 + (-midlinePad - px) * 1.6;
    }

    // Also lightly prevent front/back legs from bleeding across Z=0 on quadrupeds
    if (b.group === 'fl_leg' || b.group === 'fr_leg') {
      if (pz > midlinePad) norm += 2.2;
    } else if (b.group === 'bl_leg' || b.group === 'br_leg') {
      if (pz < -midlinePad) norm += 2.2;
    }

    const w = 1 / (Math.pow(norm, sharpness) + eps);
    scored.push({ idx: i, w });
  }

  scored.sort((a, b) => b.w - a.w);
  const top = scored.slice(0, 4);
  while (top.length < 4) {
    top.push({ idx: 0, w: 0 });
  }

  let sum = top[0].w + top[1].w + top[2].w + top[3].w;
  if (sum <= 1e-8) {
    return { indices: [0, 0, 0, 0], weights: [1, 0, 0, 0] };
  }

  const w0 = top[0].w / sum;
  const w1 = top[1].w / sum;
  const w2 = top[2].w / sum;
  const w3 = Math.max(0, 1 - (w0 + w1 + w2));
  return {
    indices: [top[0].idx, top[1].idx, top[2].idx, top[3].idx],
    weights: [w0, w1, w2, w3],
  };
}
