import React from 'react';
import { useHangarStore } from '@/store/useHangarStore';
import { FrameStructure } from './FrameStructure';
import { TrussSystem } from './TrussSystem';
import { PurlinSystem } from './PurlinSystem';
import { HangarSkin } from './HangarSkin';
import { AnnotationLabels } from './AnnotationLabels';
import { getRoofProfile } from './GeometryHelpers';

export function HangarModel() {
  const { length, baySpacing, type, width, height, ridgeHeight } = useHangarStore();

  const bayCount = Math.max(1, Math.ceil(length / baySpacing));
  const profile = getRoofProfile(type, width, height, ridgeHeight);

  const trusses = [];
  for (let i = 0; i <= bayCount; i++) {
    const zPos = -length / 2 + (i / bayCount) * length;
    const isEnd = i === 0 || i === bayCount;
    trusses.push(
      <TrussSystem key={`truss-${i}`} zPos={zPos} profile={profile}
        scaleZ={1} />
    );
  }

  return (
    <group position={[0, 0, 0]}>
      {/* Base slab */}
      <mesh position={[0, -0.1, 0]} receiveShadow rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[width + 2, length + 2]} />
        <meshStandardMaterial color="#2a2e36" roughness={0.95} />
      </mesh>

      <FrameStructure />
      <group>{trusses}</group>
      <PurlinSystem />
      <HangarSkin />
      <AnnotationLabels />
    </group>
  );
}
