import { HangarState } from "@/store/useHangarStore";

export interface SteelElement {
  name: string;
  nameRu: string;
  count: number;
  length: number;
  section: string;
  massPerM: number;
  totalMass: number;
}

export interface CalculationResult {
  areas: {
    floor: number;
    useful: number;
    volume: number;
    roof: number;
    wall: number;
  };
  steel: {
    columns: SteelElement;
    trusses: SteelElement;
    roofPurlins: SteelElement;
    wallPurlins: SteelElement;
    bracing: SteelElement;
    total: number;
    totalTons: number;
  };
  frameCount: number;
  bayCount: number;
}

export function calculateStructure(state: HangarState): CalculationResult {
  const {
    width, length, height, ridgeHeight, type,
    baySpacing, roofPurlins, roofPurlinSpacing,
    wallPurlins, wallPurlinSpacing
  } = state;

  const bayCount = Math.max(1, Math.ceil(length / baySpacing));
  const frameCount = bayCount + 1;

  // --- Areas ---
  const floorArea = width * length;
  const usefulArea = floorArea * 0.95;

  let roofArea = 0;
  let volume = 0;
  let wallArea = 0;

  if (type === 'gable') {
    const slopeLength = Math.sqrt((width / 2) ** 2 + ridgeHeight ** 2);
    roofArea = slopeLength * 2 * length;
    volume = floorArea * height + (floorArea * ridgeHeight) / 2;
    const gableArea = (width * ridgeHeight) / 2;
    wallArea = width * height * 2 + gableArea * 2 + length * height * 2;
  } else if (type === 'lean-to') {
    const slopeLength = Math.sqrt(width ** 2 + ridgeHeight ** 2);
    roofArea = slopeLength * length;
    volume = floorArea * height + (floorArea * ridgeHeight) / 2;
    wallArea = width * height * 2 + width * ridgeHeight + length * height * 2 + length * ridgeHeight;
  } else if (type === 'arch') {
    const arcLength = width + (8 * ridgeHeight ** 2) / (3 * width);
    roofArea = arcLength * length;
    volume = floorArea * height + (2 / 3) * width * ridgeHeight * length;
    wallArea = (width * height * 2) + (4 / 3) * width * ridgeHeight + length * height * 2;
  } else {
    roofArea = floorArea;
    volume = floorArea * height;
    wallArea = width * height * 2 + length * height * 2;
  }

  // --- Steel elements ---

  // Column mass per meter depends on span
  const colMassPerM = width > 24 ? 64 : width > 18 ? 52 : width > 12 ? 40 : 30;
  const colSection = width > 24 ? 'I400' : width > 18 ? 'I350' : width > 12 ? 'I300' : 'I200';
  const colCount = frameCount * 2;
  const colLength = height;
  const colTotalMass = colCount * colLength * colMassPerM;

  // Truss mass per meter of span
  const trussComplexity = state.trussType === 'parallel' ? 1.3 : state.trussType === 'polyhedral' ? 1.1 : 1.0;
  const trussMassPerM = width > 24 ? 35 : width > 18 ? 28 : width > 12 ? 22 : 16;
  const trussTotalMass = frameCount * width * trussMassPerM * trussComplexity;

  // Roof purlins
  const roofPurlinMassPerM = 10;
  const roofPurlinSection = 'C160';
  let roofPurlinCount = 0;
  let roofPurlinLen = 0;
  let roofPurlinTotalMass = 0;
  if (roofPurlins) {
    const halfSpan = type === 'gable' ? Math.sqrt((width / 2) ** 2 + ridgeHeight ** 2) : width;
    const purlinRowsPerSlope = Math.ceil(halfSpan / roofPurlinSpacing) + 1;
    const slopes = type === 'gable' ? 2 : 1;
    roofPurlinCount = purlinRowsPerSlope * slopes;
    roofPurlinLen = length;
    roofPurlinTotalMass = roofPurlinCount * roofPurlinLen * roofPurlinMassPerM;
  }

  // Wall purlins
  const wallPurlinMassPerM = 8;
  const wallPurlinSection = 'C120';
  let wallPurlinCount = 0;
  let wallPurlinLen = 0;
  let wallPurlinTotalMass = 0;
  if (wallPurlins) {
    const rowsPerWall = Math.ceil(height / wallPurlinSpacing);
    wallPurlinCount = rowsPerWall * 4;
    const perimeter = width * 2 + length * 2;
    wallPurlinLen = perimeter / 4;
    wallPurlinTotalMass = rowsPerWall * perimeter * wallPurlinMassPerM;
  }

  // Bracing
  const bracingMassPerM = 6;
  const bracingSection = 'L50x5';
  const bracingBase = (colTotalMass + trussTotalMass) * 0.09;
  const bracingCount = Math.max(2, bayCount);
  const bracingLength = Math.sqrt(height ** 2 + baySpacing ** 2);

  const totalMass = colTotalMass + trussTotalMass + roofPurlinTotalMass + wallPurlinTotalMass + bracingBase;

  return {
    areas: {
      floor: floorArea,
      useful: usefulArea,
      volume,
      roof: roofArea,
      wall: wallArea,
    },
    steel: {
      columns: {
        name: 'Columns',
        nameRu: 'Колонны',
        count: colCount,
        length: colLength,
        section: colSection,
        massPerM: colMassPerM,
        totalMass: colTotalMass,
      },
      trusses: {
        name: 'Trusses',
        nameRu: 'Фермы',
        count: frameCount,
        length: width,
        section: '—',
        massPerM: trussMassPerM,
        totalMass: trussTotalMass,
      },
      roofPurlins: {
        name: 'Roof Purlins',
        nameRu: 'Прогоны кровли',
        count: roofPurlinCount,
        length: roofPurlinLen,
        section: roofPurlinSection,
        massPerM: roofPurlinMassPerM,
        totalMass: roofPurlinTotalMass,
      },
      wallPurlins: {
        name: 'Wall Purlins',
        nameRu: 'Прогоны стен',
        count: wallPurlinCount,
        length: wallPurlinLen,
        section: wallPurlinSection,
        massPerM: wallPurlinMassPerM,
        totalMass: wallPurlinTotalMass,
      },
      bracing: {
        name: 'Bracing',
        nameRu: 'Связи',
        count: bracingCount * 2,
        length: bracingLength,
        section: bracingSection,
        massPerM: bracingMassPerM,
        totalMass: bracingBase,
      },
      total: totalMass,
      totalTons: totalMass / 1000,
    },
    frameCount,
    bayCount,
  };
}
