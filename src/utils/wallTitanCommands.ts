export type WallTitanCommand = 'attack' | 'stop' | 'advance' | 'lineup';

export interface WallTitanCommandMeta {
  id: WallTitanCommand;
  labelTr: string;
  hotkey: string;
  shortDescTr: string;
}

export const WALL_TITAN_COUNT = 10;

export const WALL_TITAN_COMMANDS: WallTitanCommandMeta[] = [
  {
    id: 'attack',
    labelTr: 'Saldır',
    hotkey: '1',
    shortDescTr: '10 Sur Devi hedefe yönelip saldırır',
  },
  {
    id: 'stop',
    labelTr: 'Dur',
    hotkey: '2',
    shortDescTr: 'Bütün Sur Devleri olduğu yerde durur',
  },
  {
    id: 'advance',
    labelTr: 'İleri',
    hotkey: '3',
    shortDescTr: 'Yürüyüş (Rumbling) düzeninde ileri yürür',
  },
  {
    id: 'lineup',
    labelTr: 'Sıralan',
    hotkey: '4',
    shortDescTr: 'Kurucu Titan önünde tek sıra duvar oluşturur',
  },
];

export interface Vec2XZ {
  x: number;
  z: number;
}

export interface WallTitanFormationTarget {
  x: number;
  z: number;
  yaw: number;
  shouldMove: boolean;
  shouldAttack: boolean;
  moveSpeedMult: number;
}

export interface EnemyTitanTargetCandidate {
  id: number;
  x: number;
  z: number;
  alive: boolean;
}

/**
 * Picks the best enemy Titan target in front of the Founding Titan for the 10 Wall Titans to swarm.
 * Prioritizes alive enemy Titans in the forward hemisphere; falls back to any alive enemy Titan,
 * and only uses fallbackPos when zero enemy Titans are alive.
 */
export function pickWallTitanEnemyTarget(
  foundingPos: Vec2XZ,
  foundingYaw: number,
  enemies: EnemyTitanTargetCandidate[],
  fallbackPos: Vec2XZ
): { x: number; z: number; enemyId: number | null } {
  const fwdX = -Math.sin(foundingYaw);
  const fwdZ = -Math.cos(foundingYaw);
  let bestFront: { id: number; x: number; z: number; dist: number } | null = null;
  let bestAny: { id: number; x: number; z: number; dist: number } | null = null;

  for (const e of enemies) {
    if (!e.alive) continue;
    const dx = e.x - foundingPos.x;
    const dz = e.z - foundingPos.z;
    const dist = Math.hypot(dx, dz);
    const inv = dist > 0.001 ? 1 / dist : 0;
    const dot = (dx * fwdX + dz * fwdZ) * inv;
    if (dot >= -0.15) {
      if (!bestFront || dist < bestFront.dist) {
        bestFront = { id: e.id, x: e.x, z: e.z, dist };
      }
    }
    if (!bestAny || dist < bestAny.dist) {
      bestAny = { id: e.id, x: e.x, z: e.z, dist };
    }
  }

  const chosen = bestFront ?? bestAny;
  if (chosen) {
    return { x: chosen.x, z: chosen.z, enemyId: chosen.id };
  }
  return { x: fallbackPos.x, z: fallbackPos.z, enemyId: null };
}

/**
 * Pure formation and command math for the 10 Wall Titans summoned by the Founding Titan.
 * Coordinate convention: front facing = (-sin(yaw), -cos(yaw)), right = (cos(yaw), -sin(yaw)).
 */
export function getWallTitanTarget(params: {
  index: number;
  total?: number;
  foundingPos: Vec2XZ;
  foundingYaw: number;
  command: WallTitanCommand;
  currentPos: Vec2XZ;
  targetPos: Vec2XZ;
  advanceElapsedSec: number;
  lineSpacing?: number;
  frontOffset?: number;
}): WallTitanFormationTarget {
  const total = params.total ?? WALL_TITAN_COUNT;
  const spacing = params.lineSpacing ?? 7.8;
  const frontOffset = params.frontOffset ?? 16.0;
  const slot = params.index - (total - 1) / 2;

  const fwdX = -Math.sin(params.foundingYaw);
  const fwdZ = -Math.cos(params.foundingYaw);
  const rightX = Math.cos(params.foundingYaw);
  const rightZ = -Math.sin(params.foundingYaw);

  if (params.command === 'stop') {
    return {
      x: params.currentPos.x,
      z: params.currentPos.z,
      yaw: params.foundingYaw,
      shouldMove: false,
      shouldAttack: false,
      moveSpeedMult: 0,
    };
  }

  if (params.command === 'lineup') {
    const flankGap = 9.0; // leaves a clear corridor in front of the glowing Paths tree
    const flankSign = slot < 0 ? -1 : 1;
    const flankIndex = slot < 0 ? -slot - 0.5 : slot - 0.5;
    const lateral = flankSign * (flankGap + flankIndex * 7.6);
    // Gentle forward crescent curve so outer Wall Titans frame the view cleanly
    const curveZ = frontOffset + flankIndex * 1.45;
    const tx = params.foundingPos.x + fwdX * curveZ + rightX * lateral;
    const tz = params.foundingPos.z + fwdZ * curveZ + rightZ * lateral;
    const dist = Math.hypot(tx - params.currentPos.x, tz - params.currentPos.z);
    return {
      x: tx,
      z: tz,
      yaw: params.foundingYaw,
      shouldMove: dist > 0.65,
      shouldAttack: false,
      moveSpeedMult: dist > 8 ? 1.45 : 1.0,
    };
  }

  if (params.command === 'advance') {
    const marchDist = Math.min(46, Math.max(0, params.advanceElapsedSec) * 3.8);
    // Gentle two-row staggered Rumbling wall line with non-overlapping shoulder spacing
    const rowOffset = (params.index % 2 === 0 ? 0 : -5.4) + frontOffset + marchDist;
    const lateralSpacing = Math.max(spacing, 8.6);
    const tx = params.foundingPos.x + fwdX * rowOffset + rightX * slot * lateralSpacing;
    const tz = params.foundingPos.z + fwdZ * rowOffset + rightZ * slot * lateralSpacing;
    const dist = Math.hypot(tx - params.currentPos.x, tz - params.currentPos.z);
    return {
      x: tx,
      z: tz,
      yaw: params.foundingYaw,
      shouldMove: dist > 0.5,
      shouldAttack: false,
      moveSpeedMult: 1.2,
    };
  }

  // 'attack' — fan out menacingly in an arc around the target and close in to strike
  const arcAngle = (slot / Math.max(1, total - 1)) * Math.PI * 1.45;
  const engageRadius = 7.4;
  const toTargetX = params.targetPos.x - params.foundingPos.x;
  const toTargetZ = params.targetPos.z - params.foundingPos.z;
  const baseYaw = Math.hypot(toTargetX, toTargetZ) > 0.01 ? Math.atan2(toTargetX, toTargetZ) : params.foundingYaw + Math.PI;
  const dirAngle = baseYaw + arcAngle;
  const tx = params.targetPos.x - Math.sin(dirAngle) * engageRadius;
  const tz = params.targetPos.z - Math.cos(dirAngle) * engageRadius;
  const distToTarget = Math.hypot(params.targetPos.x - params.currentPos.x, params.targetPos.z - params.currentPos.z);
  const aimYaw = Math.atan2(-(params.targetPos.x - params.currentPos.x), -(params.targetPos.z - params.currentPos.z));
  return {
    x: tx,
    z: tz,
    yaw: aimYaw,
    shouldMove: distToTarget > engageRadius + 1.2,
    shouldAttack: distToTarget <= engageRadius + 5.2,
    moveSpeedMult: 1.65,
  };
}

export type TitanAttackStep = 0 | 1 | 2 | 3;

export interface TitanAttackMeta {
  step: 1 | 2 | 3;
  labelTr: string;
  duration: number;
  vfxColorHex: number;
  impactProgress: number;
}

export const TITAN_ATTACK_META: Record<1 | 2 | 3, TitanAttackMeta> = {
  1: {
    step: 1,
    labelTr: '1. Sağ Çökerten Darbe',
    duration: 0.78,
    vfxColorHex: 0xffb347,
    impactProgress: 0.56,
  },
  2: {
    step: 2,
    labelTr: '2. Sol Süpüren Pençe',
    duration: 0.82,
    vfxColorHex: 0x62e8ff,
    impactProgress: 0.54,
  },
  3: {
    step: 3,
    labelTr: '3. Çift Kol Yıkım Darbesi',
    duration: 1.08,
    vfxColorHex: 0xff6b57,
    impactProgress: 0.6,
  },
};

export interface TitanComboState {
  activeStep: TitanAttackStep;
  timer: number;
  duration: number;
  chainQueue: Array<1 | 2 | 3>;
  impactEmitted: boolean;
}

export function createTitanComboState(): TitanComboState {
  return {
    activeStep: 0,
    timer: 0,
    duration: 0,
    chainQueue: [],
    impactEmitted: false,
  };
}

export function startSingleTitanAttack(state: TitanComboState, step: 1 | 2 | 3): void {
  state.activeStep = step;
  state.timer = 0;
  state.duration = TITAN_ATTACK_META[step].duration;
  state.chainQueue = [];
  state.impactEmitted = false;
}

export function startFullTitanCombo(state: TitanComboState): void {
  state.activeStep = 1;
  state.timer = 0;
  state.duration = TITAN_ATTACK_META[1].duration;
  state.chainQueue = [2, 3];
  state.impactEmitted = false;
}

export function updateTitanComboState(
  state: TitanComboState,
  dt: number
): {
  activeStep: TitanAttackStep;
  progress: number;
  impactJustHit: TitanAttackStep;
  startedStep: TitanAttackStep;
} {
  if (state.activeStep === 0) {
    return { activeStep: 0, progress: 0, impactJustHit: 0, startedStep: 0 };
  }
  const safeDt = Math.max(0, dt);
  state.timer += safeDt;
  const meta = TITAN_ATTACK_META[state.activeStep];
  const progress = Math.min(1, state.timer / Math.max(0.01, state.duration));

  let impactJustHit: TitanAttackStep = 0;
  if (!state.impactEmitted && progress >= meta.impactProgress) {
    state.impactEmitted = true;
    impactJustHit = state.activeStep;
  }

  let startedStep: TitanAttackStep = 0;
  if (state.timer >= state.duration) {
    const next = state.chainQueue.shift();
    if (next) {
      state.activeStep = next;
      state.timer = 0;
      state.duration = TITAN_ATTACK_META[next].duration;
      state.impactEmitted = false;
      startedStep = next;
      return { activeStep: next, progress: 0, impactJustHit, startedStep };
    }
    state.activeStep = 0;
    state.timer = 0;
    state.duration = 0;
    state.impactEmitted = false;
    return { activeStep: 0, progress: 0, impactJustHit, startedStep: 0 };
  }

  return { activeStep: state.activeStep, progress, impactJustHit, startedStep };
}
