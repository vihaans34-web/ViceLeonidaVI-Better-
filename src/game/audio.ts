import { RadioStation, VehicleKind, WeaponId } from './types';

export class ViceAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;

  private driftNoise: AudioBufferSourceNode | null = null;
  private driftGain: GainNode | null = null;

  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;

  private radioTimer: number | null = null;
  private radioStep = 0;
  private radioStation: RadioStation = 'wave103';
  private muted = false;
  private initialized = false;

  public init(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.42;
    master.connect(ctx.destination);
    this.masterGain = master;

    // Engine V8 Synth
    const engGain = ctx.createGain();
    engGain.gain.value = 0;
    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 260;

    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 55;

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 110;

    osc1.connect(engFilter);
    osc2.connect(engFilter);
    engFilter.connect(engGain);
    engGain.connect(master);

    osc1.start();
    osc2.start();

    this.engineOsc = osc1;
    this.engineSubOsc = osc2;
    this.engineFilter = engFilter;
    this.engineGain = engGain;

    // Tire drift noise loop
    const bufferSize = ctx.sampleRate * 1.5;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;
    const nFilter = ctx.createBiquadFilter();
    nFilter.type = 'bandpass';
    nFilter.frequency.value = 1150;
    nFilter.Q.value = 3.2;
    const nGain = ctx.createGain();
    nGain.gain.value = 0;
    noise.connect(nFilter);
    nFilter.connect(nGain);
    nGain.connect(master);
    noise.start();
    this.driftNoise = noise;
    this.driftGain = nGain;

    // Police Siren
    const sOsc = ctx.createOscillator();
    sOsc.type = 'sine';
    sOsc.frequency.value = 650;
    const sGain = ctx.createGain();
    sGain.gain.value = 0;
    sOsc.connect(sGain);
    sGain.connect(master);
    sOsc.start();
    this.sirenOsc = sOsc;
    this.sirenGain = sGain;

    this.initialized = true;
    this.startRadioLoop();
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  public setRadioStation(station: RadioStation): void {
    this.radioStation = station;
  }

  public updateDriving(
    inVehicle: boolean,
    speedAbs: number,
    drifting: boolean,
    sirenActive: boolean,
    timeSec: number,
    vehicleKind?: VehicleKind
  ): void {
    if (!this.ctx || !this.engineGain || !this.engineOsc || !this.engineSubOsc || !this.engineFilter) return;
    const now = this.ctx.currentTime;

    if (inVehicle) {
      if (vehicleKind === 'jet') {
        const rpmNorm = Math.min(1, speedAbs / 168);
        const freq = 95 + rpmNorm * 145;
        this.engineOsc.frequency.setTargetAtTime(freq, now, 0.05);
        this.engineSubOsc.frequency.setTargetAtTime(freq * 1.9, now, 0.05);
        this.engineFilter.frequency.setTargetAtTime(520 + rpmNorm * 1400, now, 0.06);
        this.engineGain.gain.setTargetAtTime(0.1 + rpmNorm * 0.12, now, 0.06);
      } else if (vehicleKind === 'airliner') {
        const rpmNorm = Math.min(1, speedAbs / 115);
        const freq = 54 + rpmNorm * 68;
        this.engineOsc.frequency.setTargetAtTime(freq, now, 0.07);
        this.engineSubOsc.frequency.setTargetAtTime(freq * 1.52, now, 0.07);
        this.engineFilter.frequency.setTargetAtTime(280 + rpmNorm * 680, now, 0.08);
        this.engineGain.gain.setTargetAtTime(0.1 + rpmNorm * 0.11, now, 0.08);
      } else if (vehicleKind === 'plane') {
        const rpmNorm = Math.min(1, speedAbs / 78);
        const freq = 66 + rpmNorm * 82;
        this.engineOsc.frequency.setTargetAtTime(freq, now, 0.06);
        this.engineSubOsc.frequency.setTargetAtTime(freq * 1.48, now, 0.06);
        this.engineFilter.frequency.setTargetAtTime(310 + rpmNorm * 720, now, 0.07);
        this.engineGain.gain.setTargetAtTime(0.09 + rpmNorm * 0.1, now, 0.07);
      } else if (vehicleKind === 'boat') {
        const rpmNorm = Math.min(1, speedAbs / 44);
        const freq = 40 + rpmNorm * 68;
        this.engineOsc.frequency.setTargetAtTime(freq, now, 0.06);
        this.engineSubOsc.frequency.setTargetAtTime(freq * 2.02, now, 0.06);
        this.engineFilter.frequency.setTargetAtTime(190 + rpmNorm * 480, now, 0.06);
        this.engineGain.gain.setTargetAtTime(0.08 + rpmNorm * 0.11, now, 0.06);
      } else {
        const rpmNorm = Math.min(1, speedAbs / 56);
        const gearMod = (rpmNorm * 4) % 1;
        const freq = 48 + rpmNorm * 95 + gearMod * 22;
        this.engineOsc.frequency.setTargetAtTime(freq, now, 0.05);
        this.engineSubOsc.frequency.setTargetAtTime(freq * 1.98, now, 0.05);
        this.engineFilter.frequency.setTargetAtTime(220 + rpmNorm * 650, now, 0.06);
        this.engineGain.gain.setTargetAtTime(0.08 + rpmNorm * 0.11, now, 0.06);
      }
    } else {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
    }

    if (this.driftGain) {
      const screechTarget = inVehicle && drifting && speedAbs > 10 ? 0.085 : 0;
      this.driftGain.gain.setTargetAtTime(screechTarget, now, 0.04);
    }

    if (this.sirenGain && this.sirenOsc) {
      if (sirenActive) {
        const wail = 660 + Math.sin(timeSec * 5.2) * 210;
        this.sirenOsc.frequency.setTargetAtTime(wail, now, 0.03);
        this.sirenGain.gain.setTargetAtTime(0.055, now, 0.08);
      } else {
        this.sirenGain.gain.setTargetAtTime(0, now, 0.1);
      }
    }
  }

  public playGunshot(weapon: WeaponId): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = weapon === 'shotgun' ? 'sawtooth' : 'triangle';

    const startFreq = weapon === 'shotgun' ? 160 : weapon === 'pistol' ? 320 : 410;
    const dur = weapon === 'shotgun' ? 0.18 : 0.09;

    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + dur);

    gain.gain.setValueAtTime(weapon === 'shotgun' ? 0.36 : 0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  public playImpact(strength = 1): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.14);
    gain.gain.setValueAtTime(Math.min(0.32, 0.12 * strength), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playChime(isSuccess = true): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = isSuccess ? [523.25, 659.25, 783.99, 1046.5] : [330, 261.63];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.075;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  }

  private startRadioLoop(): void {
    if (this.radioTimer !== null) return;
    const waveBass = [65.41, 65.41, 77.78, 87.31, 65.41, 65.41, 98.0, 77.78];
    const waveLead = [261.63, 311.13, 392.0, 523.25, 392.0, 311.13, 293.66, 392.0];
    const bassLoop = [55.0, 55.0, 65.41, 55.0, 73.42, 55.0, 82.41, 65.41];

    this.radioTimer = window.setInterval(() => {
      if (!this.ctx || !this.masterGain || this.muted || this.radioStation === 'off' || this.ctx.state !== 'running') {
        return;
      }
      const now = this.ctx.currentTime;
      const step = this.radioStep++ % 8;

      if (this.radioStation === 'wave103') {
        // 80s Vice Synthwave pulse
        const bOsc = this.ctx.createOscillator();
        const bGain = this.ctx.createGain();
        bOsc.type = 'sawtooth';
        bOsc.frequency.setValueAtTime(waveBass[step], now);
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 340;
        bGain.gain.setValueAtTime(0.055, now);
        bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        bOsc.connect(filter);
        filter.connect(bGain);
        bGain.connect(this.masterGain);
        bOsc.start(now);
        bOsc.stop(now + 0.24);

        if (step % 2 === 0) {
          const lOsc = this.ctx.createOscillator();
          const lGain = this.ctx.createGain();
          lOsc.type = 'triangle';
          lOsc.frequency.setValueAtTime(waveLead[step], now);
          lGain.gain.setValueAtTime(0.032, now);
          lGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
          lOsc.connect(lGain);
          lGain.connect(this.masterGain);
          lOsc.start(now);
          lOsc.stop(now + 0.34);
        }
      } else if (this.radioStation === 'leonida_bass') {
        // Modern Miami 808 Sub + Hi-hat groove
        const sub = this.ctx.createOscillator();
        const sGain = this.ctx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(bassLoop[step], now);
        sub.frequency.exponentialRampToValueAtTime(34, now + 0.22);
        sGain.gain.setValueAtTime(0.11, now);
        sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        sub.connect(sGain);
        sGain.connect(this.masterGain);
        sub.start(now);
        sub.stop(now + 0.26);
      }
    }, 240);
  }

  public dispose(): void {
    if (this.radioTimer !== null) {
      clearInterval(this.radioTimer);
      this.radioTimer = null;
    }
    try {
      this.engineOsc?.stop();
      this.engineSubOsc?.stop();
      this.driftNoise?.stop();
      this.sirenOsc?.stop();
      void this.ctx?.close();
    } catch {
      // ignore cleanup errors
    }
  }
}
