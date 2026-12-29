export type GuestMinerDepthHeightBand = {
  row: number;
  label: string;
  region: 'sky' | 'depth';
};

/**
 * Builds one label per 50×50 world block. Positive values measure height
 * above the surface; negative values measure depth below it.
 */
export function buildGuestMinerDepthHeightBands(
  rowCount: number,
  skyRowCount = 6,
  metersPerBlock = 50,
): GuestMinerDepthHeightBand[] {
  const safeRows = Math.max(0, Math.floor(Number.isFinite(rowCount) ? rowCount : 0));
  const safeSkyRows = Math.max(0, Math.floor(Number.isFinite(skyRowCount) ? skyRowCount : 0));
  const safeMetersPerBlock = Math.max(1, Math.floor(Number.isFinite(metersPerBlock) ? metersPerBlock : 50));

  return Array.from({ length: safeRows }, (_, row) => {
    if (row < safeSkyRows) {
      return {
        row,
        label: `${(safeSkyRows - row) * safeMetersPerBlock}M`,
        region: 'sky' as const,
      };
    }

    return {
      row,
      label: `-${(row - safeSkyRows + 1) * safeMetersPerBlock}M`,
      region: 'depth' as const,
    };
  });
}


export type GuestMinerDepthHeightBarMetrics = {
  widthPx: number;
  fontSizePx: number;
  inverseCameraScale: number;
  zoomFactor: number;
};

/**
 * Gives the fixed ruler a restrained zoom response. The band layer itself is
 * scaled with the world camera; inverseCameraScale keeps rotated text glyphs
 * isotropic while the font size and rail width change together by zoomFactor.
 */
export function getGuestMinerDepthHeightBarMetrics(
  cameraScale: number,
  viewportWidth: number,
  referenceVisibleColumns = 7,
  tileSize = 50,
): GuestMinerDepthHeightBarMetrics {
  const safeScale = Math.max(0.001, Number.isFinite(cameraScale) ? cameraScale : 1);
  const safeViewportWidth = Math.max(1, Number.isFinite(viewportWidth) ? viewportWidth : 1);
  const safeVisibleColumns = Math.max(1, Number.isFinite(referenceVisibleColumns) ? referenceVisibleColumns : 7);
  const safeTileSize = Math.max(1, Number.isFinite(tileSize) ? tileSize : 50);
  const referenceScale = safeViewportWidth / (safeVisibleColumns * safeTileSize);
  const zoomRatio = safeScale / Math.max(0.001, referenceScale);
  // Subtle 10% response over the complete supported zoom range.
  const zoomFactor = Math.min(1.1, Math.max(0.9, Math.pow(zoomRatio, 0.1)));

  return {
    widthPx: 30 * zoomFactor,
    fontSizePx: 16 * zoomFactor,
    inverseCameraScale: 1 / safeScale,
    zoomFactor,
  };
}
