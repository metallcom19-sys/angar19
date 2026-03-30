import React, { Suspense, Component, ErrorInfo, useEffect } from 'react';
import { Canvas, useThree, useFrame } from '@react-three/fiber';
import { OrbitControls, Environment, ContactShadows } from '@react-three/drei';
import * as THREE from 'three';
import { HangarModel } from './HangarModel';
import { useHangarStore } from '@/store/useHangarStore';
import { setPdfCameraRef, setPdfSceneRef } from '@/lib/pdfCameraRef';

class WebGLErrorBoundary extends Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.warn('WebGL error:', error); }
  render() {
    if (this.state.error) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center bg-background gap-4 p-8">
          <div className="text-6xl">🏗️</div>
          <div className="text-center">
            <h3 className="text-lg font-bold text-foreground mb-2">3D-просмотр недоступен</h3>
            <p className="text-sm text-muted-foreground max-w-sm">
              Ваш браузер или среда не поддерживают WebGL. Используйте современный браузер (Chrome, Firefox, Edge) для отображения 3D-модели.
            </p>
            <p className="text-xs text-muted-foreground mt-3 opacity-60">
              Все остальные функции (расчёты, КП, экспорт) работают в штатном режиме.
            </p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// ─── Camera Preset Controller ─────────────────────────────────────────────────
function CameraController() {
  const { camera, gl, scene } = useThree();
  const controls = useThree((s) => s.controls) as any;
  const { width, length, height, ridgeHeight, cameraPresetTrigger } = useHangarStore();

  // Save gl + scene to shared ref so exportPDF can do offscreen renders
  useEffect(() => {
    setPdfSceneRef(gl as any, scene as any);
    return () => setPdfSceneRef(null as any, null as any);
  }, [gl, scene]);

  // Helper: snap interactive camera, bypassing OrbitControls damping
  const snapCamera = (px: number, py: number, pz: number, tx: number, ty: number, tz: number) => {
    camera.position.set(px, py, pz);
    camera.lookAt(tx, ty, tz);
    const ctrl = controls ?? (camera as any).__controls;
    if (ctrl) {
      const wasDamping = ctrl.enableDamping;
      ctrl.enableDamping = false;
      ctrl.target.set(tx, ty, tz);
      ctrl.update();
      ctrl.enableDamping = wasDamping;
    }
  };

  // Interactive "Reset Camera" button
  useEffect(() => {
    if (cameraPresetTrigger === 0) return;
    const maxDim = Math.max(width, length);
    const camDist = maxDim * 1.1;
    const topH = height + ridgeHeight;
    snapCamera(camDist * 0.9, topH * 1.3, camDist * 1.05, 0, topH * 0.38, 0);
  }, [cameraPresetTrigger]);

  // Keep legacy controls ref alive (used only for interactive snap above)
  useFrame(({ controls: frameControls }) => {
    if (frameControls) {
      (camera as any).__controls = frameControls;
      setPdfCameraRef({ camera, controls: frameControls });
    }
  });

  return null;
}

// ─── Inner fill light for open zone ─────────────────────────────────────────
function CutawayLighting() {
  const { cutawayEnabled, cutawayPercent, cutawayAxis, width, length, height } = useHangarStore();
  if (!cutawayEnabled) return null;

  const w2 = width / 2;
  const l2 = length / 2;

  let lx = 0, lz = 0;
  if (cutawayAxis === 'z') {
    const cutZ = -l2 + length * (cutawayPercent / 100);
    lz = cutZ + (l2 - cutZ) / 2; // center of open zone
    lx = 0;
  } else {
    const cutX = -w2 + width * (cutawayPercent / 100);
    lx = cutX + (w2 - cutX) / 2;
    lz = 0;
  }

  return (
    <>
      {/* Fill light to illuminate the open interior */}
      <pointLight
        position={[lx, height * 0.7, lz]}
        intensity={2.5}
        color="#c8e8ff"
        distance={Math.max(width, length) * 1.5}
        decay={1.2}
      />
      {/* Warm accent from above open zone */}
      <pointLight
        position={[lx, height * 1.2, lz]}
        intensity={1.2}
        color="#fff8e8"
        distance={Math.max(width, length)}
        decay={1.5}
      />
    </>
  );
}

// ─── Scene background ─────────────────────────────────────────────────────────
function SceneBackground() {
  const { cutawayEnabled, theme } = useHangarStore();
  const isDark = theme === 'dark';
  const bg = isDark
    ? (cutawayEnabled ? '#141e2e' : '#17202e')
    : (cutawayEnabled ? '#c8d4e0' : '#d4dce8');
  return (
    <>
      <color attach="background" args={[bg]} />
      <fog attach="fog" args={[bg, 100, 250]} />
    </>
  );
}

// ─── Main Scene ───────────────────────────────────────────────────────────────
export function HangarScene() {
  const { showGrid } = useHangarStore();
  return (
    <div id="canvas-container" className="w-full h-full bg-background">
      <WebGLErrorBoundary>
        <Canvas
          shadows
          camera={{ position: [25, 20, 35], fov: 45 }}
          gl={{
            preserveDrawingBuffer: true,
            antialias: true,
            localClippingEnabled: true,  // ← required for THREE clipping planes
          }}
          style={{ width: '100%', height: '100%' }}
        >
          <SceneBackground />

          <ambientLight intensity={0.7} color="#c8d8f0" />
          <directionalLight
            position={[40, 60, 35]}
            intensity={2.2}
            castShadow
            shadow-mapSize={[2048, 2048]}
            shadow-camera-left={-80}
            shadow-camera-right={80}
            shadow-camera-top={80}
            shadow-camera-bottom={-80}
          />
          <directionalLight position={[-30, 40, -20]} intensity={0.8} color="#b8d4ff" />
          <directionalLight position={[0, 20, -50]} intensity={0.5} color="#ffe8c0" />
          <directionalLight position={[0, -10, 30]} intensity={0.3} color="#e0eeff" />

          <Environment preset="city" />
          <CutawayLighting />

          <Suspense fallback={null}>
            <HangarModel />
          </Suspense>

          <ContactShadows
            resolution={1024}
            scale={150}
            blur={3}
            opacity={0.45}
            far={14}
            color="#000000"
          />

          <OrbitControls
            makeDefault
            maxPolarAngle={Math.PI / 2 - 0.02}
            minDistance={8}
            maxDistance={150}
            target={[0, 5, 0]}
            enableDamping
            dampingFactor={0.05}
          />

          <CameraController />

          {showGrid && <gridHelper args={[150, 150, '#1e2530', '#161c24']} position={[0, -0.01, 0]} />}
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
}
