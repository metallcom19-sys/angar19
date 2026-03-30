import React from 'react';
import { Beam } from './GeometryHelpers';
import { useHangarStore } from '@/store/useHangarStore';

interface TrussSystemProps {
  zPos: number;
  profile: [number, number][];
  zMin?: number;
  zMax?: number;
  scaleZ?: number;
}

export function TrussSystem({ zPos, profile, zMin, zMax, scaleZ }: TrussSystemProps) {
  const {
    topChordThickness, bottomChordThickness, infillThickness,
    infillType, showTrusses, highlightTrusses, type,
    trussType, ridgeHeight,
    trussSegments, trussCenterStyle, trussCenterGap,
    rhombusSegments, rhombusCenterStyle, rhombusCenterGap,
  } = useHangarStore();

  if (!showTrusses || profile.length < 2) return null;

  const topChordColor    = highlightTrusses ? '#c0d0e0' : '#555566';
  const bottomChordColor = highlightTrusses ? '#b0c8e0' : '#505062';
  const infillColor      = highlightTrusses ? '#8aa4b8' : '#3a3a4a';

  const topThick = highlightTrusses ? topChordThickness * 1.3 : topChordThickness;
  const botThick = highlightTrusses ? bottomChordThickness * 1.2 : bottomChordThickness;
  const infThick = highlightTrusses ? infillThickness * 1.1 : infillThickness;

  const beams: React.ReactNode[] = [];

  const startX = profile[0][0];
  const startY = profile[0][1];
  const endX   = profile[profile.length - 1][0];
  const endY   = profile[profile.length - 1][1];
  const span   = endX - startX;

  const botChordY = type === 'lean-to' ? Math.min(startY, endY) : startY;

  // ── Parallel-chord geometry ───────────────────────────────────────────────
  // Height = span × 10 %, clamped 0.8–2.0 m (realistic industrial proportion).
  // Top chord sits AT the eave (botChordY); bottom chord HANGS DOWN by that height.
  const isParallel = trussType === 'parallel';
  const parallelTrussHeight = Math.max(0.8, Math.min(span * 0.10, 2.0));
  // For parallel: top = eave level, bottom = eave − trussHeight.
  // For others:   top = follows profile,  bottom = botChordY.
  const infillTopY = botChordY;                                      // top chord Y (parallel uses eave)
  const infillBotY = isParallel ? botChordY - parallelTrussHeight : botChordY;

  // ── Bottom chord ──────────────────────────────────────────────────────────
  beams.push(
    <Beam key="bottom"
      start={[startX, infillBotY, zPos]}
      end={[endX,   infillBotY, zPos]}
      thickness={botThick} color={bottomChordColor} zMin={zMin} zMax={zMax} />,
  );

  // ── Top chord ─────────────────────────────────────────────────────────────
  // Parallel-chord: horizontal at eave level.
  // All other types: follow the roof profile.
  if (isParallel) {
    beams.push(
      <Beam key="top-parallel"
        start={[startX, infillTopY, zPos]}
        end={[endX,   infillTopY, zPos]}
        thickness={topThick} color={topChordColor} zMin={zMin} zMax={zMax} />,
    );
  } else {
    for (let i = 0; i < profile.length - 1; i++) {
      beams.push(
        <Beam key={`top-${i}`}
          start={[profile[i][0], profile[i][1], zPos]}
          end={[profile[i + 1][0], profile[i + 1][1], zPos]}
          thickness={topThick} color={topChordColor} zMin={zMin} zMax={zMax} />,
      );
    }
  }

  // ── Infill ────────────────────────────────────────────────────────────────
  // Gable half-truss logic only applies when top chord follows the V-profile.
  // For parallel-chord trusses use simple Warren (diagonals only).
  const useGableHalf = type === 'gable' && !isParallel;
  // Parallel chord: 6–10 segments (one per ~span/8); others: denser.
  const segments = useGableHalf
    ? Math.max(4, trussSegments * 2)
    : isParallel
      ? Math.max(6, Math.min(10, Math.round(span / 2.5)))
      : Math.max(4, Math.ceil(span / 1.5));
  const halfSeg  = Math.round(segments / 2);

  // Bottom panel points — parallel chord hangs at infillBotY, others at botChordY
  const bottomPts: [number, number][] = [];
  for (let i = 0; i <= segments; i++) {
    bottomPts.push([startX + (i / segments) * span, infillBotY]);
  }

  // Top panel points: flat for parallel-chord; interpolated along profile otherwise.
  const getTopY = (x: number): number => {
    if (isParallel) return infillTopY;
    for (let i = 0; i < profile.length - 1; i++) {
      const x0 = profile[i][0], x1 = profile[i + 1][0];
      if (x >= x0 - 0.001 && x <= x1 + 0.001) {
        const t = (x - x0) / (x1 - x0);
        return profile[i][1] + t * (profile[i + 1][1] - profile[i][1]);
      }
    }
    return startY;
  };
  const topPts: [number, number][] = bottomPts.map(([bx]) => [bx, getTopY(bx)]);

  if (infillType === 'triangle') {
    if (useGableHalf) {
      // ── Gable: two explicit half-trusses joined at the ridge ───────────
      // Each half has trussSegments panels. The centre style controls whether
      // there is one king-post or two queen-posts with a small gap.
      const midX   = (startX + endX) / 2;
      const halfPanels = Math.max(2, trussSegments);
      const isDouble   = trussCenterStyle === 'double';
      // half-gap in metres (only relevant for double mode)
      const halfGap    = isDouble ? Math.max(0.05, trussCenterGap) / 2 : 0;

      // Returns (bottom x, bottom y, top x, top y) for node i of the left half
      const leftNodeX = (i: number) =>
        startX + (i / halfPanels) * (midX - halfGap - startX);

      // ── Left half ──────────────────────────────────────────────────────
      for (let i = 0; i < halfPanels; i++) {
        const xA = leftNodeX(i),   yTA = getTopY(xA);
        const xB = leftNodeX(i+1), yTB = getTopY(xB);
        // diagonal
        if (i % 2 === 0) {
          beams.push(<Beam key={`ld-${i}`}
            start={[xA, botChordY, zPos]} end={[xB, yTB, zPos]}
            thickness={infThick} color={infillColor} zMin={zMin} zMax={zMax} />);
        } else {
          beams.push(<Beam key={`ld-${i}`}
            start={[xA, yTA, zPos]} end={[xB, botChordY, zPos]}
            thickness={infThick} color={infillColor} zMin={zMin} zMax={zMax} />);
        }
        // inner verticals (skip eave node 0; last node is centre post — drawn separately)
        if (i > 0) {
          beams.push(<Beam key={`lv-${i}`}
            start={[xA, botChordY, zPos]} end={[xA, yTA, zPos]}
            thickness={infThick * 0.8} color={infillColor} zMin={zMin} zMax={zMax} />);
        }
      }

      // ── Right half (mirror) ────────────────────────────────────────────
      for (let i = 0; i < halfPanels; i++) {
        // mirror: right half node i = endX - (leftNodeX(i) - startX)
        const xA = endX - (leftNodeX(i)   - startX), yTA = getTopY(xA);
        const xB = endX - (leftNodeX(i+1) - startX), yTB = getTopY(xB);
        // diagonal (direction mirrors left — swap A/B)
        if (i % 2 === 0) {
          beams.push(<Beam key={`rd-${i}`}
            start={[xB, botChordY, zPos]} end={[xA, yTA, zPos]}
            thickness={infThick} color={infillColor} zMin={zMin} zMax={zMax} />);
        } else {
          beams.push(<Beam key={`rd-${i}`}
            start={[xB, yTB, zPos]} end={[xA, botChordY, zPos]}
            thickness={infThick} color={infillColor} zMin={zMin} zMax={zMax} />);
        }
        if (i > 0) {
          beams.push(<Beam key={`rv-${i}`}
            start={[xA, botChordY, zPos]} end={[xA, yTA, zPos]}
            thickness={infThick * 0.8} color={infillColor} zMin={zMin} zMax={zMax} />);
        }
      }

      // ── Centre post(s) ─────────────────────────────────────────────────
      if (isDouble) {
        const xL = midX - halfGap, xR = midX + halfGap;
        beams.push(<Beam key="cp-l"
          start={[xL, botChordY, zPos]} end={[xL, getTopY(xL), zPos]}
          thickness={infThick} color={infillColor} zMin={zMin} zMax={zMax} />);
        beams.push(<Beam key="cp-r"
          start={[xR, botChordY, zPos]} end={[xR, getTopY(xR), zPos]}
          thickness={infThick} color={infillColor} zMin={zMin} zMax={zMax} />);
      } else {
        beams.push(<Beam key="cp"
          start={[midX, botChordY, zPos]} end={[midX, getTopY(midX), zPos]}
          thickness={infThick} color={infillColor} zMin={zMin} zMax={zMax} />);
      }

    } else {
      // ── Non-gable / parallel-chord triangular infill ───────────────────
      // Warren truss: alternating diagonals only — no inner verticals.
      // End posts (eave verticals) always drawn for structural realism.
      beams.push(
        <Beam key="vert-start"
          start={[bottomPts[0][0], bottomPts[0][1], zPos]}
          end={[topPts[0][0],    topPts[0][1],    zPos]}
          thickness={infThick} color={infillColor} zMin={zMin} zMax={zMax} />,
        <Beam key="vert-end"
          start={[bottomPts[segments][0], bottomPts[segments][1], zPos]}
          end={[topPts[segments][0],      topPts[segments][1],    zPos]}
          thickness={infThick} color={infillColor} zMin={zMin} zMax={zMax} />,
      );
      for (let i = 0; i < segments; i++) {
        if (i % 2 === 0) {
          beams.push(
            <Beam key={`diag-${i}`}
              start={[bottomPts[i][0],     bottomPts[i][1],     zPos]}
              end={[topPts[i + 1][0],      topPts[i + 1][1],    zPos]}
              thickness={infThick} color={infillColor} zMin={zMin} zMax={zMax} />,
          );
        } else {
          beams.push(
            <Beam key={`diag-${i}`}
              start={[topPts[i][0],        topPts[i][1],        zPos]}
              end={[bottomPts[i + 1][0],   bottomPts[i + 1][1], zPos]}
              thickness={infThick} color={infillColor} zMin={zMin} zMax={zMax} />,
          );
        }
      }
    }
  } else if (infillType === 'rhombus') {
    if (useGableHalf) {
      // ── Gable: two explicit half-trusses (rhombus) ───────────────────────
      const midX      = (startX + endX) / 2;
      const halfPanels = Math.max(2, rhombusSegments);
      const isDouble  = rhombusCenterStyle === 'double';
      const halfGap   = isDouble ? Math.max(0.05, rhombusCenterGap) / 2 : 0;

      const leftNodeX = (i: number) =>
        startX + (i / halfPanels) * (midX - halfGap - startX);

      // Left half
      for (let i = 0; i < halfPanels; i++) {
        const xA = leftNodeX(i), xB = leftNodeX(i + 1);
        const mx = (xA + xB) / 2;
        const my = getTopY(mx);
        beams.push(<Beam key={`lrh1-${i}`}
          start={[xA, botChordY, zPos]} end={[mx, my, zPos]}
          thickness={infThick} color={infillColor} zMin={zMin} zMax={zMax} />);
        beams.push(<Beam key={`lrh2-${i}`}
          start={[xB, botChordY, zPos]} end={[mx, my, zPos]}
          thickness={infThick} color={infillColor} zMin={zMin} zMax={zMax} />);
      }

      // Right half (mirror)
      for (let i = 0; i < halfPanels; i++) {
        const xA = endX - (leftNodeX(i)   - startX);
        const xB = endX - (leftNodeX(i+1) - startX);
        const mx = (xA + xB) / 2;
        const my = getTopY(mx);
        beams.push(<Beam key={`rrh1-${i}`}
          start={[xA, botChordY, zPos]} end={[mx, my, zPos]}
          thickness={infThick} color={infillColor} zMin={zMin} zMax={zMax} />);
        beams.push(<Beam key={`rrh2-${i}`}
          start={[xB, botChordY, zPos]} end={[mx, my, zPos]}
          thickness={infThick} color={infillColor} zMin={zMin} zMax={zMax} />);
      }

      // Centre post(s)
      if (isDouble) {
        const xL = midX - halfGap, xR = midX + halfGap;
        beams.push(<Beam key="rcp-l"
          start={[xL, botChordY, zPos]} end={[xL, getTopY(xL), zPos]}
          thickness={infThick} color={infillColor} zMin={zMin} zMax={zMax} />);
        beams.push(<Beam key="rcp-r"
          start={[xR, botChordY, zPos]} end={[xR, getTopY(xR), zPos]}
          thickness={infThick} color={infillColor} zMin={zMin} zMax={zMax} />);
      } else {
        beams.push(<Beam key="rcp"
          start={[midX, botChordY, zPos]} end={[midX, getTopY(midX), zPos]}
          thickness={infThick} color={infillColor} zMin={zMin} zMax={zMax} />);
      }

    } else {
      // Non-gable rhombus (original)
      for (let i = 0; i < segments; i++) {
        const topMidX = (topPts[i][0] + topPts[i + 1][0]) / 2;
        const topMidY = (topPts[i][1] + topPts[i + 1][1]) / 2;
        beams.push(<Beam key={`d1-${i}`}
          start={[bottomPts[i][0], bottomPts[i][1], zPos]}
          end={[topMidX, topMidY, zPos]}
          thickness={infThick} color={infillColor} zMin={zMin} zMax={zMax} />);
        beams.push(<Beam key={`d2-${i}`}
          start={[bottomPts[i + 1][0], bottomPts[i + 1][1], zPos]}
          end={[topMidX, topMidY, zPos]}
          thickness={infThick} color={infillColor} zMin={zMin} zMax={zMax} />);
      }
    }
  } else {
    // cross
    for (let i = 0; i < segments; i++) {
      beams.push(
        <Beam key={`x1-${i}`}
          start={[bottomPts[i][0], bottomPts[i][1], zPos]}
          end={[topPts[i + 1][0], topPts[i + 1][1], zPos]}
          thickness={infThick} color={infillColor} zMin={zMin} zMax={zMax} />,
      );
      beams.push(
        <Beam key={`x2-${i}`}
          start={[topPts[i][0], topPts[i][1], zPos]}
          end={[bottomPts[i + 1][0], bottomPts[i + 1][1], zPos]}
          thickness={infThick} color={infillColor} zMin={zMin} zMax={zMax} />,
      );
    }
  }

  return <group scale={[1, 1, scaleZ ?? 1]}>{beams}</group>;
}
