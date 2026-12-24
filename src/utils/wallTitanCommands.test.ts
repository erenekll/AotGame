import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WALL_TITAN_COUNT,
  createTitanComboState,
  getWallTitanTarget,
  pickWallTitanEnemyTarget,
  startFullTitanCombo,
  startSingleTitanAttack,
  updateTitanComboState,
} from './wallTitanCommands';

test('lineup arranges all 10 Wall Titans symmetrically across the Founding front', () => {
  const foundingPos = { x: 0, z: -24 };
  const foundingYaw = Math.PI; // facing +Z
  const xs: number[] = [];
  for (let i = 0; i < WALL_TITAN_COUNT; i++) {
    const t = getWallTitanTarget({
      index: i,
      foundingPos,
      foundingYaw,
      command: 'lineup',
      currentPos: { x: 0, z: 0 },
      targetPos: { x: 0, z: 12 },
      advanceElapsedSec: 0,
    });
    assert.ok(t.z > foundingPos.z); // strictly in front of Founding Titan (+Z)
    xs.push(t.x);
  }
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  assert.ok(Math.abs(minX + maxX) < 0.001, 'line should be centered symmetrically');
  assert.ok(maxX - minX > 60, '10 Wall Titans span a wide wall formation');
});

test('stop freezes Wall Titans and advance pushes forward over time', () => {
  const cur = { x: 5, z: -4 };
  const stopped = getWallTitanTarget({
    index: 3,
    foundingPos: { x: 0, z: -24 },
    foundingYaw: Math.PI,
    command: 'stop',
    currentPos: cur,
    targetPos: { x: 0, z: 12 },
    advanceElapsedSec: 5,
  });
  assert.equal(stopped.shouldMove, false);
  assert.equal(stopped.x, cur.x);
  assert.equal(stopped.z, cur.z);

  const early = getWallTitanTarget({
    index: 3,
    foundingPos: { x: 0, z: -24 },
    foundingYaw: Math.PI,
    command: 'advance',
    currentPos: cur,
    targetPos: { x: 0, z: 12 },
    advanceElapsedSec: 0,
  });
  const later = getWallTitanTarget({
    index: 3,
    foundingPos: { x: 0, z: -24 },
    foundingYaw: Math.PI,
    command: 'advance',
    currentPos: cur,
    targetPos: { x: 0, z: 12 },
    advanceElapsedSec: 4,
  });
  assert.ok(later.z > early.z + 10);
});

test('attack converges Wall Titans onto target and enables attack range', () => {
  const far = getWallTitanTarget({
    index: 0,
    foundingPos: { x: 0, z: -24 },
    foundingYaw: Math.PI,
    command: 'attack',
    currentPos: { x: 0, z: -30 },
    targetPos: { x: 0, z: 12 },
    advanceElapsedSec: 0,
  });
  assert.equal(far.shouldMove, true);
  assert.equal(far.shouldAttack, false);

  const close = getWallTitanTarget({
    index: 0,
    foundingPos: { x: 0, z: -24 },
    foundingYaw: Math.PI,
    command: 'attack',
    currentPos: { x: 2, z: 8 },
    targetPos: { x: 0, z: 12 },
    advanceElapsedSec: 0,
  });
  assert.equal(close.shouldAttack, true);
});

test('pickWallTitanEnemyTarget targets nearest alive enemy Titan in front of Founding Titan', () => {
  const foundingPos = { x: 0, z: -32 };
  const foundingYaw = Math.PI; // facing +Z
  const chosen = pickWallTitanEnemyTarget(
    foundingPos,
    foundingYaw,
    [
      { id: 1, x: 0, z: -40, alive: true }, // behind Founding
      { id: 2, x: 0, z: 6, alive: false }, // dead in front
      { id: 3, x: -10, z: 14, alive: true }, // alive in front (closer)
      { id: 4, x: 14, z: 28, alive: true }, // alive in front (farther)
    ],
    { x: 99, z: 99 }
  );
  assert.equal(chosen.enemyId, 3);
  assert.equal(chosen.x, -10);

  const fallback = pickWallTitanEnemyTarget(
    foundingPos,
    foundingYaw,
    [{ id: 1, x: 0, z: 12, alive: false }],
    { x: 4, z: 10 }
  );
  assert.equal(fallback.enemyId, null);
  assert.equal(fallback.x, 4);
});

test('3-hit Titan attack combo chains steps 1 -> 2 -> 3 and fires impacts once each', () => {
  const combo = createTitanComboState();
  startFullTitanCombo(combo);
  assert.equal(combo.activeStep, 1);

  const r1 = updateTitanComboState(combo, 0.5);
  assert.equal(r1.impactJustHit, 1);
  const r2 = updateTitanComboState(combo, 0.4);
  assert.equal(r2.startedStep, 2);
  assert.equal(combo.activeStep, 2);

  const r3 = updateTitanComboState(combo, 0.5);
  assert.equal(r3.impactJustHit, 2);
  const r4 = updateTitanComboState(combo, 0.45);
  assert.equal(r4.startedStep, 3);
  assert.equal(combo.activeStep, 3);

  const r5 = updateTitanComboState(combo, 0.72);
  assert.equal(r5.impactJustHit, 3);
  const r6 = updateTitanComboState(combo, 0.5);
  assert.equal(r6.activeStep, 0);

  // Single hit mode should stop after 1 hit
  startSingleTitanAttack(combo, 2);
  assert.equal(combo.activeStep, 2);
  const rs = updateTitanComboState(combo, 1.0);
  assert.equal(rs.activeStep, 0);
});
