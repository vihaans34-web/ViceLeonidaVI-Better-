import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  Camera,
  ChevronDown,
  ChevronUp,
  Crosshair,
  DollarSign,
  Flag,
  Gem,
  Lock,
  MessageSquare,
  Mouse,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Send,
  Shield,
  Star,
  Sun,
  Unlock,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ViceEngine } from '../game/engine';
import {
  CharacterId,
  HudSnapshot,
  MissionId,
  WEAPONS,
  WeaponId,
  WorldId,
} from '../game/types';
import { Minimap } from './Minimap';

interface GameHudProps {
  hud: HudSnapshot;
  engineRef: React.MutableRefObject<ViceEngine | null>;
}

const WORLDS: { id: WorldId; label: string; region: string }[] = [
  { id: 'vice_leonida', label: 'Vice Leonida', region: 'Leonida Coast · Ocean Drive' },
  { id: 'neo_canyon', label: 'Redstone Canyon', region: 'Mesa Sector · Redstone Strip' },
  { id: 'alpine_metro', label: 'Alpine Bay', region: 'Glacier Fjord · Harbor Blvd' },
];

const GIGS: { id: MissionId; title: string; reward: string; desc: string }[] = [
  {
    id: 'time_trial',
    title: 'Ocean Drive Blitz',
    reward: '$2,500',
    desc: 'Hit 5 high-speed checkpoints across Vice Leonida before the timer runs out.',
  },
  {
    id: 'cash_drop',
    title: 'Cartel Cash Drop',
    reward: '$3,000',
    desc: 'Snatch 3 dropped cash briefcases in Downtown while dodging Vice PD.',
  },
  {
    id: 'wanted_escape',
    title: 'Heat Check',
    reward: '$4,000',
    desc: 'Survive an immediate 3-Star police pursuit and lose the patrol cars.',
  },
  {
    id: 'stunt_jump',
    title: 'Pier Air Show',
    reward: '$2,200',
    desc: 'Launch off 2 Stunt Ramps at high speed to earn stunt bonuses.',
  },
];

export const GameHud: React.FC<GameHudProps> = ({ hud, engineRef }) => {
  const [dockOpen, setDockOpen] = useState(true);
  const [titleMenuOpen, setTitleMenuOpen] = useState(true);
  const [titleDrawer, setTitleDrawer] = useState<'none' | 'controls' | 'credits'>('none');
  const [pauseCreditsOpen, setPauseCreditsOpen] = useState(false);
  const [gigsOpen, setGigsOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(true);
  const [chatDraft, setChatDraft] = useState('');
  const [selectedChar, setSelectedChar] = useState<CharacterId>(hud.character);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);

  const engine = engineRef.current;
  const activeWorld = WORLDS.find((w) => w.id === hud.worldId) ?? WORLDS[0];
  const isFlyingAircraft =
    hud.vehicleKind === 'plane' || hud.vehicleKind === 'jet' || hud.vehicleKind === 'airliner';

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [hud.chatMessages, chatOpen]);

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatDraft.trim();
    if (!trimmed) return;
    engine?.sendChatMessage(trimmed);
    setChatDraft('');
    chatInputRef.current?.blur();
  };

  // 1. Minimal Collapsible Title Overlay (leaves full-screen 3D scene completely unobstructed)
  if (!hud.started) {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6">
        {/* Top-Left Compact Brand Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="pointer-events-auto select-none">
            <div className="flex items-center gap-2 text-xs font-medium tracking-wider text-rose-300 drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
              <span>{activeWorld.region}</span>
            </div>
            <h1 className="font-display mt-0.5 text-3xl font-bold tracking-tight text-white drop-shadow-[0_3px_10px_rgba(0,0,0,0.85)] sm:text-4xl">
              VICE LEONIDA <span className="text-rose-500">VI</span>
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setTitleMenuOpen((v) => !v)}
            className="pointer-events-auto inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-white/15 bg-slate-950/85 px-3 py-2 text-xs font-medium text-slate-200 shadow-lg hover:bg-slate-900"
          >
            {titleMenuOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            <span>{titleMenuOpen ? 'Hide UI' : 'Show UI'}</span>
          </button>
        </div>

        {/* Collapsible Bottom Launch Bar */}
        <div className="pointer-events-auto mx-auto flex w-full max-w-2xl flex-col items-center gap-2">
          {titleMenuOpen && titleDrawer === 'controls' && (
            <div className="w-full rounded-xl border border-white/15 bg-slate-950/92 p-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <span className="font-display text-sm font-bold text-white">Controls &amp; Options</span>
                <button
                  type="button"
                  onClick={() => setTitleDrawer('none')}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                  aria-label="Close controls"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs text-slate-300 sm:grid-cols-3">
                <div>
                  <span className="font-mono-tabular font-bold text-white">WASD</span> Move / Drive
                </div>
                <div>
                  <span className="font-mono-tabular font-bold text-white">F / E</span> Enter / Hijack
                </div>
                <div>
                  <span className="font-mono-tabular font-bold text-white">SPACE</span> Jump / Drift
                </div>
                <div>
                  <span className="font-mono-tabular font-bold text-white">CLICK</span> Fire Weapon
                </div>
                <div>
                  <span className="font-mono-tabular font-bold text-white">1 / 2 / 3</span> Switch Guns
                </div>
                <div>
                  <span className="font-mono-tabular font-bold text-white">DRAG / L</span> Camera Look
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
                <div className="text-xs text-slate-400">
                  Hijack boats or planes to reach <strong className="text-slate-200">Key Leonida</strong> &amp; <strong className="text-amber-300">Isla Cayo Leonida</strong> and claim the $15,000 Treasure Chest.
                </div>
                <button
                  type="button"
                  onClick={() => engine?.toggleMouseLock()}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    hud.mouseLockEnabled
                      ? 'border-sky-400 bg-sky-500 text-slate-950'
                      : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  {hud.mouseLockEnabled ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                  <span>{hud.mouseLockEnabled ? 'Mouse Lock: On' : 'Mouse Lock: Off'}</span>
                </button>
              </div>
            </div>
          )}

          {titleMenuOpen && titleDrawer === 'credits' && (
            <div className="w-full rounded-xl border border-white/15 bg-slate-950/92 p-5 shadow-2xl">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <span className="font-display text-sm font-bold text-white">Credits</span>
                <button
                  type="button"
                  onClick={() => setTitleDrawer('none')}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                  aria-label="Close credits"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="text-xs text-slate-400">Created By</div>
                  <div className="font-display mt-0.5 text-2xl font-bold tracking-wide text-amber-300">
                    Vihaan
                  </div>
                </div>
                <div className="sm:text-right">
                  <div className="text-xs text-slate-400">Inspired By</div>
                  <div className="font-display mt-0.5 text-lg font-bold tracking-wide text-white">
                    James
                  </div>
                </div>
              </div>
              <div className="mt-4 border-t border-white/10 pt-3 text-xs text-slate-400">
                Vice Leonida VI · Ocean Drive · Key Leonida · Isla Cayo Leonida
              </div>
            </div>
          )}

          {titleMenuOpen ? (
            <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-white/15 bg-slate-950/90 px-3 py-2.5 shadow-2xl">
              {/* World Selector */}
              <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-1">
                {WORLDS.map((w) => {
                  const active = hud.worldId === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => engine?.setWorld(w.id)}
                      className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {w.label}
                    </button>
                  );
                })}
              </div>

              {/* Protagonist Toggle */}
              <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-1">
                {(['lucia', 'jason'] as CharacterId[]).map((char) => {
                  const active = selectedChar === char;
                  return (
                    <button
                      key={char}
                      type="button"
                      onClick={() => {
                        setSelectedChar(char);
                        engine?.setCharacter(char);
                      }}
                      className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                        active
                          ? 'bg-rose-500 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {char}
                    </button>
                  );
                })}
              </div>

              {/* Collapsible Controls Drawer Trigger */}
              <button
                type="button"
                onClick={() => setTitleDrawer((v) => (v === 'controls' ? 'none' : 'controls'))}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                  titleDrawer === 'controls'
                    ? 'bg-slate-700 text-white'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Mouse className="h-3.5 w-3.5 text-sky-400" />
                <span>Controls</span>
              </button>

              {/* Collapsible Credits Drawer Trigger */}
              <button
                type="button"
                onClick={() => setTitleDrawer((v) => (v === 'credits' ? 'none' : 'credits'))}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                  titleDrawer === 'credits'
                    ? 'bg-slate-700 text-white'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Award className="h-3.5 w-3.5 text-amber-400" />
                <span>Credits</span>
              </button>

              {/* Primary Launch Action */}
              <button
                type="button"
                onClick={() => engine?.startGame(selectedChar)}
                className="whitespace-nowrap shrink-0 rounded-lg bg-rose-500 px-5 py-2 font-display text-sm font-bold tracking-wide text-white transition-colors hover:bg-rose-400 focus-visible:outline-2 focus-visible:outline-rose-300"
              >
                Enter {activeWorld.label}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => engine?.startGame(selectedChar)}
              className="whitespace-nowrap shrink-0 rounded-xl bg-rose-500/95 px-6 py-2.5 font-display text-sm font-bold tracking-wide text-white shadow-2xl transition-colors hover:bg-rose-400 focus-visible:outline-2 focus-visible:outline-rose-300"
            >
              Play {activeWorld.label}
            </button>
          )}
        </div>
      </div>
    );
  }

  // 2. Wasted / Busted Screen
  if (hud.wasted || hud.busted) {
    return (
      <div className="pointer-events-auto fixed inset-0 z-30 flex flex-col items-center justify-center bg-slate-950/85 p-6 text-center">
        <h2
          className={`font-display text-6xl font-bold tracking-widest sm:text-7xl ${
            hud.wasted ? 'text-rose-500' : 'text-sky-400'
          }`}
        >
          {hud.wasted ? 'WASTED' : 'BUSTED'}
        </h2>
        <p className="mt-3 max-w-md text-sm text-slate-300">
          {hud.wasted
            ? 'Vice Emergency Medics patched you up at Ocean View Hospital (-$250).'
            : 'Vice PD confiscated your heat and released you on bail (-$250).'}
        </p>
        <button
          type="button"
          onClick={() => engine?.respawn()}
          className="mt-7 inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 font-display text-sm font-bold text-slate-950 transition-colors hover:bg-slate-200"
        >
          <RotateCcw className="h-4 w-4" />
          Respawn on Ocean Drive
        </button>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 sm:p-5">
      {/* Center Reticle on Foot */}
      {!hud.inVehicle && !hud.paused && (
        <div className="pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <div className="h-3 w-3 rounded-full border-[1.5px] border-white/95 bg-transparent shadow-[0_0_4px_rgba(0,0,0,0.65)]" />
        </div>
      )}

      {/* Pointer Lock Re-engage Hint */}
      {hud.mouseLockEnabled && !hud.pointerLocked && !hud.paused && !gigsOpen && (
        <div className="pointer-events-auto fixed left-1/2 top-4 z-20 -translate-x-1/2">
          <button
            type="button"
            onClick={() => engine?.requestPointerLock()}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl border border-sky-400/50 bg-slate-950/90 px-4 py-2 text-xs font-medium text-sky-300 shadow-lg hover:bg-slate-900"
          >
            <Mouse className="h-3.5 w-3.5" />
            <span>Click view to lock mouse · Esc to release · L to disable</span>
          </button>
        </div>
      )}

      {/* TOP ROW: Mission Bar (Left/Center) + GTA Status Cluster (Right) */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: District & Active Mission Banner */}
        <div className="flex flex-col gap-2 max-w-sm">
          <div className="pointer-events-auto inline-flex items-center gap-3 self-start rounded-xl border border-white/10 bg-slate-950/85 px-3.5 py-2">
            <span className="font-display text-sm font-bold tracking-wide text-white whitespace-nowrap">
              {hud.district}
            </span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="text-xs text-slate-300 capitalize whitespace-nowrap">{hud.timeOfDay}</span>
            <button
              type="button"
              onClick={() => engine?.togglePause()}
              className="ml-1 rounded-lg p-1 text-slate-300 hover:bg-slate-800 hover:text-white"
              title="Pause (P)"
            >
              {hud.paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            </button>
          </div>

          <div className="pointer-events-auto inline-flex items-center gap-2 self-start rounded-xl border border-amber-500/35 bg-slate-950/90 px-3 py-1.5 text-xs shadow-lg">
            <Gem className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            <span className="font-medium text-amber-200">{hud.treasureStatus}</span>
          </div>

          {hud.mission.active && (
            <div className="pointer-events-auto rounded-xl border border-amber-500/40 bg-slate-950/90 px-4 py-3 shadow-lg">
              <div className="flex items-center justify-between gap-3">
                <div className="font-display text-sm font-bold text-amber-400">
                  {hud.mission.title}
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-tabular text-xs font-bold text-white">
                    {Math.max(0, Math.ceil(hud.mission.timeLeft))}s
                  </span>
                  <button
                    type="button"
                    onClick={() => engine?.cancelMission()}
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                    title="Abort Gig"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <p className="mt-1 text-xs text-slate-300">{hud.mission.objective}</p>
              <div className="mt-2 flex items-center justify-between text-[11px] font-mono-tabular text-slate-400">
                <span>
                  Progress: {hud.mission.progress}/{hud.mission.total}
                </span>
                <span className="text-emerald-400">+${hud.mission.reward.toLocaleString()}</span>
              </div>
            </div>
          )}

          {hud.toast && (
            <div
              className={`rounded-xl border px-3.5 py-2 text-xs font-semibold shadow-lg ${
                hud.toast.accent === 'emerald'
                  ? 'border-emerald-500/50 bg-slate-950/90 text-emerald-300'
                  : hud.toast.accent === 'amber'
                  ? 'border-amber-500/50 bg-slate-950/90 text-amber-300'
                  : hud.toast.accent === 'cyan'
                  ? 'border-sky-500/50 bg-slate-950/90 text-sky-300'
                  : 'border-rose-500/50 bg-slate-950/90 text-rose-300'
              }`}
            >
              {hud.toast.text}
            </div>
          )}
        </div>

        {/* Top-Right: GTA Cash, Wanted Stars & Weapon Readout */}
        <div className="flex flex-col items-end gap-2">
          <div className="rounded-xl border border-white/10 bg-slate-950/85 px-4 py-2.5 text-right shadow-lg">
            <div className="flex items-center justify-end gap-1 font-mono-tabular text-2xl font-bold text-emerald-400">
              <DollarSign className="h-5 w-5" />
              <span>{hud.cash.toLocaleString()}</span>
            </div>

            {/* Wanted Stars */}
            <div className="mt-1.5 flex items-center justify-end gap-1">
              {[1, 2, 3, 4, 5].map((s) => {
                const active = s <= hud.wantedLevel;
                return (
                  <Star
                    key={s}
                    className={`h-4 w-4 ${
                      active ? 'fill-amber-400 text-amber-400' : 'text-slate-700'
                    }`}
                  />
                );
              })}
            </div>

            {hud.wantedLevel > 0 && (
              <div className="mt-1.5 flex items-center justify-end gap-2 text-[11px] font-medium text-rose-400">
                <span>{hud.wantedCooldown > 0 ? 'Evading Police' : 'Vice PD Pursuit'}</span>
                {hud.wantedCooldown > 0 && (
                  <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-sky-400 transition-all"
                      style={{ width: `${Math.round(hud.wantedCooldown * 100)}%` }}
                    />
                  </div>
                )}
              </div>
            )}

            <div className="mt-2 flex items-center justify-end gap-2 border-t border-white/10 pt-2 text-xs text-slate-300">
              <Crosshair className="h-3.5 w-3.5 text-rose-400" />
              <span className="whitespace-nowrap">{WEAPONS[hud.weapon].name}</span>
              <span className="text-slate-600" aria-hidden="true">/</span>
              <span className="font-mono-tabular font-bold text-white">
                {hud.ammo[hud.weapon]}/{WEAPONS[hud.weapon].ammoCapacity}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Vehicle Entry Prompt */}
      {hud.nearVehiclePrompt && (
        <div className="pointer-events-auto self-center">
          <button
            type="button"
            onClick={() => engine?.triggerActionEnterExit()}
            className="rounded-xl border border-amber-400/50 bg-slate-950/90 px-4 py-2 text-xs font-semibold text-amber-300 shadow-lg hover:bg-slate-900"
          >
            {hud.nearVehiclePrompt}
          </button>
        </div>
      )}

      {/* Pause Modal */}
      {hud.paused && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-slate-950/80 p-6">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-slate-950 p-6 text-center shadow-2xl">
            <h2 className="font-display text-3xl font-bold text-white">GAME PAUSED</h2>
            <p className="mt-2 text-xs text-slate-400">
              Respect: {hud.totalRespect.toLocaleString()} · Stunts Landed: {hud.stuntsCount}
            </p>
            <div className="mt-3 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3.5 py-2.5 text-xs text-sky-200">
              {hud.discoveredCayoIsland
                ? 'Both Key Leonida & Isla Cayo Leonida Charted — Track the gold diamond on radar to beat rival hunters to the $15,000 Treasure Chest.'
                : hud.discoveredIsland
                ? 'Key Leonida Charted — Sail or fly southeast toward CAYO to discover Isla Cayo Leonida and claim the $15,000 Treasure Chest.'
                : 'Follow KEY or CAYO compass markers east across the ocean by boat or plane to beat rival treasure hunters.'}
            </div>
            <div className="mt-4">
              <div className="mb-1.5 text-[11px] font-medium text-slate-400">Switch World</div>
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-900 p-1">
                {WORLDS.map((w) => {
                  const active = hud.worldId === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => engine?.setWorld(w.id)}
                      className={`whitespace-nowrap shrink-0 rounded-lg px-2 py-2 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      {w.label}
                    </button>
                  );
                })}
              </div>
            </div>
            {pauseCreditsOpen && (
              <div className="mt-3 rounded-xl border border-white/10 bg-slate-900/90 px-4 py-3 text-center">
                <div className="text-[11px] text-slate-400">Created By</div>
                <div className="font-display mt-0.5 text-lg font-bold text-amber-300">
                  Vihaan
                </div>
                <div className="mt-2 text-[11px] text-slate-400">Inspired By</div>
                <div className="font-display mt-0.5 text-sm font-semibold text-white">
                  James
                </div>
              </div>
            )}
            <div className="mt-6 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => engine?.togglePause()}
                className="w-full rounded-xl bg-rose-500 py-3 font-display text-sm font-bold text-white hover:bg-rose-400"
              >
                Resume Game
              </button>
              <button
                type="button"
                onClick={() => setPauseCreditsOpen((v) => !v)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 py-3 font-display text-sm font-semibold text-amber-300 hover:bg-slate-800"
              >
                <Award className="h-4 w-4" />
                <span>{pauseCreditsOpen ? 'Hide Credits' : 'Credits'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  engine?.togglePause();
                  engine?.respawn();
                }}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 py-3 font-display text-sm font-semibold text-slate-200 hover:bg-slate-800"
              >
                Return to Ocean Drive Spawn
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Gig Picker Drawer */}
      {gigsOpen && (
        <div className="pointer-events-auto fixed inset-x-0 bottom-24 z-20 mx-auto w-[min(640px,92vw)] rounded-2xl border border-white/15 bg-slate-950/95 p-5 shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div>
              <h3 className="font-display text-base font-bold text-white">Leonida Street Gigs</h3>
              <p className="text-xs text-slate-400">Select an open-world hustle to launch immediately</p>
            </div>
            <button
              type="button"
              onClick={() => setGigsOpen(false)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {GIGS.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  engine?.startMission(g.id);
                  setGigsOpen(false);
                  if (hud.mouseLockEnabled) {
                    engine?.requestPointerLock();
                  }
                }}
                className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5 text-left transition-colors hover:border-rose-500/60 hover:bg-slate-900"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-bold text-white">{g.title}</span>
                  <span className="font-mono-tabular text-xs font-bold text-emerald-400">{g.reward}</span>
                </div>
                <p className="mt-1 text-xs text-slate-400">{g.desc}</p>
              </button>
            ))}
          </div>
          <div className="mt-3 rounded-xl border border-sky-500/25 bg-slate-900/80 px-3.5 py-2.5 text-xs text-sky-300">
            {hud.discoveredHypercar
              ? 'Valkyrie Apex X-6 Found — 295 MPH hypercar is marked on your radar.'
              : 'Street Tip: A 295 MPH stealth hypercar is tucked behind shipping containers on the far northwest edge (follow the cyan ? zone on your radar).'}
          </div>
        </div>
      )}

      {/* BOTTOM ROW: Minimap + Health (Left) | Collapsible Control Dock (Center) | Speedometer (Right) */}
      <div className="flex items-end justify-between gap-4">
        {/* Bottom-Left: Live Chat + Radar + Health & Armor */}
        <div className="pointer-events-auto flex flex-col gap-2">
          {/* Collapsible Hunter & World Chat Section */}
          <div className="w-[270px] sm:w-[304px] rounded-xl border border-white/15 bg-slate-950/90 shadow-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setChatOpen((v) => !v)}
              className="flex w-full items-center justify-between gap-2 border-b border-white/10 px-3 py-1.5 text-left text-xs font-semibold text-slate-200 hover:bg-slate-900"
            >
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <MessageSquare className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                <span>Leonida Live Chat</span>
              </span>
              {chatOpen ? (
                <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              )}
            </button>

            {chatOpen && (
              <>
                <div
                  ref={chatScrollRef}
                  className="flex max-h-32 min-h-[84px] flex-col gap-1 overflow-y-auto px-3 py-2 text-[11px] leading-snug"
                >
                  {hud.chatMessages.length === 0 ? (
                    <div className="text-slate-500">Listening on open hunter channel...</div>
                  ) : (
                    hud.chatMessages.map((msg) => (
                      <div key={msg.id} className="break-words text-slate-200">
                        <span className="mr-1.5 font-mono-tabular text-[10px] text-slate-500">
                          {msg.time}
                        </span>
                        <span
                          className={`mr-1.5 font-semibold ${
                            msg.role === 'player'
                              ? 'text-emerald-400'
                              : msg.role === 'hunter'
                              ? 'text-purple-300'
                              : 'text-amber-300'
                          }`}
                        >
                          {msg.sender}:
                        </span>
                        <span className={msg.role === 'system' ? 'text-slate-300' : 'text-slate-100'}>
                          {msg.text}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                <form
                  onSubmit={handleSendChat}
                  className="flex items-center gap-1.5 border-t border-white/10 bg-slate-900/80 px-2 py-1.5"
                >
                  <input
                    ref={chatInputRef}
                    type="text"
                    value={chatDraft}
                    maxLength={140}
                    onFocus={() => engine?.releasePointerLock()}
                    onChange={(e) => setChatDraft(e.target.value)}
                    placeholder="Message hunters or ask chest..."
                    className="min-w-0 flex-1 rounded-md bg-slate-950/90 px-2 py-1 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-amber-400/70"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center shrink-0 rounded-md bg-amber-500 p-1.5 text-slate-950 hover:bg-amber-400"
                    title="Send Message"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </form>
              </>
            )}
          </div>

          <Minimap
            worldId={hud.worldId}
            playerX={hud.playerX}
            playerZ={hud.playerZ}
            playerHeading={hud.playerHeading}
            blips={hud.blips}
            wantedLevel={hud.wantedLevel}
            discoveredHypercar={hud.discoveredHypercar}
            discoveredIsland={hud.discoveredIsland}
            discoveredCayoIsland={hud.discoveredCayoIsland}
          />
          <div className="grid grid-cols-2 gap-1.5 w-[152px]">
            <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-slate-950/85 px-2 py-1">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-emerald-500 transition-all"
                  style={{ width: `${hud.health}%` }}
                />
              </div>
              <span className="font-mono-tabular text-[10px] font-bold text-emerald-400">
                {hud.health}
              </span>
            </div>
            <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-slate-950/85 px-2 py-1">
              <Shield className="h-3 w-3 text-sky-400 shrink-0" />
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-sky-400 transition-all"
                  style={{ width: `${hud.armor}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Bottom-Center: Collapsible Unified Control Dock */}
        <div className="pointer-events-auto hidden md:flex flex-col items-center">
          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            className="mb-1 inline-flex items-center gap-1.5 rounded-t-lg border border-b-0 border-white/15 bg-slate-950/90 px-3 py-1 text-[11px] font-medium text-slate-300 hover:text-white"
          >
            {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            <span>{dockOpen ? 'Hide Controls' : 'Show Controls'}</span>
          </button>

          {dockOpen && (
            <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-slate-950/90 px-3 py-2 shadow-2xl">
              {/* Weapon Segmented Control */}
              <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-1">
                {(['pistol', 'smg', 'shotgun'] as WeaponId[]).map((w, idx) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => engine?.setWeapon(w)}
                    className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      hud.weapon === w
                        ? 'bg-rose-500 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {idx + 1}. {w === 'pistol' ? 'Pistol' : w === 'smg' ? 'SMG' : 'Shotgun'}
                  </button>
                ))}
              </div>

              <div className="h-5 w-px bg-white/10" />

              {/* Gigs Launcher */}
              <button
                type="button"
                onClick={() => {
                  setGigsOpen((v) => {
                    const next = !v;
                    if (next) engine?.releasePointerLock();
                    return next;
                  });
                }}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  gigsOpen || hud.mission.active
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <Flag className="h-3.5 w-3.5" />
                <span>Gigs</span>
              </button>

              {/* Time of Day */}
              <button
                type="button"
                onClick={() => engine?.cycleTimeOfDay()}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                title="Cycle Time of Day (T)"
              >
                <Sun className="h-3.5 w-3.5 text-amber-400" />
                <span className="capitalize">{hud.timeOfDay}</span>
              </button>

              {/* Camera Mode */}
              <button
                type="button"
                onClick={() => engine?.cycleCamera()}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                title="Switch Camera (C)"
              >
                <Camera className="h-3.5 w-3.5 text-sky-400" />
                <span className="capitalize">{hud.cameraMode}</span>
              </button>

              {/* Mouse Lock Toggle */}
              <button
                type="button"
                onClick={() => engine?.toggleMouseLock()}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  hud.mouseLockEnabled
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'bg-slate-900 text-slate-200 hover:bg-slate-800'
                }`}
                title="Toggle Free Mouse Look (L)"
              >
                {hud.mouseLockEnabled ? <Lock className="h-3.5 w-3.5" /> : <Mouse className="h-3.5 w-3.5 text-slate-400" />}
                <span>{hud.mouseLockEnabled ? 'Mouse Locked' : 'Mouse Lock'}</span>
              </button>

              {/* Radio Station */}
              <button
                type="button"
                onClick={() => engine?.cycleRadio()}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                title="Cycle Radio (R)"
              >
                <Radio className="h-3.5 w-3.5 text-rose-400" />
                <span>
                  {hud.radio === 'wave103'
                    ? 'Wave 103'
                    : hud.radio === 'leonida_bass'
                    ? '808 Bass'
                    : 'Radio Off'}
                </span>
              </button>

              {/* Mute */}
              <button
                type="button"
                onClick={() => engine?.toggleMute()}
                className="rounded-lg bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
                title="Mute Audio"
              >
                {hud.muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>
          )}
        </div>

        {/* Bottom-Right: Vehicle Speedometer OR On-Foot Action Button */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          {hud.inVehicle ? (
            <div className="rounded-xl border border-white/15 bg-slate-950/90 px-4 py-3 text-right shadow-lg min-w-[184px]">
              <div className="flex items-center justify-between gap-3 text-xs text-slate-400">
                <span className="font-medium text-slate-200 truncate">{hud.vehicleName}</span>
                {isFlyingAircraft ? (
                  <span className="font-mono-tabular text-[11px] font-bold text-amber-300">
                    ALT {hud.altitudeM}m
                  </span>
                ) : hud.drifting ? (
                  <span className="font-display text-[11px] font-bold text-amber-400">DRIFT</span>
                ) : null}
              </div>
              <div className="mt-1 flex items-baseline justify-end gap-2">
                <span className="font-mono-tabular text-sm font-bold text-rose-400">
                  {hud.vehicleKind === 'jet'
                    ? 'JET'
                    : isFlyingAircraft
                    ? 'AIR'
                    : hud.vehicleKind === 'boat'
                    ? 'SEA'
                    : `G${hud.gear}`}
                </span>
                <span className="font-display font-mono-tabular text-4xl font-bold text-white">
                  {hud.speedMph}
                </span>
                <span className="text-xs font-medium text-slate-400">MPH</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full transition-all ${
                    hud.rpm > 0.85 ? 'bg-rose-500' : hud.rpm > 0.6 ? 'bg-amber-400' : 'bg-emerald-400'
                  }`}
                  style={{ width: `${Math.round(hud.rpm * 100)}%` }}
                />
              </div>
              {(isFlyingAircraft || hud.vehicleKind === 'boat') && (
                <div className="mt-1.5 text-[10px] font-medium text-slate-400">
                  {hud.vehicleKind === 'jet'
                    ? 'SPACE Climb · SHIFT Descend · CLICK Twin Cannons'
                    : isFlyingAircraft
                    ? 'SPACE Climb · SHIFT Descend'
                    : 'W/S Throttle · A/D Rudder'}
                </div>
              )}
              <div className="mt-2 flex items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => engine?.triggerActionEnterExit()}
                  className="text-[11px] font-medium text-slate-400 hover:text-white"
                >
                  Exit (F)
                </button>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`font-mono-tabular text-[10px] font-semibold ${
                      hud.vehicleHealth > 40 ? 'text-sky-300' : 'text-rose-400'
                    }`}
                  >
                    {hud.vehicleHealth}%
                  </span>
                  <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full transition-all ${
                        hud.vehicleHealth > 40 ? 'bg-sky-400' : 'bg-rose-500'
                      }`}
                      style={{ width: `${hud.vehicleHealth}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 md:hidden">
              <button
                type="button"
                onClick={() => setGigsOpen((v) => !v)}
                className="rounded-xl border border-white/15 bg-slate-950/90 px-3 py-2.5 text-xs font-bold text-amber-400"
              >
                Gigs
              </button>
              <button
                type="button"
                onClick={() => engine?.fireWeapon()}
                className="rounded-xl border border-rose-500/50 bg-rose-500/90 px-4 py-2.5 text-xs font-bold text-white"
              >
                Fire
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
