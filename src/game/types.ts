export type CharacterId = 'lucia' | 'jason';

export type WorldId = 'vice_leonida' | 'neo_canyon' | 'alpine_metro';

export type VehicleKind =
  | 'supercar'
  | 'hypercar'
  | 'roadster'
  | 'police'
  | 'suv'
  | 'sedan'
  | 'boat'
  | 'plane'
  | 'jet'
  | 'airliner';

export type TimeOfDay = 'sunset' | 'night' | 'dawn' | 'day';

export type CameraMode = 'chase' | 'cinematic' | 'hood';

export type RadioStation = 'wave103' | 'leonida_bass' | 'off';

export type MissionId = 'time_trial' | 'cash_drop' | 'wanted_escape' | 'stunt_jump';

export interface MinimapBlip {
  x: number;
  z: number;
  type: 'vehicle' | 'boat' | 'plane' | 'jet' | 'airliner' | 'police' | 'mission' | 'ped' | 'treasure' | 'hunter';
  heading?: number;
}

export interface ChatMessage {
  id: number;
  sender: string;
  role: 'player' | 'hunter' | 'system';
  text: string;
  time: string;
}

export interface MissionState {
  active: boolean;
  id: MissionId | null;
  title: string;
  objective: string;
  reward: number;
  timeLeft: number;
  progress: number;
  total: number;
  targetX: number | null;
  targetZ: number | null;
}

export interface HudSnapshot {
  started: boolean;
  paused: boolean;
  wasted: boolean;
  busted: boolean;
  character: CharacterId;
  worldId: WorldId;
  health: number;
  armor: number;
  cash: number;
  wantedLevel: number;
  wantedCooldown: number; // 0..1 progress of escaping
  inVehicle: boolean;
  vehicleKind: VehicleKind | null;
  vehicleName: string;
  vehicleHealth: number;
  speedMph: number;
  altitudeM: number;
  gear: string;
  rpm: number;
  drifting: boolean;
  nearVehiclePrompt: string | null;
  timeOfDay: TimeOfDay;
  cameraMode: CameraMode;
  mouseLockEnabled: boolean;
  pointerLocked: boolean;
  radio: RadioStation;
  muted: boolean;
  district: string;
  playerX: number;
  playerZ: number;
  playerHeading: number;
  blips: MinimapBlip[];
  mission: MissionState;
  toast: { text: string; accent: 'pink' | 'cyan' | 'amber' | 'emerald' } | null;
  stuntsCount: number;
  totalRespect: number;
  discoveredHypercar: boolean;
  discoveredIsland: boolean;
  discoveredCayoIsland: boolean;
  treasureStatus: string;
  chatMessages: ChatMessage[];
}

export interface BuildingCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

export interface CircleCollider {
  x: number;
  z: number;
  radius: number;
  height: number;
}

export interface RampTrigger {
  x: number;
  z: number;
  baseY: number;
  width: number;
  length: number;
  height: number;
  angleY: number;
}

export interface InteriorZone {
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  floorY: number;
  ceilingY: number;
}

export interface IslandZone {
  name: string;
  x: number;
  z: number;
  radiusX: number;
  radiusZ: number;
  groundY: number;
  dockBounds: { minX: number; maxX: number; minZ: number; maxZ: number; topY: number };
  airstripBounds: { minX: number; maxX: number; minZ: number; maxZ: number; topY: number };
}
