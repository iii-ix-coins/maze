# Amber SFX source and runtime metadata

All four original WAV recordings in this directory were supplied by the project owner. They are retained unchanged for future sound-design work.

| Source | Original format | Duration | Runtime file | Runtime behavior |
|---|---|---:|---|---|
| `start.wav` | PCM 24-bit / 96 kHz / mono | 1.507 s | `start.ogg` | One-shot on START |
| `turn-on.wav` | PCM 24-bit / 96 kHz / mono | 37.964 s | `turn-on.ogg` | Crossfaded loop while engine is on |
| `Excavation.wav` | PCM 16-bit / 16 kHz / mono | 13.416 s | `excavation.ogg` | Crossfaded loop only during actual movement |
| `stop.wav` | PCM 24-bit / 96 kHz / mono | 1.507 s | `stop.ogg` | One-shot on STOP |

Runtime OGG Vorbis and MP3 files are mono, 48 kHz. OGG Vorbis is selected when the browser reports support; MP3 is selected for older Safari/iOS and is also the decode fallback. The two loop assets use a 400 ms (`turn-on`) and 320 ms (`Excavation`) equal-power boundary crossfade, plus a short edge fade to suppress loop clicks after OGG encoding. The runtime loop seam was checked after decoding; the sample jump was below 0.001 for both loops.

The Web Audio mix is defined in `src/features/miner/amber-audio-controller.ts`. Initial gain values are intentionally conservative to leave headroom when the engine and movement layers overlap.
