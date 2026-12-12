import * as THREE from 'three';
import { TreasureChestRig, createTreasureChestMesh, createYachtMesh } from './models';
import { ProceduralTextures } from './textures';
import { BuildingCollider, CircleCollider, InteriorZone, IslandZone, RampTrigger, WorldId } from './types';

export interface RoadNode {
  x: number;
  z: number;
  neighbors: number[];
}

export interface TrafficSignalGroup {
  nsGreenMat: THREE.MeshStandardMaterial;
  nsRedMat: THREE.MeshStandardMaterial;
  ewGreenMat: THREE.MeshStandardMaterial;
  ewRedMat: THREE.MeshStandardMaterial;
}

export interface KnockableProp {
  kind: 'hydrant' | 'lamp';
  group: THREE.Group;
  x: number;
  z: number;
  baseY: number;
  radius: number;
  height: number;
  knocked: boolean;
  fallProgress: number;
  fallDirX: number;
  fallDirZ: number;
  vx: number;
  vy: number;
  vz: number;
  sprayTimer: number;
  resetTimer: number;
  bulbMesh?: THREE.Mesh;
}

export interface TreasureSpot {
  id: string;
  label: string;
  islandName: string;
  x: number;
  y: number;
  z: number;
}

export interface OceanShaderUniforms {
  uTime: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
  uShallowColor: { value: THREE.Color };
  uDeepColor: { value: THREE.Color };
}

export interface CityWorld {
  buildings: BuildingCollider[];
  obstacles: CircleCollider[];
  knockables: KnockableProp[];
  interiors: InteriorZone[];
  ramps: RampTrigger[];
  roadNodes: RoadNode[];
  skyDome: THREE.Mesh;
  oceanMesh: THREE.Mesh;
  oceanUniforms: OceanShaderUniforms;
  skyDomeMat: THREE.ShaderMaterial;
  trafficSignals: TrafficSignalGroup;
  yachts: { mesh: THREE.Group; baseX: number; baseZ: number; phase: number }[];
  neonMaterials: THREE.MeshStandardMaterial[];
  streetLampMaterials: THREE.MeshStandardMaterial[];
  skyscraperMat: THREE.MeshStandardMaterial;
  artDecoMat: THREE.MeshStandardMaterial;
  pierBounds: { minX: number; maxX: number; minZ: number; maxZ: number; topY: number };
  shorelineX: number;
  mainlandAirstrip: { minX: number; maxX: number; minZ: number; maxZ: number };
  mainlandAirstrips: { name: string; minX: number; maxX: number; minZ: number; maxZ: number; topY: number }[];
  roadXs: number[];
  roadZs: number[];
  island: IslandZone;
  islands: IslandZone[];
  treasureChest: TreasureChestRig;
  treasureSpots: TreasureSpot[];
  repairPads: { x: number; z: number; radius: number }[];
  supplyPads: { x: number; z: number; radius: number }[];
  islandStashPads: { x: number; z: number; radius: number }[];
  hypercarSpawn: { x: number; z: number; heading: number };
  worldId: WorldId;
  worldGroup: THREE.Group;
  mainlandBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  playableBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

export function buildViceWorld(
  scene: THREE.Scene,
  textures: ProceduralTextures,
  worldId: WorldId = 'vice_leonida'
): CityWorld {
  const isCanyon = worldId === 'neo_canyon';
  const isAlpine = worldId === 'alpine_metro';
  const worldGroup = new THREE.Group();
  const buildings: BuildingCollider[] = [];
  const obstacles: CircleCollider[] = [];
  const knockables: KnockableProp[] = [];
  const interiors: InteriorZone[] = [];
  const ramps: RampTrigger[] = [];
  const repairPads: { x: number; z: number; radius: number }[] = [];
  const supplyPads: { x: number; z: number; radius: number }[] = [];
  const islandStashPads: { x: number; z: number; radius: number }[] = [];
  const neonMaterials: THREE.MeshStandardMaterial[] = [];
  const streetLampMaterials: THREE.MeshStandardMaterial[] = [];

  // 0. Atmospheric Sky Dome Shader (Fast Mie scattering, 2-octave coastal clouds & stars)
  const skyDomeGeo = new THREE.SphereGeometry(2600, 24, 16);
  const skyDomeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTopColor: { value: new THREE.Color(0x0f1b3d) },
      uHorizonColor: { value: new THREE.Color(0xf97360) },
      uSunDir: { value: new THREE.Vector3(0.75, 0.22, -0.45).normalize() },
      uSunColor: { value: new THREE.Color(0xfde047) },
      uStarStrength: { value: 0.25 },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uStarStrength;
      uniform float uTime;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm2(vec2 p) {
        float v = 0.55 * noise(p);
        p = mat2(0.8, 0.6, -0.6, 0.8) * p * 2.1;
        v += 0.35 * noise(p);
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldPos - cameraPosition);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.54));

        vec3 sunDir = normalize(uSunDir);
        float sunDot = max(dot(dir, sunDir), 0.0);
        col += uSunColor * (pow(sunDot, 6.0) * 0.22 + pow(sunDot, 36.0) * 0.42 + smoothstep(0.9985, 0.9996, sunDot) * 1.35);

        if (dir.y > 0.03) {
          vec2 uv = dir.xz / (dir.y + 0.24) * 1.4 + vec2(uTime * 0.01, uTime * 0.003);
          float c = fbm2(uv * 1.85);
          float cloudMask = smoothstep(0.45, 0.75, c) * smoothstep(0.03, 0.2, dir.y);
          vec3 cloudShadow = mix(uTopColor * 0.85, uHorizonColor * 0.82, 0.48);
          vec3 cloudLit = mix(vec3(0.98, 0.94, 0.92), uSunColor, 0.45);
          vec3 cloudCol = mix(cloudShadow, cloudLit, clamp(0.42 + pow(sunDot, 3.0) * 0.65, 0.0, 1.0));
          col = mix(col, cloudCol, cloudMask * 0.6);
        }

        if (uStarStrength > 0.01 && dir.y > 0.12) {
          vec2 sUv = floor(dir.xz / (dir.y + 0.18) * 190.0);
          float s = hash(sUv);
          if (s > 0.9945) {
            col += vec3(0.88, 0.94, 1.0) * uStarStrength * smoothstep(0.12, 0.42, dir.y);
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyDomeGeo, skyDomeMat);
  worldGroup.add(skyDome);

  // 1. Continuous Ground Plane kept strictly west of shoreline (east edge x = 144) covering expanded mainland
  const terrainGeo = new THREE.PlaneGeometry(780, 1280);
  terrainGeo.rotateX(-Math.PI / 2);
  const terrainMat = new THREE.MeshStandardMaterial({
    color: isCanyon ? 0x8b4628 : isAlpine ? 0xc8d8e8 : 0x26313a,
    roughness: isAlpine ? 0.78 : 0.9,
    metalness: isAlpine ? 0.08 : 0.04,
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.position.set(-246, -0.05, 0);
  terrain.receiveShadow = true;
  worldGroup.add(terrain);

  // 2. Beach / Canyon Rim / Snowy Shoreline Strip
  const beachGeo = new THREE.PlaneGeometry(78, 1240);
  beachGeo.rotateX(-Math.PI / 2);
  const beachMat = new THREE.MeshStandardMaterial({
    color: isCanyon ? 0xd99b66 : isAlpine ? 0xe8f1fa : 0xffffff,
    map: isAlpine ? null : textures.sand,
    normalMap: textures.sandNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: isAlpine ? 0.72 : 0.92,
    metalness: 0.0,
  });
  const beach = new THREE.Mesh(beachGeo, beachMat);
  beach.position.set(122, 0.0, 0);
  beach.receiveShadow = true;
  worldGroup.add(beach);

  // Beach Surf Foam Line gently lapping along shoreline (x ~ 142)
  const foamGeo = new THREE.PlaneGeometry(4.5, 1240);
  foamGeo.rotateX(-Math.PI / 2);
  const foamMat = new THREE.MeshBasicMaterial({
    color: 0xe2e8f0,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const foam = new THREE.Mesh(foamGeo, foamMat);
  foam.position.set(143.5, 0.015, 0);
  worldGroup.add(foam);

  // 3. Fast GPU-Animated Atlantic Ocean (strictly east of x = 142 and seated below seawall/streets at y = -0.36)
  const oceanGeo = new THREE.PlaneGeometry(4200, 4200, 72, 72);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanUniforms: OceanShaderUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.75, 0.22, -0.45).normalize() },
    uSunColor: { value: new THREE.Color(0xfbbf24) },
    uShallowColor: { value: new THREE.Color(0x14b8a6) },
    uDeepColor: { value: new THREE.Color(0x074166) },
  };
  const oceanMat = new THREE.MeshStandardMaterial({
    color: 0x0a4d74,
    normalMap: textures.oceanNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.14,
    metalness: 0.25,
    envMapIntensity: 0.95,
  });
  oceanMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = oceanUniforms.uTime;
    shader.uniforms.uSunDir = oceanUniforms.uSunDir;
    shader.uniforms.uSunColor = oceanUniforms.uSunColor;
    shader.uniforms.uShallowColor = oceanUniforms.uShallowColor;
    shader.uniforms.uDeepColor = oceanUniforms.uDeepColor;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        varying vec3 vOceanWorldPos;
        varying float vWaveCrest;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 wp0 = (modelMatrix * vec4(transformed, 1.0)).xyz;
        float shoreAtten = smoothstep(141.0, 154.0, wp0.x);
        float w1 = sin(wp0.x * 0.065 + wp0.z * 0.025 + uTime * 1.5) * 0.11;
        float w2 = cos(wp0.z * 0.08 - wp0.x * 0.03 + uTime * 1.15) * 0.06;
        float hSum = (w1 + w2) * shoreAtten;
        transformed.y += hSum;
        vWaveCrest = clamp((hSum + 0.17) / 0.34, 0.0, 1.0);
        vOceanWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uShallowColor;
        uniform vec3 uDeepColor;
        varying vec3 vOceanWorldPos;
        varying float vWaveCrest;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float shoreDist = max(0.0, vOceanWorldPos.x - 143.5);
        float k1 = length(vec2((vOceanWorldPos.x - 680.0) / 86.0, (vOceanWorldPos.z + 120.0) / 74.0));
        float k2 = length(vec2((vOceanWorldPos.x - 940.0) / 92.0, (vOceanWorldPos.z - 220.0) / 82.0));
        float k3 = length(vec2((vOceanWorldPos.x - 1380.0) / 112.0, (vOceanWorldPos.z + 340.0) / 96.0));
        float islLagoon = max(1.0 - smoothstep(0.98, 1.48, k1), max(1.0 - smoothstep(0.98, 1.55, k2), 1.0 - smoothstep(0.98, 1.55, k3)));
        float beachLagoon = 1.0 - smoothstep(0.0, 44.0, shoreDist);
        float shallowMask = clamp(max(beachLagoon, islLagoon), 0.0, 1.0);
        vec3 baseWater = mix(uDeepColor, uShallowColor, pow(shallowMask, 0.72));
        float foamBand = smoothstep(0.75, 0.98, shallowMask) * (0.5 + 0.5 * sin(uTime * 2.2 - shoreDist * 0.35));
        diffuseColor.rgb = mix(baseWater, vec3(0.84, 0.96, 0.98), clamp(foamBand * 0.35 + vWaveCrest * 0.05, 0.0, 0.45));`
      )
      .replace(
        '#include <dithering_fragment>',
        `vec3 viewDirW = normalize(cameraPosition - vOceanWorldPos);
        vec3 reflDir = reflect(-normalize(uSunDir), vec3(0.0, 1.0, 0.0));
        float sunSparkle = pow(max(dot(viewDirW, reflDir), 0.0), 64.0);
        float fresnel = pow(1.0 - max(viewDirW.y, 0.0), 3.0);
        gl_FragColor.rgb += uSunColor * sunSparkle * 0.85;
        gl_FragColor.rgb += mix(uDeepColor, uShallowColor, 0.55) * fresnel * 0.2;
        #include <dithering_fragment>`
      );
  };
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.set(2242, -0.36, 0);
  oceanMesh.receiveShadow = true;
  worldGroup.add(oceanMesh);

  // 4. Marina Pier & Bobbing Coastal Yachts
  const pierMat = new THREE.MeshStandardMaterial({ color: 0x78553a, roughness: 0.85 });
  const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(64, 0.35, 12), pierMat);
  pierDeck.position.set(154, 0.35, 42);
  pierDeck.receiveShadow = true;
  pierDeck.castShadow = true;
  worldGroup.add(pierDeck);

  // Pier approach timber ramp so players/vehicles drive smoothly onto pier deck (x = 119..122.5)
  const pierApproach = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.35, 12), pierMat);
  pierApproach.position.set(120.4, 0.19, 42);
  pierApproach.rotation.z = 0.085;
  pierApproach.receiveShadow = true;
  worldGroup.add(pierApproach);

  // Solid wooden pier edge curbs / end rail so cars & players don't clip into water
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x5c3e28, roughness: 0.88 });
  const curbNorth = new THREE.Mesh(new THREE.BoxGeometry(62, 0.65, 0.45), curbMat);
  curbNorth.position.set(155, 0.85, 36.22);
  curbNorth.castShadow = true;
  const curbSouth = curbNorth.clone();
  curbSouth.position.z = 47.78;
  const curbEnd = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.75, 12), curbMat);
  curbEnd.position.set(185.72, 0.9, 42);
  curbEnd.castShadow = true;
  worldGroup.add(curbNorth, curbSouth, curbEnd);

  buildings.push(
    { minX: 124, maxX: 186, minZ: 35.95, maxZ: 36.5, height: 1.3 },
    { minX: 124, maxX: 186, minZ: 47.5, maxZ: 48.05, height: 1.3 },
    { minX: 185.4, maxX: 186.1, minZ: 35.95, maxZ: 48.05, height: 1.4 }
  );

  const pilingGeo = new THREE.CylinderGeometry(0.32, 0.36, 2.2, 8);
  for (let px = 128; px <= 182; px += 10) {
    const p1 = new THREE.Mesh(pilingGeo, pierMat);
    p1.position.set(px, -0.4, 36.5);
    const p2 = p1.clone();
    p2.position.z = 47.5;
    worldGroup.add(p1, p2);
  }

  const yachts: CityWorld['yachts'] = [];
  const yachtCoords: [number, number, number][] = [
    [188, 12, 0.2],
    [210, 74, -0.4],
    [195, -58, 0.5],
  ];
  yachtCoords.forEach(([yx, yz, rot], idx) => {
    const yMesh = createYachtMesh();
    yMesh.position.set(yx, -0.1, yz);
    yMesh.rotation.y = rot;
    worldGroup.add(yMesh);
    yachts.push({ mesh: yMesh, baseX: yx, baseZ: yz, phase: idx * 1.9 });
  });

  // 5. Expanded Road Grid with Wet-Look Normal & Specular Roughness Maps
  const roadXs = [-380, -300, -220, -140, -60, 20, 76];
  const roadZs = [-380, -300, -220, -140, -60, 20, 100, 180, 260];
  const roadW = 16;

  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.asphalt,
    normalMap: textures.asphaltNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: textures.asphaltRoughness,
    roughness: 0.9,
    metalness: 0.14,
  });
  const nsTex = textures.asphalt.clone();
  nsTex.needsUpdate = true;
  nsTex.repeat.set(1, 34);
  const nsRoadMat = roadMat.clone();
  nsRoadMat.map = nsTex;

  for (const rx of roadXs) {
    const len = 676;
    const geo = new THREE.PlaneGeometry(roadW, len);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, nsRoadMat);
    mesh.position.set(rx, 0.02, -60);
    mesh.receiveShadow = true;
    worldGroup.add(mesh);
  }

  // South Airport & Port Perimeter Arterials (frames z: 268..352 cleanly without cutting across runways)
  for (const rx of [-380, -140, 76]) {
    const sGeo = new THREE.PlaneGeometry(roadW, 108);
    sGeo.rotateX(-Math.PI / 2);
    const sMesh = new THREE.Mesh(sGeo, roadMat);
    sMesh.position.set(rx, 0.02, 314);
    sMesh.receiveShadow = true;
    worldGroup.add(sMesh);
  }

  const ewRoadMat = roadMat.clone();
  const ewTex = textures.asphalt.clone();
  ewTex.needsUpdate = true;
  ewTex.repeat.set(1, 24);
  ewRoadMat.map = ewTex;

  for (const rz of [...roadZs, 360]) {
    const len = 472;
    const geo = new THREE.PlaneGeometry(roadW, len);
    geo.rotateX(-Math.PI / 2);
    geo.rotateY(Math.PI / 2);
    const mesh = new THREE.Mesh(geo, ewRoadMat);
    mesh.position.set(-152, 0.03, rz);
    mesh.receiveShadow = true;
    worldGroup.add(mesh);
  }

  // Road Intersection Nodes
  const roadNodes: RoadNode[] = [];
  for (let zi = 0; zi < roadZs.length; zi++) {
    for (let xi = 0; xi < roadXs.length; xi++) {
      const neighbors: number[] = [];
      if (xi > 0) neighbors.push(zi * roadXs.length + (xi - 1));
      if (xi < roadXs.length - 1) neighbors.push(zi * roadXs.length + (xi + 1));
      if (zi > 0) neighbors.push((zi - 1) * roadXs.length + xi);
      if (zi < roadZs.length - 1) neighbors.push((zi + 1) * roadXs.length + xi);
      roadNodes.push({ x: roadXs[xi], z: roadZs[zi], neighbors });
    }
  }

  // Working Traffic Signals at Key Intersections
  const nsGreenMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 2.5 });
  const nsRedMat = new THREE.MeshStandardMaterial({ color: 0x450a0a, emissive: 0xef4444, emissiveIntensity: 0 });
  const ewGreenMat = new THREE.MeshStandardMaterial({ color: 0x052e16, emissive: 0x22c55e, emissiveIntensity: 0 });
  const ewRedMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 2.5 });

  const sigPoleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.35 });
  const sigBoxGeo = new THREE.BoxGeometry(0.42, 1.05, 0.42);
  const sigLampGeo = new THREE.SphereGeometry(0.11, 8, 8);

  for (const rx of [20, 76]) {
    for (const rz of [-60, 20]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 5.4, 8), sigPoleMat);
      post.position.set(rx + 8.8, 2.7, rz + 8.8);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 0.14), sigPoleMat);
      arm.position.set(rx + 6.8, 5.1, rz + 8.8);
      const head = new THREE.Mesh(sigBoxGeo, sigPoleMat);
      head.position.set(rx + 5.2, 4.9, rz + 8.8);

      const nsG = new THREE.Mesh(sigLampGeo, nsGreenMat);
      nsG.position.set(rx + 5.2, 4.6, rz + 9.04);
      const nsR = new THREE.Mesh(sigLampGeo, nsRedMat);
      nsR.position.set(rx + 5.2, 5.15, rz + 9.04);

      const ewG = new THREE.Mesh(sigLampGeo, ewGreenMat);
      ewG.position.set(rx + 4.96, 4.6, rz + 8.8);
      const ewR = new THREE.Mesh(sigLampGeo, ewRedMat);
      ewR.position.set(rx + 4.96, 5.15, rz + 8.8);

      worldGroup.add(post, arm, head, nsG, nsR, ewG, ewR);
      obstacles.push({ x: rx + 8.8, z: rz + 8.8, radius: 0.28, height: 5.4 });
    }
  }

  // Crosswalk Zebra Stripes at Intersections (Instanced)
  const cwStripeGeo = new THREE.PlaneGeometry(0.85, 3.4);
  cwStripeGeo.rotateX(-Math.PI / 2);
  const cwStripeMat = new THREE.MeshStandardMaterial({
    color: 0xbdbdbd,
    roughness: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const cwTotal = roadXs.length * roadZs.length * 10;
  const cwInst = new THREE.InstancedMesh(cwStripeGeo, cwStripeMat, cwTotal);
  const cwDummy = new THREE.Object3D();
  let cwIdx = 0;
  for (const rx of roadXs) {
    for (const rz of roadZs) {
      for (let s = -2; s <= 2; s++) {
        cwDummy.position.set(rx + s * 2.4, 0.04, rz - 10.5);
        cwDummy.rotation.set(0, 0, 0);
        cwDummy.updateMatrix();
        if (cwIdx < cwTotal) cwInst.setMatrixAt(cwIdx++, cwDummy.matrix);

        cwDummy.position.set(rx + 10.5, 0.04, rz + s * 2.4);
        cwDummy.rotation.set(0, Math.PI / 2, 0);
        cwDummy.updateMatrix();
        if (cwIdx < cwTotal) cwInst.setMatrixAt(cwIdx++, cwDummy.matrix);
      }
    }
  }
  cwInst.instanceMatrix.needsUpdate = true;
  cwInst.computeBoundingSphere();
  worldGroup.add(cwInst);

  // 6. City Blocks + Realistic Curtain-Wall Skyscrapers & Art Deco Hotels
  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: isCanyon ? 0xc2a382 : isAlpine ? 0xd6e4f2 : 0xffffff,
    map: textures.sidewalk,
    roughness: isAlpine ? 0.75 : 0.9,
  });

  const skyscraperMat = new THREE.MeshStandardMaterial({
    color: isCanyon ? 0xf5d0b5 : isAlpine ? 0xe0f2fe : 0xffffff,
    map: textures.skyscraper,
    normalMap: textures.skyscraperNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.25,
    metalness: 0.65,
    envMapIntensity: 0.55,
    emissive: new THREE.Color(isCanyon ? 0x291810 : isAlpine ? 0x0f2538 : 0x162032),
    emissiveMap: textures.skyscraper,
    emissiveIntensity: 0.48,
  });

  const artDecoMat = new THREE.MeshStandardMaterial({
    color: isCanyon ? 0xf2c59f : isAlpine ? 0xe2e8f0 : 0xffffff,
    map: textures.artDeco,
    roughness: 0.65,
    metalness: 0.1,
    envMapIntensity: 0.4,
    emissive: new THREE.Color(isCanyon ? 0xf59e0b : isAlpine ? 0x7dd3fc : 0xd9b978),
    emissiveMap: textures.artDeco,
    emissiveIntensity: 0.2,
  });

  const neonPalette = [0xe11d48, 0x0891b2, 0xd97706, 0x9333ea, 0x0284c7];

  const addNeonStrip = (x: number, y: number, z: number, w: number, h: number, d: number, colorHex: number) => {
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 1.35,
      roughness: 0.22,
    });
    neonMaterials.push(mat);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    worldGroup.add(mesh);
  };

  const lobbyBaseMat = new THREE.MeshStandardMaterial({ color: 0x11151d, roughness: 0.5, metalness: 0.35 });

  const addBuilding = (
    cx: number,
    cz: number,
    bw: number,
    bd: number,
    bh: number,
    style: 'skyscraper' | 'artdeco',
    neonColor: number
  ) => {
    const mat = style === 'skyscraper' ? skyscraperMat : artDecoMat;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
    mesh.position.set(cx, bh / 2 + 0.14, cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    worldGroup.add(mesh);

    // Ground-floor dark architectural lobby podium / arcade plinth
    const podium = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.6, 3.6, bd + 0.6), lobbyBaseMat);
    podium.position.set(cx, 1.94, cz);
    podium.castShadow = true;
    podium.receiveShadow = true;
    worldGroup.add(podium);

    const crownH = style === 'skyscraper' ? 3.2 : 1.6;
    const crownMat = new THREE.MeshStandardMaterial({
      color: style === 'skyscraper' ? 0x0b101b : 0x94877c,
      roughness: 0.45,
      metalness: 0.5,
    });
    const crown = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.72, crownH, bd * 0.72), crownMat);
    crown.position.set(cx, bh + 0.14 + crownH / 2, cz);
    crown.castShadow = true;
    worldGroup.add(crown);

    if (style === 'skyscraper' && bh > 35) {
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.35, 9, 8), crownMat);
      spire.position.set(cx, bh + crownH + 4.5, cz);
      worldGroup.add(spire);
      addNeonStrip(cx, bh + crownH + 9, cz, 0.35, 0.45, 0.35, 0xe11d48);
    }

    addNeonStrip(cx, bh + 0.18, cz, bw + 0.28, 0.36, bd + 0.28, neonColor);

    if (style === 'artdeco') {
      addNeonStrip(cx + bw / 2 + 0.35, bh * 0.56, cz, 0.35, bh * 0.55, 0.75, neonColor);
      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(3.0, 0.2, bd * 0.78),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 })
      );
      awning.position.set(cx + bw / 2 + 1.5, 3.6, cz);
      worldGroup.add(awning);
    }

    buildings.push({
      minX: cx - bw / 2 - 0.3,
      maxX: cx + bw / 2 + 0.3,
      minZ: cz - bd / 2 - 0.3,
      maxZ: cz + bd / 2 + 0.3,
      height: bh,
    });
  };

  const addEnterableBuilding = (opts: {
    name: string;
    cx: number;
    cz: number;
    bw: number;
    bd: number;
    bh: number;
    ceilY: number;
    doorSide: 'east' | 'west' | 'south' | 'north';
    doorWidth: number;
    style: 'skyscraper' | 'artdeco' | 'vault';
    neonColor: number;
    interiorColor: number;
    floorColor: number;
    stealth?: boolean;
    baseY?: number;
  }) => {
    const {
      name,
      cx,
      cz,
      bw,
      bd,
      bh,
      ceilY,
      doorSide,
      doorWidth,
      style,
      neonColor,
      interiorColor,
      floorColor,
      stealth,
      baseY = 0,
    } = opts;
    const wallT = 0.85;
    const doorH = Math.min(3.9, ceilY - 0.55);
    const extMat =
      style === 'vault'
        ? new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45, metalness: 0.65 })
        : style === 'skyscraper'
        ? skyscraperMat
        : artDecoMat;
    const intWallMat = new THREE.MeshStandardMaterial({
      color: interiorColor,
      roughness: 0.65,
      metalness: 0.1,
    });
    const floorMat = new THREE.MeshStandardMaterial({
      color: floorColor,
      roughness: 0.35,
      metalness: 0.2,
    });

    // Illuminated interior floor flush with block sidewalk / island plateau
    const floor = new THREE.Mesh(new THREE.BoxGeometry(bw - wallT, 0.08, bd - wallT), floorMat);
    floor.position.set(cx, baseY + 0.17, cz);
    floor.receiveShadow = true;
    worldGroup.add(floor);

    // Interior ceiling & upper building volume above doorway
    const upperH = Math.max(1.5, bh - ceilY);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(bw, upperH, bd), extMat);
    upper.position.set(cx, baseY + ceilY + upperH / 2, cz);
    upper.castShadow = true;
    upper.receiveShadow = true;
    worldGroup.add(upper);

    // Subtle rooftop neon rim (omitted on stealth bunkers so they blend in)
    if (!stealth) {
      addNeonStrip(cx, baseY + bh + 0.18, cz, bw + 0.24, 0.32, bd + 0.24, neonColor);
    }

    const addWallSeg = (wx: number, wz: number, ww: number, wd: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(ww, ceilY, wd), extMat);
      m.position.set(wx, baseY + ceilY / 2 + 0.14, wz);
      m.castShadow = true;
      m.receiveShadow = true;
      worldGroup.add(m);

      // Inner accent liner so inside walls look finished
      const inner = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.05, ww - 0.16), ceilY - 0.2, Math.max(0.05, wd - 0.16)), intWallMat);
      inner.position.set(wx, baseY + ceilY / 2 + 0.14, wz);
      worldGroup.add(inner);

      buildings.push({
        minX: wx - ww / 2,
        maxX: wx + ww / 2,
        minZ: wz - wd / 2,
        maxZ: wz + wd / 2,
        height: baseY + bh,
      });
    };

    // Back / Side solid walls
    if (doorSide === 'east') {
      addWallSeg(cx - bw / 2 + wallT / 2, cz, wallT, bd);
      addWallSeg(cx, cz - bd / 2 + wallT / 2, bw, wallT);
      addWallSeg(cx, cz + bd / 2 - wallT / 2, bw, wallT);
      const pierD = (bd - doorWidth) / 2;
      addWallSeg(cx + bw / 2 - wallT / 2, cz - bd / 2 + pierD / 2, wallT, pierD);
      addWallSeg(cx + bw / 2 - wallT / 2, cz + bd / 2 - pierD / 2, wallT, pierD);

      const lintelH = ceilY - doorH;
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(wallT, lintelH, doorWidth), extMat);
      lintel.position.set(cx + bw / 2 - wallT / 2, baseY + doorH + lintelH / 2 + 0.14, cz);
      worldGroup.add(lintel);

      if (!stealth) {
        addNeonStrip(cx + bw / 2 + 0.08, baseY + doorH + 0.25, cz, 0.22, 0.22, doorWidth + 0.4, neonColor);
        addNeonStrip(cx + bw / 2 + 0.08, baseY + doorH / 2 + 0.14, cz - doorWidth / 2 - 0.1, 0.2, doorH, 0.2, neonColor);
        addNeonStrip(cx + bw / 2 + 0.08, baseY + doorH / 2 + 0.14, cz + doorWidth / 2 + 0.1, 0.2, doorH, 0.2, neonColor);
      }
    } else if (doorSide === 'west') {
      addWallSeg(cx + bw / 2 - wallT / 2, cz, wallT, bd);
      addWallSeg(cx, cz - bd / 2 + wallT / 2, bw, wallT);
      addWallSeg(cx, cz + bd / 2 - wallT / 2, bw, wallT);
      const pierD = (bd - doorWidth) / 2;
      addWallSeg(cx - bw / 2 + wallT / 2, cz - bd / 2 + pierD / 2, wallT, pierD);
      addWallSeg(cx - bw / 2 + wallT / 2, cz + bd / 2 - pierD / 2, wallT, pierD);

      const lintelH = ceilY - doorH;
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(wallT, lintelH, doorWidth), extMat);
      lintel.position.set(cx - bw / 2 + wallT / 2, baseY + doorH + lintelH / 2 + 0.14, cz);
      worldGroup.add(lintel);

      if (!stealth) {
        addNeonStrip(cx - bw / 2 - 0.08, baseY + doorH + 0.25, cz, 0.22, 0.22, doorWidth + 0.4, neonColor);
      }
    } else if (doorSide === 'north') {
      addWallSeg(cx, cz + bd / 2 - wallT / 2, bw, wallT);
      addWallSeg(cx - bw / 2 + wallT / 2, cz, wallT, bd);
      addWallSeg(cx + bw / 2 - wallT / 2, cz, wallT, bd);
      const pierW = (bw - doorWidth) / 2;
      addWallSeg(cx - bw / 2 + pierW / 2, cz - bd / 2 + wallT / 2, pierW, wallT);
      addWallSeg(cx + bw / 2 - pierW / 2, cz - bd / 2 + wallT / 2, pierW, wallT);

      const lintelH = ceilY - doorH;
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorWidth, lintelH, wallT), extMat);
      lintel.position.set(cx, baseY + doorH + lintelH / 2 + 0.14, cz - bd / 2 + wallT / 2);
      worldGroup.add(lintel);

      if (!stealth) {
        addNeonStrip(cx, baseY + doorH + 0.25, cz - bd / 2 - 0.08, doorWidth + 0.4, 0.2, 0.2, neonColor);
      }
    } else {
      addWallSeg(cx, cz - bd / 2 + wallT / 2, bw, wallT);
      addWallSeg(cx - bw / 2 + wallT / 2, cz, wallT, bd);
      addWallSeg(cx + bw / 2 - wallT / 2, cz, wallT, bd);
      const pierW = (bw - doorWidth) / 2;
      addWallSeg(cx - bw / 2 + pierW / 2, cz + bd / 2 - wallT / 2, pierW, wallT);
      addWallSeg(cx + bw / 2 - pierW / 2, cz + bd / 2 - wallT / 2, pierW, wallT);

      const lintelH = ceilY - doorH;
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorWidth, lintelH, wallT), extMat);
      lintel.position.set(cx, baseY + doorH + lintelH / 2 + 0.14, cz + bd / 2 - wallT / 2);
      worldGroup.add(lintel);

      if (!stealth) {
        addNeonStrip(cx, baseY + doorH + 0.25, cz + bd / 2 + 0.08, doorWidth + 0.4, 0.2, 0.2, neonColor);
      }
    }

    // Interior PointLight
    const intLight = new THREE.PointLight(neonColor, stealth ? 6.5 : style === 'vault' ? 20 : 18, stealth ? 15 : 22, 1.5);
    intLight.position.set(cx, baseY + ceilY - 0.7, cz);
    worldGroup.add(intLight);

    interiors.push({
      name,
      minX: cx - bw / 2 + wallT,
      maxX: cx + bw / 2 - wallT,
      minZ: cz - bd / 2 + wallT,
      maxZ: cz + bd / 2 - wallT,
      floorY: baseY + 0.2,
      ceilingY: baseY + ceilY,
    });
  };

  const xBlocks = [
    { min: -370, max: -310 },
    { min: -290, max: -230 },
    { min: -210, max: -150 },
    { min: -130, max: -70 },
    { min: -50, max: 10 },
    { min: 30, max: 66 },
  ];
  const zBlocks = [
    { min: -370, max: -310 },
    { min: -290, max: -230 },
    { min: -210, max: -150 },
    { min: -130, max: -70 },
    { min: -50, max: 10 },
    { min: 30, max: 90 },
    { min: 110, max: 170 },
    { min: 190, max: 250 },
  ];

  let bIdx = 0;
  for (let xi = 0; xi < xBlocks.length; xi++) {
    for (let zi = 0; zi < zBlocks.length; zi++) {
      const xb = xBlocks[xi];
      const zb = zBlocks[zi];
      const swW = xb.max - xb.min;
      const swD = zb.max - zb.min;
      const cx = (xb.min + xb.max) / 2;
      const cz = (zb.min + zb.max) / 2;

      const swMesh = new THREE.Mesh(new THREE.BoxGeometry(swW, 0.16, swD), sidewalkMat);
      swMesh.position.set(cx, 0.08, cz);
      swMesh.receiveShadow = true;
      worldGroup.add(swMesh);

      const isOceanDrive = xi === 5;
      if (isOceanDrive) {
        if (zi === 5) {
          // Enterable #1: Club Malibu Vice Nightclub right near Ocean Drive spawn!
          addEnterableBuilding({
            name: 'Club Malibu Vice',
            cx,
            cz: cz - 14,
            bw: swW * 0.68,
            bd: 18,
            bh: 15,
            ceilY: 4.5,
            doorSide: 'east',
            doorWidth: 4.4,
            style: 'artdeco',
            neonColor: 0xe11d48,
            interiorColor: 0x1e1328,
            floorColor: 0x171123,
          });
          // Interior Dancefloor, Neon Bar Counter & DJ Booth
          const barCounter = new THREE.Mesh(
            new THREE.BoxGeometry(1.6, 1.15, 9.5),
            new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.4 })
          );
          barCounter.position.set(cx - 7.8, 0.75, cz - 14);
          worldGroup.add(barCounter);
          addNeonStrip(cx - 7.0, 1.32, cz - 14, 0.12, 0.12, 9.4, 0x06b6d4);
          buildings.push({
            minX: cx - 8.6,
            maxX: cx - 7.0,
            minZ: cz - 18.8,
            maxZ: cz - 9.2,
            height: 1.4,
          });
          const danceMat = new THREE.MeshStandardMaterial({
            color: 0xec4899,
            emissive: 0xdb2777,
            emissiveIntensity: 0.85,
            roughness: 0.25,
          });
          const danceFloor = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 7.2), danceMat);
          danceFloor.rotation.x = -Math.PI / 2;
          danceFloor.position.set(cx + 0.5, 0.21, cz - 14);
          worldGroup.add(danceFloor);

          addBuilding(cx, cz + 14, swW * 0.68, 18, 18, 'artdeco', neonPalette[(bIdx + 2) % neonPalette.length]);
        } else if (zi === 4) {
          // Enterable #2: Vice Mart & Armory (Health/Armor/Ammo Restock inside!)
          addBuilding(cx, cz - 14, swW * 0.68, 18, 15, 'artdeco', neonPalette[bIdx % neonPalette.length]);
          addEnterableBuilding({
            name: 'Vice Mart & Armory',
            cx,
            cz: cz + 14,
            bw: swW * 0.68,
            bd: 18,
            bh: 14,
            ceilY: 4.3,
            doorSide: 'east',
            doorWidth: 4.2,
            style: 'artdeco',
            neonColor: 0x10b981,
            interiorColor: 0x1f2937,
            floorColor: 0x334155,
          });
          const desk = new THREE.Mesh(
            new THREE.BoxGeometry(1.5, 1.1, 7.2),
            new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 })
          );
          desk.position.set(cx - 8.2, 0.72, cz + 14);
          worldGroup.add(desk);
          buildings.push({
            minX: cx - 9.0,
            maxX: cx - 7.4,
            minZ: cz + 10.4,
            maxZ: cz + 17.6,
            height: 1.3,
          });
          const padRing = new THREE.Mesh(
            new THREE.CylinderGeometry(1.4, 1.4, 0.08, 20),
            new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 1.6 })
          );
          padRing.position.set(cx - 4.0, 0.22, cz + 14);
          worldGroup.add(padRing);
          supplyPads.push({ x: cx - 4.0, z: cz + 14, radius: 1.9 });
        } else {
          addBuilding(cx, cz - 14, swW * 0.68, 18, 14 + (bIdx % 3) * 4, 'artdeco', neonPalette[bIdx % neonPalette.length]);
          addBuilding(cx, cz + 14, swW * 0.68, 18, 16 + ((bIdx + 1) % 3) * 5, 'artdeco', neonPalette[(bIdx + 2) % neonPalette.length]);
        }
      } else if (xi === 4 && zi === 4) {
        // Open coastal Vice Plaza terrace (tall dark skyscrapers removed to preserve wide twilight horizon)
        const plazaRim = new THREE.Mesh(
          new THREE.CylinderGeometry(12, 13, 0.45, 24),
          new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
        );
        plazaRim.position.set(cx, 0.35, cz);
        plazaRim.receiveShadow = true;
        worldGroup.add(plazaRim);
        addNeonStrip(cx, 0.65, cz, 5.5, 0.35, 5.5, 0xff2a85);
        buildings.push({
          minX: cx - 2.8,
          maxX: cx + 2.8,
          minZ: cz - 2.8,
          maxZ: cz + 2.8,
          height: 1.2,
        });
      } else if (xi === 4 && zi === 5) {
        // Low-rise coastal Art Deco Apex Bank Atrium + Drive-Through Vice Customs Repair Bay (keeps horizon open behind Ocean Drive)
        addEnterableBuilding({
          name: 'Apex Bank Atrium',
          cx: cx + 14,
          cz: cz + 12,
          bw: 22,
          bd: 20,
          bh: 6.4,
          ceilY: 4.8,
          doorSide: 'east',
          doorWidth: 4.8,
          style: 'artdeco',
          neonColor: 0xf59e0b,
          interiorColor: 0x1e293b,
          floorColor: 0x475569,
        });
        const vaultDoor = new THREE.Mesh(
          new THREE.CylinderGeometry(1.75, 1.75, 0.45, 20),
          new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.9, roughness: 0.22 })
        );
        vaultDoor.rotation.z = Math.PI / 2;
        vaultDoor.position.set(cx + 4.4, 2.1, cz + 12);
        worldGroup.add(vaultDoor);
        const recDesk = new THREE.Mesh(
          new THREE.BoxGeometry(1.4, 1.1, 6.2),
          new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 })
        );
        recDesk.position.set(cx + 11.5, 0.72, cz + 12);
        worldGroup.add(recDesk);
        buildings.push({
          minX: cx + 10.8,
          maxX: cx + 12.2,
          minZ: cz + 8.9,
          maxZ: cz + 15.1,
          height: 1.3,
        });

        const repX = cx - 14;
        const repZ = cz + 14;
        const padBase = new THREE.Mesh(
          new THREE.CylinderGeometry(3.6, 3.8, 0.14, 24),
          new THREE.MeshStandardMaterial({ color: 0x064e3b, emissive: 0x10b981, emissiveIntensity: 0.65, roughness: 0.4 })
        );
        padBase.position.set(repX, 0.18, repZ);
        worldGroup.add(padBase);
        const archMat = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 1.6 });
        const archL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.8, 0.35), archMat);
        archL.position.set(repX - 3.2, 2.0, repZ);
        const archR = archL.clone();
        archR.position.x = repX + 3.2;
        const archTop = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.35, 0.55), archMat);
        archTop.position.set(repX, 4.0, repZ);
        worldGroup.add(archL, archR, archTop);
        repairPads.push({ x: repX, z: repZ, radius: 4.0 });
      } else if (xi === 3 && zi === 3) {
        // Unmarked Stealth Bunker concealed behind NW cargo containers
        addBuilding(cx - 14, cz - 12, 20, 20, 10 + (bIdx % 3) * 2, 'artdeco', neonPalette[bIdx % neonPalette.length]);
        addEnterableBuilding({
          name: 'Unmarked Storage Bunker',
          cx: -112,
          cz: -85,
          bw: 13,
          bd: 14,
          bh: 6.5,
          ceilY: 4.4,
          doorSide: 'west',
          doorWidth: 5.8,
          style: 'vault',
          neonColor: 0xf59e0b,
          interiorColor: 0x111827,
          floorColor: 0x1e293b,
          stealth: true,
        });

        const bunkerFill = new THREE.PointLight(0x22d3ee, 10, 16, 1.4);
        bunkerFill.position.set(-111.5, 3.2, -85);
        worldGroup.add(bunkerFill);

        const screenWall = new THREE.Mesh(
          new THREE.BoxGeometry(21, 3.8, 1.4),
          new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88 })
        );
        screenWall.position.set(-115, 2.0, -74.5);
        screenWall.castShadow = true;
        screenWall.receiveShadow = true;
        worldGroup.add(screenWall);
        buildings.push({ minX: -125.5, maxX: -104.5, minZ: -75.2, maxZ: -73.8, height: 4.0 });

        const contMatA = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.82, metalness: 0.35 });
        const contMatB = new THREE.MeshStandardMaterial({ color: 0x3f2e21, roughness: 0.85, metalness: 0.25 });
        const contA = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.1, 6.0), contMatA);
        contA.position.set(-126.5, 1.68, -77.6);
        contA.castShadow = true;
        const contB = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.1, 6.6), contMatB);
        contB.position.set(-127.2, 1.68, -92.8);
        contB.castShadow = true;
        worldGroup.add(contA, contB);
        buildings.push(
          { minX: -127.8, maxX: -125.2, minZ: -80.6, maxZ: -74.6, height: 3.3 },
          { minX: -128.5, maxX: -125.9, minZ: -96.1, maxZ: -89.5, height: 3.3 }
        );

        const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.85, roughness: 0.5 });
        const coneGeo = new THREE.ConeGeometry(0.24, 0.72, 8);
        for (const czPos of [-81.4, -88.8]) {
          const cone = new THREE.Mesh(coneGeo, coneMat);
          cone.position.set(-129.0, 0.48, czPos);
          worldGroup.add(cone);
        }
        addNeonStrip(-118.6, 1.6, -81.7, 0.16, 0.45, 0.28, 0x06b6d4);
      } else if (xi === 1 && zi === 2) {
        // West Midtown Vice Customs Repair Bay & Open Plaza
        const padBase = new THREE.Mesh(
          new THREE.CylinderGeometry(3.8, 4.0, 0.14, 24),
          new THREE.MeshStandardMaterial({ color: 0x064e3b, emissive: 0x10b981, emissiveIntensity: 0.65, roughness: 0.4 })
        );
        padBase.position.set(cx, 0.18, cz);
        worldGroup.add(padBase);
        repairPads.push({ x: cx, z: cz, radius: 4.2 });
        addBuilding(cx - 16, cz - 14, 18, 18, 22, 'artdeco', neonPalette[bIdx % neonPalette.length]);
      } else if ((xi === 3 || xi === 4) && (zi === 4 || zi === 5)) {
        // Keep central blocks immediately west of Ocean Drive open to twilight horizon
      } else {
        // Expanded City Architecture across West Midtown, North Vice & South Midtown
        const isSkylineZone = xi <= 2 && zi >= 1 && zi <= 5;
        if (isSkylineZone) {
          const hA = 26 + ((xi * 7 + zi * 5) % 4) * 7;
          const hB = 18 + ((xi * 3 + zi * 9) % 3) * 6;
          addBuilding(cx - 12, cz - 12, 22, 22, hA, 'skyscraper', neonPalette[bIdx % neonPalette.length]);
          if ((xi + zi) % 2 === 0) {
            addBuilding(cx + 13, cz + 13, 18, 18, hB, 'artdeco', neonPalette[(bIdx + 2) % neonPalette.length]);
          }
        } else {
          // North Wynwood & South Port fringe: low-to-mid Art Deco blocks & parks
          if ((xi + zi) % 2 === 0) {
            addBuilding(cx - 12, cz - 12, 20, 18, 12 + (bIdx % 3) * 4, 'artdeco', neonPalette[bIdx % neonPalette.length]);
          } else {
            addBuilding(cx + 12, cz + 12, 18, 20, 14 + (bIdx % 3) * 3, 'artdeco', neonPalette[(bIdx + 1) % neonPalette.length]);
          }
        }
      }
      bIdx++;
    }
  }

  // Ocean Drive Boardwalk Sidewalk (extended along coast)
  const boardwalk = new THREE.Mesh(new THREE.BoxGeometry(8, 0.16, 760), sidewalkMat);
  boardwalk.position.set(88, 0.08, -20);
  boardwalk.receiveShadow = true;
  worldGroup.add(boardwalk);

  // Beach Umbrellas & Lifeguard Tower on South Ocean Beach (leaves north beach clear for Vice Beach Airstrip!)
  const umbColors = [0xf43f5e, 0x06b6d4, 0xf59e0b, 0x10b981];
  const umbPoleGeo = new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6);
  const umbTopGeo = new THREE.ConeGeometry(1.5, 0.55, 8);
  for (let i = 0; i < 8; i++) {
    const uz = -64 + i * 24;
    const ux = 104 + (i % 2) * 8;
    const pole = new THREE.Mesh(umbPoleGeo, new THREE.MeshStandardMaterial({ color: 0xe2e8f0 }));
    pole.position.set(ux, 1.1, uz);
    const canopy = new THREE.Mesh(
      umbTopGeo,
      new THREE.MeshStandardMaterial({ color: umbColors[i % umbColors.length], roughness: 0.7 })
    );
    canopy.position.set(ux, 2.2, uz);
    canopy.castShadow = true;
    worldGroup.add(pole, canopy);
    obstacles.push({ x: ux, z: uz, radius: 0.25, height: 2.3 });
  }

  // Airstrip Builder Helper
  const buildAirstrip = (ax: number, az: number, lenX: number, lenZ: number, yBase: number, eastWest: boolean) => {
    const rwMat = new THREE.MeshStandardMaterial({ color: 0x1e242d, roughness: 0.85, metalness: 0.08 });
    const rw = new THREE.Mesh(new THREE.BoxGeometry(lenX, 0.14, lenZ), rwMat);
    rw.position.set(ax, yBase, az);
    rw.receiveShadow = true;
    worldGroup.add(rw);

    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
    const count = Math.max(8, Math.round(Math.max(lenX, lenZ) / 14));
    for (let i = 0; i < count; i++) {
      const t = -0.44 + (i / (count - 1)) * 0.88;
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(eastWest ? 5.0 : 0.65, 0.03, eastWest ? 0.65 : 5.0),
        stripeMat
      );
      stripe.position.set(eastWest ? ax + t * lenX : ax, yBase + 0.08, eastWest ? az : az + t * lenZ);
      worldGroup.add(stripe);
    }

    const edgeMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x06b6d4, emissiveIntensity: 1.8 });
    const edgeCount = 8;
    for (let i = 0; i < edgeCount; i++) {
      const t = -0.46 + (i / (edgeCount - 1)) * 0.92;
      for (const side of [-1, 1]) {
        const marker = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.32), edgeMat);
        marker.position.set(
          eastWest ? ax + t * lenX : ax + side * (lenX * 0.48),
          yBase + 0.16,
          eastWest ? az + side * (lenZ * 0.48) : az + t * lenZ
        );
        worldGroup.add(marker);
      }
    }
  };

  // Extended Vice Beach Coastal Airstrip (x: 98..118, z: -285..-135)
  buildAirstrip(108, -210, 20, 150, 0.06, false);

  // Small Airstrip Hangar Canopy / Control Hut on the west apron
  const hut = new THREE.Mesh(
    new THREE.BoxGeometry(4.2, 3.2, 6.2),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75 })
  );
  hut.position.set(93.5, 1.6, -245);
  hut.castShadow = true;
  worldGroup.add(hut);
  buildings.push({ minX: 91.4, maxX: 95.6, minZ: -248.1, maxZ: -241.9, height: 3.4 });
  addNeonStrip(95.65, 2.8, -245, 0.16, 0.25, 5.2, 0x06b6d4);

  // Vice International Airport (SW Sector: x: -368..-152, z: 274..346)
  const airportApron = new THREE.Mesh(
    new THREE.BoxGeometry(224, 0.12, 76),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88 })
  );
  airportApron.position.set(-260, 0.02, 310);
  airportApron.receiveShadow = true;
  worldGroup.add(airportApron);
  buildAirstrip(-260, 310, 210, 22, 0.08, true);

  // Airport Control Tower & Hangar Terminals (north apron clear of main runway)
  addBuilding(-342, 282, 16, 12, 24, 'skyscraper', 0x06b6d4);
  addBuilding(-248, 282, 26, 12, 8.5, 'artdeco', 0xf59e0b);

  // Port Leonida Cargo Docks & Stunt Yard (SE Sector: x: -130..66, z: 274..346)
  const portSlab = new THREE.Mesh(
    new THREE.BoxGeometry(196, 0.12, 76),
    new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.88 })
  );
  portSlab.position.set(-32, 0.02, 310);
  portSlab.receiveShadow = true;
  worldGroup.add(portSlab);
  const cargoContMatA = new THREE.MeshStandardMaterial({ color: 0x9f1239, roughness: 0.78 });
  const cargoContMatB = new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.78 });
  for (let i = 0; i < 4; i++) {
    const cx = -112 + i * 48;
    const cMesh = new THREE.Mesh(new THREE.BoxGeometry(11, 3.2, 3.2), i % 2 === 0 ? cargoContMatA : cargoContMatB);
    cMesh.position.set(cx, 1.65, 282);
    cMesh.castShadow = true;
    worldGroup.add(cMesh);
    buildings.push({ minX: cx - 5.5, maxX: cx + 5.5, minZ: 280.4, maxZ: 283.6, height: 3.4 });
  }

  // Lifeguard Watchtower near Pier
  const lgDeck = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 2.4, 3.2),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 })
  );
  lgDeck.position.set(124, 2.6, 12);
  lgDeck.castShadow = true;
  const lgRoof = new THREE.Mesh(
    new THREE.ConeGeometry(2.6, 1.1, 4),
    new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.6 })
  );
  lgRoof.position.set(124, 4.3, 12);
  lgRoof.rotation.y = Math.PI / 4;
  const lgStilts = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 1.6, 2.8),
    new THREE.MeshStandardMaterial({ color: 0x78553a, roughness: 0.85 })
  );
  lgStilts.position.set(124, 0.8, 12);
  worldGroup.add(lgStilts, lgDeck, lgRoof);
  buildings.push({
    minX: 124 - 1.65,
    maxX: 124 + 1.65,
    minZ: 12 - 1.65,
    maxZ: 12 + 1.65,
    height: 4.8,
  });

  // Distant Offshore Island #1: Key Leonida (center: 680, -120)
  const islandX = 680;
  const islandZ = -120;
  const islandRx = 86;
  const islandRz = 74;

  const islSandGeo = new THREE.CylinderGeometry(1, 1.07, 1.4, 40);
  const islSand = new THREE.Mesh(islSandGeo, beachMat);
  islSand.scale.set(islandRx, 1, islandRz);
  islSand.position.set(islandX, 0.05, islandZ);
  islSand.receiveShadow = true;
  worldGroup.add(islSand);

  const islGrassGeo = new THREE.CylinderGeometry(1, 1.04, 0.42, 36);
  const islGrassMat = new THREE.MeshStandardMaterial({
    color: isCanyon ? 0xc26c38 : isAlpine ? 0xe2e8f0 : 0xffffff,
    map: isAlpine ? null : textures.grass,
    normalMap: textures.grassNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: isAlpine ? 0.72 : 0.88,
  });
  const islGrass = new THREE.Mesh(islGrassGeo, islGrassMat);
  islGrass.scale.set(islandRx * 0.78, 1, islandRz * 0.78);
  islGrass.position.set(islandX + 4, 0.75, islandZ);
  islGrass.receiveShadow = true;
  worldGroup.add(islGrass);

  const islFoamGeo = new THREE.RingGeometry(0.99, 1.06, 44);
  islFoamGeo.rotateX(-Math.PI / 2);
  const islFoam = new THREE.Mesh(islFoamGeo, foamMat);
  islFoam.scale.set(islandRx * 1.05, 1, islandRz * 1.05);
  islFoam.position.set(islandX, -0.05, islandZ);
  worldGroup.add(islFoam);

  // Island West Boat Dock (x: 582..614, z: -126..-114)
  const islDock = new THREE.Mesh(new THREE.BoxGeometry(32, 0.35, 12), pierMat);
  islDock.position.set(598, 0.42, -120);
  islDock.receiveShadow = true;
  islDock.castShadow = true;
  worldGroup.add(islDock);
  for (let px = 585; px <= 609; px += 8) {
    const p1 = new THREE.Mesh(pilingGeo, pierMat);
    p1.position.set(px, -0.35, -125.5);
    const p2 = p1.clone();
    p2.position.z = -114.5;
    worldGroup.add(p1, p2);
  }
  addNeonStrip(583, 1.4, -125.4, 0.4, 1.6, 0.4, 0x06b6d4);
  addNeonStrip(583, 1.4, -114.6, 0.4, 1.6, 0.4, 0x06b6d4);

  // Island Airstrip (East-West paved runway on north side of island)
  buildAirstrip(690, -148, 88, 16, 0.94, true);

  // Enterable #5: Key Leonida Smugglers' Beach Villa + $1,500 Island Stash Pad
  addEnterableBuilding({
    name: "Key Leonida Villa",
    cx: 682,
    cz: -92,
    bw: 16,
    bd: 14,
    bh: 7.5,
    ceilY: 4.5,
    doorSide: 'west',
    doorWidth: 4.8,
    style: 'artdeco',
    neonColor: 0x06b6d4,
    interiorColor: 0x1e293b,
    floorColor: 0x475569,
    baseY: 0.85,
  });
  const stashPadMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(1.6, 1.6, 0.1, 20),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 1.7 })
  );
  stashPadMesh.position.set(683, 1.08, -92);
  worldGroup.add(stashPadMesh);
  islandStashPads.push({ x: 683, z: -92, radius: 2.3 });

  // Distant Offshore Island #2: Isla Cayo Leonida (center: 940, 220) — Ancient Ruins & Treasure Island
  const cayoX = 940;
  const cayoZ = 220;
  const cayoRx = 92;
  const cayoRz = 82;

  const cayoSand = new THREE.Mesh(islSandGeo, beachMat);
  cayoSand.scale.set(cayoRx, 1, cayoRz);
  cayoSand.position.set(cayoX, 0.05, cayoZ);
  cayoSand.receiveShadow = true;
  worldGroup.add(cayoSand);

  const cayoGrass = new THREE.Mesh(islGrassGeo, islGrassMat);
  cayoGrass.scale.set(cayoRx * 0.77, 1.25, cayoRz * 0.77);
  cayoGrass.position.set(cayoX + 3, 0.85, cayoZ - 2);
  cayoGrass.receiveShadow = true;
  worldGroup.add(cayoGrass);

  const cayoFoam = new THREE.Mesh(islFoamGeo, foamMat);
  cayoFoam.scale.set(cayoRx * 1.06, 1, cayoRz * 1.06);
  cayoFoam.position.set(cayoX, -0.05, cayoZ);
  worldGroup.add(cayoFoam);

  // Isla Cayo West Cove Pier (x: 840..872, z: 214..226)
  const cayoDock = new THREE.Mesh(new THREE.BoxGeometry(32, 0.35, 12), pierMat);
  cayoDock.position.set(856, 0.42, 220);
  cayoDock.receiveShadow = true;
  cayoDock.castShadow = true;
  worldGroup.add(cayoDock);
  for (let px = 843; px <= 867; px += 8) {
    const p1 = new THREE.Mesh(pilingGeo, pierMat);
    p1.position.set(px, -0.35, 214.5);
    const p2 = p1.clone();
    p2.position.z = 225.5;
    worldGroup.add(p1, p2);
  }
  addNeonStrip(841, 1.4, 214.6, 0.4, 1.6, 0.4, 0xfbbf24);
  addNeonStrip(841, 1.4, 225.4, 0.4, 1.6, 0.4, 0xfbbf24);

  // Isla Cayo Bush Runway (x: 896..976, z: 168..182)
  buildAirstrip(936, 175, 80, 14, 1.04, true);

  // Enterable #6: Ancient Spanish Watchtower / Treasure Vault Ruins on Isla Cayo Leonida
  addEnterableBuilding({
    name: 'Cayo Watchtower Ruins',
    cx: 954,
    cz: 252,
    bw: 15,
    bd: 15,
    bh: 11,
    ceilY: 4.8,
    doorSide: 'north',
    doorWidth: 5.2,
    style: 'vault',
    neonColor: 0xf59e0b,
    interiorColor: 0x292524,
    floorColor: 0x44403c,
    baseY: 0.96,
    stealth: true,
  });

  // Sculpted Limestone Cliffs & Ruined Stone Pillars around Cayo Treasure Courtyard (942, 224)
  const limestoneMat = new THREE.MeshStandardMaterial({
    color: 0x6b7280,
    normalMap: textures.rockNormal,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughness: 0.9,
    metalness: 0.05,
  });
  const cliffCoords: [number, number, number, number, number][] = [
    [986, 4.2, 206, 9.5, 11],
    [994, 5.4, 228, 11.0, 14],
    [984, 3.8, 250, 8.5, 10],
    [966, 3.2, 274, 9.0, 8.5],
    [906, 2.8, 268, 7.5, 7.0],
  ];
  for (const [cxCliff, cyCliff, czCliff, radCliff, hCliff] of cliffCoords) {
    const crag = new THREE.Mesh(new THREE.DodecahedronGeometry(radCliff, 1), limestoneMat);
    crag.scale.set(1.15, hCliff / (radCliff * 1.4), 0.95);
    crag.position.set(cxCliff, cyCliff, czCliff);
    crag.castShadow = true;
    crag.receiveShadow = true;
    worldGroup.add(crag);
    obstacles.push({ x: cxCliff, z: czCliff, radius: radCliff * 0.85, height: hCliff });
  }

  // Ancient weathered stone ruin pillars & glowing brazier lanterns framing the Cayo Treasure Plaza
  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x9ca3af,
    normalMap: textures.rockNormal,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.88,
  });
  const ruinTorchMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.1,
  });
  const archOffsets: [number, number, number][] = [
    [934, 218, 4.6],
    [950, 218, 4.6],
    [934, 232, 3.8],
    [950, 232, 4.4],
  ];
  for (const [px, pz, ph] of archOffsets) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, ph, 10), pillarMat);
    col.position.set(px, 1.05 + ph * 0.5, pz);
    col.castShadow = true;
    col.receiveShadow = true;
    const brazier = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), ruinTorchMat);
    brazier.position.set(px, 1.05 + ph + 0.25, pz);
    worldGroup.add(col, brazier);
    obstacles.push({ x: px, z: pz, radius: 0.78, height: ph + 1.2 });
  }
  const ruinGlow = new THREE.PointLight(0xf59e0b, 14, 24, 1.5);
  ruinGlow.position.set(942, 4.8, 224);
  worldGroup.add(ruinGlow);

  // Distant Offshore Island #3: Cayo Esperanza (center: 1380, -340) — Far Outer Atoll & Lighthouse
  const espX = 1380;
  const espZ = -340;
  const espRx = 112;
  const espRz = 96;

  const espSand = new THREE.Mesh(islSandGeo, beachMat);
  espSand.scale.set(espRx, 1, espRz);
  espSand.position.set(espX, 0.05, espZ);
  espSand.receiveShadow = true;
  worldGroup.add(espSand);

  const espGrass = new THREE.Mesh(islGrassGeo, islGrassMat);
  espGrass.scale.set(espRx * 0.78, 1.25, espRz * 0.78);
  espGrass.position.set(espX + 2, 0.85, espZ);
  espGrass.receiveShadow = true;
  worldGroup.add(espGrass);

  const espFoam = new THREE.Mesh(islFoamGeo, foamMat);
  espFoam.scale.set(espRx * 1.06, 1, espRz * 1.06);
  espFoam.position.set(espX, -0.05, espZ);
  worldGroup.add(espFoam);

  const espDock = new THREE.Mesh(new THREE.BoxGeometry(34, 0.35, 12), pierMat);
  espDock.position.set(1268, 0.42, -340);
  espDock.receiveShadow = true;
  espDock.castShadow = true;
  worldGroup.add(espDock);
  for (let px = 1255; px <= 1281; px += 8) {
    const p1 = new THREE.Mesh(pilingGeo, pierMat);
    p1.position.set(px, -0.35, -345.5);
    const p2 = p1.clone();
    p2.position.z = -334.5;
    worldGroup.add(p1, p2);
  }
  addNeonStrip(1252, 1.4, -345.4, 0.4, 1.6, 0.4, 0xec4899);
  addNeonStrip(1252, 1.4, -334.6, 0.4, 1.6, 0.4, 0xec4899);

  buildAirstrip(1385, -372, 100, 16, 1.04, true);

  addEnterableBuilding({
    name: 'Cayo Esperanza Fort',
    cx: 1410,
    cz: -306,
    bw: 15,
    bd: 14,
    bh: 10,
    ceilY: 4.5,
    doorSide: 'west',
    doorWidth: 5.0,
    style: 'vault',
    neonColor: 0xec4899,
    interiorColor: 0x1e293b,
    floorColor: 0x475569,
    baseY: 0.96,
  });

  const islandNames = isCanyon
    ? ['Mesa Mirage Oasis', 'Redstone Canyon Atoll', 'Sunspire Plateau']
    : isAlpine
    ? ['Frosthaven Cay', 'Glacier Watch Island', 'Boreal Summit Atoll']
    : ['Key Leonida Island', 'Isla Cayo Leonida', 'Cayo Esperanza'];

  // Real 3D Treasure Chest & Rotating Island Treasure Sites
  const treasureSpots: TreasureSpot[] = [
    {
      id: 'cayo_ruins',
      label: isCanyon ? 'Redstone Sunken Canyon' : isAlpine ? 'Glacier Watch Vault' : 'Isla Cayo Sunken Temple Courtyard',
      islandName: islandNames[1],
      x: 942,
      y: 1.08,
      z: 224,
    },
    {
      id: 'cayo_cove',
      label: isCanyon ? 'Canyon Mirage Cove' : isAlpine ? 'Frozen Lagoon Cove' : 'Isla Cayo Palm Lagoon',
      islandName: islandNames[1],
      x: 904,
      y: 0.96,
      z: 244,
    },
    {
      id: 'key_bluff',
      label: isCanyon ? 'Mesa Overlook' : isAlpine ? 'Frosthaven Ridge' : 'Key Leonida East Overlook',
      islandName: islandNames[0],
      x: 716,
      y: 0.96,
      z: -102,
    },
    {
      id: 'esperanza_cove',
      label: isCanyon ? 'Sunspire Bluff' : isAlpine ? 'Boreal Summit' : 'Cayo Esperanza Sunset Bluff',
      islandName: islandNames[2],
      x: 1435,
      y: 1.08,
      z: -322,
    },
  ];
  const treasureChest = createTreasureChestMesh();
  treasureChest.group.position.set(treasureSpots[0].x, treasureSpots[0].y, treasureSpots[0].z);
  worldGroup.add(treasureChest.group);

  // 7. World-Themed Foliage (Tropical Palms / Desert Agave & Scrub / Snowy Alpine Spruces)
  const palmPositions: [number, number][] = [];
  for (let z = -370; z <= 350; z += 26) {
    palmPositions.push([87, z]);
    if (Math.abs(z - 20) > 12 && Math.abs(z - -60) > 12 && Math.abs(z - -140) > 12 && Math.abs(z - 180) > 12) {
      palmPositions.push([68, z]);
    }
  }
  for (let x = -365; x <= 40; x += 48) {
    palmPositions.push([x, -396], [x, 372]);
  }
  palmPositions.push([-20, -20], [-20, -12], [-28, -20], [-12, -20]);

  const islandPalms: [number, number][] = [
    [624, -138], [634, -104], [648, -82], [666, -70], [705, -72], [728, -86],
    [742, -108], [744, -128], [724, -168], [662, -172], [638, -166], [658, -118],
    [708, -116], [722, -102], [692, -66], [622, -96],
    [884, 200], [888, 242], [902, 198], [914, 258], [924, 210], [958, 202],
    [968, 236], [964, 268], [932, 272], [898, 224], [916, 232], [974, 196],
    [876, 228], [948, 278], [982, 224], [920, 194],
    [1310, -356], [1324, -290], [1356, -274], [1398, -272], [1448, -290],
    [1462, -338], [1444, -394], [1388, -408], [1338, -396], [1302, -318],
  ];
  for (const ip of islandPalms) {
    palmPositions.push(ip);
  }

  const palmCount = palmPositions.length;
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.38, isAlpine ? 7.6 : 8.8, 8);
  trunkGeo.translate(0, isAlpine ? 3.8 : 4.4, 0);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: isAlpine ? 0x3e2723 : isCanyon ? 0x6b4f35 : 0x714e35,
    roughness: 0.92,
  });
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, palmCount);
  trunkInst.castShadow = true;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  if (isAlpine) {
    const pineConeGeo = new THREE.ConeGeometry(2.1, 3.0, 7);
    const pineMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 });
    const pineLayers = 3;
    const pineInst = new THREE.InstancedMesh(pineConeGeo, pineMat, palmCount * pineLayers);
    pineInst.castShadow = true;

    for (let i = 0; i < palmCount; i++) {
      const [px, pz] = palmPositions[i];
      const scale = 0.85 + Math.random() * 0.35;
      dummy.position.set(px, 0.12, pz);
      dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);
      obstacles.push({ x: px, z: pz, radius: 0.45 * scale, height: 8.2 * scale });

      for (let tier = 0; tier < pineLayers; tier++) {
        const tierScale = scale * (1.0 - tier * 0.24);
        dummy.position.set(px, (3.4 + tier * 2.1) * scale, pz);
        dummy.rotation.set(0, tier * 0.8 + i, 0);
        dummy.scale.set(tierScale, scale, tierScale);
        dummy.updateMatrix();
        const idx = i * pineLayers + tier;
        pineInst.setMatrixAt(idx, dummy.matrix);
        if (tier === 2) {
          tint.setHSL(0.45, 0.18, 0.72 + Math.random() * 0.12);
        } else {
          tint.setHSL(0.4, 0.45, 0.18 + tier * 0.05);
        }
        pineInst.setColorAt(idx, tint);
      }
    }
    trunkInst.instanceMatrix.needsUpdate = true;
    pineInst.instanceMatrix.needsUpdate = true;
    if (pineInst.instanceColor) pineInst.instanceColor.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    pineInst.computeBoundingSphere();
    worldGroup.add(trunkInst, pineInst);
  } else {
    const frondShape = new THREE.Shape();
    frondShape.moveTo(0, 0);
    frondShape.quadraticCurveTo(0.45, 1.8, 0.18, 3.6);
    frondShape.lineTo(0, 4.1);
    frondShape.lineTo(-0.18, 3.6);
    frondShape.quadraticCurveTo(-0.45, 1.8, 0, 0);
    const frondGeo = new THREE.ShapeGeometry(frondShape, 6);
    frondGeo.rotateX(Math.PI * 0.42);
    const fPos = frondGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < fPos.count; i++) {
      const z = fPos.getZ(i);
      fPos.setY(i, fPos.getY(i) - z * z * 0.095);
    }
    frondGeo.computeVertexNormals();

    const frondMat = new THREE.MeshStandardMaterial({
      color: isCanyon ? 0x65a30d : 0x15803d,
      roughness: 0.65,
      side: THREE.DoubleSide,
    });
    const frondsPerPalm = 7;
    const frondInst = new THREE.InstancedMesh(frondGeo, frondMat, palmCount * frondsPerPalm);
    frondInst.castShadow = true;

    for (let i = 0; i < palmCount; i++) {
      const [px, pz] = palmPositions[i];
      const scale = 0.85 + Math.random() * 0.35;
      const leanX = (Math.random() - 0.5) * 0.1;
      const leanZ = (Math.random() - 0.5) * 0.1;

      dummy.position.set(px, 0.12, pz);
      dummy.rotation.set(leanX, Math.random() * Math.PI * 2, leanZ);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);
      obstacles.push({ x: px, z: pz, radius: 0.42 * scale, height: 8.8 * scale });

      const crownX = px + leanZ * -3.2;
      const crownY = 8.6 * scale;
      const crownZ = pz + leanX * 3.2;
      const baseYaw = Math.random() * Math.PI;

      for (let f = 0; f < frondsPerPalm; f++) {
        const yaw = baseYaw + (f * Math.PI * 2) / frondsPerPalm + (Math.random() - 0.5) * 0.25;
        const pitch = -0.2 + (f % 2) * 0.26;
        dummy.position.set(crownX, crownY, crownZ);
        dummy.rotation.set(pitch, yaw, 0, 'YXZ');
        dummy.scale.set(scale, scale, scale);
        dummy.updateMatrix();
        const idx = i * frondsPerPalm + f;
        frondInst.setMatrixAt(idx, dummy.matrix);
        tint.setHSL(
          (isCanyon ? 0.24 : 0.33) + (Math.random() - 0.5) * 0.05,
          isCanyon ? 0.45 : 0.62,
          0.3 + Math.random() * 0.1
        );
        frondInst.setColorAt(idx, tint);
      }
    }
    trunkInst.instanceMatrix.needsUpdate = true;
    frondInst.instanceMatrix.needsUpdate = true;
    if (frondInst.instanceColor) frondInst.instanceColor.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    frondInst.computeBoundingSphere();
    worldGroup.add(trunkInst, frondInst);
  }

  // Urban Street Furniture: Knockable Fire Hydrants (with hose nozzles) & Solid Steel Bollards
  const hydBodyGeo = new THREE.CylinderGeometry(0.16, 0.19, 0.72, 10);
  const hydCapGeo = new THREE.SphereGeometry(0.17, 10, 8);
  const hydNozzleGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.44, 8);
  hydNozzleGeo.rotateZ(Math.PI / 2);
  const hydMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.4, metalness: 0.35 });
  const hydNozzleMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.85 });

  const addFireHydrant = (hx: number, hz: number) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(hydBodyGeo, hydMat);
    body.position.y = 0.36;
    body.castShadow = true;
    const cap = new THREE.Mesh(hydCapGeo, hydMat);
    cap.position.y = 0.72;
    const nozzles = new THREE.Mesh(hydNozzleGeo, hydNozzleMat);
    nozzles.position.y = 0.52;
    const topNut = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 6), hydNozzleMat);
    topNut.position.y = 0.88;
    g.add(body, cap, nozzles, topNut);
    g.position.set(hx, 0.14, hz);
    worldGroup.add(g);
    knockables.push({
      kind: 'hydrant',
      group: g,
      x: hx,
      z: hz,
      baseY: 0.14,
      radius: 0.32,
      height: 0.95,
      knocked: false,
      fallProgress: 0,
      fallDirX: 0,
      fallDirZ: 1,
      vx: 0,
      vy: 0,
      vz: 0,
      sprayTimer: 0,
      resetTimer: 0,
    });
  };

  const bolGeo = new THREE.CylinderGeometry(0.09, 0.1, 0.85, 8);
  const bolMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.8 });
  for (let z = -130; z <= 90; z += 32) {
    addFireHydrant(66.5, z);
    if (z % 64 === 0) addFireHydrant(10.5, z + 6);
    if (z % 64 === 32) addFireHydrant(-49.5, z);
    const bol = new THREE.Mesh(bolGeo, bolMat);
    bol.position.set(84.4, 0.55, z + 10);
    bol.castShadow = true;
    worldGroup.add(bol);
    obstacles.push({ x: 84.4, z: z + 10, radius: 0.22, height: 0.95 });
  }

  // Warm Streetlight PointLight Pools along Ocean Drive & Vice Plaza (catches wet asphalt puddles!)
  const poolCoords: [number, number, number][] = [
    [76, 60, 0xf59e0b],
    [76, 0, 0xf43f5e],
    [76, -60, 0x06b6d4],
    [20, 20, 0xf59e0b],
    [-20, -20, 0xf43f5e],
    [-60, -60, 0x38bdf8],
  ];
  for (const [px, pz, col] of poolCoords) {
    const pool = new THREE.PointLight(col, 24, 34, 1.7);
    pool.position.set(px, 6.2, pz);
    worldGroup.add(pool);
  }

  // 8. Knockable Street Lamps (cars can smash & drive right over them!)
  const lampPositions: [number, number][] = [];
  for (const rx of roadXs) {
    const zStep = rx >= -60 ? 45 : 90;
    for (let z = -360; z <= 240; z += zStep) {
      lampPositions.push([rx - 9.2, z]);
      lampPositions.push([rx + 9.2, z + 20]);
    }
  }
  const poleBaseGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.36, 8);
  const poleGeo = new THREE.CylinderGeometry(0.1, 0.15, 6.3, 8);
  poleGeo.translate(0, 3.15, 0);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x18202c, metalness: 0.78, roughness: 0.3 });
  const armGeo = new THREE.BoxGeometry(0.12, 0.12, 1.1);
  const bulbGeo = new THREE.SphereGeometry(0.28, 8, 8);
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.35,
  });
  streetLampMaterials.push(bulbMat);

  for (const [lx, lz] of lampPositions) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(poleBaseGeo, poleMat);
    base.position.y = 0.18;
    const pole = new THREE.Mesh(poleGeo, poleMat);
    const arm = new THREE.Mesh(armGeo, poleMat);
    arm.position.set(0, 6.25, 0.45);
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(0, 6.12, 0.92);
    g.add(base, pole, arm, bulb);
    g.position.set(lx, 0.1, lz);
    worldGroup.add(g);

    knockables.push({
      kind: 'lamp',
      group: g,
      x: lx,
      z: lz,
      baseY: 0.1,
      radius: 0.28,
      height: 6.4,
      knocked: false,
      fallProgress: 0,
      fallDirX: 0,
      fallDirZ: 1,
      vx: 0,
      vy: 0,
      vz: 0,
      sprayTimer: 0,
      resetTimer: 0,
      bulbMesh: bulb,
    });
  }

  // 9. Wide Bidirectional Stunt & Plane Takeoff Ramps
  const rampMat = new THREE.MeshStandardMaterial({
    map: textures.chevronRamp,
    roughness: 0.5,
    metalness: 0.25,
    emissive: 0xf43f5e,
    emissiveMap: textures.chevronRamp,
    emissiveIntensity: 0.45,
  });

  const addStuntRamp = (
    x: number,
    z: number,
    width: number,
    length: number,
    height: number,
    angleY: number,
    baseY = 0.02
  ) => {
    const rShape = new THREE.Shape();
    rShape.moveTo(0, 0);
    rShape.lineTo(length * 0.43, height);
    rShape.lineTo(length * 0.57, height);
    rShape.lineTo(length, 0);
    rShape.closePath();

    const rGeo = new THREE.ExtrudeGeometry(rShape, {
      depth: width,
      bevelEnabled: false,
    });
    rGeo.translate(-length / 2, 0, -width / 2);
    rGeo.rotateY(-Math.PI / 2);

    const mesh = new THREE.Mesh(rGeo, rampMat);
    mesh.position.set(x, baseY, z);
    mesh.rotation.y = angleY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    worldGroup.add(mesh);

    const apexEdge = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.12, 0.09, length * 0.14),
      new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 1.8 })
    );
    apexEdge.position.set(x, baseY + height, z);
    apexEdge.rotation.y = angleY;
    worldGroup.add(apexEdge);

    ramps.push({ x, z, baseY, width, length, height, angleY });
  };

  // Mainland Street, Beach, Airstrip, Airport & Port Ramps (usable by BOTH cars and planes!)
  addStuntRamp(76, -15, 7.6, 16.0, 2.8, 0, 0.02);
  addStuntRamp(112, 42, 8.6, 16.5, 3.1, Math.PI / 2, 0.02);
  addStuntRamp(108, -118, 14.0, 20.0, 3.3, 0, 0.08);
  addStuntRamp(-178, 310, 15.0, 22.0, 4.0, Math.PI / 2, 0.08);
  addStuntRamp(-332, 310, 14.0, 20.0, 3.6, Math.PI / 2, 0.08);
  addStuntRamp(-40, 315, 11.0, 18.0, 3.4, Math.PI / 2, 0.02);
  addStuntRamp(-60, 55, 7.6, 16.0, 2.7, Math.PI, 0.02);
  addStuntRamp(-220, -220, 10.0, 18.0, 3.4, 0, 0.02);
  addStuntRamp(-300, -60, 9.0, 17.0, 3.1, Math.PI / 2, 0.02);
  // Island Ramps seated flush on island terrain baseY
  addStuntRamp(624, -92, 9.0, 16.5, 2.9, Math.PI / 2, 0.92);
  addStuntRamp(892, 175, 11.0, 18.0, 3.0, Math.PI / 2, 1.05);
  addStuntRamp(1335, -310, 12.0, 18.0, 3.2, Math.PI / 2, 1.05);

  // 10. Natural Perimeter Coastal / Canyon / Alpine Formations
  const rockGeo = new THREE.DodecahedronGeometry(isCanyon || isAlpine ? 6.5 : 3.2, 1);
  const rockMat = new THREE.MeshStandardMaterial({
    color: isCanyon ? 0x9a3412 : isAlpine ? 0xe2e8f0 : 0x526071,
    normalMap: textures.rockNormal,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.9,
  });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, 80);
  let rIdx = 0;
  for (let x = -430; x <= 115; x += 28) {
    dummy.position.set(x, isCanyon ? 3.5 : isAlpine ? 4.2 : 0.6, -422);
    dummy.scale.set(1.4, isCanyon ? 1.8 : isAlpine ? 2.1 : 0.75, 1.2);
    dummy.rotation.set(0.2, x, 0.1);
    dummy.updateMatrix();
    if (rIdx < 80) {
      rockInst.setMatrixAt(rIdx++, dummy.matrix);
      obstacles.push({ x, z: -422, radius: isCanyon || isAlpine ? 7.2 : 3.9, height: isCanyon || isAlpine ? 14 : 3.0 });
    }

    dummy.position.set(x, isCanyon ? 3.5 : isAlpine ? 4.2 : 0.6, 405);
    dummy.updateMatrix();
    if (rIdx < 80) {
      rockInst.setMatrixAt(rIdx++, dummy.matrix);
      obstacles.push({ x, z: 405, radius: isCanyon || isAlpine ? 7.2 : 3.9, height: isCanyon || isAlpine ? 14 : 3.0 });
    }
  }
  if (isCanyon || isAlpine) {
    for (let z = -380; z <= 360; z += 56) {
      dummy.position.set(-422, isAlpine ? 5.5 : 4.5, z);
      dummy.scale.set(1.6, isAlpine ? 2.4 : 2.0, 1.8);
      dummy.rotation.set(0.1, z * 0.4, 0.05);
      dummy.updateMatrix();
      if (rIdx < 80) {
        rockInst.setMatrixAt(rIdx++, dummy.matrix);
        obstacles.push({ x: -422, z, radius: 7.5, height: 18 });
      }
    }
  }
  rockInst.count = rIdx;
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.computeBoundingSphere();
  worldGroup.add(rockInst);

  const islands: IslandZone[] = [
    {
      name: islandNames[0],
      x: islandX,
      z: islandZ,
      radiusX: islandRx,
      radiusZ: islandRz,
      groundY: 0.92,
      dockBounds: { minX: 582, maxX: 614, minZ: -126, maxZ: -114, topY: 0.6 },
      airstripBounds: { minX: 646, maxX: 734, minZ: -156, maxZ: -140, topY: 1.01 },
    },
    {
      name: islandNames[1],
      x: cayoX,
      z: cayoZ,
      radiusX: cayoRx,
      radiusZ: cayoRz,
      groundY: 1.05,
      dockBounds: { minX: 840, maxX: 872, minZ: 214, maxZ: 226, topY: 0.6 },
      airstripBounds: { minX: 896, maxX: 976, minZ: 168, maxZ: 182, topY: 1.12 },
    },
    {
      name: islandNames[2],
      x: espX,
      z: espZ,
      radiusX: espRx,
      radiusZ: espRz,
      groundY: 1.05,
      dockBounds: { minX: 1251, maxX: 1285, minZ: -346, maxZ: -334, topY: 0.6 },
      airstripBounds: { minX: 1335, maxX: 1435, minZ: -380, maxZ: -364, topY: 1.12 },
    },
  ];

  const mainlandAirstrips = [
    {
      name: isCanyon ? 'Redstone Strip' : isAlpine ? 'Frost Bay Airstrip' : 'Vice Beach Airstrip',
      minX: 98,
      maxX: 118,
      minZ: -285,
      maxZ: -135,
      topY: 0.13,
    },
    {
      name: isCanyon ? 'Area 52 Canyon Airbase' : isAlpine ? 'Glacier International Airport' : 'Vice International Airport',
      minX: -365,
      maxX: -155,
      minZ: 299,
      maxZ: 321,
      topY: 0.15,
    },
  ];

  scene.add(worldGroup);

  return {
    buildings,
    obstacles,
    knockables,
    interiors,
    ramps,
    roadNodes,
    skyDome,
    oceanMesh,
    oceanUniforms,
    skyDomeMat,
    trafficSignals: { nsGreenMat, nsRedMat, ewGreenMat, ewRedMat },
    yachts,
    neonMaterials,
    streetLampMaterials,
    skyscraperMat,
    artDecoMat,
    pierBounds: {
      minX: 121.5,
      maxX: 186,
      minZ: 36,
      maxZ: 48,
      topY: 0.53,
    },
    shorelineX: 143.5,
    mainlandAirstrip: {
      minX: 98,
      maxX: 118,
      minZ: -285,
      maxZ: -135,
    },
    mainlandAirstrips,
    roadXs,
    roadZs,
    island: islands[0],
    islands,
    treasureChest,
    treasureSpots,
    repairPads,
    supplyPads,
    islandStashPads,
    hypercarSpawn: { x: -111.5, z: -85, heading: -Math.PI / 2 },
    worldId,
    worldGroup,
    mainlandBounds: {
      minX: -435,
      maxX: 143.5,
      minZ: -428,
      maxZ: 412,
    },
    playableBounds: {
      minX: -460,
      maxX: 1850,
      minZ: -720,
      maxZ: 720,
    },
  };
}
