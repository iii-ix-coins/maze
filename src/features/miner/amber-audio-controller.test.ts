import { describe, expect, it, vi } from 'vitest';
import {
  AmberAudioController,
  AMBER_AUDIO_FALLBACK_URLS,
  AMBER_AUDIO_MIX,
  AMBER_AUDIO_URLS,
} from './amber-audio-controller';

class FakeAudioParam {
  value = 1;
  ramps: Array<{ value: number; time: number }> = [];
  cancelScheduledValues() {}
  setValueAtTime(value: number) { this.value = value; }
  linearRampToValueAtTime(value: number, time: number) {
    this.value = value;
    this.ramps.push({ value, time });
  }
}

class FakeGain {
  gain = new FakeAudioParam();
  connect() { return this; }
  disconnect() {}
}

class FakeBufferSource {
  buffer: AudioBuffer | null = null;
  loop = false;
  onended: (() => void) | null = null;
  startCalls = 0;
  stopCalls: Array<number | undefined> = [];
  connect() { return this; }
  disconnect() {}
  start() { this.startCalls += 1; }
  stop(when?: number) { this.stopCalls.push(when); }
  finish() { this.onended?.(); }
}

class FakeAudioContext {
  state: AudioContextState = 'suspended';
  currentTime = 10;
  destination = {} as AudioDestinationNode;
  sources: FakeBufferSource[] = [];
  gains: FakeGain[] = [];
  close = vi.fn(async () => { this.state = 'closed'; });
  resume = vi.fn(async () => { this.state = 'running'; });

  createGain() {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain as unknown as GainNode;
  }

  createBufferSource() {
    const source = new FakeBufferSource();
    this.sources.push(source);
    return source as unknown as AudioBufferSourceNode;
  }

  decodeAudioData = vi.fn(async () => ({ duration: 2 } as AudioBuffer));
}

async function flushPromises() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('Amber audio controller', () => {
  it('preloads all six assets without creating a playing context or producing sound', async () => {
    const context = new FakeAudioContext();
    const fetchAsset = vi.fn(async () => new ArrayBuffer(8));
    const controller = new AmberAudioController({
      createAudioContext: () => context as unknown as AudioContext,
      fetchAsset,
    });

    await controller.preload();

    expect(fetchAsset).toHaveBeenCalledTimes(6);
    expect(fetchAsset).toHaveBeenCalledWith(AMBER_AUDIO_URLS.start);
    expect(fetchAsset).toHaveBeenCalledWith(AMBER_AUDIO_URLS.engine);
    expect(fetchAsset).toHaveBeenCalledWith(AMBER_AUDIO_URLS.movement);
    expect(fetchAsset).toHaveBeenCalledWith(AMBER_AUDIO_URLS.stop);
    expect(fetchAsset).toHaveBeenCalledWith(AMBER_AUDIO_URLS.soil);
    expect(fetchAsset).toHaveBeenCalledWith(AMBER_AUDIO_URLS.stone);
    expect(context.sources).toHaveLength(0);
    controller.dispose();
  });


  it('selects MP3 on browsers that report no OGG Vorbis support', async () => {
    vi.stubGlobal('document', {
      createElement: () => ({ canPlayType: () => '' }),
    });
    const context = new FakeAudioContext();
    const fetchAsset = vi.fn(async () => new ArrayBuffer(8));
    const controller = new AmberAudioController({
      createAudioContext: () => context as unknown as AudioContext,
      fetchAsset,
    });

    await controller.preload();

    expect(fetchAsset).toHaveBeenCalledTimes(6);
    expect(fetchAsset).toHaveBeenCalledWith(AMBER_AUDIO_FALLBACK_URLS.start);
    expect(fetchAsset).toHaveBeenCalledWith(AMBER_AUDIO_FALLBACK_URLS.engine);
    expect(fetchAsset).toHaveBeenCalledWith(AMBER_AUDIO_FALLBACK_URLS.movement);
    expect(fetchAsset).toHaveBeenCalledWith(AMBER_AUDIO_FALLBACK_URLS.stop);
    expect(fetchAsset).toHaveBeenCalledWith(AMBER_AUDIO_FALLBACK_URLS.soil);
    expect(fetchAsset).toHaveBeenCalledWith(AMBER_AUDIO_FALLBACK_URLS.stone);
    controller.dispose();
    vi.unstubAllGlobals();
  });

  it('falls back to MP3 if an OGG asset fails Web Audio decoding', async () => {
    const context = new FakeAudioContext();
    let decodeAttempts = 0;
    context.decodeAudioData = vi.fn(async () => {
      decodeAttempts += 1;
      if (decodeAttempts <= 6) throw new Error('simulated OGG decoder limitation');
      return { duration: 2 } as AudioBuffer;
    });
    const fetched: string[] = [];
    const controller = new AmberAudioController({
      createAudioContext: () => context as unknown as AudioContext,
      fetchAsset: async (url) => {
        fetched.push(url);
        return new ArrayBuffer(8);
      },
    });

    controller.start();
    await flushPromises();

    expect(fetched).toContain(AMBER_AUDIO_URLS.start);
    expect(fetched).toContain(AMBER_AUDIO_FALLBACK_URLS.start);
    expect(context.sources).toHaveLength(1);
    expect(context.sources[0].loop).toBe(false);
    controller.dispose();
  });

  it('plays start once, then keeps the engine loop running while movement overlays it', async () => {
    const context = new FakeAudioContext();
    const controller = new AmberAudioController({
      createAudioContext: () => context as unknown as AudioContext,
      fetchAsset: async () => new ArrayBuffer(8),
    });

    controller.start();
    await flushPromises();

    expect(context.resume).toHaveBeenCalledTimes(1);
    expect(context.sources).toHaveLength(1);
    const startSource = context.sources[0];
    expect(startSource.loop).toBe(false);

    startSource.finish();
    expect(context.sources).toHaveLength(2);
    const engineSource = context.sources[1];
    expect(engineSource.loop).toBe(true);

    controller.setMovementActive(true);
    expect(context.sources).toHaveLength(3);
    const movementSource = context.sources[2];
    expect(movementSource.loop).toBe(true);

    controller.setMovementActive(false);
    expect(movementSource.stopCalls.length).toBe(1);
    expect(engineSource.stopCalls).toHaveLength(0);
    expect(AMBER_AUDIO_MIX.movementFadeOutSeconds).toBeGreaterThan(0);

    controller.dispose();
  });

  it('keeps the engine loop during movement and drilling, then plays shutdown on STOP', async () => {
    const context = new FakeAudioContext();
    const controller = new AmberAudioController({
      createAudioContext: () => context as unknown as AudioContext,
      fetchAsset: async () => new ArrayBuffer(8),
    });

    controller.start();
    await flushPromises();
    context.sources[0].finish();

    const engineSource = context.sources[1];
    controller.setMovementActive(true);
    const movementSource = context.sources[2];

    // Digging is represented by dropping only the movement layer.
    controller.setMovementActive(false);
    expect(engineSource.stopCalls).toHaveLength(0);
    expect(movementSource.stopCalls).toHaveLength(1);

    controller.stop();
    await flushPromises();

    expect(engineSource.stopCalls).toHaveLength(1);
    const shutdownSource = context.sources[3];
    expect(shutdownSource.loop).toBe(false);
    expect(shutdownSource.startCalls).toBe(1);
    controller.dispose();
  });


  it('plays distinct soil and stone drill loops over the persistent engine, and stops them independently', async () => {
    const context = new FakeAudioContext();
    const controller = new AmberAudioController({
      createAudioContext: () => context as unknown as AudioContext,
      fetchAsset: async () => new ArrayBuffer(8),
    });

    controller.start();
    await flushPromises();
    context.sources[0].finish();
    const engineSource = context.sources[1];

    controller.setDrillingMaterial('soil');
    expect(context.sources).toHaveLength(3);
    const soilSource = context.sources[2];
    expect(soilSource.loop).toBe(true);
    expect(AMBER_AUDIO_MIX.soil).toBeGreaterThan(0.8);
    expect(context.gains[3].gain.ramps[0]?.value).toBe(AMBER_AUDIO_MIX.soil);
    expect(engineSource.stopCalls).toHaveLength(0);

    // Repeated impacts on the same soil block must not restart the sound.
    controller.setDrillingMaterial('soil');
    expect(context.sources).toHaveLength(3);

    // Changing material fades the soil loop and starts the stone loop.
    controller.setDrillingMaterial('stone');
    expect(soilSource.stopCalls).toHaveLength(1);
    expect(context.sources).toHaveLength(4);
    const stoneSource = context.sources[3];
    expect(stoneSource.loop).toBe(true);
    expect(engineSource.stopCalls).toHaveLength(0);

    // Releasing the drill control stops only the material-specific drill layer.
    controller.setDrillingMaterial(null);
    expect(stoneSource.stopCalls).toHaveLength(1);
    expect(engineSource.stopCalls).toHaveLength(0);

    controller.stop();
    await flushPromises();
    expect(engineSource.stopCalls).toHaveLength(1);
    controller.dispose();
  });

  it('starts the requested soil loop immediately after START finishes, even when drilling began during startup', async () => {
    const context = new FakeAudioContext();
    const controller = new AmberAudioController({
      createAudioContext: () => context as unknown as AudioContext,
      fetchAsset: async () => new ArrayBuffer(8),
    });

    controller.start();
    controller.setDrillingMaterial('soil');
    await flushPromises();
    expect(context.sources).toHaveLength(1);
    context.sources[0].finish();

    expect(context.sources).toHaveLength(3);
    expect(context.sources[1].loop).toBe(true); // engine idle
    expect(context.sources[2].loop).toBe(true); // soil drilling
    controller.setDrillingMaterial(null);
    expect(context.sources[2].stopCalls).toHaveLength(1);
    expect(context.sources[1].stopCalls).toHaveLength(0);
    controller.dispose();
  });

  it('never layers movement audio on top of a material-specific drill loop', async () => {
    const context = new FakeAudioContext();
    const controller = new AmberAudioController({
      createAudioContext: () => context as unknown as AudioContext,
      fetchAsset: async () => new ArrayBuffer(8),
    });

    controller.start();
    await flushPromises();
    context.sources[0].finish();

    controller.setDrillingMaterial('stone');
    const stoneSource = context.sources[2];
    controller.setMovementActive(true);
    expect(stoneSource.stopCalls).toHaveLength(1);
    expect(context.sources[3].loop).toBe(true);
    controller.dispose();
  });

  it('does not replay START or STOP when the same state is requested twice', async () => {
    const context = new FakeAudioContext();
    const controller = new AmberAudioController({
      createAudioContext: () => context as unknown as AudioContext,
      fetchAsset: async () => new ArrayBuffer(8),
    });

    controller.start();
    controller.start();
    await flushPromises();
    expect(context.sources).toHaveLength(1);
    controller.stop();
    controller.stop();
    await flushPromises();
    expect(context.sources).toHaveLength(2);
    controller.dispose();
  });
});
