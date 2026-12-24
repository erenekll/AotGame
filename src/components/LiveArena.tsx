import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  Crosshair,
  Download,
  Flame,
  RotateCcw,
  Skull,
  Sparkles,
  Swords,
  Users,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  attachTitanWound,
  buildScoutRig,
  buildTitanRig,
  countObjectTriangles,
  createGroundTexture,
  getTitanJointPivot,
  updateScoutAnimation,
  updateTitanAnimation,
  type AttachedTitanWound,
  type ScoutAnimState,
  type ScoutJoints,
  type TitanJoints,
  type TitanVariant,
} from '../three/aotRigs';
import {
  buildNineTitanRig,
  buildWallTitanRig,
  refineBaseTitanFace,
  updateCartQuadrupedAnimation,
  updateFoundingColossusIdle,
  updateNineTitanSignaturePose,
  updateTitanComboPose,
} from '../three/nineTitans';
import { attachContactShadow } from '../three/titanPbr';
import {
  buildThunderSpearMesh,
  createCrystalSpikeMesh,
  createLightningPillarMaterial,
  createShockwaveRingMesh,
  createSoftSteamTexture,
  createSparkTexture,
  createUltraBloodSplatterTexture,
} from '../three/vfxSystem';
import { exportRigAsGlb, importAnimatedGlb, type ImportedRigResult } from '../three/rigExportImport';
import { autoRigGlbFile, type AutoRigResult } from '../three/autoRigGlb';
import {
  COMBO_HITS,
  computeKasirgaOverdrive,
  createComboState,
  resetComboState,
  triggerComboAttack,
  updateComboState,
  type ComboStep,
} from '../utils/combatCombo';
import {
  getNineTitanSkillBurstRadius,
  getNineTitanSpec,
  type NineTitanId,
} from '../utils/nineTitansData';
import {
  applyJointHit,
  createTitanDamageState,
  getTitanDeathProgress,
  resetTitanDamageState,
  startTitanDeath,
  updateTitanDamage,
  updateTitanDeath,
  type TitanDamageState,
  type TitanJointZone,
} from '../utils/titanCombat';
import {
  TITAN_ATTACK_META,
  WALL_TITAN_COMMANDS,
  WALL_TITAN_COUNT,
  createTitanComboState,
  getWallTitanTarget,
  pickWallTitanEnemyTarget,
  startFullTitanCombo,
  startSingleTitanAttack,
  updateTitanComboState,
  type TitanAttackStep,
  type WallTitanCommand,
} from '../utils/wallTitanCommands';
import { RigModal, type AutoRigInfo, type AutoRigRequest, type ImportedRigInfo } from './RigModal';
import { TitanSelectModal } from './TitanSelectModal';

type CameraPreset = 'play' | 'face' | 'closeup' | 'titan';

interface HudSnapshot {
  state: ScoutAnimState;
  speed: number;
  gas: number;
  bladesDrawn: boolean;
  kills: number;
  grappleActive: boolean;
  comboStep: ComboStep;
  comboLabel: string | null;
  activeWounds: number;
  staggeredTitans: number;
  dyingTitans: number;
  kasirgaCharge: number;
  kasirgaRpm: number;
  activeNineTitan: NineTitanId;
  wallTitanCount: number;
  wallCommand: WallTitanCommand;
  wallTargetEnemy: number | null;
  cartRunning: boolean;
  titanComboStep: TitanAttackStep;
  lightningActive: boolean;
  toast: string | null;
}

interface WallTitanEntity {
  rig: TitanJoints;
  pos: THREE.Vector3;
  yaw: number;
  bobTime: number;
  riseProgress: number;
  attackPhase: number;
  active: boolean;
}

interface TitanEntity {
  rig: TitanJoints;
  nineTitanId?: NineTitanId;
  spawnPos: THREE.Vector3;
  pos: THREE.Vector3;
  yaw: number;
  bobTime: number;
  alive: boolean;
  respawnTimer: number;
  moveSpeed: number;
  standoffDist: number;
  damage: TitanDamageState;
  woundMeshes: Map<number, AttachedTitanWound>;
  woundSteamTimer: number;
  deathSteamTimer: number;
  skillTimer: number;
  skillDuration: number;
  skillFiredVfx: boolean;
  fadeMaterials: THREE.Material[];
  fadedMode: boolean;
}

interface SteamPuff {
  sprite: THREE.Sprite;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  growRate: number;
  active: boolean;
}

interface SparkPuff {
  sprite: THREE.Sprite;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  active: boolean;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
  active: boolean;
}

interface BloodDrop {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  active: boolean;
  splatted: boolean;
}

interface BloodPuddle {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  active: boolean;
}

interface SpearProjectile {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  targetTitanIdx: number;
  phase: 'flying' | 'fused';
  fuseTimer: number;
  life: number;
  active: boolean;
}

interface SkillProjectile {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  kind: 'boulder' | 'shell';
  active: boolean;
}

interface CrystalSpikeAnim {
  mesh: THREE.Mesh;
  targetHeightScale: number;
  life: number;
  maxLife: number;
  active: boolean;
}

interface LiveArenaProps {
  onDownloadZip: () => void;
}

const TITAN_SPAWNS: Array<{ variant: TitanVariant; heightM: number; x: number; z: number; speed: number }> = [
  { variant: 0, heightM: 15.0, x: -16, z: -31, speed: 2.2 },
  { variant: 1, heightM: 15.0, x: 0, z: -40, speed: 2.5 },
  { variant: 0, heightM: 15.0, x: 17, z: -33, speed: 2.1 },
  { variant: 1, heightM: 15.0, x: -29, z: -46, speed: 2.4 },
  { variant: 2, heightM: 6.2, x: 9, z: -17, speed: 4.1 },
];

const STATE_LABELS: Record<ScoutAnimState, string> = {
  IDLE: 'IDLE',
  RUN: 'RUN',
  JUMP: 'JUMP',
  LAND: 'LAND',
  AIR_GLIDE: 'AIR_GLIDE',
  GRAPPLE_PULL: 'GRAPPLE_PULL',
  DRAW_BLADES: 'DRAW_BLADES',
  SHEATHE_BLADES: 'SHEATHE_BLADES',
  COMBO_1: 'COMBO_1',
  COMBO_2: 'COMBO_2',
  COMBO_3: 'COMBO_3',
  SPIN_SLASH: 'SPIN_SLASH',
};

const DRAW_DURATION = 0.52;
const LAND_DURATION = 0.34;
const GRAVITY = 24.0;

function detectSoftwareGl(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '').toLowerCase();
      return /swiftshader|llvmpipe|software|mesa offscreen/.test(renderer);
    }
  } catch {
    return false;
  }
  return false;
}

function disposeObjectTree(obj: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  obj.traverse((child) => {
    if (child instanceof THREE.Mesh || child instanceof THREE.Line || child instanceof THREE.Sprite) {
      if ('geometry' in child && child.geometry) geometries.add(child.geometry);
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats) {
        if (!m) continue;
        materials.add(m);
        if (m instanceof THREE.MeshStandardMaterial) {
          if (m.map) textures.add(m.map);
          if (m.normalMap) textures.add(m.normalMap);
          if (m.roughnessMap) textures.add(m.roughnessMap);
        } else if (m instanceof THREE.SpriteMaterial && m.map) {
          textures.add(m.map);
        }
      }
    }
  });

  for (const t of textures) t.dispose();
  for (const m of materials) m.dispose();
  for (const g of geometries) g.dispose();
}

export function LiveArena({ onDownloadZip }: LiveArenaProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const actionsRef = useRef<{
    toggleBlades: () => void;
    jump: () => void;
    setSpaceHeld: (held: boolean) => void;
    comboAttack: () => void;
    setKasirgaHeld: (held: boolean) => void;
    launchThunderSpear: () => void;
    cutLegJoint: () => void;
    killNearestTitan: () => void;
    selectNineTitan: (id: NineTitanId) => void;
    summonWallTitans: () => void;
    setWallCommand: (cmd: WallTitanCommand) => void;
    toggleCartRun: () => void;
    triggerTitanAttack: (step: 1 | 2 | 3) => void;
    triggerTitanFullCombo: () => void;
    triggerScoutAttack: (step: 1 | 2 | 3) => void;
    triggerTitanSkill: () => void;
    triggerTitanLightning: () => void;
    toggleGrapple: (side: 'left' | 'right') => void;
    setPreset: (preset: CameraPreset) => void;
    reset: () => void;
    exportRig: (target: 'scout' | NineTitanId) => Promise<void>;
    importRig: (target: 'scout' | 'titan', file: File) => Promise<void>;
    autoRig: (req: AutoRigRequest) => Promise<void>;
    exportAutoRigged: () => Promise<void>;
    toggleAutoRigBones: (show: boolean) => void;
    selectClip: (target: 'scout' | 'titan', clipName: string) => void;
    clearImported: (target: 'scout' | 'titan') => void;
  } | null>(null);

  const [dockOpen, setDockOpen] = useState(true);
  const [titanSelectOpen, setTitanSelectOpen] = useState(false);
  const [rigModalOpen, setRigModalOpen] = useState(false);
  const [rigBusy, setRigBusy] = useState<string | null>(null);
  const [importedScoutInfo, setImportedScoutInfo] = useState<ImportedRigInfo | null>(null);
  const [importedTitanInfo, setImportedTitanInfo] = useState<ImportedRigInfo | null>(null);
  const [autoRigInfo, setAutoRigInfo] = useState<AutoRigInfo | null>(null);
  const [preset, setPreset] = useState<CameraPreset>('play');
  const [triangleCount, setTriangleCount] = useState(0);
  const [hud, setHud] = useState<HudSnapshot>({
    state: 'IDLE',
    speed: 0,
    gas: 100,
    bladesDrawn: false,
    kills: 0,
    grappleActive: false,
    comboStep: 0,
    comboLabel: null,
    activeWounds: 0,
    staggeredTitans: 0,
    dyingTitans: 0,
    kasirgaCharge: 0,
    kasirgaRpm: 0,
    activeNineTitan: 'warhammer',
    wallTitanCount: 0,
    wallCommand: 'lineup',
    wallTargetEnemy: null,
    cartRunning: true,
    titanComboStep: 0,
    lightningActive: false,
    toast: null,
  });

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    const gl = renderer.getContext();
    const isSoftwareGl = detectSoftwareGl(gl);

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const skyColor = new THREE.Color(0xaec0ce);
    scene.background = skyColor;
    scene.fog = new THREE.FogExp2(0xb8c3be, 0.0044);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(54, width / height, 0.1, 580);

    // Lighting: warm daylight key + cool sky/earth hemisphere + subtle back rim
    const hemi = new THREE.HemisphereLight(0xdcebf7, 0x6b604e, 0.88);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d6, 2.25);
    sun.position.set(34, 52, 30);
    sun.castShadow = !isSoftwareGl;
    if (sun.castShadow) {
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 5;
      sun.shadow.camera.far = 175;
      const d = 46;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.04;
    }
    scene.add(sun);

    const rim = new THREE.DirectionalLight(0x9bc4e8, 0.55);
    rim.position.set(-28, 18, -32);
    scene.add(rim);

    // Natural flat Shiganshina steppe ground + subtle horizon ring
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const groundTex = createGroundTexture(maxAniso);
    const groundMat = new THREE.MeshStandardMaterial({
      map: groundTex,
      color: 0xd0c9ba,
      roughness: 0.95,
      metalness: 0.0,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const hillMat = new THREE.MeshStandardMaterial({
      color: 0x6f7366,
      roughness: 0.96,
      metalness: 0,
    });
    const hillGeo = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);
    const hillPos = hillGeo.attributes.position;
    for (let i = 0; i < hillPos.count; i++) {
      const x = hillPos.getX(i);
      const y = hillPos.getY(i);
      const z = hillPos.getZ(i);
      const ridge = 1 + Math.sin(x * 3.1 + z * 2.4) * 0.14 * y;
      hillPos.setY(i, y * ridge);
    }
    hillGeo.computeVertexNormals();
    const hillsGroup = new THREE.Group();
    for (let i = 0; i < 18; i++) {
      const angle = (i / 18) * Math.PI * 2 + (i % 3) * 0.14;
      const radius = 135 + (i % 4) * 18;
      const h = 15 + ((i * 7) % 16);
      const w = 34 + ((i * 11) % 24);
      const hill = new THREE.Mesh(hillGeo, hillMat);
      hill.position.set(Math.cos(angle) * radius, -1, Math.sin(angle) * radius);
      hill.scale.set(w, h, w * 0.85);
      hill.rotation.y = angle * 1.3;
      hillsGroup.add(hill);
    }
    scene.add(hillsGroup);

    // Subtle distance rings on the steppe near origin so scale reads clearly
    const markerMat = new THREE.MeshStandardMaterial({ color: 0x5c584a, roughness: 0.95 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45 + (i % 3) * 0.25, 0), markerMat);
      rock.position.set(Math.cos(a) * (18 + (i % 4) * 9), 0.18, Math.sin(a) * (18 + (i % 4) * 9) - 10);
      rock.scale.set(1.2, 0.55, 1.0);
      rock.receiveShadow = true;
      rock.castShadow = !isSoftwareGl;
      scene.add(rock);
    }

    // Scout rig (1.75 m, blades START SHEATHED!)
    const scout: ScoutJoints = buildScoutRig(maxAniso);
    scene.add(scout.root);

    // Primary Hero Titan (slot 0) showcases the active Nine Titan Shifter; slots 1..4 are supporting Titans
    let activeNineTitan: NineTitanId = 'warhammer';
    const titans: TitanEntity[] = TITAN_SPAWNS.map((spec, idx) => {
      const isHero = idx === 0;
      const heroSpec = getNineTitanSpec(activeNineTitan);
      const rig = isHero
        ? buildNineTitanRig(activeNineTitan, maxAniso)
        : buildTitanRig(spec.variant, spec.heightM, maxAniso);
      if (!isHero) {
        refineBaseTitanFace(
          rig.root,
          new THREE.MeshStandardMaterial({ color: 0xc2b5a2, roughness: 0.48 }),
          new THREE.MeshStandardMaterial({ color: 0x3b1215, roughness: 0.78 }),
          new THREE.MeshBasicMaterial({ color: 0x0b0506 })
        );
        attachContactShadow(rig.root, 3.2 * (spec.heightM / 15.0), 0.42);
      }
      const spawnPos = isHero ? new THREE.Vector3(0, 0, -24) : new THREE.Vector3(spec.x, 0, spec.z);
      rig.root.position.copy(spawnPos);
      rig.root.rotation.y = Math.PI; // model front is -Z; rotate to face +Z (Scout)
      scene.add(rig.root);
      return {
        rig,
        nineTitanId: isHero ? activeNineTitan : undefined,
        spawnPos,
        pos: spawnPos.clone(),
        yaw: Math.PI,
        bobTime: idx * 1.35,
        alive: true,
        respawnTimer: 0,
        moveSpeed: isHero ? heroSpec.moveSpeed : spec.speed,
        standoffDist: isHero ? Math.max(10.5, heroSpec.arenaHeightM * 0.65) : spec.variant === 2 ? 7.5 : 13.5,
        damage: createTitanDamageState(),
        woundMeshes: new Map(),
        woundSteamTimer: 0,
        deathSteamTimer: 0,
        skillTimer: 0,
        skillDuration: 1.4,
        skillFiredVfx: false,
        fadeMaterials: [],
        fadedMode: false,
      };
    });

    // Optional user-imported animated GLB overrides
    let importedScout: ImportedRigResult | null = null;
    let importedTitan: ImportedRigResult | null = null;
    let activeAutoRig: AutoRigResult | null = null;
    let activeAutoRigTarget: 'scout' | 'titan' | null = null;

    // 10 Wall Titans (Sur Devi) army summoned by the colossal Founding Titan
    const wallTitansGroup = new THREE.Group();
    wallTitansGroup.name = 'WallTitansArmy';
    scene.add(wallTitansGroup);
    const wallTitans: WallTitanEntity[] = [];
    let wallCommand: WallTitanCommand = 'lineup';
    let wallAdvanceElapsed = 0;
    let wallTitansSummoned = false;
    let wallAttackHitCooldown = 0;
    let wallTargetEnemyId: number | null = null;
    const enemyHitCounts = new Map<number, number>();
    let cartRunMode = true;
    const titanComboState = createTitanComboState();
    const tmpWallGoal = new THREE.Vector3();

    const recomputeTriangles = () => {
      const total =
        countObjectTriangles(importedScout ? importedScout.object : scout.root) +
        titans.reduce((sum, t, idx) => sum + countObjectTriangles(idx === 0 && importedTitan ? importedTitan.object : t.rig.root), 0) +
        (wallTitansSummoned ? wallTitans.reduce((sum, w) => sum + (w.active ? countObjectTriangles(w.rig.root) : 0), 0) : 0);
      setTriangleCount(total);
    };
    recomputeTriangles();

    // Soft painterly volumetric steam sprite pool
    const softSteamTex = createSoftSteamTexture();
    const steamPuffs: SteamPuff[] = [];
    for (let i = 0; i < 84; i++) {
      const sm = new THREE.SpriteMaterial({
        map: softSteamTex,
        color: 0xf4f8fb,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(sm);
      sprite.visible = false;
      scene.add(sprite);
      steamPuffs.push({
        sprite,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.8,
        growRate: 2.2,
        active: false,
      });
    }
    let nextPuff = 0;

    const emitSteam = (
      origin: THREE.Vector3,
      count: number,
      spread: number,
      baseScale: number,
      colorHex = 0xf4f8fb,
      upSpeed = 2.4,
      growRate = 2.6
    ) => {
      for (let i = 0; i < count; i++) {
        const p = steamPuffs[nextPuff];
        nextPuff = (nextPuff + 1) % steamPuffs.length;
        p.active = true;
        p.life = 0;
        p.maxLife = 0.65 + Math.random() * 0.72;
        p.growRate = growRate;
        p.sprite.visible = true;
        p.sprite.position.set(
          origin.x + (Math.random() - 0.5) * spread,
          origin.y + Math.random() * spread * 0.45,
          origin.z + (Math.random() - 0.5) * spread
        );
        const s = Math.max(0.5, baseScale * (0.78 + Math.random() * 0.72));
        p.sprite.scale.set(s, s, 1);
        p.vel.set(
          (Math.random() - 0.5) * 3.8,
          upSpeed * (0.65 + Math.random() * 0.75),
          (Math.random() - 0.5) * 3.8
        );
        const mat = p.sprite.material as THREE.SpriteMaterial;
        mat.color.setHex(colorHex);
        mat.opacity = 0.72;
        mat.rotation = Math.random() * Math.PI * 2;
      }
    };

    // Metallic blade clash / explosion spark sprite pool
    const sparkTex = createSparkTexture();
    const sparks: SparkPuff[] = [];
    for (let i = 0; i < 64; i++) {
      const mat = new THREE.SpriteMaterial({
        map: sparkTex,
        color: 0xffe49e,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      scene.add(sprite);
      sparks.push({ sprite, vel: new THREE.Vector3(), life: 0, maxLife: 0.4, active: false });
    }
    let nextSpark = 0;

    const emitSparks = (origin: THREE.Vector3, count: number, colorHex = 0xffd27a, speed = 11.5) => {
      for (let i = 0; i < count; i++) {
        const sp = sparks[nextSpark];
        nextSpark = (nextSpark + 1) % sparks.length;
        sp.active = true;
        sp.life = 0;
        sp.maxLife = 0.28 + Math.random() * 0.28;
        sp.sprite.visible = true;
        sp.sprite.position.copy(origin);
        const sz = 0.35 + Math.random() * 0.55;
        sp.sprite.scale.set(sz, sz, 1);
        sp.vel.set(
          (Math.random() - 0.5) * speed * 1.4,
          1.8 + Math.random() * speed * 0.8,
          (Math.random() - 0.5) * speed * 1.4
        );
        (sp.sprite.material as THREE.SpriteMaterial).color.setHex(colorHex);
        (sp.sprite.material as THREE.SpriteMaterial).opacity = 0.96;
      }
    };

    // Expanding additive shockwave rings pool
    const shockwaves: ShockwaveRing[] = [];
    for (let i = 0; i < 16; i++) {
      const mesh = createShockwaveRingMesh(0x7ef5d8, 0.72, 1.0);
      mesh.visible = false;
      scene.add(mesh);
      shockwaves.push({ mesh, life: 0, maxLife: 0.7, maxScale: 10, active: false });
    }
    let nextShock = 0;

    const emitShockwave = (pos: THREE.Vector3, colorHex: number, maxScale: number, maxLife = 0.65, yOffset = 0.22) => {
      const r = shockwaves[nextShock];
      nextShock = (nextShock + 1) % shockwaves.length;
      r.active = true;
      r.life = 0;
      r.maxLife = maxLife;
      r.maxScale = maxScale;
      r.mesh.visible = true;
      r.mesh.position.set(pos.x, Math.max(0.14, yOffset), pos.z);
      r.mesh.scale.setScalar(0.6);
      const m = r.mesh.material as THREE.MeshBasicMaterial;
      m.color.setHex(colorHex);
      m.opacity = 0.94;
    };

    // Custom GLSL Titan Transformation Lightning Pillar
    const lightningMat = createLightningPillarMaterial(0xffd54f);
    const lightningGeo = new THREE.CylinderGeometry(1.9, 4.2, 68, 20, 12, true);
    lightningGeo.translate(0, 34, 0);
    const lightningPillar = new THREE.Mesh(lightningGeo, lightningMat);
    lightningPillar.visible = false;
    scene.add(lightningPillar);
    const lightningLight = new THREE.PointLight(0xffe082, 0, 70);
    lightningLight.position.set(0, 16, -24);
    scene.add(lightningLight);
    let lightningTimer = 0;
    const LIGHTNING_DURATION = 1.15;

    // Thunder Spear rocket pool
    const thunderSpears: SpearProjectile[] = [];
    for (let i = 0; i < 6; i++) {
      const mesh = buildThunderSpearMesh();
      mesh.visible = false;
      scene.add(mesh);
      thunderSpears.push({
        mesh,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        targetTitanIdx: -1,
        phase: 'flying',
        fuseTimer: 0,
        life: 0,
        active: false,
      });
    }
    let nextSpear = 0;

    // Skill projectiles pool (Beast boulders & Cart Panzer shells)
    const boulderGeo = new THREE.DodecahedronGeometry(1.15, 0);
    const boulderMat = new THREE.MeshStandardMaterial({ color: 0x6f685e, roughness: 0.94 });
    const shellGeo = new THREE.SphereGeometry(0.42, 8, 6);
    const shellMat = new THREE.MeshBasicMaterial({ color: 0xffa64d });
    const skillProjectiles: SkillProjectile[] = [];
    for (let i = 0; i < 12; i++) {
      const kind: 'boulder' | 'shell' = i < 6 ? 'boulder' : 'shell';
      const mesh = new THREE.Mesh(kind === 'boulder' ? boulderGeo : shellGeo, kind === 'boulder' ? boulderMat : shellMat);
      mesh.visible = false;
      mesh.castShadow = !isSoftwareGl;
      scene.add(mesh);
      skillProjectiles.push({
        mesh,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 2.2,
        kind,
        active: false,
      });
    }
    let nextProj = 0;

    // Warhammer / Female Crystal Spike field pool
    const crystalSpikes: CrystalSpikeAnim[] = [];
    for (let i = 0; i < 14; i++) {
      const mesh = createCrystalSpikeMesh(6.2, 0.72, 0xe8f9ff, 0x52dcff);
      mesh.visible = false;
      mesh.scale.set(1, 0.01, 1);
      scene.add(mesh);
      crystalSpikes.push({
        mesh,
        targetHeightScale: 1,
        life: 0,
        maxLife: 4.5,
        active: false,
      });
    }
    let nextSpike = 0;

    const bloodSplatterTex = createUltraBloodSplatterTexture();

    // High-pressure arterial Titan blood burst droplet pool (fine realistic streaks)
    const bloodGeo = new THREE.SphereGeometry(0.052, 6, 5);
    const bloodColors = [0x8c080e, 0xb8111b, 0x5c0408, 0xd11b22];
    const bloodDrops: BloodDrop[] = [];
    for (let i = 0; i < 110; i++) {
      const m = new THREE.MeshBasicMaterial({
        color: bloodColors[i % bloodColors.length],
        transparent: true,
        opacity: 0.94,
      });
      const mesh = new THREE.Mesh(bloodGeo, m);
      mesh.visible = false;
      scene.add(mesh);
      bloodDrops.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.8,
        active: false,
        splatted: false,
      });
    }
    let nextBlood = 0;

    const puddleGeo = new THREE.PlaneGeometry(1.95, 1.95);
    puddleGeo.rotateX(-Math.PI / 2);
    const bloodPuddles: BloodPuddle[] = [];
    for (let i = 0; i < 24; i++) {
      const m = new THREE.MeshBasicMaterial({
        map: bloodSplatterTex,
        color: i % 2 === 0 ? 0xffffff : 0xd4a2a4,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
      const mesh = new THREE.Mesh(puddleGeo, m);
      mesh.visible = false;
      mesh.position.y = 0.03;
      scene.add(mesh);
      bloodPuddles.push({
        mesh,
        life: 0,
        maxLife: 10.0,
        active: false,
      });
    }
    let nextPuddle = 0;

    const spawnBloodPuddle = (x: number, z: number, scale: number) => {
      const p = bloodPuddles[nextPuddle];
      nextPuddle = (nextPuddle + 1) % bloodPuddles.length;
      p.active = true;
      p.life = 0;
      p.maxLife = 9.0 + Math.random() * 4.0;
      p.mesh.visible = true;
      p.mesh.position.set(x, 0.03 + nextPuddle * 0.0005, z);
      p.mesh.rotation.y = Math.random() * Math.PI * 2;
      p.mesh.scale.set(scale * (0.85 + Math.random() * 0.5), 1, scale * (0.8 + Math.random() * 0.5));
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.92;
    };

    const emitBloodBurst = (
      origin: THREE.Vector3,
      outDir: THREE.Vector3,
      intensity: number
    ) => {
      const count = Math.min(46, Math.round(28 * intensity));
      for (let i = 0; i < count; i++) {
        const d = bloodDrops[nextBlood];
        nextBlood = (nextBlood + 1) % bloodDrops.length;
        d.active = true;
        d.splatted = false;
        d.life = 0;
        d.maxLife = 0.55 + Math.random() * 0.55;
        d.mesh.visible = true;
        d.mesh.position.set(
          origin.x + (Math.random() - 0.5) * 0.42,
          origin.y + (Math.random() - 0.5) * 0.42,
          origin.z + (Math.random() - 0.5) * 0.42
        );
        const speed = (6.8 + Math.random() * 12.2) * Math.min(1.4, intensity);
        d.vel.set(
          outDir.x * speed + (Math.random() - 0.5) * 7.8,
          Math.abs(outDir.y) * speed * 0.45 + 2.2 + Math.random() * 6.0,
          outDir.z * speed + (Math.random() - 0.5) * 7.8
        );
        const sz = (0.45 + Math.random() * 0.65) * Math.min(1.25, intensity);
        d.mesh.scale.set(sz * 0.56, sz * 0.56, sz * 2.9);
        (d.mesh.material as THREE.MeshBasicMaterial).opacity = 0.95;
      }
      // Evaporating hot Titan blood mist (signature pink-white steam!)
      emitSteam(origin, Math.round(8 * intensity), 1.35 * intensity, 1.25 * intensity, 0xf2d4d6);
      emitSteam(origin, Math.round(5 * intensity), 1.75 * intensity, 1.65 * intensity, 0xf7f2f2);
    };

    const removeWoundMesh = (t: TitanEntity, id: number) => {
      const w = t.woundMeshes.get(id);
      if (!w) return;
      w.mesh.parent?.remove(w.mesh);
      w.mesh.geometry.dispose();
      w.material.dispose();
      t.woundMeshes.delete(id);
    };

    const clearTitanWounds = (t: TitanEntity) => {
      for (const id of Array.from(t.woundMeshes.keys())) {
        removeWoundMesh(t, id);
      }
    };

    // Grapple steel cables (left & right)
    const makeCable = () => {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(),
        new THREE.Vector3(),
      ]);
      const mat = new THREE.LineBasicMaterial({ color: 0xe6f0fa });
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      line.frustumCulled = false;
      scene.add(line);
      return line;
    };
    const cableL = makeCable();
    const cableR = makeCable();

    // Simulation state
    const scoutPos = new THREE.Vector3(0, 0, 12);
    const scoutVel = new THREE.Vector3();
    let scoutYaw = 0; // facing -Z toward Titans
    let onGround = true;
    let fallSpeedPeak = 0;
    let gas = 100;
    let kills = 0;
    let gaitPhase = 0;
    let flutterTime = 0;

    let bladesDrawn = false;
    let isDrawing = false;
    let drawTarget = false;
    let drawTimer = 0;
    let drawSwapped = false;
    let glintTimer = 0;

    let landTimer = 0;
    const comboState = createComboState();
    let comboProgress = 0;
    let spinRoll = 0;
    let spinYaw = 0;
    let kasirgaHeld = false;
    let kasirgaHoldTime = 0;
    let kasirgaHitCooldown = 0;
    let kasirgaRingCooldown = 0;
    let spaceHeldBtn = false;
    let spaceAirHoldTime = 0;
    let slashHitIds = new Set<number>();
    let hitstopTimer = 0;
    let camTrauma = 0;
    let currentFov = 54;

    let grappleL: THREE.Vector3 | null = null;
    let grappleR: THREE.Vector3 | null = null;
    let activePreset: CameraPreset = 'play';
    let toastText: string | null = null;
    let toastTimer = 0;

    // Camera orbit controls
    let camYaw = 0;
    let camPitch = -0.06;
    let camDist = 6.2;
    let targetCamYaw = 0;
    let targetCamPitch = -0.06;
    let targetCamDist = 6.2;
    let transitionActive = false;
    const camTargetCur = new THREE.Vector3(0, 1.62, 12);
    const camTargetGoal = new THREE.Vector3(0, 1.62, 12);

    // Pre-allocated temp vectors for zero per-frame GC
    const tmpForward = new THREE.Vector3();
    const tmpRight = new THREE.Vector3();
    const tmpMove = new THREE.Vector3();
    const tmpPull = new THREE.Vector3();
    const tmpDiff = new THREE.Vector3();
    const tmpAnchor = new THREE.Vector3();
    const tmpHipWorld = new THREE.Vector3();
    const tmpCamPos = new THREE.Vector3();
    const tmpHeadPos = new THREE.Vector3();

    const setToast = (msg: string) => {
      toastText = msg;
      toastTimer = 2.4;
    };

    const getNearestAliveTitan = (): { entity: TitanEntity; index: number; dist: number } | null => {
      let best: { entity: TitanEntity; index: number; dist: number } | null = null;
      for (let i = 0; i < titans.length; i++) {
        const t = titans[i];
        if (!t.alive || t.damage.poseMode === 'dying') continue;
        const d = t.pos.distanceTo(scoutPos);
        if (!best || d < best.dist) {
          best = { entity: t, index: i, dist: d };
        }
      }
      return best;
    };

    const prepareTitanFadeMaterials = (t: TitanEntity) => {
      if (t.fadedMode) return;
      t.fadedMode = true;
      t.fadeMaterials = [];
      t.rig.root.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          const orig = child.material;
          if (!Array.isArray(orig) && orig) {
            const cloned = orig.clone();
            cloned.transparent = true;
            cloned.opacity = 1;
            child.material = cloned;
            t.fadeMaterials.push(cloned);
          }
        }
      });
    };

    const triggerTitanLightningAt = (pos: THREE.Vector3, colorHex = 0xffd54f) => {
      lightningTimer = LIGHTNING_DURATION;
      lightningPillar.visible = true;
      lightningPillar.position.set(pos.x, 0, pos.z);
      lightningMat.uniforms.uColor.value.setHex(colorHex);
      lightningMat.uniforms.uIntensity.value = 1.0;
      lightningLight.position.set(pos.x, 18, pos.z);
      lightningLight.color.setHex(colorHex);
      lightningLight.intensity = 10;
      camTrauma = Math.min(1, camTrauma + 0.85);
      emitShockwave(pos, colorHex, 24, 0.9, 0.25);
      emitShockwave(pos, 0xfff5d6, 15, 0.65, 0.35);
      emitSteam(pos, 14, 6.5, 4.4, 0xfff1cc, 3.8, 3.6);
      emitSparks(new THREE.Vector3(pos.x, 3.2, pos.z), 18, colorHex, 15);
    };

    const startBladeToggle = (forceDraw = false) => {
      if (comboState.activeStep !== 0 || kasirgaHeld) return;
      if (forceDraw && bladesDrawn && !isDrawing) return;
      if (isDrawing) return;
      const target = forceDraw ? true : !bladesDrawn;
      if (target === bladesDrawn) return;
      isDrawing = true;
      drawTarget = target;
      drawTimer = 0;
      drawSwapped = false;
      setToast(target ? 'Bıçaklar çekiliyor… (X)' : 'Bıçaklar kına konuyor… (X)');
    };

    const triggerJump = () => {
      if (onGround) {
        scoutVel.y = 11.2;
        onGround = false;
        fallSpeedPeak = 0;
        landTimer = 0;
        spaceAirHoldTime = 0;
        emitSteam(scoutPos, 6, 0.75, 1.15);
      } else if (gas > 3) {
        scoutVel.y = Math.max(scoutVel.y, 8.6);
        gas = Math.max(0, gas - 6);
        emitSteam(scoutPos, 7, 0.65, 1.25);
      }
    };

    const beginComboHitEffects = (step: 1 | 2 | 3) => {
      const meta = COMBO_HITS[step];
      slashHitIds = new Set<number>();
      spinRoll = 0;
      spinYaw = 0;
      tmpForward.set(-Math.sin(scoutYaw), 0, -Math.cos(scoutYaw));
      scoutVel.x *= 0.45;
      scoutVel.z *= 0.45;
      scoutVel.addScaledVector(tmpForward, meta.forwardLunge);
      if (meta.upwardLift > 0) {
        scoutVel.y = Math.max(scoutVel.y, meta.upwardLift);
        onGround = false;
      }
      comboState.lungeApplied = true;
      camTrauma = Math.min(1, camTrauma + (step === 3 ? 0.34 : 0.14));
      emitSteam(scoutPos, step === 3 ? 9 : 4, step === 3 ? 1.1 : 0.6, step === 3 ? 1.6 : 1.0);
      emitSparks(new THREE.Vector3(scoutPos.x, scoutPos.y + 1.05, scoutPos.z), step === 3 ? 10 : 4, step === 3 ? 0xffe484 : 0x8ef5d8, 8);
      setToast(meta.labelTr);
    };

    const triggerComboClick = (forceStep?: 1 | 2 | 3) => {
      if (!bladesDrawn) {
        bladesDrawn = true;
        isDrawing = false;
        drawSwapped = true;
        glintTimer = 0.26;
      } else if (isDrawing) {
        isDrawing = false;
        drawSwapped = true;
        bladesDrawn = true;
      }
      const started = triggerComboAttack(comboState, forceStep);
      if (started !== null) {
        beginComboHitEffects(started);
      }
    };

    const setKasirgaHeldState = (held: boolean) => {
      if (held) {
        if (!bladesDrawn) {
          bladesDrawn = true;
          isDrawing = false;
          drawSwapped = true;
          glintTimer = 0.24;
        }
        resetComboState(comboState);
        if (!kasirgaHeld) {
          kasirgaHeld = true;
          kasirgaHitCooldown = 0.05;
          kasirgaRingCooldown = 0.08;
          emitShockwave(scoutPos, 0x62f5d8, 5.5, 0.45, scoutPos.y + 0.85);
          setToast('Kasırga (F basılı) — hızlanıyor, WASD ile yönlen!');
        }
      } else {
        if (kasirgaHeld) {
          kasirgaHeld = false;
          kasirgaHoldTime = 0;
        }
      }
    };

    const toggleGrapple = (side: 'left' | 'right') => {
      const current = side === 'left' ? grappleL : grappleR;
      if (current) {
        if (side === 'left') grappleL = null;
        else grappleR = null;
        return;
      }
      const nearest = getNearestAliveTitan();
      if (!nearest) {
        setToast('Kanca için dev bekleniyor…');
        return;
      }
      const s = nearest.entity.rig.heightM / 15.0;
      const sideOff = side === 'left' ? -2.2 * s : 2.2 * s;
      const anchor = new THREE.Vector3(
        nearest.entity.pos.x + Math.cos(nearest.entity.yaw) * sideOff,
        nearest.entity.rig.heightM * 0.68,
        nearest.entity.pos.z - Math.sin(nearest.entity.yaw) * sideOff
      );
      if (side === 'left') grappleL = anchor;
      else grappleR = anchor;
      emitSteam(scoutPos, 5, 0.4, 0.7);
      setToast(side === 'left' ? 'Sol kanca ateşlendi (Q)' : 'Sağ kanca ateşlendi (E)');
    };

    const tmpJointWorld = new THREE.Vector3();
    const tmpBloodDir = new THREE.Vector3();

    const strikeTitanJoint = (
      titanIdx: number,
      zone: TitanJointZone,
      hitWorldPos: THREE.Vector3,
      slashAngleDeg = -28
    ) => {
      const t = titans[titanIdx];
      if (!t || !t.alive) return;
      const res = applyJointHit(t.damage, zone, slashAngleDeg);
      tmpBloodDir.subVectors(hitWorldPos, t.pos);
      if (tmpBloodDir.lengthSq() < 0.01) tmpBloodDir.set(0, 0.35, 1);
      tmpBloodDir.normalize();

      emitBloodBurst(hitWorldPos, tmpBloodDir, res.bloodIntensity);
      emitSparks(hitWorldPos, 9, 0xffe5a8, 12.0);
      spawnBloodPuddle(
        hitWorldPos.x + tmpBloodDir.x * 1.4,
        hitWorldPos.z + tmpBloodDir.z * 1.4,
        1.05 * res.bloodIntensity
      );
      hitstopTimer = res.killed ? 0.075 : 0.048;
      camTrauma = Math.min(1, camTrauma + (res.killed ? 0.78 : 0.38));

      for (const expId of res.expiredWoundIds) {
        removeWoundMesh(t, expId);
      }

      if (res.killed) {
        startTitanDeath(t.damage, 3.8);
        t.deathSteamTimer = 0;
        prepareTitanFadeMaterials(t);
        kills += 1;
        grappleL = null;
        grappleR = null;
        emitSteam(hitWorldPos, 18, 4.5, 4.2, 0xf2e4e4, 3.4, 3.2);
        emitShockwave(hitWorldPos, 0xff8080, 12, 0.75, 0.25);
        setToast(`ENSE KESİLDİ! Titan çöküyor… (Toplam: ${kills})`);
        return;
      }

      if (res.wound) {
        const attached = attachTitanWound(t.rig, zone, res.wound.angleDeg, res.wound.lengthScale);
        t.woundMeshes.set(res.wound.id, attached);
      }
      setToast(res.labelTr);
    };

    const killNearestTitan = () => {
      const nearest = getNearestAliveTitan();
      if (!nearest) {
        setToast('Öldürülecek aktif Titan yok.');
        return;
      }
      const t = nearest.entity;
      t.rig.napeMarker.getWorldPosition(tmpJointWorld);
      strikeTitanJoint(nearest.index, 'nape', tmpJointWorld, -18);
      activePreset = 'titan';
      setPreset('titan');
      transitionActive = true;
      targetCamYaw = t.yaw + Math.PI + 0.42;
      targetCamPitch = -0.14;
      targetCamDist = Math.max(9.5, t.rig.heightM * 0.85);
    };

    const launchThunderSpear = () => {
      const nearest = getNearestAliveTitan();
      const targetIdx = nearest ? nearest.index : 0;
      const target = titans[targetIdx];
      const sp = thunderSpears[nextSpear];
      nextSpear = (nextSpear + 1) % thunderSpears.length;
      sp.active = true;
      sp.phase = 'flying';
      sp.fuseTimer = 0;
      sp.life = 0;
      sp.targetTitanIdx = targetIdx;
      sp.pos.set(scoutPos.x, scoutPos.y + 1.45, scoutPos.z);
      const aim = new THREE.Vector3(0, 8, -24);
      if (target && target.alive) {
        target.rig.chest.getWorldPosition(aim);
      }
      sp.vel.subVectors(aim, sp.pos).normalize().multiplyScalar(42);
      sp.mesh.visible = true;
      sp.mesh.position.copy(sp.pos);
      sp.mesh.lookAt(aim);
      sp.mesh.rotateY(Math.PI);
      emitSteam(sp.pos, 6, 0.5, 1.1, 0xffeed6, 1.6, 2.2);
      emitSparks(sp.pos, 8, 0xffd166, 9);
      camTrauma = Math.min(1, camTrauma + 0.25);
      setToast('Yıldırım Mızrağı ateşlendi! (T)');
    };

    const ensureWallTitansBuilt = () => {
      if (wallTitans.length > 0) return;
      for (let i = 0; i < WALL_TITAN_COUNT; i++) {
        const h = 17.5 + (i % 3) * 1.1;
        const rig = buildWallTitanRig(h, maxAniso, i);
        rig.root.visible = false;
        wallTitansGroup.add(rig.root);
        wallTitans.push({
          rig,
          pos: new THREE.Vector3(0, 0, -24),
          yaw: Math.PI,
          bobTime: i * 0.72,
          riseProgress: 0,
          attackPhase: i * 0.55,
          active: false,
        });
      }
    };

    const summonWallTitans = (silent = false) => {
      ensureWallTitansBuilt();
      const hero = titans[0];
      wallCommand = 'lineup';
      wallAdvanceElapsed = 0;
      wallTitansSummoned = true;
      for (let i = 0; i < wallTitans.length; i++) {
        const wt = wallTitans[i];
        const target = getWallTitanTarget({
          index: i,
          total: WALL_TITAN_COUNT,
          foundingPos: { x: hero.pos.x, z: hero.pos.z },
          foundingYaw: hero.yaw,
          command: 'lineup',
          currentPos: { x: wt.pos.x, z: wt.pos.z },
          targetPos: { x: scoutPos.x, z: scoutPos.z },
          advanceElapsedSec: 0,
          lineSpacing: 7.4,
          frontOffset: 17.0,
        });
        wt.pos.set(target.x, 0, target.z);
        wt.yaw = target.yaw;
        wt.riseProgress = 0;
        wt.active = true;
        wt.rig.root.visible = true;
        wt.rig.root.position.set(wt.pos.x, -wt.rig.heightM * 0.55, wt.pos.z);
        wt.rig.root.rotation.y = wt.yaw;
        if (i % 2 === 0) {
          emitSteam(new THREE.Vector3(wt.pos.x, 1.5, wt.pos.z), 5, 4.5, 4.2, 0xffeed6, 4.0, 3.6);
          emitShockwave(wt.pos, 0x8ef5ff, 10, 0.75, 0.2);
        }
      }
      camTrauma = Math.min(1, camTrauma + 0.72);
      recomputeTriangles();
      if (!silent) {
        setToast('10 Sur Devi çağırıldı! Komut ver: 1 Saldır · 2 Dur · 3 İleri · 4 Sıralan');
      }
    };

    const hideWallTitans = () => {
      wallTitansSummoned = false;
      for (const wt of wallTitans) {
        wt.active = false;
        wt.rig.root.visible = false;
      }
    };

    const setWallCommand = (cmd: WallTitanCommand) => {
      if (!wallTitansSummoned && activeNineTitan === 'founding') {
        summonWallTitans(true);
      }
      wallCommand = cmd;
      if (cmd === 'advance') {
        wallAdvanceElapsed = 0;
      }
      if (cmd === 'attack') {
        wallAttackHitCooldown = 0.25;
      } else {
        wallTargetEnemyId = null;
      }
      const meta = WALL_TITAN_COMMANDS.find((c) => c.id === cmd);
      const hero = titans[0];
      if (wallTitansSummoned) {
        emitShockwave(hero.pos, cmd === 'attack' ? 0xff705c : cmd === 'stop' ? 0x9eb8cc : 0x8ef5ff, 34, 0.9, 0.4);
      }
      setToast(
        cmd === 'attack'
          ? 'Sur Devleri komutu: Önündeki Titanlara Saldır!'
          : meta
            ? `Sur Devleri komutu: ${meta.labelTr}!`
            : 'Komut verildi!'
      );
    };

    const toggleCartRun = () => {
      cartRunMode = !cartRunMode;
      setToast(cartRunMode ? 'Taşıyıcı Titan 4 ayak üzerinde koşuyor!' : 'Taşıyıcı Titan 4 ayak üzerinde durdu.');
    };

    const triggerTitanAttack = (step: 1 | 2 | 3) => {
      const hero = titans[0];
      if (!hero.alive || hero.damage.poseMode === 'dying') return;
      startSingleTitanAttack(titanComboState, step);
      setToast(TITAN_ATTACK_META[step].labelTr);
    };

    const triggerTitanFullCombo = () => {
      const hero = titans[0];
      if (!hero.alive || hero.damage.poseMode === 'dying') return;
      startFullTitanCombo(titanComboState);
      setToast('3\'lü Titan Kombo başladı! (1 → 2 → 3)');
    };

    const selectNineTitan = (id: NineTitanId) => {
      activeNineTitan = id;
      const spec = getNineTitanSpec(id);
      const hero = titans[0];
      clearTitanWounds(hero);
      if (hero.fadedMode) {
        for (const m of hero.fadeMaterials) m.dispose();
        hero.fadeMaterials = [];
        hero.fadedMode = false;
      }
      scene.remove(hero.rig.root);
      disposeObjectTree(hero.rig.root);

      const newRig = buildNineTitanRig(id, maxAniso);
      const spawnPos = id === 'founding' ? new THREE.Vector3(0, 0, -32) : new THREE.Vector3(0, 0, -24);
      newRig.root.position.copy(spawnPos);
      newRig.root.rotation.y = Math.PI;
      scene.add(newRig.root);

      hero.rig = newRig;
      hero.nineTitanId = id;
      hero.spawnPos.copy(spawnPos);
      hero.pos.copy(spawnPos);
      hero.yaw = Math.PI;
      hero.alive = true;
      hero.respawnTimer = 0;
      hero.moveSpeed = spec.moveSpeed;
      hero.standoffDist = id === 'founding' ? 34 : Math.max(10.5, spec.arenaHeightM * 0.65);
      hero.skillTimer = 0;
      hero.skillFiredVfx = false;
      resetTitanDamageState(hero.damage);
      if (importedTitan) {
        importedTitan.object.visible = false;
        if (activeAutoRig && activeAutoRigTarget === 'titan') {
          activeAutoRig.skeletonHelper.visible = false;
        }
        newRig.root.visible = true;
      }

      if (sun.castShadow) {
        const d = id === 'founding' || id === 'colossal' ? 68 : 46;
        sun.shadow.camera.left = -d;
        sun.shadow.camera.right = d;
        sun.shadow.camera.top = d;
        sun.shadow.camera.bottom = -d;
        sun.shadow.camera.updateProjectionMatrix();
      }

      if (id === 'founding') {
        skyColor.setHex(0x091322);
        scene.fog = new THREE.FogExp2(0x0c192d, 0.0032);
        hillMat.color.setHex(0x212936);
        groundMat.color.setHex(0x6b707a);
        hemi.color.setHex(0x4b77a8);
        hemi.groundColor.setHex(0x131d29);
        hemi.intensity = 1.15;
        sun.color.setHex(0xd4eeff);
        sun.intensity = 1.48;
        rim.color.setHex(0x5ae6ff);
        rim.intensity = 1.32;

        // Place enemy Titans visibly IN FRONT of Founding & Wall Titans (+Z) so Attack orders strike them!
        enemyHitCounts.clear();
        wallAttackHitCooldown = 0;
        wallTargetEnemyId = null;
        const frontPositions = [
          { x: -11, z: 14 },
          { x: 0, z: 19 },
          { x: 12, z: 15 },
          { x: -4, z: 26 },
        ];
        for (let idx = 1; idx < titans.length; idx++) {
          const et = titans[idx];
          const fp = frontPositions[(idx - 1) % frontPositions.length];
          clearTitanWounds(et);
          if (et.fadedMode) {
            for (const m of et.fadeMaterials) m.opacity = 1;
          }
          resetTitanDamageState(et.damage);
          et.alive = true;
          et.respawnTimer = 0;
          et.pos.set(fp.x, 0, fp.z);
          et.yaw = 0; // face -Z directly toward Founding Titan
          et.rig.root.visible = true;
          et.rig.root.position.copy(et.pos);
          et.rig.root.rotation.y = et.yaw;
        }
        summonWallTitans(true);
      } else {
        skyColor.setHex(0xaec0ce);
        scene.fog = new THREE.FogExp2(0xb8c3be, 0.0044);
        hillMat.color.setHex(0x6f7366);
        groundMat.color.setHex(0xd0c9ba);
        hemi.color.setHex(0xdcebf7);
        hemi.groundColor.setHex(0x6b604e);
        hemi.intensity = 0.88;
        sun.color.setHex(0xfff1d6);
        sun.intensity = 2.25;
        rim.color.setHex(0x9bc4e8);
        rim.intensity = 0.55;
        // Spread supporting Titans wide in the far back so they never block the active hero showcase camera
        const backPositions = [
          { x: -34, z: -48 },
          { x: 36, z: -50 },
          { x: -18, z: -60 },
          { x: 22, z: -58 },
        ];
        for (let idx = 1; idx < titans.length; idx++) {
          const et = titans[idx];
          const bp = backPositions[(idx - 1) % backPositions.length];
          et.pos.set(bp.x, 0, bp.z);
          et.yaw = Math.PI;
          et.rig.root.position.copy(et.pos);
          et.rig.root.rotation.y = Math.PI;
        }
        wallTargetEnemyId = null;
        hideWallTitans();
      }

      if (id === 'cart') {
        cartRunMode = true;
      }

      triggerTitanLightningAt(spawnPos, spec.vfxColorHex);
      recomputeTriangles();
      activePreset = 'titan';
      setPreset('titan');
      transitionActive = true;
      targetCamYaw =
        id === 'founding'
          ? Math.PI + 0.02
          : id === 'cart'
            ? Math.PI + 1.05
            : id === 'warhammer'
              ? Math.PI - 0.58
              : Math.PI + 0.36;
      targetCamPitch = id === 'founding' ? 0.02 : id === 'colossal' ? 0.04 : id === 'cart' ? -0.07 : -0.02;
      targetCamDist =
        id === 'founding'
          ? 108
          : id === 'colossal'
            ? 46
            : id === 'cart'
              ? 9.0
              : id === 'warhammer'
                ? 24.5
                : Math.max(12.5, spec.arenaHeightM * 1.45);
      setToast(
        id === 'founding'
          ? 'Kurucu Titan ve 10 Sur Devi indi! (1 Saldır · 2 Dur · 3 İleri · 4 Sıralan)'
          : id === 'cart'
            ? 'Taşıyıcı Titan 4 ayak üzerinde koşuyor!'
            : `${spec.nameTr} indi! (${spec.skillNameTr})`
      );
    };

    const spawnCrystalSpikeWave = (origin: THREE.Vector3, dir: THREE.Vector3, colorHex: number, emissiveHex: number) => {
      for (let i = 0; i < 7; i++) {
        const sk = crystalSpikes[nextSpike];
        nextSpike = (nextSpike + 1) % crystalSpikes.length;
        sk.active = true;
        sk.life = -i * 0.06;
        sk.maxLife = 4.6;
        const dist = 4.5 + i * 3.1;
        const sideJitter = (i % 2 === 0 ? -1 : 1) * (0.4 + (i % 3) * 0.55);
        sk.mesh.position.set(
          origin.x + dir.x * dist - dir.z * sideJitter,
          0,
          origin.z + dir.z * dist + dir.x * sideJitter
        );
        sk.mesh.rotation.set(
          (Math.random() - 0.5) * 0.28,
          Math.random() * Math.PI * 2,
          (Math.random() - 0.5) * 0.28
        );
        const hScale = 0.72 + (i % 3) * 0.34;
        sk.targetHeightScale = hScale;
        sk.mesh.scale.set(0.85 + hScale * 0.25, 0.02, 0.85 + hScale * 0.25);
        sk.mesh.visible = true;
        const m = sk.mesh.material as THREE.MeshPhysicalMaterial;
        m.color.setHex(colorHex);
        m.emissive.setHex(emissiveHex);
      }
    };

    const triggerTitanSignatureSkill = () => {
      const hero = titans[0];
      if (!hero.alive || hero.damage.poseMode === 'dying') {
        setToast('Önce aktif Titan yenilenmeli.');
        return;
      }
      const id = hero.nineTitanId ?? activeNineTitan;
      const spec = getNineTitanSpec(id);
      hero.skillTimer = 1.45;
      hero.skillDuration = 1.45;
      hero.skillFiredVfx = false;
      const dir = new THREE.Vector3(-Math.sin(hero.yaw), 0, -Math.cos(hero.yaw)).normalize();
      const radius = getNineTitanSkillBurstRadius(id);
      camTrauma = Math.min(1, camTrauma + 0.68);
      emitShockwave(hero.pos, spec.vfxColorHex, radius, 0.88, 0.26);

      if (id === 'founding') {
        triggerTitanLightningAt(hero.pos, spec.vfxColorHex);
        emitShockwave(hero.pos, 0xfff5d6, radius * 1.4, 1.15, 2.2);
        summonWallTitans(false);
      } else if (id === 'colossal') {
        emitSteam(hero.pos, 26, 9.0, 7.6, 0xffe4cc, 4.4, 4.6);
        emitSteam(new THREE.Vector3(hero.pos.x, hero.rig.heightM * 0.55, hero.pos.z), 18, 8.0, 6.8, 0xffa66b, 3.2, 4.0);
        emitShockwave(hero.pos, 0xff7f47, radius * 1.15, 1.0, 1.2);
      } else if (id === 'warhammer') {
        spawnCrystalSpikeWave(hero.pos, dir, 0xe8f9ff, 0x52dcff);
        emitSparks(new THREE.Vector3(hero.pos.x + dir.x * 5, 1.2, hero.pos.z + dir.z * 5), 14, 0x8df0ff, 12);
      } else if (id === 'female') {
        spawnCrystalSpikeWave(hero.pos, dir, 0xcff4ff, 0x3ea8ff);
        emitShockwave(hero.pos, 0x62d9ff, radius * 1.1, 0.9, 3.2);
      } else if (id === 'beast') {
        for (let i = 0; i < 4; i++) {
          const pr = skillProjectiles[i];
          pr.active = true;
          pr.kind = 'boulder';
          pr.life = 0;
          pr.maxLife = 2.0;
          pr.pos.set(hero.pos.x + (i - 1.5) * 1.4, hero.rig.heightM * 0.62, hero.pos.z + 1.2);
          pr.vel.set(dir.x * 26 + (i - 1.5) * 3.8, 7.5 + (i % 2) * 3.2, dir.z * 26 + (i - 1.5) * 1.8);
          pr.mesh.visible = true;
          pr.mesh.position.copy(pr.pos);
          pr.mesh.scale.setScalar(0.85 + (i % 2) * 0.35);
        }
      } else if (id === 'cart') {
        for (let i = 0; i < 2; i++) {
          const pr = skillProjectiles[6 + i];
          pr.active = true;
          pr.kind = 'shell';
          pr.life = 0;
          pr.maxLife = 1.6;
          pr.pos.set(hero.pos.x + (i === 0 ? -0.8 : 0.8), hero.rig.heightM * 0.88, hero.pos.z + 1.4);
          pr.vel.set(dir.x * 34 + (i === 0 ? -1.4 : 1.4), 5.2, dir.z * 34);
          pr.mesh.visible = true;
          pr.mesh.position.copy(pr.pos);
          emitSparks(pr.pos, 10, 0xffa64d, 10);
        }
      } else if (id === 'armored') {
        emitSteam(hero.pos, 16, 4.5, 3.6, 0xddd0bc, 2.2, 3.4);
        emitSparks(new THREE.Vector3(hero.pos.x, 3.0, hero.pos.z), 14, 0xffd27a, 13);
        hero.pos.addScaledVector(dir, 3.5);
      } else {
        emitSteam(hero.pos, 12, 3.5, 3.2, spec.vfxColorHex, 3.0, 2.8);
        emitSparks(new THREE.Vector3(hero.pos.x, hero.rig.heightM * 0.5, hero.pos.z), 14, spec.vfxColorHex, 14);
      }

      setToast(`${spec.nameTr} — ${spec.skillNameTr}!`);
    };

    const demoLegJointCut = () => {
      const nearest = getNearestAliveTitan();
      if (!nearest) return;
      const t = nearest.entity;
      const zone: TitanJointZone = !t.damage.leftLegDamaged
        ? 'l_knee'
        : !t.damage.rightLegDamaged
          ? 'r_knee'
          : 'l_ankle';
      const pivot = getTitanJointPivot(t.rig, zone);
      pivot.getWorldPosition(tmpJointWorld);

      const fwdX = -Math.sin(t.yaw);
      const fwdZ = -Math.cos(t.yaw);
      scoutPos.set(tmpJointWorld.x + fwdX * 1.75, Math.max(0, tmpJointWorld.y - 0.8), tmpJointWorld.z + fwdZ * 1.75);
      scoutYaw = Math.atan2(-t.pos.x + scoutPos.x, -t.pos.z + scoutPos.z);
      scoutVel.set(0, 2.2, 0);
      onGround = false;

      triggerComboClick(1);
      slashHitIds.add(nearest.index);
      strikeTitanJoint(nearest.index, zone, tmpJointWorld, zone === 'r_knee' ? 28 : -28);

      activePreset = 'titan';
      setPreset('titan');
      transitionActive = true;
      targetCamYaw = t.yaw + Math.PI + 0.34;
      targetCamPitch = -0.14;
      targetCamDist = Math.max(7.2, t.rig.heightM * 0.68);
    };

    const applyPreset = (p: CameraPreset) => {
      activePreset = p;
      setPreset(p);
      transitionActive = true;
      if (p === 'play') {
        targetCamYaw = scoutYaw;
        targetCamPitch = -0.06;
        targetCamDist = 6.2;
      } else if (p === 'face') {
        // Handsome front-3/4 portrait framing Eren Yeager's emerald eyes & layered hair!
        targetCamYaw = scoutYaw + Math.PI + 0.16;
        targetCamPitch = -0.02;
        targetCamDist = 0.88;
      } else if (p === 'closeup') {
        // Front-3/4 angle so waist scabbards, hilts, AND drawn steel blades read unmistakably!
        targetCamYaw = scoutYaw + 2.52;
        targetCamPitch = -0.08;
        targetCamDist = 2.75;
      } else if (p === 'titan') {
        const focus = titans[0].alive ? titans[0] : getNearestAliveTitan()?.entity;
        if (focus) {
          if (
            focus === titans[0] &&
            importedTitan &&
            importedTitan.object.visible &&
            activeAutoRig &&
            activeAutoRigTarget === 'titan'
          ) {
            targetCamYaw = focus.yaw + Math.PI + 0.36;
            targetCamPitch = -0.02;
            targetCamDist = Math.max(8, activeAutoRig.targetHeightM * 1.48);
          } else {
            const isFnd = focus.nineTitanId === 'founding';
            const isCart = focus.nineTitanId === 'cart';
            const isWH = focus.nineTitanId === 'warhammer';
            targetCamYaw = focus.yaw + Math.PI + (isFnd ? 0.02 : isCart ? 1.05 : isWH ? -0.58 : 0.36);
            targetCamPitch = isFnd ? 0.02 : focus.rig.heightM > 24 ? 0.04 : isCart ? -0.07 : -0.02;
            targetCamDist = isFnd ? 108 : focus.rig.heightM > 24 ? 46 : isCart ? 9.0 : isWH ? 24.5 : Math.max(12.5, focus.rig.heightM * 1.45);
          }
        }
      }
    };

    const resetArena = () => {
      scoutPos.set(0, 0, 12);
      scoutVel.set(0, 0, 0);
      scoutYaw = 0;
      onGround = true;
      fallSpeedPeak = 0;
      gas = 100;
      bladesDrawn = false;
      isDrawing = false;
      drawTarget = false;
      drawTimer = 0;
      glintTimer = 0;
      landTimer = 0;
      resetComboState(comboState);
      comboProgress = 0;
      kasirgaHeld = false;
      kasirgaHoldTime = 0;
      hitstopTimer = 0;
      camTrauma = 0;
      grappleL = null;
      grappleR = null;
      for (const p of bloodDrops) {
        p.active = false;
        p.mesh.visible = false;
      }
      for (const pd of bloodPuddles) {
        pd.active = false;
        pd.mesh.visible = false;
      }
      for (const sp of thunderSpears) {
        sp.active = false;
        sp.mesh.visible = false;
      }
      for (const sk of crystalSpikes) {
        sk.active = false;
        sk.mesh.visible = false;
      }
      for (const pr of skillProjectiles) {
        pr.active = false;
        pr.mesh.visible = false;
      }
      for (const t of titans) {
        t.pos.copy(t.spawnPos);
        t.yaw = Math.PI;
        t.alive = true;
        t.respawnTimer = 0;
        t.skillTimer = 0;
        clearTitanWounds(t);
        if (t.fadedMode) {
          for (const m of t.fadeMaterials) m.opacity = 1;
        }
        resetTitanDamageState(t.damage);
        t.rig.root.visible = !(t === titans[0] && importedTitan);
        t.rig.root.position.copy(t.spawnPos);
        t.rig.root.rotation.y = Math.PI;
      }
      applyPreset('play');
      setToast('Arena sıfırlandı — bıçaklar kında (X)');
    };

    const exportRig = async (target: 'scout' | NineTitanId) => {
      setRigBusy(target === 'scout' ? 'Eren Yeager .glb hazırlanıyor…' : `${getNineTitanSpec(target).nameTr} .glb hazırlanıyor…`);
      try {
        if (target === 'scout') {
          const res = await exportRigAsGlb(scout.root, 'eren_yeager_rig');
          setToast(`${res.fileName} indirildi (${res.clipCount} animasyon klibi)!`);
        } else {
          const hero = titans[0];
          const reuse = hero.nineTitanId === target;
          const tempRig = reuse ? hero.rig : buildNineTitanRig(target, maxAniso);
          const res = await exportRigAsGlb(tempRig.root, `titan_${target}_rig`);
          if (!reuse) disposeObjectTree(tempRig.root);
          setToast(`${res.fileName} indirildi (${res.clipCount} animasyon klibi)!`);
        }
      } finally {
        setRigBusy(null);
      }
    };

    const importRig = async (target: 'scout' | 'titan', file: File) => {
      setRigBusy(`${file.name} yükleniyor…`);
      try {
        const targetH = target === 'scout' ? 1.75 : titans[0].rig.heightM;
        const result = await importAnimatedGlb(file, targetH);
        if (target === 'scout') {
          if (importedScout) {
            scene.remove(importedScout.object);
            disposeObjectTree(importedScout.object);
          }
          if (activeAutoRigTarget === 'scout' && activeAutoRig) {
            scene.remove(activeAutoRig.skeletonHelper);
            disposeObjectTree(activeAutoRig.skeletonHelper);
            activeAutoRig = null;
            activeAutoRigTarget = null;
            setAutoRigInfo(null);
          }
          importedScout = result;
          scout.root.visible = false;
          scene.add(result.object);
          setImportedScoutInfo({
            fileName: result.fileName,
            clipNames: result.clipNames,
            activeClip: result.clipNames[0] ?? '',
          });
        } else {
          if (importedTitan) {
            scene.remove(importedTitan.object);
            disposeObjectTree(importedTitan.object);
          }
          if (activeAutoRigTarget === 'titan' && activeAutoRig) {
            scene.remove(activeAutoRig.skeletonHelper);
            disposeObjectTree(activeAutoRig.skeletonHelper);
            activeAutoRig = null;
            activeAutoRigTarget = null;
            setAutoRigInfo(null);
          }
          importedTitan = result;
          titans[0].rig.root.visible = false;
          scene.add(result.object);
          setImportedTitanInfo({
            fileName: result.fileName,
            clipNames: result.clipNames,
            activeClip: result.clipNames[0] ?? '',
          });
        }
        recomputeTriangles();
        setToast(`${file.name} yüklendi (${result.clipNames.length} klip)`);
      } finally {
        setRigBusy(null);
      }
    };

    const autoRig = async (req: AutoRigRequest) => {
      setRigBusy('İskelet ve ağırlıklar hesaplanıyor…');
      try {
        const result = await autoRigGlbFile(req.file, {
          targetHeightM: req.targetHeightM,
          mode: req.mode,
          armSpread: req.armSpread,
          legSpacing: req.legSpacing,
          autoUpright: req.autoUpright,
          extraRotationDeg: req.extraRotationDeg,
        });
        if (activeAutoRig) {
          scene.remove(activeAutoRig.skeletonHelper);
          disposeObjectTree(activeAutoRig.skeletonHelper);
        }
        if (req.target === 'scout') {
          if (importedScout) {
            scene.remove(importedScout.object);
            disposeObjectTree(importedScout.object);
          }
          importedScout = result;
          scout.root.visible = false;
          scene.add(result.object);
          setImportedScoutInfo({
            fileName: result.fileName,
            clipNames: result.clipNames,
            activeClip: result.clipNames[0] ?? '',
          });
        } else {
          if (importedTitan) {
            scene.remove(importedTitan.object);
            disposeObjectTree(importedTitan.object);
          }
          importedTitan = result;
          titans[0].alive = true;
          titans[0].rig.root.visible = false;
          result.object.position.copy(titans[0].pos);
          result.object.rotation.y = titans[0].yaw;
          result.object.visible = true;
          scene.add(result.object);
          setImportedTitanInfo({
            fileName: result.fileName,
            clipNames: result.clipNames,
            activeClip: result.clipNames[0] ?? '',
          });
        }
        scene.add(result.skeletonHelper);
        activeAutoRig = result;
        activeAutoRigTarget = req.target;
        setAutoRigInfo({
          fileName: result.fileName,
          target: req.target,
          modeUsed: result.modeUsed,
          boneCount: result.boneCount,
          meshCount: result.meshCount,
          vertexCount: result.vertexCount,
          clipNames: result.clipNames,
          activeClip: result.clipNames[0] ?? '',
          showBones: true,
          targetHeightM: result.targetHeightM,
          autoRotated: result.autoRotated,
        });
        recomputeTriangles();
        applyPreset(req.target === 'scout' ? 'closeup' : 'titan');
        const modeTr = result.modeUsed === 'quadruped' ? '4 Ayaklı' : 'İnsansı';
        const rotNote = result.autoRotated ? ', otomatik dikleştirildi' : '';
        setToast(`${result.fileName} rig'lendi (${modeTr}, ${result.boneCount} kemik${rotNote})`);
      } finally {
        setRigBusy(null);
      }
    };

    const exportAutoRigged = async () => {
      if (!activeAutoRig) return;
      setRigBusy("Rig'li .glb dışa aktarılıyor…");
      try {
        const res = await activeAutoRig.exportRiggedGlb();
        setToast(`${res.fileName} indirildi (${res.clipCount} animasyon klibi)!`);
      } finally {
        setRigBusy(null);
      }
    };

    const toggleAutoRigBones = (show: boolean) => {
      if (!activeAutoRig) return;
      activeAutoRig.setShowBones(show);
      setAutoRigInfo((prev) => (prev ? { ...prev, showBones: show } : null));
    };

    const selectClip = (target: 'scout' | 'titan', clipName: string) => {
      const imp = target === 'scout' ? importedScout : importedTitan;
      if (!imp) return;
      const clip = imp.clips.find((c, i) => (c.name || `Clip_${i + 1}`) === clipName);
      if (!clip) return;
      imp.mixer.stopAllAction();
      imp.mixer.clipAction(clip).reset().play();
      if (target === 'scout') {
        setImportedScoutInfo((prev) => (prev ? { ...prev, activeClip: clipName } : null));
      } else {
        setImportedTitanInfo((prev) => (prev ? { ...prev, activeClip: clipName } : null));
      }
      if (target === activeAutoRigTarget) {
        setAutoRigInfo((prev) => (prev ? { ...prev, activeClip: clipName } : null));
      }
    };

    const clearImported = (target: 'scout' | 'titan') => {
      if (target === 'scout' && importedScout) {
        scene.remove(importedScout.object);
        disposeObjectTree(importedScout.object);
        importedScout = null;
        scout.root.visible = true;
        setImportedScoutInfo(null);
      } else if (target === 'titan' && importedTitan) {
        scene.remove(importedTitan.object);
        disposeObjectTree(importedTitan.object);
        importedTitan = null;
        titans[0].rig.root.visible = titans[0].alive;
        setImportedTitanInfo(null);
      }
      if (target === activeAutoRigTarget && activeAutoRig) {
        scene.remove(activeAutoRig.skeletonHelper);
        disposeObjectTree(activeAutoRig.skeletonHelper);
        activeAutoRig = null;
        activeAutoRigTarget = null;
        setAutoRigInfo(null);
      }
      recomputeTriangles();
      setToast('Varsayılan prosedürel rig aktif.');
    };

    actionsRef.current = {
      toggleBlades: () => startBladeToggle(false),
      jump: triggerJump,
      setSpaceHeld: (held) => {
        spaceHeldBtn = held;
        if (held && onGround) triggerJump();
      },
      comboAttack: () => triggerComboClick(),
      setKasirgaHeld: setKasirgaHeldState,
      launchThunderSpear,
      cutLegJoint: demoLegJointCut,
      killNearestTitan,
      selectNineTitan,
      summonWallTitans: () => summonWallTitans(false),
      setWallCommand,
      toggleCartRun,
      triggerTitanAttack,
      triggerTitanFullCombo,
      triggerScoutAttack: (step) => triggerComboClick(step),
      triggerTitanSkill: triggerTitanSignatureSkill,
      triggerTitanLightning: () => {
        const hero = titans[0];
        triggerTitanLightningAt(hero.pos, getNineTitanSpec(activeNineTitan).vfxColorHex);
        setToast('Titan Dönüşüm Yıldırımı çaktı! (G)');
      },
      toggleGrapple,
      setPreset: applyPreset,
      reset: resetArena,
      exportRig,
      importRig,
      autoRig,
      exportAutoRigged,
      toggleAutoRigBones,
      selectClip,
      clearImported,
    };

    // Keyboard & mouse listeners
    const keys = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
        e.preventDefault();
      }
      if (!e.repeat) {
        if (activeNineTitan === 'founding' && wallTitansSummoned) {
          if (code === 'Digit1') {
            setWallCommand('attack');
            return;
          }
          if (code === 'Digit2') {
            setWallCommand('stop');
            return;
          }
          if (code === 'Digit3') {
            setWallCommand('advance');
            return;
          }
          if (code === 'Digit4') {
            setWallCommand('lineup');
            return;
          }
        }
        if (code === 'KeyX' || code === 'Digit1') startBladeToggle(false);
        else if (code === 'Space') triggerJump();
        else if (code === 'KeyJ' || code === 'KeyC') triggerComboClick();
        else if (code === 'KeyV') triggerTitanFullCombo();
        else if (code === 'KeyM') setTitanSelectOpen((prev) => !prev);
        else if (code === 'KeyF') setKasirgaHeldState(true);
        else if (code === 'KeyT') launchThunderSpear();
        else if (code === 'KeyL') demoLegJointCut();
        else if (code === 'KeyK') killNearestTitan();
        else if (code === 'KeyG') triggerTitanSignatureSkill();
        else if (code === 'KeyQ') toggleGrapple('left');
        else if (code === 'KeyE') toggleGrapple('right');
        else if (code === 'KeyR') resetArena();
      }
      keys.add(code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
      if (e.code === 'KeyF') {
        setKasirgaHeldState(false);
      }
    };

    let dragging = false;
    let movedDist = 0;
    let downX = 0;
    let downY = 0;
    let downTime = 0;
    let downButton = -1;
    let lastX = 0;
    let lastY = 0;
    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      movedDist = 0;
      downX = e.clientX;
      downY = e.clientY;
      downTime = performance.now();
      downButton = e.button;
      lastX = e.clientX;
      lastY = e.clientY;
      transitionActive = false;
      try {
        renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic or non-capturable pointer event
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      movedDist = Math.hypot(e.clientX - downX, e.clientY - downY);
      lastX = e.clientX;
      lastY = e.clientY;
      camYaw -= dx * 0.0065;
      camPitch = Math.max(-1.05, Math.min(0.45, camPitch - dy * 0.0055));
      targetCamYaw = camYaw;
      targetCamPitch = camPitch;
    };
    const onPointerUp = (e: PointerEvent) => {
      const wasClick =
        dragging &&
        downButton === 0 &&
        movedDist < 8 &&
        performance.now() - downTime < 480;
      dragging = false;
      downButton = -1;
      if (renderer.domElement.hasPointerCapture(e.pointerId)) {
        renderer.domElement.releasePointerCapture(e.pointerId);
      }
      if (wasClick) {
        triggerComboClick();
      }
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      transitionActive = false;
      camDist = Math.max(1.2, Math.min(150.0, camDist + e.deltaY * 0.025));
      targetCamDist = camDist;
    };

    const dom = renderer.domElement;
    dom.style.touchAction = 'none';
    dom.style.cursor = 'grab';
    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const onResize = () => {
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 320);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    // Software WebGL friendly frame scheduler
    let disposed = false;
    let rafId = 0;
    let timeoutId = 0;
    let lastClockMs = performance.now();
    let hudEmitTimer = 0;
    let steamEmitTimer = 0;

    const afterDraw = (cb: () => void) => {
      if (!isSoftwareGl) {
        rafId = window.requestAnimationFrame(cb);
        return;
      }
      const gl2 = gl as WebGL2RenderingContext;
      if (typeof gl2.fenceSync === 'function') {
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl2.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl2.deleteSync(sync);
            return;
          }
          if (!sync) {
            timeoutId = window.setTimeout(cb, 80);
            return;
          }
          const status = gl2.clientWaitSync(sync, 0, 0);
          if (status === gl2.TIMEOUT_EXPIRED) {
            timeoutId = window.setTimeout(poll, 16);
          } else {
            gl2.deleteSync(sync);
            timeoutId = window.setTimeout(cb, 80);
          }
        };
        timeoutId = window.setTimeout(poll, 16);
      } else {
        timeoutId = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastClockMs) / 1000));
      lastClockMs = now;
      camTrauma = Math.max(0, camTrauma - rawDt * 2.4);

      if (hitstopTimer > 0) {
        hitstopTimer = Math.max(0, hitstopTimer - rawDt);
      }
      const dt = hitstopTimer > 0 ? rawDt * 0.14 : rawDt;
      flutterTime += dt * 3.8;

      if (toastTimer > 0) {
        toastTimer = Math.max(0, toastTimer - rawDt);
        if (toastTimer === 0) toastText = null;
      }

      if (glintTimer > 0) {
        glintTimer = Math.max(0, glintTimer - rawDt);
      }

      // Blade draw / sheathe transition timer
      if (isDrawing) {
        drawTimer += dt;
        const swapFrac = drawTarget ? 0.58 : 0.42;
        if (!drawSwapped && drawTimer >= DRAW_DURATION * swapFrac) {
          bladesDrawn = drawTarget;
          drawSwapped = true;
          if (drawTarget) glintTimer = 0.24;
        }
        if (drawTimer >= DRAW_DURATION) {
          isDrawing = false;
          bladesDrawn = drawTarget;
        }
      }

      // Movement input relative to camera yaw
      let inX = 0;
      let inZ = 0;
      if (keys.has('KeyW') || keys.has('ArrowUp')) inZ += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) inZ -= 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) inX -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) inX += 1;

      tmpForward.set(-Math.sin(camYaw), 0, -Math.cos(camYaw));
      tmpRight.set(Math.cos(camYaw), 0, -Math.sin(camYaw));
      tmpMove.set(0, 0, 0);
      tmpMove.addScaledVector(tmpForward, inZ);
      tmpMove.addScaledVector(tmpRight, inX);
      const hasInput = tmpMove.lengthSq() > 0.001;
      if (hasInput) tmpMove.normalize();

      const boosting = keys.has('ShiftLeft') || keys.has('ShiftRight');
      const spaceDown = keys.has('Space') || spaceHeldBtn;
      let kasirgaOverdrive = computeKasirgaOverdrive(0);

      // Held F Kasırga continuous movement (NOT a cooldown skill — accelerates smoothly & steers freely!)
      if (kasirgaHeld) {
        if (gas > 0.5) {
          kasirgaHoldTime += dt;
          kasirgaOverdrive = computeKasirgaOverdrive(kasirgaHoldTime);
          gas = Math.max(0, gas - kasirgaOverdrive.gasDrainPerSec * dt);
          spinYaw += (kasirgaOverdrive.rpmDegSec * Math.PI / 180) * dt;
          spinRoll += (kasirgaOverdrive.rpmDegSec * 0.72 * Math.PI / 180) * dt;

          const steerDir = hasInput ? tmpMove : tmpForward;
          scoutVel.x = THREE.MathUtils.lerp(scoutVel.x, steerDir.x * kasirgaOverdrive.moveSpeed, 1 - Math.exp(-10 * dt));
          scoutVel.z = THREE.MathUtils.lerp(scoutVel.z, steerDir.z * kasirgaOverdrive.moveSpeed, 1 - Math.exp(-10 * dt));
          if (spaceDown) {
            scoutVel.y = Math.min(9.5, scoutVel.y + 34 * dt);
            onGround = false;
          }

          kasirgaRingCooldown -= dt;
          if (kasirgaRingCooldown <= 0) {
            kasirgaRingCooldown = Math.max(0.14, 0.34 - kasirgaOverdrive.charge * 0.18);
            const ringCol =
              kasirgaOverdrive.charge > 0.65
                ? 0xffd166
                : kasirgaOverdrive.charge > 0.3
                  ? 0x45f0b8
                  : 0x62d9ff;
            emitShockwave(scoutPos, ringCol, 3.8 + kasirgaOverdrive.charge * 4.2, 0.38, scoutPos.y + 0.85);
            emitSparks(new THREE.Vector3(scoutPos.x, scoutPos.y + 1.0, scoutPos.z), 4, ringCol, 10 + kasirgaOverdrive.charge * 8);
          }

          kasirgaHitCooldown -= dt;
          if (kasirgaHitCooldown <= 0) {
            kasirgaHitCooldown = 0.28;
            const reach = 3.8 * kasirgaOverdrive.reachMult;
            for (let i = 0; i < titans.length; i++) {
              const t = titans[i];
              if (!t.alive || t.damage.poseMode === 'dying') continue;
              const checkZones: TitanJointZone[] = ['nape', 'l_knee', 'r_knee', 'l_elbow', 'r_elbow', 'torso'];
              for (const z of checkZones) {
                if (z === 'nape') t.rig.napeMarker.getWorldPosition(tmpJointWorld);
                else getTitanJointPivot(t.rig, z).getWorldPosition(tmpJointWorld);
                const d = Math.hypot(
                  scoutPos.x - tmpJointWorld.x,
                  (scoutPos.y + 1.0 - tmpJointWorld.y) * 0.82,
                  scoutPos.z - tmpJointWorld.z
                );
                if (d < reach + (t.rig.heightM / 15) * 1.45) {
                  strikeTitanJoint(i, z, tmpJointWorld, -16 + Math.random() * 32);
                  break;
                }
              }
            }
          }
        } else {
          setKasirgaHeldState(false);
          setToast('Gaz tükendi — Kasırga durdu!');
        }
      } else if (grappleL || grappleR) {
        tmpAnchor.set(0, 0, 0);
        let cnt = 0;
        if (grappleL) {
          tmpAnchor.add(grappleL);
          cnt++;
        }
        if (grappleR) {
          tmpAnchor.add(grappleR);
          cnt++;
        }
        tmpAnchor.multiplyScalar(1 / cnt);
        tmpPull.subVectors(tmpAnchor, scoutPos);
        const dist = tmpPull.length();
        if (dist > 3.2) {
          tmpPull.normalize();
          scoutVel.addScaledVector(tmpPull, (boosting ? 42 : 28) * dt);
          scoutVel.y += 12.0 * dt;
          onGround = false;
          gas = Math.max(0, gas - 12 * dt);
          steamEmitTimer += dt;
          if (steamEmitTimer > 0.08) {
            steamEmitTimer = 0;
            emitSteam(scoutPos, 2, 0.35, 0.95);
          }
          if (dist < 4.5 && comboState.activeStep === 0) {
            triggerComboClick(3);
            grappleL = null;
            grappleR = null;
          }
        } else {
          grappleL = null;
          grappleR = null;
        }
        if (hasInput) scoutVel.addScaledVector(tmpMove, 14 * dt);
        scoutVel.multiplyScalar(Math.pow(0.86, dt * 6));
      } else if (onGround) {
        const moveSpeed = boosting && gas > 1 ? 16.0 : 9.6;
        if (hasInput) {
          scoutVel.x = THREE.MathUtils.lerp(scoutVel.x, tmpMove.x * moveSpeed, 1 - Math.exp(-12 * dt));
          scoutVel.z = THREE.MathUtils.lerp(scoutVel.z, tmpMove.z * moveSpeed, 1 - Math.exp(-12 * dt));
          if (boosting && gas > 1) {
            gas = Math.max(0, gas - 14 * dt);
            steamEmitTimer += dt;
            if (steamEmitTimer > 0.09) {
              steamEmitTimer = 0;
              emitSteam(scoutPos, 1, 0.3, 0.85);
            }
          }
        } else {
          scoutVel.x *= Math.exp(-12 * dt);
          scoutVel.z *= Math.exp(-12 * dt);
        }
        gas = Math.min(100, gas + 24 * dt);
      } else {
        if (hasInput) {
          scoutVel.x += tmpMove.x * (boosting || spaceDown ? 20 : 11) * dt;
          scoutVel.z += tmpMove.z * (boosting || spaceDown ? 20 : 11) * dt;
        }
        // Held Space continuous aerial ODM gas flight!
        if (spaceDown && gas > 0.5) {
          spaceAirHoldTime += dt;
          if (spaceAirHoldTime > 0.14) {
            scoutVel.y = Math.min(13.5, scoutVel.y + 36.5 * dt);
            gas = Math.max(0, gas - 13 * dt);
            steamEmitTimer += dt;
            if (steamEmitTimer > 0.06) {
              steamEmitTimer = 0;
              emitSteam(
                new THREE.Vector3(scoutPos.x, scoutPos.y + 0.72, scoutPos.z),
                2,
                0.5,
                1.05,
                0xe6f6ff,
                -1.8,
                2.0
              );
            }
          }
        } else if (boosting && gas > 1) {
          scoutVel.y += 11.5 * dt;
          gas = Math.max(0, gas - 16 * dt);
          steamEmitTimer += dt;
          if (steamEmitTimer > 0.07) {
            steamEmitTimer = 0;
            emitSteam(scoutPos, 2, 0.4, 0.95);
          }
        }
        scoutVel.x *= Math.pow(0.92, dt * 4);
        scoutVel.z *= Math.pow(0.92, dt * 4);
      }

      if (!onGround) {
        scoutVel.y -= GRAVITY * dt;
        if (scoutVel.y < fallSpeedPeak) fallSpeedPeak = scoutVel.y;
      } else {
        spaceAirHoldTime = 0;
      }

      // Dynamic speed FOV surge
      const targetFov = kasirgaHeld
        ? 56 + kasirgaOverdrive.charge * 18
        : !onGround && spaceDown && spaceAirHoldTime > 0.14
          ? 64
          : boosting && hasInput
            ? 62
            : 54;
      currentFov = THREE.MathUtils.lerp(currentFov, targetFov, 1 - Math.exp(-8 * dt));
      if (Math.abs(camera.fov - currentFov) > 0.05) {
        camera.fov = currentFov;
        camera.updateProjectionMatrix();
      }

      // 3-hit combo update + Titan nape hit check
      const comboTick = updateComboState(comboState, dt);
      comboProgress = comboTick.progress;
      if (comboTick.startedStep !== null) {
        beginComboHitEffects(comboTick.startedStep);
      }

      if (comboState.activeStep !== 0) {
        const hitMeta = COMBO_HITS[comboState.activeStep];
        if (comboState.activeStep === 3) {
          spinRoll = comboProgress * Math.PI * 4;
          spinYaw = comboProgress * Math.PI * 4;
        } else {
          spinRoll = 0;
          spinYaw = 0;
        }

        if (comboProgress >= 0.16 && comboProgress <= 0.88) {
          const checkZones: TitanJointZone[] = [
            'nape',
            'l_knee',
            'r_knee',
            'l_ankle',
            'r_ankle',
            'l_shoulder',
            'r_shoulder',
            'l_elbow',
            'r_elbow',
            'head',
            'torso',
          ];
          const scoutCenterY = scoutPos.y + 1.05;
          for (let i = 0; i < titans.length; i++) {
            const t = titans[i];
            if (!t.alive || slashHitIds.has(i)) continue;
            const s = t.rig.heightM / 15.0;
            const maxReach = 3.2 + hitMeta.reachBonus + 1.65 * s;
            let bestZone: TitanJointZone | null = null;
            let bestDist = maxReach;
            const bestPos = new THREE.Vector3();
            for (const z of checkZones) {
              if (z === 'nape') {
                t.rig.napeMarker.getWorldPosition(tmpJointWorld);
              } else {
                getTitanJointPivot(t.rig, z).getWorldPosition(tmpJointWorld);
              }
              const d = Math.hypot(
                scoutPos.x - tmpJointWorld.x,
                (scoutCenterY - tmpJointWorld.y) * 0.85,
                scoutPos.z - tmpJointWorld.z
              );
              const bonus = z === 'nape' ? 0.45 : z === 'l_knee' || z === 'r_knee' ? 0.35 : 0;
              if (d - bonus < bestDist) {
                bestDist = d - bonus;
                bestZone = z;
                bestPos.copy(tmpJointWorld);
              }
            }
            if (bestZone) {
              slashHitIds.add(i);
              const slashAngle =
                comboState.activeStep === 1 ? -32 : comboState.activeStep === 2 ? 32 : -14;
              strikeTitanJoint(i, bestZone, bestPos, slashAngle);
            }
          }
        }
      }

      scoutPos.addScaledVector(scoutVel, dt);
      scoutPos.x = Math.max(-72, Math.min(72, scoutPos.x));
      scoutPos.z = Math.max(-72, Math.min(72, scoutPos.z));

      if (scoutPos.y <= 0) {
        if (!onGround && fallSpeedPeak < -5.5) {
          landTimer = LAND_DURATION;
          emitSteam(scoutPos, 4, 0.7, 0.65);
        }
        scoutPos.y = 0;
        scoutVel.y = 0;
        onGround = true;
        fallSpeedPeak = 0;
      }

      if (landTimer > 0) landTimer = Math.max(0, landTimer - dt);

      const horizSpeed = Math.hypot(scoutVel.x, scoutVel.z);
      if (horizSpeed > 0.6 && comboState.activeStep === 0) {
        const desiredYaw = Math.atan2(-scoutVel.x, -scoutVel.z);
        let diff = ((desiredYaw - scoutYaw + Math.PI) % (Math.PI * 2));
        if (diff < 0) diff += Math.PI * 2;
        diff -= Math.PI;
        scoutYaw += diff * (1 - Math.exp(-12 * dt));
      }

      // Scout animation state selection
      let animState: ScoutAnimState = 'IDLE';
      if (kasirgaHeld) animState = 'SPIN_SLASH';
      else if (comboState.activeStep === 1) animState = 'COMBO_1';
      else if (comboState.activeStep === 2) animState = 'COMBO_2';
      else if (comboState.activeStep === 3) animState = 'COMBO_3';
      else if (isDrawing) animState = drawTarget ? 'DRAW_BLADES' : 'SHEATHE_BLADES';
      else if (grappleL || grappleR) animState = 'GRAPPLE_PULL';
      else if (!onGround) animState = scoutVel.y > 0.8 || (spaceDown && spaceAirHoldTime > 0.14) ? 'JUMP' : 'AIR_GLIDE';
      else if (landTimer > 0) animState = 'LAND';
      else if (horizSpeed > 0.7) animState = 'RUN';

      if (animState === 'RUN') {
        gaitPhase += dt * (4.2 + horizSpeed * 0.72);
      } else if (animState === 'IDLE') {
        gaitPhase += dt * 1.9;
      } else {
        gaitPhase += dt * 3.0;
      }

      scout.root.position.copy(scoutPos);
      scout.root.rotation.y = scoutYaw;
      if (importedScout) {
        importedScout.object.position.copy(scoutPos);
        importedScout.object.rotation.y = scoutYaw;
        importedScout.mixer.update(rawDt);
      } else {
        updateScoutAnimation(scout, {
          state: animState,
          gaitPhase,
          flutterTime,
          horizSpeed,
          bladesDrawn,
          isDrawing,
          drawTarget,
          drawProgress: isDrawing ? Math.min(1, drawTimer / DRAW_DURATION) : 1,
          landProgress: landTimer > 0 ? 1 - landTimer / LAND_DURATION : 0,
          comboProgress,
          glintTimer,
          spinRoll,
          spinYaw,
          kasirgaOverdrive: kasirgaHeld ? kasirgaOverdrive.charge : 0,
          delta: dt,
        });
      }

      // Update grapple lines
      const updateCable = (line: THREE.Line, target: THREE.Vector3 | null, sideSign: number) => {
        if (!target) {
          line.visible = false;
          return;
        }
        line.visible = true;
        tmpHipWorld.set(
          scoutPos.x + Math.cos(scoutYaw) * sideSign * 0.24,
          scoutPos.y + 0.94,
          scoutPos.z - Math.sin(scoutYaw) * sideSign * 0.24
        );
        const posAttr = line.geometry.getAttribute('position') as THREE.BufferAttribute;
        posAttr.setXYZ(0, tmpHipWorld.x, tmpHipWorld.y, tmpHipWorld.z);
        posAttr.setXYZ(1, target.x, target.y, target.z);
        posAttr.needsUpdate = true;
      };
      updateCable(cableL, grappleL, -1);
      updateCable(cableR, grappleR, 1);

      // Update Titans (death animation & evaporation, joint stagger/kneeling, signature skills, slow turn + approach)
      let activeWounds = 0;
      let staggeredTitans = 0;
      let dyingTitans = 0;
      for (let tIdx = 0; tIdx < titans.length; tIdx++) {
        const t = titans[tIdx];
        if (!t.alive) {
          t.respawnTimer -= dt;
          if (t.respawnTimer <= 0) {
            t.alive = true;
            t.pos.copy(t.spawnPos);
            clearTitanWounds(t);
            if (t.fadedMode) {
              for (const m of t.fadeMaterials) m.opacity = 1;
            }
            resetTitanDamageState(t.damage);
            t.rig.root.position.copy(t.pos);
            t.rig.root.visible = !(tIdx === 0 && importedTitan);
            emitSteam(t.pos, 12, 3.0, 3.2);
          }
          continue;
        }

        if (t.damage.poseMode === 'dying') {
          dyingTitans += 1;
          const dTick = updateTitanDeath(t.damage, dt);
          if (dTick.slamTriggered) {
            camTrauma = Math.min(1, camTrauma + 0.92);
            emitShockwave(t.pos, 0xead8c0, Math.max(12, t.rig.heightM * 1.15), 0.95, 0.25);
            emitSteam(t.pos, 22, t.rig.heightM * 0.45, t.rig.heightM * 0.28, 0xe8ded4, 2.8, 3.8);
          }
          // Rising corpse evaporation steam!
          t.deathSteamTimer += dt;
          if (t.deathSteamTimer > 0.14) {
            t.deathSteamTimer = 0;
            const steamOrigin = new THREE.Vector3(
              t.pos.x + (Math.random() - 0.5) * 4.5,
              1.6 + Math.random() * 2.5,
              t.pos.z + (Math.random() - 0.5) * 4.5
            );
            emitSteam(steamOrigin, 3, 2.8, 3.4, 0xf2e4e4, 3.8, 3.4);
          }
          if (t.fadedMode && dTick.progress > 0.45) {
            const fade = Math.max(0, 1 - (dTick.progress - 0.45) / 0.55);
            for (const m of t.fadeMaterials) m.opacity = fade;
          }
          t.bobTime += dt * 2.8;
          t.rig.root.position.copy(t.pos);
          t.rig.root.rotation.y = t.yaw;
          updateTitanAnimation(t.rig, t.bobTime, false, dt, 'dying', t.damage.hitFlashTimer, dTick.progress);
          if (dTick.finished) {
            t.alive = false;
            t.respawnTimer = 6.5;
            clearTitanWounds(t);
            resetTitanDamageState(t.damage);
            t.rig.root.visible = false;
            setToast('Titan tamamen buharlaştı!');
          }
          continue;
        }

        const dmgTick = updateTitanDamage(t.damage, dt);
        for (const expId of dmgTick.expiredWoundIds) {
          removeWoundMesh(t, expId);
        }
        if (dmgTick.recovered) {
          setToast('Titan eklemi yenilendi — ayağa kalktı!');
        }
        activeWounds += t.damage.wounds.length;
        if (t.damage.poseMode !== 'normal') staggeredTitans += 1;

        for (const w of t.damage.wounds) {
          const wm = t.woundMeshes.get(w.id);
          if (!wm) continue;
          const frac = w.life / w.maxLife;
          const scale = Math.max(0.15, 1 - frac * 0.72);
          wm.mesh.scale.set(scale, Math.max(0.12, 1 - frac * 0.85), 1);
          wm.material.opacity = (1 - frac * frac) * 0.96;
        }
        if (t.damage.wounds.length > 0) {
          t.woundSteamTimer += dt;
          if (t.woundSteamTimer >= 0.24) {
            t.woundSteamTimer = 0;
            const sample = t.damage.wounds[Math.floor(Math.random() * t.damage.wounds.length)];
            const wm = t.woundMeshes.get(sample.id);
            if (wm) {
              wm.mesh.getWorldPosition(tmpJointWorld);
              emitSteam(tmpJointWorld, 1, 0.45, 1.25, 0xf7e7e8);
            }
          }
        }

        const isStaggered = t.damage.poseMode !== 'normal';
        tmpDiff.subVectors(scoutPos, t.pos);
        tmpDiff.y = 0;
        const dist = tmpDiff.length();
        const desiredYaw = Math.atan2(-tmpDiff.x, -tmpDiff.z);
        let yDiff = ((desiredYaw - t.yaw + Math.PI) % (Math.PI * 2));
        if (yDiff < 0) yDiff += Math.PI * 2;
        yDiff -= Math.PI;
        t.yaw += yDiff * (1 - Math.exp(-(isStaggered ? 0.35 : 1.4) * dt));

        const walking = !isStaggered && dist > t.standoffDist && activePreset !== 'titan' && t.skillTimer <= 0;
        if (walking) {
          tmpDiff.normalize();
          t.pos.addScaledVector(tmpDiff, t.moveSpeed * 0.55 * dt);
          t.bobTime += dt * (t.rig.variant === 2 ? 5.6 : 2.3);
        } else {
          t.bobTime += dt * (isStaggered ? 2.4 : t.rig.variant === 2 ? 2.8 : 1.75);
        }

        t.rig.root.position.copy(t.pos);
        t.rig.root.rotation.y = t.yaw;
        if (tIdx === 0 && importedTitan) {
          importedTitan.object.position.copy(t.pos);
          importedTitan.object.rotation.y = t.yaw;
          importedTitan.mixer.update(rawDt);
        } else {
          if (t.nineTitanId === 'founding') {
            updateFoundingColossusIdle(t.rig, t.bobTime);
          } else if (t.nineTitanId === 'cart') {
            const cartMoving = !isStaggered && (walking || (activePreset === 'titan' && tIdx === 0 && cartRunMode));
            if (cartMoving && !walking) {
              t.bobTime += dt * 3.8;
            }
            updateCartQuadrupedAnimation(t.rig, t.bobTime, cartMoving, dt);
          } else {
            updateTitanAnimation(t.rig, t.bobTime, walking, dt, t.damage.poseMode, t.damage.hitFlashTimer, getTitanDeathProgress(t.damage));
          }
          if (tIdx === 0 && titanComboState.activeStep !== 0) {
            const cTick = updateTitanComboState(titanComboState, dt);
            if (cTick.startedStep !== 0) {
              setToast(TITAN_ATTACK_META[cTick.startedStep].labelTr);
            }
            if (cTick.impactJustHit !== 0) {
              const meta = TITAN_ATTACK_META[cTick.impactJustHit];
              const fDir = new THREE.Vector3(-Math.sin(t.yaw), 0, -Math.cos(t.yaw));
              const hitPt = new THREE.Vector3(t.pos.x + fDir.x * 8.5, 0.35, t.pos.z + fDir.z * 8.5);
              emitShockwave(hitPt, meta.vfxColorHex, cTick.impactJustHit === 3 ? 22 : 14, 0.72, 0.25);
              emitSteam(hitPt, cTick.impactJustHit === 3 ? 16 : 9, 4.5, 3.6, 0xeadfd2, 3.4, 3.4);
              emitSparks(new THREE.Vector3(hitPt.x, 1.5, hitPt.z), 12, meta.vfxColorHex, 14);
              camTrauma = Math.min(1, camTrauma + (cTick.impactJustHit === 3 ? 0.85 : 0.45));
            }
            if (cTick.activeStep !== 0) {
              updateTitanComboPose(t.rig, cTick.activeStep, cTick.progress);
            }
          }
          if (t.skillTimer > 0 && t.nineTitanId) {
            t.skillTimer = Math.max(0, t.skillTimer - dt);
            const prog = 1 - t.skillTimer / Math.max(0.01, t.skillDuration);
            updateNineTitanSignaturePose(t.rig, t.nineTitanId, prog);
          }
        }
      }

      // Update the 10 Wall Titans (Sur Devi) commanded by the Founding Titan
      if (wallTitansSummoned) {
        if (wallCommand === 'advance') {
          wallAdvanceElapsed += dt;
        }
        const hero = titans[0];
        const enemyCandidates = titans.slice(1).map((et, idx) => ({
          id: idx + 1,
          x: et.pos.x,
          z: et.pos.z,
          alive: et.alive && et.damage.poseMode !== 'dying',
        }));
        const enemyTarget = pickWallTitanEnemyTarget(
          { x: hero.pos.x, z: hero.pos.z },
          hero.yaw,
          enemyCandidates,
          { x: scoutPos.x, z: scoutPos.z }
        );
        wallTargetEnemyId = wallCommand === 'attack' ? enemyTarget.enemyId : null;
        let attackersInRange = 0;

        for (let i = 0; i < wallTitans.length; i++) {
          const wt = wallTitans[i];
          if (!wt.active) continue;
          if (wt.riseProgress < 1) {
            wt.riseProgress = Math.min(1, wt.riseProgress + dt * 0.95);
            const ease = 1 - Math.pow(1 - wt.riseProgress, 3);
            wt.rig.root.position.y = -wt.rig.heightM * 0.55 * (1 - ease);
          } else {
            wt.rig.root.position.y = 0;
          }

          const target = getWallTitanTarget({
            index: i,
            total: WALL_TITAN_COUNT,
            foundingPos: { x: hero.pos.x, z: hero.pos.z },
            foundingYaw: hero.yaw,
            command: wallCommand,
            currentPos: { x: wt.pos.x, z: wt.pos.z },
            targetPos: { x: enemyTarget.x, z: enemyTarget.z },
            advanceElapsedSec: wallAdvanceElapsed,
            lineSpacing: 7.4,
            frontOffset: 17.0,
          });

          if (target.shouldMove) {
            tmpWallGoal.set(target.x - wt.pos.x, 0, target.z - wt.pos.z);
            const d = tmpWallGoal.length();
            if (d > 0.15) {
              tmpWallGoal.normalize();
              const step = Math.min(d, 5.2 * target.moveSpeedMult * dt);
              wt.pos.addScaledVector(tmpWallGoal, step);
            }
          }

          let yawDelta = ((target.yaw - wt.yaw + Math.PI) % (Math.PI * 2));
          if (yawDelta < 0) yawDelta += Math.PI * 2;
          yawDelta -= Math.PI;
          wt.yaw += yawDelta * (1 - Math.exp(-3.4 * dt));

          wt.bobTime += dt * (target.shouldMove ? 3.2 : 1.5);
          wt.rig.root.position.x = wt.pos.x;
          wt.rig.root.position.z = wt.pos.z;
          wt.rig.root.rotation.y = wt.yaw;
          updateTitanAnimation(wt.rig, wt.bobTime, target.shouldMove, dt, 'normal', 0, 0);

          if (target.shouldAttack || (wallCommand === 'attack' && titanComboState.activeStep !== 0)) {
            if (target.shouldAttack) attackersInRange += 1;
            wt.attackPhase += dt * 1.25;
            const p = wt.attackPhase % 1;
            const stepIdx = ((i % 3) + 1) as 1 | 2 | 3;
            updateTitanComboPose(wt.rig, titanComboState.activeStep !== 0 ? titanComboState.activeStep : stepIdx, p);
          }
        }

        // Apply real stagger/damage/VFX when Wall Titans swarm an enemy Titan in front
        if (wallCommand === 'attack' && enemyTarget.enemyId !== null && attackersInRange > 0) {
          wallAttackHitCooldown -= dt;
          if (wallAttackHitCooldown <= 0) {
            wallAttackHitCooldown = 0.72;
            const targetIdx = enemyTarget.enemyId;
            const et = titans[targetIdx];
            if (et && et.alive && et.damage.poseMode !== 'dying') {
              const hitCount = (enemyHitCounts.get(targetIdx) ?? 0) + 1;
              enemyHitCounts.set(targetIdx, hitCount);
              const zone: TitanJointZone =
                hitCount === 1 ? 'l_knee' : hitCount === 2 ? 'r_knee' : hitCount === 3 ? 'l_elbow' : 'nape';
              getTitanJointPivot(et.rig, zone).getWorldPosition(tmpJointWorld);
              strikeTitanJoint(targetIdx, zone, tmpJointWorld, hitCount % 2 === 0 ? 24 : -24);
              emitShockwave(new THREE.Vector3(et.pos.x, 0.4, et.pos.z), 0xff8566, 13, 0.65, 0.2);
              emitSteam(tmpJointWorld, 6, 2.2, 2.4, 0xf7e4dc, 2.2, 2.0);
            }
          }
        }
      }

      // Update GLSL Titan Transformation Lightning Pillar
      if (lightningTimer > 0) {
        lightningTimer = Math.max(0, lightningTimer - rawDt);
        const f = lightningTimer / LIGHTNING_DURATION;
        lightningMat.uniforms.uTime.value += rawDt * 2.4;
        lightningMat.uniforms.uIntensity.value = f * f;
        lightningPillar.scale.set(0.75 + (1 - f) * 0.9, 1, 0.75 + (1 - f) * 0.9);
        lightningLight.intensity = f * 12;
        if (lightningTimer <= 0) {
          lightningPillar.visible = false;
          lightningLight.intensity = 0;
        }
      }

      // Update Thunder Spears
      for (const sp of thunderSpears) {
        if (!sp.active) continue;
        sp.life += dt;
        if (sp.phase === 'flying') {
          sp.pos.addScaledVector(sp.vel, dt);
          sp.mesh.position.copy(sp.pos);
          if (Math.random() < 0.65) {
            emitSteam(sp.pos, 1, 0.25, 0.75, 0xffe0b2, 0.5, 1.8);
          }
          let hit = false;
          const t = titans[sp.targetTitanIdx];
          if (t && t.alive && t.damage.poseMode !== 'dying') {
            t.rig.chest.getWorldPosition(tmpJointWorld);
            if (sp.pos.distanceTo(tmpJointWorld) < Math.max(2.6, t.rig.heightM * 0.24)) {
              hit = true;
              sp.pos.copy(tmpJointWorld);
              sp.mesh.position.copy(sp.pos);
            }
          }
          if (hit || sp.pos.y < 0.4 || sp.life > 1.35) {
            sp.phase = 'fused';
            sp.fuseTimer = 0.55;
            emitSparks(sp.pos, 8, 0xffd166, 8);
          }
        } else {
          sp.fuseTimer -= dt;
          if (Math.random() < 0.7) emitSparks(sp.pos, 2, 0xffb347, 7);
          if (sp.fuseTimer <= 0) {
            sp.active = false;
            sp.mesh.visible = false;
            camTrauma = Math.min(1, camTrauma + 0.88);
            emitShockwave(sp.pos, 0xffa64d, 16, 0.72, Math.max(0.4, sp.pos.y));
            emitShockwave(sp.pos, 0xfff5d6, 9, 0.48, Math.max(0.5, sp.pos.y));
            emitSteam(sp.pos, 18, 4.2, 4.2, 0xffe4cc, 3.8, 3.6);
            emitSparks(sp.pos, 20, 0xffd166, 16);
            const t = titans[sp.targetTitanIdx];
            if (t && t.alive && t.damage.poseMode !== 'dying') {
              strikeTitanJoint(sp.targetTitanIdx, 'l_knee', sp.pos, -24);
              setToast('Yıldırım Mızrağı patladı!');
            }
          }
        }
      }

      // Update Beast boulders & Cart artillery shells
      for (const pr of skillProjectiles) {
        if (!pr.active) continue;
        pr.life += dt;
        pr.vel.y -= 16 * dt;
        pr.pos.addScaledVector(pr.vel, dt);
        pr.mesh.position.copy(pr.pos);
        pr.mesh.rotation.x += dt * 4;
        pr.mesh.rotation.z += dt * 3;
        if (pr.pos.y <= 0.5 || pr.life >= pr.maxLife) {
          pr.active = false;
          pr.mesh.visible = false;
          emitShockwave(pr.pos, pr.kind === 'boulder' ? 0xd9c2a3 : 0xff8c42, pr.kind === 'boulder' ? 7 : 10, 0.55, 0.2);
          emitSteam(pr.pos, 8, 2.2, 2.6, pr.kind === 'boulder' ? 0xd8cec0 : 0xffcca3, 2.4, 2.8);
          if (pr.kind === 'shell') emitSparks(pr.pos, 10, 0xffb347, 13);
        }
      }

      // Update Warhammer / Female crystal spikes rising smoothly out of ground
      for (const sk of crystalSpikes) {
        if (!sk.active) continue;
        sk.life += dt;
        if (sk.life < 0) continue;
        if (sk.life >= sk.maxLife) {
          sk.active = false;
          sk.mesh.visible = false;
          continue;
        }
        const rise = Math.min(1, sk.life / 0.24);
        const shrink = sk.life > sk.maxLife - 0.8 ? (sk.maxLife - sk.life) / 0.8 : 1;
        sk.mesh.scale.y = Math.max(0.01, sk.targetHeightScale * rise * rise * shrink);
      }

      // Update shockwave rings
      for (const r of shockwaves) {
        if (!r.active) continue;
        r.life += dt;
        if (r.life >= r.maxLife) {
          r.active = false;
          r.mesh.visible = false;
          continue;
        }
        const frac = r.life / r.maxLife;
        const ease = 1 - Math.pow(1 - frac, 3);
        r.mesh.scale.setScalar(0.6 + ease * r.maxScale);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - frac) * 0.9;
      }

      // Update volumetric steam sprites
      for (const p of steamPuffs) {
        if (!p.active) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          p.sprite.visible = false;
          continue;
        }
        p.sprite.position.addScaledVector(p.vel, dt);
        const frac = p.life / p.maxLife;
        const grow = p.sprite.scale.x + dt * p.growRate;
        p.sprite.scale.set(grow, grow, 1);
        const sm = p.sprite.material as THREE.SpriteMaterial;
        sm.opacity = Math.sin(Math.min(1, frac * 3.5) * Math.PI * 0.5) * (1 - frac) * 0.68;
        sm.rotation += dt * 0.35;
      }

      // Update metallic sparks
      for (const sp of sparks) {
        if (!sp.active) continue;
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          sp.active = false;
          sp.sprite.visible = false;
          continue;
        }
        sp.vel.y -= 18 * dt;
        sp.sprite.position.addScaledVector(sp.vel, dt);
        const frac = sp.life / sp.maxLife;
        (sp.sprite.material as THREE.SpriteMaterial).opacity = (1 - frac) * 0.96;
      }

      // Update high-pressure arterial blood burst droplets
      for (const d of bloodDrops) {
        if (!d.active) continue;
        d.life += dt;
        if (d.life >= d.maxLife) {
          d.active = false;
          d.mesh.visible = false;
          continue;
        }
        d.vel.y -= 29.0 * dt;
        d.mesh.position.addScaledVector(d.vel, dt);
        if (d.mesh.position.y <= 0.06) {
          if (!d.splatted) {
            d.splatted = true;
            if (Math.random() < 0.35) spawnBloodPuddle(d.mesh.position.x, d.mesh.position.z, 0.62 + Math.random() * 0.48);
          }
          d.active = false;
          d.mesh.visible = false;
          continue;
        }
        const frac = d.life / d.maxLife;
        (d.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - frac * 0.85) * 0.96;
        d.mesh.lookAt(
          d.mesh.position.x + d.vel.x,
          d.mesh.position.y + d.vel.y,
          d.mesh.position.z + d.vel.z
        );
      }

      // Update ground blood splatters (slowly evaporate)
      for (const pd of bloodPuddles) {
        if (!pd.active) continue;
        pd.life += dt;
        if (pd.life >= pd.maxLife) {
          pd.active = false;
          pd.mesh.visible = false;
          continue;
        }
        const frac = pd.life / pd.maxLife;
        (pd.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - frac) * 0.88);
      }

      // Camera target & smooth transitions
      if (activePreset === 'titan') {
        const focus = titans[0].alive ? titans[0] : getNearestAliveTitan()?.entity;
        if (focus) {
          if (
            focus === titans[0] &&
            importedTitan &&
            importedTitan.object.visible &&
            activeAutoRig &&
            activeAutoRigTarget === 'titan'
          ) {
            camTargetGoal.set(focus.pos.x, focus.pos.y + activeAutoRig.targetHeightM * 0.52, focus.pos.z);
          } else if (focus.nineTitanId === 'founding') {
            camTargetGoal.set(focus.pos.x, 25.0, focus.pos.z + 2.0);
          } else {
            focus.rig.torso.getWorldPosition(tmpHeadPos);
            const yOff =
              focus.nineTitanId === 'cart'
                ? 0.25
                : focus.nineTitanId === 'warhammer'
                  ? -0.8
                  : focus.damage.poseMode === 'normal'
                    ? 1.1 * (focus.rig.heightM / 15)
                    : -1.5 * (focus.rig.heightM / 15);
            camTargetGoal.copy(tmpHeadPos).add(new THREE.Vector3(0, yOff, 0));
          }
          if (transitionActive) {
            targetCamYaw =
              focus.yaw +
              Math.PI +
              (focus.nineTitanId === 'founding'
                ? 0.02
                : focus.nineTitanId === 'cart'
                  ? 1.08
                  : focus.nineTitanId === 'warhammer'
                    ? -0.62
                    : focus.damage.poseMode !== 'normal'
                      ? 0.44
                      : 0.36);
          }
        }
      } else if (activePreset === 'face') {
        scout.head.getWorldPosition(tmpHeadPos);
        camTargetGoal.copy(tmpHeadPos).add(new THREE.Vector3(0, 0.125, 0));
      } else if (activePreset === 'closeup') {
        camTargetGoal.set(scoutPos.x, scoutPos.y + 1.02, scoutPos.z);
      } else {
        camTargetGoal.set(scoutPos.x, scoutPos.y + 1.62, scoutPos.z);
      }

      camTargetCur.lerp(camTargetGoal, 1 - Math.exp(-8 * dt));
      if (transitionActive) {
        const k = 1 - Math.exp(-6 * dt);
        let dyaw = ((targetCamYaw - camYaw + Math.PI) % (Math.PI * 2));
        if (dyaw < 0) dyaw += Math.PI * 2;
        dyaw -= Math.PI;
        camYaw += dyaw * k;
        camPitch = THREE.MathUtils.lerp(camPitch, targetCamPitch, k);
        camDist = THREE.MathUtils.lerp(camDist, targetCamDist, k);
      }

      const cosP = Math.cos(camPitch);
      const shakeAmt = camTrauma * camTrauma * 0.32;
      tmpCamPos.set(
        camTargetCur.x + Math.sin(camYaw) * cosP * camDist + (Math.random() - 0.5) * shakeAmt,
        Math.max(0.45, camTargetCur.y - Math.sin(camPitch) * camDist) + (Math.random() - 0.5) * shakeAmt,
        camTargetCur.z + Math.cos(camYaw) * cosP * camDist + (Math.random() - 0.5) * shakeAmt
      );
      camera.position.copy(tmpCamPos);
      camera.lookAt(camTargetCur);

      renderer.render(scene, camera);

      hudEmitTimer += rawDt;
      if (hudEmitTimer >= 0.06 || comboTick.startedStep !== null || comboTick.finishedStep !== 0) {
        hudEmitTimer = 0;
        const activeComboStep: ComboStep =
          comboState.activeStep !== 0 ? comboState.activeStep : comboState.windowTimer > 0 ? comboState.lastCompletedStep : 0;
        setHud({
          state: animState,
          speed: horizSpeed,
          gas,
          bladesDrawn,
          kills,
          grappleActive: Boolean(grappleL || grappleR),
          comboStep: activeComboStep,
          comboLabel: comboState.activeStep !== 0 ? COMBO_HITS[comboState.activeStep].labelTr : null,
          activeWounds,
          staggeredTitans,
          dyingTitans,
          kasirgaCharge: kasirgaHeld ? kasirgaOverdrive.charge : 0,
          kasirgaRpm: kasirgaHeld ? Math.round(kasirgaOverdrive.rpmDegSec) : 0,
          activeNineTitan,
          wallTitanCount: wallTitansSummoned ? WALL_TITAN_COUNT : 0,
          wallCommand,
          wallTargetEnemy: wallTargetEnemyId,
          cartRunning: cartRunMode,
          titanComboStep: titanComboState.activeStep,
          lightningActive: lightningTimer > 0,
          toast: toastText,
        });
      }

      afterDraw(tick);
    };

    // Kick off first render immediately
    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timeoutId);
      ro.disconnect();
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      actionsRef.current = null;
      disposeObjectTree(scene);
      groundTex.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const gasPct = Math.round(hud.gas);
  const activeSpec = getNineTitanSpec(hud.activeNineTitan);

  return (
    <section id="test" className="pt-4 pb-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-3">
          <div>
            <p className="text-xs font-medium tracking-wide text-[#4CC093]">
              Tarayıcıda Canlı 3D Test · 9 Ana Titan · Rig .glb Dışa/İçe Aktarım
            </p>
            <h1 className="mt-0.5 text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F7FA]">
              Shingeki: Kanatlar — Canlı Arena
            </h1>
          </div>
          <p className="text-xs text-[#96A7B8]">
            F ve Space basılı tut · T Yıldırım Mızrağı · K Ölme Animasyonu · 9 Titan
          </p>
        </div>

        <div
          data-testid="live-arena"
          data-state={hud.state}
          data-combo={hud.comboStep}
          data-blades={hud.bladesDrawn ? 'drawn' : 'sheathed'}
          data-triangles={triangleCount}
          data-wounds={hud.activeWounds}
          data-staggered={hud.staggeredTitans}
          data-dying-titans={hud.dyingTitans}
          data-nine-titan={hud.activeNineTitan}
          data-wall-titans={hud.wallTitanCount}
          data-wall-command={hud.wallCommand}
          data-wall-target-enemy={hud.wallTargetEnemy ?? ''}
          data-cart-running={hud.cartRunning ? '1' : '0'}
          data-titan-combo={hud.titanComboStep}
          data-select-open={titanSelectOpen ? '1' : '0'}
          data-kasirga-charge={hud.kasirgaCharge.toFixed(2)}
          data-lightning-active={hud.lightningActive ? '1' : '0'}
          className="relative rounded-xl overflow-hidden border border-[#242E38] bg-[#9eb1bf] h-[500px] sm:h-[520px] lg:h-[calc(100vh-158px)] lg:min-h-[480px] lg:max-h-[620px] select-none"
        >
          {/* Isolated WebGL mount */}
          <div ref={mountRef} className="w-full h-full" aria-label="Etkileşimli 3D AoT test arenası" />

          {/* Minimal top-left HUD matching Godot hud.gd (NO backdrop-blur over WebGL) */}
          <div className="pointer-events-none absolute top-3.5 left-3.5 rounded-lg bg-[#0E1216]/85 border border-[#25303B] px-3.5 py-2.5 text-[12px] leading-snug text-[#EAF0F5] min-w-[215px]">
            <div className="flex items-center justify-between gap-4">
              <span className="text-[#9CB0C4]">Durum:</span>
              <span className="font-mono font-semibold text-[#F6FAFD]">{STATE_LABELS[hud.state]}</span>
            </div>
            <div className="flex items-center justify-between gap-4 mt-0.5">
              <span className="text-[#9CB0C4]">Aktif Titan:</span>
              <span className="font-semibold text-[#FFE082]">{activeSpec.nameTr}</span>
            </div>
            {hud.wallTitanCount > 0 && (
              <div className="flex items-center justify-between gap-4 mt-0.5">
                <span className="text-[#9CB0C4]">Sur Devleri:</span>
                <span className="font-mono font-semibold text-[#9EF9FF] tabular-nums">
                  {hud.wallTitanCount} · {WALL_TITAN_COMMANDS.find((c) => c.id === hud.wallCommand)?.labelTr}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between gap-4 mt-0.5">
              <span className="text-[#9CB0C4]">Hız:</span>
              <span className="font-mono tabular-nums">{hud.speed.toFixed(1)} m/s</span>
            </div>
            <div className="flex items-center justify-between gap-4 mt-0.5">
              <span className="text-[#9CB0C4]">Bıçaklar:</span>
              <span
                className={
                  hud.bladesDrawn
                    ? 'font-mono font-semibold text-[#7CE5BA]'
                    : 'font-mono font-semibold text-[#F0C878]'
                }
              >
                {hud.bladesDrawn ? 'ÇEKİLİ (X)' : 'KINDA (X)'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 mt-0.5">
              <span className="text-[#9CB0C4]">Kesilen Titan:</span>
              <span className="font-mono tabular-nums font-semibold">{hud.kills}</span>
            </div>
            {hud.kasirgaCharge > 0 && (
              <div className="mt-1.5 pt-1 border-t border-[#26323E]">
                <div className="flex items-center justify-between text-[11px] text-[#FFD166] font-mono">
                  <span>KASIRGA (F)</span>
                  <span>{hud.kasirgaRpm}°/sn</span>
                </div>
                <div className="mt-0.5 h-1.5 w-full rounded-full bg-[#24303B] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#FFD166]"
                    style={{ width: `${Math.round(hud.kasirgaCharge * 100)}%` }}
                  />
                </div>
              </div>
            )}
            <div className="mt-2">
              <div className="flex items-center justify-between text-[11px] text-[#9CB0C4] mb-1">
                <span>Gaz Basıncı</span>
                <span className="tabular-nums">{gasPct}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#24303B] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#3CA87F] transition-all duration-100"
                  style={{ width: `${gasPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Transient top-right action feedback toast */}
          {hud.toast && (
            <div
              role="status"
              className="pointer-events-none absolute top-3.5 right-3.5 rounded-lg bg-[#0E1216]/90 border border-[#3CA87F]/60 px-3.5 py-2 text-xs font-medium text-[#DFF7ED]"
            >
              {hud.toast}
            </div>
          )}

          {/* Compact Founding Titan Wall Command & 3-Hit Attack Combo strip (zero backdrop-blur) */}
          {dockOpen && (hud.activeNineTitan === 'founding' || preset === 'titan') && (
            <div className="absolute bottom-[92px] left-1/2 -translate-x-1/2 flex flex-nowrap items-center gap-1.5 rounded-xl bg-[#0D131A]/94 border border-[#2C3F4D] px-2.5 py-1.5 max-w-[97%] overflow-x-auto z-20">
              {hud.activeNineTitan === 'founding' && (
                <>
                  <button
                    type="button"
                    onClick={() => actionsRef.current?.summonWallTitans()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#18333B] hover:bg-[#1E424C] border border-[#54DCEB]/50 text-[#9EF9FF] text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>10 Sur Devi ({hud.wallTitanCount})</span>
                  </button>

                  {WALL_TITAN_COMMANDS.map((cmd) => {
                    const active = hud.wallCommand === cmd.id;
                    return (
                      <button
                        key={cmd.id}
                        type="button"
                        onClick={() => actionsRef.current?.setWallCommand(cmd.id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                          active
                            ? cmd.id === 'attack'
                              ? 'bg-[#C93B47] text-white border-[#F0737E]'
                              : 'bg-[#4CC093] text-[#08120D] border-[#7CE5BA]'
                            : 'bg-[#17212B] hover:bg-[#22303F] text-[#D8E5F0] border-[#2C3B49]'
                        }`}
                      >
                        {cmd.hotkey} {cmd.labelTr}
                      </button>
                    );
                  })}

                  <span className="h-4 w-px bg-[#2D3D4A] mx-0.5 shrink-0" aria-hidden="true" />
                </>
              )}

              {hud.activeNineTitan === 'cart' && (
                <button
                  type="button"
                  onClick={() => actionsRef.current?.toggleCartRun()}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                    hud.cartRunning
                      ? 'bg-[#4CC093] text-[#08120D] border-[#7CE5BA]'
                      : 'bg-[#1D2631] hover:bg-[#273342] text-[#E6EEF5] border-[#334252]'
                  }`}
                >
                  {hud.cartRunning ? '4 Ayak: Koşuyor' : '4 Ayak: Durdu'}
                </button>
              )}

              <button
                type="button"
                onClick={() => actionsRef.current?.triggerTitanSkill()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#C8842B] hover:bg-[#DF9638] text-[#110C05] text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Güç</span>
              </button>

              <button
                type="button"
                onClick={() => actionsRef.current?.triggerTitanLightning()}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#2A3A4A] hover:bg-[#364B5E] text-[#FFE082] text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Yıldırım</span>
              </button>

              <span className="h-4 w-px bg-[#2D3D4A] mx-0.5 shrink-0" aria-hidden="true" />

              {([1, 2, 3] as const).map((step) => (
                <button
                  key={step}
                  type="button"
                  onClick={() => actionsRef.current?.triggerTitanAttack(step)}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                    hud.titanComboStep === step
                      ? 'bg-[#FFE082] text-[#141008] border-[#FFE082]'
                      : 'bg-[#1D2631] hover:bg-[#273342] text-[#E6EEF5] border-[#334252]'
                  }`}
                >
                  Vuruş {step}
                </button>
              ))}

              <button
                type="button"
                onClick={() => actionsRef.current?.triggerTitanFullCombo()}
                className="px-2.5 py-1 rounded-md bg-[#3D2818] hover:bg-[#523520] border border-[#E69D45]/55 text-[#FFD89C] text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Titan Kombo (V)
              </button>
            </div>
          )}

          {/* Sleek single-row collapsible bottom control dock */}
          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 max-w-[98%] z-10">
            <button
              type="button"
              onClick={() => setDockOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0E1216]/88 border border-[#2B3744] text-[11px] font-medium text-[#CFD9E3] hover:text-white hover:border-[#4CC093]/60 whitespace-nowrap cursor-pointer"
            >
              {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
              <span>{dockOpen ? 'Kontrolleri Gizle' : 'Kontrolleri Göster'}</span>
            </button>

            {dockOpen && (
              <div className="flex flex-nowrap items-center gap-1.5 rounded-xl bg-[#0E1216]/92 border border-[#2B3744] px-2 py-1.5 overflow-x-auto max-w-full">
                <button
                  type="button"
                  onClick={() => actionsRef.current?.toggleBlades()}
                  className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    hud.bladesDrawn
                      ? 'bg-[#3CA87F] text-[#0B120F]'
                      : 'bg-[#222E39] text-[#F0C878] hover:bg-[#2C3B49]'
                  }`}
                >
                  <Swords className="w-3.5 h-3.5" />
                  <span>X Bıçak</span>
                </button>

                <button
                  type="button"
                  onPointerDown={() => actionsRef.current?.setSpaceHeld(true)}
                  onPointerUp={() => actionsRef.current?.setSpaceHeld(false)}
                  onPointerLeave={() => actionsRef.current?.setSpaceHeld(false)}
                  className="px-2 py-1.5 rounded-md bg-[#1B242E] hover:bg-[#273442] text-[11px] font-medium text-[#DCE5EE] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Space Uç
                </button>

                <button
                  type="button"
                  onClick={() => actionsRef.current?.comboAttack()}
                  className="px-2 py-1.5 rounded-md bg-[#22343D] text-[#B8F0D8] hover:bg-[#2B434F] border border-[#3CA87F]/40 text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Kombo
                </button>

                <button
                  type="button"
                  onPointerDown={() => actionsRef.current?.setKasirgaHeld(true)}
                  onPointerUp={() => actionsRef.current?.setKasirgaHeld(false)}
                  onPointerLeave={() => actionsRef.current?.setKasirgaHeld(false)}
                  className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    hud.kasirgaCharge > 0
                      ? 'bg-[#FFD166] text-[#141008]'
                      : 'bg-[#2A2416] text-[#FFD882] hover:bg-[#3A311E] border border-[#E09B3D]/40'
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  <span>F Kasırga</span>
                </button>

                <button
                  type="button"
                  onClick={() => actionsRef.current?.launchThunderSpear()}
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md bg-[#332316] hover:bg-[#46301E] border border-[#F09A43]/45 text-[11px] font-semibold text-[#FFD8A8] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Crosshair className="w-3 h-3" />
                  <span>T Mızrak</span>
                </button>

                <button
                  type="button"
                  onClick={() => actionsRef.current?.cutLegJoint()}
                  className="px-2 py-1.5 rounded-md bg-[#3D161A] hover:bg-[#571D23] border border-[#C93B47]/50 text-[11px] font-semibold text-[#FFD6DA] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  L Bacak
                </button>

                <button
                  type="button"
                  onClick={() => actionsRef.current?.killNearestTitan()}
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md bg-[#4A1419] hover:bg-[#641B22] border border-[#E04D5B]/55 text-[11px] font-semibold text-[#FFE0E3] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Skull className="w-3 h-3" />
                  <span>K Öldür</span>
                </button>

                <span className="h-4 w-px bg-[#2D3946] mx-0.5 shrink-0" aria-hidden="true" />

                <button
                  type="button"
                  onClick={() => setTitanSelectOpen(true)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer border ${
                    titanSelectOpen
                      ? 'bg-[#FFE082] text-[#141008] border-[#FFE082]'
                      : 'bg-[#262018] text-[#FFE082] border-[#B8903D]/55 hover:bg-[#332B20]'
                  }`}
                >
                  <Flame className="w-3 h-3" aria-hidden="true" />
                  <span>Dev Seçimi</span>
                </button>

                <button
                  type="button"
                  onClick={() => setRigModalOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#1D2B38] hover:bg-[#273A4B] border border-[#4D7FA8]/50 text-[11px] font-semibold text-[#CFE8FF] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Wrench className="w-3 h-3" />
                  <span>Rig / Anim</span>
                </button>

                <span className="h-4 w-px bg-[#2D3946] mx-0.5 shrink-0" aria-hidden="true" />

                {(
                  [
                    ['play', 'Oyun'],
                    ['face', 'Eren'],
                    ['closeup', 'Bıçak'],
                    ['titan', 'Titan'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => actionsRef.current?.setPreset(id)}
                    className={`px-2 py-1.5 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      preset === id
                        ? 'bg-[#4CC093]/22 text-[#7CE5BA] border border-[#4CC093]/55'
                        : 'bg-[#1B242E] hover:bg-[#273442] text-[#B8C7D6]'
                    }`}
                  >
                    {label}
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => actionsRef.current?.reset()}
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md bg-[#1B242E] hover:bg-[#273442] text-[11px] text-[#B8C7D6] whitespace-nowrap shrink-0 cursor-pointer"
                  title="Sıfırla (R)"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Compact inline hint & download strip below the arena */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#8CA0B4]">
          <p>
            <strong className="text-[#D4DEE8]">M</strong> Dev Seçimi ·{' '}
            <strong className="text-[#D4DEE8]">1–4</strong> Sur Devi (Saldır / Dur / İleri / Sıralan) ·{' '}
            <strong className="text-[#D4DEE8]">V</strong> Titan 3&apos;lü Kombo ·{' '}
            <strong className="text-[#D4DEE8]">WASD</strong> yürü ·{' '}
            <strong className="text-[#D4DEE8]">F</strong> kasırga ·{' '}
            <strong className="text-[#D4DEE8]">T</strong> yıldırım mızrağı
          </p>
          <button
            type="button"
            onClick={onDownloadZip}
            className="inline-flex items-center gap-1.5 text-[#4CC093] hover:text-[#7CE5BA] font-medium cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Son Godot 4.8 ZIP&apos;ini İndir</span>
          </button>
        </div>
      </div>

      <TitanSelectModal
        open={titanSelectOpen}
        activeTitanId={hud.activeNineTitan}
        onClose={() => setTitanSelectOpen(false)}
        onSelectTitan={(id) => actionsRef.current?.selectNineTitan(id)}
      />

      <RigModal
        open={rigModalOpen}
        activeNineTitan={hud.activeNineTitan}
        importedScout={importedScoutInfo}
        importedTitan={importedTitanInfo}
        autoRigInfo={autoRigInfo}
        busyLabel={rigBusy}
        onClose={() => setRigModalOpen(false)}
        onAutoRig={async (req) => {
          if (actionsRef.current) await actionsRef.current.autoRig(req);
        }}
        onExportAutoRigged={async () => {
          if (actionsRef.current) await actionsRef.current.exportAutoRigged();
        }}
        onToggleAutoRigBones={(show) => actionsRef.current?.toggleAutoRigBones(show)}
        onExportRig={async (t) => {
          if (actionsRef.current) await actionsRef.current.exportRig(t);
        }}
        onImportRig={async (t, file) => {
          if (actionsRef.current) await actionsRef.current.importRig(t, file);
        }}
        onSelectClip={(t, cn) => actionsRef.current?.selectClip(t, cn)}
        onClearImported={(t) => actionsRef.current?.clearImported(t)}
      />
    </section>
  );
}
