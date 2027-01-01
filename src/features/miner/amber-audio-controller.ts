/**
 * Web Audio controller for the Amber guest Miner.
 *
 * Playback contract:
 * - The world is silent until the user presses START.
 * - START plays once, then the turn-on engine loop begins.
 * - The engine loop remains active during both travel and drilling.
 * - The movement layer is mixed over the engine only while the Miner travels
 *   through an already-cleared tile; it fades out as soon as drilling begins.
 * - STOP fades the loops and plays the shutdown sound once.
 */

export const AMBER_AUDIO_URLS = {
  start: '/audio/amber/start.ogg',
  engine: '/audio/amber/turn-on.ogg',
  movement: '/audio/amber/excavation.ogg',
  stop: '/audio/amber/stop.ogg',
  soil: '/audio/amber/soil.ogg',
  stone: '/audio/amber/stone.ogg',
} as const;

/** MP3 fallback keeps Web Audio decoding available on Safari/iOS versions without OGG Vorbis support. */
export const AMBER_AUDIO_FALLBACK_URLS = {
  start: '/audio/amber/start.mp3',
  engine: '/audio/amber/turn-on.mp3',
  movement: '/audio/amber/excavation.mp3',
  stop: '/audio/amber/stop.mp3',
  soil: '/audio/amber/soil.mp3',
  stone: '/audio/amber/stone.mp3',
} as const;

export type AmberAudioAsset = keyof typeof AMBER_AUDIO_URLS;
type AmberAudioFormat = 'ogg' | 'mp3';

export type AmberDrillMaterial = 'soil' | 'stone';
type DecodedAssets = Record<AmberAudioAsset, AudioBuffer>;
type LoopHandle = { source: AudioBufferSourceNode; gain: GainNode };
type OneShotHandle = { source: AudioBufferSourceNode; gain: GainNode };
type EngineState = 'off' | 'starting' | 'running';

export type AmberAudioControllerOptions = {
  createAudioContext?: () => AudioContext;
  fetchAsset?: (url: string) => Promise<ArrayBuffer>;
  onError?: (error: unknown) => void;
};

/** Mix values are intentionally conservative to preserve headroom when layers overlap. */
export const AMBER_AUDIO_MIX = {
  master: 0.9,
  start: 0.72,
  engine: 0.58,
  movement: 0.22,
  // The supplied soil recording is about 10 dB quieter than stone; bring its in-game level up to a comparable perceived loudness.
  soil: 0.92,
  stone: 0.3,
  stop: 0.82,
  engineFadeInSeconds: 0.32,
  engineFadeOutSeconds: 0.28,
  movementFadeInSeconds: 0.11,
  movementFadeOutSeconds: 0.09,
  drillFadeInSeconds: 0.07,
  drillFadeOutSeconds: 0.12,
  oneShotFadeSeconds: 0.035,
} as const;

export class AmberAudioController {
  private context: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private encodedAssetsPromise: Promise<Record<AmberAudioAsset, ArrayBuffer>> | null = null;
  private encodedAssetsFormat: AmberAudioFormat | null = null;
  private decodedAssetsPromise: Promise<DecodedAssets> | null = null;
  private decodedAssets: DecodedAssets | null = null;
  private engineState: EngineState = 'off';
  private generation = 0;
  private movementRequested = false;
  private drillMaterialRequested: AmberDrillMaterial | null = null;
  private startShot: OneShotHandle | null = null;
  private stopShot: OneShotHandle | null = null;
  private engineLoop: LoopHandle | null = null;
  private movementLoop: LoopHandle | null = null;
  private drillLoop: LoopHandle | null = null;
  private activeDrillMaterial: AmberDrillMaterial | null = null;
  private disposed = false;

  private readonly createAudioContext: () => AudioContext;
  private readonly fetchAsset: (url: string) => Promise<ArrayBuffer>;
  private readonly onError?: (error: unknown) => void;

  constructor(options: AmberAudioControllerOptions = {}) {
    this.createAudioContext = options.createAudioContext ?? (() => {
      const browserWindow = window as Window & { webkitAudioContext?: typeof AudioContext };
      const AudioContextConstructor = window.AudioContext ?? browserWindow.webkitAudioContext;
      if (!AudioContextConstructor) throw new Error('Web Audio API is not supported in this browser.');
      return new AudioContextConstructor();
    });
    this.fetchAsset = options.fetchAsset ?? (async (url) => {
      const response = await fetch(url, { cache: 'force-cache' });
      if (!response.ok) throw new Error(`Unable to load Amber audio asset (${response.status}): ${url}`);
      return response.arrayBuffer();
    });
    this.onError = options.onError;
  }

  /** Fetch the best supported compressed sound files early, without starting playback. */
  preload(): Promise<void> {
    return this.loadEncodedAssets(this.getPreferredAudioFormat()).then(() => undefined);
  }

  /** Called directly from the START button's user gesture. */
  start(): void {
    if (this.disposed || this.engineState === 'starting' || this.engineState === 'running') return;

    let context: AudioContext;
    try {
      context = this.ensureContext();
    } catch (error) {
      this.reportError(error);
      return;
    }

    this.engineState = 'starting';
    this.movementRequested = false;
    this.drillMaterialRequested = null;
    this.activeDrillMaterial = null;
    const generation = ++this.generation;

    this.fadeAndStopOneShot(this.stopShot, AMBER_AUDIO_MIX.oneShotFadeSeconds);
    this.stopShot = null;

    // resume() is invoked synchronously in the click handler to satisfy browser autoplay policies.
    let resumePromise: Promise<void>;
    try {
      resumePromise = context.state === 'suspended' ? context.resume() : Promise.resolve();
    } catch (error) {
      resumePromise = Promise.reject(error);
    }

    void Promise.all([resumePromise, this.loadDecodedAssets(context)])
      .then(([, assets]) => {
        if (!this.isCurrentGeneration(generation, 'starting')) return;
        this.startShot = this.playOneShot(assets.start, AMBER_AUDIO_MIX.start, () => {
          if (!this.isCurrentGeneration(generation, 'starting')) return;
          this.startShot = null;
          this.beginEngineLoop(generation, assets);
        });
        if (!this.startShot) this.beginEngineLoop(generation, assets);
      })
      .catch((error) => {
        if (this.isCurrentGeneration(generation, 'starting')) this.engineState = 'off';
        this.reportError(error);
      });
  }

  /** Stops the Amber engine. The shutdown one-shot plays only if the engine was on. */
  stop(): void {
    if (this.disposed || this.engineState === 'off') return;

    const context = this.context;
    this.engineState = 'off';
    this.movementRequested = false;
    this.drillMaterialRequested = null;
    this.activeDrillMaterial = null;
    const generation = ++this.generation;

    this.fadeAndStopOneShot(this.startShot, AMBER_AUDIO_MIX.oneShotFadeSeconds);
    this.startShot = null;
    this.fadeAndStopLoop(this.movementLoop, AMBER_AUDIO_MIX.movementFadeOutSeconds);
    this.movementLoop = null;
    this.fadeAndStopLoop(this.drillLoop, AMBER_AUDIO_MIX.drillFadeOutSeconds);
    this.drillLoop = null;
    this.fadeAndStopLoop(this.engineLoop, AMBER_AUDIO_MIX.engineFadeOutSeconds);
    this.engineLoop = null;

    if (!context) return;

    let resumePromise: Promise<void>;
    try {
      resumePromise = context.state === 'suspended' ? context.resume() : Promise.resolve();
    } catch (error) {
      resumePromise = Promise.reject(error);
    }

    void Promise.all([resumePromise, this.loadDecodedAssets(context)])
      .then(([, assets]) => {
        if (this.disposed || generation !== this.generation || this.engineState !== 'off') return;
        this.fadeAndStopOneShot(this.stopShot, AMBER_AUDIO_MIX.oneShotFadeSeconds);
        let shutdownShot: OneShotHandle | null = null;
        shutdownShot = this.playOneShot(assets.stop, AMBER_AUDIO_MIX.stop, () => {
          if (this.stopShot === shutdownShot) this.stopShot = null;
        });
        this.stopShot = shutdownShot;
      })
      .catch((error) => this.reportError(error));
  }

  /**
   * Enables/disables the movement layer. The engine idle loop is deliberately
   * untouched, so it remains audible during travel and drilling.
   */
  setMovementActive(active: boolean): void {
    if (this.disposed || this.engineState === 'off') {
      this.movementRequested = false;
      return;
    }

    this.movementRequested = active;
    if (this.engineState !== 'running') return;

    if (active) {
      this.drillMaterialRequested = null;
      this.activeDrillMaterial = null;
      this.endDrillLoop();
      this.beginMovementLoop();
    } else {
      this.endMovementLoop();
    }
  }

  /** Plays the matching material-specific drill loop while a soil/stone tile is being mined. */
  setDrillingMaterial(material: AmberDrillMaterial | null): void {
    if (this.disposed || this.engineState === 'off') {
      this.drillMaterialRequested = null;
      this.activeDrillMaterial = null;
      return;
    }

    this.drillMaterialRequested = material;
    if (material) {
      this.movementRequested = false;
      this.endMovementLoop();
    }
    if (this.engineState !== 'running') {
      // Preserve the currently requested material during the START sound.
      // beginEngineLoop() will start this exact loop once decoding is ready.
      this.activeDrillMaterial = material;
      return;
    }

    if (!material) {
      this.activeDrillMaterial = null;
      this.endDrillLoop();
      return;
    }
    if (this.activeDrillMaterial === material && this.drillLoop) return;

    this.endDrillLoop();
    this.activeDrillMaterial = material;
    this.beginDrillLoop(material);
  }

  /** Abruptly releases all resources when the Miner view unmounts. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.engineState = 'off';
    this.movementRequested = false;
    this.drillMaterialRequested = null;
    this.activeDrillMaterial = null;
    this.generation += 1;

    this.stopImmediately(this.startShot);
    this.stopImmediately(this.stopShot);
    this.stopImmediately(this.movementLoop);
    this.stopImmediately(this.drillLoop);
    this.stopImmediately(this.engineLoop);
    this.startShot = null;
    this.stopShot = null;
    this.movementLoop = null;
    this.drillLoop = null;
    this.engineLoop = null;

    if (this.context && this.context.state !== 'closed') {
      void this.context.close().catch(() => undefined);
    }
    this.context = null;
    this.masterGain = null;
  }

  private ensureContext(): AudioContext {
    if (this.context) return this.context;
    const context = this.createAudioContext();
    const masterGain = context.createGain();
    masterGain.gain.setValueAtTime(AMBER_AUDIO_MIX.master, context.currentTime);
    masterGain.connect(context.destination);
    this.context = context;
    this.masterGain = masterGain;
    return context;
  }

  private getPreferredAudioFormat(): AmberAudioFormat {
    if (typeof document === 'undefined') return 'ogg';
    try {
      const probe = document.createElement('audio');
      return probe.canPlayType('audio/ogg; codecs=\"vorbis\"') ? 'ogg' : 'mp3';
    } catch {
      return 'mp3';
    }
  }

  private loadEncodedAssets(format: AmberAudioFormat): Promise<Record<AmberAudioAsset, ArrayBuffer>> {
    if (this.encodedAssetsPromise && this.encodedAssetsFormat === format) return this.encodedAssetsPromise;

    const urls = format === 'ogg' ? AMBER_AUDIO_URLS : AMBER_AUDIO_FALLBACK_URLS;
    this.encodedAssetsFormat = format;
    this.encodedAssetsPromise = Promise.all(
      (Object.entries(urls) as Array<[AmberAudioAsset, string]>).map(async ([name, url]) => {
        const data = await this.fetchAsset(url);
        return [name, data] as const;
      }),
    ).then((items) => Object.fromEntries(items) as Record<AmberAudioAsset, ArrayBuffer>)
      .catch((error) => {
        if (this.encodedAssetsFormat === format) {
          this.encodedAssetsPromise = null;
          this.encodedAssetsFormat = null;
        }
        throw error;
      });

    return this.encodedAssetsPromise;
  }

  private loadDecodedAssets(context: AudioContext): Promise<DecodedAssets> {
    if (!this.decodedAssetsPromise) {
      const preferredFormat = this.getPreferredAudioFormat();
      const decodeFormat = async (format: AmberAudioFormat): Promise<DecodedAssets> => {
        const encoded = await this.loadEncodedAssets(format);
        const entries = Object.entries(encoded) as Array<[AmberAudioAsset, ArrayBuffer]>;
        const decoded = await Promise.all(entries.map(async ([name, data]) => {
          const buffer = await context.decodeAudioData(data.slice(0));
          return [name, buffer] as const;
        }));
        return Object.fromEntries(decoded) as DecodedAssets;
      };

      this.decodedAssetsPromise = decodeFormat(preferredFormat)
        .catch((primaryError) => {
          if (preferredFormat !== 'ogg') throw primaryError;
          // Some Safari/iOS decoders report OGG support inconsistently. Retry
          // the full sound set as MP3 if any OGG asset cannot be decoded.
          this.encodedAssetsPromise = null;
          this.encodedAssetsFormat = null;
          return decodeFormat('mp3');
        })
        .then((assets) => {
          this.decodedAssets = assets;
          return assets;
        })
        .catch((error) => {
          this.decodedAssetsPromise = null;
          throw error;
        });
    }
    return this.decodedAssetsPromise;
  }

  private beginEngineLoop(generation: number, assets: DecodedAssets): void {
    if (!this.isCurrentGeneration(generation, 'starting')) return;
    this.engineState = 'running';
    this.engineLoop = this.createLoop(assets.engine, AMBER_AUDIO_MIX.engine, AMBER_AUDIO_MIX.engineFadeInSeconds);
    if (this.movementRequested) this.beginMovementLoop();
    if (this.drillMaterialRequested) this.beginDrillLoop(this.drillMaterialRequested);
  }

  private beginMovementLoop(): void {
    if (this.movementLoop || this.engineState !== 'running' || !this.decodedAssets) return;
    this.movementLoop = this.createLoop(
      this.decodedAssets.movement,
      AMBER_AUDIO_MIX.movement,
      AMBER_AUDIO_MIX.movementFadeInSeconds,
    );
  }

  private endMovementLoop(): void {
    if (!this.movementLoop) return;
    this.fadeAndStopLoop(this.movementLoop, AMBER_AUDIO_MIX.movementFadeOutSeconds);
    this.movementLoop = null;
  }

  private beginDrillLoop(material: AmberDrillMaterial): void {
    if (this.drillLoop || this.engineState !== 'running' || !this.decodedAssets) return;
    const loop = this.createLoop(
      this.decodedAssets[material],
      AMBER_AUDIO_MIX[material],
      AMBER_AUDIO_MIX.drillFadeInSeconds,
    );
    if (loop) {
      this.drillLoop = loop;
      this.activeDrillMaterial = material;
      this.drillMaterialRequested = material;
    }
  }

  private endDrillLoop(): void {
    if (!this.drillLoop) return;
    this.fadeAndStopLoop(this.drillLoop, AMBER_AUDIO_MIX.drillFadeOutSeconds);
    this.drillLoop = null;
  }

  private createLoop(buffer: AudioBuffer, volume: number, fadeInSeconds: number): LoopHandle | null {
    const context = this.context;
    const master = this.masterGain;
    if (!context || !master) return null;

    try {
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      source.loop = true;
      gain.gain.setValueAtTime(0, context.currentTime);
      source.connect(gain);
      gain.connect(master);
      source.start();
      this.rampGain(gain.gain, volume, fadeInSeconds);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
      };
      return { source, gain };
    } catch (error) {
      this.reportError(error);
      return null;
    }
  }

  private playOneShot(
    buffer: AudioBuffer,
    volume: number,
    onEnded?: () => void,
  ): OneShotHandle | null {
    const context = this.context;
    const master = this.masterGain;
    if (!context || !master) return null;

    try {
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      gain.gain.setValueAtTime(volume, context.currentTime);
      source.connect(gain);
      gain.connect(master);
      const handle = { source, gain };
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        onEnded?.();
      };
      source.start();
      return handle;
    } catch (error) {
      this.reportError(error);
      return null;
    }
  }

  private rampGain(parameter: AudioParam, target: number, duration: number): void {
    const context = this.context;
    if (!context) return;
    const now = context.currentTime;
    parameter.cancelScheduledValues(now);
    parameter.setValueAtTime(parameter.value, now);
    parameter.linearRampToValueAtTime(target, now + Math.max(0.001, duration));
  }

  private fadeAndStopLoop(handle: LoopHandle | null, duration: number): void {
    if (!handle) return;
    const context = this.context;
    if (!context) {
      this.stopImmediately(handle);
      return;
    }
    this.rampGain(handle.gain.gain, 0, duration);
    try {
      handle.source.stop(context.currentTime + Math.max(0.001, duration) + 0.025);
    } catch {
      // A scheduled or already-ended source cannot be stopped twice.
    }
  }

  private fadeAndStopOneShot(handle: OneShotHandle | null, duration: number): void {
    if (!handle) return;
    const context = this.context;
    if (!context) {
      this.stopImmediately(handle);
      return;
    }
    this.rampGain(handle.gain.gain, 0, duration);
    try {
      handle.source.stop(context.currentTime + Math.max(0.001, duration) + 0.01);
    } catch {
      // A scheduled or already-ended source cannot be stopped twice.
    }
  }

  private stopImmediately(handle: LoopHandle | OneShotHandle | null): void {
    if (!handle) return;
    try {
      handle.source.stop();
    } catch {
      // Ignore sources that already ended or were never started.
    }
    try {
      handle.source.disconnect();
      handle.gain.disconnect();
    } catch {
      // Ignore nodes already disconnected by onended.
    }
  }

  private isCurrentGeneration(generation: number, state: EngineState): boolean {
    return !this.disposed && generation === this.generation && this.engineState === state;
  }

  private reportError(error: unknown): void {
    if (this.onError) this.onError(error);
    else console.warn('[Amber audio]', error);
  }
}
