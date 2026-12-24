import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAutoRigBoneLayout,
  computeVertexSkinWeights,
  detectPreferredRigMode,
  detectUprightRotationDeg,
  pointToSegmentDistSq,
} from './autoRigMath';

test('detectPreferredRigMode distinguishes humanoid vs quadruped proportions', () => {
  assert.equal(detectPreferredRigMode({ width: 6, height: 15, depth: 3.5 }), 'humanoid');
  assert.equal(detectPreferredRigMode({ width: 2.8, height: 4.0, depth: 5.2 }), 'quadruped');
});

test('detectUprightRotationDeg keeps upright models unchanged and stands lying-flat X/Z models upright', () => {
  // Upright humanoid (Y tall, X arms, Z thin chest)
  const uprightPts: Array<[number, number, number]> = [
    [-0.9, 1.4, 0.0], [0.9, 1.4, 0.0],   // arms
    [0.0, 1.8, 0.15], [0.0, 1.8, -0.15], // head
    [-0.2, 0.0, 0.0], [0.2, 0.0, 0.0],   // feet
  ];
  const uRes = detectUprightRotationDeg(uprightPts);
  assert.equal(uRes.wasRotated, false);
  assert.equal(uRes.rx, 0);
  assert.equal(uRes.ry, 0);
  assert.equal(uRes.rz, 0);

  // Lying flat along X with head at -X and wide T-pose arms along Z (like Z-up Armored Titan export)
  const lyingXNegHead: Array<[number, number, number]> = [
    [-0.9, 0.0, 0.0], [-0.55, 0.15, -0.95], [-0.55, 0.15, 0.95], [-0.55, -0.15, -0.95], [-0.55, -0.15, 0.95],
    [0.0, 0.14, -0.25], [0.0, -0.14, 0.25],
    [0.85, 0.10, -0.20], [0.85, -0.10, 0.20],
  ];
  const xNeg = detectUprightRotationDeg(lyingXNegHead);
  assert.equal(xNeg.wasRotated, true);
  assert.equal(xNeg.rz, -90);
  assert.equal(xNeg.ry, 90);

  // Lying flat along X with head at +X
  const lyingXPosHead = lyingXNegHead.map(([x, y, z]): [number, number, number] => [-x, y, z]);
  const xPos = detectUprightRotationDeg(lyingXPosHead);
  assert.equal(xPos.wasRotated, true);
  assert.equal(xPos.rz, 90);
  assert.equal(xPos.ry, 90);

  // Lying flat along Z with head at -Z and arms along X
  const lyingZNegHead = lyingXNegHead.map(([x, y, z]): [number, number, number] => [z, y, x]);
  const zNeg = detectUprightRotationDeg(lyingZNegHead);
  assert.equal(zNeg.wasRotated, true);
  assert.equal(zNeg.rx, 90);
  assert.equal(zNeg.ry, 0);

  // Lying flat along Z with head at +Z and arms along X
  const lyingZPosHead = lyingZNegHead.map(([x, y, z]): [number, number, number] => [x, y, -z]);
  const zPos = detectUprightRotationDeg(lyingZPosHead);
  assert.equal(zPos.wasRotated, true);
  assert.equal(zPos.rx, -90);
  assert.equal(zPos.ry, 0);
});

test('buildAutoRigBoneLayout produces valid parent-ordered humanoid and quadruped skeletons', () => {
  const hum = buildAutoRigBoneLayout({ width: 8, height: 15, depth: 3.5 }, 'humanoid');
  assert.equal(hum.length, 19);
  assert.equal(hum[0].name, 'Hips');
  assert.equal(hum[0].parentIndex, -1);
  for (let i = 1; i < hum.length; i++) {
    assert.ok(hum[i].parentIndex >= 0 && hum[i].parentIndex < i, `bone ${hum[i].name} has ordered parent`);
  }

  const quad = buildAutoRigBoneLayout({ width: 2.8, height: 4.0, depth: 5.2 }, 'quadruped');
  assert.equal(quad.length, 18);
  assert.equal(quad[0].parentIndex, -1);
  for (let i = 1; i < quad.length; i++) {
    assert.ok(quad[i].parentIndex >= 0 && quad[i].parentIndex < i);
  }
});

test('pointToSegmentDistSq returns exact clamped segment distance', () => {
  assert.equal(pointToSegmentDistSq(0, 5, 0, 0, 0, 0, 0, 10, 0), 0);
  assert.equal(pointToSegmentDistSq(3, 14, 0, 0, 0, 0, 0, 10, 0), 25); // 3^2 + 4^2
});

test('computeVertexSkinWeights normalizes to 1 and isolates left/right limbs cleanly', () => {
  const bones = buildAutoRigBoneLayout({ width: 8, height: 15, depth: 3.5 }, 'humanoid');
  const leftHandBone = bones.findIndex((b) => b.name === 'LeftHand');
  const rightHandBone = bones.findIndex((b) => b.name === 'RightHand');
  const headBone = bones.findIndex((b) => b.name === 'Head');

  const lh = bones[leftHandBone];
  const resL = computeVertexSkinWeights(lh.end[0], lh.end[1], lh.end[2], bones, 15);
  const sumL = resL.weights[0] + resL.weights[1] + resL.weights[2] + resL.weights[3];
  assert.ok(Math.abs(sumL - 1) < 1e-5, `expected sum ~1, got ${sumL}`);
  assert.equal(resL.indices[0], leftHandBone);
  assert.ok(!resL.indices.includes(rightHandBone) || resL.weights[resL.indices.indexOf(rightHandBone)] < 0.05);

  const hd = bones[headBone];
  const resH = computeVertexSkinWeights(hd.end[0], hd.end[1], hd.end[2], bones, 15);
  assert.equal(resH.indices[0], headBone);
});
