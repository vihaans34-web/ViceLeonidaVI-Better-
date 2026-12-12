import * as THREE from 'three';
import { CharacterId, VehicleKind, WeaponId } from './types';

export interface VehicleRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  hoodGroup: THREE.Group;
  frontBumperGroup: THREE.Group;
  rearBumperGroup: THREE.Group;
  wheels: THREE.Group[];
  frontSteerPivots: THREE.Group[];
  lightbarRed?: THREE.Mesh;
  lightbarBlue?: THREE.Mesh;
  headlightMat: THREE.MeshStandardMaterial;
  taillightMat: THREE.MeshStandardMaterial;
  paintMat: THREE.MeshPhysicalMaterial;
  glassMat: THREE.MeshPhysicalMaterial;
  headlightBeamL?: THREE.SpotLight;
  headlightBeamR?: THREE.SpotLight;
  afterburnerMats?: THREE.MeshStandardMaterial[];
  propellerGroup?: THREE.Group;
}

export interface CharacterRig {
  group: THREE.Group;
  hips: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  leftLeg: THREE.Group;
  leftShin: THREE.Group;
  rightLeg: THREE.Group;
  rightShin: THREE.Group;
  leftArm: THREE.Group;
  leftForearm: THREE.Group;
  rightArm: THREE.Group;
  rightForearm: THREE.Group;
  torso: THREE.Mesh;
  weaponMesh: THREE.Group;
  weaponAlign?: THREE.Group;
  pistolSlide?: THREE.Mesh;
  muzzleFlash?: THREE.Mesh;
  baseHipY: number;
  weaponVariants?: {
    pistol: THREE.Group;
    smg: THREE.Group;
    shotgun: THREE.Group;
  };
}

export function createVehicleMesh(
  kind: VehicleKind,
  paintColor: number,
  contactShadowTex: THREE.Texture,
  enableRealHeadlights = false
): VehicleRig {
  if (kind === 'boat') {
    return createBoatMesh(paintColor, contactShadowTex, enableRealHeadlights);
  }
  if (kind === 'plane') {
    return createPlaneMesh(paintColor, contactShadowTex, enableRealHeadlights);
  }
  if (kind === 'jet') {
    return createFighterJetMesh(paintColor, contactShadowTex, enableRealHeadlights);
  }
  if (kind === 'airliner') {
    return createAirlinerMesh(paintColor, contactShadowTex, enableRealHeadlights);
  }
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const isHypercar = kind === 'hypercar';
  const isSupercar = kind === 'supercar' || isHypercar;
  const isRoadster = kind === 'roadster';
  const isPolice = kind === 'police';
  const isSuv = kind === 'suv';

  const length = isHypercar ? 4.84 : isSuv ? 4.85 : isSupercar ? 4.68 : 4.45;
  const width = isHypercar ? 2.18 : isSupercar ? 2.08 : 1.94;
  const bodyH = isHypercar ? 0.46 : isSuv ? 0.82 : isSupercar ? 0.54 : 0.62;
  const cabinH = isHypercar ? 0.39 : isSuv ? 0.66 : isSupercar ? 0.44 : 0.52;
  const wheelRadius = isSuv ? 0.42 : 0.36;
  const halfL = length / 2;

  // 1. Soft Radial Contact Shadow
  const shadowGeo = new THREE.PlaneGeometry(width * 1.5, length * 1.28);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.position.y = 0.025;
  group.add(shadow);

  // Materials
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: paintColor,
    metalness: 0.72,
    roughness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 0.65,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x0f1117,
    roughness: 0.5,
    metalness: 0.3,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.92,
    roughness: 0.16,
    envMapIntensity: 0.65,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x050a14,
    metalness: 0.12,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 0.6,
    transparent: true,
    opacity: 0.84,
  });

  // 2. Sculpted Lower Body Shell (Extruded with aerodynamic nose & rear haunches)
  const shape = new THREE.Shape();
  shape.moveTo(-halfL, 0.24);
  shape.lineTo(halfL - 0.16, 0.24);
  shape.lineTo(halfL, 0.36);
  shape.lineTo(halfL - 0.08, 0.24 + bodyH * (isSupercar ? 0.62 : 0.86));
  shape.lineTo(halfL * 0.48, 0.24 + bodyH * 0.94);
  shape.lineTo(halfL * 0.24, 0.24 + bodyH);
  shape.lineTo(-halfL * 0.85, 0.24 + bodyH);
  shape.lineTo(-halfL, 0.24 + bodyH * 0.72);
  shape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(shape, {
    depth: width - 0.18,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.06,
    bevelSegments: 3,
  });
  hullGeo.center();
  hullGeo.rotateY(-Math.PI / 2);

  const hullMesh = new THREE.Mesh(hullGeo, paintMat);
  hullMesh.position.y = wheelRadius * 0.88 + bodyH * 0.45;
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  bodyGroup.add(hullMesh);

  // Separate Hinged Hood Panel for realistic crash deformation / crumpling
  const hoodGroup = new THREE.Group();
  const hoodPivotZ = halfL * 0.34;
  const hoodLen = halfL * 0.58;
  hoodGroup.position.set(0, wheelRadius * 0.88 + bodyH * 0.92, hoodPivotZ);
  const hoodPanel = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.68, 0.055, hoodLen),
    isHypercar ? carbonMat : paintMat
  );
  hoodPanel.position.set(0, 0.02, hoodLen * 0.5);
  hoodPanel.rotation.x = isHypercar ? 0.13 : 0.07;
  hoodPanel.castShadow = true;
  hoodGroup.add(hoodPanel);
  const afterburnerMats: THREE.MeshStandardMaterial[] = [];
  if (isHypercar) {
    // Twin sculpted hood vents + cyan center pin-stripe (dims when parked stealthily)
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x06b6d4, emissiveIntensity: 0.28 });
    afterburnerMats.push(stripeMat);
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.06, hoodLen * 0.92),
      stripeMat
    );
    stripe.position.set(0, 0.025, hoodLen * 0.5);
    stripe.rotation.x = 0.13;
    hoodGroup.add(stripe);
  }
  bodyGroup.add(hoodGroup);

  // Dark underbody skirt & wheel-arch liners so wheels never clip weirdly
  const skirtGeo = new THREE.BoxGeometry(width * 0.92, 0.14, length * 0.94);
  const skirtMesh = new THREE.Mesh(skirtGeo, carbonMat);
  skirtMesh.position.set(0, wheelRadius * 0.72, 0);
  bodyGroup.add(skirtMesh);

  if (isHypercar) {
    // Neon cyan plasma underglow rails & aero side blades (powers up when ignition starts)
    const underglowMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.2,
    });
    afterburnerMats.push(underglowMat);
    for (const sx of [-width * 0.48, width * 0.48]) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, length * 0.48), carbonMat);
      blade.position.set(sx, wheelRadius * 0.95, -0.05);
      const glow = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, length * 0.68), underglowMat);
      glow.position.set(sx * 0.92, wheelRadius * 0.62, 0);
      bodyGroup.add(blade, glow);
    }
  }

  // Police white doors + side badge stripe
  if (isPolice) {
    const doorGeo = new THREE.BoxGeometry(width + 0.02, bodyH * 0.74, length * 0.44);
    const doorMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      metalness: 0.2,
      roughness: 0.22,
      clearcoat: 0.95,
    });
    const doorMesh = new THREE.Mesh(doorGeo, doorMat);
    doorMesh.position.set(0, wheelRadius * 0.88 + bodyH * 0.5, -0.04);
    doorMesh.castShadow = true;
    bodyGroup.add(doorMesh);

    // Front push-bar bullbar
    const bullBar = new THREE.Mesh(new THREE.BoxGeometry(width * 0.55, 0.28, 0.12), chromeMat);
    bullBar.position.set(0, wheelRadius * 0.95, halfL + 0.08);
    bodyGroup.add(bullBar);
  }

  // 3. Sculpted Fastback / Greenhouse Cabin (Extruded sloped A-pillar & C-pillar)
  if (!isRoadster) {
    const cabShape = new THREE.Shape();
    const cFront = isSupercar ? halfL * 0.38 : halfL * 0.42;
    const cBack = isSuv ? -halfL * 0.86 : -halfL * 0.78;
    const topFront = isSuv ? halfL * 0.14 : halfL * 0.06;
    const topBack = isSuv ? -halfL * 0.72 : -halfL * 0.44;

    cabShape.moveTo(cBack, 0);
    cabShape.lineTo(cFront, 0);
    cabShape.lineTo(topFront, cabinH);
    cabShape.lineTo(topBack, cabinH);
    cabShape.closePath();

    const cabGeo = new THREE.ExtrudeGeometry(cabShape, {
      depth: width * 0.76,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    cabGeo.translate(0, 0, -(width * 0.76) / 2);
    cabGeo.rotateY(-Math.PI / 2);

    const cabinMesh = new THREE.Mesh(cabGeo, glassMat);
    cabinMesh.position.set(0, wheelRadius * 0.88 + bodyH * 0.92, 0);
    cabinMesh.castShadow = true;
    bodyGroup.add(cabinMesh);

    // Painted roof panel over greenhouse
    const roofLen = Math.abs(topFront - topBack);
    const roofCenterZ = (topFront + topBack) / 2;
    const roofGeo = new THREE.BoxGeometry(width * 0.72, 0.06, roofLen * 0.95);
    const roofMesh = new THREE.Mesh(
      roofGeo,
      isPolice ? new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, clearcoat: 0.9, roughness: 0.2 }) : paintMat
    );
    roofMesh.position.set(0, wheelRadius * 0.88 + bodyH * 0.92 + cabinH + 0.03, roofCenterZ);
    bodyGroup.add(roofMesh);
  } else {
    // Roadster sloped windshield + dual roll hoops + leather seats
    const wsGeo = new THREE.BoxGeometry(width * 0.78, 0.42, 0.07);
    const wsMesh = new THREE.Mesh(wsGeo, glassMat);
    wsMesh.position.set(0, wheelRadius * 0.9 + bodyH + 0.14, 0.56);
    wsMesh.rotation.x = -0.62;
    bodyGroup.add(wsMesh);

    const hoopGeo = new THREE.TorusGeometry(0.18, 0.04, 8, 14, Math.PI);
    const hoopL = new THREE.Mesh(hoopGeo, chromeMat);
    hoopL.position.set(-0.42, wheelRadius * 0.9 + bodyH + 0.08, -0.68);
    const hoopR = hoopL.clone();
    hoopR.position.x = 0.42;
    bodyGroup.add(hoopL, hoopR);

    const seatGeo = new THREE.BoxGeometry(0.42, 0.36, 0.22);
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.75 });
    const s1 = new THREE.Mesh(seatGeo, seatMat);
    s1.position.set(-0.42, wheelRadius * 0.9 + bodyH + 0.06, -0.35);
    const s2 = s1.clone();
    s2.position.x = 0.42;
    bodyGroup.add(s1, s2);
  }

  // 4. Side Mirrors, Front Grille Splitter, Rear Diffuser, Spoiler & Quad Exhausts
  const mirrorGeo = new THREE.BoxGeometry(0.18, 0.09, 0.12);
  const mirL = new THREE.Mesh(mirrorGeo, paintMat);
  mirL.position.set(-width * 0.53, wheelRadius * 0.9 + bodyH + 0.06, halfL * 0.26);
  const mirR = mirL.clone();
  mirR.position.x = width * 0.53;
  bodyGroup.add(mirL, mirR);

  // Front & Rear Bumper Assemblies (detach/skew slightly on impacts)
  const frontBumperGroup = new THREE.Group();
  frontBumperGroup.position.set(0, wheelRadius * 0.68, halfL);
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(width * (isHypercar ? 1.05 : 0.98), 0.07, isHypercar ? 0.36 : 0.28), carbonMat);
  splitter.position.set(0, -0.05, 0.02);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(width * 0.68, 0.18, 0.08), carbonMat);
  grille.position.set(0, 0.08, 0.02);
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.5 });
  const fPlate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.04), plateMat);
  fPlate.position.set(0, 0.02, 0.06);
  frontBumperGroup.add(splitter, grille, fPlate);
  if (isHypercar) {
    const canardL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.26), carbonMat);
    canardL.position.set(-width * 0.52, 0.02, -0.04);
    const canardR = canardL.clone();
    canardR.position.x = width * 0.52;
    frontBumperGroup.add(canardL, canardR);
  }
  bodyGroup.add(frontBumperGroup);

  const rearBumperGroup = new THREE.Group();
  rearBumperGroup.position.set(0, wheelRadius * 0.68, -halfL);
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(width * 0.96, 0.16, 0.24), carbonMat);
  diffuser.position.set(0, -0.04, 0.02);
  const rPlate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.04), plateMat);
  rPlate.position.set(0, 0.08, -0.02);
  rearBumperGroup.add(diffuser, rPlate);
  bodyGroup.add(rearBumperGroup);

  // Interior Dashboard & Steering Wheel visible behind tinted glass
  const dash = new THREE.Mesh(new THREE.BoxGeometry(width * 0.68, 0.22, 0.42), carbonMat);
  dash.position.set(0, wheelRadius * 0.9 + bodyH + 0.05, halfL * 0.16);
  const steerWheel = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.025, 6, 12), carbonMat);
  steerWheel.position.set(-0.34, wheelRadius * 0.9 + bodyH + 0.15, halfL * 0.04);
  steerWheel.rotation.x = -0.35;
  bodyGroup.add(dash, steerWheel);

  if (isSupercar) {
    const wpGeo = new THREE.BoxGeometry(0.06, isHypercar ? 0.36 : 0.26, 0.24);
    const wpL = new THREE.Mesh(wpGeo, carbonMat);
    wpL.position.set(isHypercar ? -0.44 : -0.56, wheelRadius * 0.88 + bodyH + (isHypercar ? 0.14 : 0.09), -halfL + 0.24);
    const wpR = wpL.clone();
    wpR.position.x = isHypercar ? 0.44 : 0.56;
    const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(width * (isHypercar ? 1.04 : 0.98), 0.05, isHypercar ? 0.42 : 0.34), carbonMat);
    wingBlade.position.set(0, wheelRadius * 0.88 + bodyH + (isHypercar ? 0.32 : 0.22), -halfL + 0.22);
    bodyGroup.add(wpL, wpR, wingBlade);
    if (isHypercar) {
      const endplateGeo = new THREE.BoxGeometry(0.05, 0.26, 0.46);
      const epL = new THREE.Mesh(endplateGeo, paintMat);
      epL.position.set(-width * 0.52, wheelRadius * 0.88 + bodyH + 0.3, -halfL + 0.22);
      const epR = epL.clone();
      epR.position.x = width * 0.52;
      const sharkFin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.26, 0.82), carbonMat);
      sharkFin.position.set(0, wheelRadius * 0.88 + bodyH + 0.22, -halfL * 0.42);
      bodyGroup.add(epL, epR, sharkFin);
    }
  }

  // Quad / Twin Chrome Exhausts + Hypercar Afterburner Cores
  const exGeo = new THREE.CylinderGeometry(isHypercar ? 0.08 : 0.055, isHypercar ? 0.08 : 0.055, 0.22, 10);
  exGeo.rotateX(Math.PI / 2);
  const exhaustXs = isHypercar ? [-0.22, 0.22] : [-0.52, -0.36, 0.36, 0.52];
  for (const exX of exhaustXs) {
    if (!isSupercar && Math.abs(exX) < 0.4) continue;
    const ex = new THREE.Mesh(exGeo, chromeMat);
    ex.position.set(exX, wheelRadius * (isHypercar ? 0.72 : 0.58), -halfL - 0.03);
    bodyGroup.add(ex);
    if (isHypercar) {
      const abMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.25,
      });
      afterburnerMats.push(abMat);
      const abCore = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.04, 0.08, 8).rotateX(Math.PI / 2), abMat);
      abCore.position.set(exX, wheelRadius * 0.72, -halfL - 0.13);
      bodyGroup.add(abCore);
    }
  }

  // 5. LED Headlights, DRLs & Taillight Bar
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfde047,
    emissiveIntensity: 1.55,
    roughness: 0.18,
  });
  const hlGeo = new THREE.BoxGeometry(0.4, 0.11, 0.08);
  const hlL = new THREE.Mesh(hlGeo, headlightMat);
  hlL.position.set(-width * 0.34, wheelRadius * 0.88 + bodyH * 0.3, halfL + 0.01);
  const hlR = hlL.clone();
  hlR.position.x = width * 0.34;
  bodyGroup.add(hlL, hlR);

  let headlightBeamL: THREE.SpotLight | undefined;
  let headlightBeamR: THREE.SpotLight | undefined;
  if (enableRealHeadlights) {
    headlightBeamL = new THREE.SpotLight(0xfffbeb, 0, 44, Math.PI / 4.8, 0.6, 1.5);
    headlightBeamL.position.set(-width * 0.32, wheelRadius * 0.9 + bodyH * 0.3, halfL + 0.15);
    headlightBeamL.target.position.set(-width * 0.25, 0.1, halfL + 20);
    bodyGroup.add(headlightBeamL, headlightBeamL.target);

    headlightBeamR = new THREE.SpotLight(0xfffbeb, 0, 44, Math.PI / 4.8, 0.6, 1.5);
    headlightBeamR.position.set(width * 0.32, wheelRadius * 0.9 + bodyH * 0.3, halfL + 0.15);
    headlightBeamR.target.position.set(width * 0.25, 0.1, halfL + 20);
    bodyGroup.add(headlightBeamR, headlightBeamR.target);
  }

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xef4444,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const tlGeo = new THREE.BoxGeometry(isSupercar ? width * 0.88 : 0.42, 0.1, 0.08);
  if (isSupercar) {
    const tlBar = new THREE.Mesh(tlGeo, taillightMat);
    tlBar.position.set(0, wheelRadius * 0.88 + bodyH * 0.52, -halfL - 0.01);
    bodyGroup.add(tlBar);
  } else {
    const tlL = new THREE.Mesh(tlGeo, taillightMat);
    tlL.position.set(-width * 0.32, wheelRadius * 0.88 + bodyH * 0.48, -halfL - 0.01);
    const tlR = tlL.clone();
    tlR.position.x = width * 0.32;
    bodyGroup.add(tlL, tlR);
  }

  // Police Lightbar
  let lightbarRed: THREE.Mesh | undefined;
  let lightbarBlue: THREE.Mesh | undefined;
  if (isPolice) {
    const roofTopY = wheelRadius * 0.88 + bodyH * 0.92 + cabinH + 0.08;
    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.07, 0.26), carbonMat);
    barBase.position.set(0, roofTopY, -0.05);
    const redMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xff1122,
      emissiveIntensity: 2.6,
    });
    const blueMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x1188ff,
      emissiveIntensity: 2.6,
    });
    lightbarRed = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.1, 0.24), redMat);
    lightbarRed.position.set(-0.32, roofTopY + 0.04, -0.05);
    lightbarBlue = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.1, 0.24), blueMat);
    lightbarBlue.position.set(0.32, roofTopY + 0.04, -0.05);
    bodyGroup.add(barBase, lightbarRed, lightbarBlue);
  }

  // 6. Multi-Spoke Alloy Wheels + Rubber Tires + Brake Calipers
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x12141a,
    roughness: 0.86,
    metalness: 0.08,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: isHypercar ? 0x22d3ee : isSupercar ? 0xfbbf24 : 0xdbeafe,
    metalness: 0.94,
    roughness: 0.15,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: isHypercar ? 0x06b6d4 : isSupercar ? 0xef4444 : 0xf59e0b,
    metalness: 0.5,
    roughness: 0.3,
  });

  const tireGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.29, 22);
  tireGeo.rotateZ(Math.PI / 2);
  const rimOuterGeo = new THREE.CylinderGeometry(wheelRadius * 0.68, wheelRadius * 0.68, 0.3, 18);
  rimOuterGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.31, wheelRadius * 1.18, 0.055);
  const hubGeo = new THREE.CylinderGeometry(wheelRadius * 0.2, wheelRadius * 0.2, 0.32, 10);
  hubGeo.rotateZ(Math.PI / 2);
  const calGeo = new THREE.BoxGeometry(0.18, 0.16, 0.14);

  const wheels: THREE.Group[] = [];
  const frontSteerPivots: THREE.Group[] = [];

  const wheelPositions: [number, number, boolean][] = [
    [-width * 0.47, halfL * 0.62, true],
    [width * 0.47, halfL * 0.62, true],
    [-width * 0.47, -halfL * 0.62, false],
    [width * 0.47, -halfL * 0.62, false],
  ];

  for (const [wx, wz, isFront] of wheelPositions) {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(wx, wheelRadius, wz);

    // Non-spinning brake caliper
    const caliper = new THREE.Mesh(calGeo, caliperMat);
    caliper.position.set(wx > 0 ? -0.04 : 0.04, 0.06, -0.1);
    steerPivot.add(caliper);

    const wheelSpinGroup = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    const rimRing = new THREE.Mesh(rimOuterGeo, carbonMat);
    const hub = new THREE.Mesh(hubGeo, rimMat);
    wheelSpinGroup.add(tire, rimRing, hub);

    // 5-Spoke Star Alloy Spokes
    for (let s = 0; s < 3; s++) {
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.rotation.x = (s * Math.PI) / 3;
      wheelSpinGroup.add(spoke);
    }

    steerPivot.add(wheelSpinGroup);
    group.add(steerPivot);

    wheels.push(wheelSpinGroup);
    if (isFront) {
      frontSteerPivots.push(steerPivot);
    }
  }

  return {
    group,
    bodyGroup,
    hoodGroup,
    frontBumperGroup,
    rearBumperGroup,
    wheels,
    frontSteerPivots,
    lightbarRed,
    lightbarBlue,
    headlightMat,
    taillightMat,
    paintMat,
    glassMat,
    headlightBeamL,
    headlightBeamR,
    afterburnerMats: afterburnerMats.length > 0 ? afterburnerMats : undefined,
  };
}

const SKIN_TONES = [0xe8be9e, 0xd9a17e, 0xc68863, 0xa86b49, 0x845036, 0x5c3724];
const HAIR_TONES = [0x171210, 0x2c1e16, 0x4b3121, 0x71492a, 0xa67c52, 0x3b3b40];
const PANTS_TONES = [0x1e293b, 0x0f172a, 0x334155, 0x3f3f46, 0x78716c, 0x1e3a5f];

export function createCharacterMesh(
  preset: CharacterId | 'civilian' | 'police' | 'hunter',
  contactShadowTex: THREE.Texture,
  tintColor?: number,
  variantSeed = 0
): CharacterRig {
  const group = new THREE.Group();
  const seed = Math.abs(Math.floor(variantSeed + (tintColor ?? 0)));

  // Soft contact shadow
  const shGeo = new THREE.PlaneGeometry(1.12, 1.12);
  shGeo.rotateX(-Math.PI / 2);
  const shMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const sh = new THREE.Mesh(shGeo, shMat);
  sh.position.y = 0.02;
  group.add(sh);

  const skinColor =
    preset === 'lucia'
      ? 0xd49b78
      : preset === 'jason'
      ? 0xe0ac8b
      : preset === 'police'
      ? 0xd9a17e
      : SKIN_TONES[seed % SKIN_TONES.length];

  const jacketColor =
    preset === 'lucia'
      ? 0xe11d48
      : preset === 'jason'
      ? 0x0284c7
      : preset === 'police'
      ? 0x1e3a8a
      : tintColor ?? (preset === 'hunter' ? 0xb45309 : 0x64748b);

  const pantsColor =
    preset === 'police'
      ? 0x0f172a
      : preset === 'lucia'
      ? 0x1e293b
      : preset === 'jason'
      ? 0x334155
      : preset === 'hunter'
      ? 0x451a03
      : PANTS_TONES[seed % PANTS_TONES.length];

  const hairColor =
    preset === 'lucia'
      ? 0x1c1412
      : preset === 'jason'
      ? 0x452c1e
      : HAIR_TONES[(seed >> 2) % HAIR_TONES.length];

  const shortSleeves = (preset === 'civilian' || preset === 'hunter') && seed % 2 === 0;

  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.56, metalness: 0.02 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: jacketColor, roughness: 0.68, metalness: 0.05 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.82 });
  const shoeUpperMat = new THREE.MeshStandardMaterial({
    color: preset === 'police' ? 0x09090b : seed % 2 === 0 ? 0xf8fafc : 0x1e293b,
    roughness: 0.45,
  });
  const shoeSoleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.72 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.72 });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5, metalness: 0.25 });

  // Root hip pivot (y = 0.87 puts bottom of shoes flush at y = 0)
  const baseHipY = 0.87;
  const hips = new THREE.Group();
  hips.position.y = baseHipY;
  group.add(hips);

  // Pelvis / hip block
  const pelvis = new THREE.Mesh(
    new THREE.CylinderGeometry(0.155, 0.145, 0.14, 12),
    pantsMat
  );
  pelvis.scale.set(1.12, 1, 0.72);
  pelvis.position.y = 0.01;
  pelvis.castShadow = true;
  hips.add(pelvis);

  // Belt & metallic buckle
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.045, 12), beltMat);
  belt.scale.set(1.13, 1, 0.74);
  belt.position.y = 0.065;
  const buckle = new THREE.Mesh(
    new THREE.BoxGeometry(0.055, 0.04, 0.025),
    new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.88, roughness: 0.22 })
  );
  buckle.position.set(0, 0.065, 0.118);
  hips.add(belt, buckle);

  // Articulated 2-Segment Legs (Thigh -> Knee -> Shin/Calf -> Layered Shoe)
  const thighGeo = new THREE.CylinderGeometry(0.082, 0.064, 0.40, 10);
  const kneeGeo = new THREE.SphereGeometry(0.062, 8, 8);
  const calfGeo = new THREE.CylinderGeometry(0.063, 0.044, 0.39, 10);

  const buildLeg = (sideX: number) => {
    const leg = new THREE.Group();
    leg.position.set(sideX, -0.02, 0);

    const thigh = new THREE.Mesh(thighGeo, pantsMat);
    thigh.position.y = -0.20;
    thigh.castShadow = true;

    const shin = new THREE.Group();
    shin.position.y = -0.40;

    const knee = new THREE.Mesh(kneeGeo, pantsMat);
    const calf = new THREE.Mesh(calfGeo, pantsMat);
    calf.position.y = -0.195;
    calf.castShadow = true;

    const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.042, 0.04, 8), skinMat);
    ankle.position.y = -0.39;

    const shoeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.065, 0.22), shoeUpperMat);
    shoeUpper.position.set(0, -0.422, 0.036);
    shoeUpper.castShadow = true;

    const shoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.024, 0.232), shoeSoleMat);
    shoeSole.position.set(0, -0.448, 0.038);

    const shoeToe = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), shoeUpperMat);
    shoeToe.scale.set(1.0, 0.56, 1.15);
    shoeToe.position.set(0, -0.428, 0.135);

    shin.add(knee, calf, ankle, shoeUpper, shoeSole, shoeToe);
    leg.add(thigh, shin);
    return { leg, shin };
  };

  const lLeg = buildLeg(-0.105);
  const rLeg = buildLeg(0.105);
  hips.add(lLeg.leg, rLeg.leg);

  // Articulated Torso Group
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 0.07;
  hips.add(torsoGroup);

  // Clean contoured torso
  const torsoGeo = new THREE.CylinderGeometry(0.21, 0.165, 0.56, 14);
  torsoGeo.translate(0, 0.28, 0);
  torsoGeo.scale(1.12, 1.0, 0.72);
  const torso = new THREE.Mesh(torsoGeo, jacketMat);
  torso.castShadow = true;
  torsoGroup.add(torso);

  // Subtle inner collar / shirt V-front
  const shirtColor = preset === 'police' ? 0x0f172a : preset === 'lucia' ? 0xf8fafc : 0xf1f5f9;
  const shirtFront = new THREE.Mesh(
    new THREE.CylinderGeometry(0.115, 0.095, 0.44, 10),
    new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.72 })
  );
  shirtFront.scale.set(0.82, 1, 0.45);
  shirtFront.position.set(0, 0.30, 0.082);
  torsoGroup.add(shirtFront);

  if (preset === 'police') {
    const vest = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.34, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.58 })
    );
    vest.position.set(0, 0.32, 0.01);
    const badge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.015, 6),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.9, roughness: 0.2 })
    );
    badge.rotation.x = Math.PI / 2;
    badge.position.set(-0.095, 0.41, 0.132);
    torsoGroup.add(vest, badge);
  } else if (preset === 'hunter') {
    const packMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.85 });
    const strapMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.65 });
    const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.14), packMat);
    backpack.position.set(0, 0.31, -0.17);
    backpack.castShadow = true;
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.3, 10), strapMat);
    roll.rotation.z = Math.PI / 2;
    roll.position.set(0, 0.49, -0.16);
    torsoGroup.add(backpack, roll);
  }

  // Clean, Natural Head Group (No creepy bulging eyes, boxy nose, or double jaw)
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.55;
  torsoGroup.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.072, 0.14, 12), skinMat);
  neck.position.set(0, 0.06, 0);
  headGroup.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 18, 16), skinMat);
  head.scale.set(0.90, 1.06, 0.96);
  head.position.set(0, 0.225, 0);
  head.castShadow = true;
  headGroup.add(head);

  const wearShades =
    preset === 'lucia' ||
    preset === 'jason' ||
    preset === 'police' ||
    (preset === 'civilian' && seed % 2 === 0);

  if (wearShades) {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x09090b, metalness: 0.85, roughness: 0.16 });
    const lensMat = new THREE.MeshPhysicalMaterial({ color: 0x020617, metalness: 0.35, roughness: 0.06, clearcoat: 1.0 });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.01, 0.02), frameMat);
    bridge.position.set(0, 0.236, 0.145);
    headGroup.add(bridge);
    for (const sx of [-1, 1]) {
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.034, 0.018), lensMat);
      lens.position.set(sx * 0.046, 0.232, 0.143);
      headGroup.add(lens);
    }
  } else {
    // Soft, calm low-contrast eyes flush with face (zero staring white eyeballs)
    const softEyeMat = new THREE.MeshStandardMaterial({ color: 0x271e1a, roughness: 0.35 });
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), softEyeMat);
      eye.scale.set(1.15, 0.85, 0.45);
      eye.position.set(sx * 0.044, 0.232, 0.141);
      headGroup.add(eye);
    }
  }

  // Clean Hair / Headwear Varieties (properly sized over cranium so zero skin pokes through)
  if (preset === 'police') {
    const hairTrim = new THREE.Mesh(new THREE.SphereGeometry(0.158, 16, 12), hairMat);
    hairTrim.scale.set(0.91, 0.96, 0.97);
    hairTrim.position.set(0, 0.24, -0.015);
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.154, 0.085, 16),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.48 })
    );
    cap.position.set(0, 0.34, 0.005);
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.20, 0.022, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x020617, roughness: 0.18 })
    );
    visor.position.set(0, 0.30, 0.13);
    visor.rotation.x = 0.14;
    const capBadge = new THREE.Mesh(
      new THREE.SphereGeometry(0.018, 6, 6),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.9, roughness: 0.2 })
    );
    capBadge.position.set(0, 0.345, 0.15);
    headGroup.add(hairTrim, cap, visor, capBadge);
  } else if (preset === 'lucia' || (preset === 'civilian' && seed % 5 === 3)) {
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.162, 16, 14), hairMat);
    crown.scale.set(0.92, 1.0, 1.0);
    crown.position.set(0, 0.252, -0.018);
    const ponytail = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.19, 4, 8), hairMat);
    ponytail.position.set(0, 0.18, -0.165);
    ponytail.rotation.x = 0.42;
    headGroup.add(crown, ponytail);
  } else if (preset === 'civilian' && seed % 5 === 2) {
    // Smooth medium/bob hair
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.164, 16, 14), hairMat);
    crown.scale.set(0.94, 1.02, 1.02);
    crown.position.set(0, 0.25, -0.02);
    const backBob = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 12), hairMat);
    backBob.scale.set(0.95, 1.08, 0.85);
    backBob.position.set(0, 0.17, -0.045);
    headGroup.add(crown, backBob);
  } else if (preset === 'civilian' && seed % 5 === 4) {
    // Full hair beneath a clean baseball cap
    const baseHair = new THREE.Mesh(new THREE.SphereGeometry(0.159, 14, 12), hairMat);
    baseHair.scale.set(0.91, 0.98, 0.98);
    baseHair.position.set(0, 0.24, -0.015);
    const capDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.164, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      jacketMat
    );
    capDome.scale.set(0.93, 0.95, 0.98);
    capDome.position.set(0, 0.258, -0.004);
    const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.018, 0.12), jacketMat);
    capBrim.position.set(0, 0.272, 0.132);
    capBrim.rotation.x = 0.08;
    headGroup.add(baseHair, capDome, capBrim);
  } else if (preset === 'hunter') {
    const hairTrim = new THREE.Mesh(new THREE.SphereGeometry(0.158, 16, 12), hairMat);
    hairTrim.scale.set(0.91, 0.96, 0.97);
    hairTrim.position.set(0, 0.24, -0.015);
    const hatMat = new THREE.MeshStandardMaterial({ color: 0x78553a, roughness: 0.84 });
    const bandMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.28, 0.022, 18), hatMat);
    brim.position.set(0, 0.305, 0);
    brim.castShadow = true;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.155, 0.12, 16), hatMat);
    crown.position.set(0, 0.37, 0);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.158, 0.16, 0.025, 16), bandMat);
    band.position.set(0, 0.325, 0);
    headGroup.add(hairTrim, brim, crown, band);
  } else {
    // Clean textured short crop / fade
    const hairTop = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), hairMat);
    hairTop.scale.set(0.91, 0.98, 0.99);
    hairTop.position.set(0, 0.252, -0.016);
    headGroup.add(hairTop);
  }

  // Articulated 2-Segment Arms (Shoulder -> Upper Arm -> Elbow -> Forearm -> Rounded Hand)
  const shoulderGeo = new THREE.SphereGeometry(0.064, 10, 8);
  const upperArmGeo = new THREE.CylinderGeometry(0.056, 0.047, 0.26, 10);
  const elbowGeo = new THREE.SphereGeometry(0.045, 8, 8);
  const forearmGeo = new THREE.CylinderGeometry(0.046, 0.036, 0.24, 10);
  const armClothMat = jacketMat;
  const forearmMat = shortSleeves ? skinMat : jacketMat;

  const buildArm = (sideX: number, addWatch: boolean) => {
    const arm = new THREE.Group();
    arm.position.set(sideX, 0.49, 0);

    const shoulder = new THREE.Mesh(shoulderGeo, armClothMat);
    const upper = new THREE.Mesh(upperArmGeo, armClothMat);
    upper.position.y = -0.13;
    upper.castShadow = true;

    const forearm = new THREE.Group();
    forearm.position.y = -0.26;

    const elbow = new THREE.Mesh(elbowGeo, forearmMat);
    const lower = new THREE.Mesh(forearmGeo, forearmMat);
    lower.position.y = -0.12;
    lower.castShadow = true;

    if (addWatch) {
      const watch = new THREE.Mesh(
        new THREE.CylinderGeometry(0.041, 0.041, 0.024, 10),
        new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.9, roughness: 0.2 })
      );
      watch.position.y = -0.22;
      forearm.add(watch);
    }

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), skinMat);
    hand.scale.set(0.85, 1.15, 0.95);
    hand.position.set(0, -0.27, 0.008);

    forearm.add(elbow, lower, hand);
    arm.add(shoulder, upper, forearm);
    return { arm, forearm };
  };

  const lArm = buildArm(-0.245, true);
  const rArm = buildArm(0.245, false);

  // Detailed Realistic Weapon Variants attached cleanly in right hand
  // weaponAlign turns the gun barrel straight ahead when the arm angles inward in two-handed stance.
  // weaponMesh rotates +90deg on X so gun +Z (barrel) runs along forearm -Y (forward when raised)
  // and gun +Y (top/sights) aligns with world +Y (up).
  const weaponAlign = new THREE.Group();
  weaponAlign.position.set(0, -0.265, 0.015);
  const weaponMesh = new THREE.Group();
  weaponMesh.rotation.x = Math.PI / 2;
  weaponAlign.add(weaponMesh);

  const bluedSteelMat = new THREE.MeshStandardMaterial({ color: 0x1e2631, metalness: 0.88, roughness: 0.24 });
  const polymerMat = new THREE.MeshStandardMaterial({ color: 0x111419, metalness: 0.08, roughness: 0.82 });
  const chromeSteelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.94, roughness: 0.16 });
  const boreMat = new THREE.MeshStandardMaterial({ color: 0x05070a, roughness: 0.95 });
  const tritiumMat = new THREE.MeshStandardMaterial({
    color: 0x4ade80,
    emissive: 0x22c55e,
    emissiveIntensity: 1.5,
  });
  const opticLensMat = new THREE.MeshPhysicalMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.9,
    roughness: 0.1,
    clearcoat: 1.0,
  });
  const walnutMat = new THREE.MeshStandardMaterial({ color: 0x5c280c, roughness: 0.68, metalness: 0.04 });
  const shellMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.44 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.9, roughness: 0.22 });

  // 1. Tactical 9mm Semi-Auto Pistol (~0.25m)
  const pistolGroup = new THREE.Group();
  const pFrame = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.026, 0.195), polymerMat);
  pFrame.position.set(0, 0.018, 0.09);
  const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.112, 0.048), polymerMat);
  pGrip.position.set(0, -0.042, 0.012);
  pGrip.rotation.x = -0.22;
  const pMagPlate = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.012, 0.052), bluedSteelMat);
  pMagPlate.position.set(0, -0.098, -0.002);
  pMagPlate.rotation.x = -0.22;
  const pGuardBottom = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.008, 0.052), polymerMat);
  pGuardBottom.position.set(0, -0.016, 0.068);
  const pGuardFront = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.028, 0.008), polymerMat);
  pGuardFront.position.set(0, -0.003, 0.092);
  const pTrigger = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.018, 0.008), chromeSteelMat);
  pTrigger.position.set(0, -0.001, 0.064);
  pTrigger.rotation.x = 0.25;

  const pistolSlide = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.034, 0.205), bluedSteelMat);
  pistolSlide.position.set(0, 0.046, 0.095);
  pistolSlide.castShadow = true;
  const pEjectPort = new THREE.Mesh(new THREE.BoxGeometry(0.040, 0.014, 0.042), chromeSteelMat);
  pEjectPort.position.set(0, 0.054, 0.105);
  const pBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.032, 10), chromeSteelMat);
  pBarrel.rotation.x = Math.PI / 2;
  pBarrel.position.set(0, 0.046, 0.204);
  const pBore = new THREE.Mesh(new THREE.CircleGeometry(0.0065, 8), boreMat);
  pBore.position.set(0, 0.046, 0.221);
  const pFrontSight = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.01, 0.012), tritiumMat);
  pFrontSight.position.set(0, 0.067, 0.186);
  const pRearSight = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.01, 0.012), bluedSteelMat);
  pRearSight.position.set(0, 0.067, 0.012);
  const pTacLight = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.068, 8), polymerMat);
  pTacLight.rotation.x = Math.PI / 2;
  pTacLight.position.set(0, 0.001, 0.155);
  pistolGroup.add(
    pFrame,
    pGrip,
    pMagPlate,
    pGuardBottom,
    pGuardFront,
    pTrigger,
    pistolSlide,
    pEjectPort,
    pBarrel,
    pBore,
    pFrontSight,
    pRearSight,
    pTacLight
  );

  // 2. Tactical Micro-SMG (~0.46m PDW with reflex sight, extended mag & foregrip)
  const smgGroup = new THREE.Group();
  const sUpper = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.054, 0.30), bluedSteelMat);
  sUpper.position.set(0, 0.044, 0.12);
  sUpper.castShadow = true;
  const sRail = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.012, 0.22), polymerMat);
  sRail.position.set(0, 0.076, 0.11);
  const sOptic = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.03, 0.058), polymerMat);
  sOptic.position.set(0, 0.094, 0.095);
  const sOpticGlass = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.02, 0.006), opticLensMat);
  sOpticGlass.position.set(0, 0.096, 0.068);
  const sLower = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.032, 0.20), polymerMat);
  sLower.position.set(0, 0.01, 0.08);
  const sGrip = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.105, 0.044), polymerMat);
  sGrip.position.set(0, -0.045, 0.015);
  sGrip.rotation.x = -0.24;
  const sMag = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.185, 0.038), bluedSteelMat);
  sMag.position.set(0, -0.088, 0.125);
  sMag.rotation.x = 0.16;
  const sForegrip = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.09, 8), polymerMat);
  sForegrip.position.set(0, -0.042, 0.215);
  const sShroud = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.11, 10), bluedSteelMat);
  sShroud.rotation.x = Math.PI / 2;
  sShroud.position.set(0, 0.044, 0.315);
  const sSuppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.11, 10), polymerMat);
  sSuppressor.rotation.x = Math.PI / 2;
  sSuppressor.position.set(0, 0.044, 0.385);
  const sStock = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.055, 0.16), bluedSteelMat);
  sStock.position.set(0, 0.028, -0.09);
  smgGroup.add(
    sUpper,
    sRail,
    sOptic,
    sOpticGlass,
    sLower,
    sGrip,
    sMag,
    sForegrip,
    sShroud,
    sSuppressor,
    sStock
  );
  smgGroup.visible = false;

  // 3. Tactical 12-Gauge Pump Shotgun (~0.84m with wood furniture & side shell saddle)
  const shotgunGroup = new THREE.Group();
  const shReceiver = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.068, 0.21), bluedSteelMat);
  shReceiver.position.set(0, 0.032, 0.105);
  shReceiver.castShadow = true;
  const shBolt = new THREE.Mesh(new THREE.BoxGeometry(0.050, 0.018, 0.055), chromeSteelMat);
  shBolt.position.set(0, 0.042, 0.12);
  const shBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.54, 10), bluedSteelMat);
  shBarrel.rotation.x = Math.PI / 2;
  shBarrel.position.set(0, 0.052, 0.47);
  shBarrel.castShadow = true;
  const shMagTube = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.44, 10), bluedSteelMat);
  shMagTube.rotation.x = Math.PI / 2;
  shMagTube.position.set(0, 0.022, 0.42);
  const shClamp = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.05, 0.022), bluedSteelMat);
  shClamp.position.set(0, 0.038, 0.60);
  const shBead = new THREE.Mesh(new THREE.SphereGeometry(0.005, 6, 6), brassMat);
  shBead.position.set(0, 0.070, 0.725);
  const shPump = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.19, 10), walnutMat);
  shPump.rotation.x = Math.PI / 2;
  shPump.position.set(0, 0.020, 0.365);
  const shStock = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.088, 0.25), walnutMat);
  shStock.position.set(0, 0.002, -0.10);
  shStock.rotation.x = 0.16;
  const shButtpad = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.094, 0.024), polymerMat);
  shButtpad.position.set(0, -0.018, -0.22);
  shButtpad.rotation.x = 0.16;
  const shGuard = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.026, 0.052), polymerMat);
  shGuard.position.set(0, -0.012, 0.068);
  // 4-shell side saddle
  for (let si = 0; si < 4; si++) {
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.042, 6), shellMat);
    shell.position.set(-0.028, 0.032, 0.06 + si * 0.026);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0075, 0.01, 6), brassMat);
    rim.position.set(-0.028, 0.054, 0.06 + si * 0.026);
    shotgunGroup.add(shell, rim);
  }
  shotgunGroup.add(
    shReceiver,
    shBolt,
    shBarrel,
    shMagTube,
    shClamp,
    shBead,
    shPump,
    shStock,
    shButtpad,
    shGuard
  );
  shotgunGroup.visible = false;

  // Compact 3D Muzzle Flash Star at Barrel Tip
  const muzzleFlash = new THREE.Mesh(
    new THREE.ConeGeometry(0.075, 0.19, 6),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.92 })
  );
  muzzleFlash.rotation.x = Math.PI / 2;
  muzzleFlash.position.set(0, 0.046, 0.28);
  muzzleFlash.visible = false;

  weaponMesh.add(pistolGroup, smgGroup, shotgunGroup, muzzleFlash);
  weaponAlign.visible = preset === 'lucia' || preset === 'jason' || preset === 'police';
  rArm.forearm.add(weaponAlign);

  torsoGroup.add(lArm.arm, rArm.arm);

  // Realistic human height & build diversity across civilians
  if (preset === 'civilian') {
    const hScale = 0.94 + ((seed % 7) / 6) * 0.12;
    const wScale = 0.93 + (((seed >> 3) % 5) / 4) * 0.14;
    group.scale.set(wScale, hScale, wScale);
  } else if (preset === 'lucia') {
    group.scale.set(0.95, 0.97, 0.95);
  } else if (preset === 'jason') {
    group.scale.set(1.03, 1.03, 1.02);
  }

  return {
    group,
    hips,
    torsoGroup,
    headGroup,
    leftLeg: lLeg.leg,
    leftShin: lLeg.shin,
    rightLeg: rLeg.leg,
    rightShin: rLeg.shin,
    leftArm: lArm.arm,
    leftForearm: lArm.forearm,
    rightArm: rArm.arm,
    rightForearm: rArm.forearm,
    torso,
    weaponMesh,
    weaponAlign,
    pistolSlide,
    muzzleFlash,
    baseHipY,
    weaponVariants: {
      pistol: pistolGroup,
      smg: smgGroup,
      shotgun: shotgunGroup,
    },
  };
}

export function animateCharacterRig(
  rig: CharacterRig,
  walkPhase: number,
  speedNorm: number,
  opts?: {
    aiming?: boolean;
    gunStance?: boolean;
    weapon?: WeaponId;
    recoil?: number;
    cowering?: boolean;
    swimming?: boolean;
    idleTime?: number;
    seed?: number;
  }
): void {
  const s = Math.min(1.2, Math.max(0, speedNorm));
  const idleTime = opts?.idleTime ?? 0;
  const seed = opts?.seed ?? 0;
  const recoil = opts?.recoil ?? 0;
  const weapon = opts?.weapon ?? 'pistol';
  const gunStance = Boolean((opts?.gunStance || opts?.aiming) && !opts?.cowering && !opts?.swimming && rig.weaponAlign?.visible);

  if (opts?.swimming) {
    const stroke = idleTime * 5.5;
    rig.hips.position.y = rig.baseHipY;
    rig.hips.rotation.set(0.32, 0, 0);
    rig.torsoGroup.rotation.set(0.25, Math.sin(stroke) * 0.12, 0);
    rig.headGroup.rotation.set(-0.35, 0, 0);
    rig.leftLeg.rotation.set(-0.2 + Math.sin(stroke) * 0.45, 0, 0);
    rig.rightLeg.rotation.set(-0.2 - Math.sin(stroke) * 0.45, 0, 0);
    rig.leftShin.rotation.x = 0.25;
    rig.rightShin.rotation.x = 0.25;
    rig.leftArm.rotation.set(-1.35 + Math.cos(stroke) * 0.6, 0, -0.35);
    rig.rightArm.rotation.set(-1.35 - Math.cos(stroke) * 0.6, 0, 0.35);
    rig.leftForearm.rotation.set(-0.45, 0, 0);
    rig.rightForearm.rotation.set(-0.45, 0, 0);
    if (rig.weaponAlign) rig.weaponAlign.rotation.z = 0;
    if (rig.muzzleFlash) rig.muzzleFlash.visible = false;
    return;
  }

  if (s < 0.05) {
    const breath = Math.sin(idleTime * 2.0 + seed) * 0.01;
    if (gunStance) {
      // Grounded Two-Handed Combat Gun Stance (knees bent, lead foot forward, bladed torso)
      rig.hips.position.y = rig.baseHipY - 0.045 + breath * 0.22;
      rig.hips.rotation.set(0, 0.22, 0);
      rig.torsoGroup.rotation.set(0.08 - recoil * 0.04, -0.14, 0);
      rig.headGroup.rotation.set(-0.05, -0.08, 0);

      rig.leftLeg.rotation.set(-0.28, 0, -0.07);
      rig.leftShin.rotation.x = 0.34;
      rig.rightLeg.rotation.set(0.24, 0, 0.07);
      rig.rightShin.rotation.x = 0.22;
    } else {
      // Natural calm standing idle
      rig.hips.position.y = rig.baseHipY + breath * 0.35;
      rig.hips.rotation.set(0, 0, Math.sin(idleTime * 0.7 + seed) * 0.015);
      rig.torsoGroup.rotation.set(breath * 0.6, Math.sin(idleTime * 0.55 + seed) * 0.03, 0);
      rig.headGroup.rotation.set(Math.sin(idleTime * 0.8 + seed) * 0.02, Math.sin(idleTime * 0.45 + seed * 1.7) * 0.08, 0);

      rig.leftLeg.rotation.set(0.02, 0, 0);
      rig.leftShin.rotation.x = 0.04;
      rig.rightLeg.rotation.set(-0.02, 0, 0);
      rig.rightShin.rotation.x = 0.04;
    }
  } else {
    // Articulated walk / sprint kinematics
    const strideAmp = THREE.MathUtils.lerp(0.36, 0.70, Math.min(1, s));
    const swingL = Math.sin(walkPhase) * strideAmp;
    const swingR = -swingL;

    rig.hips.position.y = rig.baseHipY - (1 - Math.abs(Math.cos(walkPhase))) * 0.04 * Math.min(1, s);
    rig.hips.rotation.set(0, gunStance ? 0.16 : Math.sin(walkPhase) * 0.075 * Math.min(1, s), Math.cos(walkPhase) * 0.02 * Math.min(1, s));

    if (gunStance) {
      rig.torsoGroup.rotation.set(0.09 - recoil * 0.04, -0.08 + Math.sin(walkPhase) * 0.03, 0);
      rig.headGroup.rotation.set(-0.04, -0.08, 0);
    } else {
      rig.torsoGroup.rotation.set(THREE.MathUtils.lerp(0.04, 0.16, Math.max(0, s - 0.5) * 2), -Math.sin(walkPhase) * 0.095 * Math.min(1, s), 0);
      rig.headGroup.rotation.set(-rig.torsoGroup.rotation.x * 0.5, Math.sin(walkPhase) * 0.03, 0);
    }

    rig.leftLeg.rotation.set(-swingL, 0, 0);
    rig.rightLeg.rotation.set(-swingR, 0, 0);
    const kneeL = Math.max(0, Math.sin(walkPhase + 0.55)) * (0.42 + 0.42 * Math.min(1, s));
    const kneeR = Math.max(0, -Math.sin(walkPhase + 0.55)) * (0.42 + 0.42 * Math.min(1, s));
    rig.leftShin.rotation.x = kneeL;
    rig.rightShin.rotation.x = kneeR;
  }

  // Arms & Two-Handed Weapon Holding Pose
  if (gunStance) {
    const aimRaise = opts?.aiming ? 0.08 : 0;
    const kick = recoil * 0.17;
    const walkBob = s >= 0.05 ? Math.sin(walkPhase * 2) * 0.025 : 0;

    rig.rightArm.rotation.set(-1.28 - aimRaise - kick * 0.65 + walkBob, 0, -0.32);
    rig.rightForearm.rotation.set(-0.26 + aimRaise * 0.4 - kick * 0.9, 0, -0.24);

    if (weapon === 'smg' || weapon === 'shotgun') {
      // Support hand grips forward handguard / pump forend
      rig.leftArm.rotation.set(-1.18 - aimRaise - kick * 0.3 + walkBob, 0, 0.28);
      rig.leftForearm.rotation.set(-0.36 - kick * 0.4, 0, 0.24);
    } else {
      // Classic two-handed Weaver/Isosceles support hand wrapping pistol grip
      rig.leftArm.rotation.set(-1.05 - aimRaise - kick * 0.35 + walkBob, 0, 0.36);
      rig.leftForearm.rotation.set(-0.52 - kick * 0.45, 0, 0.34);
    }

    if (rig.weaponAlign) {
      rig.weaponAlign.rotation.z = 0.48;
    }
    if (rig.pistolSlide) {
      rig.pistolSlide.position.z = 0.095 - recoil * 0.045;
    }
    if (rig.muzzleFlash) {
      rig.muzzleFlash.visible = recoil > 0.66;
      if (rig.muzzleFlash.visible) {
        const mzZ = weapon === 'shotgun' ? 0.78 : weapon === 'smg' ? 0.47 : 0.27;
        const mzY = weapon === 'shotgun' ? 0.052 : 0.045;
        rig.muzzleFlash.position.set(0, mzY, mzZ);
        const fScale = weapon === 'shotgun' ? 1.45 : weapon === 'smg' ? 1.1 : 0.9;
        rig.muzzleFlash.scale.set(fScale, fScale, fScale);
      }
    }
  } else {
    if (rig.weaponAlign) rig.weaponAlign.rotation.z = 0;
    if (rig.pistolSlide) rig.pistolSlide.position.z = 0.095;
    if (rig.muzzleFlash) rig.muzzleFlash.visible = false;

    if (s < 0.05) {
      rig.leftArm.rotation.set(0.03, 0, -0.06);
      rig.leftForearm.rotation.set(-0.20, 0, 0);
      rig.rightArm.rotation.set(0.03, 0, 0.06);
      rig.rightForearm.rotation.set(-0.20, 0, 0);
    } else {
      const armAmp = THREE.MathUtils.lerp(0.36, 0.70, Math.min(1, s)) * 0.78;
      const swingL = Math.sin(walkPhase) * armAmp;
      const swingR = -swingL;
      rig.leftArm.rotation.set(swingL, 0, -0.07);
      rig.leftForearm.rotation.set(-0.24 - Math.max(0, -swingL) * 0.52, 0, 0);
      rig.rightArm.rotation.set(swingR, 0, 0.07);
      rig.rightForearm.rotation.set(-0.24 - Math.max(0, -swingR) * 0.52, 0, 0);
    }
  }
}

export function setRigWeapon(rig: CharacterRig, weapon: WeaponId | null): void {
  if (rig.weaponAlign) {
    rig.weaponAlign.visible = weapon !== null;
  }
  if (!rig.weaponVariants) return;
  rig.weaponVariants.pistol.visible = weapon === 'pistol';
  rig.weaponVariants.smg.visible = weapon === 'smg';
  rig.weaponVariants.shotgun.visible = weapon === 'shotgun';
}

export function createYachtMesh(): THREE.Group {
  const yacht = new THREE.Group();
  const hullMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.22,
    clearcoat: 0.9,
  });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.78 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.05,
    metalness: 0.2,
    clearcoat: 1.0,
  });

  // Tapered hull
  const shape = new THREE.Shape();
  shape.moveTo(-1.8, -5.5);
  shape.lineTo(1.8, -5.5);
  shape.lineTo(2.0, 1.5);
  shape.lineTo(0, 6.2);
  shape.lineTo(-2.0, 1.5);
  shape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(shape, { depth: 1.4, bevelEnabled: true, bevelThickness: 0.25, bevelSize: 0.2 });
  hullGeo.rotateX(-Math.PI / 2);
  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.position.y = -0.35;
  hull.castShadow = true;

  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.12, 8.8), deckMat);
  deck.position.set(0, 1.15, -0.6);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.15, 4.6), hullMat);
  cabin.position.set(0, 1.75, -1.2);

  const bridgeGlass = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.55, 2.2), glassMat);
  bridgeGlass.position.set(0, 1.9, 0.1);

  const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.15, 3.8), hullMat);
  upperDeck.position.set(0, 2.38, -1.4);

  yacht.add(hull, deck, cabin, bridgeGlass, upperDeck);
  return yacht;
}

function createBoatMesh(
  paintColor: number,
  contactShadowTex: THREE.Texture,
  enableRealHeadlights = false
): VehicleRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const shadowGeo = new THREE.PlaneGeometry(3.2, 7.6);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    })
  );
  shadow.position.y = 0.02;
  group.add(shadow);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: paintColor,
    metalness: 0.35,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const whiteHullMat = new THREE.MeshPhysicalMaterial({
    color: 0xf1f5f9,
    metalness: 0.12,
    roughness: 0.24,
    clearcoat: 0.9,
  });
  const teakMat = new THREE.MeshStandardMaterial({ color: 0x7c4a26, roughness: 0.78 });
  const carbonMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5, metalness: 0.4 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, metalness: 0.92, roughness: 0.16 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x06101f,
    metalness: 0.15,
    roughness: 0.08,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.82,
  });

  // Tapered cigarette speedboat hull (+Z is bow/forward)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-1.05, -2.95);
  hullShape.lineTo(1.05, -2.95);
  hullShape.lineTo(1.12, 0.75);
  hullShape.lineTo(0.0, 3.25);
  hullShape.lineTo(-1.12, 0.75);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.82,
    bevelEnabled: true,
    bevelThickness: 0.18,
    bevelSize: 0.14,
    bevelSegments: 2,
  });
  hullGeo.rotateX(Math.PI / 2);
  const lowerHull = new THREE.Mesh(hullGeo, whiteHullMat);
  lowerHull.position.y = 0.58;
  lowerHull.castShadow = true;
  lowerHull.receiveShadow = true;
  bodyGroup.add(lowerHull);

  // Colored racing deck cap & foredeck stripe
  const deckGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  deckGeo.rotateX(Math.PI / 2);
  const deckShell = new THREE.Mesh(deckGeo, paintMat);
  deckShell.position.y = 0.82;
  deckShell.scale.set(0.96, 1, 0.97);
  deckShell.castShadow = true;
  bodyGroup.add(deckShell);

  // Teak cockpit floor
  const teakFloor = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.08, 2.35), teakMat);
  teakFloor.position.set(0, 0.68, -0.65);
  bodyGroup.add(teakFloor);

  // Wrap-around smoked windscreen
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.42, 0.08), glassMat);
  windshield.position.set(0, 1.06, 0.48);
  windshield.rotation.x = -0.58;
  const sideGlassL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.34, 0.92), glassMat);
  sideGlassL.position.set(-0.85, 1.0, 0.02);
  const sideGlassR = sideGlassL.clone();
  sideGlassR.position.x = 0.85;
  bodyGroup.add(windshield, sideGlassL, sideGlassR);

  // Twin bucket seats & helm steering wheel
  const seatMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 });
  for (const sx of [-0.4, 0.4]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.44), seatMat);
    seat.position.set(sx, 0.95, -0.42);
    bodyGroup.add(seat);
  }
  const helmWheel = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.028, 6, 12), chromeMat);
  helmWheel.position.set(-0.4, 1.02, 0.16);
  helmWheel.rotation.x = -0.4;
  bodyGroup.add(helmWheel);

  // Rear sunpad engine hatch (hoodGroup for damage deformation)
  const hoodGroup = new THREE.Group();
  hoodGroup.position.set(0, 0.86, -1.95);
  const engineHatch = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.16, 1.45), paintMat);
  engineHatch.position.set(0, 0.06, 0.12);
  hoodGroup.add(engineHatch);
  bodyGroup.add(hoodGroup);

  const frontBumperGroup = new THREE.Group();
  const rearBumperGroup = new THREE.Group();
  bodyGroup.add(frontBumperGroup, rearBumperGroup);

  // Twin outboard / sterndrive motors & brass props at stern
  const propellerGroup = new THREE.Group();
  propellerGroup.position.set(0, 0.2, -3.18);
  for (const ox of [-0.42, 0.42]) {
    const cowling = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.56, 0.48), carbonMat);
    cowling.position.set(ox, 0.72, -3.08);
    cowling.castShadow = true;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.58, 0.22), chromeMat);
    shaft.position.set(ox, 0.35, -3.12);
    bodyGroup.add(cowling, shaft);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.04), chromeMat);
    blade.position.set(ox, 0, 0);
    propellerGroup.add(blade);
  }
  bodyGroup.add(propellerGroup);

  // Bow spotlight & marine nav lights
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfde047,
    emissiveIntensity: 1.5,
  });
  const bowLight = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.08), headlightMat);
  bowLight.position.set(0, 0.86, 3.12);
  const portLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.8 })
  );
  portLight.position.set(-0.78, 0.9, 1.45);
  const stbdLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.8 })
  );
  stbdLight.position.set(0.78, 0.9, 1.45);
  bodyGroup.add(bowLight, portLight, stbdLight);

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: 0xffffff,
    emissiveIntensity: 1.0,
  });

  let headlightBeamL: THREE.SpotLight | undefined;
  if (enableRealHeadlights) {
    headlightBeamL = new THREE.SpotLight(0xfffbeb, 0, 52, Math.PI / 4.5, 0.55, 1.4);
    headlightBeamL.position.set(0, 1.0, 3.2);
    headlightBeamL.target.position.set(0, 0.0, 26);
    bodyGroup.add(headlightBeamL, headlightBeamL.target);
  }

  return {
    group,
    bodyGroup,
    hoodGroup,
    frontBumperGroup,
    rearBumperGroup,
    wheels: [],
    frontSteerPivots: [],
    headlightMat,
    taillightMat,
    paintMat,
    glassMat,
    headlightBeamL,
    propellerGroup,
  };
}

function createPlaneMesh(
  paintColor: number,
  contactShadowTex: THREE.Texture,
  enableRealHeadlights = false
): VehicleRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const shadowGeo = new THREE.PlaneGeometry(7.2, 6.8);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    })
  );
  shadow.position.y = 0.025;
  group.add(shadow);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: paintColor,
    metalness: 0.45,
    roughness: 0.24,
    clearcoat: 0.95,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.2 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.55, metalness: 0.45 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.18 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x081326,
    metalness: 0.1,
    roughness: 0.06,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.8,
  });

  // Main fuselage profile (+Z is nose/forward)
  const fuseShape = new THREE.Shape();
  fuseShape.moveTo(-2.95, 0.92);
  fuseShape.lineTo(1.25, 0.72);
  fuseShape.lineTo(2.75, 0.95);
  fuseShape.lineTo(2.75, 1.55);
  fuseShape.lineTo(1.15, 1.82);
  fuseShape.lineTo(0.25, 2.08);
  fuseShape.lineTo(-1.15, 1.98);
  fuseShape.lineTo(-2.95, 1.28);
  fuseShape.closePath();

  const fuseGeo = new THREE.ExtrudeGeometry(fuseShape, {
    depth: 1.06,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 2,
  });
  fuseGeo.translate(0, 0, -0.53);
  fuseGeo.rotateY(-Math.PI / 2);
  const fuselage = new THREE.Mesh(fuseGeo, trimMat);
  fuselage.castShadow = true;
  fuselage.receiveShadow = true;
  bodyGroup.add(fuselage);

  // Colored fuselage racing stripe & lower belly accent
  const bellyBand = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.34, 4.4), paintMat);
  bellyBand.position.set(0, 1.04, 0.1);
  bellyBand.castShadow = true;
  bodyGroup.add(bellyBand);

  // Wrap-around cockpit greenhouse canopy
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.58, 1.65), glassMat);
  canopy.position.set(0, 1.72, 0.65);
  canopy.rotation.x = 0.18;
  bodyGroup.add(canopy);

  // Nose engine cowling (hoodGroup)
  const hoodGroup = new THREE.Group();
  hoodGroup.position.set(0, 1.26, 2.55);
  const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.54, 0.85, 14), paintMat);
  cowl.rotation.x = Math.PI / 2;
  cowl.position.set(0, 0, 0.18);
  hoodGroup.add(cowl);
  bodyGroup.add(hoodGroup);

  // Nose spinning 3-blade propeller + spinner cone
  const propellerGroup = new THREE.Group();
  propellerGroup.position.set(0, 1.26, 3.18);
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.38, 12), chromeMat);
  spinner.rotation.x = Math.PI / 2;
  spinner.position.z = 0.1;
  propellerGroup.add(spinner);
  const bladeGeo = new THREE.BoxGeometry(0.14, 1.15, 0.03);
  for (let b = 0; b < 3; b++) {
    const blade = new THREE.Mesh(bladeGeo, darkMat);
    blade.rotation.z = (b * Math.PI * 2) / 3;
    blade.position.set(Math.sin(-blade.rotation.z) * 0.56, Math.cos(blade.rotation.z) * 0.56, 0.02);
    propellerGroup.add(blade);
  }
  bodyGroup.add(propellerGroup);

  // High-wing tapered monoplane wings (8.8m span) with lift struts
  const wingCenter = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.12, 1.48), paintMat);
  wingCenter.position.set(0, 2.04, 0.35);
  wingCenter.castShadow = true;
  wingCenter.receiveShadow = true;
  const wingStripe = new THREE.Mesh(new THREE.BoxGeometry(8.85, 0.135, 0.24), trimMat);
  wingStripe.position.set(0, 2.04, -0.15);
  bodyGroup.add(wingCenter, wingStripe);

  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.95, 6), chromeMat);
    strut.position.set(side * 1.48, 1.44, 0.35);
    strut.rotation.z = side * 0.92;
    bodyGroup.add(strut);
  }

  // Wingtip navigation lights (port red, starboard green)
  const navRed = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 2.2 })
  );
  navRed.position.set(-4.42, 2.05, 0.35);
  const navGreen = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 2.2 })
  );
  navGreen.position.set(4.42, 2.05, 0.35);
  bodyGroup.add(navRed, navGreen);

  // Tail empennage: vertical fin + horizontal stabilizers
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.25, 1.05), paintMat);
  tailFin.position.set(0, 1.88, -2.55);
  tailFin.rotation.x = -0.22;
  tailFin.castShadow = true;
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.09, 0.72), trimMat);
  hStab.position.set(0, 1.42, -2.58);
  hStab.castShadow = true;
  bodyGroup.add(tailFin, hStab);

  // Amphibious twin floats + retractable-look gear wheels (lets plane land on BOTH runways and water!)
  const frontBumperGroup = new THREE.Group();
  const rearBumperGroup = new THREE.Group();
  const wheels: THREE.Group[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.16, 12);
  wheelGeo.rotateZ(Math.PI / 2);

  for (const fx of [-0.95, 0.95]) {
    const floatHull = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 4.15), trimMat);
    floatHull.position.set(fx, 0.32, 0.25);
    floatHull.castShadow = true;
    const floatNose = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.62, 8), paintMat);
    floatNose.rotation.x = Math.PI / 2;
    floatNose.position.set(fx, 0.34, 2.62);
    const legF = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 6), darkMat);
    legF.position.set(fx * 0.78, 0.68, 1.15);
    legF.rotation.z = fx > 0 ? -0.35 : 0.35;
    const legR = legF.clone();
    legR.position.z = -0.55;
    bodyGroup.add(floatHull, floatNose, legF, legR);

    const wGroup = new THREE.Group();
    wGroup.position.set(fx, 0.24, 0.35);
    const wMesh = new THREE.Mesh(wheelGeo, darkMat);
    wGroup.add(wMesh);
    group.add(wGroup);
    wheels.push(wGroup);
  }
  bodyGroup.add(frontBumperGroup, rearBumperGroup);

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfde047,
    emissiveIntensity: 1.6,
  });
  const noseLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10), headlightMat);
  noseLamp.rotation.x = Math.PI / 2;
  noseLamp.position.set(0, 0.92, 2.75);
  bodyGroup.add(noseLamp);

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.4,
  });
  const tailBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), taillightMat);
  tailBeacon.position.set(0, 2.52, -2.65);
  bodyGroup.add(tailBeacon);

  let headlightBeamL: THREE.SpotLight | undefined;
  if (enableRealHeadlights) {
    headlightBeamL = new THREE.SpotLight(0xfffbeb, 0, 75, Math.PI / 4, 0.55, 1.3);
    headlightBeamL.position.set(0, 1.0, 2.9);
    headlightBeamL.target.position.set(0, -1.5, 32);
    bodyGroup.add(headlightBeamL, headlightBeamL.target);
  }

  return {
    group,
    bodyGroup,
    hoodGroup,
    frontBumperGroup,
    rearBumperGroup,
    wheels,
    frontSteerPivots: [],
    headlightMat,
    taillightMat,
    paintMat,
    glassMat,
    headlightBeamL,
    propellerGroup,
  };
}

function createFighterJetMesh(
  paintColor: number,
  contactShadowTex: THREE.Texture,
  enableRealHeadlights: boolean
): VehicleRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const shadowGeo = new THREE.PlaneGeometry(8.2, 11.2);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    })
  );
  shadow.position.y = 0.025;
  group.add(shadow);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: paintColor,
    metalness: 0.62,
    roughness: 0.28,
    clearcoat: 0.75,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.55 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.3 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.22 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0c1a33,
    metalness: 0.2,
    roughness: 0.06,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.85,
  });

  // Main chined stealth fuselage
  const fuseCore = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.72, 6.8), paintMat);
  fuseCore.position.set(0, 1.08, -0.2);
  fuseCore.castShadow = true;
  fuseCore.receiveShadow = true;
  bodyGroup.add(fuseCore);

  // Side stealth engine intakes & dorsal spine
  for (const sx of [-0.92, 0.92]) {
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.52, 4.4), darkMat);
    intake.position.set(sx, 1.02, -0.35);
    intake.castShadow = true;
    bodyGroup.add(intake);
  }
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.26, 4.2), paintMat);
  spine.position.set(0, 1.52, -0.85);
  bodyGroup.add(spine);

  // Nosecone radome (hoodGroup)
  const hoodGroup = new THREE.Group();
  hoodGroup.position.set(0, 1.06, 3.2);
  const radome = new THREE.Mesh(new THREE.ConeGeometry(0.68, 2.35, 12), darkMat);
  radome.rotation.x = Math.PI / 2;
  radome.scale.set(1.05, 1.0, 0.72);
  radome.position.set(0, 0, 1.15);
  radome.castShadow = true;
  hoodGroup.add(radome);
  bodyGroup.add(hoodGroup);

  // Bubble fighter canopy
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.52, 2.2), glassMat);
  canopy.position.set(0, 1.62, 1.55);
  canopy.rotation.x = 0.14;
  bodyGroup.add(canopy);

  // Swept delta wings (8.2m span)
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0.7, 1.7);
  wingShape.lineTo(4.1, -1.35);
  wingShape.lineTo(4.1, -2.25);
  wingShape.lineTo(0.7, -2.45);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.1, bevelEnabled: false });
  wingGeo.rotateX(Math.PI / 2);
  const rightWing = new THREE.Mesh(wingGeo, paintMat);
  rightWing.position.set(0, 1.12, 0);
  rightWing.castShadow = true;
  const leftWing = rightWing.clone();
  leftWing.scale.x = -1;
  bodyGroup.add(rightWing, leftWing);

  // Wingtip Sidewinder-style missile rails + nav strobes
  for (const sx of [-4.12, 4.12]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.6, 8), accentMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(sx, 1.08, -1.7);
    bodyGroup.add(rail);
  }
  const navRed = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 2.2 })
  );
  navRed.position.set(-4.15, 1.12, -1.35);
  const navGreen = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 2.2 })
  );
  navGreen.position.set(4.15, 1.12, -1.35);
  bodyGroup.add(navRed, navGreen);

  // Canted twin V-tail vertical stabilizers + horizontal tailerons
  for (const sx of [-1, 1]) {
    const vTail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.45, 1.35), paintMat);
    vTail.position.set(sx * 0.92, 1.88, -3.1);
    vTail.rotation.z = -sx * 0.34;
    vTail.rotation.x = -0.24;
    vTail.castShadow = true;
    const hTail = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 1.05), darkMat);
    hTail.position.set(sx * 1.45, 1.06, -3.55);
    hTail.rotation.y = sx * 0.35;
    bodyGroup.add(vTail, hTail);
  }

  // Twin Jet Exhaust Nozzles + Glowing Afterburner Cores
  const afterburnerMats: THREE.MeshStandardMaterial[] = [];
  for (const sx of [-0.46, 0.46]) {
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.65, 12), chromeMat);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(sx, 1.06, -3.75);
    const abMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0xf97316,
      emissiveIntensity: 2.2,
    });
    afterburnerMats.push(abMat);
    const abCore = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.16, 0.18, 10), abMat);
    abCore.rotation.x = Math.PI / 2;
    abCore.position.set(sx, 1.06, -4.05);
    bodyGroup.add(nozzle, abCore);
  }

  // Tricycle landing gear struts & wheels
  const frontBumperGroup = new THREE.Group();
  const rearBumperGroup = new THREE.Group();
  const wheels: THREE.Group[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.16, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelPositions: [number, number, number][] = [
    [0, 0.24, 2.3],
    [-1.1, 0.24, -1.2],
    [1.1, 0.24, -1.2],
  ];
  for (const [wx, wy, wz] of wheelPositions) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.85, 6), chromeMat);
    strut.position.set(wx, 0.64, wz);
    bodyGroup.add(strut);
    const wGroup = new THREE.Group();
    wGroup.position.set(wx, wy, wz);
    wGroup.add(new THREE.Mesh(wheelGeo, darkMat));
    group.add(wGroup);
    wheels.push(wGroup);
  }
  bodyGroup.add(frontBumperGroup, rearBumperGroup);

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfde047,
    emissiveIntensity: 1.8,
  });
  const noseLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10), headlightMat);
  noseLamp.rotation.x = Math.PI / 2;
  noseLamp.position.set(0, 0.78, 2.55);
  bodyGroup.add(noseLamp);

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xf97316,
    emissiveIntensity: 1.8,
  });

  let headlightBeamL: THREE.SpotLight | undefined;
  if (enableRealHeadlights) {
    headlightBeamL = new THREE.SpotLight(0xfffbeb, 0, 85, Math.PI / 4, 0.55, 1.3);
    headlightBeamL.position.set(0, 0.9, 3.2);
    headlightBeamL.target.position.set(0, -1.5, 36);
    bodyGroup.add(headlightBeamL, headlightBeamL.target);
  }

  return {
    group,
    bodyGroup,
    hoodGroup,
    frontBumperGroup,
    rearBumperGroup,
    wheels,
    frontSteerPivots: [],
    headlightMat,
    taillightMat,
    paintMat,
    glassMat,
    headlightBeamL,
    afterburnerMats,
  };
}

function createAirlinerMesh(
  paintColor: number,
  contactShadowTex: THREE.Texture,
  enableRealHeadlights: boolean
): VehicleRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const shadowGeo = new THREE.PlaneGeometry(16.0, 17.5);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    })
  );
  shadow.position.y = 0.025;
  group.add(shadow);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: paintColor,
    metalness: 0.45,
    roughness: 0.24,
    clearcoat: 0.9,
  });
  const whiteHullMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    metalness: 0.18,
    roughness: 0.25,
    clearcoat: 0.85,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55, metalness: 0.45 });
  const wingMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.5 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x081326,
    metalness: 0.15,
    roughness: 0.08,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.85,
  });

  // Main Wide-Body Cylindrical Fuselage (~14.5m long)
  const hullCyl = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.22, 10.6, 18), whiteHullMat);
  hullCyl.rotation.x = Math.PI / 2;
  hullCyl.position.set(0, 2.05, 0);
  hullCyl.castShadow = true;
  hullCyl.receiveShadow = true;
  bodyGroup.add(hullCyl);

  // Colored airline belly & livery stripe
  const liveryStripe = new THREE.Mesh(new THREE.CylinderGeometry(1.24, 1.24, 10.4, 18), paintMat);
  liveryStripe.rotation.x = Math.PI / 2;
  liveryStripe.scale.set(1.01, 1.0, 0.36);
  liveryStripe.position.set(0, 1.72, 0);
  bodyGroup.add(liveryStripe);

  // Glowing cabin passenger window band
  const cabinWinMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde047,
    emissiveIntensity: 0.85,
  });
  const winBand = new THREE.Mesh(new THREE.BoxGeometry(2.47, 0.22, 8.8), cabinWinMat);
  winBand.position.set(0, 2.28, 0.2);
  bodyGroup.add(winBand);

  // Nose & cockpit windshield (hoodGroup)
  const hoodGroup = new THREE.Group();
  hoodGroup.position.set(0, 2.02, 5.3);
  const noseCone = new THREE.Mesh(new THREE.SphereGeometry(1.22, 16, 12), whiteHullMat);
  noseCone.scale.set(1.0, 0.96, 2.1);
  noseCone.castShadow = true;
  const cockpitGlass = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.36, 0.95), glassMat);
  cockpitGlass.position.set(0, 0.42, 0.95);
  cockpitGlass.rotation.x = 0.26;
  hoodGroup.add(noseCone, cockpitGlass);
  bodyGroup.add(hoodGroup);

  // Tapered tail cone
  const tailCone = new THREE.Mesh(new THREE.ConeGeometry(1.2, 3.4, 16), paintMat);
  tailCone.rotation.x = -Math.PI / 2;
  tailCone.position.set(0, 2.15, -6.9);
  bodyGroup.add(tailCone);

  // Swept wide-body main wings (16.2m span) + upturned winglets
  const wingShape = new THREE.Shape();
  wingShape.moveTo(1.0, 2.1);
  wingShape.lineTo(8.1, -2.5);
  wingShape.lineTo(8.1, -3.5);
  wingShape.lineTo(1.0, -1.1);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.2, bevelEnabled: false });
  wingGeo.rotateX(Math.PI / 2);
  const rightWing = new THREE.Mesh(wingGeo, wingMat);
  rightWing.position.set(0, 1.52, 0);
  rightWing.castShadow = true;
  const leftWing = rightWing.clone();
  leftWing.scale.x = -1;
  bodyGroup.add(rightWing, leftWing);

  for (const sx of [-8.08, 8.08]) {
    const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.95, 0.85), paintMat);
    winglet.position.set(sx, 1.96, -2.95);
    winglet.rotation.z = sx > 0 ? -0.22 : 0.22;
    bodyGroup.add(winglet);
  }

  // 4 Underwing Turbofan Jet Engines + Glowing Exhaust Rings
  const afterburnerMats: THREE.MeshStandardMaterial[] = [];
  const enginePositions: [number, number, number][] = [
    [-3.1, 1.05, 0.95],
    [3.1, 1.05, 0.95],
    [-5.6, 1.05, -0.55],
    [5.6, 1.05, -0.55],
  ];
  for (const [ex, ey, ez] of enginePositions) {
    const cowling = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 1.55, 14), paintMat);
    cowling.rotation.x = Math.PI / 2;
    cowling.position.set(ex, ey, ez);
    cowling.castShadow = true;
    const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.12, 12), darkMat);
    fan.rotation.x = Math.PI / 2;
    fan.position.set(ex, ey, ez + 0.75);
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.45, 0.95), wingMat);
    pylon.position.set(ex, ey + 0.38, ez - 0.15);
    const exhaustMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.0,
    });
    afterburnerMats.push(exhaustMat);
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.12, 10), exhaustMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(ex, ey, ez - 0.78);
    bodyGroup.add(cowling, fan, pylon, exhaust);
  }

  // Tall swept airline tail fin + horizontal stabilizers
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.25, 2.35), paintMat);
  tailFin.position.set(0, 3.75, -6.45);
  tailFin.rotation.x = -0.34;
  tailFin.castShadow = true;
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.14, 1.35), wingMat);
  hStab.position.set(0, 2.22, -6.75);
  bodyGroup.add(tailFin, hStab);

  // Heavy Tricycle Landing Gear Bogies
  const frontBumperGroup = new THREE.Group();
  const rearBumperGroup = new THREE.Group();
  const wheels: THREE.Group[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.28, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const gearCoords: [number, number, number][] = [
    [0, 0.32, 4.4],
    [-1.45, 0.32, -0.6],
    [1.45, 0.32, -0.6],
  ];
  for (const [gx, gy, gz] of gearCoords) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.35, 8), darkMat);
    strut.position.set(gx, 0.92, gz);
    bodyGroup.add(strut);
    const wGroup = new THREE.Group();
    wGroup.position.set(gx, gy, gz);
    wGroup.add(new THREE.Mesh(wheelGeo, darkMat));
    group.add(wGroup);
    wheels.push(wGroup);
  }
  bodyGroup.add(frontBumperGroup, rearBumperGroup);

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfde047,
    emissiveIntensity: 1.8,
  });
  const noseLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 10), headlightMat);
  noseLamp.rotation.x = Math.PI / 2;
  noseLamp.position.set(0, 1.0, 4.65);
  bodyGroup.add(noseLamp);

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.6,
  });
  const tailBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), taillightMat);
  tailBeacon.position.set(0, 5.25, -7.1);
  bodyGroup.add(tailBeacon);

  let headlightBeamL: THREE.SpotLight | undefined;
  if (enableRealHeadlights) {
    headlightBeamL = new THREE.SpotLight(0xfffbeb, 0, 95, Math.PI / 4, 0.55, 1.2);
    headlightBeamL.position.set(0, 1.15, 5.1);
    headlightBeamL.target.position.set(0, -1.8, 42);
    bodyGroup.add(headlightBeamL, headlightBeamL.target);
  }

  return {
    group,
    bodyGroup,
    hoodGroup,
    frontBumperGroup,
    rearBumperGroup,
    wheels,
    frontSteerPivots: [],
    headlightMat,
    taillightMat,
    paintMat,
    glassMat,
    headlightBeamL,
    afterburnerMats,
  };
}

export interface TreasureChestRig {
  group: THREE.Group;
  lidGroup: THREE.Group;
  goldMound: THREE.Group;
  glowLight: THREE.PointLight;
  beamMesh: THREE.Mesh;
  haloMesh: THREE.Mesh;
}

export function createTreasureChestMesh(): TreasureChestRig {
  const group = new THREE.Group();

  const oakMat = new THREE.MeshStandardMaterial({
    color: 0x5c3317,
    roughness: 0.72,
    metalness: 0.08,
  });
  const darkPlankMat = new THREE.MeshStandardMaterial({
    color: 0x3b1f0e,
    roughness: 0.82,
    metalness: 0.05,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    metalness: 0.92,
    roughness: 0.18,
    emissive: 0x78350f,
    emissiveIntensity: 0.22,
  });
  const goldCoinMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    metalness: 0.95,
    roughness: 0.14,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.45,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.85,
    roughness: 0.32,
  });

  // 1. Stone / Sand Pedestal Ring beneath Chest
  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.35, 0.18, 16),
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 })
  );
  pedestal.position.y = 0.09;
  pedestal.receiveShadow = true;
  group.add(pedestal);

  // 2. Lower Oak Base Box (open interior cavity with hollow top feel)
  const chestW = 1.48;
  const chestH = 0.68;
  const chestD = 0.96;
  const baseY = 0.18;

  const floorSlab = new THREE.Mesh(new THREE.BoxGeometry(chestW, 0.12, chestD), darkPlankMat);
  floorSlab.position.y = baseY + 0.06;
  const wallF = new THREE.Mesh(new THREE.BoxGeometry(chestW, chestH, 0.09), oakMat);
  wallF.position.set(0, baseY + chestH * 0.5, chestD * 0.5 - 0.045);
  wallF.castShadow = true;
  const wallB = wallF.clone();
  wallB.position.z = -chestD * 0.5 + 0.045;
  const wallL = new THREE.Mesh(new THREE.BoxGeometry(0.09, chestH, chestD - 0.16), oakMat);
  wallL.position.set(-chestW * 0.5 + 0.045, baseY + chestH * 0.5, 0);
  wallL.castShadow = true;
  const wallR = wallL.clone();
  wallR.position.x = chestW * 0.5 - 0.045;
  group.add(floorSlab, wallF, wallB, wallL, wallR);

  // Riveted forged gold corner & band straps on lower box
  for (const bx of [-chestW * 0.48, -0.26, 0.26, chestW * 0.48]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.09, chestH + 0.03, chestD + 0.04), goldTrimMat);
    strap.position.set(bx, baseY + chestH * 0.5, 0);
    strap.castShadow = true;
    group.add(strap);
  }
  const topRimF = new THREE.Mesh(new THREE.BoxGeometry(chestW + 0.05, 0.06, 0.07), goldTrimMat);
  topRimF.position.set(0, baseY + chestH, chestD * 0.5 - 0.02);
  const topRimB = topRimF.clone();
  topRimB.position.z = -chestD * 0.5 + 0.02;
  group.add(topRimF, topRimB);

  // Brass Escutcheon & Heavy Padlock on Front
  const lockPlate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.06), goldTrimMat);
  lockPlate.position.set(0, baseY + chestH - 0.04, chestD * 0.5 + 0.03);
  const padlockBody = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.07), ironMat);
  padlockBody.position.set(0, baseY + chestH - 0.18, chestD * 0.5 + 0.05);
  const keyhole = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.08), goldCoinMat);
  keyhole.position.set(0, baseY + chestH - 0.18, chestD * 0.5 + 0.055);
  group.add(lockPlate, padlockBody, keyhole);

  // 3. Mound of Shimmering Gold Coins, Ingots & Precious Gems inside chest
  const goldMound = new THREE.Group();
  goldMound.position.set(0, baseY + chestH - 0.16, 0);

  const moundCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
    goldCoinMat
  );
  moundCore.scale.set(1.02, 0.34, 0.62);
  goldMound.add(moundCore);

  const coinGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.02, 10);
  for (let i = 0; i < 24; i++) {
    const coin = new THREE.Mesh(coinGeo, goldCoinMat);
    const a = (i / 24) * Math.PI * 2;
    const rad = (i % 4) * 0.12 + 0.06;
    coin.position.set(Math.cos(a) * rad * 1.4, 0.08 + (i % 3) * 0.045, Math.sin(a) * rad * 0.75);
    coin.rotation.set((Math.random() - 0.5) * 0.4, a, (Math.random() - 0.5) * 0.4);
    goldMound.add(coin);
  }
  const barGeo = new THREE.BoxGeometry(0.24, 0.08, 0.11);
  for (let b = 0; b < 5; b++) {
    const bar = new THREE.Mesh(barGeo, goldTrimMat);
    bar.position.set((b - 2) * 0.22, 0.11 + (b % 2) * 0.05, ((b % 3) - 1) * 0.12);
    bar.rotation.y = (b - 2) * 0.25;
    goldMound.add(bar);
  }
  const gemColors = [0xef4444, 0x10b981, 0x38bdf8, 0xe879f9];
  const gemGeo = new THREE.OctahedronGeometry(0.075, 0);
  gemColors.forEach((gc, idx) => {
    const gem = new THREE.Mesh(
      gemGeo,
      new THREE.MeshPhysicalMaterial({
        color: gc,
        emissive: gc,
        emissiveIntensity: 0.65,
        roughness: 0.06,
        metalness: 0.1,
        clearcoat: 1.0,
      })
    );
    gem.position.set((idx - 1.5) * 0.26, 0.19, (idx % 2 === 0 ? 1 : -1) * 0.09);
    goldMound.add(gem);
  });
  group.add(goldMound);

  // 4. Hinged Barrel-Vaulted Lid Group (pivots along back edge to swing open)
  const lidGroup = new THREE.Group();
  lidGroup.position.set(0, baseY + chestH, -chestD * 0.5 + 0.04);

  const barrelGeo = new THREE.CylinderGeometry(chestD * 0.5, chestD * 0.5, chestW, 14, 1, false, 0, Math.PI);
  barrelGeo.rotateZ(Math.PI / 2);
  barrelGeo.rotateY(Math.PI / 2);
  const lidBarrel = new THREE.Mesh(barrelGeo, oakMat);
  lidBarrel.position.set(0, 0, chestD * 0.5 - 0.04);
  lidBarrel.scale.set(1, 0.85, 1);
  lidBarrel.castShadow = true;
  lidGroup.add(lidBarrel);

  for (const sx of [-chestW * 0.48, -0.26, 0.26, chestW * 0.48]) {
    const bandGeo = new THREE.CylinderGeometry(chestD * 0.525, chestD * 0.525, 0.095, 14, 1, false, 0, Math.PI);
    bandGeo.rotateZ(Math.PI / 2);
    bandGeo.rotateY(Math.PI / 2);
    const band = new THREE.Mesh(bandGeo, goldTrimMat);
    band.position.set(sx, 0, chestD * 0.5 - 0.04);
    band.scale.set(1, 0.86, 1);
    lidGroup.add(band);
  }
  const hasp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.05), goldTrimMat);
  hasp.position.set(0, -0.02, chestD - 0.02);
  lidGroup.add(hasp);
  group.add(lidGroup);

  // 5. Golden Point Light + Skyward Treasure Beacon Pillar & Rotating Halo
  const glowLight = new THREE.PointLight(0xfbbf24, 9, 18, 1.5);
  glowLight.position.set(0, 1.35, 0);
  group.add(glowLight);

  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beamMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 1.15, 26, 16, 1, true), beamMat);
  beamMesh.position.y = 13.0;
  group.add(beamMesh);

  const haloMesh = new THREE.Mesh(
    new THREE.TorusGeometry(1.32, 0.045, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.72 })
  );
  haloMesh.rotation.x = Math.PI / 2;
  haloMesh.position.y = 0.24;
  group.add(haloMesh);

  return {
    group,
    lidGroup,
    goldMound,
    glowLight,
    beamMesh,
    haloMesh,
  };
}


