import React from 'react';
import { Beam } from './GeometryHelpers';
import { useHangarStore } from '@/store/useHangarStore';
import { TrussSystem } from './TrussSystem';

export function FrameStructure() {
  const { width, length, height, ridgeHeight, type, baySpacing, showColumns } = useHangarStore();
  const bayCount = Math.max(1, Math.ceil(length / baySpacing));
  const frames = [];

  const w2 = width / 2;
  const colThickness = 0.3; // 300mm I-beam visual representation

  for (let i = 0; i <= bayCount; i++) {
    const zPos = -length / 2 + (i / bayCount) * length;
    
    if (showColumns) {
      frames.push(<Beam key={`col-l-${i}`} start={[-w2, 0, zPos]} end={[-w2, height, zPos]} thickness={colThickness} color="#444444" />);
      const rHeight = type === 'lean-to' ? height + ridgeHeight : height;
      frames.push(<Beam key={`col-r-${i}`} start={[w2, 0, zPos]} end={[w2, rHeight, zPos]} thickness={colThickness} color="#444444" />);
    }
  }

  return <group>{frames}</group>;
}
