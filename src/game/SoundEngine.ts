// Procedural Medieval-Fantasy Audio Engine
// New Soundtrack: Epic Orchestral Strings, Expressive Flutes & War Drums
// Includes independent Background Music On/Off, Button-Touch SFX, Ambient Bird Flight,
// Species-Specific Monster Roars, and 10-Second Continuous Battle Audio.

export interface AudioSettingsState {
  muted: boolean; // Master mute (top HUD button)
  musicEnabled: boolean; // Independent Background Music On/Off toggle
  sfxEnabled: boolean; // Button touches, combat, bird & monster SFX On/Off
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
}

export type SceneAudioMood = 'kingdom' | 'world';

export interface CombatTickAudioContext {
  tickStep: number;
  monsterSubtype?: string;
  hpRatio?: number; // 1.0 (healthy) -> 0.0 (critical)
  hasInfantry?: boolean;
  hasArcher?: boolean;
  hasCavalry?: boolean;
  isRally?: boolean;
  troopCount?: number;
}

const STORAGE_AUDIO_MUTED_KEY = 'himalayan_audio_muted';
const STORAGE_MUSIC_ENABLED_KEY = 'himalayan_music_enabled';
const STORAGE_SFX_ENABLED_KEY = 'himalayan_sfx_enabled';
const STORAGE_MUSIC_VOL_KEY = 'himalayan_music_volume';
const STORAGE_SFX_VOL_KEY = 'himalayan_sfx_volume';

const BGM_LOCAL_URL = '/assets/audio/bell_flute_war_theme.m4a';
const BGM_PROXY_URL = '/api/bgm/suno-theme';

function clamp01(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(1, val));
}

function loadInitialSettings(): AudioSettingsState {
  if (typeof window === 'undefined') {
    return {
      muted: false,
      musicEnabled: true,
      sfxEnabled: true,
      musicVolume: 0.48,
      sfxVolume: 0.82,
    };
  }
  try {
    const mutedRaw = window.localStorage.getItem(STORAGE_AUDIO_MUTED_KEY);
    const musicEnabledRaw = window.localStorage.getItem(STORAGE_MUSIC_ENABLED_KEY);
    const sfxEnabledRaw = window.localStorage.getItem(STORAGE_SFX_ENABLED_KEY);
    const musicRaw = Number(window.localStorage.getItem(STORAGE_MUSIC_VOL_KEY));
    const sfxRaw = Number(window.localStorage.getItem(STORAGE_SFX_VOL_KEY));

    return {
      muted: mutedRaw === 'true',
      musicEnabled: musicEnabledRaw !== 'false',
      sfxEnabled: sfxEnabledRaw !== 'false',
      musicVolume:
        Number.isFinite(musicRaw) && window.localStorage.getItem(STORAGE_MUSIC_VOL_KEY) !== null
          ? clamp01(musicRaw)
          : 0.48,
      sfxVolume:
        Number.isFinite(sfxRaw) && window.localStorage.getItem(STORAGE_SFX_VOL_KEY) !== null
          ? clamp01(sfxRaw)
          : 0.82,
    };
  } catch {
    return {
      muted: false,
      musicEnabled: true,
      sfxEnabled: true,
      musicVolume: 0.48,
      sfxVolume: 0.82,
    };
  }
}

function persistSettings(s: AudioSettingsState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_AUDIO_MUTED_KEY, String(s.muted));
    window.localStorage.setItem(STORAGE_MUSIC_ENABLED_KEY, String(s.musicEnabled));
    window.localStorage.setItem(STORAGE_SFX_ENABLED_KEY, String(s.sfxEnabled));
    window.localStorage.setItem(STORAGE_MUSIC_VOL_KEY, s.musicVolume.toFixed(2));
    window.localStorage.setItem(STORAGE_SFX_VOL_KEY, s.sfxVolume.toFixed(2));
  } catch {
    // Ignore storage restrictions
  }
}

// D-minor / Himalayan Dorian frequencies (Hz)
const NOTE = {
  D2: 73.42,
  G2: 98.0,
  A2: 110.0,
  Bb2: 116.54,
  C3: 130.81,
  D3: 146.83,
  E3: 164.81,
  F3: 174.61,
  G3: 196.0,
  A3: 220.0,
  Bb3: 233.08,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  Bb4: 466.16,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.0,
  C6: 1046.5,
} as const;

// 32-step Flute Lead Phrases (8 bars of 4 eighth-ish steps)
const WORLD_FLUTE_MELODY: Array<number | null> = [
  NOTE.D5, null, NOTE.A4, NOTE.C5,
  NOTE.D5, null, NOTE.F5, null,
  NOTE.G5, null, NOTE.F5, NOTE.E5,
  NOTE.D5, null, NOTE.A4, null,
  NOTE.Bb4, null, NOTE.C5, NOTE.D5,
  NOTE.F5, null, NOTE.E5, NOTE.D5,
  NOTE.C5, null, NOTE.A4, NOTE.G4,
  NOTE.A4, null, null, null,
];

const KINGDOM_FLUTE_MELODY: Array<number | null> = [
  NOTE.A4, null, null, NOTE.C5,
  NOTE.D5, null, NOTE.E5, null,
  NOTE.F5, null, NOTE.E5, NOTE.D5,
  NOTE.C5, null, null, null,
  NOTE.G4, null, NOTE.A4, null,
  NOTE.Bb4, null, NOTE.A4, NOTE.G4,
  NOTE.F4, null, NOTE.E4, null,
  NOTE.D4, null, null, null,
];

// Orchestral Strings Chord Progression (chord every 8 steps)
const STRING_CHORDS: Array<[number, number, number]> = [
  [NOTE.D3, NOTE.F3, NOTE.A3], // Dm
  [NOTE.Bb2, NOTE.D3, NOTE.F3], // Bb
  [NOTE.C3, NOTE.E3, NOTE.G3], // C
  [NOTE.A2, NOTE.C3, NOTE.E3], // Am
];

class MedievalSoundEngine {
  private settings: AudioSettingsState = loadInitialSettings();
  private listeners = new Set<(s: AudioSettingsState) => void>();

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private unlocked = false;
  private mood: SceneAudioMood = 'world';

  // Primary Suno BGM audio element (local bundle -> server proxy -> procedural fallback)
  private bgmAudio: HTMLAudioElement | null = null;
  private bgmSourceStage: 'local' | 'proxy' | 'procedural' = 'proxy';
  private bgmPlayPending = false;

  // Music lookahead scheduler (used when falling back to procedural soundtrack)
  private musicTimerId: number | null = null;
  private nextStepTime = 0;
  private stepIndex = 0;
  private duckFactor = 1.0;
  private duckTimeoutId: number | null = null;

  // State-gated active march & mining ambient loop
  private activeMarchingCount = 0;
  private activeMiningCount = 0;
  private loopTimerId: number | null = null;
  private loopStep = 0;

  // Ambient soaring bird flight loop on World Map
  private birdAmbientTimerId: number | null = null;

  // Throttle tiny click/clash bursts
  private lastEventStamp: Record<string, number> = {};

  constructor() {
    if (typeof window !== 'undefined') {
      const unlockAndTap = (e: PointerEvent) => {
        this.unlock();
        const target = e.target as Element | null;
        const btn = target?.closest?.('button, [role="button"]');
        if (btn && !(btn as HTMLButtonElement).disabled) {
          this.playButtonTouch();
        }
      };
      const unlockKey = () => {
        this.unlock();
      };
      window.addEventListener('pointerdown', unlockAndTap, { capture: true, passive: true });
      window.addEventListener('keydown', unlockKey, { passive: true });
      window.addEventListener('storage', (e) => {
        if (
          e.key === STORAGE_AUDIO_MUTED_KEY ||
          e.key === STORAGE_MUSIC_ENABLED_KEY ||
          e.key === STORAGE_SFX_ENABLED_KEY ||
          e.key === STORAGE_MUSIC_VOL_KEY ||
          e.key === STORAGE_SFX_VOL_KEY
        ) {
          this.settings = loadInitialSettings();
          this.syncBusGains(true);
          this.emitSettings();
        }
      });
    }
  }

  public getSettings(): AudioSettingsState {
    return { ...this.settings };
  }

  public getActiveMusicTitle(): string {
    return this.bgmSourceStage === 'procedural'
      ? 'Strings, Flutes & War Drums'
      : 'Bell-Flute War Theme';
  }

  public subscribe(listener: (s: AudioSettingsState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitSettings(): void {
    const snap = this.getSettings();
    this.listeners.forEach((cb) => cb(snap));
  }

  public setMuted(muted: boolean): void {
    if (this.settings.muted === muted) return;
    this.settings = { ...this.settings, muted };
    persistSettings(this.settings);
    this.unlock();
    this.syncBusGains(false);
    this.emitSettings();
  }

  public toggleMute(): boolean {
    const next = !this.settings.muted;
    this.setMuted(next);
    return next;
  }

  public setMusicEnabled(enabled: boolean): void {
    if (this.settings.musicEnabled === enabled) return;
    this.settings = { ...this.settings, musicEnabled: enabled };
    persistSettings(this.settings);
    this.unlock();
    this.syncBusGains(false);
    this.emitSettings();
  }

  public toggleMusicEnabled(): boolean {
    const next = !this.settings.musicEnabled;
    this.setMusicEnabled(next);
    return next;
  }

  public setSfxEnabled(enabled: boolean): void {
    if (this.settings.sfxEnabled === enabled) return;
    this.settings = { ...this.settings, sfxEnabled: enabled };
    persistSettings(this.settings);
    this.unlock();
    this.syncBusGains(false);
    this.emitSettings();
  }

  public setMusicVolume(volume: number): void {
    const nextVol = clamp01(volume);
    this.settings = { ...this.settings, musicVolume: nextVol };
    persistSettings(this.settings);
    this.unlock();
    this.syncBusGains(false);
    this.emitSettings();
  }

  public setSfxVolume(volume: number): void {
    const nextVol = clamp01(volume);
    this.settings = { ...this.settings, sfxVolume: nextVol };
    persistSettings(this.settings);
    this.unlock();
    this.syncBusGains(false);
    this.emitSettings();
  }

  public setSceneMood(mood: SceneAudioMood): void {
    this.mood = mood;
    this.ensureBirdAmbientTimer();
  }

  public updateActiveLoops(counts: { marchingCount: number; miningCount: number }): void {
    this.activeMarchingCount = Math.max(0, counts.marchingCount);
    this.activeMiningCount = Math.max(0, counts.miningCount);
    this.ensureLoopSchedulerState();
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      this.masterGain = ctx.createGain();
      this.musicGain = ctx.createGain();
      this.sfxGain = ctx.createGain();

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.006;
      comp.release.value = 0.18;

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(comp);
      comp.connect(ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(ctx);

      this.masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      this.syncBusGains(false);
    }

    if (this.ctx.state === 'suspended') {
      this.unlocked = true;
      this.syncBgmPlayback();
      void this.ctx.resume().then(() => {
        this.unlocked = true;
        this.syncBgmPlayback();
        this.ensureLoopSchedulerState();
        this.ensureBirdAmbientTimer();
      });
    } else {
      this.unlocked = true;
      this.syncBgmPlayback();
      this.ensureLoopSchedulerState();
      this.ensureBirdAmbientTimer();
    }
  }

  private ensureBgmAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (this.bgmAudio) return this.bgmAudio;

    const audio = new Audio();
    audio.loop = true;
    audio.preload = 'auto';
    (audio as unknown as { playsInline?: boolean }).playsInline = true;
    audio.src = this.bgmSourceStage === 'proxy' ? BGM_PROXY_URL : BGM_LOCAL_URL;

    audio.addEventListener('error', () => {
      this.bgmPlayPending = false;
      if (this.bgmSourceStage === 'local') {
        this.bgmSourceStage = 'proxy';
        audio.src = BGM_PROXY_URL;
        audio.load();
        this.syncBgmPlayback();
      } else if (this.bgmSourceStage === 'proxy') {
        this.bgmSourceStage = 'procedural';
        if (!audio.paused) {
          audio.pause();
        }
        this.startMusicScheduler();
        this.emitSettings();
      }
    });

    this.bgmAudio = audio;
    return audio;
  }

  private syncBgmPlayback(): void {
    if (typeof window === 'undefined') return;
    const shouldPlay =
      this.unlocked &&
      !this.settings.muted &&
      this.settings.musicEnabled &&
      this.settings.musicVolume > 0.005;

    if (this.bgmSourceStage === 'procedural') {
      if (this.bgmAudio && !this.bgmAudio.paused) {
        this.bgmAudio.pause();
      }
      if (this.unlocked) {
        this.startMusicScheduler();
      }
      return;
    }

    if (this.musicTimerId !== null) {
      window.clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }

    const audio = this.ensureBgmAudio();
    if (!audio) {
      this.bgmSourceStage = 'procedural';
      if (this.unlocked) {
        this.startMusicScheduler();
      }
      return;
    }

    const targetVol = clamp01(this.settings.musicVolume * 0.68 * this.duckFactor);
    audio.muted = this.settings.muted || !this.settings.musicEnabled;
    audio.volume = targetVol;

    if (!shouldPlay) {
      if (!audio.paused) {
        audio.pause();
      }
      this.bgmPlayPending = false;
      return;
    }

    if (audio.paused && !this.bgmPlayPending) {
      this.bgmPlayPending = true;
      void audio
        .play()
        .then(() => {
          this.bgmPlayPending = false;
        })
        .catch(() => {
          this.bgmPlayPending = false;
        });
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 1.8);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private syncBusGains(immediate: boolean): void {
    this.syncBgmPlayback();
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const masterTarget = this.settings.muted ? 0.0 : 1.0;
    const musicTarget =
      this.bgmSourceStage === 'procedural' && this.settings.musicEnabled
        ? this.settings.musicVolume * 0.44 * this.duckFactor
        : 0.0;
    const sfxTarget = this.settings.sfxEnabled ? this.settings.sfxVolume * 0.92 : 0.0;

    if (immediate) {
      this.masterGain.gain.setValueAtTime(masterTarget, now);
      this.musicGain.gain.setValueAtTime(musicTarget, now);
      this.sfxGain.gain.setValueAtTime(sfxTarget, now);
    } else {
      this.masterGain.gain.setTargetAtTime(masterTarget, now, 0.04);
      this.musicGain.gain.setTargetAtTime(musicTarget, now, 0.12);
      this.sfxGain.gain.setTargetAtTime(sfxTarget, now, 0.04);
    }
  }

  private duckMusic(durationMs = 950, factor = 0.62): void {
    this.duckFactor = factor;
    this.syncBusGains(false);
    if (this.duckTimeoutId !== null) {
      window.clearTimeout(this.duckTimeoutId);
    }
    this.duckTimeoutId = window.setTimeout(() => {
      this.duckFactor = 1.0;
      this.syncBusGains(false);
      this.duckTimeoutId = null;
    }, durationMs);
  }

  private canTrigger(key: string, minIntervalMs: number): boolean {
    const now = performance.now();
    const prev = this.lastEventStamp[key] ?? 0;
    if (now - prev < minIntervalMs) return false;
    this.lastEventStamp[key] = now;
    return true;
  }

  private ensureSfxReady(): { ctx: AudioContext; sfx: GainNode } | null {
    if (this.settings.muted || !this.settings.sfxEnabled) return null;
    if (!this.ctx) {
      this.unlock();
    }
    if (!this.ctx || !this.sfxGain) return null;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return { ctx: this.ctx, sfx: this.sfxGain };
  }

  // ============================================================================
  // INSTRUMENT PRIMITIVES (STRINGS, FLUTES, WAR DRUMS, HORNS, METALS)
  // ============================================================================

  private triggerKettleDrum(
    dest: AudioNode,
    at: number,
    baseFreq: number,
    gainPeak: number,
    decaySec = 0.42
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const bodyGain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * 1.9, at);
    osc.frequency.exponentialRampToValueAtTime(Math.max(32, baseFreq), at + 0.075);

    bodyGain.gain.setValueAtTime(0.0001, at);
    bodyGain.gain.linearRampToValueAtTime(gainPeak, at + 0.01);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, at + decaySec);

    osc.connect(bodyGain);
    bodyGain.connect(dest);
    osc.start(at);
    osc.stop(at + decaySec + 0.03);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'lowpass';
      bp.frequency.setValueAtTime(340, at);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(gainPeak * 0.32, at);
      ng.gain.exponentialRampToValueAtTime(0.0001, at + 0.09);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(dest);
      n.start(at);
      n.stop(at + 0.11);
    }
  }

  private triggerFieldSnare(dest: AudioNode, at: number, gainPeak: number, duration = 0.09): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1750, at);
    filter.Q.value = 1.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(gainPeak, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, at + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(at);
    src.stop(at + duration + 0.02);
  }

  private triggerStringChord(
    dest: AudioNode,
    at: number,
    freqs: number[],
    durationSec: number,
    gainPeak: number
  ): void {
    if (!this.ctx) return;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 1.1;
    filter.frequency.setValueAtTime(420, at);
    filter.frequency.linearRampToValueAtTime(1180, at + durationSec * 0.4);
    filter.frequency.linearRampToValueAtTime(640, at + durationSec);

    const amp = this.ctx.createGain();
    const attack = Math.min(0.45, durationSec * 0.28);
    const release = Math.min(0.65, durationSec * 0.35);
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.linearRampToValueAtTime(gainPeak, at + attack);
    amp.gain.setValueAtTime(gainPeak * 0.85, Math.max(at + attack, at + durationSec - release));
    amp.gain.exponentialRampToValueAtTime(0.0001, at + durationSec);

    filter.connect(amp);
    amp.connect(dest);

    freqs.forEach((f, idx) => {
      if (!this.ctx) return;
      const oscA = this.ctx.createOscillator();
      const oscB = this.ctx.createOscillator();
      oscA.type = 'sawtooth';
      oscB.type = 'triangle';
      oscA.frequency.setValueAtTime(f * (idx === 0 ? 1 : 1.002), at);
      oscB.frequency.setValueAtTime(f * 0.997, at);

      const voiceGain = this.ctx.createGain();
      voiceGain.gain.value = idx === 0 ? 0.42 : 0.28;
      oscA.connect(voiceGain);
      oscB.connect(voiceGain);
      voiceGain.connect(filter);

      oscA.start(at);
      oscB.start(at);
      oscA.stop(at + durationSec + 0.05);
      oscB.stop(at + durationSec + 0.05);
    });
  }

  private triggerFluteNote(
    dest: AudioNode,
    at: number,
    freq: number,
    durationSec: number,
    gainPeak: number
  ): void {
    if (!this.ctx) return;
    const fund = this.ctx.createOscillator();
    const harm = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();

    fund.type = 'sine';
    harm.type = 'sine';
    fund.frequency.setValueAtTime(freq * 0.988, at);
    fund.frequency.linearRampToValueAtTime(freq, at + 0.05);
    harm.frequency.setValueAtTime(freq * 2, at);

    // Expressive flute vibrato after initial breath settle
    lfo.frequency.setValueAtTime(5.2, at);
    lfoGain.gain.setValueAtTime(0, at);
    lfoGain.gain.linearRampToValueAtTime(freq * 0.0085, at + Math.min(0.22, durationSec * 0.4));
    lfo.connect(lfoGain);
    lfoGain.connect(fund.frequency);

    const harmGain = this.ctx.createGain();
    harmGain.gain.value = 0.17;

    const amp = this.ctx.createGain();
    const attack = Math.min(0.08, durationSec * 0.2);
    const release = Math.min(0.24, durationSec * 0.35);
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.linearRampToValueAtTime(gainPeak, at + attack);
    amp.gain.setValueAtTime(gainPeak * 0.85, Math.max(at + attack, at + durationSec - release));
    amp.gain.exponentialRampToValueAtTime(0.0001, at + durationSec);

    fund.connect(amp);
    harm.connect(harmGain);
    harmGain.connect(amp);
    amp.connect(dest);

    fund.start(at);
    harm.start(at);
    lfo.start(at);
    const stopAt = at + durationSec + 0.04;
    fund.stop(stopAt);
    harm.stop(stopAt);
    lfo.stop(stopAt);

    // Subtle breathy chiff on flute onset
    if (this.noiseBuffer) {
      const breath = this.ctx.createBufferSource();
      breath.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(Math.min(2800, freq * 3.1), at);
      bp.Q.value = 2.6;
      const bg = this.ctx.createGain();
      bg.gain.setValueAtTime(0.0001, at);
      bg.gain.linearRampToValueAtTime(gainPeak * 0.22, at + 0.025);
      bg.gain.exponentialRampToValueAtTime(0.0001, at + 0.11);
      breath.connect(bp);
      bp.connect(bg);
      bg.connect(dest);
      breath.start(at);
      breath.stop(at + 0.13);
    }
  }

  private triggerBrassHorn(
    dest: AudioNode,
    at: number,
    freq: number,
    durationSec: number,
    gainPeak: number,
    brightnessHz = 1350
  ): void {
    if (!this.ctx) return;
    const oscA = this.ctx.createOscillator();
    const oscB = this.ctx.createOscillator();
    const subOsc = this.ctx.createOscillator();

    oscA.type = 'sawtooth';
    oscB.type = 'sawtooth';
    subOsc.type = 'triangle';

    oscA.frequency.setValueAtTime(freq * 0.985, at);
    oscA.frequency.linearRampToValueAtTime(freq, at + 0.065);
    oscB.frequency.setValueAtTime(freq * 1.0045, at);
    subOsc.frequency.setValueAtTime(freq * 0.5, at);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 2.1;
    filter.frequency.setValueAtTime(Math.max(220, freq * 1.4), at);
    filter.frequency.linearRampToValueAtTime(brightnessHz, at + Math.min(0.18, durationSec * 0.3));
    filter.frequency.exponentialRampToValueAtTime(Math.max(240, freq * 1.6), at + durationSec);

    const amp = this.ctx.createGain();
    const attack = Math.min(0.09, durationSec * 0.22);
    const release = Math.min(0.24, durationSec * 0.35);
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.linearRampToValueAtTime(gainPeak, at + attack);
    amp.gain.setValueAtTime(gainPeak * 0.88, Math.max(at + attack, at + durationSec - release));
    amp.gain.exponentialRampToValueAtTime(0.0001, at + durationSec);

    const subGain = this.ctx.createGain();
    subGain.gain.value = 0.45;

    oscA.connect(filter);
    oscB.connect(filter);
    subOsc.connect(subGain);
    subGain.connect(filter);
    filter.connect(amp);
    amp.connect(dest);

    oscA.start(at);
    oscB.start(at);
    subOsc.start(at);
    const stopAt = at + durationSec + 0.04;
    oscA.stop(stopAt);
    oscB.stop(stopAt);
    subOsc.stop(stopAt);
  }

  private triggerMetallicClink(
    dest: AudioNode,
    at: number,
    freqA: number,
    freqB: number,
    gainPeak: number,
    decaySec = 0.22
  ): void {
    if (!this.ctx) return;
    const o1 = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    o1.type = 'triangle';
    o2.type = 'sine';
    o1.frequency.setValueAtTime(freqA, at);
    o2.frequency.setValueAtTime(freqB, at);

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(750, at);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(gainPeak, at + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, at + decaySec);

    o1.connect(hp);
    o2.connect(hp);
    hp.connect(g);
    g.connect(dest);
    o1.start(at);
    o2.start(at);
    o1.stop(at + decaySec + 0.02);
    o2.stop(at + decaySec + 0.02);
  }

  // ============================================================================
  // NEW MUSIC COMPOSER: EPIC STRINGS, FLUTES & WAR DRUMS
  // ============================================================================

  private startMusicScheduler(): void {
    if (this.bgmSourceStage !== 'procedural') return;
    if (this.musicTimerId !== null || !this.ctx) return;
    this.nextStepTime = this.ctx.currentTime + 0.08;
    this.musicTimerId = window.setInterval(() => {
      this.tickMusicScheduler();
    }, 110);
  }

  private tickMusicScheduler(): void {
    if (this.bgmSourceStage !== 'procedural') return;
    if (!this.ctx || !this.musicGain || !this.unlocked) return;
    if (this.ctx.state !== 'running') return;

    const stepDur = this.mood === 'world' ? 0.31 : 0.37;

    if (this.nextStepTime < this.ctx.currentTime - 0.5) {
      this.nextStepTime = this.ctx.currentTime + 0.05;
    }

    while (this.nextStepTime < this.ctx.currentTime + 0.28) {
      if (!this.settings.muted && this.settings.musicEnabled && this.settings.musicVolume > 0.01) {
        this.scheduleMusicStep(this.stepIndex, this.nextStepTime, stepDur);
      }
      this.stepIndex = (this.stepIndex + 1) % 32;
      this.nextStepTime += stepDur;
    }
  }

  private scheduleMusicStep(step: number, at: number, stepDur: number): void {
    if (!this.musicGain) return;
    const isWorld = this.mood === 'world';

    // 1. Epic Bowed String Pad changing every bar (8 steps)
    if (step % 8 === 0) {
      const chordIdx = Math.floor(step / 8) % STRING_CHORDS.length;
      const chord = STRING_CHORDS[chordIdx];
      this.triggerStringChord(
        this.musicGain,
        at,
        chord,
        stepDur * 7.8,
        isWorld ? 0.24 : 0.2
      );
    }

    // 2. Expressive Himalayan / Silver Transverse Flute Melody
    const melody = isWorld ? WORLD_FLUTE_MELODY : KINGDOM_FLUTE_MELODY;
    const pitch = melody[step];
    if (pitch !== null) {
      let holdSteps = 1;
      while (holdSteps < 4 && melody[(step + holdSteps) % 32] === null) {
        holdSteps++;
      }
      this.triggerFluteNote(
        this.musicGain,
        at,
        pitch,
        stepDur * holdSteps * 0.94,
        isWorld ? 0.26 : 0.23
      );
    }

    // 3. Orchestral War Drums & Percussion Groove
    if (step % 8 === 0) {
      this.triggerKettleDrum(this.musicGain, at, 56, isWorld ? 0.52 : 0.34, 0.52);
    } else if (step % 8 === 3 && isWorld) {
      this.triggerKettleDrum(this.musicGain, at, 66, 0.3, 0.3);
    } else if (step % 8 === 4) {
      this.triggerKettleDrum(this.musicGain, at, 52, isWorld ? 0.44 : 0.26, 0.44);
    } else if (step % 8 === 6 && isWorld) {
      this.triggerKettleDrum(this.musicGain, at, 70, 0.32, 0.26);
    } else if (step === 31 && isWorld) {
      this.triggerKettleDrum(this.musicGain, at, 62, 0.3, 0.22);
      this.triggerKettleDrum(this.musicGain, at + stepDur * 0.5, 74, 0.36, 0.22);
    }

    // Subtle marching rim/shaker pulse in world mode
    if (isWorld && step % 4 === 2) {
      this.triggerFieldSnare(this.musicGain, at, 0.075, 0.065);
    }
  }

  // ============================================================================
  // AMBIENT BIRD FLIGHT SOUND & STATE-GATED ACTIVE LOOPS
  // ============================================================================

  private ensureBirdAmbientTimer(): void {
    const shouldRun = this.unlocked && this.mood === 'world';
    if (!shouldRun) {
      if (this.birdAmbientTimerId !== null) {
        window.clearInterval(this.birdAmbientTimerId);
        this.birdAmbientTimerId = null;
      }
      return;
    }
    if (this.birdAmbientTimerId !== null) return;

    this.birdAmbientTimerId = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (this.mood !== 'world') return;
      this.playBirdFlightAmbient(true);
    }, 14500);
  }

  private ensureLoopSchedulerState(): void {
    const needsLoop = this.activeMarchingCount > 0 || this.activeMiningCount > 0;
    if (!needsLoop) {
      if (this.loopTimerId !== null) {
        window.clearInterval(this.loopTimerId);
        this.loopTimerId = null;
      }
      return;
    }
    if (this.loopTimerId !== null || !this.ctx || !this.unlocked) return;

    this.loopTimerId = window.setInterval(() => {
      if (!this.ctx || !this.sfxGain || this.settings.muted || !this.settings.sfxEnabled || this.settings.sfxVolume <= 0.01) {
        return;
      }
      if (this.ctx.state !== 'running') return;
      const at = this.ctx.currentTime + 0.02;
      const step = this.loopStep;
      this.loopStep = (this.loopStep + 1) % 8;

      if (this.activeMarchingCount > 0) {
        const armyScale = Math.min(1.45, 0.92 + this.activeMarchingCount * 0.16);

        // 1. Heavy left-right war boot stomps on every stride (steps 0, 2, 4, 6)
        if (step % 2 === 0) {
          this.triggerBootStomp(this.sfxGain, at, 0.24 * armyScale, step % 4 === 0 ? 1.0 : 0.9);
          // Staggered second soldier stride for battalion weight
          if (this.activeMarchingCount >= 1) {
            this.triggerBootStomp(this.sfxGain, at + 0.055, 0.14 * armyScale, 0.84);
          }
        }

        // 2. Chainmail & steel plate armor clanks on stride recovery (steps 1, 3, 5, 7)
        if (step % 2 === 1) {
          this.triggerArmorClank(this.sfxGain, at + 0.01, 0.14 * armyScale, step);
        }

        // 3. Resonant war drums & battle snare cadence
        if (step === 0 || step === 4) {
          this.triggerKettleDrum(this.sfxGain, at, step === 0 ? 54 : 60, 0.22 * armyScale, 0.24);
        } else if (step === 6) {
          this.triggerKettleDrum(this.sfxGain, at, 68, 0.16 * armyScale, 0.18);
          this.triggerFieldSnare(this.sfxGain, at + 0.09, 0.11 * armyScale, 0.065);
        } else if (step === 3 || step === 7) {
          this.triggerFieldSnare(this.sfxGain, at, 0.12 * armyScale, 0.07);
        }
      }

      if (this.activeMiningCount > 0) {
        const mVol = Math.min(0.14, 0.08 + this.activeMiningCount * 0.02);
        if (step === 1 || step === 5) {
          this.triggerMetallicClink(this.sfxGain, at, 1960, 2940, mVol, 0.12);
        } else if (step === 6) {
          this.triggerKettleDrum(this.sfxGain, at, 110, mVol * 0.7, 0.09);
        }
      }
    }, 250);
  }

  // ============================================================================
  // REALISTIC WAR-MARCH & MEDIEVAL WEAPON ACOUSTIC PRIMITIVES
  // ============================================================================

  private triggerBootStomp(dest: AudioNode, at: number, gainPeak: number, pitchScale = 1): void {
    if (!this.ctx) return;
    // Heavy leather-and-iron boot sole hitting packed earth
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(102 * pitchScale, at);
    osc.frequency.exponentialRampToValueAtTime(44 * pitchScale, at + 0.075);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(gainPeak, at + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.13);
    osc.connect(g);
    g.connect(dest);
    osc.start(at);
    osc.stop(at + 0.15);

    // Gravel / dirt sole scuff noise
    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(480 * pitchScale, at);
      bp.frequency.exponentialRampToValueAtTime(240, at + 0.085);
      bp.Q.value = 1.3;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, at);
      ng.gain.linearRampToValueAtTime(gainPeak * 0.65, at + 0.01);
      ng.gain.exponentialRampToValueAtTime(0.0001, at + 0.095);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(dest);
      n.start(at);
      n.stop(at + 0.11);
    }
  }

  private triggerArmorClank(dest: AudioNode, at: number, gainPeak: number, seed = 0): void {
    if (!this.ctx) return;
    // Two slightly staggered iron plate & chainmail jingles
    const f1 = 1720 + (seed % 3) * 190;
    const f2 = 2640 + (seed % 4) * 210;
    this.triggerMetallicClink(dest, at, f1, f2, gainPeak * 0.65, 0.09);
    this.triggerMetallicClink(dest, at + 0.042, f1 * 1.18, f2 * 0.92, gainPeak * 0.45, 0.075);
    // Leather/shield strap thud
    if (seed % 4 === 1) {
      this.triggerKettleDrum(dest, at + 0.015, 138, gainPeak * 0.55, 0.08);
    }
  }

  private triggerSwordSlashClash(dest: AudioNode, at: number, gainPeak: number, seed = 0): void {
    if (!this.ctx) return;
    // 1. Air-cutting steel blade whoosh
    if (this.noiseBuffer) {
      const whoosh = this.ctx.createBufferSource();
      whoosh.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(880, at);
      bp.frequency.exponentialRampToValueAtTime(3400, at + 0.07);
      bp.Q.value = 1.8;
      const wg = this.ctx.createGain();
      wg.gain.setValueAtTime(0.0001, at);
      wg.gain.linearRampToValueAtTime(gainPeak * 0.72, at + 0.025);
      wg.gain.exponentialRampToValueAtTime(0.0001, at + 0.095);
      whoosh.connect(bp);
      bp.connect(wg);
      wg.connect(dest);
      whoosh.start(at);
      whoosh.stop(at + 0.11);
    }

    // 2. Sharp modal steel blade-on-blade / armor ring
    const impactAt = at + 0.045;
    const pitchShift = 1 + ((seed % 5) - 2) * 0.04;
    this.triggerMetallicClink(dest, impactAt, 1680 * pitchShift, 2890 * pitchShift, gainPeak * 0.85, 0.21);
    this.triggerMetallicClink(dest, impactAt + 0.015, 3980 * pitchShift, 5120 * pitchShift, gainPeak * 0.35, 0.14);
    // Heavy shield & hilt impact body
    this.triggerKettleDrum(dest, impactAt, 96, gainPeak * 0.65, 0.14);
  }

  private triggerArrowVolley(dest: AudioNode, at: number, gainPeak: number, volleyCount = 2): void {
    if (!this.ctx) return;
    const count = Math.max(1, Math.min(3, volleyCount));
    for (let i = 0; i < count; i++) {
      const t = at + i * 0.095;
      // Bowstring release twang
      const twang = this.ctx.createOscillator();
      const tg = this.ctx.createGain();
      twang.type = 'triangle';
      twang.frequency.setValueAtTime(205 + i * 18, t);
      twang.frequency.exponentialRampToValueAtTime(118, t + 0.065);
      tg.gain.setValueAtTime(0.0001, t);
      tg.gain.linearRampToValueAtTime(gainPeak * 0.42, t + 0.004);
      tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
      twang.connect(tg);
      tg.connect(dest);
      twang.start(t);
      twang.stop(t + 0.09);

      // Whistling arrow flight through air
      if (this.noiseBuffer) {
        const whistle = this.ctx.createBufferSource();
        whistle.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = 5.8;
        bp.frequency.setValueAtTime(2950 - i * 140, t + 0.01);
        bp.frequency.exponentialRampToValueAtTime(1480, t + 0.115);
        const wg = this.ctx.createGain();
        wg.gain.setValueAtTime(0.0001, t + 0.01);
        wg.gain.linearRampToValueAtTime(gainPeak * 0.62, t + 0.045);
        wg.gain.exponentialRampToValueAtTime(0.0001, t + 0.125);
        whistle.connect(bp);
        bp.connect(wg);
        wg.connect(dest);
        whistle.start(t + 0.01);
        whistle.stop(t + 0.14);
      }

      // Crisp fletched arrow stick thud
      const hitAt = t + 0.095;
      this.triggerKettleDrum(dest, hitAt, 155 + i * 14, gainPeak * 0.5, 0.08);
      this.triggerMetallicClink(dest, hitAt, 1880, 2450, gainPeak * 0.22, 0.045);
    }
  }

  private triggerSpearStab(dest: AudioNode, at: number, gainPeak: number, seed = 0): void {
    if (!this.ctx) return;
    // 1. Heavy ashwood shaft thrust cut
    if (this.noiseBuffer) {
      const cut = this.ctx.createBufferSource();
      cut.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(580, at);
      bp.frequency.exponentialRampToValueAtTime(1850, at + 0.055);
      bp.Q.value = 1.5;
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.0001, at);
      cg.gain.linearRampToValueAtTime(gainPeak * 0.65, at + 0.018);
      cg.gain.exponentialRampToValueAtTime(0.0001, at + 0.08);
      cut.connect(bp);
      bp.connect(cg);
      cg.connect(dest);
      cut.start(at);
      cut.stop(at + 0.095);
    }

    // 2. Visceral deep spear-head pierce & heavy thud
    const stabAt = at + 0.04;
    const punch = this.ctx.createOscillator();
    const pg = this.ctx.createGain();
    punch.type = 'sine';
    punch.frequency.setValueAtTime(165 + (seed % 3) * 14, stabAt);
    punch.frequency.exponentialRampToValueAtTime(48, stabAt + 0.11);
    pg.gain.setValueAtTime(0.0001, stabAt);
    pg.gain.linearRampToValueAtTime(gainPeak * 0.92, stabAt + 0.005);
    pg.gain.exponentialRampToValueAtTime(0.0001, stabAt + 0.15);
    punch.connect(pg);
    pg.connect(dest);
    punch.start(stabAt);
    punch.stop(stabAt + 0.17);

    // Flesh/hide tear transient + iron tip ring
    this.triggerFieldSnare(dest, stabAt, gainPeak * 0.52, 0.075);
    this.triggerMetallicClink(dest, stabAt, 1340, 2190, gainPeak * 0.32, 0.095);
  }

  // ============================================================================
  // PUBLIC GAMEPLAY, BUTTON TOUCH, BIRD FLIGHT & MONSTER SOUND EFFECTS
  // ============================================================================

  public playButtonTouch(): void {
    const audio = this.ensureSfxReady();
    if (!audio || !this.canTrigger('ui_click', 55)) return;
    const at = audio.ctx.currentTime;
    const osc = audio.ctx.createOscillator();
    const g = audio.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, at);
    osc.frequency.exponentialRampToValueAtTime(320, at + 0.036);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(0.15, at + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.044);
    osc.connect(g);
    g.connect(audio.sfx);
    osc.start(at);
    osc.stop(at + 0.055);
  }

  public playUiClick(): void {
    this.playButtonTouch();
  }

  public playBirdFlightAmbient(softAmbient = false): void {
    const audio = this.ensureSfxReady();
    if (!audio || !this.canTrigger('bird_flight', softAmbient ? 4000 : 280)) return;
    const at = audio.ctx.currentTime;
    const scale = softAmbient ? 0.55 : 0.9;

    // 3 soft wing-flap air bursts
    if (this.noiseBuffer) {
      [0, 0.17, 0.34].forEach((offset) => {
        if (!this.ctx || !this.noiseBuffer) return;
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(460, at + offset);
        bp.frequency.exponentialRampToValueAtTime(780, at + offset + 0.08);
        bp.Q.value = 1.6;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, at + offset);
        g.gain.linearRampToValueAtTime(0.14 * scale, at + offset + 0.035);
        g.gain.exponentialRampToValueAtTime(0.0001, at + offset + 0.14);
        src.connect(bp);
        bp.connect(g);
        g.connect(audio.sfx);
        src.start(at + offset);
        src.stop(at + offset + 0.16);
      });
    }

    // Soaring mountain eagle / songbird call
    const callOsc = audio.ctx.createOscillator();
    const callGain = audio.ctx.createGain();
    callOsc.type = 'sine';
    const startAt = at + 0.12;
    callOsc.frequency.setValueAtTime(2450, startAt);
    callOsc.frequency.exponentialRampToValueAtTime(3080, startAt + 0.09);
    callOsc.frequency.exponentialRampToValueAtTime(1980, startAt + 0.32);
    callGain.gain.setValueAtTime(0.0001, startAt);
    callGain.gain.linearRampToValueAtTime(0.11 * scale, startAt + 0.03);
    callGain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.34);
    callOsc.connect(callGain);
    callGain.connect(audio.sfx);
    callOsc.start(startAt);
    callOsc.stop(startAt + 0.36);

    // Secondary distant chirp response
    const chirp2 = audio.ctx.createOscillator();
    const g2 = audio.ctx.createGain();
    chirp2.type = 'sine';
    const s2 = at + 0.56;
    chirp2.frequency.setValueAtTime(2720, s2);
    chirp2.frequency.exponentialRampToValueAtTime(2150, s2 + 0.18);
    g2.gain.setValueAtTime(0.0001, s2);
    g2.gain.linearRampToValueAtTime(0.075 * scale, s2 + 0.02);
    g2.gain.exponentialRampToValueAtTime(0.0001, s2 + 0.19);
    chirp2.connect(g2);
    g2.connect(audio.sfx);
    chirp2.start(s2);
    chirp2.stop(s2 + 0.21);
  }

  public playMonsterRoar(subtype?: string, subtle = false, hpRatio = 1): void {
    const audio = this.ensureSfxReady();
    if (!audio || !this.canTrigger(`monster_${subtype || 'any'}`, subtle ? 420 : 220)) return;
    const at = audio.ctx.currentTime;
    const sub = (subtype || '').toLowerCase();
    const pain = 1 - clamp01(hpRatio); // 0 = healthy, 1 = near death agony
    const vol = (subtle ? 0.72 : 1.0) * (1 + pain * 0.28);

    if (sub.includes('rabbit')) {
      this.triggerKettleDrum(audio.sfx, at, 118, 0.22 * vol, 0.11);
      [0.04, 0.15].forEach((off, idx) => {
        const osc = audio.ctx.createOscillator();
        const g = audio.ctx.createGain();
        osc.type = 'sine';
        const peakHz = (2040 + pain * 580) * (idx === 1 ? 1.08 : 1);
        osc.frequency.setValueAtTime(1420 + pain * 260, at + off);
        osc.frequency.exponentialRampToValueAtTime(peakHz, at + off + 0.045);
        osc.frequency.exponentialRampToValueAtTime(1180, at + off + 0.11);
        g.gain.setValueAtTime(0.0001, at + off);
        g.gain.linearRampToValueAtTime(0.15 * vol, at + off + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, at + off + 0.115);
        osc.connect(g);
        g.connect(audio.sfx);
        osc.start(at + off);
        osc.stop(at + off + 0.13);
      });
      return;
    }

    if (sub.includes('wolf')) {
      const howl = audio.ctx.createOscillator();
      const lfo = audio.ctx.createOscillator();
      const lfoGain = audio.ctx.createGain();
      const flt = audio.ctx.createBiquadFilter();
      const g = audio.ctx.createGain();
      howl.type = pain > 0.35 ? 'sawtooth' : 'triangle';
      flt.type = 'lowpass';
      flt.Q.value = 1.8 + pain * 1.4;
      flt.frequency.setValueAtTime(980 + pain * 550, at);
      howl.frequency.setValueAtTime(280 + pain * 90, at);
      howl.frequency.exponentialRampToValueAtTime(490 + pain * 140, at + 0.16);
      howl.frequency.exponentialRampToValueAtTime(205, at + 0.62);
      lfo.frequency.value = 16 + pain * 14;
      lfoGain.gain.value = 10 + pain * 20;
      lfo.connect(lfoGain);
      lfoGain.connect(howl.frequency);

      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(0.25 * vol, at + 0.07);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.64);
      howl.connect(flt);
      flt.connect(g);
      g.connect(audio.sfx);
      howl.start(at);
      lfo.start(at);
      howl.stop(at + 0.66);
      lfo.stop(at + 0.66);
      this.triggerFieldSnare(audio.sfx, at + 0.02, (0.14 + pain * 0.1) * vol, 0.14);
      return;
    }

    if (sub.includes('spider')) {
      [0, 0.06, 0.12, 0.18].forEach((off, i) => {
        this.triggerMetallicClink(
          audio.sfx,
          at + off,
          2150 + i * 190 + pain * 420,
          3200 + pain * 400,
          0.17 * vol,
          0.06
        );
      });
      return;
    }

    if (sub.includes('golem')) {
      this.triggerKettleDrum(audio.sfx, at, 44 + pain * 14, 0.56 * vol, 0.52);
      this.triggerFieldSnare(audio.sfx, at + 0.03, (0.2 + pain * 0.12) * vol, 0.28);
      return;
    }

    // Bear, Yeti, Dragon, or Guardian Boss: escalating wounded agony roar
    const growlA = audio.ctx.createOscillator();
    const growlB = audio.ctx.createOscillator();
    const lfo = audio.ctx.createOscillator();
    const lfoGain = audio.ctx.createGain();
    const flt = audio.ctx.createBiquadFilter();
    const g = audio.ctx.createGain();

    const isBear = sub.includes('bear') || sub.includes('yeti');
    const baseHz = (isBear ? 84 : 112) * (1 + pain * 0.25);

    growlA.type = 'sawtooth';
    growlB.type = 'sawtooth';
    // Sharp pain spike at onset followed by wounded drop
    growlA.frequency.setValueAtTime(baseHz * (1.2 + pain * 0.3), at);
    growlA.frequency.exponentialRampToValueAtTime(baseHz * 0.58, at + 0.6);
    growlB.frequency.setValueAtTime(baseHz * (1.56 + pain * 0.25), at);
    growlB.frequency.exponentialRampToValueAtTime(baseHz * 0.84, at + 0.6);

    lfo.frequency.value = 24 + pain * 12;
    lfoGain.gain.value = 18 + pain * 16;
    lfo.connect(lfoGain);
    lfoGain.connect(growlA.frequency);

    flt.type = 'lowpass';
    flt.Q.value = 2.6 + pain * 1.4;
    flt.frequency.setValueAtTime(260, at);
    flt.frequency.linearRampToValueAtTime((isBear ? 580 : 920) + pain * 460, at + 0.12);
    flt.frequency.exponentialRampToValueAtTime(210, at + 0.62);

    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(0.28 * vol, at + 0.055);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.64);

    growlA.connect(flt);
    growlB.connect(flt);
    flt.connect(g);
    g.connect(audio.sfx);

    growlA.start(at);
    growlB.start(at);
    lfo.start(at);
    growlA.stop(at + 0.66);
    growlB.stop(at + 0.66);
    lfo.stop(at + 0.66);

    if (this.noiseBuffer) {
      const n = audio.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = audio.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime((isBear ? 440 : 720) + pain * 320, at);
      bp.Q.value = 1.4;
      const ng = audio.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, at);
      ng.gain.linearRampToValueAtTime(0.24 * vol, at + 0.06);
      ng.gain.exponentialRampToValueAtTime(0.0001, at + 0.56);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(audio.sfx);
      n.start(at);
      n.stop(at + 0.58);
    }
  }

  public playMonsterDeathCry(subtype?: string): void {
    const audio = this.ensureSfxReady();
    if (!audio || !this.canTrigger('monster_death', 350)) return;
    const at = audio.ctx.currentTime;
    const sub = (subtype || '').toLowerCase();

    this.duckMusic(1300, 0.52);

    if (sub.includes('rabbit')) {
      const osc = audio.ctx.createOscillator();
      const g = audio.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2150, at);
      osc.frequency.exponentialRampToValueAtTime(520, at + 0.52);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(0.22, at + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.55);
      osc.connect(g);
      g.connect(audio.sfx);
      osc.start(at);
      osc.stop(at + 0.58);
      this.triggerKettleDrum(audio.sfx, at + 0.35, 72, 0.32, 0.25);
      return;
    }

    // Long drawn-out collapsing death bellow + heavy body fall thud
    const a = audio.ctx.createOscillator();
    const b = audio.ctx.createOscillator();
    const flt = audio.ctx.createBiquadFilter();
    const g = audio.ctx.createGain();

    const startHz = sub.includes('wolf') ? 380 : sub.includes('bear') || sub.includes('yeti') ? 142 : 168;
    a.type = 'sawtooth';
    b.type = 'sawtooth';
    a.frequency.setValueAtTime(startHz, at);
    a.frequency.exponentialRampToValueAtTime(34, at + 0.92);
    b.frequency.setValueAtTime(startHz * 1.48, at);
    b.frequency.exponentialRampToValueAtTime(48, at + 0.92);

    flt.type = 'lowpass';
    flt.Q.value = 2.4;
    flt.frequency.setValueAtTime(1150, at);
    flt.frequency.exponentialRampToValueAtTime(160, at + 0.92);

    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(0.34, at + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.96);

    a.connect(flt);
    b.connect(flt);
    flt.connect(g);
    g.connect(audio.sfx);
    a.start(at);
    b.start(at);
    a.stop(at + 0.98);
    b.stop(at + 0.98);

    // Body collapse ground impact
    this.triggerKettleDrum(audio.sfx, at + 0.52, 46, 0.52, 0.42);
  }

  public playCombatTickHit(ctxOrStep: CombatTickAudioContext | number, monsterSubtype?: string): void {
    const audio = this.ensureSfxReady();
    if (!audio || !this.canTrigger('combat_tick', 260)) return;
    const at = audio.ctx.currentTime;

    const ctx: CombatTickAudioContext =
      typeof ctxOrStep === 'number'
        ? {
            tickStep: ctxOrStep,
            monsterSubtype,
            hpRatio: Math.max(0.1, 1 - ctxOrStep * 0.1),
            hasInfantry: true,
            hasArcher: true,
            hasCavalry: true,
            isRally: false,
            troopCount: 60,
          }
        : ctxOrStep;

    const {
      tickStep,
      monsterSubtype: sub,
      hpRatio = 0.75,
      hasInfantry = true,
      hasArcher = false,
      hasCavalry = false,
      isRally = false,
      troopCount = 50,
    } = ctx;

    const noneSelected = !hasInfantry && !hasArcher && !hasCavalry;
    const useInf = hasInfantry || noneSelected;
    const useArc = hasArcher || noneSelected;
    const useCav = hasCavalry;
    const groupBoost = isRally || troopCount >= 120 ? 1.15 : 1.0;

    // 1. Infantry sword slash & steel shield clash
    if (useInf) {
      this.triggerSwordSlashClash(audio.sfx, at, 0.28 * groupBoost, tickStep);
    }

    // 2. Archer bowstring release & whistling arrow volley
    if (useArc) {
      const volleyCount = isRally || troopCount >= 100 ? 3 : 2;
      this.triggerArrowVolley(audio.sfx, at + (useInf ? 0.13 : 0.0), 0.25 * groupBoost, volleyCount);
    }

    // 3. Cavalry / Vanguard heavy spear thrust & visceral stab
    if (useCav || tickStep % 2 === 0) {
      this.triggerSpearStab(audio.sfx, at + 0.26, 0.3 * groupBoost, tickStep + 3);
    }

    // 4. Extra staggered melee wave for large group armies & rallies
    if (isRally || troopCount >= 110) {
      this.triggerSwordSlashClash(audio.sfx, at + 0.44, 0.22, tickStep + 7);
      this.triggerSpearStab(audio.sfx, at + 0.56, 0.22, tickStep + 11);
    }

    // 5. Escalating monster pain roars during hits
    if (tickStep === 1 || tickStep === 3 || tickStep === 5 || tickStep === 7 || tickStep === 9) {
      this.playMonsterRoar(sub, true, hpRatio);
    }
  }

  public playMarchDispatch(): void {
    const audio = this.ensureSfxReady();
    if (!audio || !this.canTrigger('march', 180)) return;
    const at = audio.ctx.currentTime;
    this.triggerFieldSnare(audio.sfx, at, 0.22, 0.07);
    this.triggerFieldSnare(audio.sfx, at + 0.08, 0.25, 0.07);
    this.triggerFieldSnare(audio.sfx, at + 0.16, 0.32, 0.11);
    this.triggerKettleDrum(audio.sfx, at + 0.16, 68, 0.42, 0.35);
    this.triggerBrassHorn(audio.sfx, at + 0.05, NOTE.D4, 0.22, 0.28, 1550);
    this.triggerBrassHorn(audio.sfx, at + 0.24, NOTE.A4, 0.42, 0.34, 1750);
  }

  public playRecallHorn(): void {
    const audio = this.ensureSfxReady();
    if (!audio || !this.canTrigger('recall', 220)) return;
    const at = audio.ctx.currentTime;
    this.triggerBrassHorn(audio.sfx, at, NOTE.A4, 0.18, 0.24, 1450);
    this.triggerBrassHorn(audio.sfx, at + 0.16, NOTE.F4, 0.18, 0.24, 1300);
    this.triggerBrassHorn(audio.sfx, at + 0.32, NOTE.D4, 0.35, 0.28, 1150);
  }

  public playAttackDispatch(): void {
    const audio = this.ensureSfxReady();
    if (!audio || !this.canTrigger('attack', 180)) return;
    const at = audio.ctx.currentTime;
    this.triggerMetallicClink(audio.sfx, at, 1650, 2720, 0.26, 0.26);
    this.triggerKettleDrum(audio.sfx, at + 0.06, 56, 0.55, 0.42);
    this.triggerBrassHorn(audio.sfx, at + 0.04, NOTE.D4, 0.2, 0.3, 1700);
    this.triggerBrassHorn(audio.sfx, at + 0.22, NOTE.F4, 0.38, 0.36, 1850);
  }

  public playRallyHorn(): void {
    const audio = this.ensureSfxReady();
    if (!audio || !this.canTrigger('rally', 300)) return;
    const at = audio.ctx.currentTime;
    this.duckMusic(1150, 0.55);
    this.triggerKettleDrum(audio.sfx, at, 52, 0.62, 0.55);
    this.triggerBrassHorn(audio.sfx, at + 0.03, NOTE.A2 * 2, 0.42, 0.36, 1350);
    this.triggerBrassHorn(audio.sfx, at + 0.03, NOTE.E3 * 2, 0.42, 0.22, 1450);
    this.triggerBrassHorn(audio.sfx, at + 0.38, NOTE.D4, 0.78, 0.42, 1800);
    this.triggerBrassHorn(audio.sfx, at + 0.38, NOTE.A3, 0.78, 0.28, 1500);
    this.triggerKettleDrum(audio.sfx, at + 0.38, 60, 0.5, 0.48);
  }

  public playMiningArrival(): void {
    const audio = this.ensureSfxReady();
    if (!audio || !this.canTrigger('mine_arrive', 220)) return;
    const at = audio.ctx.currentTime;
    this.triggerMetallicClink(audio.sfx, at, 1980, 3120, 0.28, 0.2);
    this.triggerKettleDrum(audio.sfx, at + 0.02, 118, 0.24, 0.14);
    this.triggerMetallicClink(audio.sfx, at + 0.17, 2140, 3360, 0.22, 0.18);
  }

  public playCombatOutcome(victory: boolean, delaySec = 0): void {
    const audio = this.ensureSfxReady();
    if (!audio || !this.canTrigger('combat_outcome', 260)) return;
    const at = audio.ctx.currentTime + Math.max(0, delaySec);
    this.triggerFieldSnare(audio.sfx, at, 0.36, 0.14);
    this.triggerMetallicClink(audio.sfx, at, 1320, 2410, 0.32, 0.32);
    this.triggerKettleDrum(audio.sfx, at, 54, 0.6, 0.48);

    if (victory) {
      this.duckMusic(1100, 0.58);
      this.triggerBrassHorn(audio.sfx, at + 0.14, NOTE.D4, 0.18, 0.28, 1650);
      this.triggerBrassHorn(audio.sfx, at + 0.3, NOTE.F4, 0.18, 0.3, 1750);
      this.triggerBrassHorn(audio.sfx, at + 0.46, NOTE.A4, 0.2, 0.34, 1850);
      this.triggerBrassHorn(audio.sfx, at + 0.64, NOTE.D5, 0.58, 0.38, 2100);
      this.triggerKettleDrum(audio.sfx, at + 0.64, 64, 0.55, 0.52);
    } else {
      this.triggerBrassHorn(audio.sfx, at + 0.18, NOTE.A3, 0.28, 0.26, 950);
      this.triggerBrassHorn(audio.sfx, at + 0.42, NOTE.F3, 0.48, 0.28, 780);
    }
  }

  public playPlunderDeposit(): void {
    const audio = this.ensureSfxReady();
    if (!audio || !this.canTrigger('deposit', 240)) return;
    const at = audio.ctx.currentTime;
    const notes = [NOTE.E5, NOTE.G5, NOTE.A5];
    notes.forEach((n, idx) => {
      this.triggerMetallicClink(audio.sfx, at + idx * 0.085, n, n * 1.5, 0.2, 0.22);
    });
  }

  public playScoutFalcon(): void {
    this.playBirdFlightAmbient(false);
  }

  public playBuildQueue(): void {
    const audio = this.ensureSfxReady();
    if (!audio || !this.canTrigger('build_queue', 150)) return;
    const at = audio.ctx.currentTime;
    this.triggerKettleDrum(audio.sfx, at, 145, 0.34, 0.12);
    this.triggerMetallicClink(audio.sfx, at, 880, 1340, 0.16, 0.1);
    this.triggerKettleDrum(audio.sfx, at + 0.16, 152, 0.3, 0.12);
    this.triggerMetallicClink(audio.sfx, at + 0.16, 940, 1460, 0.14, 0.1);
  }

  public playBuildComplete(): void {
    const audio = this.ensureSfxReady();
    if (!audio || !this.canTrigger('build_done', 240)) return;
    const at = audio.ctx.currentTime;
    this.triggerBrassHorn(audio.sfx, at, NOTE.D4, 0.2, 0.22, 1350);
    this.triggerBrassHorn(audio.sfx, at + 0.14, NOTE.A4, 0.42, 0.26, 1650);
    this.triggerMetallicClink(audio.sfx, at + 0.14, NOTE.D5, NOTE.A5, 0.18, 0.32);
  }

  public playMergeOrKeepUpgrade(isKeep = false): void {
    const audio = this.ensureSfxReady();
    if (!audio || !this.canTrigger('upgrade', 200)) return;
    const at = audio.ctx.currentTime;
    if (isKeep) {
      this.duckMusic(1000, 0.6);
      this.triggerKettleDrum(audio.sfx, at, 58, 0.55, 0.45);
      this.triggerBrassHorn(audio.sfx, at, NOTE.D4, 0.22, 0.3, 1700);
      this.triggerBrassHorn(audio.sfx, at + 0.18, NOTE.F4, 0.22, 0.3, 1800);
      this.triggerBrassHorn(audio.sfx, at + 0.36, NOTE.A4, 0.55, 0.35, 1950);
    } else {
      this.triggerMetallicClink(audio.sfx, at, NOTE.D5, NOTE.A5, 0.22, 0.24);
      this.triggerMetallicClink(audio.sfx, at + 0.11, NOTE.E5, NOTE.G5 * 1.5, 0.22, 0.28);
    }
  }

  public playTrainTroops(completed = false): void {
    const audio = this.ensureSfxReady();
    if (!audio || !this.canTrigger('train', 180)) return;
    const at = audio.ctx.currentTime;
    if (completed) {
      this.triggerBrassHorn(audio.sfx, at, NOTE.A4, 0.18, 0.26, 1750);
      this.triggerBrassHorn(audio.sfx, at + 0.15, NOTE.D5, 0.35, 0.3, 1900);
    } else {
      this.triggerFieldSnare(audio.sfx, at, 0.24, 0.08);
      this.triggerKettleDrum(audio.sfx, at + 0.08, 86, 0.32, 0.2);
      this.triggerMetallicClink(audio.sfx, at + 0.02, 1280, 1920, 0.18, 0.15);
    }
  }
}

export const soundEngine = new MedievalSoundEngine();
