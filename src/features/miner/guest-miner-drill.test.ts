import { describe, expect, it } from 'vitest';
import {
  GUEST_DRILL_ACTION_DURATION,
  GUEST_DRILL_MOVE_DURATION,
  getGuestDrillGroundedAnchorY,
  getGuestDrillCeilingAnchoredAnchorY,
  getGuestDrillImpactProgress,
  getGuestDrillSpriteKey,
  getGuestDrillSpriteLayout,
  getGuestDrillSpritePath,
  getGuestDrillScreenPlacement,
  GUEST_DRILL_CHASSIS_TILE_RATIO,
  getGuestDrillStrikeTravel,
  type GuestDrillSpriteKey,
} from './guest-miner-drill';

describe('guest Miner directional 2D drill sprites', () => {
  it('maps all four movement directions to their authored move SVGs', () => {
    for (const direction of ['up', 'left', 'right', 'down'] as const) {
      expect(getGuestDrillSpriteKey(direction, false)).toBe(`move-${direction}`);
      expect(getGuestDrillSpritePath(getGuestDrillSpriteKey(direction, false))).toBe(`/images/miner/move-${direction}.svg`);
    }
  });

  it('maps all four drilling directions to their authored blow SVGs', () => {
    for (const direction of ['up', 'left', 'right', 'down'] as const) {
      expect(getGuestDrillSpriteKey(direction, true)).toBe(`blow-${direction}`);
      expect(getGuestDrillSpritePath(getGuestDrillSpriteKey(direction, true))).toBe(`/images/miner/blow-${direction}.svg`);
    }
  });

  it('keeps the chassis width fixed at 50% of a tile across all eight SVG poses', () => {
    const dimensions: Record<string, [number, number]> = {
      'move-up': [192.693, 236.017],
      'move-down': [192.693, 236.017],
      'move-left': [238.192, 236.017],
      'move-right': [238.192, 236.017],
      'blow-up': [192.693, 268.642],
      'blow-down': [192.693, 268.642],
      'blow-left': [298.596, 236.017],
      'blow-right': [298.591, 236.017],
    };

    for (const [key, [width, height]] of Object.entries(dimensions) as Array<[
      GuestDrillSpriteKey, [number, number]
    ]>) {
      const layout = getGuestDrillSpriteLayout(key, 50, width, height);
      expect(layout.chassisWidth).toBeCloseTo(50 * 0.5, 6);
      expect(layout.floorOffsetY).toBeCloseTo((GUEST_DRILL_CHASSIS_FLOOR_SOURCE_Y - 115.3403) * (25 / 192.693), 6);
      const chassisAnchorY = getGuestDrillGroundedAnchorY(5, 50, layout.floorOffsetY);
      expect(chassisAnchorY + layout.floorOffsetY).toBeCloseTo(300, 6);
      expect(layout.width).toBeGreaterThan(0);
      expect(layout.height).toBeGreaterThan(0);
      expect(layout.anchorX).toBeGreaterThanOrEqual(0);
      expect(layout.anchorY).toBeGreaterThanOrEqual(0);
    }
  });

  it('renders the vector SVG at final stage pixels instead of zooming a world bitmap', () => {
    const layout = getGuestDrillSpriteLayout('move-down', 50, 192.693, 236.017);
    const placement = getGuestDrillScreenPlacement(layout, 250, 300, { x: -120, y: -80, scale: 9 });

    expect(placement.width).toBeCloseTo(layout.width * 9, 6);
    expect(placement.height).toBeCloseTo(layout.height * 9, 6);
    expect(placement.left).toBeCloseTo(-120 + (250 - layout.anchorX) * 9, 6);
    expect(placement.top).toBeCloseTo(-80 + (300 - layout.anchorY) * 9, 6);
    expect(placement.transformOriginX).toBeCloseTo(layout.anchorX * 9, 6);
    expect(placement.transformOriginY).toBeCloseTo(layout.anchorY * 9, 6);
  });

  it('uses a short movement cycle for suspension and track motion', () => {
    expect(GUEST_DRILL_MOVE_DURATION).toBeGreaterThanOrEqual(220);
    expect(GUEST_DRILL_MOVE_DURATION).toBeLessThanOrEqual(300);
  });

  it('eases the drill forward, holds the bite, then retracts', () => {
    expect(getGuestDrillStrikeTravel(0, 50)).toBe(0);
    expect(getGuestDrillStrikeTravel(GUEST_DRILL_ACTION_DURATION * 0.18, 50)).toBeLessThan(0);
    expect(getGuestDrillStrikeTravel(GUEST_DRILL_ACTION_DURATION * 0.60, 50)).toBeCloseTo(7);
    expect(getGuestDrillStrikeTravel(GUEST_DRILL_ACTION_DURATION, 50)).toBe(0);
  });

  it('emits debris only around the impact window', () => {
    expect(getGuestDrillImpactProgress(100)).toBe(0);
    expect(getGuestDrillImpactProgress(340)).toBeGreaterThan(0);
    expect(getGuestDrillImpactProgress(540)).toBe(0);
  });

  it('keeps every drill pose anchored to the floor without a vertical suspension offset', () => {
    expect(GUEST_DRILL_CHASSIS_TILE_RATIO).toBe(0.5);
    for (const direction of ['up', 'left', 'right', 'down'] as const) {
      for (const mode of ['move', 'blow'] as const) {
        const layout = getGuestDrillSpriteLayout(`${mode}-${direction}`, 50, 192.693, 236.017);
        const anchorY = getGuestDrillGroundedAnchorY(5, 50, layout.floorOffsetY);
        expect(anchorY + layout.floorOffsetY).toBeCloseTo(300, 6);
      }
    }
  });

  it('pins the chassis to the top face of the lower block while travelling', () => {
    const layout = getGuestDrillSpriteLayout('move-right', 50, 192.693, 257.1);
    const anchorY = getGuestDrillGroundedAnchorY(7, 50, layout.floorOffsetY);
    expect(anchorY + layout.floorOffsetY).toBeCloseTo(400, 6);
  });

  it('pins the drill SVG top to the underside of an upper block while drilling upward', () => {
    const layout = getGuestDrillSpriteLayout('blow-up', 50, 192.693, 307.1);
    const anchorY = getGuestDrillCeilingAnchoredAnchorY(7, 50, layout.anchorY);
    expect(anchorY - layout.anchorY).toBeCloseTo(350, 6);
  });
});
