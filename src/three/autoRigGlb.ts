import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import {
  buildAutoRigBoneLayout,
  computeVertexSkinWeights,
  detectPreferredRigMode,
  detectUprightRotationDeg,
  type AutoRigBoneSpec,
  type AutoRigMode,
} from '../utils/autoRigMath';
import type { ImportedRigResult } from './rigExportImport';

export interface AutoRigOptions {
  targetHeightM: number;
  mode: AutoRigMode | 'auto';
  armSpread: number;
  legSpacing: number;
  autoUpright?: boolean;
  extraRotationDeg?: { rx: number; ry: number; rz: number };
  weightSharpness?: number;
}

export interface AutoRigResult extends ImportedRigResult {
  modeUsed: AutoRigMode;
  boneCount: number;
  meshCount: number;
  vertexCount: number;
  targetHeightM: number;
  autoRotated: boolean;
  appliedRotationDeg: { rx: number; ry: number; rz: number };
  rigRoot: THREE.Group;
  skeletonHelper: THREE.SkeletonHelper;
  exportRiggedGlb: () => Promise<{ fileName: string; sizeBytes: number; clipCount: number }>;
  setShowBones: (show: boolean) => void;
}

function makeBoneEulerTrack(
  boneName: string,
  times: number[],
  eulersDeg: Array<[number, number, number]>
): THREE.QuaternionKeyframeTrack {
  const values: number[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const deg = Math.PI / 180;
  for (const [rx, ry, rz] of eulersDeg) {
    e.set(rx * deg, ry * deg, rz * deg, 'XYZ');
    q.setFromEuler(e);
    values.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, values);
}

function buildAutoRigClips(boneNames: Set<string>, mode: AutoRigMode): THREE.AnimationClip[] {
  const has = (n: string) => boneNames.has(n);
  const clips: THREE.AnimationClip[] = [];

  if (mode === 'quadruped') {
    const idle: THREE.KeyframeTrack[] = [];
    if (has('Spine')) idle.push(makeBoneEulerTrack('Spine', [0, 0.9, 1.8], [[0, 0, 0], [3, 0, 0], [0, 0, 0]]));
    if (has('Chest')) idle.push(makeBoneEulerTrack('Chest', [0, 0.9, 1.8], [[0, 0, 0], [-3, 0, 0], [0, 0, 0]]));
    if (has('Head')) idle.push(makeBoneEulerTrack('Head', [0, 0.9, 1.8], [[0, 0, 0], [4, 5, 0], [0, 0, 0]]));
    if (has('Tail')) idle.push(makeBoneEulerTrack('Tail', [0, 0.9, 1.8], [[0, -10, 0], [0, 10, 0], [0, -10, 0]]));
    if (idle.length) clips.push(new THREE.AnimationClip('IDLE', 1.8, idle));

    const run: THREE.KeyframeTrack[] = [];
    const tRun = [0, 0.16, 0.32, 0.48, 0.64];
    if (has('FrontLeftUpperLeg')) run.push(makeBoneEulerTrack('FrontLeftUpperLeg', tRun, [[28, 0, 0], [0, 0, 0], [-28, 0, 0], [0, 0, 0], [28, 0, 0]]));
    if (has('FrontRightUpperLeg')) run.push(makeBoneEulerTrack('FrontRightUpperLeg', tRun, [[-28, 0, 0], [0, 0, 0], [28, 0, 0], [0, 0, 0], [-28, 0, 0]]));
    if (has('BackLeftUpperLeg')) run.push(makeBoneEulerTrack('BackLeftUpperLeg', tRun, [[-26, 0, 0], [0, 0, 0], [26, 0, 0], [0, 0, 0], [-26, 0, 0]]));
    if (has('BackRightUpperLeg')) run.push(makeBoneEulerTrack('BackRightUpperLeg', tRun, [[26, 0, 0], [0, 0, 0], [-26, 0, 0], [0, 0, 0], [26, 0, 0]]));
    if (has('FrontLeftLowerLeg')) run.push(makeBoneEulerTrack('FrontLeftLowerLeg', tRun, [[-12, 0, 0], [-28, 0, 0], [-8, 0, 0], [-14, 0, 0], [-12, 0, 0]]));
    if (has('FrontRightLowerLeg')) run.push(makeBoneEulerTrack('FrontRightLowerLeg', tRun, [[-8, 0, 0], [-14, 0, 0], [-12, 0, 0], [-28, 0, 0], [-8, 0, 0]]));
    if (has('BackLeftLowerLeg')) run.push(makeBoneEulerTrack('BackLeftLowerLeg', tRun, [[10, 0, 0], [26, 0, 0], [8, 0, 0], [16, 0, 0], [10, 0, 0]]));
    if (has('BackRightLowerLeg')) run.push(makeBoneEulerTrack('BackRightLowerLeg', tRun, [[8, 0, 0], [16, 0, 0], [10, 0, 0], [26, 0, 0], [8, 0, 0]]));
    if (has('Spine')) run.push(makeBoneEulerTrack('Spine', tRun, [[6, 0, 0], [-4, 0, 0], [6, 0, 0], [-4, 0, 0], [6, 0, 0]]));
    if (run.length) clips.push(new THREE.AnimationClip('RUN', 0.64, run));

    const atk: THREE.KeyframeTrack[] = [];
    if (has('Chest')) atk.push(makeBoneEulerTrack('Chest', [0, 0.28, 0.65], [[0, 0, 0], [-18, 0, 0], [0, 0, 0]]));
    if (has('Neck')) atk.push(makeBoneEulerTrack('Neck', [0, 0.28, 0.65], [[0, 0, 0], [-24, 0, 0], [0, 0, 0]]));
    if (has('FrontRightUpperLeg')) atk.push(makeBoneEulerTrack('FrontRightUpperLeg', [0, 0.28, 0.65], [[0, 0, 0], [42, 0, 0], [0, 0, 0]]));
    if (atk.length) clips.push(new THREE.AnimationClip('ATTACK_OR_ROAR', 0.65, atk));

    const death: THREE.KeyframeTrack[] = [];
    if (has('Hips')) death.push(makeBoneEulerTrack('Hips', [0, 0.6, 1.3], [[0, 0, 0], [0, 0, 22], [0, 0, 82]]));
    if (has('Neck')) death.push(makeBoneEulerTrack('Neck', [0, 0.6, 1.3], [[0, 0, 0], [18, 0, 0], [32, 0, 0]]));
    if (death.length) clips.push(new THREE.AnimationClip('DEATH', 1.3, death));
    return clips;
  }

  // Humanoid 4-clip set (IDLE, RUN, ATTACK_OR_ROAR, DEATH)
  const idle: THREE.KeyframeTrack[] = [];
  if (has('Chest')) idle.push(makeBoneEulerTrack('Chest', [0, 0.9, 1.8], [[0, 0, 0], [3.5, 0, 0], [0, 0, 0]]));
  if (has('Head')) idle.push(makeBoneEulerTrack('Head', [0, 0.9, 1.8], [[0, 0, 0], [-2.5, 4, 0], [0, 0, 0]]));
  if (has('LeftUpperArm')) idle.push(makeBoneEulerTrack('LeftUpperArm', [0, 0.9, 1.8], [[0, 0, -4], [4, 0, -8], [0, 0, -4]]));
  if (has('RightUpperArm')) idle.push(makeBoneEulerTrack('RightUpperArm', [0, 0.9, 1.8], [[0, 0, 4], [4, 0, 8], [0, 0, 4]]));
  if (idle.length) clips.push(new THREE.AnimationClip('IDLE', 1.8, idle));

  const run: THREE.KeyframeTrack[] = [];
  const tRun = [0, 0.2, 0.4, 0.6, 0.8];
  if (has('Spine')) run.push(makeBoneEulerTrack('Spine', tRun, [[-8, 6, 0], [-10, 0, 0], [-8, -6, 0], [-10, 0, 0], [-8, 6, 0]]));
  if (has('LeftUpperLeg')) run.push(makeBoneEulerTrack('LeftUpperLeg', tRun, [[32, 0, 0], [0, 0, 0], [-30, 0, 0], [0, 0, 0], [32, 0, 0]]));
  if (has('RightUpperLeg')) run.push(makeBoneEulerTrack('RightUpperLeg', tRun, [[-30, 0, 0], [0, 0, 0], [32, 0, 0], [0, 0, 0], [-30, 0, 0]]));
  if (has('LeftLowerLeg')) run.push(makeBoneEulerTrack('LeftLowerLeg', tRun, [[-10, 0, 0], [-36, 0, 0], [-18, 0, 0], [-44, 0, 0], [-10, 0, 0]]));
  if (has('RightLowerLeg')) run.push(makeBoneEulerTrack('RightLowerLeg', tRun, [[-18, 0, 0], [-44, 0, 0], [-10, 0, 0], [-36, 0, 0], [-18, 0, 0]]));
  if (has('LeftUpperArm')) run.push(makeBoneEulerTrack('LeftUpperArm', tRun, [[-28, 0, -6], [0, 0, -6], [28, 0, -6], [0, 0, -6], [-28, 0, -6]]));
  if (has('RightUpperArm')) run.push(makeBoneEulerTrack('RightUpperArm', tRun, [[28, 0, 6], [0, 0, 6], [-28, 0, 6], [0, 0, 6], [28, 0, 6]]));
  if (has('LeftForeArm')) run.push(makeBoneEulerTrack('LeftForeArm', tRun, [[18, 0, 0], [28, 0, 0], [12, 0, 0], [22, 0, 0], [18, 0, 0]]));
  if (has('RightForeArm')) run.push(makeBoneEulerTrack('RightForeArm', tRun, [[12, 0, 0], [22, 0, 0], [18, 0, 0], [28, 0, 0], [12, 0, 0]]));
  if (run.length) clips.push(new THREE.AnimationClip('RUN', 0.8, run));

  const atk: THREE.KeyframeTrack[] = [];
  if (has('Chest')) atk.push(makeBoneEulerTrack('Chest', [0, 0.28, 0.56, 0.85], [[0, 0, 0], [14, -22, 0], [-22, 26, 0], [0, 0, 0]]));
  if (has('RightUpperArm')) atk.push(makeBoneEulerTrack('RightUpperArm', [0, 0.28, 0.56, 0.85], [[0, 0, 6], [78, 0, 26], [-24, 0, 12], [0, 0, 6]]));
  if (has('LeftUpperArm')) atk.push(makeBoneEulerTrack('LeftUpperArm', [0, 0.28, 0.56, 0.85], [[0, 0, -6], [12, 0, -18], [52, 0, -32], [0, 0, -6]]));
  if (has('Head')) atk.push(makeBoneEulerTrack('Head', [0, 0.28, 0.56, 0.85], [[0, 0, 0], [-14, 14, 0], [18, -14, 0], [0, 0, 0]]));
  if (atk.length) clips.push(new THREE.AnimationClip('ATTACK_OR_ROAR', 0.85, atk));

  const death: THREE.KeyframeTrack[] = [];
  if (has('Hips')) death.push(makeBoneEulerTrack('Hips', [0, 0.65, 1.45], [[0, 0, 0], [-28, 0, 6], [-86, 12, 8]]));
  if (has('LeftLowerLeg')) death.push(makeBoneEulerTrack('LeftLowerLeg', [0, 0.65, 1.45], [[0, 0, 0], [-62, 0, 0], [-95, 0, 0]]));
  if (has('RightLowerLeg')) death.push(makeBoneEulerTrack('RightLowerLeg', [0, 0.65, 1.45], [[0, 0, 0], [-62, 0, 0], [-95, 0, 0]]));
  if (has('LeftUpperArm')) death.push(makeBoneEulerTrack('LeftUpperArm', [0, 0.65, 1.45], [[0, 0, -4], [24, 0, -28], [46, 0, -52]]));
  if (has('RightUpperArm')) death.push(makeBoneEulerTrack('RightUpperArm', [0, 0.65, 1.45], [[0, 0, 4], [24, 0, 28], [46, 0, 52]]));
  if (death.length) clips.push(new THREE.AnimationClip('DEATH', 1.45, death));

  return clips;
}

function buildBoneHierarchy(specs: AutoRigBoneSpec[]): THREE.Bone[] {
  const bones: THREE.Bone[] = specs.map((spec) => {
    const b = new THREE.Bone();
    b.name = spec.name;
    return b;
  });

  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i];
    if (spec.parentIndex === -1) {
      bones[i].position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    } else {
      const parent = specs[spec.parentIndex];
      bones[i].position.set(
        spec.pos[0] - parent.pos[0],
        spec.pos[1] - parent.pos[1],
        spec.pos[2] - parent.pos[2]
      );
      bones[spec.parentIndex].add(bones[i]);
    }
  }
  return bones;
}

/**
 * Loads ANY static .GLB / .GLTF model from the user's computer, constructs a real
 * named Skeleton (19-bone humanoid or 18-bone quadruped), computes smooth normalized
 * 4-bone capsule skin weights directly in the browser, embeds 4 AnimationClips
 * (IDLE, RUN, ATTACK_OR_ROAR, DEATH), and returns a previewable + exportable SkinnedMesh rig!
 */
export async function autoRigGlbFile(file: File, options: AutoRigOptions): Promise<AutoRigResult> {
  const bytes = await file.arrayBuffer();
  const loader = new GLTFLoader();
  const gltf = await new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>(
    (resolve, reject) => {
      loader.parse(bytes, '', (res) => resolve(res), (err) => reject(err));
    }
  );

  // Collect all mesh geometry first (handles multi-part GLBs and already-skinned exports safely)
  const srcRoot = gltf.scene;
  srcRoot.updateMatrixWorld(true);

  const meshesToConvert: THREE.Mesh[] = [];
  srcRoot.traverse((child) => {
    if (child instanceof THREE.Mesh && child.geometry) {
      meshesToConvert.push(child);
    }
  });

  if (meshesToConvert.length === 0) {
    throw new Error('GLB dosyası içinde mesh bulunamadı.');
  }

  // Sample exact world-space vertices (never fooled by lying-flat Z-up exports or stale SkinnedMesh boxes)
  const sampledPoints: Array<[number, number, number]> = [];
  let totalRawVerts = 0;
  for (const m of meshesToConvert) {
    const attr = m.geometry.attributes.position as THREE.BufferAttribute | undefined;
    if (attr) totalRawVerts += attr.count;
  }
  const stride = Math.max(1, Math.floor(totalRawVerts / 4000));
  const tmpSample = new THREE.Vector3();
  for (const m of meshesToConvert) {
    const attr = m.geometry.attributes.position as THREE.BufferAttribute | undefined;
    if (!attr) continue;
    for (let i = 0; i < attr.count; i += stride) {
      tmpSample.fromBufferAttribute(attr, i).applyMatrix4(m.matrixWorld);
      sampledPoints.push([tmpSample.x, tmpSample.y, tmpSample.z]);
    }
  }

  if (sampledPoints.length === 0) {
    throw new Error('Modelde geçerli bir 3B geometri bulunamadı.');
  }

  // Auto-stand lying-flat GLBs (e.g. Blender/Sketchfab Z-up exports lying on back/side)
  const upright =
    options.autoUpright === false
      ? { rx: 0, ry: 0, rz: 0, wasRotated: false, reason: 'already_upright' as const }
      : detectUprightRotationDeg(sampledPoints);
  const extra = options.extraRotationDeg ?? { rx: 0, ry: 0, rz: 0 };
  const deg = Math.PI / 180;

  const tiltMat = new THREE.Matrix4().makeRotationFromEuler(
    new THREE.Euler(upright.rx * deg, 0, upright.rz * deg, 'XYZ')
  );
  const yawAlignMat = new THREE.Matrix4().makeRotationY(upright.ry * deg);
  const extraMat = new THREE.Matrix4().makeRotationFromEuler(
    new THREE.Euler(extra.rx * deg, extra.ry * deg, extra.rz * deg, 'XYZ')
  );
  // Apply upright tilt -> Y arm-span alignment -> user's manual fine-tune rotation
  const orientMat = new THREE.Matrix4()
    .multiply(extraMat)
    .multiply(yawAlignMat)
    .multiply(tiltMat);

  // Measure EXACT oriented vertex bounds across all meshes
  const rotBox = new THREE.Box3();
  const meshOrientMat = new THREE.Matrix4();
  const tmpBoxV = new THREE.Vector3();
  for (const m of meshesToConvert) {
    const attr = m.geometry.attributes.position as THREE.BufferAttribute | undefined;
    if (!attr) continue;
    meshOrientMat.multiplyMatrices(orientMat, m.matrixWorld);
    for (let i = 0; i < attr.count; i++) {
      tmpBoxV.fromBufferAttribute(attr, i).applyMatrix4(meshOrientMat);
      rotBox.expandByPoint(tmpBoxV);
    }
  }

  const rawSize = rotBox.getSize(new THREE.Vector3());
  if (!Number.isFinite(rawSize.y) || rawSize.y < 1e-4) {
    throw new Error('Modelde geçerli bir 3B yükseklik bulunamadı.');
  }
  const scaleFactor = Math.max(0.1, options.targetHeightM) / rawSize.y;
  const rawCenter = rotBox.getCenter(new THREE.Vector3());

  // Normalize upright mesh: scale true height -> targetHeightM, center X=0, Z=0, ground feet on Y=0
  const normMatrix = new THREE.Matrix4()
    .makeScale(scaleFactor, scaleFactor, scaleFactor)
    .multiply(new THREE.Matrix4().makeTranslation(-rawCenter.x, -rotBox.min.y, -rawCenter.z))
    .multiply(orientMat);

  const normBounds = {
    width: Math.max(0.05, rawSize.x * scaleFactor),
    height: Math.max(0.05, rawSize.y * scaleFactor),
    depth: Math.max(0.05, rawSize.z * scaleFactor),
  };
  const modeUsed: AutoRigMode =
    options.mode === 'auto' ? detectPreferredRigMode(normBounds) : options.mode;

  const boneSpecs = buildAutoRigBoneLayout(
    normBounds,
    modeUsed,
    options.armSpread,
    options.legSpacing
  );
  const bones = buildBoneHierarchy(boneSpecs);
  const boneNames = new Set(boneSpecs.map((b) => b.name));

  // Container exported to GLB (strictly clean: bones + skinned meshes only)
  const rigRoot = new THREE.Group();
  const baseName = file.name.replace(/\.(glb|gltf)$/i, '').replace(/[^\w\-]+/g, '_') || 'model';
  rigRoot.name = `${baseName}_AutoRig`;
  rigRoot.add(bones[0]);
  rigRoot.updateMatrixWorld(true);

  const skeleton = new THREE.Skeleton(bones);
  const sharpness = options.weightSharpness ?? 4.2;

  let vertexCount = 0;
  const bakeMatrix = new THREE.Matrix4();
  const vPos = new THREE.Vector3();

  for (let mIdx = 0; mIdx < meshesToConvert.length; mIdx++) {
    const srcMesh = meshesToConvert[mIdx];
    const geo = srcMesh.geometry.clone();

    // Strip any pre-existing broken skin attributes so downloaded rigged GLBs re-bind cleanly
    if (geo.attributes.skinIndex) geo.deleteAttribute('skinIndex');
    if (geo.attributes.skinWeight) geo.deleteAttribute('skinWeight');

    // Bake world transform + auto-upright orientation + normalization cleanly into vertices
    bakeMatrix.multiplyMatrices(normMatrix, srcMesh.matrixWorld);
    geo.applyMatrix4(bakeMatrix);
    if (!geo.attributes.normal) {
      geo.computeVertexNormals();
    }

    const posAttr = geo.attributes.position as THREE.BufferAttribute | undefined;
    if (!posAttr || posAttr.count === 0) continue;

    const count = posAttr.count;
    vertexCount += count;
    const skinIndices = new Uint16Array(count * 4);
    const skinWeights = new Float32Array(count * 4);

    for (let i = 0; i < count; i++) {
      vPos.fromBufferAttribute(posAttr, i);
      const res = computeVertexSkinWeights(
        vPos.x,
        vPos.y,
        vPos.z,
        boneSpecs,
        normBounds.height,
        sharpness
      );
      const o = i * 4;
      skinIndices[o] = res.indices[0];
      skinIndices[o + 1] = res.indices[1];
      skinIndices[o + 2] = res.indices[2];
      skinIndices[o + 3] = res.indices[3];
      skinWeights[o] = res.weights[0];
      skinWeights[o + 1] = res.weights[1];
      skinWeights[o + 2] = res.weights[2];
      skinWeights[o + 3] = res.weights[3];
    }

    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

    // Preserve original material(s) cleanly and ensure crisp shadows
    const clonedMat = Array.isArray(srcMesh.material)
      ? srcMesh.material.map((m) => m.clone())
      : srcMesh.material.clone();
    const skinned = new THREE.SkinnedMesh(geo, clonedMat);
    skinned.name = srcMesh.name || `Mesh_${mIdx}`;
    skinned.castShadow = true;
    skinned.receiveShadow = true;
    skinned.bind(skeleton);
    rigRoot.add(skinned);
  }

  // Build wrapper for arena display (keeps SkeletonHelper strictly separate from GLB export)
  const displayGroup = new THREE.Group();
  displayGroup.name = `AutoRigPreview_${baseName}`;
  displayGroup.add(rigRoot);

  const skeletonHelper = new THREE.SkeletonHelper(bones[0]);
  skeletonHelper.name = 'AutoRigSkeletonHelper';
  skeletonHelper.visible = true;
  skeletonHelper.renderOrder = 999;
  if (skeletonHelper.material instanceof THREE.LineBasicMaterial) {
    skeletonHelper.material.depthTest = false;
    skeletonHelper.material.depthWrite = false;
    skeletonHelper.material.transparent = true;
    skeletonHelper.material.opacity = 0.95;
  }

  const restPose = bones.map((b) => ({ pos: b.position.clone(), quat: b.quaternion.clone() }));
  const clips = buildAutoRigClips(boneNames, modeUsed);
  const mixer = new THREE.AnimationMixer(rigRoot);
  if (clips.length > 0) {
    mixer.clipAction(clips[0]).play();
  }

  const exportRiggedGlb = async () => {
    const exporter = new GLTFExporter();
    const prevHelperVis = skeletonHelper.visible;
    const prevClip = clips.find((c) => mixer.existingAction(c)?.isRunning()) ?? clips[0];
    skeletonHelper.visible = false;
    mixer.stopAllAction();
    for (let i = 0; i < bones.length; i++) {
      bones[i].position.copy(restPose[i].pos);
      bones[i].quaternion.copy(restPose[i].quat);
    }
    rigRoot.updateMatrixWorld(true);

    const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      exporter.parse(
        rigRoot,
        (result) => {
          if (result instanceof ArrayBuffer) resolve(result);
          else resolve(new TextEncoder().encode(JSON.stringify(result)).buffer);
        },
        (err) => reject(err),
        { binary: true, animations: clips, onlyVisible: true }
      );
    });

    if (prevClip) {
      mixer.clipAction(prevClip).reset().play();
    }
    skeletonHelper.visible = prevHelperVis;

    const fileName = `${baseName}_rigged.glb`;
    const blob = new Blob([buffer], { type: 'model/gltf-binary' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);

    return { fileName, sizeBytes: buffer.byteLength, clipCount: clips.length };
  };

  return {
    object: displayGroup,
    rigRoot,
    mixer,
    clips,
    clipNames: clips.map((c) => c.name),
    fileName: file.name,
    modeUsed,
    boneCount: bones.length,
    meshCount: meshesToConvert.length,
    vertexCount,
    targetHeightM: normBounds.height,
    autoRotated: upright.wasRotated,
    appliedRotationDeg: {
      rx: upright.rx + extra.rx,
      ry: upright.ry + extra.ry,
      rz: upright.rz + extra.rz,
    },
    skeletonHelper,
    exportRiggedGlb,
    setShowBones: (show: boolean) => {
      skeletonHelper.visible = show;
    },
  };
}
