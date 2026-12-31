import { describe, expect, it } from 'vitest';
import { getGuestMinerLightGeometry } from './guest-miner-lights';

describe('Amber headlight and tail-light geometry', () => {
  it('projects the headlight 4.2 blocks forward and the tail light half a block behind', () => {
    const { headlight, tailLight } = getGuestMinerLightGeometry(100, 100, 'right', 50);
    expect(headlight[2].x).toBeCloseTo(310, 6);
    expect(tailLight[2].x).toBeCloseTo(63, 6);
  });

  it('rotates the light cones correctly for all four directions', () => {
    const right = getGuestMinerLightGeometry(100, 100, 'right', 50);
    const left = getGuestMinerLightGeometry(100, 100, 'left', 50);
    const up = getGuestMinerLightGeometry(100, 100, 'up', 50);
    const down = getGuestMinerLightGeometry(100, 100, 'down', 50);

    expect(right.headlight[2].x).toBeGreaterThan(300);
    expect(left.headlight[2].x).toBeLessThan(-100);
    expect(up.headlight[2].y).toBeLessThan(-100);
    expect(down.headlight[2].y).toBeGreaterThan(300);
  });

  it('keeps both beams wider at their far end to create a broad 2D cone', () => {
    const { headlight, tailLight } = getGuestMinerLightGeometry(0, 0, 'down', 50);
    const headNearWidth = Math.abs(headlight[0].x - headlight[1].x);
    const headFarWidth = Math.abs(headlight[2].x - headlight[3].x);
    const tailNearWidth = Math.abs(tailLight[0].x - tailLight[1].x);
    const tailFarWidth = Math.abs(tailLight[2].x - tailLight[3].x);
    expect(headFarWidth).toBeGreaterThan(headNearWidth);
    expect(tailFarWidth).toBeGreaterThan(tailNearWidth);
  });
});
