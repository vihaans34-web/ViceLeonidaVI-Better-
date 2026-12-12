import { useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { ViceEngine } from './game/engine';
import { HudSnapshot, WEAPONS } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  started: false,
  paused: false,
  wasted: false,
  busted: false,
  worldId: 'vice_leonida',
  character: 'lucia',
  health: 100,
  armor: 50,
  cash: 1500,
  wantedLevel: 0,
  wantedCooldown: 0,
  inVehicle: false,
  vehicleKind: null,
  vehicleName: '',
  vehicleHealth: 100,
  speedMph: 0,
  altitudeM: 0,
  gear: 'N',
  rpm: 0,
  drifting: false,
  nearVehiclePrompt: null,
  weapon: 'pistol',
  ammo: {
    pistol: WEAPONS.pistol.ammoCapacity,
    smg: WEAPONS.smg.ammoCapacity,
    shotgun: WEAPONS.shotgun.ammoCapacity,
  },
  timeOfDay: 'sunset',
  cameraMode: 'chase',
  mouseLockEnabled: false,
  pointerLocked: false,
  radio: 'wave103',
  muted: false,
  district: 'Ocean Drive Strip',
  playerX: 65.2,
  playerZ: 60.0,
  playerHeading: Math.PI * 0.94,
  blips: [],
  mission: {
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
  },
  toast: null,
  stuntsCount: 0,
  totalRespect: 0,
  discoveredHypercar: false,
  discoveredIsland: false,
  discoveredCayoIsland: false,
  treasureStatus: 'Chest Active: Isla Cayo Leonida',
  chatMessages: [],
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ViceEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    try {
      const engine = new ViceEngine(container, (snapshot) => {
        setHud(snapshot);
      });
      engineRef.current = engine;
      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    } catch {
      setWebglError(true);
    }
  }, []);

  if (webglError) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-slate-950 p-6 text-center text-slate-100">
        <h1 className="font-display text-3xl font-bold text-rose-500">VICE LEONIDA VI</h1>
        <p className="mt-2 max-w-md text-sm text-slate-300">
          WebGL rendering could not be initialized on this browser context. Please enable hardware acceleration or reload.
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-950">
      {/* Isolated WebGL Viewport Container */}
      <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

      {/* Semantic HUD Overlay */}
      <GameHud hud={hud} engineRef={engineRef} />
    </div>
  );
}
