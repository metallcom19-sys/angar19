import React, { useMemo } from 'react';
import { Beam } from './GeometryHelpers';
import { useHangarStore } from '@/store/useHangarStore';
import { getRoofProfile } from './GeometryHelpers';

// Returns the allowed [xMin, xMax] range for a horizontal member at given Y on a gable-end wall.
// Returns null when Y is above the roof structure.
function getGableXRange(
  type: string,
  w2: number,
  height: number,
  ridgeHeight: number,
  y: number
): [number, number] | null {
  if (type === 'gable') {
    if (y <= height) return [-w2, w2];
    const frac = (y - height) / ridgeHeight;
    if (frac >= 1) return null;
    const xHalf = w2 * (1 - frac);
    return [-xHalf, xHalf];
  }
  if (type === 'lean-to') {
    if (y > height + ridgeHeight) return null;
    if (y <= height) return [-w2, w2];
    // Left column is at height h, right at h+rh; slope limits xMin
    const xMin = ((y - height) / ridgeHeight) * (w2 * 2) - w2;
    return [xMin, w2];
  }
  if (type === 'arch') {
    if (y < height) return [-w2, w2];
    const ratio = 1 - (y - height) / (ridgeHeight || 1);
    if (ratio <= 0) return null;
    const xHalf = w2 * Math.sqrt(Math.max(0, ratio));
    return [-xHalf, xHalf];
  }
  // 'straight' — flat roof, only the rectangle
  if (y > height) return null;
  return [-w2, w2];
}

// Returns the roof Y at a given X for the given type (used to clamp roof bracing)
function getRoofYAtX(
  type: string,
  w2: number,
  height: number,
  ridgeHeight: number,
  x: number
): number {
  const xc = Math.max(-w2, Math.min(w2, x));
  if (type === 'gable') {
    const t = Math.abs(xc) / (w2 || 1);
    return height + ridgeHeight * (1 - t);
  }
  if (type === 'lean-to') {
    return height + ((xc + w2) / (w2 * 2)) * ridgeHeight;
  }
  if (type === 'arch') {
    return height + ridgeHeight * (1 - Math.pow(xc / (w2 || 1), 2));
  }
  return height;
}

export function PurlinSystem() {
  const {
    width, length, height, ridgeHeight, type, baySpacing,
    roofPurlins, roofPurlinSpacing, wallPurlins, wallPurlinSpacing,
    showPurlins, showBracing, showRoofBracing,
  } = useHangarStore();

  const bayCount = Math.max(1, Math.ceil(length / baySpacing));
  const l2 = length / 2;
  const w2 = width / 2;

  const roofProfile = useMemo(
    () => getRoofProfile(type, width, height, ridgeHeight),
    [type, width, height, ridgeHeight]
  );

  if (!showPurlins && !showBracing && !showRoofBracing) return null;

  const purlinColor = '#5a7a6a';
  const bracingColor = '#8a6a3a';
  const purlinThickness = 0.08;
  const bracingThickness = 0.05;
  const INSET = purlinThickness / 2; // keep beam fully inside wall face

  const elements: React.ReactElement[] = [];

  // ─── ROOF PURLINS ──────────────────────────────────────────────────────────
  //
  //  Purlins run ALONG the building (Z-axis), lying on the roof slope.
  //  They are evenly distributed from eave to ridge on every slope segment.
  //
  //  Algorithm:
  //  1. Walk every segment of the roof cross-section profile (X-Y plane).
  //  2. Determine how many purlin spacings fit along that segment's slope distance.
  //  3. Place one purlin at each sample point (t = 0, 1/n, 2/n … 1).
  //  4. Skip the first sample (t = 0) on every segment after the first to avoid
  //     duplicating the junction point that was already emitted as the last sample
  //     of the previous segment.
  //
  //  Result: every eave, every ridge, and every intermediate position gets exactly
  //  one evenly-spaced purlin — fully symmetric for gable, correct for all types.
  //
  const PURLIN_LIFT = purlinThickness * 0.5 + 0.06; // sit above truss top chord

  // ── Ridge / peak gap ───────────────────────────────────────────────────────
  //  At any roof PEAK (ridge of a gable, apex of an arch) we place TWO purlins,
  //  one on each slope, each offset RIDGE_GAP metres from the peak centerline.
  //  This matches the real construction detail: two C/Z-section purlins sit on
  //  opposite slopes and serve as the fixing substrate for the two cladding sheets.
  //
  //  For non-peak endpoints (eave, high eave of lean-to) a single purlin lands
  //  exactly on the profile point as before.
  const RIDGE_GAP = 0.12; // 120 mm from peak axis — each slope gets its own purlin

  // Detect which profile points are interior peaks (both neighbours are lower).
  // Edge points (first/last) are never peaks.
  const isProfilePeak = (j: number): boolean => {
    if (j <= 0 || j >= roofProfile.length - 1) return false;
    return (
      roofProfile[j][1] > roofProfile[j - 1][1] &&
      roofProfile[j][1] > roofProfile[j + 1][1]
    );
  };

  if (showPurlins && roofPurlins) {
    for (let seg = 0; seg < roofProfile.length - 1; seg++) {
      const p1 = roofProfile[seg];
      const p2 = roofProfile[seg + 1];
      const segDx = p2[0] - p1[0];
      const segDy = p2[1] - p1[1];
      const segDist = Math.hypot(segDx, segDy);
      if (segDist < 0.01) continue;

      const p1IsPeak = isProfilePeak(seg);       // start of this segment is a peak
      const p2IsPeak = isProfilePeak(seg + 1);   // end of this segment is a peak

      // Effective t-range for purlin distribution on this segment.
      // At a peak endpoint we stop RIDGE_GAP short of the peak axis — the near-peak
      // purlin lands there; the matching purlin on the adjacent slope starts there.
      const tStart = p1IsPeak ? RIDGE_GAP / segDist : 0;
      const tEnd   = p2IsPeak ? 1 - RIDGE_GAP / segDist : 1;

      const effectiveDist = (tEnd - tStart) * segDist;
      const nSpans = Math.max(1, Math.round(effectiveDist / roofPurlinSpacing));

      // Include the start sample (i = 0) when:
      //   • it is the very first segment of the profile (eave), OR
      //   • the start is a peak offset point (not shared with the previous segment's end).
      // Skip it for ordinary continuations to avoid duplicating junction purlins.
      const iStart = seg === 0 || p1IsPeak ? 0 : 1;

      for (let i = iStart; i <= nSpans; i++) {
        const t = tStart + (i / nSpans) * (tEnd - tStart);
        const px = p1[0] + t * segDx;
        const py = p1[1] + t * segDy + PURLIN_LIFT;
        const pxClamped = Math.max(-w2 + INSET, Math.min(w2 - INSET, px));

        elements.push(
          <Beam
            key={`rpurlin-${seg}-${i}`}
            start={[pxClamped, py, -l2 + INSET]}
            end={[pxClamped, py, l2 - INSET]}
            thickness={purlinThickness}
            color={purlinColor}
          />
        );
      }
    }
  }

  // ─── SIDE WALL PURLINS (left x=-w2, right x=+w2, run along Z) ────────────
  if (showPurlins && wallPurlins) {
    const sideRows = Math.max(1, Math.ceil(height / wallPurlinSpacing));

    for (let r = 1; r <= sideRows; r++) {
      const y = (r / (sideRows + 1)) * height;
      if (y >= height) continue; // never above eave

      elements.push(
        <Beam
          key={`wpurlin-l-${r}`}
          start={[-w2 + INSET, y, -l2 + INSET]}
          end={[-w2 + INSET, y, l2 - INSET]}
          thickness={purlinThickness}
          color={purlinColor}
        />
      );
      elements.push(
        <Beam
          key={`wpurlin-r-${r}`}
          start={[w2 - INSET, y, -l2 + INSET]}
          end={[w2 - INSET, y, l2 - INSET]}
          thickness={purlinThickness}
          color={purlinColor}
        />
      );
    }
  }

  // ─── GABLE END PURLINS (front z=+l2, back z=-l2, run along X) ────────────
  // IMPORTANT: Only span the WALL portion (y ≤ height). Above the eave line
  // the gable is part of the truss/frame structure — no horizontal purlins there.
  if (showPurlins && wallPurlins) {
    const gableRows = Math.max(1, Math.ceil(height / wallPurlinSpacing));

    for (const zFace of [-l2 + INSET, l2 - INSET]) {
      for (let r = 1; r <= gableRows; r++) {
        // Distribute within [0, height] — never above eave line
        const y = (r / (gableRows + 1)) * height;
        if (y >= height) continue;

        // Full-width horizontal purlin along the gable wall
        const xStart = -w2 + INSET;
        const xEnd = w2 - INSET;

        elements.push(
          <Beam
            key={`gpurlin-${zFace > 0 ? 'f' : 'b'}-${r}`}
            start={[xStart, y, zFace]}
            end={[xEnd, y, zFace]}
            thickness={purlinThickness}
            color={purlinColor}
          />
        );
      }
    }
  }

  // ─── DIAGONAL X-BRACING (side walls, first & last bays) ──────────────────
  if (showBracing) {
    const bracingBays = bayCount > 1 ? [0, bayCount - 1] : [0];

    bracingBays.forEach((bay) => {
      const z1 = -l2 + (bay / bayCount) * length + INSET;
      const z2 = -l2 + ((bay + 1) / bayCount) * length - INSET;

      // Vertical bounds: from just above ground to eave height (wall face)
      const yBot = 0.05;
      const yTop = height;

      elements.push(
        <Beam key={`brace-l1-${bay}`}
          start={[-w2 + INSET, yBot, z1]} end={[-w2 + INSET, yTop, z2]}
          thickness={bracingThickness} color={bracingColor} />
      );
      elements.push(
        <Beam key={`brace-l2-${bay}`}
          start={[-w2 + INSET, yTop, z1]} end={[-w2 + INSET, yBot, z2]}
          thickness={bracingThickness} color={bracingColor} />
      );
      elements.push(
        <Beam key={`brace-r1-${bay}`}
          start={[w2 - INSET, yBot, z1]} end={[w2 - INSET, yTop, z2]}
          thickness={bracingThickness} color={bracingColor} />
      );
      elements.push(
        <Beam key={`brace-r2-${bay}`}
          start={[w2 - INSET, yTop, z1]} end={[w2 - INSET, yBot, z2]}
          thickness={bracingThickness} color={bracingColor} />
      );
    });

  }

  // ─── ROOF BRACING (disabled by default; only when explicitly enabled) ──────
  if (showRoofBracing) {
    const roofBracingBays = bayCount > 1 ? [0, bayCount - 1] : [0];

    roofBracingBays.forEach((bay) => {
      const z1 = -l2 + (bay / bayCount) * length + INSET;
      const z2 = -l2 + ((bay + 1) / bayCount) * length - INSET;

      // Diagonal cross along slope from eave to ridge
      if (type === 'gable' || type === 'lean-to') {
        const xL = -w2 + INSET;
        const xR = type === 'gable' ? 0 : w2 - INSET;
        const yL = getRoofYAtX(type, w2, height, ridgeHeight, xL);
        const yR = getRoofYAtX(type, w2, height, ridgeHeight, xR);

        elements.push(
          <Beam key={`rdiag-l-${bay}-1`}
            start={[xL, yL, z1]} end={[xR, yR, z2]}
            thickness={bracingThickness} color={bracingColor} />
        );
        elements.push(
          <Beam key={`rdiag-l-${bay}-2`}
            start={[xL, yL, z2]} end={[xR, yR, z1]}
            thickness={bracingThickness} color={bracingColor} />
        );

        if (type === 'gable') {
          const xL2 = 0;
          const xR2 = w2 - INSET;
          const yL2 = getRoofYAtX(type, w2, height, ridgeHeight, xL2);
          const yR2 = getRoofYAtX(type, w2, height, ridgeHeight, xR2);
          elements.push(
            <Beam key={`rdiag-r-${bay}-1`}
              start={[xL2, yL2, z1]} end={[xR2, yR2, z2]}
              thickness={bracingThickness} color={bracingColor} />
          );
          elements.push(
            <Beam key={`rdiag-r-${bay}-2`}
              start={[xL2, yL2, z2]} end={[xR2, yR2, z1]}
              thickness={bracingThickness} color={bracingColor} />
          );
        }
      }
    });
  }

  return <group>{elements}</group>;
}
