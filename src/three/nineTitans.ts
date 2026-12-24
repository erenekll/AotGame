import * as THREE from 'three';
import { buildTitanRig, type TitanJoints, type TitanVariant } from './aotRigs';
import type { NineTitanId } from '../utils/nineTitansData';
import { getNineTitanSpec } from '../utils/nineTitansData';
import {
  attachContactShadow,
  createArmorPbrMaterial,
  createBeastFurMaterial,
  createMusclePbrMaterial,
  createPorcelainMaterial,
  createSkinPbrMaterial,
} from './titanPbr';

const DEG = Math.PI / 180;

interface NineTitanExtras {
  ribSpines?: THREE.Group;
  panzerTurret?: THREE.Group;
  warhammerWeapon?: THREE.Group;
  crystalGuards?: THREE.Mesh[];
  steamVents?: THREE.Mesh[];
  furMane?: THREE.Group;
}

function pvt(parent: THREE.Object3D, name: string, x: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

function addPart(
  parent: THREE.Object3D,
  name: string,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.name = name;
  m.position.set(x, y, z);
  m.rotation.set(rx * DEG, ry * DEG, rz * DEG);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function isBodySkinMesh(name: string): boolean {
  return !/Hair|Eye|Iris|Pupil|Tooth|Teeth|Tongue|Mouth|Gum|Throat|Nape|Nail|Claw|Eyebrow|Socket|GroundContactShadow/i.test(name);
}

/**
 * Tones down the exaggerated protruding lip/gum rings of the base rig and darkens
 * the inner mouth & teeth so every Titan looks fierce, realistic, and anime-accurate.
 */
export function refineBaseTitanFace(root: THREE.Group, matTeeth: THREE.Material, matGums: THREE.Material, matThroat: THREE.Material): void {
  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    if (/UpperLipRim/i.test(child.name)) {
      child.visible = false;
    } else if (/UpperGumArch|LowerGumArch/i.test(child.name)) {
      child.material = matGums;
      child.scale.set(0.92, 0.72, 0.92);
    } else if (/ThroatCavity/i.test(child.name)) {
      child.material = matThroat;
    } else if (/Tooth/i.test(child.name)) {
      child.material = matTeeth;
      child.scale.set(0.9, 0.85, 0.9);
    } else if (/Tongue/i.test(child.name)) {
      child.material = matGums;
      child.scale.set(0.75, 0.75, 0.75);
    }
  });
}

function buildBoneSegment(
  a: THREE.Vector3,
  b: THREE.Vector3,
  rA: number,
  rB: number,
  mat: THREE.Material,
  segs = 10
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(0.05, dir.length());
  const geo = new THREE.CylinderGeometry(rB, rA, len, segs);
  const m = new THREE.Mesh(geo, mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/**
 * Builds Eren's massive skeletal Founding Titan with realistic weathered bone PBR,
 * normal/roughness maps, dual-tone cathedral ribcage, haunting gaunt pale skull,
 * glowing cyan eyes with outer halos, flowing tapered black hair curtains,
 * skeletal twin-bone clawed arms, and the radiant branching Coordinate Paths tree.
 */
export function buildFoundingColossusRig(maxAnisotropy: number): TitanJoints {
  const root = new THREE.Group();
  root.name = 'FoundingColossusRoot';
  const heightM = 48.0;
  const hipsBaseY = 26.0;

  const matBone = createArmorPbrMaterial('founding-bone-main', '#dce0e9', '#6e7688', 0x7ceaff, maxAnisotropy, 0.56, 0.1);
  const matBoneDark = createArmorPbrMaterial('founding-bone-dark', '#7c8496', '#3c4352', 0x52c4e8, maxAnisotropy, 0.72, 0.12);
  const matSkullSkin = createSkinPbrMaterial('founding-skull', '#c5cdd9', 'rgba(72,88,118,0.22)', 0x8ef5ff, maxAnisotropy, 0.62);
  const matFlesh = createMusclePbrMaterial('founding-flesh', '#6e1d24', '#31090d', '#9e5c62', 0x8ef5ff, maxAnisotropy);
  const matHair = new THREE.MeshPhysicalMaterial({
    color: 0x0b0e14,
    roughness: 0.62,
    metalness: 0.08,
    sheen: 0.35,
    sheenColor: new THREE.Color(0x2d4868),
    side: THREE.DoubleSide,
  });
  const matEyeGlow = new THREE.MeshBasicMaterial({ color: 0xbafaff });
  const matTooth = new THREE.MeshStandardMaterial({ color: 0xddd4c3, roughness: 0.44 });
  const matPathsCore = new THREE.MeshBasicMaterial({
    color: 0xf2fdff,
    transparent: true,
    opacity: 0.94,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const matPathsGlow = new THREE.MeshBasicMaterial({
    color: 0x6aeaff,
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const matPathsGold = new THREE.MeshBasicMaterial({
    color: 0xeaffb8,
    transparent: true,
    opacity: 0.46,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // Ground contact shadow beneath the colossal ribcage
  attachContactShadow(root, 26.0, 0.52);

  // Standard joint hierarchy for full TitanJoints compatibility
  const hips = pvt(root, 'Hips', 0, hipsBaseY, 0);
  const waist = pvt(hips, 'Waist', 0, 2.5, 0);
  const torso = pvt(waist, 'Torso', 0, 3.2, 0);
  const chest = pvt(torso, 'Chest', 0, 4.0, 0);
  const neck = pvt(chest, 'Neck', 0, 2.0, -2.2);
  const head = pvt(neck, 'Head', 0, 0.2, -1.2);
  const jaw = pvt(head, 'Jaw', 0, -1.65, -0.35);
  const tongue = pvt(jaw, 'Tongue', 0, -0.25, -0.6);

  const napeMarker = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 1.4, 0.8),
    new THREE.MeshBasicMaterial({ color: 0xff3b3b, visible: false })
  );
  napeMarker.name = 'NapeMarker';
  napeMarker.position.set(0, 1.0, 1.4);
  neck.add(napeMarker);

  // Grounded colossal cathedral ribcage (11 symmetric towering curved bone arches per side)
  const ribGroup = pvt(root, 'CathedralRibcage', 0, 0, 0);
  const ribPairs = 11;
  for (let i = 0; i < ribPairs; i++) {
    const t = i / (ribPairs - 1);
    const zBack = 2.0 + t * 28.0;
    const archTop = 45.8 - Math.abs(t - 0.18) * 11.2;
    const halfSpan = 10.6 + Math.sin(t * Math.PI * 0.85) * 14.4;
    const thickness = 0.78 - t * 0.22;

    for (const side of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.5, archTop - 1.5, zBack),
        new THREE.Vector3(side * (halfSpan * 0.52), archTop + 2.4, zBack - 1.8),
        new THREE.Vector3(side * halfSpan, archTop * 0.62, zBack - 4.0),
        new THREE.Vector3(side * (halfSpan * 0.94), archTop * 0.26, zBack - 5.2),
        new THREE.Vector3(side * (halfSpan * 0.82), 0.1, zBack - 6.0),
      ]);
      const ribGeo = new THREE.TubeGeometry(curve, 20, thickness, 8, false);
      const ribMesh = new THREE.Mesh(ribGeo, i % 2 === 0 ? matBone : matBoneDark);
      ribMesh.castShadow = true;
      ribMesh.receiveShadow = true;
      ribGroup.add(ribMesh);
    }

    const spineNode = new THREE.Mesh(new THREE.OctahedronGeometry(1.2 - t * 0.2, 1), matBone);
    spineNode.scale.set(1.12, 0.86, 1.44);
    spineNode.position.set(0, archTop - 1.2, zBack);
    spineNode.castShadow = true;
    ribGroup.add(spineNode);

    const dorsalSpike = new THREE.Mesh(new THREE.ConeGeometry(0.46, 4.0 + Math.sin(t * Math.PI) * 2.2, 7), matBone);
    dorsalSpike.position.set(0, archTop + 1.25, zBack + 0.6);
    dorsalSpike.rotation.x = 0.28;
    dorsalSpike.castShadow = true;
    ribGroup.add(dorsalSpike);
  }

  // Front rib-bowl collar framing Eren's suspended skull
  for (let i = 0; i < 6; i++) {
    const f = i / 5;
    const spreadX = 4.6 + f * 5.8;
    const yDip = 27.6 - f * 1.4;
    for (const side of [-1, 1]) {
      const collarCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.9, 36.8 + f * 1.2, -1.6 + f * 0.8),
        new THREE.Vector3(side * spreadX, 34.4 + f * 0.5, -4.4 + f * 0.7),
        new THREE.Vector3(side * (spreadX * 0.72), yDip + 2.8, -3.6 + f * 0.8),
        new THREE.Vector3(side * (1.5 + f * 0.8), yDip + 1.2, -1.8 + f * 1.1),
      ]);
      const collarMesh = new THREE.Mesh(new THREE.TubeGeometry(collarCurve, 16, 0.36, 7, false), matBone);
      collarMesh.castShadow = true;
      ribGroup.add(collarMesh);
    }
  }

  // Wide sweeping skeletal shoulder yoke supporting dangling bone arms
  for (const side of [-1, 1]) {
    const yoke = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 2.2, 39.2, -1.4),
      new THREE.Vector3(side * 8.5, 42.4, -3.0),
      new THREE.Vector3(side * 16.5, 38.6, -5.2),
    ]);
    const yokeMesh = new THREE.Mesh(new THREE.TubeGeometry(yoke, 14, 0.78, 8, false), matBone);
    yokeMesh.castShadow = true;
    ribGroup.add(yokeMesh);
  }

  // Gaunt haunting pale skull head
  const skullGeo = new THREE.SphereGeometry(2.35, 24, 20);
  skullGeo.scale(0.82, 1.18, 1.02);
  const skull = new THREE.Mesh(skullGeo, matSkullSkin);
  skull.position.set(0, 0.55, 0);
  skull.castShadow = true;
  head.add(skull);

  const socketMat = new THREE.MeshBasicMaterial({ color: 0x05080c });
  const eyeHaloMat = new THREE.MeshBasicMaterial({
    color: 0x45e8ff,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (const side of [-1, 1]) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 10), socketMat);
    socket.scale.set(1.22, 0.58, 0.6);
    socket.position.set(side * 0.84, 0.72, -2.06);
    head.add(socket);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), matEyeGlow);
    eye.scale.set(1.3, 0.82, 0.7);
    eye.position.set(side * 0.82, 0.74, -2.32);
    head.add(eye);

    const eyeHalo = new THREE.Mesh(new THREE.SphereGeometry(0.56, 10, 8), eyeHaloMat);
    eyeHalo.scale.set(1.4, 0.9, 0.4);
    eyeHalo.position.set(side * 0.82, 0.74, -2.36);
    head.add(eyeHalo);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.2, 0.46), matSkullSkin);
    brow.position.set(side * 0.86, 1.18, -2.08);
    brow.rotation.z = side * -0.32;
    head.add(brow);

    const cheek = new THREE.Mesh(new THREE.ConeGeometry(0.48, 1.35, 6), matSkullSkin);
    cheek.position.set(side * 1.18, 0.05, -1.65);
    cheek.rotation.z = side * 0.35;
    cheek.rotation.x = Math.PI * 0.82;
    head.add(cheek);

    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.36, 2.75, 6), matSkullSkin);
    ear.position.set(side * 2.38, 0.98, -0.25);
    ear.rotation.z = side * -1.16;
    ear.rotation.x = -0.18;
    head.add(ear);
  }

  const darkMouthMat = new THREE.MeshBasicMaterial({ color: 0x0b0507 });
  const mouthCavity = new THREE.Mesh(new THREE.SphereGeometry(1.15, 10, 8), darkMouthMat);
  mouthCavity.scale.set(1.05, 0.7, 0.55);
  mouthCavity.position.set(0, -1.0, -1.78);
  head.add(mouthCavity);

  for (let i = -4; i <= 4; i++) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.48, 0.16), matTooth);
    tooth.position.set(i * 0.24, -0.92, -2.06 + Math.abs(i) * 0.12);
    head.add(tooth);
  }
  for (let i = -6; i <= 6; i++) {
    const strand = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.025, 1.55, 5), matFlesh);
    strand.position.set(i * 0.26, -0.82, -1.94 + Math.abs(i) * 0.1);
    head.add(strand);
  }

  const mandible = new THREE.Mesh(new THREE.ConeGeometry(1.12, 1.65, 10), matFlesh);
  mandible.scale.set(0.95, 1.0, 0.65);
  mandible.rotation.x = Math.PI;
  mandible.position.set(0, -0.35, -0.95);
  jaw.add(mandible);
  for (let i = -3; i <= 3; i++) {
    const lTooth = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.38, 0.14), matTooth);
    lTooth.position.set(i * 0.24, 0.28, -1.74 + Math.abs(i) * 0.12);
    jaw.add(lTooth);
  }

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(2.68, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.58),
    matHair
  );
  hairCap.scale.set(0.94, 1.06, 1.08);
  hairCap.position.set(0, 1.05, 0.12);
  head.add(hairCap);

  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const f = i / 7;
      const len = 30.5 + (i % 3) * 2.2;
      const rTop = 0.62 - (i % 2) * 0.14;
      const rBot = 0.22 + (i % 2) * 0.06;
      const strandGeo = new THREE.CylinderGeometry(rTop, rBot, len, 6);
      strandGeo.scale(1.15, 1, 0.36);
      const strand = new THREE.Mesh(strandGeo, matHair);
      strand.position.set(
        side * (1.82 + f * 1.48),
        0.95 - len * 0.5,
        -0.45 + f * 0.9
      );
      strand.rotation.z = side * (0.01 + f * 0.014);
      head.add(strand);
    }
    for (let i = 0; i < 4; i++) {
      const bang = new THREE.Mesh(new THREE.ConeGeometry(0.24, 2.85 + (i % 2) * 0.5, 5), matHair);
      bang.position.set(side * (0.34 + i * 0.44), 1.45, -2.28 + i * 0.12);
      bang.rotation.x = Math.PI + 0.14;
      bang.rotation.z = side * (-0.06 - i * 0.05);
      head.add(bang);
    }
  }

  // Massive dangling spindly skeletal bone arms attached outside the shoulder yoke
  const l_clavicle = pvt(chest, 'L_Clavicle', -8.0, 5.2, -1.8);
  const l_shoulder = pvt(l_clavicle, 'L_Shoulder', -8.4, -1.8, -1.6);
  const l_elbow = pvt(l_shoulder, 'L_Elbow', -1.8, -13.5, -1.0);
  const l_wrist = pvt(l_elbow, 'L_Wrist', -0.4, -12.0, -0.8);
  const l_fingers = pvt(l_wrist, 'L_Fingers', 0, -0.6, 0);

  const r_clavicle = pvt(chest, 'R_Clavicle', 8.0, 5.2, -1.8);
  const r_shoulder = pvt(r_clavicle, 'R_Shoulder', 8.4, -1.8, -1.6);
  const r_elbow = pvt(r_shoulder, 'R_Elbow', 1.8, -13.5, -1.0);
  const r_wrist = pvt(r_elbow, 'R_Wrist', 0.4, -12.0, -0.8);
  const r_fingers = pvt(r_wrist, 'R_Fingers', 0, -0.6, 0);

  const buildBoneArm = (sh: THREE.Group, el: THREE.Group, wr: THREE.Group, fi: THREE.Group, side: number) => {
    sh.add(new THREE.Mesh(new THREE.SphereGeometry(1.18, 12, 10), matBone));
    sh.add(buildBoneSegment(new THREE.Vector3(0, 0, 0), new THREE.Vector3(side * 1.8, -13.5, -1.0), 0.74, 0.56, matBone));
    el.add(new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 10), matBone));
    el.add(buildBoneSegment(new THREE.Vector3(-0.34, 0, 0), new THREE.Vector3(side * 0.2, -12.0, -0.8), 0.34, 0.26, matBone));
    el.add(buildBoneSegment(new THREE.Vector3(0.34, 0, 0.2), new THREE.Vector3(side * 0.55, -12.0, -0.6), 0.3, 0.24, matBoneDark));
    const palm = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.3, 0.65), matBone);
    palm.position.set(0, -0.6, 0);
    wr.add(palm);
    for (let i = 0; i < 5; i++) {
      const fx = (i - 2) * 0.42;
      const fLen = 3.2 - Math.abs(i - 2) * 0.42;
      const finger = new THREE.CatmullRomCurve3([
        new THREE.Vector3(fx, 0, 0),
        new THREE.Vector3(fx * 1.25, -fLen * 0.55, -0.55),
        new THREE.Vector3(fx * 0.9, -fLen, -1.25),
      ]);
      fi.add(new THREE.Mesh(new THREE.TubeGeometry(finger, 8, 0.14, 5, false), matBone));
    }
  };
  buildBoneArm(l_shoulder, l_elbow, l_wrist, l_fingers, -1);
  buildBoneArm(r_shoulder, r_elbow, r_wrist, r_fingers, 1);

  const l_hip = pvt(hips, 'L_Hip', -5.2, 0, 12);
  const l_knee = pvt(l_hip, 'L_Knee', 0, -13, 0);
  const l_ankle = pvt(l_knee, 'L_Ankle', 0, -12.5, 0);
  const l_toe = pvt(l_ankle, 'L_Toe', 0, -0.4, -1.4);
  const r_hip = pvt(hips, 'R_Hip', 5.2, 0, 12);
  const r_knee = pvt(r_hip, 'R_Knee', 0, -13, 0);
  const r_ankle = pvt(r_knee, 'R_Ankle', 0, -12.5, 0);
  const r_toe = pvt(r_ankle, 'R_Toe', 0, -0.4, -1.4);

  // Luminous organic branching Coordinate / Paths Tree
  const pathsTree = pvt(root, 'CoordinatePathsTree', 0, 0, -3.5);
  const trunkCore = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.35, 13.5, 14, 1, true), matPathsCore);
  trunkCore.position.y = 6.75;
  pathsTree.add(trunkCore);
  const trunkHalo = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 5.2, 16.5, 14, 1, true), matPathsGlow);
  trunkHalo.position.y = 7.6;
  pathsTree.add(trunkHalo);

  const crownGlow = new THREE.Mesh(
    new THREE.SphereGeometry(9.5, 18, 14),
    new THREE.MeshBasicMaterial({
      color: 0x62ecff,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  crownGlow.scale.set(1.45, 0.78, 0.9);
  crownGlow.position.y = 14.5;
  pathsTree.add(crownGlow);

  const poolGeo = new THREE.CircleGeometry(12.0, 32);
  poolGeo.rotateX(-Math.PI / 2);
  const pool = new THREE.Mesh(poolGeo, matPathsGlow);
  pool.position.y = 0.08;
  pathsTree.add(pool);

  for (let i = 0; i < 28; i++) {
    const angle = (i / 28) * Math.PI * 2;
    const spread = 8.0 + (i % 4) * 3.1;
    const midY = 12.2 + (i % 3) * 1.6;
    const topY = 15.8 + (i % 5) * 2.2;
    const p0 = new THREE.Vector3(Math.cos(angle) * 0.45, 8.2 + (i % 3) * 1.1, Math.sin(angle) * 0.45);
    const p1 = new THREE.Vector3(Math.cos(angle + 0.08) * (spread * 0.48), midY, Math.sin(angle + 0.08) * (spread * 0.48));
    const p2 = new THREE.Vector3(Math.cos(angle - 0.12) * spread, topY, Math.sin(angle - 0.12) * spread);
    const mainCurve = new THREE.CatmullRomCurve3([p0, p1, p2]);
    const matBranch = i % 4 === 0 ? matPathsGold : i % 3 === 0 ? matPathsCore : matPathsGlow;
    pathsTree.add(new THREE.Mesh(new THREE.TubeGeometry(mainCurve, 10, 0.16 - (i % 3) * 0.025, 5, false), matBranch));
    if (i % 2 === 0) {
      const fAngle = angle + (i % 4 === 0 ? 0.24 : -0.24);
      const forkCurve = new THREE.CatmullRomCurve3([
        p1,
        new THREE.Vector3(Math.cos(fAngle) * (spread * 0.85), topY + 1.4, Math.sin(fAngle) * (spread * 0.85)),
        new THREE.Vector3(Math.cos(fAngle + 0.1) * (spread * 1.14), topY + 2.8, Math.sin(fAngle + 0.1) * (spread * 1.14)),
      ]);
      pathsTree.add(new THREE.Mesh(new THREE.TubeGeometry(forkCurve, 7, 0.085, 4, false), matPathsGlow));
    }
  }

  root.userData.nineTitanId = 'founding';
  root.userData.isFoundingColossus = true;
  root.userData.pathsTree = pathsTree;

  return {
    root,
    variant: 0,
    heightM,
    hips,
    waist,
    torso,
    chest,
    neck,
    head,
    jaw,
    tongue,
    l_clavicle,
    l_shoulder,
    l_elbow,
    l_wrist,
    l_fingers,
    r_clavicle,
    r_shoulder,
    r_elbow,
    r_wrist,
    r_fingers,
    l_hip,
    l_knee,
    l_ankle,
    l_toe,
    r_hip,
    r_knee,
    r_ankle,
    r_toe,
    napeMarker,
    hipsBaseY,
  };
}

/**
 * Builds a terrifying, PBR-detailed Colossal-style Wall Titan (Sur Devi) with wet crimson
 * striated normal-mapped muscle fibers, weathered ivory chest ribs, dark recessed mouth,
 * ember eyes, and grounded contact shadow!
 */
export function buildWallTitanRig(heightM: number, maxAnisotropy: number, seed = 0): TitanJoints {
  const rig = buildTitanRig(0, heightM, maxAnisotropy);
  const s = heightM / 15.0;
  const muscleMat = createMusclePbrMaterial(
    seed % 2 === 0 ? 'wall-muscle-a' : 'wall-muscle-b',
    seed % 2 === 0 ? '#8c2820' : '#7b211a',
    '#3d0b08',
    '#cfa99e',
    0xffa878,
    maxAnisotropy
  );
  const boneMat = createArmorPbrMaterial('wall-bone', '#bda590', '#543c32', 0xffb388, maxAnisotropy, 0.66, 0.05);
  const eyeMat = new THREE.MeshBasicMaterial({ color: seed % 3 === 0 ? 0xffe4aa : 0xffbe8a });
  const matDarkGum = new THREE.MeshStandardMaterial({ color: 0x2c090c, roughness: 0.78 });
  const matThroat = new THREE.MeshBasicMaterial({ color: 0x070304 });
  const matTeeth = new THREE.MeshStandardMaterial({ color: 0xbdaea0, roughness: 0.48 });

  refineBaseTitanFace(rig.root, matTeeth, matDarkGum, matThroat);

  rig.root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      if (/Hair|Brow/i.test(child.name)) {
        child.visible = false;
        return;
      }
      if (/Eye|Iris/i.test(child.name) && !/Socket|Lid/i.test(child.name)) {
        child.material = eyeMat;
        return;
      }
      if (/Pupil/i.test(child.name)) {
        child.visible = false;
        return;
      }
      if (isBodySkinMesh(child.name)) {
        child.material = muscleMat;
      }
    }
  });

  // Sculpted exposed ivory rib arches + tapered cartilage sternum ridge on chest front
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry((1.84 - i * 0.09) * s, 0.068 * s, 7, 20, Math.PI * 0.68),
      boneMat
    );
    rib.position.set(0, (0.9 - i * 0.44) * s, -0.34 * s);
    rib.rotation.set(Math.PI * 0.5, 0, Math.PI * 0.16);
    rib.castShadow = true;
    rig.chest.add(rib);
  }
  addPart(rig.chest, 'WallSternum', new THREE.CapsuleGeometry(0.14 * s, 1.45 * s, 6, 10), boneMat, 0, 0.24 * s, -1.62 * s);
  attachContactShadow(rig.root, 3.6 * s, 0.46);
  return rig;
}

/**
 * Rebuilds all 9 iconic Attack on Titan Shifter Titans with realistic procedural PBR maps
 * (albedo + Sobel tangent-space normal maps + micro-roughness maps + subsurface rim shaders),
 * refined fierce anime faces, grounded contact shadows, flush Warhammer hammer-in-hand grip,
 * and true quadruped Cart Titan rigging!
 */
export function buildNineTitanRig(id: NineTitanId, maxAnisotropy: number): TitanJoints {
  if (id === 'founding') {
    return buildFoundingColossusRig(maxAnisotropy);
  }

  const spec = getNineTitanSpec(id);
  const variant: TitanVariant = id === 'armored' || id === 'colossal' || id === 'beast' ? 0 : id === 'jaw' || id === 'cart' ? 2 : 1;
  const rig = buildTitanRig(variant, spec.arenaHeightM, maxAnisotropy);
  const s = spec.arenaHeightM / 15.0;
  const extras: NineTitanExtras = { crystalGuards: [], steamVents: [] };

  let primaryMat: THREE.Material;
  let limbAccentMat: THREE.Material | null = null;
  let hairMat: THREE.MeshStandardMaterial | null = null;
  let hideDefaultHair = false;

  const matDarkGum = new THREE.MeshStandardMaterial({ color: 0x3a0f12, roughness: 0.72 });
  const matThroat = new THREE.MeshBasicMaterial({ color: 0x090405 });
  const matTeeth = new THREE.MeshStandardMaterial({ color: 0xd0c6b2, roughness: 0.44 });
  const matArmor = createArmorPbrMaterial('shifter-armor', '#e7dac4', '#6b5944', 0xffe0b0, maxAnisotropy, 0.46, 0.14);
  const matArmorTrim = createArmorPbrMaterial('shifter-armor-trim', '#b8a287', '#4e3f30', 0xe5b884, maxAnisotropy, 0.6, 0.2);
  const matBone = createArmorPbrMaterial('shifter-bone', '#ded3bf', '#695843', 0xffdfb8, maxAnisotropy, 0.56, 0.06);
  const matSteel = new THREE.MeshStandardMaterial({ color: 0x4b5662, metalness: 0.78, roughness: 0.34 });
  const matGun = new THREE.MeshStandardMaterial({ color: 0x20272f, metalness: 0.85, roughness: 0.26 });
  const matLeather = new THREE.MeshStandardMaterial({ color: 0x3a2518, roughness: 0.82, metalness: 0.04 });
  const matCrystal = new THREE.MeshPhysicalMaterial({
    color: 0xd8f6ff,
    emissive: new THREE.Color(id === 'female' ? 0x3ea8ff : 0x56ecff),
    emissiveIntensity: 0.42,
    roughness: 0.08,
    metalness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.92,
  });

  if (id === 'colossal') {
    hideDefaultHair = true;
    primaryMat = createMusclePbrMaterial('colossal-muscle', '#8e241d', '#3e0907', '#dab9ae', 0xffaa70, maxAnisotropy);
  } else if (id === 'armored') {
    hideDefaultHair = true;
    primaryMat = createMusclePbrMaterial('armored-muscle', '#791a16', '#330605', '#c8a397', 0xffbf70, maxAnisotropy);
  } else if (id === 'female') {
    hideDefaultHair = true;
    primaryMat = createMusclePbrMaterial('female-muscle', '#a8362e', '#4c110d', '#dfbcb0', 0x7be0ff, maxAnisotropy);
    // Classic Annie pale-skin face/shoulder/knee transition material!
    limbAccentMat = createSkinPbrMaterial('female-skin', '#dfc3b0', 'rgba(182,78,66,0.18)', 0xffddc4, maxAnisotropy, 0.68);
    hairMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6c87a,
      roughness: 0.56,
      sheen: 0.45,
      sheenColor: new THREE.Color(0xfff1c4),
    });
  } else if (id === 'beast') {
    hideDefaultHair = true;
    primaryMat = createBeastFurMaterial(maxAnisotropy);
  } else if (id === 'warhammer') {
    hideDefaultHair = true;
    primaryMat = createPorcelainMaterial(maxAnisotropy);
  } else if (id === 'jaw') {
    hideDefaultHair = true;
    primaryMat = createSkinPbrMaterial('jaw-skin', '#be9f84', 'rgba(110,58,38,0.22)', 0xffe6a0, maxAnisotropy, 0.72);
    hairMat = new THREE.MeshPhysicalMaterial({ color: 0xd9bd73, roughness: 0.64, sheen: 0.35 });
  } else if (id === 'cart') {
    hideDefaultHair = true;
    primaryMat = createSkinPbrMaterial('cart-skin', '#c19c85', 'rgba(118,52,38,0.2)', 0xffc694, maxAnisotropy, 0.74);
    hairMat = new THREE.MeshStandardMaterial({ color: 0x161414, roughness: 0.74 });
  } else {
    // Attack Titan (Eren)
    hideDefaultHair = false;
    primaryMat = createSkinPbrMaterial('attack-skin', '#d8a68b', 'rgba(166,58,42,0.22)', 0x45f2b4, maxAnisotropy, 0.66);
    hairMat = new THREE.MeshPhysicalMaterial({ color: 0x171210, roughness: 0.64, sheen: 0.3 });
  }

  refineBaseTitanFace(rig.root, matTeeth, matDarkGum, matThroat);

  const eyeGlowMat = new THREE.MeshStandardMaterial({
    color: spec.eyeColorHex,
    emissive: new THREE.Color(spec.eyeColorHex),
    emissiveIntensity: id === 'cart' ? 0.15 : 1.05,
    roughness: 0.18,
  });

  rig.root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    if (hideDefaultHair && /Hair/i.test(child.name)) {
      child.visible = false;
      return;
    }
    if (/Eye|Iris/i.test(child.name) && !/Socket|Lid|Brow/i.test(child.name)) {
      child.material = eyeGlowMat;
      return;
    }
    if (hairMat && /Hair/i.test(child.name)) {
      child.material = hairMat;
      return;
    }
    if (isBodySkinMesh(child.name)) {
      if (limbAccentMat && /Cranium|JawSculpt|BackSkull|Cheek|Ear|Nose|Deltoid|KneeJoint/i.test(child.name)) {
        child.material = limbAccentMat;
      } else {
        child.material = primaryMat;
      }
    }
  });

  // Ground contact shadow scaled cleanly for every Titan
  attachContactShadow(rig.root, id === 'cart' ? 3.9 * s : id === 'colossal' ? 4.4 * s : 3.6 * s, 0.46);

  if (id === 'attack') {
    addPart(rig.head, 'ElfEarL', new THREE.ConeGeometry(0.18 * s, 0.88 * s, 7), primaryMat, -1.04 * s, 1.08 * s, -0.05 * s, -8, 0, 76);
    addPart(rig.head, 'ElfEarR', new THREE.ConeGeometry(0.18 * s, 0.88 * s, 7), primaryMat, 1.04 * s, 1.08 * s, -0.05 * s, -8, 0, -76);
    // Subtle exposed cheek sinew lines around jaw (Eren's iconic roaring grin)
    for (const side of [-1, 1]) {
      addPart(rig.head, `CheekSinew_${side}`, new THREE.BoxGeometry(0.08 * s, 0.72 * s, 0.22 * s), matDarkGum, side * 0.86 * s, 0.78 * s, -0.88 * s, 12, 0, side * 14);
    }
    // Glowing emerald hardening vein glow along knuckles
    const veinMat = new THREE.MeshBasicMaterial({ color: 0x45ffbe, transparent: true, opacity: 0.75 });
    addPart(rig.l_wrist, 'AttackVeinL', new THREE.TorusGeometry(0.54 * s, 0.06 * s, 6, 14), veinMat, 0, -0.45 * s, -0.1 * s, 90, 0, 0);
    addPart(rig.r_wrist, 'AttackVeinR', new THREE.TorusGeometry(0.54 * s, 0.06 * s, 6, 14), veinMat, 0, -0.45 * s, -0.1 * s, 90, 0, 0);
  } else if (id === 'colossal') {
    // Exposed curved ivory ribs + sternum plate + shoulder collarbones
    for (let i = 0; i < 5; i++) {
      const y = (0.98 - i * 0.44) * s;
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry((1.9 - i * 0.08) * s, 0.095 * s, 8, 24, Math.PI * 0.72),
        matBone
      );
      rib.position.set(0, y, -0.34 * s);
      rib.rotation.set(Math.PI * 0.5, 0, Math.PI * 0.14);
      rib.castShadow = true;
      rig.chest.add(rib);
    }
    addPart(rig.chest, 'ColossalSternum', new THREE.BoxGeometry(0.46 * s, 2.2 * s, 0.28 * s), matBone, 0, 0.2 * s, -1.78 * s);
    addPart(rig.chest, 'ColossalClavicleL', new THREE.CylinderGeometry(0.11 * s, 0.13 * s, 1.8 * s, 8), matBone, -0.95 * s, 1.7 * s, -1.1 * s, 12, 0, 82);
    addPart(rig.chest, 'ColossalClavicleR', new THREE.CylinderGeometry(0.11 * s, 0.13 * s, 1.8 * s, 8), matBone, 0.95 * s, 1.7 * s, -1.1 * s, 12, 0, -82);
    const ventMat = new THREE.MeshBasicMaterial({ color: 0xffd6b8, transparent: true, opacity: 0.48 });
    for (const side of [-1, 1]) {
      extras.steamVents!.push(
        addPart(rig.chest, `SteamVent_${side > 0 ? 'R' : 'L'}`, new THREE.CylinderGeometry(0.28 * s, 0.48 * s, 0.55 * s, 10), ventMat, side * 2.05 * s, 1.15 * s, 0.2 * s)
      );
    }
  } else if (id === 'armored') {
    // Full interlocking curved ivory armor plates with trim bevels over dark crimson inner muscle
    const pecGeo = new THREE.SphereGeometry(1.22 * s, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.52);
    pecGeo.scale(1.18, 0.8, 0.64);
    addPart(rig.chest, 'ArmorPecL', pecGeo, matArmor, -0.92 * s, 0.78 * s, -1.18 * s, -78, -14, -6);
    addPart(rig.chest, 'ArmorPecR', pecGeo, matArmor, 0.92 * s, 0.78 * s, -1.18 * s, -78, 14, 6);
    addPart(rig.chest, 'ArmorSternum', new THREE.BoxGeometry(0.32 * s, 1.45 * s, 0.34 * s), matArmorTrim, 0, 0.74 * s, -1.68 * s);
    addPart(rig.chest, 'ArmorBackPlate', new THREE.CylinderGeometry(1.62 * s, 1.48 * s, 1.7 * s, 16, 1, false, -Math.PI * 0.36, Math.PI * 0.72), matArmor, 0, 0.65 * s, 0.35 * s);

    for (let i = 0; i < 3; i++) {
      const ab = new THREE.Mesh(
        new THREE.CylinderGeometry((1.5 - i * 0.08) * s, (1.44 - i * 0.08) * s, 0.42 * s, 18, 1, false, Math.PI * 0.68, Math.PI * 0.64),
        matArmor
      );
      ab.position.set(0, (1.02 - i * 0.44) * s, -0.26 * s);
      ab.castShadow = true;
      ab.receiveShadow = true;
      rig.waist.add(ab);
    }

    const pGeo = new THREE.SphereGeometry(1.38 * s, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56);
    addPart(rig.l_shoulder, 'ArmorPauldronL', pGeo, matArmor, -0.1 * s, 0.34 * s, -0.04 * s, 0, 0, 26);
    addPart(rig.r_shoulder, 'ArmorPauldronR', pGeo, matArmor, 0.1 * s, 0.34 * s, -0.04 * s, 0, 0, -26);
    addPart(rig.l_shoulder, 'ArmorBicepL', new THREE.CylinderGeometry(0.92 * s, 0.78 * s, 1.5 * s, 12, 1, false, Math.PI * 0.4, Math.PI * 1.2), matArmorTrim, -0.08 * s, -1.4 * s, -0.06 * s);
    addPart(rig.r_shoulder, 'ArmorBicepR', new THREE.CylinderGeometry(0.92 * s, 0.78 * s, 1.5 * s, 12, 1, false, -Math.PI * 0.6, Math.PI * 1.2), matArmorTrim, 0.08 * s, -1.4 * s, -0.06 * s);
    addPart(rig.l_elbow, 'ArmorBracerL', new THREE.CylinderGeometry(0.86 * s, 0.68 * s, 1.9 * s, 14), matArmor, 0, -1.0 * s, -0.08 * s);
    addPart(rig.r_elbow, 'ArmorBracerR', new THREE.CylinderGeometry(0.86 * s, 0.68 * s, 1.9 * s, 14), matArmor, 0, -1.0 * s, -0.08 * s);

    // Thigh cuisses, knee caps & shin greaves
    addPart(rig.l_hip, 'ArmorThighL', new THREE.CylinderGeometry(1.06 * s, 0.88 * s, 2.2 * s, 14, 1, false, Math.PI * 0.62, Math.PI * 0.76), matArmor, 0, -1.5 * s, -0.18 * s);
    addPart(rig.r_hip, 'ArmorThighR', new THREE.CylinderGeometry(1.06 * s, 0.88 * s, 2.2 * s, 14, 1, false, Math.PI * 0.62, Math.PI * 0.76), matArmor, 0, -1.5 * s, -0.18 * s);
    addPart(rig.l_knee, 'ArmorKneeL', new THREE.SphereGeometry(0.76 * s, 12, 10), matArmorTrim, 0, 0, -0.32 * s);
    addPart(rig.r_knee, 'ArmorKneeR', new THREE.SphereGeometry(0.76 * s, 12, 10), matArmorTrim, 0, 0, -0.32 * s);
    addPart(rig.l_knee, 'ArmorGreaveL', new THREE.CylinderGeometry(0.98 * s, 0.72 * s, 2.38 * s, 14, 1, false, Math.PI * 0.62, Math.PI * 0.76), matArmor, 0, -1.1 * s, -0.18 * s);
    addPart(rig.r_knee, 'ArmorGreaveR', new THREE.CylinderGeometry(0.98 * s, 0.72 * s, 2.38 * s, 14, 1, false, Math.PI * 0.62, Math.PI * 0.76), matArmor, 0, -1.1 * s, -0.18 * s);

    const helmetGeo = new THREE.SphereGeometry(1.2 * s, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
    helmetGeo.scale(0.96, 0.94, 1.12);
    addPart(rig.head, 'ArmorHelmet', helmetGeo, matArmor, 0, 1.24 * s, 0.04 * s, -12, 0, 0);
    const jawGuard = new THREE.Mesh(
      new THREE.CylinderGeometry(0.94 * s, 0.82 * s, 0.44 * s, 14, 1, false, Math.PI * 0.65, Math.PI * 0.7),
      matArmor
    );
    jawGuard.position.set(0, -0.14 * s, -0.26 * s);
    rig.jaw.add(jawGuard);
  } else if (id === 'female') {
    for (let i = -4; i <= 4; i++) {
      addPart(rig.head, `AnnieHair_${i + 4}`, new THREE.ConeGeometry(0.26 * s, 1.9 * s, 7), hairMat!, i * 0.2 * s, 1.24 * s, 0.52 * s, -142, 0, i * -7);
    }
    extras.crystalGuards!.push(
      addPart(rig.l_wrist, 'FemaleCrystalL', new THREE.SphereGeometry(0.64 * s, 14, 10), matCrystal, 0, -0.38 * s, -0.14 * s),
      addPart(rig.r_wrist, 'FemaleCrystalR', new THREE.SphereGeometry(0.64 * s, 14, 10), matCrystal, 0, -0.38 * s, -0.14 * s),
      addPart(rig.l_elbow, 'FemaleElbowCL', new THREE.ConeGeometry(0.45 * s, 1.05 * s, 6), matCrystal, 0, 0.1 * s, 0.65 * s, 90, 0, 0),
      addPart(rig.r_elbow, 'FemaleElbowCR', new THREE.ConeGeometry(0.45 * s, 1.05 * s, 6), matCrystal, 0, 0.1 * s, 0.65 * s, 90, 0, 0),
      addPart(rig.l_knee, 'FemaleShinCL', new THREE.CylinderGeometry(0.8 * s, 0.62 * s, 1.9 * s, 12, 1, false, Math.PI * 0.55, Math.PI * 0.9), matCrystal, 0, -1.0 * s, -0.08 * s),
      addPart(rig.r_knee, 'FemaleShinCR', new THREE.CylinderGeometry(0.8 * s, 0.62 * s, 1.9 * s, 12, 1, false, Math.PI * 0.55, Math.PI * 0.9), matCrystal, 0, -1.0 * s, -0.08 * s)
    );
  } else if (id === 'beast') {
    const furMane = pvt(rig.chest, 'BeastFurMane', 0, 1.15 * s, 0.12 * s);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      addPart(furMane, `ManeTuft_${i}`, new THREE.ConeGeometry(0.56 * s, 1.95 * s, 7), primaryMat, Math.cos(a) * 1.72 * s, 0.05 * s, Math.sin(a) * 1.04 * s, -148 + Math.sin(a) * 14, 0, Math.cos(a) * 26);
    }
    addPart(rig.head, 'BeastEarL', new THREE.ConeGeometry(0.24 * s, 0.95 * s, 7), primaryMat, -1.04 * s, 1.12 * s, 0.04 * s, 0, 0, 74);
    addPart(rig.head, 'BeastEarR', new THREE.ConeGeometry(0.24 * s, 0.95 * s, 7), primaryMat, 1.04 * s, 1.12 * s, 0.04 * s, 0, 0, -74);
    addPart(rig.waist, 'BeastSatchel', new THREE.BoxGeometry(1.1 * s, 0.85 * s, 0.6 * s), matLeather, 1.75 * s, 0.15 * s, 0.1 * s, 0, 12, -16);
    rig.l_shoulder.scale.set(1.06, 1.24, 1.06);
    rig.r_shoulder.scale.set(1.06, 1.24, 1.06);
    extras.furMane = furMane;
  } else if (id === 'jaw') {
    const maskGeo = new THREE.SphereGeometry(1.0 * s, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
    maskGeo.scale(0.96, 0.86, 1.1);
    addPart(rig.head, 'JawSkullMask', maskGeo, matArmor, 0, 1.06 * s, -0.15 * s, -22, 0, 0);
    const mand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.76 * s, 0.62 * s, 0.48 * s, 12, 1, false, Math.PI * 0.55, Math.PI * 0.9),
      matArmor
    );
    mand.position.set(0, -0.18 * s, -0.25 * s);
    rig.jaw.add(mand);
    // Oversized hardened ivory claw gauntlets
    addPart(rig.l_wrist, 'JawClawL', new THREE.ConeGeometry(0.45 * s, 1.45 * s, 6), matArmor, 0, -1.05 * s, -0.25 * s, -180, 0, 0);
    addPart(rig.r_wrist, 'JawClawR', new THREE.ConeGeometry(0.45 * s, 1.45 * s, 6), matArmor, 0, -1.05 * s, -0.25 * s, -180, 0, 0);
    for (let i = 0; i < 10; i++) {
      const a = (i / 9 - 0.5) * Math.PI * 1.28;
      addPart(rig.head, `JawMane_${i}`, new THREE.ConeGeometry(0.32 * s, 2.05 * s, 6), hairMat!, Math.sin(a) * 1.05 * s, 1.22 * s, Math.cos(a) * 0.82 * s, -135, 0, Math.sin(a) * 32);
    }
  } else if (id === 'cart') {
    // Detailed riveted steel Panzer-unit backpack mounted flat on Cart Titan's horizontal back!
    const turret = pvt(rig.torso, 'CartPanzerTurret', 0, 0.45 * s, 1.65 * s);
    // Pre-counter-rotate so on the horizontal quadruped spine, the turret stands 100% upright & level!
    turret.rotation.x = 80 * DEG;
    addPart(turret, 'PanzerSaddle', new THREE.BoxGeometry(2.85 * s, 0.62 * s, 3.3 * s), matSteel, 0, 0, 0);
    addPart(turret, 'HarnessStrapF', new THREE.BoxGeometry(3.05 * s, 1.35 * s, 0.34 * s), matLeather, 0, -0.65 * s, -0.95 * s);
    addPart(turret, 'HarnessStrapB', new THREE.BoxGeometry(3.05 * s, 1.35 * s, 0.34 * s), matLeather, 0, -0.65 * s, 0.95 * s);
    addPart(turret, 'AmmoCrateL', new THREE.BoxGeometry(0.72 * s, 0.78 * s, 1.85 * s), matGun, -1.36 * s, 0.52 * s, 0.25 * s);
    addPart(turret, 'AmmoCrateR', new THREE.BoxGeometry(0.72 * s, 0.78 * s, 1.85 * s), matGun, 1.36 * s, 0.52 * s, 0.25 * s);
    addPart(turret, 'GunShield', new THREE.BoxGeometry(1.78 * s, 1.05 * s, 0.24 * s), matSteel, 0, 0.95 * s, -0.78 * s, -14, 0, 0);
    addPart(turret, 'CannonBase', new THREE.CylinderGeometry(0.72 * s, 0.88 * s, 0.82 * s, 14), matSteel, 0, 0.68 * s, -0.1 * s);
    addPart(turret, 'CannonBarrelL', new THREE.CylinderGeometry(0.14 * s, 0.2 * s, 4.4 * s, 12), matGun, -0.38 * s, 0.96 * s, -2.15 * s, 90, 0, 0);
    addPart(turret, 'CannonBarrelR', new THREE.CylinderGeometry(0.14 * s, 0.2 * s, 4.4 * s, 12), matGun, 0.38 * s, 0.96 * s, -2.15 * s, 90, 0, 0);
    addPart(turret, 'MuzzleL', new THREE.CylinderGeometry(0.22 * s, 0.2 * s, 0.42 * s, 10), matSteel, -0.38 * s, 0.96 * s, -4.3 * s, 90, 0, 0);
    addPart(turret, 'MuzzleR', new THREE.CylinderGeometry(0.22 * s, 0.2 * s, 0.42 * s, 10), matSteel, 0.38 * s, 0.96 * s, -4.3 * s, 90, 0, 0);
    for (let i = -4; i <= 4; i++) {
      addPart(rig.head, `CartHair_${i + 4}`, new THREE.ConeGeometry(0.26 * s, 2.35 * s, 6), hairMat!, i * 0.22 * s, 1.02 * s, 0.66 * s, -152, 0, i * -8);
    }
    extras.panzerTurret = turret;
  } else if (id === 'warhammer') {
    // Sleek executioner visor lattice + dorsal crystal spine ridge
    const visorGeo = new THREE.CylinderGeometry(1.12 * s, 1.08 * s, 0.42 * s, 18, 1, false, Math.PI * 0.64, Math.PI * 0.72);
    addPart(rig.head, 'WHVisor', visorGeo, matSteel, 0, 1.16 * s, -0.22 * s);
    for (let i = 0; i < 4; i++) {
      addPart(rig.head, `WHVisorSlit_${i}`, new THREE.BoxGeometry(0.1 * s, 0.48 * s, 0.14 * s), matGun, (i - 1.5) * 0.32 * s, 1.16 * s, -1.2 * s);
    }
    // Porcelain jaw cover so Warhammer wears its iconic smooth armored face instead of wide bare teeth
    const jawGuard = new THREE.Mesh(new THREE.BoxGeometry(1.38 * s, 0.54 * s, 0.85 * s), matArmor);
    jawGuard.position.set(0, 0.24 * s, -0.82 * s);
    jawGuard.castShadow = true;
    rig.head.add(jawGuard);
    addPart(rig.chest, 'WHDorsalSpine', new THREE.BoxGeometry(0.32 * s, 2.2 * s, 0.36 * s), matCrystal, 0, 0.7 * s, 1.38 * s);

    // Curl the right fingers tight around the grip so the weapon sits FLUSH in the closed fist!
    rig.r_fingers.rotation.x = -1.48;
    rig.r_wrist.rotation.set(0.08, 0, 0);

    // Mount WarhammerWeapon directly at the palm grip hollow inside r_wrist!
    const hammer = pvt(rig.r_wrist, 'WarhammerWeapon', 0.0, -0.68 * s, -0.22 * s);
    // Shaft runs straight along local Z axis through the closed hand (-Z forward, +Z pommel)
    addPart(hammer, 'WHShaft', new THREE.CylinderGeometry(0.16 * s, 0.19 * s, 11.4 * s, 12), matCrystal, 0, 0, -3.2 * s, 90, 0, 0);
    // Steel grip sleeve & guard rings directly around the palm
    addPart(hammer, 'WHGripWrap', new THREE.CylinderGeometry(0.24 * s, 0.24 * s, 1.55 * s, 12), matGun, 0, 0, 0, 90, 0, 0);
    addPart(hammer, 'WHGuardTop', new THREE.TorusGeometry(0.3 * s, 0.065 * s, 8, 16), matSteel, 0, 0, -0.78 * s);
    addPart(hammer, 'WHGuardBot', new THREE.TorusGeometry(0.3 * s, 0.065 * s, 8, 16), matSteel, 0, 0, 0.78 * s);
    // Rear faceted pommel cap
    addPart(hammer, 'WHPommel', new THREE.OctahedronGeometry(0.34 * s, 0), matCrystal, 0, 0, 2.55 * s);
    // Ornate collar + heavy beveled warhammer head seated flush on the shaft tip (z = -8.6 * s)
    addPart(hammer, 'WHCollar', new THREE.CylinderGeometry(0.46 * s, 0.34 * s, 0.72 * s, 8), matSteel, 0, 0, -7.85 * s, 90, 0, 0);
    addPart(hammer, 'WHHeadCore', new THREE.BoxGeometry(1.52 * s, 1.75 * s, 2.35 * s), matCrystal, 0, 0, -8.85 * s);
    // Forward & back striking anvil faces + top war-pick spike
    addPart(hammer, 'WHFaceFront', new THREE.BoxGeometry(1.78 * s, 2.02 * s, 0.56 * s), matArmor, 0, 0, -10.12 * s);
    addPart(hammer, 'WHFaceBack', new THREE.CylinderGeometry(0.34 * s, 0.85 * s, 1.9 * s, 6), matCrystal, 0, 0, -7.1 * s, 90, 0, 0);
    addPart(hammer, 'WHSideBladeL', new THREE.ConeGeometry(0.54 * s, 1.95 * s, 4), matCrystal, -1.55 * s, 0, -8.85 * s, 0, 0, 90);
    addPart(hammer, 'WHSideBladeR', new THREE.ConeGeometry(0.54 * s, 1.95 * s, 4), matCrystal, 1.55 * s, 0, -8.85 * s, 0, 0, -90);
    addPart(hammer, 'WHTopSpike', new THREE.ConeGeometry(0.48 * s, 2.25 * s, 6), matCrystal, 0, 1.85 * s, -8.85 * s);
    extras.warhammerWeapon = hammer;
  }

  rig.root.userData.nineTitanId = id;
  rig.root.userData.nineTitanExtras = extras;
  return rig;
}

/**
 * True quadruped 4-legged idle stance AND galloping run cycle for the Cart Titan!
 * Keeps hands and feet grounded at y ≈ 0, spine horizontal, head looking forward,
 * and the Panzer artillery turret upright and level across its back.
 */
export function updateCartQuadrupedAnimation(
  rig: TitanJoints,
  bobTime: number,
  walking: boolean,
  delta: number
): void {
  const k = Math.min(1, Math.max(0.08, 1 - Math.exp(-12 * delta)));
  const s = Math.sin(bobTime * (walking ? 1.85 : 0.7));
  const c = Math.cos(bobTime * (walking ? 1.85 : 0.7));
  const sOpp = Math.sin(bobTime * (walking ? 1.85 : 0.7) + Math.PI);
  const cOpp = Math.cos(bobTime * (walking ? 1.85 : 0.7) + Math.PI);

  const lerpRot = (obj: THREE.Object3D, rxDeg: number, ryDeg: number, rzDeg: number) => {
    obj.rotation.x = THREE.MathUtils.lerp(obj.rotation.x, rxDeg * DEG, k);
    obj.rotation.y = THREE.MathUtils.lerp(obj.rotation.y, ryDeg * DEG, k);
    obj.rotation.z = THREE.MathUtils.lerp(obj.rotation.z, rzDeg * DEG, k);
  };

  // Horizontal quadruped spine (~ -80 deg pitches +Y torso straight forward along -Z!)
  const spineBounce = walking ? Math.abs(s) * 0.16 * (rig.heightM / 4.8) : Math.sin(bobTime * 1.4) * 0.04;
  const targetHipsY = rig.hipsBaseY * 0.68 + spineBounce;
  rig.hips.position.y = THREE.MathUtils.lerp(rig.hips.position.y, targetHipsY, k);

  lerpRot(rig.waist, walking ? -72 + s * 6 : -72, walking ? c * 4 : 0, 0);
  lerpRot(rig.torso, walking ? -8 + c * 4 : -8, walking ? -c * 5 : 0, 0);
  lerpRot(rig.chest, 0, 0, 0);

  // Raise neck & head straight forward looking ahead menacingly
  lerpRot(rig.neck, walking ? 44 - s * 4 : 46, 0, 0);
  lerpRot(rig.head, walking ? 32 + s * 3 : 32, walking ? c * 4 : Math.sin(bobTime * 0.9) * 5, 0);
  lerpRot(rig.jaw, -12 - Math.abs(s) * (walking ? 20 : 8), 0, 0);

  // Front legs (arms): counter-rotated +78 deg from torso so they drop straight down to ground!
  const fStride = walking ? 34 : 0;
  const fKnee = walking ? 26 : 0;
  lerpRot(rig.l_clavicle, 0, 0, -6);
  lerpRot(rig.r_clavicle, 0, 0, 6);
  lerpRot(rig.l_shoulder, 78 + s * fStride, 0, -10);
  lerpRot(rig.l_elbow, -16 + Math.max(0, -c) * fKnee, 0, 0);
  lerpRot(rig.l_wrist, 62 - s * 14, 0, 0);
  lerpRot(rig.r_shoulder, 78 + sOpp * fStride, 0, 10);
  lerpRot(rig.r_elbow, -16 + Math.max(0, -cOpp) * fKnee, 0, 0);
  lerpRot(rig.r_wrist, 62 - sOpp * 14, 0, 0);

  // Rear legs: crouched diagonal quadruped stance & gallop push-off
  const bStride = walking ? 32 : 0;
  const bKnee = walking ? 28 : 0;
  lerpRot(rig.l_hip, 48 + sOpp * bStride, 0, -10);
  lerpRot(rig.l_knee, -86 + Math.max(0, -cOpp) * bKnee, 0, 0);
  lerpRot(rig.l_ankle, 38 - sOpp * 14, 0, 0);
  lerpRot(rig.r_hip, 48 + s * bStride, 0, 10);
  lerpRot(rig.r_knee, -86 + Math.max(0, -c) * bKnee, 0, 0);
  lerpRot(rig.r_ankle, 38 - s * 14, 0, 0);

  const extras = rig.root.userData.nineTitanExtras as NineTitanExtras | undefined;
  if (extras?.panzerTurret) {
    extras.panzerTurret.rotation.x = THREE.MathUtils.lerp(extras.panzerTurret.rotation.x, 80 * DEG, k);
  }
}

/**
 * Applies anime-faithful signature combat pose animations for each of the 9 Titans.
 */
export function updateNineTitanSignaturePose(
  rig: TitanJoints,
  id: NineTitanId,
  progress: number
): void {
  const arc = Math.sin(progress * Math.PI);
  const slam = progress > 0.45 ? Math.min(1, (progress - 0.45) / 0.2) : 0;

  switch (id) {
    case 'founding':
      rig.head.rotation.x = -0.24 * arc;
      rig.jaw.rotation.x = -0.68 * arc;
      rig.l_shoulder.rotation.set(0.32 * arc, 0, -0.42 * arc);
      rig.r_shoulder.rotation.set(0.32 * arc, 0, 0.42 * arc);
      break;
    case 'female':
      rig.waist.rotation.x = 0.26 * arc;
      rig.head.rotation.x = -0.4 * arc;
      rig.jaw.rotation.x = -0.95 * arc;
      rig.l_shoulder.rotation.set(0.55 * arc, 0, -1.05 * arc);
      rig.r_shoulder.rotation.set(0.55 * arc, 0, 1.05 * arc);
      break;
    case 'colossal':
      rig.torso.rotation.x = -0.2 * arc;
      rig.jaw.rotation.x = -0.88 * arc;
      rig.l_shoulder.rotation.set(0.75 * arc, 0, -0.7 * arc);
      rig.r_shoulder.rotation.set(0.75 * arc, 0, 0.7 * arc);
      break;
    case 'armored':
      rig.waist.rotation.x = -0.48 * arc;
      rig.head.rotation.x = 0.32 * arc;
      rig.r_shoulder.rotation.set(1.15 * arc, 0, 0.4 * arc);
      rig.l_shoulder.rotation.set(-0.5 * arc, 0, -0.4 * arc);
      break;
    case 'beast':
      if (progress < 0.48) {
        const w = progress / 0.48;
        rig.torso.rotation.y = -0.9 * w;
        rig.r_shoulder.rotation.set(-1.95 * w, 0, 0.6 * w);
      } else {
        const f = (progress - 0.48) / 0.52;
        rig.torso.rotation.y = -0.9 + 1.8 * f;
        rig.r_shoulder.rotation.set(-1.95 + 3.2 * f, 0, 0.6 * (1 - f));
      }
      break;
    case 'warhammer':
      // Overhead warhammer arc keeping grip locked in closed right fist!
      rig.r_shoulder.rotation.set(-2.15 * arc + 2.55 * slam, 0, 0.14);
      rig.r_elbow.rotation.set(0.28 * arc, 0, 0);
      rig.r_wrist.rotation.set(0.08, 0, 0);
      rig.torso.rotation.x = 0.25 * arc - 0.52 * slam;
      rig.jaw.rotation.x = -0.35 * slam;
      break;
    case 'cart': {
      const extras = rig.root.userData.nineTitanExtras as NineTitanExtras | undefined;
      if (extras?.panzerTurret) {
        extras.panzerTurret.position.z = (1.65 + Math.sin(progress * Math.PI * 6) * 0.2 * arc) * (rig.heightM / 15);
      }
      break;
    }
    case 'jaw':
      rig.waist.rotation.x = -0.52 * arc;
      rig.l_shoulder.rotation.set(1.45 * arc, 0, -0.5 * arc);
      rig.r_shoulder.rotation.set(1.45 * arc, 0, 0.5 * arc);
      rig.jaw.rotation.x = -1.0 * arc;
      break;
    case 'attack':
    default:
      rig.jaw.rotation.x = -0.9 * arc;
      rig.torso.rotation.y = -0.4 + 0.85 * progress;
      rig.r_shoulder.rotation.set(-0.55 + 1.95 * slam, 0, 0.3);
      rig.l_shoulder.rotation.set(0.5, 0, -0.6);
      break;
  }
}

/**
 * Eerie breathing idle sway for the colossal skeletal Founding Titan and its Paths tree.
 */
export function updateFoundingColossusIdle(rig: TitanJoints, t: number): void {
  rig.hips.position.y = rig.hipsBaseY + Math.sin(t * 0.7) * 0.4;
  rig.waist.rotation.set(Math.sin(t * 0.55) * 0.018, 0, Math.sin(t * 0.4) * 0.015);
  rig.torso.rotation.set(Math.sin(t * 0.6) * 0.02, Math.cos(t * 0.35) * 0.02, 0);
  rig.chest.rotation.set(0, 0, 0);
  rig.head.rotation.set(Math.sin(t * 0.65) * 0.05, Math.sin(t * 0.4) * 0.04, 0);
  rig.jaw.rotation.set(-0.18 - Math.abs(Math.sin(t * 0.8)) * 0.14, 0, 0);
  rig.l_shoulder.rotation.set(Math.sin(t * 0.5) * 0.06, 0, -0.05 - Math.sin(t * 0.45) * 0.04);
  rig.l_elbow.rotation.set(0.1 + Math.sin(t * 0.6) * 0.05, 0, 0);
  rig.r_shoulder.rotation.set(Math.cos(t * 0.5) * 0.06, 0, 0.05 + Math.cos(t * 0.45) * 0.04);
  rig.r_elbow.rotation.set(0.1 + Math.cos(t * 0.6) * 0.05, 0, 0);
  const tree = rig.root.userData.pathsTree as THREE.Group | undefined;
  if (tree) {
    const pulse = 1.0 + Math.sin(t * 2.1) * 0.045;
    tree.scale.set(pulse, 1.0 + Math.sin(t * 1.4) * 0.03, pulse);
  }
}

/**
 * 3 distinct brutal anime Titan attack animations chained as a full combo:
 * Step 1: Overhead Right Hammer Smash
 * Step 2: Wide Left Sweeping Claw Slash
 * Step 3: Furious Double-Arm Ground Slam & Roar
 */
export function updateTitanComboPose(
  rig: TitanJoints,
  step: 1 | 2 | 3,
  progress: number
): void {
  const wind = Math.min(1, progress / 0.42);
  const snap = progress > 0.42 ? Math.min(1, (progress - 0.42) / 0.24) : 0;
  const recover = progress > 0.72 ? (progress - 0.72) / 0.28 : 0;
  const easeSnap = snap * snap * (3 - 2 * snap);
  const env = 1 - recover * recover;

  if (step === 1) {
    const shX = (-2.3 * wind + 3.55 * easeSnap) * env;
    rig.torso.rotation.y = (-0.52 * wind + 1.02 * easeSnap) * env;
    rig.waist.rotation.x = (0.18 * wind - 0.52 * easeSnap) * env;
    rig.head.rotation.x = (-0.2 * wind + 0.34 * easeSnap) * env;
    rig.jaw.rotation.x = (-0.42 * wind - 0.45 * easeSnap) * env;
    rig.r_shoulder.rotation.set(shX, 0.16 * env, 0.34 * env);
    rig.r_elbow.rotation.set((0.45 * wind - 0.2 * easeSnap) * env, 0, 0);
    rig.l_shoulder.rotation.set((0.35 * wind - 0.4 * easeSnap) * env, 0, -0.35 * env);
  } else if (step === 2) {
    rig.torso.rotation.y = (0.72 * wind - 1.56 * easeSnap) * env;
    rig.waist.rotation.y = (0.28 * wind - 0.55 * easeSnap) * env;
    rig.waist.rotation.x = (-0.18 * easeSnap) * env;
    rig.jaw.rotation.x = (-0.58 * easeSnap - 0.22 * wind) * env;
    rig.l_shoulder.rotation.set((0.95 * wind + 0.38 * easeSnap) * env, (0.55 * wind - 1.35 * easeSnap) * env, (-0.95 * wind + 0.45 * easeSnap) * env);
    rig.l_elbow.rotation.set((0.28 * wind - 0.1 * easeSnap) * env, 0, 0);
    rig.r_shoulder.rotation.set((-0.3 * wind) * env, 0, 0.42 * env);
  } else {
    const armX = (-2.45 * wind + 3.85 * easeSnap) * env;
    rig.waist.rotation.x = (0.34 * wind - 0.78 * easeSnap) * env;
    rig.torso.rotation.x = (0.24 * wind - 0.42 * easeSnap) * env;
    rig.head.rotation.x = (-0.42 * wind + 0.48 * easeSnap) * env;
    rig.jaw.rotation.x = (-0.98 * wind + 0.25 * easeSnap) * env;
    rig.l_shoulder.rotation.set(armX, -0.18 * env, (-0.48 * wind + 0.28 * easeSnap) * env);
    rig.r_shoulder.rotation.set(armX, 0.18 * env, (0.48 * wind - 0.28 * easeSnap) * env);
    rig.l_elbow.rotation.set((0.4 * wind - 0.22 * easeSnap) * env, 0, 0);
    rig.r_elbow.rotation.set((0.4 * wind - 0.22 * easeSnap) * env, 0, 0);
  }
}
