import { describe, expect, it } from 'vitest';
import { getGuestMinerCameraCenterTarget, getGuestMinerCameraFollowTarget, canGuestMinerMoveUp } from './guest-miner-camera';

describe('guest Miner camera follow and surface return', () => {
  it('moves the camera only when Amber leaves the horizontal dead-zone', () => {
    const camera = { x: 0, y: 0, scale: 4 };
    const viewport = { width: 1200, height: 800 };
    const inside = getGuestMinerCameraFollowTarget({
      camera,
      player: { x: 2.35, y: 5 },
      viewport,
      rulerWidth: 30,
    });
    expect(inside.x).toBe(camera.x);

    const beyondRight = getGuestMinerCameraFollowTarget({
      camera,
      player: { x: 5, y: 5 },
      viewport,
      rulerWidth: 30,
    });
    expect(beyondRight.x).toBeLessThan(camera.x);
  });

  it('follows vertically at every zoom level using world coordinates', () => {
    const viewport = { width: 1200, height: 800 };
    const base = getGuestMinerCameraFollowTarget({
      camera: { x: 0, y: 0, scale: 2 },
      player: { x: 3, y: 20 },
      viewport,
      rulerWidth: 30,
    });
    const zoomed = getGuestMinerCameraFollowTarget({
      camera: { x: 0, y: 0, scale: 6 },
      player: { x: 3, y: 20 },
      viewport,
      rulerWidth: 30,
    });
    expect(base.y).toBeLessThan(0);
    expect(zoomed.y).toBeLessThan(base.y);
  });

  it('keeps Amber inside the camera dead-zone after the follow adjustment', () => {
    const viewport = { width: 1440, height: 900 };
    const rulerWidth = 30;
    for (const scale of [1.5, 3.5, 7.5]) {
      const camera = { x: 0, y: 0, scale };
      const player = { x: 12, y: 18 };
      const followed = getGuestMinerCameraFollowTarget({
        camera,
        player,
        viewport,
        rulerWidth,
      });
      const screenX = (player.x + 0.5) * 50 * scale + followed.x;
      const screenY = (player.y + 1) * 50 * scale - 15.65 * scale + followed.y;
      expect(screenX).toBeGreaterThanOrEqual((viewport.width - rulerWidth) * 0.48 - 0.001);
      expect(screenX).toBeLessThanOrEqual((viewport.width - rulerWidth) * 0.52 + 0.001);
      expect(screenY).toBeGreaterThanOrEqual(viewport.height * 0.48 - 0.001);
      expect(screenY).toBeLessThanOrEqual(viewport.height * 0.52 + 0.001);
    }
  });

  it('centers Amber in the playable viewport when Find Amber is pressed', () => {
    const target = getGuestMinerCameraCenterTarget({
      camera: { x: 0, y: 0, scale: 3 },
      player: { x: 8, y: 14 },
      viewport: { width: 1200, height: 800 },
      rulerWidth: 30,
      tileSize: 50,
    });
    expect((8.5 * 50 * 3) + target.x).toBeCloseTo((1200 - 30) / 2, 6);
    expect((14.5 * 50 * 3) + target.y).toBeCloseTo(800 / 2, 6);
  });

  it('allows returning from the first underground row to the surface, but not into the sky', () => {
    expect(canGuestMinerMoveUp(6, 6)).toBe(true);
    expect(canGuestMinerMoveUp(5, 6)).toBe(false);
    expect(canGuestMinerMoveUp(4, 6)).toBe(false);
    expect(canGuestMinerMoveUp(7, 6)).toBe(true);
  });
});
