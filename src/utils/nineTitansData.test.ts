import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NINE_TITANS,
  getNineTitanSkillBurstRadius,
  getNineTitanSpec,
} from './nineTitansData';
import { computeKasirgaOverdrive, KASIRGA_MAX_CHARGE_SEC } from './combatCombo';
import {
  createTitanDamageState,
  getTitanDeathProgress,
  startTitanDeath,
  updateTitanDeath,
} from './titanCombat';

test('contains all 9 canonical Attack on Titan shifter Titans', () => {
  assert.equal(NINE_TITANS.length, 9);
  const ids = NINE_TITANS.map((t) => t.id).sort();
  assert.deepEqual(ids, [
    'armored',
    'attack',
    'beast',
    'cart',
    'colossal',
    'female',
    'founding',
    'jaw',
    'warhammer',
  ]);
  assert.ok(getNineTitanSpec('colossal').canonicalHeightM === 60);
  assert.ok(getNineTitanSkillBurstRadius('colossal') > getNineTitanSkillBurstRadius('jaw'));
});

test('Kasirga overdrive accelerates smoothly as F is held down', () => {
  const start = computeKasirgaOverdrive(0);
  const mid = computeKasirgaOverdrive(KASIRGA_MAX_CHARGE_SEC * 0.5);
  const max = computeKasirgaOverdrive(KASIRGA_MAX_CHARGE_SEC * 1.5);
  assert.equal(start.charge, 0);
  assert.ok(start.spinSpeedMult < mid.spinSpeedMult);
  assert.ok(mid.spinSpeedMult < max.spinSpeedMult);
  assert.ok(max.rpmDegSec > 2000);
  assert.ok(max.moveSpeed > start.moveSpeed + 10);
  assert.equal(max.charge, 1);
});

test('Titan death animation triggers slam event once and finishes cleanly', () => {
  const state = createTitanDamageState();
  startTitanDeath(state, 4.0);
  assert.equal(state.poseMode, 'dying');
  assert.equal(getTitanDeathProgress(state), 0);

  const step1 = updateTitanDeath(state, 1.0);
  assert.equal(step1.slamTriggered, false);
  assert.equal(step1.finished, false);

  const step2 = updateTitanDeath(state, 0.8);
  assert.equal(step2.slamTriggered, true);
  assert.equal(step2.finished, false);

  const step3 = updateTitanDeath(state, 3.0);
  assert.equal(step3.finished, true);
  assert.equal(getTitanDeathProgress(state), 1);
});
