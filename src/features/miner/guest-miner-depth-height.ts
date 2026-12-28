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
