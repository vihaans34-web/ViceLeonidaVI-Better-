import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ViceAudioEngine } from './audio';
import {
  CharacterRig,
  VehicleRig,
  animateCharacterRig,
  createCharacterMesh,
  createVehicleMesh,
  setRigWeapon,
} from './models';
import { ProceduralTextures, createProceduralTextures } from './textures';
import {
  CameraMode,
  CharacterId,
  ChatMessage,
  HudSnapshot,
  MinimapBlip,
  MissionId,
  MissionState,
  RadioStation,
  TimeOfDay,
  VehicleKind,
  WEAPONS,
  WeaponId,
  WorldId,
} from './types';
import { CityWorld, KnockableProp, buildViceWorld } from './world';

// Module-scoped reusable math helpers (Zero GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();

interface VehicleEntity {
  id: number;
  kind: VehicleKind;
  name: string;
  rig: VehicleRig;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  heading: number;
  steerAngle: number;
  speed: number;
  maxSpeed: number;
  accel: number;
  health: number;
  maxHealth: number;
  baseColor: number;
  smokeTimer: number;
  critWarned: boolean;
  occupiedBy: 'none' | 'player' | 'npc' | 'police';
  aiNodeIdx: number;
  aiTargetNodeIdx: number;
  aiStuckTimer: number;
  onRamp: boolean;
  airTime: number;
  wasAirborne: boolean;
  sirenOn: boolean;
  pitch: number;
  roll: number;
}

interface PedEntity {
  id: number;
  rig: CharacterRig;
  isPolice: boolean;
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  baseSpeed: number;
  health: number;
  alive: boolean;
  respawnTimer: number;
  fleeing: boolean;
  cowerTimer: number;
  idleTimer: number;
  walkPhase: number;
  dirTimer: number;
  shootCooldown: number;
}

interface Tracer {
  line: THREE.Line;
  life: number;
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface SkidMark {
  mesh: THREE.Mesh;
  life: number;
}

interface HunterEntity {
  id: number;
  name: string;
  rig: CharacterRig;
  skiffMesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  health: number;
  alive: boolean;
  respawnTimer: number;
  walkPhase: number;
  state: 'boating' | 'seeking' | 'fleeing_loot';
  carryingLoot: boolean;
  shootCooldown: number;
  chatterTimer: number;
}

const VEHICLE_NAMES: Record<VehicleKind, string[]> = {
  supercar: ['Cheetah GT', 'Infernus VI', 'Turismo Leonida'],
  hypercar: ['Valkyrie Apex X-6'],
  roadster: ['Banshee Drop', 'Coquette Classic'],
  police: ['Vice Interceptor'],
  suv: ['Cavalcade XL', 'Baller Sport'],
  sedan: ['Schafter V8', 'Sentinel XS'],
  boat: ['Squalo Cigarette', 'Tropic Interceptor'],
  plane: ['Dodo Seaplane', 'Velum Prop'],
  jet: ['F-22 Raptor VI', 'P-996 Lazer', 'Viper Strike'],
  airliner: ['Leonida 747 Jetliner', 'Vice Air A380'],
};

const TOD_PRESETS: Record<
  TimeOfDay,
  {
    skyTop: number;
    skyHorizon: number;
    fog: number;
    fogDensity: number;
    sunColor: number;
    sunIntensity: number;
    sunPos: [number, number, number];
    rimColor: number;
    rimIntensity: number;
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    oceanShallow: number;
    oceanDeep: number;
    neonPower: number;
    windowPower: number;
    starStrength: number;
    headlightsOn: boolean;
    bloomStrength: number;
  }
> = {
  sunset: {
    skyTop: 0x0f1c42,
    skyHorizon: 0xf4725c,
    fog: 0x3b2640,
    fogDensity: 0.00092,
    sunColor: 0xffb36b,
    sunIntensity: 2.35,
    sunPos: [175, 48, -95],
    rimColor: 0x38bdf8,
    rimIntensity: 0.62,
    hemiSky: 0xc084fc,
    hemiGround: 0x1e293b,
    hemiIntensity: 0.62,
    oceanShallow: 0x14b8a6,
    oceanDeep: 0x083b66,
    neonPower: 1.35,
    windowPower: 0.45,
    starStrength: 0.35,
    headlightsOn: true,
    bloomStrength: 0.22,
  },
  night: {
    skyTop: 0x030712,
    skyHorizon: 0x0f2147,
    fog: 0x070d1c,
    fogDensity: 0.00108,
    sunColor: 0x93c5fd,
    sunIntensity: 0.85,
    sunPos: [-90, 130, 70],
    rimColor: 0xf43f5e,
    rimIntensity: 0.35,
    hemiSky: 0x1e40af,
    hemiGround: 0x090d16,
    hemiIntensity: 0.44,
    oceanShallow: 0x0d5c63,
    oceanDeep: 0x041b33,
    neonPower: 1.75,
    windowPower: 0.62,
    starStrength: 0.98,
    headlightsOn: true,
    bloomStrength: 0.28,
  },
  dawn: {
    skyTop: 0x1e2952,
    skyHorizon: 0xfb927a,
    fog: 0x4f3d56,
    fogDensity: 0.0009,
    sunColor: 0xfcd34d,
    sunIntensity: 2.1,
    sunPos: [185, 58, 95],
    rimColor: 0x67e8f9,
    rimIntensity: 0.55,
    hemiSky: 0x7dd3fc,
    hemiGround: 0x1e293b,
    hemiIntensity: 0.65,
    oceanShallow: 0x2dd4bf,
    oceanDeep: 0x0b4870,
    neonPower: 0.85,
    windowPower: 0.28,
    starStrength: 0.14,
    headlightsOn: false,
    bloomStrength: 0.18,
  },
  day: {
    skyTop: 0x0e5ca8,
    skyHorizon: 0x8ad4f5,
    fog: 0x7ec4e8,
    fogDensity: 0.00072,
    sunColor: 0xfff8e7,
    sunIntensity: 2.55,
    sunPos: [105, 175, 65],
    rimColor: 0x7dd3fc,
    rimIntensity: 0.58,
    hemiSky: 0xbae6fd,
    hemiGround: 0x334155,
    hemiIntensity: 0.78,
    oceanShallow: 0x14b8a6,
    oceanDeep: 0x035388,
    neonPower: 0.35,
    windowPower: 0.1,
    starStrength: 0.0,
    headlightsOn: false,
    bloomStrength: 0.12,
  },
};

const CinematicLensShader = {
  uniforms: {
    tDiffuse: { value: null },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    varying vec2 vUv;
    void main() {
      vec4 col = texture2D(tDiffuse, vUv);
      vec2 centered = vUv - 0.5;
      float vig = smoothstep(0.85, 0.28, length(centered));
      col.rgb *= mix(0.78, 1.0, vig);
      gl_FragColor = col;
    }
  `,
};

export class ViceEngine {
  private container: HTMLElement;
  private renderer!: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: ProceduralTextures;
  private world!: CityWorld;
  private audio = new ViceAudioEngine();

  private isSoftwareGl = false;
  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private elapsed = 0;

  // Lighting refs for dynamic TimeOfDay
  private sunLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private sunOffset = new THREE.Vector3(175, 48, -95);
  private hemiLight!: THREE.HemisphereLight;
  private muzzleLight!: THREE.PointLight;
  private muzzleLightTimer = 0;
  private fogColor = new THREE.Color();

  // Player state
  private playerRig!: CharacterRig;
  private playerCharacter: CharacterId = 'lucia';
  private playerX = 65.2;
  private playerY = 0.16;
  private playerZ = 60.0;
  private playerVy = 0;
  private playerHeading = Math.PI * 0.94;
  private playerWalkPhase = 0;
  private playerRecoil = 0;
  private aimHoldTimer = 0;
  private health = 100;
  private armor = 50;
  private cash = 1500;
  private totalRespect = 0;
  private stuntsCount = 0;

  // Vehicle / Combat / Wanted state
  private vehicles: VehicleEntity[] = [];
  private peds: PedEntity[] = [];
  private hunters: HunterEntity[] = [];
  private tracers: Tracer[] = [];
  private particles: Particle[] = [];
  private skidMarks: SkidMark[] = [];
  private skidTimer = 0;
  private activeVehicle: VehicleEntity | null = null;
  private currentWeapon: WeaponId = 'pistol';
  private ammo: Record<WeaponId, number> = {
    pistol: WEAPONS.pistol.ammoCapacity,
    smg: WEAPONS.smg.ammoCapacity,
    shotgun: WEAPONS.shotgun.ammoCapacity,
  };
  private lastShotMs = 0;
  private wantedLevel = 0;
  private wantedEscapeTimer = 0;
  private bustProgress = 0;
  private discoveredHypercar = false;
  private discoveredIsland = false;
  private discoveredCayoIsland = false;
  private hypercarHintStage = 0;
  private playTimeSinceStart = 0;
  private supplyCooldown = 0;
  private islandStashCooldown = 0;

  // Treasure Chest & Chat state
  private treasureSpotIdx = 0;
  private treasureOpened = false;
  private treasureOpenProgress = 0;
  private treasureHolder: string | null = null;
  private treasureRespawnTimer = 0;
  private chatMessages: ChatMessage[] = [];
  private cachedChatSnapshot: ChatMessage[] = [];
  private hunterAiTimer = 0;
  private nextChatId = 1;

  // Game flow & settings
  private started = false;
  private paused = false;
  private wasted = false;
  private busted = false;
  private worldId: WorldId = 'vice_leonida';
  private timeOfDay: TimeOfDay = 'sunset';
  private cameraMode: CameraMode = 'chase';
  private radio: RadioStation = 'wave103';
  private muted = false;

  // Camera orbit/chase/shake state
  private camYawOffset = 0;
  private camPitch = 0.24;
  private camShake = 0;
  private isPointerDown = false;
  private dragMoved = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private mouseLockEnabled = false;
  private pointerLocked = false;
  private manualCamTimer = 0;
  private camCurrentPos = new THREE.Vector3(80.2, 3.45, 76.5);
  private camCurrentLook = new THREE.Vector3(69.5, 2.25, 36.0);

  // Input state
  private keys = new Set<string>();
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private virtualDrift = false;
  private virtualShoot = false;

  // Mission / Beacon
  private missionBeacon!: THREE.Group;
  private mission: MissionState = {
    active: false,
    id: null,
    title: '',
    objective: '',
    reward: 0,
    timeLeft: 0,
    progress: 0,
    total: 0,
    targetX: null,
    targetZ: null,
  };
  private missionWaypoints: [number, number][] = [];

  // Toast notifications
  private toast: HudSnapshot['toast'] = null;
  private toastTimer = 0;

  private onHudUpdate: (snap: HudSnapshot) => void;
  private lastHudPush = 0;
  private nextEntityId = 1;

  // Shared geometries
  private particleGeo = new THREE.SphereGeometry(0.24, 6, 6);
  private skidGeo = new THREE.PlaneGeometry(0.32, 1.35);

  constructor(container: HTMLElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.skidGeo.rotateX(-Math.PI / 2);
    this.initScene();
    this.bindEvents();
    this.pushHud(true);
    this.startLoop();
  }

  private initScene(): void {
    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const tod = TOD_PRESETS[this.timeOfDay];
    this.fogColor.setHex(tod.fog);
    this.scene.fog = new THREE.FogExp2(this.fogColor.getHex(), tod.fogDensity);

    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.25, 2600);

    // Procedural Coastal Sunset HDR-like Environment Map (sky + sun + ocean reflections for cars, gold & water)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    const envSky = new THREE.Mesh(
      new THREE.SphereGeometry(20, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: `varying vec3 vPos; void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          varying vec3 vPos;
          void main() {
            vec3 d = normalize(vPos);
            vec3 col = d.y > 0.0
              ? mix(vec3(0.98, 0.56, 0.42), vec3(0.11, 0.22, 0.48), pow(d.y, 0.55))
              : mix(vec3(0.16, 0.28, 0.38), vec3(0.03, 0.08, 0.14), clamp(-d.y, 0.0, 1.0));
            float sun = pow(max(dot(d, normalize(vec3(0.8, 0.25, -0.45))), 0.0), 18.0);
            col += vec3(1.8, 1.15, 0.55) * sun;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      })
    );
    envScene.add(envSky);
    this.scene.environment = pmrem.fromScene(envScene, 0.02).texture;
    this.scene.environmentIntensity = 0.92;
    envSky.geometry.dispose();
    (envSky.material as THREE.Material).dispose();
    pmrem.dispose();

    // 3-Point Coastal Lighting Rig (Hemisphere + Key Sun + Cool Rim Fill)
    this.hemiLight = new THREE.HemisphereLight(tod.hemiSky, tod.hemiGround, tod.hemiIntensity);
    this.scene.add(this.hemiLight);

    this.sunOffset.set(...tod.sunPos);
    this.sunLight = new THREE.DirectionalLight(tod.sunColor, tod.sunIntensity);
    this.sunLight.position.copy(this.sunOffset);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    const d = 60;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 380;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(tod.rimColor, tod.rimIntensity);
    this.rimLight.position.set(-120, 64, 110);
    this.rimLight.castShadow = false;
    this.scene.add(this.rimLight);

    // Muzzle Flash PointLight
    this.muzzleLight = new THREE.PointLight(0xfef08a, 0, 14, 2);
    this.scene.add(this.muzzleLight);

    // Procedural Textures & Selected Open World
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.world = buildViceWorld(this.scene, this.textures, this.worldId);
    this.applyTimeOfDay(this.timeOfDay);

    // Player Character
    this.rebuildPlayerRig();

    // Vehicles, Peds, Rival Treasure Hunters & Live Treasure Chat
    this.spawnInitialVehicles();
    this.spawnInitialPeds();
    this.spawnInitialHunters();
    this.seedInitialChat();

    // Mission Beacon Ring
    this.missionBeacon = new THREE.Group();
    const ringGeo = new THREE.CylinderGeometry(3.2, 3.2, 7.5, 24, 1, true);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff2a85,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beaconCyl = new THREE.Mesh(ringGeo, ringMat);
    beaconCyl.position.y = 3.75;
    const diamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.1, 0),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 2.2 })
    );
    diamond.position.y = 8.8;
    this.missionBeacon.add(beaconCyl, diamond);
    this.missionBeacon.visible = false;
    this.scene.add(this.missionBeacon);

    // Hardware Post-Processing (Calibrated Bloom + Lens Vignette + ACES Output)
    if (!this.isSoftwareGl) {
      const composer = new EffectComposer(this.renderer);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloom = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, Math.floor(width / 4)), Math.max(1, Math.floor(height / 4))),
        tod.bloomStrength,
        0.4,
        0.92
      );
      composer.addPass(bloom);
      composer.addPass(new ShaderPass(CinematicLensShader));
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloom;
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private rebuildPlayerRig(): void {
    if (this.playerRig) {
      this.scene.remove(this.playerRig.group);
    }
    this.playerRig = createCharacterMesh(this.playerCharacter, this.textures.contactShadow);
    setRigWeapon(this.playerRig, this.started ? this.currentWeapon : null);
    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.group.rotation.y = this.playerHeading;
    this.playerRig.group.visible = !this.activeVehicle;
    this.scene.add(this.playerRig.group);
  }

  private isAircraft(kind: VehicleKind | null | undefined): boolean {
    return kind === 'plane' || kind === 'jet' || kind === 'airliner';
  }

  private spawnVehicle(
    kind: VehicleKind,
    x: number,
    z: number,
    heading: number,
    color: number,
    occupiedBy: VehicleEntity['occupiedBy'],
    enableRealHeadlights = false,
    overrideY?: number
  ): VehicleEntity {
    const rig = createVehicleMesh(kind, color, this.textures.contactShadow, enableRealHeadlights);
    const startY =
      overrideY !== undefined
        ? overrideY
        : kind === 'boat'
        ? -0.34
        : this.getGroundHeightAt(x, z, 0);
    rig.group.position.set(x, startY, z);
    rig.group.rotation.y = heading;
    this.scene.add(rig.group);

    const names = VEHICLE_NAMES[kind];
    const name = names[Math.floor(Math.random() * names.length)];
    // Fighter Jets reach ~403 MPH (168 u/s), Airliners ~276 MPH (115 u/s), Hypercar ~295 MPH (123 u/s)
    const maxSpeed =
      kind === 'jet'
        ? 168
        : kind === 'hypercar'
        ? 123
        : kind === 'airliner'
        ? 115
        : kind === 'plane'
        ? 78
        : kind === 'supercar'
        ? 58
        : kind === 'police'
        ? 52
        : kind === 'roadster'
        ? 51
        : kind === 'boat'
        ? 45
        : 38;
    const accel =
      kind === 'jet'
        ? 72
        : kind === 'hypercar'
        ? 58
        : kind === 'airliner'
        ? 38
        : kind === 'plane'
        ? 34
        : kind === 'supercar'
        ? 33
        : kind === 'boat' || kind === 'police'
        ? 28
        : 22;

    let nearestIdx = 0;
    let bestD = Infinity;
    this.world.roadNodes.forEach((n, idx) => {
      const dist = (n.x - x) ** 2 + (n.z - z) ** 2;
      if (dist < bestD) {
        bestD = dist;
        nearestIdx = idx;
      }
    });
    const node = this.world.roadNodes[nearestIdx];
    const nextIdx = node.neighbors[Math.floor(Math.random() * node.neighbors.length)] ?? nearestIdx;
    const maxHp =
      kind === 'airliner'
        ? 240
        : kind === 'jet'
        ? 180
        : kind === 'hypercar'
        ? 160
        : kind === 'plane'
        ? 150
        : kind === 'police' || kind === 'suv'
        ? 140
        : kind === 'boat'
        ? 130
        : 110;

    const entity: VehicleEntity = {
      id: this.nextEntityId++,
      kind,
      name,
      rig,
      x,
      y: startY,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      heading,
      steerAngle: 0,
      speed:
        this.isAircraft(kind) && occupiedBy === 'npc' && (overrideY ?? 0) > 5
          ? kind === 'jet'
            ? 84
            : kind === 'airliner'
            ? 62
            : 46
          : 0,
      maxSpeed,
      accel,
      health: maxHp,
      maxHealth: maxHp,
      baseColor: color,
      smokeTimer: 0,
      critWarned: false,
      occupiedBy,
      aiNodeIdx: nearestIdx,
      aiTargetNodeIdx: nextIdx,
      aiStuckTimer: 0,
      onRamp: false,
      airTime: 0,
      wasAirborne: false,
      sirenOn: false,
      pitch: 0,
      roll: 0,
    };
    this.vehicles.push(entity);
    return entity;
  }

  private spawnInitialVehicles(): void {
    // Player's Hero Supercar with deep metallic crimson finish & real SpotLight headlights
    this.spawnVehicle('supercar', 73, 54, Math.PI, 0x9f1239, 'none', true);
    this.spawnVehicle('roadster', 79, -4, Math.PI, 0x0e7490, 'none', true);
    this.spawnVehicle('supercar', -24, -18, Math.PI / 2, 0xb45309, 'none', true);
    this.spawnVehicle('suv', 122, 24, -Math.PI / 2, 0x94a3b8, 'none', false);
    this.spawnVehicle('police', 16, 28, 0, 0x0f172a, 'none', false);
    this.spawnVehicle('supercar', -210, -245, 0, 0x0284c7, 'none', true);
    this.spawnVehicle('roadster', -320, -45, Math.PI / 2, 0xd97706, 'none', false);

    // Hijackable Speedboats moored at Marina Pier, offshore & all 3 outer islands
    this.spawnVehicle('boat', 189.8, 42, Math.PI / 2, 0xe11d48, 'none', true, -0.34);
    this.spawnVehicle('boat', 192.5, 56, Math.PI * 0.72, 0xf59e0b, 'none', true, -0.34);
    this.spawnVehicle('boat', 164, 51.6, Math.PI / 2, 0x0284c7, 'npc', false, -0.34);
    this.spawnVehicle('boat', 265, -25, 0, 0xf59e0b, 'npc', false, -0.34);
    this.spawnVehicle('boat', 578, -120, -Math.PI / 2, 0x10b981, 'none', true, -0.34);
    this.spawnVehicle('boat', 836, 220, -Math.PI / 2, 0x8b5cf6, 'none', true, -0.34);
    this.spawnVehicle('boat', 1246, -340, -Math.PI / 2, 0xec4899, 'none', true, -0.34);

    // Prop Planes (Coastal Airstrip, Pier Seaplane, Outer Islands & Sky Patrol)
    this.spawnVehicle('plane', 108, -172, 0, 0xe11d48, 'none', true, 0.14);
    this.spawnVehicle('plane', 168, 22, Math.PI / 2, 0x0284c7, 'none', true, -0.34);
    this.spawnVehicle('plane', 714, -148, -Math.PI / 2, 0xf59e0b, 'none', true, 1.02);
    this.spawnVehicle('plane', 954, 175, -Math.PI / 2, 0x10b981, 'none', true, 1.13);
    this.spawnVehicle('plane', 150, -45, Math.PI / 2, 0x0f766e, 'npc', false, 34);

    // Fighter Jets (Beach Airstrip North Pad, International Airport West Ramp & Supersonic Sky Patrol)
    this.spawnVehicle('jet', 108, -245, 0, 0x334155, 'none', true, 0.14);
    this.spawnVehicle('jet', -305, 310, Math.PI / 2, 0x475569, 'none', true, 0.16);
    this.spawnVehicle('jet', 260, -200, Math.PI * 0.4, 0x1e293b, 'npc', false, 62);

    // Commercial Airliners (International Airport Main Runway, Far Atoll Runway & High-Altitude Cruise)
    this.spawnVehicle('airliner', -235, 310, Math.PI / 2, 0xe11d48, 'none', true, 0.16);
    this.spawnVehicle('airliner', 1395, -372, -Math.PI / 2, 0x0284c7, 'none', true, 1.13);
    this.spawnVehicle('airliner', -110, -290, Math.PI * 0.35, 0x0284c7, 'npc', false, 82);

    // Hidden 295 MPH Prototype Hypercar inside the Northwest Black-Site Vault
    const hs = this.world.hypercarSpawn;
    this.spawnVehicle('hypercar', hs.x, hs.z, hs.heading, 0x0b1220, 'none', true);

    const trafficColors = [0x1d4ed8, 0x881337, 0x92400e, 0x4c1d95, 0x065f46, 0x64748b, 0x9a3412];
    const kinds: VehicleKind[] = ['sedan', 'suv', 'roadster', 'sedan', 'supercar'];
    for (let i = 0; i < 14; i++) {
      const node = this.world.roadNodes[(i * 4) % this.world.roadNodes.length];
      const kind = kinds[i % kinds.length];
      const color = trafficColors[i % trafficColors.length];
      this.spawnVehicle(kind, node.x + 3.8, node.z - 8, 0, color, 'npc', false);
    }
  }

  private spawnInitialPeds(): void {
    // Natural street wardrobe tones (linen, coral, ocean teal, olive, navy, burgundy, sand, charcoal)
    const pedTints = [
      0xe2e8f0, 0xfb7185, 0x0d9488, 0x4d7c0f, 0x1e3a8a,
      0x9f1239, 0xd97706, 0x334155, 0x38bdf8, 0xcbd5e1,
    ];
    for (let i = 0; i < 26; i++) {
      const sidewalkX = i % 2 === 0 ? 87 + ((i % 3) - 1) * 1.1 : -52 + (i % 3) * 74;
      const z = -148 + i * 11.2;
      const rig = createCharacterMesh(
        'civilian',
        this.textures.contactShadow,
        pedTints[i % pedTints.length],
        i * 13 + 7
      );
      rig.group.position.set(sidewalkX, 0.16, z);
      // Hide foreground boardwalk pedestrians during the title screen shot so the boardwalk stays clean
      if (!this.started && sidewalkX > 80 && z > 15 && z < 95) {
        rig.group.visible = false;
      }
      this.scene.add(rig.group);
      const baseSpeed = 1.65 + (i % 5) * 0.22;
      this.peds.push({
        id: this.nextEntityId++,
        rig,
        isPolice: false,
        x: sidewalkX,
        y: 0.16,
        z,
        heading: i % 2 === 0 ? 0 : Math.PI,
        speed: baseSpeed,
        baseSpeed,
        health: 50,
        alive: true,
        respawnTimer: 0,
        fleeing: false,
        cowerTimer: 0,
        idleTimer: i % 4 === 0 ? 1.5 + Math.random() * 2.5 : 0,
        walkPhase: Math.random() * 6,
        dirTimer: 3 + Math.random() * 5,
        shootCooldown: 0,
      });
    }
  }

  private createHunterSkiffMesh(hullColor: number): THREE.Group {
    const skiff = new THREE.Group();
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 0.42, 3.6),
      new THREE.MeshPhysicalMaterial({ color: hullColor, roughness: 0.25, clearcoat: 0.85 })
    );
    hull.position.set(0, -0.06, 0.25);
    hull.castShadow = true;
    const bow = new THREE.Mesh(
      new THREE.ConeGeometry(0.75, 1.35, 4),
      new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.28, clearcoat: 0.85 })
    );
    bow.rotation.x = Math.PI / 2;
    bow.rotation.z = Math.PI / 4;
    bow.scale.set(1.0, 1.0, 0.48);
    bow.position.set(0, -0.04, 2.7);
    const engine = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.45, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45 })
    );
    engine.position.set(0, 0.08, -1.65);
    skiff.add(hull, bow, engine);
    return skiff;
  }

  private spawnInitialHunters(): void {
    const spot = this.world.treasureSpots[0];
    const specs: {
      name: string;
      color: number;
      x: number;
      z: number;
      state: HunterEntity['state'];
    }[] = [
      { name: 'Maya', color: 0xa855f7, x: 896, z: 236, state: 'seeking' },
      { name: 'Mateo', color: 0xd97706, x: 965, z: 204, state: 'seeking' },
      { name: 'Vex', color: 0x06b6d4, x: 420, z: 115, state: 'boating' },
      { name: 'Elena', color: 0xec4899, x: 760, z: 155, state: 'boating' },
    ];

    specs.forEach((sp, idx) => {
      const rig = createCharacterMesh('hunter', this.textures.contactShadow, sp.color, idx * 31 + 19);
      setRigWeapon(rig, 'pistol');
      const skiffMesh = this.createHunterSkiffMesh(sp.color);
      skiffMesh.visible = sp.state === 'boating';
      rig.group.add(skiffMesh);
      const y = sp.state === 'boating' ? -0.12 : this.getGroundHeightAt(sp.x, sp.z, 0);
      const heading = Math.atan2(spot.x - sp.x, spot.z - sp.z);
      rig.group.position.set(sp.x, y, sp.z);
      rig.group.rotation.y = heading;
      this.scene.add(rig.group);

      this.hunters.push({
        id: this.nextEntityId++,
        name: sp.name,
        rig,
        skiffMesh,
        x: sp.x,
        y,
        z: sp.z,
        heading,
        speed: sp.state === 'boating' ? 17.5 : 4.2,
        health: 85,
        alive: true,
        respawnTimer: 0,
        walkPhase: Math.random() * 6,
        state: sp.state,
        carryingLoot: false,
        shootCooldown: 0.6,
        chatterTimer: 9 + idx * 5,
      });
    });
  }

  private seedInitialChat(): void {
    this.pushChatMessage('System', 'system', 'Gold Chest spotted on Isla Cayo Leonida (SE across the ocean)! Reach it before rival hunters.', false);
    this.pushChatMessage('Maya', 'hunter', 'Spotted ancient ruins on Isla Cayo! Moving in toward the courtyard now.', false);
    this.pushChatMessage('Vex', 'hunter', 'Taking a skiff east from Marina channel — $15,000 chest is mine.', false);
  }

  private pushChatMessage(sender: string, role: ChatMessage['role'], text: string, immediateHud = true): void {
    const d = new Date();
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    this.chatMessages.push({
      id: this.nextChatId++,
      sender,
      role,
      text,
      time: `${hh}:${mm}`,
    });
    if (this.chatMessages.length > 36) {
      this.chatMessages.shift();
    }
    this.cachedChatSnapshot = [...this.chatMessages];
    if (immediateHud) {
      this.pushHud(true);
    }
  }

  public sendChatMessage(rawText: string): void {
    const clean = rawText.trim().slice(0, 140);
    if (!clean) return;
    const playerName = this.playerCharacter === 'lucia' ? 'Lucia' : 'Jason';
    this.pushChatMessage(playerName, 'player', clean);

    const lower = clean.toLowerCase();
    const spot = this.world.treasureSpots[this.treasureSpotIdx];
    const responder = this.hunters.find((h) => h.alive) ?? this.hunters[0];
    if (!responder) return;

    window.setTimeout(() => {
      if (this.disposed) return;
      let reply = `Eyes on the gold at ${spot.islandName} — see you at the ruins.`;
      if (lower.includes('where') || lower.includes('chest') || lower.includes('treasure') || lower.includes('island')) {
        reply = this.treasureOpened
          ? `Chest already got cracked! Next drop lands soon on the islands.`
          : `Beacon says the chest is at ${spot.label} (${Math.round(spot.x)}, ${Math.round(spot.z)}).`;
      } else if (lower.includes('boat') || lower.includes('plane') || lower.includes('ride')) {
        reply = `Grab a speedboat at Marina Pier or Dodo plane off Vice Beach runway and head SE!`;
      } else if (lower.includes('hi') || lower.includes('hey') || lower.includes('yo') || lower.includes('hello')) {
        reply = `Watch your back out here — everyone in Leonida wants that $15,000 chest.`;
      } else if (lower.includes('mine') || lower.includes('back off') || lower.includes('win')) {
        reply = `We'll see who unlocks it first. Beat me to ${spot.islandName} if you can!`;
      }
      this.pushChatMessage(responder.name, 'hunter', reply);
    }, 650);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    document.addEventListener('pointerlockerror', this.handlePointerLockError);
    dom.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });
  }

  private handlePointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    if (!this.pointerLocked) {
      this.isPointerDown = false;
    }
    this.pushHud(true);
  };

  private handlePointerLockError = (): void => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.pushHud(true);
  };

  public requestPointerLock(): void {
    if (this.disposed) return;
    const dom = this.renderer.domElement;
    if (document.pointerLockElement === dom || !dom.requestPointerLock) return;
    try {
      const res = dom.requestPointerLock() as unknown as Promise<void> | undefined;
      if (res && typeof res.catch === 'function') {
        res.catch(() => {
          // Browser may require a direct canvas click gesture or Esc cooldown
        });
      }
    } catch {
      // Ignore pointer lock restriction errors
    }
  }

  public releasePointerLock(): void {
    if (document.pointerLockElement === this.renderer.domElement) {
      try {
        document.exitPointerLock?.();
      } catch {
        // Ignore
      }
    }
  }

  public toggleMouseLock(force?: boolean): void {
    const next = force !== undefined ? force : !this.mouseLockEnabled;
    this.mouseLockEnabled = next;
    if (next) {
      if (this.started && !this.paused && !this.wasted && !this.busted) {
        this.requestPointerLock();
      }
      this.showToast('Mouse Lock ON — Move mouse to look · Esc to unlock', 'cyan');
    } else {
      this.releasePointerLock();
      this.showToast('Mouse Lock OFF — Click & drag to orbit camera', 'cyan');
    }
    this.pushHud(true);
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5));
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.max(1, Math.floor(w / 4)), Math.max(1, Math.floor(h / 4)));
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const code = e.code;
    this.keys.add(code);

    if (!this.started) return;

    if (code === 'KeyF' || code === 'KeyE') {
      this.toggleVehicle();
    } else if (code === 'Digit1') {
      this.setWeapon('pistol');
    } else if (code === 'Digit2') {
      this.setWeapon('smg');
    } else if (code === 'Digit3') {
      this.setWeapon('shotgun');
    } else if (code === 'KeyR') {
      this.cycleRadio();
    } else if (code === 'KeyC') {
      this.cycleCamera();
    } else if (code === 'KeyT') {
      this.cycleTimeOfDay();
    } else if (code === 'KeyL') {
      this.toggleMouseLock();
    } else if (code === 'KeyP' || code === 'Escape') {
      this.togglePause();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (!this.started || this.paused || this.wasted || this.busted) return;
    this.audio.init();
    if (this.mouseLockEnabled && !this.pointerLocked) {
      this.requestPointerLock();
      return;
    }
    if (this.pointerLocked) {
      if (e.button === 0) {
        if (!this.activeVehicle) {
          this.fireWeapon();
        } else if (this.activeVehicle.kind === 'jet') {
          this.fireJetCannons();
        }
      }
      return;
    }
    this.isPointerDown = true;
    this.dragMoved = false;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.started || this.paused || this.wasted || this.busted) return;
    if (this.pointerLocked) {
      const dx = e.movementX || 0;
      const dy = e.movementY || 0;
      if (dx !== 0 || dy !== 0) {
        this.camYawOffset -= dx * 0.0032;
        this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0026, 0.06, 0.85);
        this.manualCamTimer = 2.4;
      }
      return;
    }
    if (!this.isPointerDown) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
      this.dragMoved = true;
    }
    this.camYawOffset -= dx * 0.006;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.004, 0.06, 0.85);
    this.manualCamTimer = 1.6;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private handlePointerUp = (): void => {
    if (
      !this.pointerLocked &&
      this.isPointerDown &&
      !this.dragMoved &&
      this.started &&
      !this.paused &&
      !this.wasted &&
      !this.busted
    ) {
      if (!this.activeVehicle) {
        this.fireWeapon();
      } else if (this.activeVehicle.kind === 'jet') {
        this.fireJetCannons();
      }
    }
    this.isPointerDown = false;
  };

  // --- Public Controls for React HUD ---

  public startGame(character?: CharacterId): void {
    if (character) this.setCharacter(character);
    this.started = true;
    this.paused = false;
    setRigWeapon(this.playerRig, this.currentWeapon);
    for (const ped of this.peds) {
      if (ped.alive) ped.rig.group.visible = true;
    }
    this.audio.init();
    if (this.mouseLockEnabled) {
      this.requestPointerLock();
    }
    this.showToast('Welcome to Vice Leonida — Grab the Cheetah GT nearby!', 'pink');
    this.pushHud(true);
  }

  public setCharacter(id: CharacterId): void {
    if (this.playerCharacter === id) return;
    this.playerCharacter = id;
    this.rebuildPlayerRig();
    this.pushHud(true);
  }

  public togglePause(): void {
    if (!this.started || this.wasted || this.busted) return;
    this.paused = !this.paused;
    if (this.paused) {
      this.releasePointerLock();
    } else if (this.mouseLockEnabled) {
      this.requestPointerLock();
    }
    this.pushHud(true);
  }

  public respawn(): void {
    this.wasted = false;
    this.busted = false;
    this.health = 100;
    this.armor = 50;
    this.cash = Math.max(0, this.cash - 250);
    this.wantedLevel = 0;
    this.wantedEscapeTimer = 0;
    this.bustProgress = 0;
    if (this.activeVehicle) {
      this.setVehicleHeadlights(this.activeVehicle, false);
      this.activeVehicle.occupiedBy = 'none';
      this.activeVehicle = null;
    }
    this.playerX = 65.2;
    this.playerY = 0.16;
    this.playerZ = 60.0;
    this.playerVy = 0;
    this.playerHeading = Math.PI * 0.94;
    this.playerRig.group.visible = true;
    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);

    this.vehicles = this.vehicles.filter((v) => {
      if (v.occupiedBy === 'police') {
        this.scene.remove(v.rig.group);
        return false;
      }
      if (v.kind === 'hypercar' && v.health <= 0) {
        const hs = this.world.hypercarSpawn;
        v.health = v.maxHealth;
        v.critWarned = false;
        v.x = hs.x;
        v.y = 0;
        v.z = hs.z;
        v.vx = 0;
        v.vy = 0;
        v.vz = 0;
        v.speed = 0;
        v.heading = hs.heading;
        v.rig.paintMat.color.setHex(v.baseColor);
        this.syncVehicleDamageVisuals(v);
        v.rig.group.position.set(v.x, v.y, v.z);
        v.rig.group.rotation.y = v.heading;
      }
      return true;
    });

    if (this.mouseLockEnabled) {
      this.requestPointerLock();
    }
    this.showToast('Released on Vice Boulevard (-$250 Hospital / Bail)', 'cyan');
    this.pushHud(true);
  }

  public setWeapon(w: WeaponId): void {
    this.currentWeapon = w;
    setRigWeapon(this.playerRig, w);
    this.pushHud(true);
  }

  private disposeSubtree(root: THREE.Object3D): void {
    const geoms = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry) geoms.add(m.geometry);
      if (m.material) {
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mats.add(mat));
        } else {
          mats.add(m.material);
        }
      }
    });
    geoms.forEach((g) => g.dispose());
    mats.forEach((mat) => mat.dispose());
  }

  public setWorld(worldId: WorldId): void {
    if (this.worldId === worldId) return;
    this.worldId = worldId;

    // Clear active vehicle & dynamic entities cleanly
    if (this.activeVehicle) {
      this.setVehicleHeadlights(this.activeVehicle, false);
      this.activeVehicle = null;
    }
    for (const v of this.vehicles) {
      this.scene.remove(v.rig.group);
      this.disposeSubtree(v.rig.group);
    }
    this.vehicles = [];
    for (const p of this.peds) {
      this.scene.remove(p.rig.group);
      this.disposeSubtree(p.rig.group);
    }
    this.peds = [];
    for (const h of this.hunters) {
      this.scene.remove(h.rig.group);
      this.disposeSubtree(h.rig.group);
    }
    this.hunters = [];
    for (const t of this.tracers) {
      this.scene.remove(t.line);
      t.line.geometry.dispose();
      (t.line.material as THREE.Material).dispose();
    }
    this.tracers = [];
    for (const pt of this.particles) {
      this.scene.remove(pt.mesh);
      (pt.mesh.material as THREE.Material).dispose();
    }
    this.particles = [];
    for (const sk of this.skidMarks) {
      this.scene.remove(sk.mesh);
      (sk.mesh.material as THREE.Material).dispose();
    }
    this.skidMarks = [];

    this.scene.remove(this.world.worldGroup);
    this.disposeSubtree(this.world.worldGroup);

    this.wantedLevel = 0;
    this.wantedEscapeTimer = 0;
    this.bustProgress = 0;
    this.wasted = false;
    this.busted = false;
    this.cancelMission();
    this.discoveredHypercar = false;
    this.discoveredIsland = false;
    this.discoveredCayoIsland = false;
    this.treasureSpotIdx = 0;
    this.treasureOpened = false;
    this.treasureHolder = null;
    this.treasureRespawnTimer = 0;

    this.playerX = 65.2;
    this.playerY = 0.16;
    this.playerZ = 60.0;
    this.playerVy = 0;
    this.playerHeading = Math.PI * 0.94;
    this.playerRig.group.visible = true;
    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);

    this.world = buildViceWorld(this.scene, this.textures, this.worldId);
    this.applyTimeOfDay(this.timeOfDay);
    this.spawnInitialVehicles();
    this.spawnInitialPeds();
    this.spawnInitialHunters();

    this.chatMessages = [];
    this.nextChatId = 1;
    const worldLabel =
      worldId === 'neo_canyon'
        ? 'Redstone Canyon'
        : worldId === 'alpine_metro'
        ? 'Alpine Bay'
        : 'Vice Leonida';
    const chestIsland = this.world.treasureSpots[0].islandName;
    this.pushChatMessage('System', 'system', `Entered ${worldLabel}! Gold Treasure Chest spotted at ${chestIsland}.`, false);
    this.pushChatMessage('Maya', 'hunter', `Heading across toward ${chestIsland} — race you there!`, false);
    this.showToast(`Loaded World: ${worldLabel}`, 'cyan');
    this.pushHud(true);
  }

  private applyTimeOfDay(tod: TimeOfDay): void {
    this.timeOfDay = tod;
    const preset = TOD_PRESETS[tod];
    const isCanyon = this.worldId === 'neo_canyon';
    const isAlpine = this.worldId === 'alpine_metro';

    const skyTop = isCanyon && tod === 'sunset' ? 0x1c1238 : isAlpine && tod === 'sunset' ? 0x0b2545 : preset.skyTop;
    const skyHorizon = isCanyon && tod === 'sunset' ? 0xfb7c47 : isAlpine && tod === 'sunset' ? 0x7dd3fc : preset.skyHorizon;
    const fogHex = isCanyon ? (tod === 'night' ? 0x160f16 : 0x5c3428) : isAlpine ? (tod === 'night' ? 0x0b1726 : 0x4b6a8a) : preset.fog;
    const shallowCol = isCanyon ? 0x14b8a6 : isAlpine ? 0x38bdf8 : preset.oceanShallow;
    const deepCol = isCanyon ? 0x0f766e : isAlpine ? 0x0c365c : preset.oceanDeep;

    this.sunLight.color.setHex(preset.sunColor);
    this.sunLight.intensity = preset.sunIntensity;
    this.sunOffset.set(...preset.sunPos);
    if (this.rimLight) {
      this.rimLight.color.setHex(preset.rimColor);
      this.rimLight.intensity = preset.rimIntensity;
    }
    this.hemiLight.color.setHex(isAlpine ? 0xbae6fd : preset.hemiSky);
    this.hemiLight.groundColor.setHex(isCanyon ? 0x451a03 : preset.hemiGround);
    this.hemiLight.intensity = preset.hemiIntensity;

    // Sky Dome & Ocean Shader Uniforms
    this.world.skyDomeMat.uniforms.uTopColor.value.setHex(skyTop);
    this.world.skyDomeMat.uniforms.uHorizonColor.value.setHex(skyHorizon);
    this.world.skyDomeMat.uniforms.uSunColor.value.setHex(preset.sunColor);
    this.world.skyDomeMat.uniforms.uSunDir.value.set(...preset.sunPos).normalize();
    this.world.skyDomeMat.uniforms.uStarStrength.value = preset.starStrength;

    this.world.oceanUniforms.uSunDir.value.set(...preset.sunPos).normalize();
    this.world.oceanUniforms.uSunColor.value.setHex(preset.sunColor);
    this.world.oceanUniforms.uShallowColor.value.setHex(shallowCol);
    this.world.oceanUniforms.uDeepColor.value.setHex(deepCol);

    this.fogColor.setHex(fogHex);
    (this.scene.fog as THREE.FogExp2).color.copy(this.fogColor);
    (this.scene.fog as THREE.FogExp2).density = preset.fogDensity;

    for (const nm of this.world.neonMaterials) {
      nm.emissiveIntensity = preset.neonPower;
    }
    for (const lm of this.world.streetLampMaterials) {
      lm.emissiveIntensity = tod === 'day' ? 0.25 : 1.35;
    }
    this.world.skyscraperMat.emissiveIntensity = preset.windowPower;
    this.world.artDecoMat.emissiveIntensity = preset.windowPower * 0.45;
    if (this.bloomPass) {
      this.bloomPass.strength = preset.bloomStrength;
    }
    if (this.activeVehicle) {
      this.setVehicleHeadlights(this.activeVehicle, preset.headlightsOn);
    }
  }

  public setTimeOfDay(tod: TimeOfDay): void {
    this.applyTimeOfDay(tod);
    this.pushHud(true);
  }

  public cycleTimeOfDay(): void {
    const order: TimeOfDay[] = ['sunset', 'night', 'dawn', 'day'];
    const next = order[(order.indexOf(this.timeOfDay) + 1) % order.length];
    this.setTimeOfDay(next);
  }

  public cycleCamera(): void {
    const order: CameraMode[] = ['chase', 'cinematic', 'hood'];
    this.cameraMode = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    this.pushHud(true);
  }

  public cycleRadio(): void {
    const order: RadioStation[] = ['wave103', 'leonida_bass', 'off'];
    this.setRadio(order[(order.indexOf(this.radio) + 1) % order.length]);
  }

  public setRadio(station: RadioStation): void {
    this.radio = station;
    this.audio.setRadioStation(station);
    const label =
      station === 'wave103' ? 'Wave 103 Synth' : station === 'leonida_bass' ? 'Leonida 808 Bass' : 'Radio Off';
    this.showToast(`Tuned to ${label}`, 'cyan');
    this.pushHud(true);
  }

  public toggleMute(): void {
    this.muted = !this.muted;
    this.audio.setMuted(this.muted);
    this.pushHud(true);
  }

  public setVirtualInput(opts: {
    moveX?: number;
    moveY?: number;
    drift?: boolean;
    shoot?: boolean;
  }): void {
    if (opts.moveX !== undefined) this.virtualMoveX = opts.moveX;
    if (opts.moveY !== undefined) this.virtualMoveY = opts.moveY;
    if (opts.drift !== undefined) this.virtualDrift = opts.drift;
    if (opts.shoot !== undefined) this.virtualShoot = opts.shoot;
  }

  public triggerActionEnterExit(): void {
    if (this.started && !this.paused && !this.wasted && !this.busted) {
      this.toggleVehicle();
    }
  }

  public startMission(id: MissionId): void {
    this.audio.init();
    this.mission.active = true;
    this.mission.id = id;
    this.mission.progress = 0;

    if (id === 'time_trial') {
      this.mission.title = 'Ocean Drive Blitz';
      this.mission.objective = 'Drive through all 5 Vice checkpoints before time runs out';
      this.mission.reward = 2500;
      this.mission.timeLeft = 65;
      this.mission.total = 5;
      this.missionWaypoints = [
        [76, -20],
        [76, -120],
        [-20, -140],
        [-60, -20],
        [20, 20],
      ];
      this.setMissionTarget(this.missionWaypoints[0][0], this.missionWaypoints[0][1]);
    } else if (id === 'cash_drop') {
      this.mission.title = 'Cartel Cash Drop';
      this.mission.objective = 'Collect 3 dropped cash stashes across Downtown';
      this.mission.reward = 3000;
      this.mission.timeLeft = 90;
      this.mission.total = 3;
      this.missionWaypoints = [
        [-20, -20],
        [-100, -100],
        [20, 60],
      ];
      this.setMissionTarget(this.missionWaypoints[0][0], this.missionWaypoints[0][1]);
      this.addWanted(1);
    } else if (id === 'wanted_escape') {
      this.mission.title = 'Heat Check';
      this.mission.objective = 'Survive 3-Star pursuit and shake the Vice PD';
      this.mission.reward = 4000;
      this.mission.timeLeft = 45;
      this.mission.total = 1;
      this.missionWaypoints = [];
      this.mission.targetX = null;
      this.mission.targetZ = null;
      this.missionBeacon.visible = false;
      this.addWanted(3);
    } else if (id === 'stunt_jump') {
      this.mission.title = 'Pier Air Show';
      this.mission.objective = 'Hit 2 Stunt Ramps at high speed in any vehicle';
      this.mission.reward = 2200;
      this.mission.timeLeft = 90;
      this.mission.total = 2;
      this.missionWaypoints = [[112, 42]];
      this.setMissionTarget(112, 42);
    }

    this.showToast(`Gig Started: ${this.mission.title}`, 'amber');
    this.pushHud(true);
  }

  public cancelMission(): void {
    this.mission.active = false;
    this.mission.id = null;
    this.mission.targetX = null;
    this.mission.targetZ = null;
    this.missionBeacon.visible = false;
    this.pushHud(true);
  }

  private setMissionTarget(tx: number, tz: number): void {
    this.mission.targetX = tx;
    this.mission.targetZ = tz;
    this.missionBeacon.position.set(tx, 0, tz);
    this.missionBeacon.visible = true;
  }

  private showToast(text: string, accent: NonNullable<HudSnapshot['toast']>['accent']): void {
    this.toast = { text, accent };
    this.toastTimer = 3.6;
  }

  private setVehicleHeadlights(v: VehicleEntity, on: boolean): void {
    const intensity = on ? 6.5 : 0;
    if (v.rig.headlightBeamL) v.rig.headlightBeamL.intensity = intensity;
    if (v.rig.headlightBeamR) v.rig.headlightBeamR.intensity = intensity;
  }

  // --- Gameplay Actions ---

  public toggleVehicle(): void {
    if (this.activeVehicle) {
      const v = this.activeVehicle;
      this.setVehicleHeadlights(v, false);
      v.occupiedBy = 'none';
      const exitDist = 2.25;
      // Try driver side first, then passenger side, then behind car so we never exit inside a wall
      const candidates: [number, number][] = [
        [v.x - Math.cos(v.heading) * exitDist, v.z + Math.sin(v.heading) * exitDist],
        [v.x + Math.cos(v.heading) * exitDist, v.z - Math.sin(v.heading) * exitDist],
        [v.x - Math.sin(v.heading) * 3.0, v.z - Math.cos(v.heading) * 3.0],
      ];
      let chosenX = candidates[0][0];
      let chosenZ = candidates[0][1];
      for (const [cx, cz] of candidates) {
        const res = this.resolveCollisions(cx, cz, 0.55, v.y);
        if (!res.collided) {
          chosenX = res.x;
          chosenZ = res.z;
          break;
        }
        chosenX = res.x;
        chosenZ = res.z;
      }
      this.playerX = chosenX;
      this.playerZ = chosenZ;
      this.playerY = this.getGroundHeightAt(this.playerX, this.playerZ, v.y);
      this.playerHeading = v.heading;
      this.activeVehicle = null;
      this.playerRig.group.visible = true;
      this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
      this.audio.playImpact(0.5);
      this.pushHud(true);
      return;
    }

    let closest: VehicleEntity | null = null;
    let bestD = 9.2 * 9.2;
    for (const v of this.vehicles) {
      if (v.health <= 0) continue;
      const grabLimit = v.kind === 'airliner' ? 9.2 : v.kind === 'jet' ? 7.6 : v.kind === 'boat' || v.kind === 'plane' ? 6.8 : 4.8;
      const dSq = (v.x - this.playerX) ** 2 + (v.z - this.playerZ) ** 2;
      if (dSq < grabLimit * grabLimit && dSq < bestD) {
        bestD = dSq;
        closest = v;
      }
    }

    if (closest) {
      if (closest.occupiedBy === 'npc' || closest.occupiedBy === 'police') {
        this.addWanted(closest.kind === 'police' ? 2 : 1);
        this.showToast(`Hijacked ${closest.name}!`, 'amber');
      } else if (closest.kind === 'hypercar' && !this.discoveredHypercar) {
        this.discoveredHypercar = true;
        this.totalRespect += 500;
        this.audio.playChime(true);
        this.showToast('DISCOVERED: Valkyrie Apex X-6 (295 MPH Prototype)! +500 Respect', 'cyan');
      } else if (closest.kind === 'jet') {
        this.showToast('Fighter Jet: W Afterburner · A/D Roll · SPACE Climb · CLICK Twin Cannons!', 'cyan');
      } else if (closest.kind === 'airliner') {
        this.showToast('Wide-Body Airliner: W Thrust · A/D Bank · SPACE Takeoff/Climb · SHIFT Descend', 'cyan');
      } else if (closest.kind === 'plane') {
        this.showToast('Flight: W Throttle · A/D Bank · SPACE Climb · SHIFT Descend', 'cyan');
      } else if (closest.kind === 'boat') {
        this.showToast(`Offshore Boat: Head East across the water toward ${this.world.islands[0].name}!`, 'cyan');
      }
      closest.occupiedBy = 'player';
      closest.sirenOn = false;
      this.activeVehicle = closest;
      this.setVehicleHeadlights(closest, TOD_PRESETS[this.timeOfDay].headlightsOn);
      this.playerRig.group.visible = false;
      this.camYawOffset = 0;
      this.audio.playImpact(0.6);
      this.pushHud(true);
    }
  }

  public fireJetCannons(): void {
    const v = this.activeVehicle;
    if (!v || v.kind !== 'jet' || this.wasted || this.busted || this.paused) return;
    const now = performance.now();
    if (now - this.lastShotMs < 110) return;
    this.lastShotMs = now;

    this.audio.playGunshot('smg');
    this.camShake = Math.max(this.camShake, 0.12);

    const cosP = Math.cos(v.pitch);
    _v2.set(Math.sin(v.heading) * cosP, Math.sin(v.pitch), Math.cos(v.heading) * cosP).normalize();
    const rightX = Math.cos(v.heading);
    const rightZ = -Math.sin(v.heading);

    for (const side of [-1.15, 1.15]) {
      const originX = v.x + _v2.x * 4.0 + rightX * side;
      const originY = v.y + 1.0 + _v2.y * 4.0;
      const originZ = v.z + _v2.z * 4.0 + rightZ * side;

      let hitDist = 140;
      let hitVeh: VehicleEntity | null = null;
      let hitHunter: HunterEntity | null = null;

      for (const other of this.vehicles) {
        if (other === v || other.health <= 0) continue;
        const ox = other.x - originX;
        const oy = other.y + 1.0 - originY;
        const oz = other.z - originZ;
        const proj = ox * _v2.x + oy * _v2.y + oz * _v2.z;
        if (proj > 0 && proj < hitDist) {
          const perpSq = ox * ox + oy * oy + oz * oz - proj * proj;
          if (perpSq < 7.5) {
            hitDist = proj;
            hitVeh = other;
          }
        }
      }

      for (const h of this.hunters) {
        if (!h.alive) continue;
        const hx = h.x - originX;
        const hy = h.y + 1.0 - originY;
        const hz = h.z - originZ;
        const proj = hx * _v2.x + hy * _v2.y + hz * _v2.z;
        if (proj > 0 && proj < hitDist) {
          const perpSq = hx * hx + hy * hy + hz * hz - proj * proj;
          if (perpSq < 4.0) {
            hitDist = proj;
            hitHunter = h;
            hitVeh = null;
          }
        }
      }

      const endX = originX + _v2.x * hitDist;
      const endY = originY + _v2.y * hitDist;
      const endZ = originZ + _v2.z * hitDist;

      if (hitVeh) {
        this.spawnBurst(endX, endY, endZ, 0xf97316, 6);
        this.applyVehicleDamage(hitVeh, 45);
        this.addWanted(1);
      } else if (hitHunter) {
        this.spawnBurst(endX, endY, endZ, 0xef4444, 5);
        hitHunter.health -= 45;
        if (hitHunter.health <= 0) {
          hitHunter.alive = false;
          hitHunter.respawnTimer = 26;
          hitHunter.skiffMesh.visible = false;
          hitHunter.rig.group.rotation.x = Math.PI / 2;
          this.cash += 450;
        }
      }

      const tGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(originX, originY, originZ),
        new THREE.Vector3(endX, endY, endZ),
      ]);
      const tMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.95 });
      const line = new THREE.Line(tGeo, tMat);
      this.scene.add(line);
      this.tracers.push({ line, life: 0.08 });
    }
  }

  public fireWeapon(): void {
    if (this.activeVehicle || this.wasted || this.busted || this.paused) return;
    const now = performance.now();
    const spec = WEAPONS[this.currentWeapon];
    if (now - this.lastShotMs < spec.fireRateMs) return;
    this.lastShotMs = now;

    if (this.ammo[this.currentWeapon] <= 0) {
      this.ammo[this.currentWeapon] = spec.ammoCapacity;
      this.showToast(`Reloaded ${spec.name}`, 'cyan');
      return;
    }
    this.ammo[this.currentWeapon]--;
    this.audio.playGunshot(this.currentWeapon);
    this.camShake = Math.max(this.camShake, this.currentWeapon === 'shotgun' ? 0.35 : 0.14);
    this.playerRecoil = 1.0;
    this.aimHoldTimer = 0.9;

    for (const ped of this.peds) {
      if (!ped.alive) continue;
      if ((ped.x - this.playerX) ** 2 + (ped.z - this.playerZ) ** 2 < 45 * 45 && !ped.isPolice) {
        ped.fleeing = true;
      }
    }

    this.camera.getWorldDirection(_v1);
    _v1.y = Math.max(-0.22, Math.min(0.22, _v1.y));
    _v1.normalize();

    this.playerHeading = Math.atan2(_v1.x, _v1.z);

    const barrelReach = this.currentWeapon === 'shotgun' ? 0.96 : this.currentWeapon === 'smg' ? 0.74 : 0.62;
    const originX = this.playerX + Math.sin(this.playerHeading) * barrelReach;
    const originY = this.playerY + 1.34;
    const originZ = this.playerZ + Math.cos(this.playerHeading) * barrelReach;

    // Warm Muzzle Flash Light
    this.muzzleLight.position.set(originX, originY, originZ);
    this.muzzleLight.intensity = 6.0;
    this.muzzleLightTimer = 0.055;

    for (let p = 0; p < spec.pellets; p++) {
      const dx = _v1.x + (Math.random() - 0.5) * spec.spread;
      const dy = _v1.y + (Math.random() - 0.5) * spec.spread * 0.5;
      const dz = _v1.z + (Math.random() - 0.5) * spec.spread;
      _v2.set(dx, dy, dz).normalize();

      let hitDist = spec.range;
      let hitWall = false;

      // Raycast against buildings (AABBs) so bullets cannot shoot through walls
      for (const box of this.world.buildings) {
        const invX = Math.abs(_v2.x) > 1e-6 ? 1 / _v2.x : 1e9;
        const invZ = Math.abs(_v2.z) > 1e-6 ? 1 / _v2.z : 1e9;
        const tx1 = (box.minX - originX) * invX;
        const tx2 = (box.maxX - originX) * invX;
        const tz1 = (box.minZ - originZ) * invZ;
        const tz2 = (box.maxZ - originZ) * invZ;
        const tmin = Math.max(Math.min(tx1, tx2), Math.min(tz1, tz2));
        const tmax = Math.min(Math.max(tx1, tx2), Math.max(tz1, tz2));
        if (tmax >= 0 && tmin <= tmax && tmin > 0 && tmin < hitDist) {
          const hitY = originY + _v2.y * tmin;
          if (hitY >= 0 && hitY <= box.height + 0.5) {
            hitDist = tmin;
            hitWall = true;
          }
        }
      }

      // Raycast against solid obstacles (trees, poles, coastal rocks)
      for (const obs of this.world.obstacles) {
        const ox = obs.x - originX;
        const oz = obs.z - originZ;
        const proj = ox * _v2.x + oz * _v2.z;
        if (proj > 0 && proj < hitDist) {
          const perpSq = ox * ox + oz * oz - proj * proj;
          if (perpSq < obs.radius * obs.radius) {
            const tHit = Math.max(0.1, proj - Math.sqrt(obs.radius * obs.radius - perpSq));
            const hitY = originY + _v2.y * tHit;
            if (hitY >= 0 && hitY <= obs.height && tHit < hitDist) {
              hitDist = tHit;
              hitWall = true;
            }
          }
        }
      }

      let hitPed: PedEntity | null = null;
      for (const ped of this.peds) {
        if (!ped.alive) continue;
        const px = ped.x - originX;
        const pz = ped.z - originZ;
        const proj = px * _v2.x + pz * _v2.z;
        if (proj > 0 && proj < hitDist) {
          const perpSq = px * px + pz * pz - proj * proj;
          if (perpSq < 0.72) {
            hitDist = proj;
            hitPed = ped;
            hitWall = false;
          }
        }
      }

      let hitHunter: HunterEntity | null = null;
      for (const h of this.hunters) {
        if (!h.alive) continue;
        const hx = h.x - originX;
        const hz = h.z - originZ;
        const proj = hx * _v2.x + hz * _v2.z;
        if (proj > 0 && proj < hitDist) {
          const perpSq = hx * hx + hz * hz - proj * proj;
          if (perpSq < 0.8) {
            hitDist = proj;
            hitHunter = h;
            hitPed = null;
            hitWall = false;
          }
        }
      }

      let hitVeh: VehicleEntity | null = null;
      for (const veh of this.vehicles) {
        if (veh.health <= 0) continue;
        const vx = veh.x - originX;
        const vz = veh.z - originZ;
        const proj = vx * _v2.x + vz * _v2.z;
        if (proj > 0 && proj < hitDist) {
          const perpSq = vx * vx + vz * vz - proj * proj;
          if (perpSq < 2.2) {
            hitDist = proj;
            hitVeh = veh;
            hitPed = null;
            hitHunter = null;
            hitWall = false;
          }
        }
      }

      let hitKnock: KnockableProp | null = null;
      for (const k of this.world.knockables) {
        if (k.knocked) continue;
        const kx = k.x - originX;
        const kz = k.z - originZ;
        const proj = kx * _v2.x + kz * _v2.z;
        if (proj > 0 && proj < hitDist) {
          const perpSq = kx * kx + kz * kz - proj * proj;
          if (perpSq < (k.radius + 0.15) ** 2) {
            const tHit = Math.max(0.1, proj);
            const hitY = originY + _v2.y * tHit;
            if (hitY >= 0 && hitY <= k.height && tHit < hitDist) {
              hitDist = tHit;
              hitKnock = k;
              hitPed = null;
              hitHunter = null;
              hitVeh = null;
              hitWall = false;
            }
          }
        }
      }

      if (hitHunter) {
        hitHunter.health -= spec.damage;
        this.spawnBurst(hitHunter.x, hitHunter.y + 1.1, hitHunter.z, 0xef4444, 5);
        if (hitHunter.health <= 0) {
          hitHunter.alive = false;
          hitHunter.respawnTimer = 26;
          hitHunter.skiffMesh.visible = false;
          hitHunter.rig.group.rotation.x = Math.PI / 2;
          hitHunter.rig.group.position.y = Math.max(0.25, hitHunter.y + 0.25);
          if (hitHunter.carryingLoot) {
            hitHunter.carryingLoot = false;
            this.cash += 7500;
            this.totalRespect += 450;
            this.audio.playChime(true);
            this.showToast(`Recovered Treasure Loot from ${hitHunter.name}! +$7,500`, 'emerald');
            this.pushChatMessage('System', 'system', `${hitHunter.name} dropped the stolen treasure! Loot recovered (+$7,500).`);
          } else {
            this.cash += 450;
            this.totalRespect += 60;
            this.showToast(`Took out rival hunter ${hitHunter.name} (+$450)`, 'amber');
          }
        }
      } else if (hitPed) {
        hitPed.health -= spec.damage;
        this.spawnBurst(hitPed.x, 1.2, hitPed.z, 0xef4444, 5);
        if (hitPed.health <= 0) {
          hitPed.alive = false;
          hitPed.respawnTimer = 18;
          hitPed.rig.group.rotation.x = Math.PI / 2;
          hitPed.rig.group.position.y = 0.25;
          this.cash += hitPed.isPolice ? 150 : 75;
          this.totalRespect += 25;
          this.addWanted(hitPed.isPolice ? 2 : 1);
        } else {
          this.addWanted(1);
        }
      } else if (hitVeh) {
        this.spawnBurst(
          originX + _v2.x * hitDist,
          originY + _v2.y * hitDist,
          originZ + _v2.z * hitDist,
          0xfbbf24,
          4
        );
        if (hitVeh.occupiedBy === 'police' || hitVeh.occupiedBy === 'npc') {
          this.addWanted(1);
        }
        this.applyVehicleDamage(hitVeh, spec.damage * 0.85);
      } else if (hitKnock) {
        this.knockDownProp(hitKnock, _v2.x, _v2.z, 12);
      } else if (hitWall) {
        this.spawnBurst(
          originX + _v2.x * hitDist,
          originY + _v2.y * hitDist,
          originZ + _v2.z * hitDist,
          0xe2e8f0,
          3
        );
      }

      const endPos = new THREE.Vector3(
        originX + _v2.x * hitDist,
        originY + _v2.y * hitDist,
        originZ + _v2.z * hitDist
      );
      const tGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(originX, originY, originZ),
        endPos,
      ]);
      const tMat = new THREE.LineBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.9 });
      const line = new THREE.Line(tGeo, tMat);
      this.scene.add(line);
      this.tracers.push({ line, life: 0.08 });
    }
  }

  private addWanted(stars: number): void {
    const prev = this.wantedLevel;
    this.wantedLevel = Math.min(5, Math.max(this.wantedLevel, Math.min(5, prev + stars)));
    this.wantedEscapeTimer = 0;
    if (this.wantedLevel > prev) {
      this.showToast(`Wanted Level: ${this.wantedLevel} Star${this.wantedLevel > 1 ? 's' : ''}`, 'pink');
    }
    this.ensurePoliceResponse();
  }

  private ensurePoliceResponse(): void {
    if (this.wantedLevel <= 0) return;
    const activeCops = this.vehicles.filter((v) => v.occupiedBy === 'police' && v.health > 0).length;
    const desired = Math.min(4, this.wantedLevel);
    for (let i = activeCops; i < desired; i++) {
      const candidates = this.world.roadNodes.filter((n) => {
        const d = Math.hypot(n.x - this.playerX, n.z - this.playerZ);
        return d > 42 && d < 140;
      });
      const spawnNode =
        candidates[Math.floor(Math.random() * candidates.length)] ?? this.world.roadNodes[0];
      const cop = this.spawnVehicle('police', spawnNode.x, spawnNode.z, 0, 0x0f172a, 'police', false);
      cop.sirenOn = true;
    }
  }

  private syncVehicleDamageVisuals(v: VehicleEntity): void {
    const dmg = 1 - Math.max(0, v.health) / v.maxHealth;
    // Buckled / popped hood
    v.rig.hoodGroup.rotation.x = dmg > 0.18 ? -(dmg - 0.18) * 0.48 : 0;
    v.rig.hoodGroup.rotation.z = dmg > 0.32 ? (dmg - 0.32) * 0.14 : 0;
    // Drooping / skewed bumpers
    v.rig.frontBumperGroup.rotation.z = dmg > 0.2 ? (dmg - 0.2) * 0.2 : 0;
    v.rig.frontBumperGroup.position.y = 0.24 - (dmg > 0.2 ? (dmg - 0.2) * 0.11 : 0);
    v.rig.rearBumperGroup.rotation.z = dmg > 0.35 ? -(dmg - 0.35) * 0.16 : 0;
    // Scuffed glass & dimmed headlights when badly damaged
    v.rig.glassMat.roughness = 0.06 + dmg * 0.45;
    v.rig.headlightMat.emissiveIntensity = dmg > 0.65 ? 0.25 : 1.55;
  }

  private knockDownProp(
    k: KnockableProp,
    dirX: number,
    dirZ: number,
    impactSpeed: number,
    veh?: VehicleEntity
  ): void {
    if (k.knocked) return;
    const len = Math.hypot(dirX, dirZ) || 1;
    const nx = dirX / len;
    const nz = dirZ / len;
    k.knocked = true;
    k.fallDirX = nx;
    k.fallDirZ = nz;
    k.fallProgress = 0;
    k.resetTimer = 28;

    if (k.kind === 'hydrant') {
      const launch = Math.max(7.5, Math.min(22, impactSpeed * 0.55));
      k.vx = nx * launch + (Math.random() - 0.5) * 2.5;
      k.vy = 5.4 + Math.min(4.2, impactSpeed * 0.12);
      k.vz = nz * launch + (Math.random() - 0.5) * 2.5;
      k.sprayTimer = 6.0;
      this.spawnBurst(k.x, 0.75, k.z, 0xe0f2fe, 9);
      this.audio.playImpact(0.55);
    } else {
      if (k.bulbMesh) k.bulbMesh.visible = false;
      this.spawnBurst(k.x, 1.4, k.z, 0xfbbf24, 7);
      this.audio.playImpact(0.68);
    }

    if (veh) {
      veh.vx *= 0.96;
      veh.vz *= 0.96;
      veh.speed *= 0.96;
      if (veh.occupiedBy === 'player') {
        this.camShake = Math.max(this.camShake, 0.13);
      }
      if (impactSpeed > 14) {
        this.applyVehicleDamage(veh, k.kind === 'lamp' ? 2.2 : 1.4);
      }
    }
  }

  private applyVehicleDamage(v: VehicleEntity, amount: number): void {
    if (v.health <= 0 || amount <= 0) return;
    v.health = Math.max(0, v.health - amount);
    this.syncVehicleDamageVisuals(v);
    if (v.health <= 0) {
      this.explodeVehicle(v);
    } else if (v.health < v.maxHealth * 0.2 && v.occupiedBy === 'player' && !v.critWarned) {
      v.critWarned = true;
      this.showToast('ENGINE CRITICAL — Bail out (F) or hit Vice Customs Repair!', 'amber');
    }
  }

  private repairVehicle(v: VehicleEntity): void {
    v.health = v.maxHealth;
    v.critWarned = false;
    v.rig.paintMat.color.setHex(v.baseColor);
    this.syncVehicleDamageVisuals(v);
    const fee = this.cash >= 100 ? 100 : 0;
    this.cash -= fee;
    this.audio.playChime(true);
    this.showToast(
      fee > 0 ? `Vice Customs: ${v.name} Repaired (-$${fee})` : `Vice Customs: ${v.name} Repaired Free!`,
      'emerald'
    );
  }

  private explodeVehicle(v: VehicleEntity): void {
    v.health = 0;
    this.syncVehicleDamageVisuals(v);
    v.rig.hoodGroup.rotation.x = -0.58;
    this.spawnBurst(v.x, v.y + 1, v.z, 0xf97316, 18);
    this.spawnBurst(v.x, v.y + 1.5, v.z, 0xef4444, 12);
    this.spawnBurst(v.x, v.y + 1.8, v.z, 0x18181b, 10);
    this.audio.playImpact(2.2);
    this.camShake = Math.max(this.camShake, 0.85);
    v.rig.paintMat.color.setHex(0x1f2937);
    this.setVehicleHeadlights(v, false);
    if (v.occupiedBy === 'player') {
      this.health = 0;
      this.wasted = true;
      this.releasePointerLock();
    }
    this.totalRespect += 100;
  }

  private spawnBurst(x: number, y: number, z: number, color: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: (Math.random() - 0.5) * 8,
        vy: 1.5 + Math.random() * 5,
        vz: (Math.random() - 0.5) * 8,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
      });
    }
  }

  private spawnSkidPair(v: VehicleEntity): void {
    const fwdX = Math.sin(v.heading);
    const fwdZ = Math.cos(v.heading);
    const rightX = Math.cos(v.heading);
    const rightZ = -Math.sin(v.heading);

    for (const side of [-0.9, 0.9]) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x09090b,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.skidGeo, mat);
      mesh.position.set(v.x - fwdX * 1.45 + rightX * side, 0.04, v.z - fwdZ * 1.45 + rightZ * side);
      mesh.rotation.y = v.heading;
      this.scene.add(mesh);
      this.skidMarks.push({ mesh, life: 6.5 });
      if (this.skidMarks.length > 140) {
        const oldest = this.skidMarks.shift()!;
        this.scene.remove(oldest.mesh);
        (oldest.mesh.material as THREE.Material).dispose();
      }
    }
  }

  // --- Per-Frame Simulation Loop ---

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(this.clock.getDelta(), 0.05);
      this.elapsed += dt;

      if (!this.paused) {
        this.updateWorldAnimations(this.elapsed, dt);
        if (this.started && !this.wasted && !this.busted) {
          this.updatePlayer(dt);
          this.updateVehicles(dt);
          this.updatePeds(dt);
          this.updateTreasureAndHunters(dt);
          this.updateWantedAndMissions(dt);
        } else if (!this.started) {
          animateCharacterRig(this.playerRig, 0, 0, { idleTime: this.elapsed });
        }
        this.updateEffects(dt);
        this.updateCamera(dt);
      }

      // Keep crisp directional shadows centered around the player & skyDome infinity-locked
      this.world.skyDome.position.set(this.playerX, 0, this.playerZ);
      this.sunLight.position.set(
        this.playerX + this.sunOffset.x,
        this.sunOffset.y,
        this.playerZ + this.sunOffset.z
      );
      this.sunLight.target.position.set(this.playerX, 0, this.playerZ);

      if (this.composer && !this.isSoftwareGl) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
      this.pushHud(false);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateWorldAnimations(time: number, dt: number): void {
    // 1. Sky clouds & star twinkle
    this.world.skyDomeMat.uniforms.uTime.value = time;

    // 2. GPU Ocean waves + scrolling surface ripples
    this.world.oceanUniforms.uTime.value = time;
    this.textures.oceanNormal.offset.x = (time * 0.025) % 1;
    this.textures.oceanNormal.offset.y = (time * 0.015) % 1;

    // 3. Coastal Yachts gentle swell pitch & roll (matching lowered -0.36 water plane)
    for (const y of this.world.yachts) {
      y.mesh.position.y = -0.26 + Math.sin(time * 1.3 + y.phase) * 0.1;
      y.mesh.rotation.z = Math.sin(time * 1.1 + y.phase) * 0.03;
      y.mesh.rotation.x = Math.cos(time * 0.9 + y.phase) * 0.02;
    }

    // 4. Intersection Traffic Signal Cycle (every 9s)
    const nsGreen = Math.floor(time / 9) % 2 === 0;
    this.world.trafficSignals.nsGreenMat.emissiveIntensity = nsGreen ? 2.6 : 0;
    this.world.trafficSignals.nsRedMat.emissiveIntensity = nsGreen ? 0 : 2.6;
    this.world.trafficSignals.ewGreenMat.emissiveIntensity = nsGreen ? 0 : 2.6;
    this.world.trafficSignals.ewRedMat.emissiveIntensity = nsGreen ? 2.6 : 0;

    // 5. Real 3D Treasure Chest shimmer & hinged lid animation
    const tc = this.world.treasureChest;
    const targetOpen = this.treasureOpened ? 1 : 0;
    this.treasureOpenProgress = THREE.MathUtils.damp(this.treasureOpenProgress, targetOpen, 7, dt);
    tc.lidGroup.rotation.x = -this.treasureOpenProgress * 1.72;
    tc.haloMesh.rotation.z += dt * 1.4;
    tc.haloMesh.position.y = 0.26 + Math.sin(time * 2.8) * 0.07;
    tc.beamMesh.visible = !this.treasureOpened;
    tc.glowLight.intensity = this.treasureOpened ? 14 : 7.5 + Math.sin(time * 3.4) * 2.2;

    // Muzzle light decay
    if (this.muzzleLightTimer > 0) {
      this.muzzleLightTimer -= dt;
      if (this.muzzleLightTimer <= 0) {
        this.muzzleLight.intensity = 0;
      }
    }
  }

  private updatePlayer(dt: number): void {
    if (!this.activeVehicle && this.virtualShoot) {
      this.fireWeapon();
    }

    if (this.activeVehicle) {
      this.playerX = this.activeVehicle.x;
      this.playerY = this.activeVehicle.y;
      this.playerZ = this.activeVehicle.z;
      this.playerHeading = this.activeVehicle.heading;
      return;
    }

    let fwd = 0;
    let strafe = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwd -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe += 1;
    fwd += this.virtualMoveY;
    strafe += this.virtualMoveX;

    const mag = Math.hypot(fwd, strafe);
    const sprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const moveSpeed = sprinting ? 10.5 : 5.8;

    const playerRadius = 0.55;
    if (mag > 0.05) {
      const nf = fwd / Math.max(1, mag);
      const ns = strafe / Math.max(1, mag);

      this.camera.getWorldDirection(_v1);
      _v1.y = 0;
      _v1.normalize();
      _v2.set(-_v1.z, 0, _v1.x);

      const dx = (_v1.x * nf + _v2.x * ns) * moveSpeed * dt;
      const dz = (_v1.z * nf + _v2.z * ns) * moveSpeed * dt;

      this.playerX += dx;
      this.playerZ += dz;

      const targetAngle = Math.atan2(dx, dz);
      const diff = Math.atan2(Math.sin(targetAngle - this.playerHeading), Math.cos(targetAngle - this.playerHeading));
      this.playerHeading += diff * Math.min(1, dt * 12);
      this.playerWalkPhase += dt * (sprinting ? 14 : 9);
    } else {
      this.playerWalkPhase = 0;
    }

    // Collide player against all vehicles (oriented bounding boxes) so you can't walk through cars
    for (const v of this.vehicles) {
      if (Math.abs(this.playerY - v.y) > 1.75) continue;
      const hw = v.kind === 'suv' ? 1.12 : 1.0;
      const hl = v.kind === 'supercar' || v.kind === 'police' ? 2.25 : 2.1;
      const hit = this.resolveCircleOBB(this.playerX, this.playerZ, playerRadius, v.x, v.z, hw, hl, v.heading);
      if (hit.collided) {
        this.playerX = hit.x;
        this.playerZ = hit.z;
        const vehSpd = Math.hypot(v.vx, v.vz);
        if (vehSpd > 10 && v.occupiedBy !== 'player') {
          this.takeDamage(Math.min(18, vehSpd * 0.45));
          this.audio.playImpact(vehSpd / 28);
        }
      }
    }

    // Collide player against alive pedestrians (soft capsule push)
    for (const ped of this.peds) {
      if (!ped.alive) continue;
      const dx = this.playerX - ped.x;
      const dz = this.playerZ - ped.z;
      const minD = playerRadius + 0.42;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD) {
        const d = Math.sqrt(dSq) || 0.001;
        const pen = minD - d;
        const nx = dx / d;
        const nz = dz / d;
        this.playerX += nx * pen * 0.6;
        this.playerZ += nz * pen * 0.6;
        ped.x -= nx * pen * 0.4;
        ped.z -= nz * pen * 0.4;
      }
    }

    // Resolve player against buildings, props, ramps, and bounds (player can swim in water!)
    const resolved = this.resolveCollisions(this.playerX, this.playerZ, playerRadius, this.playerY, false, 'foot');
    this.playerX = resolved.x;
    this.playerZ = resolved.z;

    this.playerRecoil = Math.max(0, this.playerRecoil - dt * 8.5);
    this.aimHoldTimer = Math.max(0, this.aimHoldTimer - dt);

    const onDryLand = this.isOnLand(this.playerX, this.playerZ);
    const groundY = this.getGroundHeightAt(this.playerX, this.playerZ, this.playerY);
    const swimming = !onDryLand && this.playerY <= -0.15;
    if (swimming) {
      // Swimming in deep Atlantic water
      const swimTargetY = -0.58 + Math.sin(this.elapsed * 3.4) * 0.05;
      this.playerY = THREE.MathUtils.damp(this.playerY, swimTargetY, 8, dt);
      this.playerVy = this.keys.has('Space') ? 2.8 : 0;
      if (mag > 0.05) {
        this.playerX += Math.sin(this.playerHeading) * 0.5 * dt;
        this.playerZ += Math.cos(this.playerHeading) * 0.5 * dt;
      }
    } else {
      if (this.keys.has('Space') && this.playerY <= groundY + 0.04) {
        this.playerVy = 6.8;
      }
      this.playerVy -= 18 * dt;
      this.playerY = Math.max(groundY, this.playerY + this.playerVy * dt);
      if (this.playerY <= groundY + 0.001) {
        this.playerY = groundY;
        this.playerVy = 0;
      }
    }

    // In free mouse look or right after firing, align character gun stance to camera aim direction when standing
    if (mag <= 0.05 && !swimming && (this.pointerLocked || this.aimHoldTimer > 0)) {
      this.camera.getWorldDirection(_v1);
      _v1.y = 0;
      if (_v1.lengthSq() > 1e-4) {
        _v1.normalize();
        const aimAngle = Math.atan2(_v1.x, _v1.z);
        const diff = Math.atan2(Math.sin(aimAngle - this.playerHeading), Math.cos(aimAngle - this.playerHeading));
        this.playerHeading += diff * Math.min(1, dt * 12);
      }
    }

    const speedNorm = mag > 0.05 ? (sprinting ? 1.0 : 0.56) : 0;
    const isAiming = this.virtualShoot || this.isPointerDown || this.aimHoldTimer > 0;
    animateCharacterRig(this.playerRig, this.playerWalkPhase, speedNorm, {
      aiming: isAiming,
      gunStance: !swimming && !(sprinting && mag > 0.05),
      weapon: this.currentWeapon,
      recoil: this.playerRecoil,
      swimming,
      idleTime: this.elapsed,
      seed: 7,
    });

    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.group.rotation.y = this.playerHeading;

    // Armory Supply Pad inside Vice Mart & Armory
    if (this.supplyCooldown > 0) {
      this.supplyCooldown = Math.max(0, this.supplyCooldown - dt);
    } else {
      for (const pad of this.world.supplyPads) {
        if (Math.hypot(this.playerX - pad.x, this.playerZ - pad.z) < pad.radius) {
          this.health = 100;
          this.armor = 100;
          this.ammo.pistol = WEAPONS.pistol.ammoCapacity;
          this.ammo.smg = WEAPONS.smg.ammoCapacity;
          this.ammo.shotgun = WEAPONS.shotgun.ammoCapacity;
          this.supplyCooldown = 20;
          this.audio.playChime(true);
          this.showToast('Vice Mart Armory: Health, Armor & Ammo Restocked!', 'emerald');
          break;
        }
      }
    }

    // Island Villa Treasure & Supply Stash Pad
    if (this.islandStashCooldown > 0) {
      this.islandStashCooldown = Math.max(0, this.islandStashCooldown - dt);
    } else {
      for (const pad of this.world.islandStashPads) {
        if (Math.hypot(this.playerX - pad.x, this.playerZ - pad.z) < pad.radius) {
          this.cash += 1500;
          this.health = 100;
          this.armor = 100;
          this.ammo.pistol = WEAPONS.pistol.ammoCapacity;
          this.ammo.smg = WEAPONS.smg.ammoCapacity;
          this.ammo.shotgun = WEAPONS.shotgun.ammoCapacity;
          this.islandStashCooldown = 30;
          this.audio.playChime(true);
          this.showToast('Key Leonida Stash: +$1,500 & Full Gear!', 'emerald');
          break;
        }
      }
    }
  }

  private updateVehicles(dt: number): void {
    let anySiren = false;
    let playerDrifting = false;

    for (const v of this.vehicles) {
      if (v.health <= 0) continue;

      const healthFactor = 0.78 + 0.22 * (v.health / v.maxHealth);
      const effectiveMaxSpeed = v.maxSpeed * healthFactor;

      // Specialized Boat Simulation (Water Buoyancy, Bow Lift, Wake Spray, Offshore AI Patrol)
      if (v.kind === 'boat') {
        if (v.occupiedBy === 'player') {
          let throttle = 0;
          let steer = 0;
          if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle += 1;
          if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) throttle -= 1;
          if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer += 1;
          if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer -= 1;
          throttle += this.virtualMoveY;
          steer -= this.virtualMoveX;

          if (throttle > 0.05) {
            v.speed += v.accel * healthFactor * throttle * dt;
          } else if (throttle < -0.05) {
            v.speed += (v.speed > 0 ? 36 : 18) * throttle * dt;
          } else {
            v.speed *= Math.exp(-0.95 * dt);
          }
          v.speed = THREE.MathUtils.clamp(v.speed, -14, effectiveMaxSpeed);
          v.steerAngle = THREE.MathUtils.damp(v.steerAngle, steer * 0.7, 7, dt);
          if (Math.abs(v.speed) > 0.4) {
            const turnRate = 1.65 * (v.speed > 0 ? 1 : -1) * Math.min(1, Math.abs(v.speed) / 8);
            v.heading += v.steerAngle * turnRate * dt;
          }
          v.vx = THREE.MathUtils.damp(v.vx, Math.sin(v.heading) * v.speed, 4.5, dt);
          v.vz = THREE.MathUtils.damp(v.vz, Math.cos(v.heading) * v.speed, 4.5, dt);
        } else if (v.occupiedBy === 'npc') {
          v.heading += 0.12 * dt;
          v.speed = THREE.MathUtils.damp(v.speed, 13, 3, dt);
          v.vx = Math.sin(v.heading) * v.speed;
          v.vz = Math.cos(v.heading) * v.speed;
        } else {
          v.vx *= Math.exp(-2.8 * dt);
          v.vz *= Math.exp(-2.8 * dt);
          v.speed = Math.hypot(v.vx, v.vz);
        }

        const nextX = v.x + v.vx * dt;
        const nextZ = v.z + v.vz * dt;
        const hit = this.resolveVehicleWorld(nextX, nextZ, v.y, v.heading, 'boat');
        if (hit.collided) {
          const vn = v.vx * hit.nx + v.vz * hit.nz;
          if (vn < 0) {
            v.vx -= 1.2 * vn * hit.nx;
            v.vz -= 1.2 * vn * hit.nz;
            v.vx *= 0.8;
            v.vz *= 0.8;
            v.speed = v.vx * Math.sin(v.heading) + v.vz * Math.cos(v.heading);
            if (v.occupiedBy === 'npc') v.heading += 1.4;
          }
        }
        v.x = hit.x;
        v.z = hit.z;
        const wave = Math.sin(v.x * 0.065 + this.elapsed * 1.5) * 0.08 + Math.cos(v.z * 0.08 + this.elapsed * 1.15) * 0.06;
        v.y = -0.34 + wave;
        if (v.rig.propellerGroup) {
          v.rig.propellerGroup.rotation.z += (4 + Math.abs(v.speed) * 0.9) * dt;
        }
        if (Math.abs(v.speed) > 9 && Math.random() < 0.55) {
          const fwdX = Math.sin(v.heading);
          const fwdZ = Math.cos(v.heading);
          this.spawnBurst(v.x - fwdX * 3.1, -0.05, v.z - fwdZ * 3.1, 0xe0f2fe, 1);
        }
        v.rig.group.position.set(v.x, v.y, v.z);
        v.rig.group.rotation.y = v.heading;
        const bowLift = -Math.min(0.16, Math.abs(v.speed) / 140) + Math.sin(this.elapsed * 2.1 + v.id) * 0.025;
        const hullRoll = v.occupiedBy === 'player' ? -v.steerAngle * Math.min(1, Math.abs(v.speed) / 22) * 0.24 : 0;
        v.rig.group.rotation.x = THREE.MathUtils.damp(v.rig.group.rotation.x, bowLift, 8, dt);
        v.rig.group.rotation.z = THREE.MathUtils.damp(v.rig.group.rotation.z, hullRoll, 8, dt);
        continue;
      }

      // Specialized Fixed-Wing Aircraft Simulation (Prop Seaplane, Fighter Jet & Commercial Airliner) + Full Ramp Climb/Launch!
      if (this.isAircraft(v.kind)) {
        const isJet = v.kind === 'jet';
        const isAirliner = v.kind === 'airliner';
        const baseSurfY = this.isOnLand(v.x, v.z)
          ? this.getGroundHeightAt(v.x, v.z, v.y)
          : v.kind === 'plane'
          ? -0.34
          : 0.05;
        const rampEval = this.evaluateRampForVehicle(v, baseSurfY);
        const surfY = rampEval.groundY;

        if (v.occupiedBy === 'player') {
          let throttle = 0;
          let steer = 0;
          let pitchInput = 0;
          if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle += 1;
          if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) throttle -= 1;
          if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer += 1;
          if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer -= 1;
          if (this.keys.has('Space')) pitchInput += 1;
          if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) pitchInput -= 1;
          throttle += this.virtualMoveY;
          steer -= this.virtualMoveX;

          if (throttle > 0.05) {
            v.speed += v.accel * healthFactor * throttle * dt;
          } else if (throttle < -0.05) {
            const brake = v.y <= surfY + 0.4 ? (isJet ? 58 : 36) : 24;
            v.speed += brake * throttle * dt;
          } else {
            v.speed *= Math.exp((v.y > surfY + 0.5 ? -0.18 : -1.0) * dt);
          }
          const minSpd = v.y > surfY + 0.6 ? (isJet ? 28 : isAirliner ? 22 : 12) : -12;
          v.speed = THREE.MathUtils.clamp(v.speed, minSpd, effectiveMaxSpeed);

          v.steerAngle = THREE.MathUtils.damp(v.steerAngle, steer * 0.85, 6, dt);
          const turnRate =
            v.y > surfY + 0.5
              ? isJet
                ? 1.75
                : isAirliner
                ? 0.82
                : 1.25
              : 1.55 * Math.min(1, Math.abs(v.speed) / 8);
          if (Math.abs(v.speed) > 0.5) {
            v.heading += v.steerAngle * turnRate * (v.speed >= 0 ? 1 : -1) * dt;
          }

          const takeoffSpd = isJet ? 30 : isAirliner ? 28 : 22;
          const airbornCapable = v.speed > takeoffSpd;
          const targetPitch =
            rampEval.onRampSurface && v.y <= surfY + 0.45 && pitchInput <= 0
              ? -rampEval.activeRampPitch
              : pitchInput !== 0 && airbornCapable
              ? pitchInput * (isJet ? 0.58 : isAirliner ? 0.34 : 0.44)
              : 0.0;
          v.pitch = THREE.MathUtils.damp(v.pitch, targetPitch, rampEval.onRampSurface ? 12 : 4.8, dt);
          v.roll = THREE.MathUtils.damp(
            v.roll,
            v.y > surfY + 0.5 ? -v.steerAngle * (isJet ? 0.78 : isAirliner ? 0.38 : 0.58) : -v.steerAngle * 0.08,
            6,
            dt
          );

          const horizSpd = v.speed * Math.cos(v.pitch);
          v.vx = THREE.MathUtils.damp(v.vx, Math.sin(v.heading) * horizSpd, 6, dt);
          v.vz = THREE.MathUtils.damp(v.vz, Math.cos(v.heading) * horizSpd, 6, dt);

          if (rampEval.launchVy > 0 && !v.onRamp) {
            v.vy = Math.max(v.vy, rampEval.launchVy);
            v.onRamp = true;
          } else if (rampEval.onRampSurface && v.y <= surfY + 0.45 && rampEval.climbVy > 0) {
            v.vy = Math.max(v.vy, rampEval.climbVy);
          } else if (airbornCapable && (pitchInput > 0 || v.y > surfY + 0.4)) {
            const liftVy = Math.sin(v.pitch) * v.speed + (pitchInput > 0 ? (isJet ? 9.5 : 5.5) : 0);
            const stallDrop = v.speed < takeoffSpd - 3 ? -7.5 : 0;
            v.vy = THREE.MathUtils.damp(v.vy, liftVy + stallDrop, 5, dt);
          } else {
            v.vy -= 18 * dt;
          }

          if (v.rig.afterburnerMats) {
            const ratio = Math.abs(v.speed) / v.maxSpeed;
            for (const mat of v.rig.afterburnerMats) {
              mat.emissiveIntensity = 1.4 + ratio * (isJet ? 6.5 : 3.2);
            }
            if (isJet && ratio > 0.55 && Math.random() < 0.65) {
              const fwdX = Math.sin(v.heading);
              const fwdZ = Math.cos(v.heading);
              this.spawnBurst(v.x - fwdX * 4.4, v.y + 1.0, v.z - fwdZ * 4.4, 0x38bdf8, 1);
            }
          }
        } else if (v.occupiedBy === 'npc') {
          if (v.y > 5) {
            v.heading += (isJet ? 0.18 : isAirliner ? 0.08 : 0.14) * dt;
            const cruiseSpd = isJet ? 84 : isAirliner ? 62 : 44;
            v.speed = THREE.MathUtils.damp(v.speed, cruiseSpd, 3, dt);
            v.vx = Math.sin(v.heading) * v.speed;
            v.vz = Math.cos(v.heading) * v.speed;
            v.vy = Math.sin(this.elapsed * 0.7) * 0.8;
            v.pitch = 0;
            v.roll = isJet ? -0.22 : -0.1;
          } else {
            v.vx *= Math.exp(-4 * dt);
            v.vz *= Math.exp(-4 * dt);
            v.vy = Math.max(0, v.vy - 18 * dt);
            v.speed = Math.hypot(v.vx, v.vz);
            v.pitch = THREE.MathUtils.damp(v.pitch, 0, 5, dt);
            v.roll = THREE.MathUtils.damp(v.roll, 0, 5, dt);
          }
        } else {
          v.vx *= Math.exp(-1.5 * dt);
          v.vz *= Math.exp(-1.5 * dt);
          v.vy -= 18 * dt;
          v.speed = Math.hypot(v.vx, v.vz);
          v.pitch = THREE.MathUtils.damp(v.pitch, rampEval.onRampSurface ? -rampEval.activeRampPitch : 0, 6, dt);
          v.roll = THREE.MathUtils.damp(v.roll, 0, 5, dt);
        }

        const nextX = v.x + v.vx * dt;
        const nextZ = v.z + v.vz * dt;
        const hit = this.resolveVehicleWorld(nextX, nextZ, v.y, v.heading, 'plane');
        if (hit.collided) {
          const vn = v.vx * hit.nx + v.vz * hit.nz;
          if (vn < -14) {
            this.applyVehicleDamage(v, -vn * 0.4);
            if (v.health <= 0) continue;
          }
          if (vn < 0) {
            v.vx -= 1.15 * vn * hit.nx;
            v.vz -= 1.15 * vn * hit.nz;
            v.vx *= 0.85;
            v.vz *= 0.85;
            v.speed = v.vx * Math.sin(v.heading) + v.vz * Math.cos(v.heading);
          }
        }
        v.x = hit.x;
        v.z = hit.z;
        const baseLandY = this.isOnLand(v.x, v.z)
          ? this.getGroundHeightAt(v.x, v.z, v.y)
          : v.kind === 'plane'
          ? -0.34
          : 0.05;
        const postRamp = this.evaluateRampForVehicle(v, baseLandY);
        const groundPlaneY = postRamp.groundY;
        v.y = THREE.MathUtils.clamp(v.y + v.vy * dt, groundPlaneY, 210);
        if (!postRamp.onRampSurface && v.y <= groundPlaneY + 0.15 && groundPlaneY <= 1.2) {
          v.onRamp = false;
        }
        if (v.y <= groundPlaneY + 0.01 && v.vy < 0) {
          v.y = groundPlaneY;
          v.vy = 0;
          if (v.occupiedBy === 'player' && v.pitch < 0 && !postRamp.onRampSurface) {
            v.pitch = 0;
          }
        }

        if (v.rig.propellerGroup) {
          const propRate = v.occupiedBy === 'player' || v.y > groundPlaneY + 0.5 ? 24 + Math.abs(v.speed) * 0.8 : 0;
          v.rig.propellerGroup.rotation.z += propRate * dt;
        }
        for (const w of v.rig.wheels) {
          if (v.y <= groundPlaneY + 0.3) w.rotation.x += v.speed * dt * 1.4;
        }
        v.rig.group.position.set(v.x, v.y, v.z);
        v.rig.group.rotation.order = 'YXZ';
        v.rig.group.rotation.y = v.heading;
        v.rig.group.rotation.x = -v.pitch;
        v.rig.group.rotation.z = v.roll;
        continue;
      }

      if (v.occupiedBy === 'player') {
        let throttle = 0;
        let steer = 0;
        if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle += 1;
        if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) throttle -= 1;
        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer += 1;
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer -= 1;
        throttle += this.virtualMoveY;
        steer -= this.virtualMoveX;

        const drifting = this.keys.has('Space') || this.virtualDrift;
        playerDrifting = drifting && Math.abs(v.speed) > 10;
        const brakeForce = v.kind === 'hypercar' ? 76 : 44;

        if (throttle > 0.05) {
          v.speed += v.accel * healthFactor * throttle * dt;
        } else if (throttle < -0.05) {
          v.speed += (v.speed > 0 ? brakeForce : 30) * throttle * dt;
        } else {
          v.speed *= Math.exp(-1.7 * dt);
        }

        if (drifting && Math.abs(v.speed) > 4) {
          v.speed *= Math.exp(-0.9 * dt);
        }

        v.speed = THREE.MathUtils.clamp(v.speed, -32, effectiveMaxSpeed);

        const highSpeedSteerScale =
          v.kind === 'hypercar'
            ? THREE.MathUtils.lerp(0.64, 0.34, Math.min(1, Math.abs(v.speed) / 115))
            : 0.62;
        const targetSteer = steer * (drifting ? 0.85 : highSpeedSteerScale);
        v.steerAngle = THREE.MathUtils.damp(v.steerAngle, targetSteer, 10, dt);

        if (Math.abs(v.speed) > 0.5) {
          const turnRate = (drifting ? 2.6 : 2.05) * (v.speed > 0 ? 1 : -1) * Math.min(1, Math.abs(v.speed) / 9);
          v.heading += v.steerAngle * turnRate * dt;
        }

        const fwdX = Math.sin(v.heading);
        const fwdZ = Math.cos(v.heading);
        const targetVx = fwdX * v.speed;
        const targetVz = fwdZ * v.speed;
        const grip = drifting ? 2.8 : v.kind === 'hypercar' ? 13.0 : 9.5;
        v.vx = THREE.MathUtils.damp(v.vx, targetVx, grip, dt);
        v.vz = THREE.MathUtils.damp(v.vz, targetVz, grip, dt);

        if (playerDrifting && v.y <= 0.08) {
          this.skidTimer += dt;
          if (this.skidTimer > 0.045) {
            this.skidTimer = 0;
            this.spawnSkidPair(v);
          }
          if (Math.random() < 0.48) {
            this.spawnBurst(v.x - fwdX * 1.6, 0.25, v.z - fwdZ * 1.6, 0xd4d4d8, 1);
          }
        }

        // Hypercar plasma afterburner intensity & supersonic trail sparks
        if (v.rig.afterburnerMats) {
          const ratio = Math.abs(v.speed) / v.maxSpeed;
          for (const mat of v.rig.afterburnerMats) {
            mat.emissiveIntensity = 1.4 + ratio * 5.2;
          }
          if (ratio > 0.72 && Math.random() < 0.55) {
            this.spawnBurst(v.x - fwdX * 2.45, v.y + 0.35, v.z - fwdZ * 2.45, 0x22d3ee, 1);
          }
        }

        v.rig.taillightMat.emissiveIntensity = throttle < 0 || drifting ? 4.8 : 1.8;
        v.rig.bodyGroup.rotation.z = THREE.MathUtils.damp(
          v.rig.bodyGroup.rotation.z,
          -v.steerAngle * (v.speed / v.maxSpeed) * 0.14,
          8,
          dt
        );
        v.rig.bodyGroup.rotation.x = THREE.MathUtils.damp(v.rig.bodyGroup.rotation.x, -throttle * 0.04, 8, dt);
      } else if (v.occupiedBy === 'npc' || v.occupiedBy === 'police') {
        const isCop = v.occupiedBy === 'police';
        if (isCop && this.wantedLevel > 0) {
          v.sirenOn = true;
          const distToPlayer = Math.hypot(this.playerX - v.x, this.playerZ - v.z);
          if (distToPlayer < 90) anySiren = true;

          const tx = this.playerX - v.x;
          const tz = this.playerZ - v.z;
          const desiredHeading = Math.atan2(tx, tz);
          const diff = Math.atan2(Math.sin(desiredHeading - v.heading), Math.cos(desiredHeading - v.heading));
          v.steerAngle = THREE.MathUtils.clamp(diff * 1.4, -0.75, 0.75);
          v.heading += v.steerAngle * 2.1 * dt;
          const chaseSpeed = distToPlayer > 22 ? 32 + this.wantedLevel * 2.5 : 22;
          v.speed = THREE.MathUtils.damp(v.speed, chaseSpeed, 4, dt);
          v.vx = Math.sin(v.heading) * v.speed;
          v.vz = Math.cos(v.heading) * v.speed;
        } else {
          v.sirenOn = false;
          const targetNode = this.world.roadNodes[v.aiTargetNodeIdx];
          const dx = targetNode.x + 3.8 - v.x;
          const dz = targetNode.z - v.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 6.5) {
            const prev = v.aiNodeIdx;
            v.aiNodeIdx = v.aiTargetNodeIdx;
            const opts = targetNode.neighbors.filter((n) => n !== prev);
            v.aiTargetNodeIdx =
              opts.length > 0 ? opts[Math.floor(Math.random() * opts.length)] : targetNode.neighbors[0];
          }
          const desiredHeading = Math.atan2(dx, dz);
          const diff = Math.atan2(Math.sin(desiredHeading - v.heading), Math.cos(desiredHeading - v.heading));
          v.heading += THREE.MathUtils.clamp(diff, -2.5 * dt, 2.5 * dt);

          // Check ahead for other vehicles to avoid rear-ending
          let blocked = false;
          const fwdX = Math.sin(v.heading);
          const fwdZ = Math.cos(v.heading);
          for (const other of this.vehicles) {
            if (other.id === v.id || other.health <= 0) continue;
            const ox = other.x - v.x;
            const oz = other.z - v.z;
            const dot = ox * fwdX + oz * fwdZ;
            if (dot > 0 && dot < 9.5) {
              const perpSq = ox * ox + oz * oz - dot * dot;
              if (perpSq < 4.5) {
                blocked = true;
                break;
              }
            }
          }
          const desiredSpd = blocked ? 0 : 13.5;
          v.speed = THREE.MathUtils.damp(v.speed, desiredSpd, blocked ? 8 : 3, dt);
          v.vx = fwdX * v.speed;
          v.vz = fwdZ * v.speed;
        }
      } else {
        v.vx *= Math.exp(-5 * dt);
        v.vz *= Math.exp(-5 * dt);
        v.speed = Math.hypot(v.vx, v.vz);
      }

      const nextX = v.x + v.vx * dt;
      const nextZ = v.z + v.vz * dt;
      const worldHit = this.resolveVehicleWorld(nextX, nextZ, v.y, v.heading, 'car');
      if (worldHit.collided) {
        const vn = v.vx * worldHit.nx + v.vz * worldHit.nz;
        if (vn < 0) {
          const impactSpeed = -vn;
          if (impactSpeed > 7) {
            if (v.occupiedBy === 'player') {
              this.audio.playImpact(Math.min(2.0, impactSpeed / 22));
              this.camShake = Math.max(this.camShake, Math.min(0.6, impactSpeed / 52));
            }
            this.spawnBurst(
              worldHit.x - worldHit.nx * 1.1,
              v.y + 0.7,
              worldHit.z - worldHit.nz * 1.1,
              0xfbbf24,
              4
            );
            this.applyVehicleDamage(v, impactSpeed * 0.42);
            if (v.health <= 0) continue;
          }
          const restitution = 0.22;
          v.vx -= (1 + restitution) * vn * worldHit.nx;
          v.vz -= (1 + restitution) * vn * worldHit.nz;
          v.vx *= 0.88;
          v.vz *= 0.88;
          v.speed = v.vx * Math.sin(v.heading) + v.vz * Math.cos(v.heading);
        }
        if (v.occupiedBy === 'police' || v.occupiedBy === 'npc') {
          v.aiStuckTimer += dt;
          if (v.aiStuckTimer > 0.4) {
            v.heading += 0.9 * dt * 10;
            v.aiStuckTimer = 0;
          }
        }
      } else {
        v.aiStuckTimer = Math.max(0, v.aiStuckTimer - dt);
      }
      v.x = worldHit.x;
      v.z = worldHit.z;

      // Multi-sphere hull vehicle-to-vehicle collision with momentum impulse & car crash damage
      for (const other of this.vehicles) {
        if (other.id <= v.id || other.health <= 0) continue;
        if (Math.abs(v.y - other.y) > 1.9) continue;

        const fwdAx = Math.sin(v.heading);
        const fwdAz = Math.cos(v.heading);
        const fwdBx = Math.sin(other.heading);
        const fwdBz = Math.cos(other.heading);
        const hullRadius = 1.08;
        const minHullDist = hullRadius * 2;

        let bestPen = 0;
        let bestNx = 0;
        let bestNz = 0;
        for (const offA of [-1.15, 0, 1.15]) {
          const ax = v.x + fwdAx * offA;
          const az = v.z + fwdAz * offA;
          for (const offB of [-1.15, 0, 1.15]) {
            const bx = other.x + fwdBx * offB;
            const bz = other.z + fwdBz * offB;
            const dx = bx - ax;
            const dz = bz - az;
            const distSq = dx * dx + dz * dz;
            if (distSq < minHullDist * minHullDist) {
              const dist = Math.sqrt(distSq) || 0.001;
              const pen = minHullDist - dist;
              if (pen > bestPen) {
                bestPen = pen;
                bestNx = dx / dist;
                bestNz = dz / dist;
              }
            }
          }
        }

        if (bestPen > 0) {
          const push = bestPen * 0.5;
          v.x -= bestNx * push;
          v.z -= bestNz * push;
          other.x += bestNx * push;
          other.z += bestNz * push;

          const rvn = (other.vx - v.vx) * bestNx + (other.vz - v.vz) * bestNz;
          if (rvn < 0) {
            const impulse = -(1 + 0.35) * rvn * 0.5;
            v.vx -= impulse * bestNx;
            v.vz -= impulse * bestNz;
            other.vx += impulse * bestNx;
            other.vz += impulse * bestNz;
            v.speed = v.vx * fwdAx + v.vz * fwdAz;
            other.speed = other.vx * fwdBx + other.vz * fwdBz;

            const impactMag = -rvn;
            if (impactMag > 8) {
              this.spawnBurst((v.x + other.x) * 0.5, v.y + 0.7, (v.z + other.z) * 0.5, 0xfbbf24, 5);
              this.applyVehicleDamage(v, impactMag * 0.36);
              this.applyVehicleDamage(other, impactMag * 0.42);
              if (v.occupiedBy === 'player' || other.occupiedBy === 'player') {
                this.audio.playImpact(Math.min(2.0, impactMag / 22));
                this.camShake = Math.max(this.camShake, Math.min(0.55, impactMag / 45));
                if (other.occupiedBy === 'police' || v.occupiedBy === 'police') {
                  this.addWanted(1);
                }
              }
            }
          }

          // Re-clamp both vehicles against world buildings/obstacles after separation
          const reA = this.resolveVehicleWorld(v.x, v.z, v.y, v.heading, 'car');
          v.x = reA.x;
          v.z = reA.z;
          const reB = this.resolveVehicleWorld(other.x, other.z, other.y, other.heading, other.kind === 'boat' ? 'boat' : other.kind === 'plane' ? 'plane' : 'car');
          other.x = reB.x;
          other.z = reB.z;
        }
      }
      if (v.health <= 0) continue;

      // Knock down & drive right over fire hydrants and streetlamps
      const vFwdX = Math.sin(v.heading);
      const vFwdZ = Math.cos(v.heading);
      const vSpeedMag = Math.hypot(v.vx, v.vz);
      for (const k of this.world.knockables) {
        if (k.knocked || v.y >= k.height) continue;
        let hitProp = false;
        for (const off of [-1.2, 0, 1.2]) {
          const sx = v.x + vFwdX * off;
          const sz = v.z + vFwdZ * off;
          if ((sx - k.x) ** 2 + (sz - k.z) ** 2 < (k.radius + 1.04) ** 2) {
            hitProp = true;
            break;
          }
        }
        if (hitProp) {
          const dx = vSpeedMag > 1.2 ? v.vx : k.x - v.x;
          const dz = vSpeedMag > 1.2 ? v.vz : k.z - v.z;
          this.knockDownProp(k, dx, dz, vSpeedMag, v);
          if (v.health <= 0) break;
        }
      }
      if (v.health <= 0) continue;

      // Engine Smoke / Critical Fire & Vice Customs Drive-Through Repair Bay
      const hpRatio = v.health / v.maxHealth;
      if (hpRatio < 0.55) {
        v.smokeTimer -= dt;
        if (v.smokeTimer <= 0) {
          v.smokeTimer = hpRatio < 0.22 ? 0.08 : 0.14;
          const fwdX = Math.sin(v.heading);
          const fwdZ = Math.cos(v.heading);
          const hoodX = v.x + fwdX * 1.45;
          const hoodZ = v.z + fwdZ * 1.45;
          this.spawnBurst(hoodX, v.y + 0.95, hoodZ, hpRatio < 0.22 ? 0x18181b : 0x64748b, 1);
          if (hpRatio < 0.22) {
            this.spawnBurst(hoodX, v.y + 1.0, hoodZ, 0xf97316, 1);
          }
        }
        if (hpRatio < 0.14) {
          this.applyVehicleDamage(v, dt * 1.4);
          if (v.health <= 0) continue;
        }
      }

      if (v.occupiedBy === 'player' && v.health < v.maxHealth) {
        for (const pad of this.world.repairPads) {
          if (Math.hypot(v.x - pad.x, v.z - pad.z) < pad.radius) {
            this.repairVehicle(v);
            break;
          }
        }
      }

      const baseGroundY = this.getGroundHeightAt(v.x, v.z, v.y);
      const rampEval = this.evaluateRampForVehicle(v, baseGroundY);
      const groundY = rampEval.groundY;
      const activeRampPitch = rampEval.activeRampPitch;
      let launchedThisFrame = false;

      if (rampEval.launchVy > 0 && !v.onRamp) {
        v.vy = Math.max(v.vy, rampEval.launchVy);
        v.onRamp = true;
        launchedThisFrame = true;
      } else if (rampEval.onRampSurface && v.y <= groundY + 0.45 && rampEval.climbVy > 0) {
        v.vy = Math.max(v.vy, rampEval.climbVy);
      }

      if (!launchedThisFrame && !rampEval.onRampSurface && v.y <= groundY + 0.15 && groundY <= 1.2) {
        v.onRamp = false;
      }

      v.vy -= 22 * dt;
      v.y += v.vy * dt;
      if (v.y <= groundY) {
        if (v.wasAirborne && v.airTime > 0.72 && v.occupiedBy === 'player') {
          const bonus = Math.round(v.airTime * 450);
          this.cash += bonus;
          this.totalRespect += 120;
          this.stuntsCount++;
          this.camShake = Math.max(this.camShake, 0.38);
          this.audio.playChime(true);
          this.showToast(`INSANE STUNT BONUS! +$${bonus}`, 'emerald');
          if (this.mission.active && this.mission.id === 'stunt_jump') {
            this.mission.progress++;
            if (this.mission.progress >= this.mission.total) {
              this.completeMission();
            }
          }
        }
        v.y = groundY;
        v.vy = 0;
        v.airTime = 0;
        v.wasAirborne = false;
      } else {
        v.airTime += dt;
        if (v.y > groundY + 0.6) v.wasAirborne = true;
      }

      for (const w of v.rig.wheels) {
        w.rotation.x += v.speed * dt * 1.4;
      }
      for (const pivot of v.rig.frontSteerPivots) {
        pivot.rotation.y = v.steerAngle;
      }

      if (v.rig.lightbarRed && v.rig.lightbarBlue) {
        const flash = Math.floor(this.elapsed * 10) % 2 === 0;
        (v.rig.lightbarRed.material as THREE.MeshStandardMaterial).emissiveIntensity = v.sirenOn
          ? flash
            ? 5.2
            : 0.3
          : 0.4;
        (v.rig.lightbarBlue.material as THREE.MeshStandardMaterial).emissiveIntensity = v.sirenOn
          ? !flash
            ? 5.2
            : 0.3
          : 0.4;
      }

      v.rig.group.position.set(v.x, v.y, v.z);
      v.rig.group.rotation.y = v.heading;
      const targetPitchX =
        v.y <= groundY + 0.25 && activeRampPitch !== 0
          ? activeRampPitch
          : v.y > groundY + 0.25
          ? THREE.MathUtils.clamp(-v.vy * 0.025 * (v.speed >= 0 ? 1 : -1), -0.35, 0.35)
          : 0;
      v.rig.group.rotation.x = THREE.MathUtils.damp(v.rig.group.rotation.x, targetPitchX, 14, dt);
    }

    const activeSpd = this.activeVehicle ? Math.abs(this.activeVehicle.speed) : 0;
    this.audio.updateDriving(
      !!this.activeVehicle,
      activeSpd,
      playerDrifting,
      anySiren || this.wantedLevel > 0,
      this.elapsed,
      this.activeVehicle?.kind
    );
  }

  private updatePeds(dt: number): void {
    for (const ped of this.peds) {
      if (!ped.alive) {
        ped.respawnTimer -= dt;
        if (ped.respawnTimer <= 0) {
          ped.alive = true;
          ped.health = 50;
          ped.fleeing = false;
          ped.cowerTimer = 0;
          ped.idleTimer = 0;
          ped.speed = ped.baseSpeed;
          ped.rig.group.rotation.x = 0;
          ped.rig.group.position.y = 0.16;
        }
        continue;
      }

      if (this.activeVehicle && Math.abs(this.activeVehicle.speed) > 9) {
        const dSq = (ped.x - this.activeVehicle.x) ** 2 + (ped.z - this.activeVehicle.z) ** 2;
        if (dSq < 2.2 * 2.2) {
          ped.alive = false;
          ped.respawnTimer = 15;
          ped.rig.group.rotation.x = Math.PI / 2;
          ped.rig.group.position.y = 0.25;
          animateCharacterRig(ped.rig, 0, 0);
          this.spawnBurst(ped.x, 1.0, ped.z, 0xef4444, 6);
          this.audio.playImpact(1.1);
          this.addWanted(1);
          continue;
        }
      }

      // Check for nearby speeding cars to realistically dodge out of the way!
      let dodgingCar = false;
      for (const v of this.vehicles) {
        if (v.health <= 0 || Math.abs(v.speed) < 11) continue;
        const dx = ped.x - v.x;
        const dz = ped.z - v.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < 12 * 12) {
          const d = Math.sqrt(dSq) || 0.001;
          ped.heading = Math.atan2(dx / d, dz / d);
          ped.fleeing = true;
          ped.cowerTimer = 0.8;
          ped.idleTimer = 0;
          dodgingCar = true;
          break;
        }
      }

      if (ped.cowerTimer > 0) ped.cowerTimer = Math.max(0, ped.cowerTimer - dt);

      ped.dirTimer -= dt;
      if (ped.fleeing) {
        if (!dodgingCar) {
          ped.heading = Math.atan2(ped.x - this.playerX, ped.z - this.playerZ);
        }
        ped.speed = 5.9;
        ped.idleTimer = 0;
      } else if (ped.idleTimer > 0) {
        ped.idleTimer -= dt;
        ped.speed = 0;
      } else {
        ped.speed = ped.baseSpeed;
        if (ped.dirTimer <= 0) {
          if (Math.random() < 0.28) {
            ped.idleTimer = 1.6 + Math.random() * 2.8;
            ped.dirTimer = 4 + Math.random() * 5;
          } else {
            ped.heading += (Math.random() - 0.5) * 1.4;
            ped.dirTimer = 3.5 + Math.random() * 4.5;
          }
        }
      }

      let nx = ped.x + Math.sin(ped.heading) * ped.speed * dt;
      let nz = ped.z + Math.cos(ped.heading) * ped.speed * dt;

      // Pedestrians cannot walk through parked or slow vehicles
      for (const v of this.vehicles) {
        if (v.health <= 0 || Math.abs(v.y - ped.y) > 1.8) continue;
        const hit = this.resolveCircleOBB(nx, nz, 0.45, v.x, v.z, 1.05, 2.15, v.heading);
        if (hit.collided) {
          nx = hit.x;
          nz = hit.z;
          ped.heading += Math.PI * 0.65;
        }
      }

      // Soft separation from other pedestrians
      for (const other of this.peds) {
        if (other.id <= ped.id || !other.alive) continue;
        const dx = nx - other.x;
        const dz = nz - other.z;
        const dSq = dx * dx + dz * dz;
        const minD = 0.9;
        if (dSq < minD * minD) {
          const d = Math.sqrt(dSq) || 0.001;
          const push = (minD - d) * 0.5;
          nx += (dx / d) * push;
          nz += (dz / d) * push;
          other.x -= (dx / d) * push;
          other.z -= (dz / d) * push;
        }
      }

      const res = this.resolveCollisions(nx, nz, 0.45, ped.y);
      if (res.collided) {
        ped.heading += Math.PI * 0.72;
      }
      ped.x = res.x;
      ped.z = res.z;

      const moveNorm = ped.speed > 0.1 ? (ped.fleeing ? 1.0 : 0.48) : 0;
      if (moveNorm > 0) {
        ped.walkPhase += dt * (ped.fleeing ? 13 : 6.2);
      }

      animateCharacterRig(ped.rig, ped.walkPhase, moveNorm, {
        aiming: ped.isPolice && this.wantedLevel > 0,
        gunStance: ped.isPolice && this.wantedLevel > 0,
        weapon: 'pistol',
        cowering: ped.fleeing && ped.cowerTimer > 0,
        idleTime: this.elapsed,
        seed: ped.id,
      });

      ped.rig.group.position.set(ped.x, Math.max(0.16, this.getGroundHeightAt(ped.x, ped.z, ped.y)), ped.z);
      ped.rig.group.rotation.y = ped.heading;
    }
  }

  private updateWantedAndMissions(dt: number): void {
    if (this.wantedLevel > 0) {
      let nearestCopDist = Infinity;
      for (const v of this.vehicles) {
        if (v.occupiedBy === 'police' && v.health > 0) {
          const d = Math.hypot(v.x - this.playerX, v.z - this.playerZ);
          if (d < nearestCopDist) nearestCopDist = d;
          if (d < 16 && Math.random() < 0.03 * this.wantedLevel) {
            this.takeDamage(4);
          }
        }
      }

      const playerSpeed = this.activeVehicle ? Math.abs(this.activeVehicle.speed) : 5;
      if (nearestCopDist < 7.5 && playerSpeed < 4.5) {
        this.bustProgress += dt;
        if (this.bustProgress > 3.2) {
          this.busted = true;
          this.releasePointerLock();
          this.audio.playChime(false);
        }
      } else {
        this.bustProgress = Math.max(0, this.bustProgress - dt * 1.5);
      }

      if (nearestCopDist > 48) {
        this.wantedEscapeTimer += dt;
        if (this.wantedEscapeTimer >= 8.0) {
          this.wantedLevel = 0;
          this.wantedEscapeTimer = 0;
          this.cash += 350;
          this.totalRespect += 150;
          this.audio.playChime(true);
          this.showToast('Escaped Vice PD! +$350', 'emerald');
          for (const v of this.vehicles) {
            if (v.occupiedBy === 'police') v.sirenOn = false;
          }
          if (this.mission.active && this.mission.id === 'wanted_escape') {
            this.completeMission();
          }
        }
      } else {
        this.wantedEscapeTimer = 0;
      }
    }

    if (this.mission.active) {
      this.mission.timeLeft -= dt;
      this.missionBeacon.rotation.y += dt * 1.8;

      if (this.mission.targetX !== null && this.mission.targetZ !== null) {
        const d = Math.hypot(this.playerX - this.mission.targetX, this.playerZ - this.mission.targetZ);
        if (d < 6.0 && this.mission.id !== 'stunt_jump') {
          this.mission.progress++;
          this.audio.playChime(true);
          if (this.mission.progress >= this.mission.total) {
            this.completeMission();
          } else {
            const nextPt = this.missionWaypoints[this.mission.progress];
            if (nextPt) {
              this.setMissionTarget(nextPt[0], nextPt[1]);
              this.showToast(`Checkpoint ${this.mission.progress}/${this.mission.total}`, 'cyan');
            }
          }
        }
      }

      if (this.mission.active && this.mission.timeLeft <= 0) {
        if (this.mission.id === 'wanted_escape') {
          this.completeMission();
        } else {
          this.mission.active = false;
          this.missionBeacon.visible = false;
          this.audio.playChime(false);
          this.showToast(`Gig Failed: ${this.mission.title}`, 'pink');
        }
      }
    }

    // Island Discovery Milestones
    const curIsland = this.getIslandAt(this.playerX, this.playerZ);
    if (curIsland && this.playerY < 8) {
      if (curIsland === this.world.islands[0] && !this.discoveredIsland) {
        this.discoveredIsland = true;
        this.cash += 5000;
        this.totalRespect += 750;
        this.audio.playChime(true);
        this.showToast(`DISCOVERED: ${curIsland.name}! +$5,000 & +750 Respect`, 'emerald');
        this.pushChatMessage('System', 'system', `Charted ${curIsland.name} (+$5,000).`);
      } else if (curIsland === this.world.islands[1] && !this.discoveredCayoIsland) {
        this.discoveredCayoIsland = true;
        this.cash += 5500;
        this.totalRespect += 850;
        this.audio.playChime(true);
        this.showToast(`DISCOVERED: ${curIsland.name}! +$5,500 & +850 Respect`, 'emerald');
        this.pushChatMessage('System', 'system', `Charted ${curIsland.name}! Watch out for rival treasure hunters.`);
      }
    }

    // Progressive hints guiding players toward the hidden hypercar
    this.playTimeSinceStart += dt;
    if (!this.discoveredHypercar) {
      const hs = this.world.hypercarSpawn;
      const distToHidden = Math.hypot(this.playerX - hs.x, this.playerZ - hs.z);
      if (this.hypercarHintStage === 0 && this.playTimeSinceStart > 5.5 && this.toastTimer <= 0) {
        this.hypercarHintStage = 1;
        this.showToast('Street Rumor: A 295 MPH car is hidden in NW Downtown — check the cyan ? zone on radar!', 'cyan');
      } else if (this.hypercarHintStage < 2 && distToHidden < 58) {
        this.hypercarHintStage = 2;
        this.showToast('Signal Close: Look between the shipping containers behind the NW Downtown towers!', 'cyan');
      } else if (this.hypercarHintStage < 3 && distToHidden < 21) {
        this.hypercarHintStage = 3;
        this.showToast('Found the Unmarked Bunker — look inside for the 295 MPH Valkyrie Apex X-6!', 'cyan');
      }
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toast = null;
    }
  }

  private updateTreasureAndHunters(dt: number): void {
    const spot = this.world.treasureSpots[this.treasureSpotIdx];

    // Respawn / relocate treasure chest after being claimed
    if (this.treasureOpened) {
      this.treasureRespawnTimer -= dt;
      if (this.treasureRespawnTimer <= 0) {
        this.treasureSpotIdx = (this.treasureSpotIdx + 1) % this.world.treasureSpots.length;
        const nextSpot = this.world.treasureSpots[this.treasureSpotIdx];
        this.treasureOpened = false;
        this.treasureHolder = null;
        this.world.treasureChest.group.position.set(nextSpot.x, nextSpot.y, nextSpot.z);
        for (const h of this.hunters) {
          h.carryingLoot = false;
          if (h.alive) {
            h.state = this.isOnLand(h.x, h.z) ? 'seeking' : 'boating';
            h.skiffMesh.visible = h.state === 'boating';
          }
        }
        this.showToast(`New Treasure Chest sighted at ${nextSpot.label}!`, 'amber');
        this.pushChatMessage('System', 'system', `New Gold Treasure Chest spotted at ${nextSpot.label}!`);
      }
    } else {
      // Check if player walks up to open the real 3D Treasure Chest
      const distPlayer = Math.hypot(this.playerX - spot.x, this.playerZ - spot.z);
      if (distPlayer < 3.4 && Math.abs(this.playerY - spot.y) < 3.2 && !this.activeVehicle) {
        this.treasureOpened = true;
        this.treasureHolder = this.playerCharacter === 'lucia' ? 'Lucia' : 'Jason';
        this.treasureRespawnTimer = 34;
        this.cash += 15000;
        this.totalRespect += 1000;
        this.audio.playChime(true);
        this.spawnBurst(spot.x, spot.y + 0.9, spot.z, 0xfde047, 18);
        this.spawnBurst(spot.x, spot.y + 1.2, spot.z, 0x10b981, 10);
        this.showToast('TREASURE CHEST UNLOCKED! +$15,000 & +1,000 Respect', 'emerald');
        this.pushChatMessage('System', 'system', `${this.treasureHolder} cracked the Gold Chest at ${spot.label}! (+$15,000)`);
      }
    }

    // Throttle heavy AI pathfinding, land/collision checks & chatter updates to ~10 Hz
    this.hunterAiTimer += dt;
    const runAiStep = this.hunterAiTimer >= 0.1;
    const aiDt = runAiStep ? this.hunterAiTimer : 0;
    if (runAiStep) this.hunterAiTimer = 0;

    // Update 4 Rival AI Treasure Hunters racing via skiffs and on foot
    for (const h of this.hunters) {
      if (!h.alive) {
        h.respawnTimer -= dt;
        if (h.respawnTimer <= 0) {
          const spawnIsl = this.world.islands[1];
          h.alive = true;
          h.health = 85;
          h.carryingLoot = false;
          h.x = spawnIsl.x - 102;
          h.z = spawnIsl.z + (h.id % 2 === 0 ? -36 : 36);
          h.y = -0.12;
          h.state = 'boating';
          h.speed = 17.5;
          h.skiffMesh.visible = true;
          h.rig.group.rotation.x = 0;
        }
        continue;
      }

      // Knocked down if rammed by player's fast car
      if (this.activeVehicle && Math.abs(this.activeVehicle.speed) > 9 && !this.isAircraft(this.activeVehicle.kind)) {
        const dSq = (h.x - this.activeVehicle.x) ** 2 + (h.z - this.activeVehicle.z) ** 2;
        if (dSq < 2.4 * 2.4 && Math.abs(h.y - this.activeVehicle.y) < 2.2) {
          h.alive = false;
          h.respawnTimer = 26;
          h.skiffMesh.visible = false;
          h.rig.group.rotation.x = Math.PI / 2;
          h.rig.group.position.y = Math.max(0.25, h.y + 0.25);
          this.spawnBurst(h.x, h.y + 1.0, h.z, 0xef4444, 6);
          this.audio.playImpact(1.1);
          if (h.carryingLoot) {
            h.carryingLoot = false;
            this.cash += 7500;
            this.showToast(`Recovered Treasure Loot from ${h.name}! +$7,500`, 'emerald');
            this.pushChatMessage('System', 'system', `${h.name} was knocked down — recovered $7,500 loot!`);
          }
          continue;
        }
      }

      const distPlayerSq = (this.playerX - h.x) ** 2 + (this.playerZ - h.z) ** 2;
      const isNearPlayer = distPlayerSq < 110 * 110;

      if (runAiStep) {
        const targetX = h.carryingLoot ? 844 : spot.x;
        const targetZ = h.carryingLoot ? 220 : spot.z;
        const dx = targetX - h.x;
        const dz = targetZ - h.z;
        const dist = Math.hypot(dx, dz) || 0.001;
        const onDryLand = this.isOnLand(h.x, h.z);

        if (!onDryLand) {
          h.state = 'boating';
          h.skiffMesh.visible = true;
          const desiredAngle = Math.atan2(dx, dz);
          const diff = Math.atan2(Math.sin(desiredAngle - h.heading), Math.cos(desiredAngle - h.heading));
          h.heading += diff * Math.min(1, aiDt * 3.5);
          h.speed = 17.5;
          h.y = -0.12 + Math.sin(this.elapsed * 2.0 + h.id) * 0.06;
        } else {
          h.state = h.carryingLoot ? 'fleeing_loot' : 'seeking';
          h.skiffMesh.visible = false;

          if (distPlayerSq < 16 * 16 && !this.activeVehicle) {
            h.shootCooldown -= aiDt;
            if (h.shootCooldown <= 0) {
              h.shootCooldown = 1.65;
              if (Math.random() < 0.45) {
                this.takeDamage(5);
              }
            }
          }

          if (dist > 1.8) {
            const desiredAngle = Math.atan2(dx, dz);
            const diff = Math.atan2(Math.sin(desiredAngle - h.heading), Math.cos(desiredAngle - h.heading));
            h.heading += diff * Math.min(1, aiDt * 5.0);
            h.speed = h.carryingLoot ? 5.2 : 4.2;
            const res = this.resolveCollisions(h.x, h.z, 0.48, h.y);
            if (res.collided) {
              h.heading += 0.85;
              h.x = res.x;
              h.z = res.z;
            }
          } else {
            h.speed = 0;
            if (!this.treasureOpened && !h.carryingLoot) {
              this.treasureOpened = true;
              this.treasureHolder = h.name;
              this.treasureRespawnTimer = 40;
              h.carryingLoot = true;
              h.state = 'fleeing_loot';
              this.spawnBurst(spot.x, spot.y + 0.9, spot.z, 0xfbbf24, 14);
              this.showToast(`${h.name} opened the Treasure Chest first! Stop them for $7,500 bounty!`, 'pink');
              this.pushChatMessage(h.name, 'hunter', `Got the chest at ${spot.label}! Catch me if you can!`);
            }
          }
          h.y = Math.max(0.16, this.getGroundHeightAt(h.x, h.z, h.y));
        }

        // Occasional live hunter radio chatter (deferred to regular HUD push, never forces extra React render)
        h.chatterTimer -= aiDt;
        if (h.chatterTimer <= 0) {
          h.chatterTimer = 28 + Math.random() * 18;
          if (!this.treasureOpened && Math.random() < 0.6) {
            const lines = [
              `Closing in on ${spot.islandName} — treasure beacon is bright!`,
              `Watch the reefs around ${spot.islandName}, taking the fast route!`,
              `Almost at ${spot.label}! Who's racing me for the $15k gold?`,
            ];
            this.pushChatMessage(h.name, 'hunter', lines[Math.floor(Math.random() * lines.length)], false);
          }
        }
      }

      // Lightweight per-frame kinematic advance
      if (h.speed > 0.05) {
        h.x += Math.sin(h.heading) * h.speed * dt;
        h.z += Math.cos(h.heading) * h.speed * dt;
      }

      if (isNearPlayer) {
        if (h.state === 'boating') {
          animateCharacterRig(h.rig, 0, 0, { idleTime: this.elapsed, seed: h.id });
        } else if (h.speed > 0.05) {
          h.walkPhase += dt * 9.5;
          animateCharacterRig(h.rig, h.walkPhase, 0.85, {
            aiming: distPlayerSq < 16 * 16,
            gunStance: distPlayerSq < 22 * 22,
            weapon: 'pistol',
            seed: h.id,
          });
        } else {
          animateCharacterRig(h.rig, 0, 0, {
            aiming: distPlayerSq < 16 * 16,
            gunStance: true,
            weapon: 'pistol',
            seed: h.id,
          });
        }
      }

      h.rig.group.position.set(h.x, h.y, h.z);
      h.rig.group.rotation.y = h.heading;
    }
  }

  private completeMission(): void {
    const reward = this.mission.reward;
    const title = this.mission.title;
    this.cash += reward;
    this.totalRespect += 350;
    this.mission.active = false;
    this.mission.targetX = null;
    this.mission.targetZ = null;
    this.missionBeacon.visible = false;
    this.audio.playChime(true);
    this.showToast(`GIG PASSED: ${title} (+$${reward.toLocaleString()})`, 'emerald');
  }

  private takeDamage(amount: number): void {
    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, amount);
      this.armor -= absorbed;
      amount -= absorbed;
    }
    this.health = Math.max(0, this.health - amount);
    this.camShake = Math.max(this.camShake, 0.25);
    if (this.health <= 0 && !this.wasted) {
      this.wasted = true;
      this.releasePointerLock();
      this.audio.playChime(false);
    }
  }

  private getIslandAt(x: number, z: number) {
    for (const isl of this.world.islands) {
      const normSq = ((x - isl.x) / isl.radiusX) ** 2 + ((z - isl.z) / isl.radiusZ) ** 2;
      const dock = isl.dockBounds;
      const onDock = x >= dock.minX && x <= dock.maxX && z >= dock.minZ && z <= dock.maxZ;
      if (normSq <= 1.0 || onDock) return isl;
    }
    return null;
  }

  private isOnIsland(x: number, z: number): boolean {
    return this.getIslandAt(x, z) !== null;
  }

  private isOnMainland(x: number, z: number): boolean {
    const mb = this.world.mainlandBounds;
    return x >= mb.minX && x <= mb.maxX && z >= mb.minZ && z <= mb.maxZ;
  }

  private isOnLand(x: number, z: number): boolean {
    const pier = this.world.pierBounds;
    const onPier = x >= pier.minX - 3 && x <= pier.maxX && z >= pier.minZ && z <= pier.maxZ;
    return this.isOnMainland(x, z) || onPier || this.isOnIsland(x, z);
  }

  private evaluateRampForVehicle(
    v: VehicleEntity,
    baseGroundY: number
  ): { groundY: number; activeRampPitch: number; climbVy: number; launchVy: number; onRampSurface: boolean } {
    let groundY = baseGroundY;
    let activeRampPitch = 0;
    let climbVy = 0;
    let launchVy = 0;
    let onRampSurface = false;

    const halfWB = v.kind === 'airliner' ? 4.0 : v.kind === 'jet' ? 2.4 : v.kind === 'plane' ? 1.8 : 1.45;
    const fwdX = Math.sin(v.heading);
    const fwdZ = Math.cos(v.heading);

    for (const ramp of this.world.ramps) {
      const cos = Math.cos(ramp.angleY);
      const sin = Math.sin(ramp.angleY);
      const halfL = ramp.length * 0.5;
      const halfW = ramp.width * (this.isAircraft(v.kind) ? 0.65 : 0.58);

      for (const sampleOff of [-halfWB, 0, halfWB]) {
        const sx = v.x + fwdX * sampleOff;
        const sz = v.z + fwdZ * sampleOff;
        const dx = sx - ramp.x;
        const dz = sz - ramp.z;
        const lx = dx * cos - dz * sin;
        const lz = dx * sin + dz * cos;

        if (Math.abs(lx) < halfW && Math.abs(lz) < halfL * 1.06) {
          const distRatio = Math.abs(lz) / halfL;
          const slopeFrac = THREE.MathUtils.clamp((1 - distRatio) / 0.86, 0, 1);
          const surfY = ramp.baseY + slopeFrac * ramp.height;
          // Robust approach check: fast cars & planes cleanly climb from ramp entry without tunneling under!
          if (v.y >= surfY - 1.45 || v.y <= ramp.baseY + 1.35 || distRatio > 0.64) {
            onRampSurface = true;
            if (surfY > groundY) {
              groundY = surfY;
            }
            if (distRatio > 0.12) {
              const slopeTan = ramp.height / (halfL * 0.86);
              const gradLocalZ = lz < 0 ? slopeTan : -slopeTan;
              const worldGradX = sin * gradLocalZ;
              const worldGradZ = cos * gradLocalZ;
              const carPitchUp = worldGradX * fwdX + worldGradZ * fwdZ;
              const pitchCand = -Math.atan(carPitchUp);
              if (Math.abs(pitchCand) > Math.abs(activeRampPitch)) {
                activeRampPitch = pitchCand;
              }
              if (carPitchUp > 0 && v.speed > 2) {
                climbVy = Math.max(climbVy, carPitchUp * Math.abs(v.speed) * 1.05);
              }
            }
            if (distRatio < 0.28 && Math.abs(v.speed) > 10) {
              const maxLaunch = v.kind === 'jet' ? 24 : v.kind === 'hypercar' ? 20 : 16.5;
              launchVy = Math.max(launchVy, Math.min(maxLaunch, Math.max(6.5, Math.abs(v.speed) * 0.36)));
            }
          }
        }
      }
    }

    return { groundY, activeRampPitch, climbVy, launchVy, onRampSurface };
  }

  private getGroundHeightAt(x: number, z: number, currentY: number): number {
    let groundY = this.isOnLand(x, z) ? 0 : -0.58;

    // Marina Pier deck & timber entry ramp
    const pier = this.world.pierBounds;
    if (z >= pier.minZ && z <= pier.maxZ && x >= pier.minX - 3 && x <= pier.maxX) {
      if (x < 122.2) {
        const t = THREE.MathUtils.clamp((x - (pier.minX - 3)) / 3.7, 0, 1);
        groundY = Math.max(groundY, t * pier.topY);
      } else {
        groundY = Math.max(groundY, pier.topY);
      }
    }

    // All Offshore Islands terrain plateau, docks & airstrips
    for (const isl of this.world.islands) {
      const d = isl.dockBounds;
      if (x >= d.minX && x <= d.maxX && z >= d.minZ && z <= d.maxZ) {
        groundY = Math.max(groundY, d.topY);
      }
      const normR = Math.hypot((x - isl.x) / isl.radiusX, (z - isl.z) / isl.radiusZ);
      if (normR <= 1.0) {
        const h = normR < 0.78 ? isl.groundY : THREE.MathUtils.lerp(isl.groundY, 0.12, (normR - 0.78) / 0.22);
        groundY = Math.max(groundY, h);
      }
      const air = isl.airstripBounds;
      if (x >= air.minX && x <= air.maxX && z >= air.minZ && z <= air.maxZ) {
        groundY = Math.max(groundY, air.topY);
      }
    }

    // All Mainland Airstrips & International Airport
    for (const mw of this.world.mainlandAirstrips) {
      if (x >= mw.minX && x <= mw.maxX && z >= mw.minZ && z <= mw.maxZ) {
        groundY = Math.max(groundY, mw.topY);
      }
    }

    // Vice Plaza raised circular terrace
    const plazaDist = Math.hypot(x - -20, z - -20);
    if (plazaDist < 13.0) {
      groundY = Math.max(groundY, plazaDist > 12.1 ? 0.3 : 0.56);
    }

    // Enterable Building Interior Floors
    for (const iz of this.world.interiors) {
      if (x >= iz.minX - 0.85 && x <= iz.maxX + 0.85 && z >= iz.minZ - 0.85 && z <= iz.maxZ + 0.85) {
        groundY = Math.max(groundY, iz.floorY);
      }
    }

    // Bidirectional Stunt & Takeoff Ramps (seated cleanly at ramp.baseY)
    for (const ramp of this.world.ramps) {
      const dx = x - ramp.x;
      const dz = z - ramp.z;
      const cos = Math.cos(ramp.angleY);
      const sin = Math.sin(ramp.angleY);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) < ramp.width * 0.56 && Math.abs(lz) < ramp.length * 0.54) {
        const distRatio = Math.abs(lz) / (ramp.length * 0.5);
        const slopeFrac = THREE.MathUtils.clamp((1 - distRatio) / 0.86, 0, 1);
        const surfY = ramp.baseY + slopeFrac * ramp.height;
        if (currentY >= surfY - 1.25 || currentY <= ramp.baseY + 0.95 || distRatio > 0.68) {
          groundY = Math.max(groundY, surfY);
        }
      }
    }

    return groundY;
  }

  private resolveCircleOBB(
    rx: number,
    rz: number,
    radius: number,
    cx: number,
    cz: number,
    halfW: number,
    halfL: number,
    heading: number
  ): { x: number; z: number; nx: number; nz: number; collided: boolean } {
    const dx = rx - cx;
    const dz = rz - cz;
    const cos = Math.cos(heading);
    const sin = Math.sin(heading);
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;

    const clx = THREE.MathUtils.clamp(lx, -halfW, halfW);
    const clz = THREE.MathUtils.clamp(lz, -halfL, halfL);
    const dlx = lx - clx;
    const dlz = lz - clz;
    const dSq = dlx * dlx + dlz * dlz;

    if (dSq >= radius * radius) {
      return { x: rx, z: rz, nx: 0, nz: 0, collided: false };
    }

    let nlx = 0;
    let nlz = 0;
    let pen = 0;

    if (dSq > 1e-8) {
      const d = Math.sqrt(dSq);
      nlx = dlx / d;
      nlz = dlz / d;
      pen = radius - d;
    } else {
      const distLeft = lx + halfW;
      const distRight = halfW - lx;
      const distBack = lz + halfL;
      const distFront = halfL - lz;
      const m = Math.min(distLeft, distRight, distBack, distFront);
      if (m === distLeft) {
        nlx = -1;
        pen = distLeft + radius;
      } else if (m === distRight) {
        nlx = 1;
        pen = distRight + radius;
      } else if (m === distBack) {
        nlz = -1;
        pen = distBack + radius;
      } else {
        nlz = 1;
        pen = distFront + radius;
      }
    }

    const wnx = nlx * cos + nlz * sin;
    const wnz = -nlx * sin + nlz * cos;
    return {
      x: rx + wnx * pen,
      z: rz + wnz * pen,
      nx: wnx,
      nz: wnz,
      collided: true,
    };
  }

  private resolveCollisions(
    x: number,
    z: number,
    radius: number,
    y = 0,
    ignoreKnockables = false,
    mode: 'foot' | 'car' | 'boat' | 'plane' = 'foot'
  ): { x: number; z: number; nx: number; nz: number; collided: boolean } {
    let rx = x;
    let rz = z;
    let collided = false;
    let sumNx = 0;
    let sumNz = 0;

    const recordHit = (nx: number, nz: number) => {
      collided = true;
      sumNx += nx;
      sumNz += nz;
    };

    const b = this.world.playableBounds;
    if (rx < b.minX + radius) {
      rx = b.minX + radius;
      recordHit(1, 0);
    } else if (rx > b.maxX - radius) {
      rx = b.maxX - radius;
      recordHit(-1, 0);
    }
    if (rz < b.minZ + radius) {
      rz = b.minZ + radius;
      recordHit(0, 1);
    } else if (rz > b.maxZ - radius) {
      rz = b.maxZ - radius;
      recordHit(0, -1);
    }

    const pier = this.world.pierBounds;
    const onPierCorridor = rz >= pier.minZ && rz <= pier.maxZ && rx >= pier.minX - 2;

    if (mode === 'car') {
      // Cars cannot drive onto open ocean floor off piers/islands
      const inAnyIsland = this.world.islands.some(
        (isl) => ((rx - isl.x) / (isl.radiusX + 1)) ** 2 + ((rz - isl.z) / (isl.radiusZ + 1)) ** 2 <= 1
      );
      if (!inAnyIsland && !onPierCorridor && rx > this.world.shorelineX - radius) {
        rx = this.world.shorelineX - radius;
        recordHit(-1, 0);
      }
    } else if (mode === 'boat') {
      // Boats stay in deep water outside mainland shoreline & all island beaches & piers
      if (rx < this.world.shorelineX + radius + 1.4 && rz > -430 && rz < 415) {
        rx = this.world.shorelineX + radius + 1.4;
        recordHit(1, 0);
      }
      // Keep boats outside Marina Pier solid footprint
      if (rx > pier.minX && rx < pier.maxX + radius + 0.8 && rz > pier.minZ - radius - 0.6 && rz < pier.maxZ + radius + 0.6) {
        const dTop = Math.abs(rz - (pier.minZ - radius - 0.6));
        const dBot = Math.abs(pier.maxZ + radius + 0.6 - rz);
        const dEnd = Math.abs(pier.maxX + radius + 0.8 - rx);
        if (dEnd <= dTop && dEnd <= dBot) {
          rx = pier.maxX + radius + 0.8;
          recordHit(1, 0);
        } else if (dTop < dBot) {
          rz = pier.minZ - radius - 0.6;
          recordHit(0, -1);
        } else {
          rz = pier.maxZ + radius + 0.6;
          recordHit(0, 1);
        }
      }
      // Keep boats outside both offshore island shores & west docks
      for (const isl of this.world.islands) {
        const dock = isl.dockBounds;
        if (rx > dock.minX - radius - 0.8 && rx < dock.maxX && rz > dock.minZ - radius - 0.6 && rz < dock.maxZ + radius + 0.6) {
          const dFront = Math.abs(rx - (dock.minX - radius - 0.8));
          const dN = Math.abs(rz - (dock.minZ - radius - 0.6));
          const dS = Math.abs(dock.maxZ + radius + 0.6 - rz);
          if (dFront <= dN && dFront <= dS) {
            rx = dock.minX - radius - 0.8;
            recordHit(-1, 0);
          } else if (dN < dS) {
            rz = dock.minZ - radius - 0.6;
            recordHit(0, -1);
          } else {
            rz = dock.maxZ + radius + 0.6;
            recordHit(0, 1);
          }
        }
        const ex = (rx - isl.x) / (isl.radiusX + radius + 1.2);
        const ez = (rz - isl.z) / (isl.radiusZ + radius + 1.2);
        const eMag = Math.hypot(ex, ez);
        if (eMag < 1.0 && eMag > 1e-4) {
          const nx = ex / eMag;
          const nz = ez / eMag;
          rx = isl.x + nx * (isl.radiusX + radius + 1.2);
          rz = isl.z + nz * (isl.radiusZ + radius + 1.2);
          recordHit(nx, nz);
        }
      }
    }

    // Buildings & solid structures (airborne planes fly right over rooftops!)
    for (const box of this.world.buildings) {
      if (y >= box.height + 0.25) continue;
      const cx = THREE.MathUtils.clamp(rx, box.minX, box.maxX);
      const cz = THREE.MathUtils.clamp(rz, box.minZ, box.maxZ);
      const dx = rx - cx;
      const dz = rz - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq >= radius * radius) continue;

      if (dSq > 1e-8) {
        const d = Math.sqrt(dSq);
        const nx = dx / d;
        const nz = dz / d;
        const pen = radius - d;
        rx += nx * pen;
        rz += nz * pen;
        recordHit(nx, nz);
      } else {
        const dxLeft = rx - box.minX;
        const dxRight = box.maxX - rx;
        const dzTop = rz - box.minZ;
        const dzBot = box.maxZ - rz;
        const m = Math.min(dxLeft, dxRight, dzTop, dzBot);
        if (m === dxLeft) {
          rx = box.minX - radius;
          recordHit(-1, 0);
        } else if (m === dxRight) {
          rx = box.maxX + radius;
          recordHit(1, 0);
        } else if (m === dzTop) {
          rz = box.minZ - radius;
          recordHit(0, -1);
        } else {
          rz = box.maxZ + radius;
          recordHit(0, 1);
        }
      }
    }

    // Cylindrical world props (palms, traffic lights, bollards, umbrellas, rocks)
    for (const obs of this.world.obstacles) {
      if (y >= obs.height) continue;
      const dx = rx - obs.x;
      const dz = rz - obs.z;
      const minD = obs.radius + radius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD) {
        const d = Math.sqrt(dSq) || 0.001;
        const nx = dx / d;
        const nz = dz / d;
        const pen = minD - d;
        rx += nx * pen;
        rz += nz * pen;
        recordHit(nx, nz);
      }
    }

    // Upright hydrants & streetlamps block foot movement, but vehicles smash straight through them
    if (!ignoreKnockables) {
      for (const k of this.world.knockables) {
        if (k.knocked || y >= k.height) continue;
        const dx = rx - k.x;
        const dz = rz - k.z;
        const minD = k.radius + radius;
        const dSq = dx * dx + dz * dz;
        if (dSq < minD * minD) {
          const d = Math.sqrt(dSq) || 0.001;
          const nx = dx / d;
          const nz = dz / d;
          const pen = minD - d;
          rx += nx * pen;
          rz += nz * pen;
          recordHit(nx, nz);
        }
      }
    }

    const nLen = Math.hypot(sumNx, sumNz);
    return {
      x: rx,
      z: rz,
      nx: nLen > 1e-5 ? sumNx / nLen : 0,
      nz: nLen > 1e-5 ? sumNz / nLen : 0,
      collided,
    };
  }

  private resolveVehicleWorld(
    vx: number,
    vz: number,
    vy: number,
    heading: number,
    mode: 'car' | 'boat' | 'plane' = 'car'
  ): { x: number; z: number; nx: number; nz: number; collided: boolean } {
    let rx = vx;
    let rz = vz;
    let collided = false;
    let sumNx = 0;
    let sumNz = 0;

    const fwdX = Math.sin(heading);
    const fwdZ = Math.cos(heading);
    const offsets = mode === 'boat' || mode === 'plane' ? [-1.8, 0, 1.8] : [-1.25, 0, 1.25];
    const sphereRadius = mode === 'plane' ? 1.5 : mode === 'boat' ? 1.15 : 1.02;

    for (let iter = 0; iter < 2; iter++) {
      for (const off of offsets) {
        const sx = rx + fwdX * off;
        const sz = rz + fwdZ * off;
        const res = this.resolveCollisions(sx, sz, sphereRadius, vy, true, mode);
        if (res.collided) {
          rx += res.x - sx;
          rz += res.z - sz;
          sumNx += res.nx;
          sumNz += res.nz;
          collided = true;
        }
      }
    }

    const nLen = Math.hypot(sumNx, sumNz);
    return {
      x: rx,
      z: rz,
      nx: nLen > 1e-5 ? sumNx / nLen : 0,
      nz: nLen > 1e-5 ? sumNz / nLen : 0,
      collided,
    };
  }

  private updateEffects(dt: number): void {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.line);
        t.line.geometry.dispose();
        (t.line.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
      } else {
        p.vy -= 9.5 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y = Math.max(0.1, p.mesh.position.y + p.vy * dt);
        p.mesh.position.z += p.vz * dt;
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = p.life / p.maxLife;
      }
    }

    for (let i = this.skidMarks.length - 1; i >= 0; i--) {
      const s = this.skidMarks[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        (s.mesh.material as THREE.Material).dispose();
        this.skidMarks.splice(i, 1);
      } else if (s.life < 1.5) {
        (s.mesh.material as THREE.MeshBasicMaterial).opacity = (s.life / 1.5) * 0.55;
      }
    }

    // Animate knocked fire hydrants (water geyser + tumbling body) & toppling streetlamps
    for (const k of this.world.knockables) {
      if (!k.knocked) continue;

      if (k.kind === 'lamp') {
        if (k.fallProgress < 1) {
          k.fallProgress = Math.min(1, k.fallProgress + dt * 3.2);
          const angle = k.fallProgress * k.fallProgress * (Math.PI * 0.485);
          _v1.set(k.fallDirZ, 0, -k.fallDirX).normalize();
          k.group.quaternion.setFromAxisAngle(_v1, angle);
        }
      } else {
        // Tumbling hydrant body physics
        if (k.group.position.y > 0.22 || Math.abs(k.vx) > 0.1 || Math.abs(k.vz) > 0.1 || k.vy > 0.1) {
          k.vy -= 18 * dt;
          k.group.position.x += k.vx * dt;
          k.group.position.y += k.vy * dt;
          k.group.position.z += k.vz * dt;
          k.group.rotation.x += k.vz * dt * 0.65;
          k.group.rotation.z -= k.vx * dt * 0.65;
          if (k.group.position.y <= 0.22) {
            k.group.position.y = 0.22;
            k.vy = Math.abs(k.vy) > 1.8 ? -k.vy * 0.34 : 0;
            k.vx *= 0.78;
            k.vz *= 0.78;
          }
        }
        // High-pressure water geyser erupting from broken hydrant main
        if (k.sprayTimer > 0) {
          k.sprayTimer -= dt;
          if (Math.random() < 0.75) {
            const mat = new THREE.MeshBasicMaterial({
              color: Math.random() < 0.5 ? 0xe0f2fe : 0x7dd3fc,
              transparent: true,
              opacity: 0.85,
            });
            const mesh = new THREE.Mesh(this.particleGeo, mat);
            mesh.position.set(k.x + (Math.random() - 0.5) * 0.18, 0.25, k.z + (Math.random() - 0.5) * 0.18);
            this.scene.add(mesh);
            this.particles.push({
              mesh,
              vx: (Math.random() - 0.5) * 2.2,
              vy: 7.5 + Math.random() * 3.8,
              vz: (Math.random() - 0.5) * 2.2,
              life: 0.55 + Math.random() * 0.25,
              maxLife: 0.8,
            });
          }
        }
      }

      if (k.resetTimer > 0) {
        k.resetTimer -= dt;
      } else if ((this.playerX - k.x) ** 2 + (this.playerZ - k.z) ** 2 > 75 * 75) {
        // Quietly restore knocked street furniture once far away
        k.knocked = false;
        k.fallProgress = 0;
        k.sprayTimer = 0;
        k.vx = k.vy = k.vz = 0;
        k.group.position.set(k.x, k.baseY, k.z);
        k.group.quaternion.identity();
        if (k.bulbMesh) k.bulbMesh.visible = true;
      }
    }
  }

  private updateCamera(dt: number): void {
    if (!this.started) {
      // Lower cinematic angle looking down Ocean Drive toward the red sports car, red-shirt sidewalk character & open twilight horizon
      const cx = 80.2 + Math.sin(this.elapsed * 0.22) * 1.4;
      const cz = 76.5 + Math.cos(this.elapsed * 0.18) * 1.2;
      this.camera.position.set(cx, 3.45, cz);
      this.camera.lookAt(69.5, 2.25, 36.0);
      return;
    }

    const inCar = !!this.activeVehicle;
    const speedRatio = inCar ? Math.abs(this.activeVehicle!.speed) / this.activeVehicle!.maxSpeed : 0;

    const targetFov = inCar ? 62 + speedRatio * (this.activeVehicle!.kind === 'hypercar' ? 21 : 15) : 60;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
      this.camera.updateProjectionMatrix();
    }

    if (this.manualCamTimer > 0) {
      this.manualCamTimer = Math.max(0, this.manualCamTimer - dt);
    }

    if (inCar && !this.isPointerDown && this.manualCamTimer <= 0) {
      this.camYawOffset = THREE.MathUtils.damp(this.camYawOffset, 0, 2.2, dt);
    }

    if (inCar && this.cameraMode === 'hood') {
      const v = this.activeVehicle!;
      const hx = v.x + Math.sin(v.heading) * 0.65;
      const hy = v.y + 1.48;
      const hz = v.z + Math.cos(v.heading) * 0.65;
      this.camera.position.set(hx, hy, hz);
      this.camera.lookAt(hx + Math.sin(v.heading) * 18, hy - 0.5, hz + Math.cos(v.heading) * 18);
      return;
    }

    const interior = this.world.interiors.find(
      (z) =>
        this.playerX >= z.minX - 0.5 &&
        this.playerX <= z.maxX + 0.5 &&
        this.playerZ >= z.minZ - 0.5 &&
        this.playerZ <= z.maxZ + 0.5
    );

    const baseHeading = inCar ? this.activeVehicle!.heading + this.camYawOffset : this.camYawOffset;
    const vehKind = this.activeVehicle?.kind;
    const flyingCraft = this.isAircraft(vehKind);
    const dist = interior
      ? inCar
        ? 4.4
        : 2.65
      : inCar
      ? vehKind === 'airliner'
        ? this.cameraMode === 'cinematic'
          ? 30.0
          : 23.0 + speedRatio * 5.0
        : vehKind === 'jet'
        ? this.cameraMode === 'cinematic'
          ? 21.0
          : 16.5 + speedRatio * 4.2
        : vehKind === 'plane'
        ? this.cameraMode === 'cinematic'
          ? 19.0
          : 14.5 + speedRatio * 3.5
        : vehKind === 'boat'
        ? this.cameraMode === 'cinematic'
          ? 14.5
          : 11.2 + speedRatio * 1.6
        : this.cameraMode === 'cinematic'
        ? 11.2
        : 8.4 + speedRatio * 1.4
      : 5.2;
    const height = interior
      ? inCar
        ? 1.95
        : 1.65
      : inCar
      ? vehKind === 'airliner'
        ? 7.2
        : vehKind === 'jet'
        ? 5.2
        : vehKind === 'plane'
        ? 4.8
        : vehKind === 'boat'
        ? 3.7
        : this.cameraMode === 'cinematic'
        ? 4.1
        : 3.0
      : 2.55;

    const targetCamX = this.playerX - Math.sin(baseHeading) * dist;
    let targetCamY = this.playerY + height + this.camPitch * (interior ? 1.8 : flyingCraft ? 5.2 : 4.0);
    if (interior) {
      targetCamY = Math.min(interior.ceilingY - 0.55, targetCamY);
    }
    const targetCamZ = this.playerZ - Math.cos(baseHeading) * dist;

    _v3.set(targetCamX, targetCamY, targetCamZ);
    this.camCurrentPos.x = THREE.MathUtils.damp(this.camCurrentPos.x, _v3.x, 9, dt);
    this.camCurrentPos.y = THREE.MathUtils.damp(this.camCurrentPos.y, _v3.y, 9, dt);
    this.camCurrentPos.z = THREE.MathUtils.damp(this.camCurrentPos.z, _v3.z, 9, dt);

    const lookAhead = inCar ? (vehKind === 'airliner' ? 14.0 : flyingCraft ? 10.0 : 4.5) : 2.2;
    const targetLookX = this.playerX + Math.sin(baseHeading) * lookAhead;
    const targetLookY = this.playerY + (inCar ? (vehKind === 'airliner' ? 2.6 : flyingCraft ? 1.8 : 1.25) : 1.45);
    const targetLookZ = this.playerZ + Math.cos(baseHeading) * lookAhead;

    this.camCurrentLook.x = THREE.MathUtils.damp(this.camCurrentLook.x, targetLookX, 12, dt);
    this.camCurrentLook.y = THREE.MathUtils.damp(this.camCurrentLook.y, targetLookY, 12, dt);
    this.camCurrentLook.z = THREE.MathUtils.damp(this.camCurrentLook.z, targetLookZ, 12, dt);

    // Pull camera inside walls so indoor interiors & narrow alleys never clip outside buildings
    const camOriginX = this.playerX;
    const camOriginZ = this.playerZ;
    let clipT = 1.0;
    const rayDx = this.camCurrentPos.x - camOriginX;
    const rayDz = this.camCurrentPos.z - camOriginZ;
    const rayLen = Math.hypot(rayDx, rayDz);
    if (rayLen > 1.3) {
      const invDx = Math.abs(rayDx) > 1e-6 ? 1 / rayDx : 1e9;
      const invDz = Math.abs(rayDz) > 1e-6 ? 1 / rayDz : 1e9;
      for (const box of this.world.buildings) {
        if (this.camCurrentPos.y > box.height + 0.2) continue;
        const tx1 = (box.minX - 0.35 - camOriginX) * invDx;
        const tx2 = (box.maxX + 0.35 - camOriginX) * invDx;
        const tz1 = (box.minZ - 0.35 - camOriginZ) * invDz;
        const tz2 = (box.maxZ + 0.35 - camOriginZ) * invDz;
        const tmin = Math.max(Math.min(tx1, tx2), Math.min(tz1, tz2));
        const tmax = Math.min(Math.max(tx1, tx2), Math.max(tz1, tz2));
        if (tmax >= 0 && tmin <= tmax && tmin > 0.02 && tmin < clipT) {
          clipT = Math.max(1.15 / rayLen, tmin * 0.92);
        }
      }
    }

    // Subtle speed road-vibration + impact shake
    const roadVib = inCar && speedRatio > 0.55 ? (speedRatio - 0.55) * 0.06 : 0;
    const shakeMag = this.camShake + roadVib;
    this.camShake = Math.max(0, this.camShake - dt * 2.4);

    this.camera.position.set(
      camOriginX + rayDx * clipT + (Math.random() - 0.5) * shakeMag,
      this.camCurrentPos.y + (Math.random() - 0.5) * shakeMag,
      camOriginZ + rayDz * clipT + (Math.random() - 0.5) * shakeMag
    );
    this.camera.lookAt(this.camCurrentLook);
  }

  private getDistrict(): string {
    const interior = this.world.interiors.find(
      (z) =>
        this.playerX >= z.minX &&
        this.playerX <= z.maxX &&
        this.playerZ >= z.minZ &&
        this.playerZ <= z.maxZ
    );
    if (interior) return interior.name;
    const isl = this.getIslandAt(this.playerX, this.playerZ);
    if (isl) return isl.name;
    if (this.isAircraft(this.activeVehicle?.kind) && this.playerY > 5) {
      return this.worldId === 'neo_canyon'
        ? 'Canyon Airspace'
        : this.worldId === 'alpine_metro'
        ? 'Alpine Airspace'
        : 'Leonida Airspace';
    }
    if (this.playerX > 188) {
      return this.worldId === 'neo_canyon'
        ? 'Canyon Oasis Sea'
        : this.worldId === 'alpine_metro'
        ? 'Glacial Fjord'
        : 'Atlantic Open Water';
    }
    for (const mw of this.world.mainlandAirstrips) {
      if (this.playerX >= mw.minX - 6 && this.playerX <= mw.maxX + 6 && this.playerZ >= mw.minZ - 6 && this.playerZ <= mw.maxZ + 6) {
        return mw.name;
      }
    }
    if (this.playerZ > 268) {
      return this.playerX < -140 ? 'South Airport Sector' : 'Port Cargo Docks';
    }
    if (this.playerZ < -220) {
      return this.worldId === 'neo_canyon' ? 'North Canyon Mesa' : this.worldId === 'alpine_metro' ? 'North Pine Ridge' : 'North Wynwood';
    }
    if (this.playerX < -140) {
      return this.worldId === 'neo_canyon' ? 'West Mesa District' : this.worldId === 'alpine_metro' ? 'West Frost District' : 'West Midtown';
    }
    if (this.playerX > 125) return 'Marina Pier & Coast';
    if (this.playerX > 84) return this.worldId === 'alpine_metro' ? 'Frosty Shore' : 'Ocean Beach';
    if (this.playerX > 25) return this.worldId === 'neo_canyon' ? 'Redstone Strip' : this.worldId === 'alpine_metro' ? 'Harbor Boulevard' : 'Ocean Drive Strip';
    if (this.playerX > -55 && Math.abs(this.playerZ + 20) < 48) return 'Vice Plaza';
    return this.worldId === 'neo_canyon' ? 'Redstone Metro' : this.worldId === 'alpine_metro' ? 'Alpine Metro' : 'Downtown Leonida';
  }

  private computeTransmission(v: VehicleEntity | null): { gear: string; rpm: number } {
    if (!v) return { gear: 'N', rpm: 0 };
    if (v.speed < -0.5) return { gear: 'R', rpm: Math.min(1, Math.abs(v.speed) / 18) };
    if (Math.abs(v.speed) < 0.8) return { gear: '1', rpm: 0.14 };
    const norm = Math.min(1, v.speed / v.maxSpeed);
    const gearNum = Math.min(6, Math.max(1, Math.floor(norm * 5.99) + 1));
    const bandSize = 1 / 6;
    const bandProg = (norm - (gearNum - 1) * bandSize) / bandSize;
    const rpm = Math.min(0.98, 0.28 + bandProg * 0.7);
    return { gear: String(gearNum), rpm };
  }

  private pushHud(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 115) return;
    this.lastHudPush = now;

    let nearPrompt: string | null = null;
    if (!this.activeVehicle) {
      let bestD = 9.2 * 9.2;
      for (const v of this.vehicles) {
        if (v.health <= 0) continue;
        const grabLimit = v.kind === 'airliner' ? 9.2 : v.kind === 'jet' ? 7.6 : v.kind === 'boat' || v.kind === 'plane' ? 6.8 : 4.8;
        const dSq = (v.x - this.playerX) ** 2 + (v.z - this.playerZ) ** 2;
        if (dSq < grabLimit * grabLimit && dSq < bestD) {
          bestD = dSq;
          nearPrompt = `Press F to ${v.occupiedBy === 'none' ? 'enter' : 'hijack'} ${v.name}`;
        }
      }
    }

    const spot = this.world.treasureSpots[this.treasureSpotIdx];
    const blips: MinimapBlip[] = [];
    for (const v of this.vehicles) {
      if (v.health <= 0 || v === this.activeVehicle) continue;
      if (v.kind === 'hypercar' && !this.discoveredHypercar) continue;
      blips.push({
        x: v.x,
        z: v.z,
        type:
          v.occupiedBy === 'police'
            ? 'police'
            : v.kind === 'boat'
            ? 'boat'
            : v.kind === 'jet'
            ? 'jet'
            : v.kind === 'airliner'
            ? 'airliner'
            : v.kind === 'plane'
            ? 'plane'
            : 'vehicle',
        heading: v.heading,
      });
    }
    if (!this.treasureOpened) {
      blips.push({ x: spot.x, z: spot.z, type: 'treasure' });
    }
    for (const h of this.hunters) {
      if (!h.alive) continue;
      blips.push({ x: h.x, z: h.z, type: 'hunter', heading: h.heading });
    }
    if (this.mission.active && this.mission.targetX !== null && this.mission.targetZ !== null) {
      blips.push({
        x: this.mission.targetX,
        z: this.mission.targetZ,
        type: 'mission',
      });
    }

    const treasureStatus = this.treasureOpened
      ? `Claimed by ${this.treasureHolder ?? 'Hunter'} · Next chest in ${Math.max(1, Math.ceil(this.treasureRespawnTimer))}s`
      : `Chest Active: ${spot.islandName}`;

    const speedMph = this.activeVehicle ? Math.round(Math.abs(this.activeVehicle.speed) * 2.4) : 0;
    const altitudeM =
      this.activeVehicle && this.isAircraft(this.activeVehicle.kind)
        ? Math.max(0, Math.round(this.activeVehicle.y))
        : 0;
    const { gear, rpm } = this.computeTransmission(this.activeVehicle);

    this.onHudUpdate({
      started: this.started,
      paused: this.paused,
      wasted: this.wasted,
      busted: this.busted,
      character: this.playerCharacter,
      worldId: this.worldId,
      health: Math.round(this.health),
      armor: Math.round(this.armor),
      cash: this.cash,
      wantedLevel: this.wantedLevel,
      wantedCooldown: this.wantedLevel > 0 ? Math.min(1, this.wantedEscapeTimer / 8.0) : 0,
      inVehicle: !!this.activeVehicle,
      vehicleKind: this.activeVehicle ? this.activeVehicle.kind : null,
      vehicleName: this.activeVehicle ? this.activeVehicle.name : '',
      vehicleHealth: this.activeVehicle
        ? Math.round((this.activeVehicle.health / this.activeVehicle.maxHealth) * 100)
        : 100,
      speedMph,
      altitudeM,
      gear,
      rpm,
      drifting: !!this.activeVehicle && (this.keys.has('Space') || this.virtualDrift) && speedMph > 20,
      nearVehiclePrompt: nearPrompt,
      weapon: this.currentWeapon,
      ammo: { ...this.ammo },
      timeOfDay: this.timeOfDay,
      cameraMode: this.cameraMode,
      mouseLockEnabled: this.mouseLockEnabled,
      pointerLocked: this.pointerLocked,
      radio: this.radio,
      muted: this.muted,
      district: this.getDistrict(),
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerHeading: this.playerHeading,
      blips,
      mission: { ...this.mission },
      toast: this.toast ? { ...this.toast } : null,
      stuntsCount: this.stuntsCount,
      totalRespect: this.totalRespect,
      discoveredHypercar: this.discoveredHypercar,
      discoveredIsland: this.discoveredIsland,
      discoveredCayoIsland: this.discoveredCayoIsland,
      treasureStatus,
      chatMessages: this.cachedChatSnapshot,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.releasePointerLock();

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    document.removeEventListener('pointerlockerror', this.handlePointerLockError);

    this.audio.dispose();
    this.textures.dispose();
    this.particleGeo.dispose();
    this.skidGeo.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
