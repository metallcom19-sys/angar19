import * as THREE from 'three';
import React, { useMemo } from 'react';

export function Beam({ start, end, thickness, material, color, zMin, zMax }: {
  start: [number, number, number],
  end: [number, number, number],
  thickness: number,
  material?: any,
  color?: string,
  zMin?: number,
  zMax?: number,
}) {
  let [sx, sy, sz] = start;
  let [ex, ey, ez] = end;
  if (zMin !== undefined) { sz = Math.max(sz, zMin); ez = Math.max(ez, zMin); }
  if (zMax !== undefined) { sz = Math.min(sz, zMax); ez = Math.min(ez, zMax); }
  const vecStart = new THREE.Vector3(sx, sy, sz);
  const vecEnd = new THREE.Vector3(ex, ey, ez);
  const vec = new THREE.Vector3().subVectors(vecEnd, vecStart);
  const len = vec.length();
  
  if (len === 0) return null;

  const center = new THREE.Vector3().addVectors(vecStart, vecEnd).multiplyScalar(0.5);
  const quaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vec.clone().normalize());
  const euler = new THREE.Euler().setFromQuaternion(quaternion);

  return (
    <mesh position={center} rotation={euler} castShadow receiveShadow renderOrder={1}>
      <boxGeometry args={[thickness, len, thickness]} />
      {material ? material : <meshStandardMaterial color={color || "#888888"} metalness={0.6} roughness={0.4} />}
    </mesh>
  );
}

// Generate points for different roof types
export function getRoofProfile(type: string, width: number, height: number, ridgeHeight: number): [number, number][] {
  const pts: [number, number][] = [];
  const w2 = width / 2;
  
  if (type === 'gable') {
    pts.push([-w2, height]);
    pts.push([0, height + ridgeHeight]);
    pts.push([w2, height]);
  } else if (type === 'lean-to') {
    pts.push([-w2, height]);
    pts.push([w2, height + ridgeHeight]);
  } else if (type === 'straight') {
    pts.push([-w2, height]);
    pts.push([w2, height]);
  } else if (type === 'arch') {
    const segments = 12;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const x = -w2 + t * width;
      // Parabola equation: y = h + rh * (1 - (x/(w/2))^2)
      const y = height + ridgeHeight * (1 - Math.pow(x / w2, 2));
      pts.push([x, y]);
    }
  }
  return pts;
}
