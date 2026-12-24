import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export interface ImportedRigResult {
  object: THREE.Group;
  mixer: THREE.AnimationMixer;
  clips: THREE.AnimationClip[];
  clipNames: string[];
  fileName: string;
}

function makeEulerTrack(
  nodeName: string,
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
  return new THREE.QuaternionKeyframeTrack(`${nodeName}.quaternion`, times, values);
}

/**
 * Generates clean starter AnimationClips matching our exact procedural node rig names
 * so users can export to Blender / Mixamo / Godot 4.8 and edit or replace keyframes easily.
 */
function buildReferenceAnimationClips(root: THREE.Object3D): THREE.AnimationClip[] {
  const hasNode = (name: string) => Boolean(root.getObjectByName(name));
  const clips: THREE.AnimationClip[] = [];

  // 1. IDLE breathing loop
  const idleTracks: THREE.KeyframeTrack[] = [];
  if (hasNode('Chest')) {
    idleTracks.push(makeEulerTrack('Chest', [0, 0.9, 1.8], [[0, 0, 0], [3, 0, 0], [0, 0, 0]]));
  }
  if (hasNode('Head')) {
    idleTracks.push(makeEulerTrack('Head', [0, 0.9, 1.8], [[0, 0, 0], [-2.5, 4, 0], [0, 0, 0]]));
  }
  if (hasNode('LeftShoulder')) {
    idleTracks.push(makeEulerTrack('LeftShoulder', [0, 0.9, 1.8], [[0, 0, -6], [4, 0, -8], [0, 0, -6]]));
  }
  if (hasNode('RightShoulder')) {
    idleTracks.push(makeEulerTrack('RightShoulder', [0, 0.9, 1.8], [[0, 0, 6], [4, 0, 8], [0, 0, 6]]));
  }
  if (idleTracks.length > 0) clips.push(new THREE.AnimationClip('IDLE', 1.8, idleTracks));

  // 2. RUN / WALK cycle
  const runTracks: THREE.KeyframeTrack[] = [];
  if (hasNode('LeftHip')) {
    runTracks.push(makeEulerTrack('LeftHip', [0, 0.35, 0.7], [[34, 0, 0], [-36, 0, 0], [34, 0, 0]]));
  }
  if (hasNode('RightHip')) {
    runTracks.push(makeEulerTrack('RightHip', [0, 0.35, 0.7], [[-36, 0, 0], [34, 0, 0], [-36, 0, 0]]));
  }
  if (hasNode('LeftKnee')) {
    runTracks.push(makeEulerTrack('LeftKnee', [0, 0.35, 0.7], [[-16, 0, 0], [-48, 0, 0], [-16, 0, 0]]));
  }
  if (hasNode('RightKnee')) {
    runTracks.push(makeEulerTrack('RightKnee', [0, 0.35, 0.7], [[-48, 0, 0], [-16, 0, 0], [-48, 0, 0]]));
  }
  if (hasNode('LeftShoulder')) {
    runTracks.push(makeEulerTrack('LeftShoulder', [0, 0.35, 0.7], [[-32, 0, -8], [32, 0, -8], [-32, 0, -8]]));
  }
  if (hasNode('RightShoulder')) {
    runTracks.push(makeEulerTrack('RightShoulder', [0, 0.35, 0.7], [[32, 0, 8], [-32, 0, 8], [32, 0, 8]]));
  }
  if (runTracks.length > 0) clips.push(new THREE.AnimationClip('RUN', 0.7, runTracks));

  // 3. ATTACK / ROAR reference clip
  const atkTracks: THREE.KeyframeTrack[] = [];
  if (hasNode('Torso')) {
    atkTracks.push(makeEulerTrack('Torso', [0, 0.25, 0.6], [[0, -18, 0], [-18, 24, 0], [0, 0, 0]]));
  }
  if (hasNode('Jaw')) {
    atkTracks.push(makeEulerTrack('Jaw', [0, 0.25, 0.6], [[0, 0, 0], [-56, 0, 0], [0, 0, 0]]));
  }
  if (hasNode('RightShoulder')) {
    atkTracks.push(makeEulerTrack('RightShoulder', [0, 0.25, 0.6], [[18, 0, 12], [92, 0, 32], [12, 0, 10]]));
  }
  if (hasNode('LeftShoulder')) {
    atkTracks.push(makeEulerTrack('LeftShoulder', [0, 0.25, 0.6], [[12, 0, -12], [68, 0, -34], [10, 0, -10]]));
  }
  if (atkTracks.length > 0) clips.push(new THREE.AnimationClip('ATTACK_OR_ROAR', 0.6, atkTracks));

  // 4. DEATH collapse clip
  const deathTracks: THREE.KeyframeTrack[] = [];
  if (hasNode('Torso')) {
    deathTracks.push(makeEulerTrack('Torso', [0, 0.55, 1.5], [[0, 0, 0], [28, 0, 0], [-74, 10, 12]]));
  }
  if (hasNode('LeftKnee')) {
    deathTracks.push(makeEulerTrack('LeftKnee', [0, 0.55, 1.5], [[0, 0, 0], [-75, 0, 0], [-108, 0, 0]]));
  }
  if (hasNode('RightKnee')) {
    deathTracks.push(makeEulerTrack('RightKnee', [0, 0.55, 1.5], [[0, 0, 0], [-75, 0, 0], [-108, 0, 0]]));
  }
  if (hasNode('Jaw')) {
    deathTracks.push(makeEulerTrack('Jaw', [0, 0.55, 1.5], [[0, 0, 0], [-64, 0, 0], [-42, 0, 0]]));
  }
  if (deathTracks.length > 0) clips.push(new THREE.AnimationClip('DEATH', 1.5, deathTracks));

  return clips;
}

/**
 * Exports any live character/Titan rig as a binary .GLB file with preserved named
 * joint hierarchy + embedded starter AnimationClips for Blender / Mixamo / Godot 4.8.
 */
export async function exportRigAsGlb(
  sourceRoot: THREE.Object3D,
  fileBaseName: string
): Promise<{ fileName: string; sizeBytes: number; clipCount: number }> {
  const clone = sourceRoot.clone(true);
  clone.position.set(0, 0, 0);
  clone.rotation.set(0, 0, 0);
  clone.scale.set(1, 1, 1);

  // Strip transient VFX rings / slash ribbons so exported mesh stays crisp & clean
  const hideNames = ['SlashRing', 'SlashVortex', 'TrailX1', 'TrailX2', 'TrailRiseL', 'TrailRiseR', 'GlintL', 'GlintR'];
  clone.traverse((child) => {
    if (hideNames.includes(child.name)) {
      child.visible = false;
    }
    // Keep materials compatible with standard GLTF export
    if (child instanceof THREE.Mesh) {
      const m = child.material;
      if (m instanceof THREE.ShaderMaterial) {
        child.material = new THREE.MeshStandardMaterial({ color: 0xffe082, roughness: 0.3 });
      }
    }
  });

  const clips = buildReferenceAnimationClips(clone);
  const exporter = new GLTFExporter();
  const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      clone,
      (result) => {
        if (result instanceof ArrayBuffer) resolve(result);
        else {
          const json = new TextEncoder().encode(JSON.stringify(result));
          resolve(json.buffer);
        }
      },
      (err) => reject(err),
      { binary: true, animations: clips, onlyVisible: true }
    );
  });

  const fileName = `${fileBaseName}.glb`;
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
}

/**
 * Loads a user-animated .GLB / .GLTF file directly from disk in-memory,
 * normalizes height cleanly to match the character/Titan, and returns an AnimationMixer.
 */
export async function importAnimatedGlb(
  file: File,
  targetHeightM: number
): Promise<ImportedRigResult> {
  const bytes = await file.arrayBuffer();
  const loader = new GLTFLoader();
  const gltf = await new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>(
    (resolve, reject) => {
      loader.parse(
        bytes,
        '',
        (res) => resolve(res),
        (err) => reject(err)
      );
    }
  );

  const wrapper = new THREE.Group();
  wrapper.name = `Imported_${file.name}`;
  const model = gltf.scene;
  model.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });

  // Fit model cleanly onto y=0 at exact requested height
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const curH = Math.max(0.01, size.y);
  const sc = targetHeightM / curH;
  model.scale.setScalar(sc);
  const scaledBox = new THREE.Box3().setFromObject(model);
  const center = scaledBox.getCenter(new THREE.Vector3());
  model.position.set(-center.x, -scaledBox.min.y, -center.z);
  wrapper.add(model);

  const mixer = new THREE.AnimationMixer(model);
  const clips = gltf.animations || [];
  if (clips.length > 0) {
    mixer.clipAction(clips[0]).play();
  }

  return {
    object: wrapper,
    mixer,
    clips,
    clipNames: clips.map((c, idx) => c.name || `Clip_${idx + 1}`),
    fileName: file.name,
  };
}
