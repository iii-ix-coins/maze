import { describe, expect, it } from 'vitest';
import { getGuestMinerLightGeometry, type GuestMinerLightPose } from './guest-miner-lights';

const TILE = 50;
const SOURCE_WIDTH = 192.693;

function makePose(
  direction: GuestMinerLightPose['direction'],
  spriteKey: GuestMinerLightPose['spriteKey'],
  centerX = 100,
  centerY = 100,
): GuestMinerLightPose {
  return {
    direction,
    spriteKey,
    centerX,
    centerY,
    spriteLayout: {
      anchorX: 96.3465 * (TILE * 0.5 / SOURCE_WIDTH),
      anchorY: 115.3403 * (TILE * 0.5 / SOURCE_WIDTH),
      chassisWidth: TILE * 0.5,
    },
  };
}

describe('Amber sprite-anchored headlight and tail-light geometry', () => {
  it('starts side-view beams exactly at the authored lamp coordinates', () => {
    const pose = makePose('right', 'move-right');
    const geometry = getGuestMinerLightGeometry(pose, TILE);
    const sourceScale = pose.spriteLayout.chassisWidth / SOURCE_WIDTH;

    expect(geometry.headlightBeams).toHaveLength(1);
    expect(geometry.tailLightBeams).toHaveLength(1);
    expect(geometry.headlightBeams[0].origin.x).toBeCloseTo(
      pose.centerX + 201.20 * sourceScale - pose.spriteLayout.anchorX,
      6,
    );
    expect(geometry.headlightBeams[0].origin.y).toBeCloseTo(
      pose.centerY + 145.17 * sourceScale - pose.spriteLayout.anchorY,
      6,
    );
  });

  it('projects every forward beam exactly 4.2 blocks in the facing direction', () => {
    const cases = [
      ['right', 'move-right', 1, 0],
      ['left', 'move-left', -1, 0],
      ['up', 'move-up', 0, -1],
      ['down', 'move-down', 0, 1],
    ] as const;

    for (const [direction, key, dx, dy] of cases) {
      const geometry = getGuestMinerLightGeometry(makePose(direction, key), TILE);
      for (const beam of geometry.headlightBeams) {
        expect(beam.end.x - beam.origin.x).toBeCloseTo(dx * TILE * 4.2, 6);
        expect(beam.end.y - beam.origin.y).toBeCloseTo(dy * TILE * 4.2, 6);
      }
    }
  });

  it('projects rear glow exactly half a block behind the vehicle', () => {
    const cases = [
      ['right', 'move-right', -1, 0],
      ['left', 'move-left', 1, 0],
      ['up', 'move-up', 0, 1],
      ['down', 'move-down', 0, -1],
    ] as const;

    for (const [direction, key, dx, dy] of cases) {
      const geometry = getGuestMinerLightGeometry(makePose(direction, key), TILE);
      for (const beam of geometry.tailLightBeams) {
        expect(beam.end.x - beam.origin.x).toBeCloseTo(dx * TILE * 0.5, 6);
        expect(beam.end.y - beam.origin.y).toBeCloseTo(dy * TILE * 0.5, 6);
      }
    }
  });

  it('uses both front lamps on the front/rear view sprites', () => {
    expect(getGuestMinerLightGeometry(makePose('up', 'move-up'), TILE).headlightBeams).toHaveLength(2);
    expect(getGuestMinerLightGeometry(makePose('down', 'move-down'), TILE).headlightBeams).toHaveLength(2);
    expect(getGuestMinerLightGeometry(makePose('up', 'blow-up'), TILE).headlightBeams).toHaveLength(2);
    expect(getGuestMinerLightGeometry(makePose('down', 'blow-down'), TILE).headlightBeams).toHaveLength(2);
  });

  it('covers all eight movement and drilling sprites', () => {
    const keys: GuestMinerLightPose['spriteKey'][] = [
      'move-up', 'move-right', 'move-down', 'move-left',
      'blow-up', 'blow-right', 'blow-down', 'blow-left',
    ];
    for (const key of keys) {
      const direction = key.slice(key.indexOf('-') + 1) as GuestMinerLightPose['direction'];
      const geometry = getGuestMinerLightGeometry(makePose(direction, key), TILE);
      expect(geometry.headlightBeams.length).toBeGreaterThan(0);
      expect(geometry.tailLightBeams.length).toBeGreaterThan(0);
    }
  });

  it('moves the lamp origins with the exact chassis animation anchor', () => {
    const first = getGuestMinerLightGeometry(makePose('right', 'blow-right', 100, 100), TILE);
    const shifted = getGuestMinerLightGeometry(makePose('right', 'blow-right', 112, 93), TILE);
    expect(shifted.headlightBeams[0].origin.x - first.headlightBeams[0].origin.x).toBeCloseTo(12, 6);
    expect(shifted.headlightBeams[0].origin.y - first.headlightBeams[0].origin.y).toBeCloseTo(-7, 6);
  });

  it('fans the forward cone outward while keeping its source fixed at the lamp', () => {
    const { headlightBeams } = getGuestMinerLightGeometry(makePose('right', 'move-right'), TILE);
    const beam = headlightBeams[0];
    const nearWidth = Math.abs(beam.polygon[0].y - beam.polygon[1].y);
    const farWidth = Math.abs(beam.polygon[2].y - beam.polygon[3].y);
    expect(nearWidth).toBeLessThan(farWidth);
    expect(beam.origin.x).toBeLessThan(beam.end.x);
  });
});
