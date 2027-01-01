import { describe, expect, it } from 'vitest';
import { getGuestMinerLightGeometry, type GuestMinerLightPose } from './guest-miner-lights';
import { GUEST_DRILL_CHASSIS_SOURCE_WIDTH, getGuestDrillSpriteLayout } from './guest-miner-drill';

const TILE = 50;

function makePose(
  direction: GuestMinerLightPose['direction'],
  spriteKey: GuestMinerLightPose['spriteKey'],
  centerX = 100,
  centerY = 100,
): GuestMinerLightPose {
  const dimensions: Record<GuestMinerLightPose['spriteKey'], [number, number]> = {
    'move-up': [192.693, 272.517], 'move-down': [192.693, 272.517],
    'move-left': [275.733, 265.274], 'move-right': [275.733, 265.274],
    'blow-up': [192.693, 340.303], 'blow-down': [192.693, 351.402],
    'blow-left': [325.61, 251.017], 'blow-right': [325.61, 251.017],
  };
  const [naturalWidth, naturalHeight] = dimensions[spriteKey];
  const layout = getGuestDrillSpriteLayout(spriteKey, TILE, naturalWidth, naturalHeight);
  return {
    direction,
    spriteKey,
    centerX,
    centerY,
    spriteLayout: {
      anchorX: layout.anchorX,
      anchorY: layout.anchorY,
      chassisWidth: layout.chassisWidth,
    },
  };
}

describe('Amber sprite-anchored headlight and tail-light geometry', () => {
  it('starts side-view beams exactly at the authored lamp coordinates', () => {
    const pose = makePose('right', 'move-right');
    const geometry = getGuestMinerLightGeometry(pose, TILE);
    const sourceScale = pose.spriteLayout.chassisWidth / GUEST_DRILL_CHASSIS_SOURCE_WIDTH;

    expect(geometry.headlightBeams).toHaveLength(1);
    expect(geometry.tailLightBeams).toHaveLength(1);
    expect(geometry.headlightBeams[0].origin.x).toBeCloseTo(
      pose.centerX + 201.1 * sourceScale - pose.spriteLayout.anchorX,
      6,
    );
    expect(geometry.headlightBeams[0].origin.y).toBeCloseTo(
      pose.centerY + 159.4 * sourceScale - pose.spriteLayout.anchorY,
      6,
    );
  });


  it('uses lamp centers measured from every updated directional SVG', () => {
    const expected: Record<GuestMinerLightPose['spriteKey'], { head: [number, number]; tail: [number, number] }> = {
      'move-right': { head: [201.1, 159.4], tail: [2.6, 159.4] },
      'move-left': { head: [74.4, 159.4], tail: [272.9, 159.4] },
      'blow-right': { head: [201.1, 145.0], tail: [2.6, 145.0] },
      'blow-left': { head: [124.3, 145.0], tail: [322.8, 145.0] },
      'move-up': { head: [32.7, 106.3], tail: [32.7, 166.6] },
      'move-down': { head: [32.9, 166.6], tail: [32.9, 106.3] },
      'blow-up': { head: [32.7, 174.1], tail: [32.7, 234.4] },
      'blow-down': { head: [32.9, 145.1], tail: [32.9, 84.8] },
    };

    for (const [key, points] of Object.entries(expected) as Array<[
      GuestMinerLightPose['spriteKey'], { head: [number, number]; tail: [number, number] }
    ]>) {
      const direction = key.slice(key.indexOf('-') + 1) as GuestMinerLightPose['direction'];
      const geometry = getGuestMinerLightGeometry(makePose(direction, key), TILE);
      const scale = TILE * 0.5 / GUEST_DRILL_CHASSIS_SOURCE_WIDTH;
      expect(geometry.headlightBeams[0].origin.x).toBeCloseTo(
        100 + points.head[0] * scale - makePose(direction, key).spriteLayout.anchorX, 5,
      );
      expect(geometry.headlightBeams[0].origin.y).toBeCloseTo(
        100 + points.head[1] * scale - makePose(direction, key).spriteLayout.anchorY, 5,
      );
      expect(geometry.tailLightBeams[0].origin.x).toBeCloseTo(
        100 + points.tail[0] * scale - makePose(direction, key).spriteLayout.anchorX, 5,
      );
      expect(geometry.tailLightBeams[0].origin.y).toBeCloseTo(
        100 + points.tail[1] * scale - makePose(direction, key).spriteLayout.anchorY, 5,
      );
    }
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
