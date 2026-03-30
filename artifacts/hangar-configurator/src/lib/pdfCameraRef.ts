/**
 * Shared mutable ref for the Three.js renderer + scene.
 * Used by exportPDF to render a high-quality snapshot at a precise camera angle.
 *
 * CAPTURE STRATEGY:
 *  1. Temporarily resize the main WebGL canvas to 1600×900 (CSS size unchanged)
 *  2. Render the scene from a given camera angle
 *  3. Call canvas.toDataURL() synchronously
 *  4. Restore original canvas size before yielding to event loop
 *
 * WHY NOT autoFitCamera / scene.traverse:
 *  The R3F scene contains ContactShadows, Environment, and ground-plane meshes with
 *  very large extents. scene.traverse for bounding-box computation inflates the sphere
 *  radius by 5-10×, pushing the camera far away so the hangar occupies < 1% of frame.
 *  The hangar dimensions are already known from the store — camera coords are computed
 *  directly in exportPDF and passed here as-is.
 *
 * REQUIREMENTS:
 *  - preserveDrawingBuffer: true  (set in Canvas gl prop in HangarScene)
 *  - This module's setPdfSceneRef must be called from CameraController on mount
 */
import * as THREE from 'three';

let _gl: THREE.WebGLRenderer | null = null;
let _scene: THREE.Scene | null = null;

export function setPdfSceneRef(gl: THREE.WebGLRenderer, scene: THREE.Scene) {
  _gl = gl;
  _scene = scene;
}

/**
 * Capture the THREE.js scene at the given resolution and camera position.
 * Returns { dataURL: PNG string, coverage: 0..1 }.
 * dataURL is '' on failure; coverage is 0 on failure or blank frame.
 *
 * Camera coordinates should be computed by the caller from the hangar store
 * (width, length, height, ridgeHeight) — do NOT rely on scene.traverse here.
 */
export async function captureSceneForPDF(
  outW: number,
  outH: number,
  camX: number, camY: number, camZ: number,
  tgtX: number, tgtY: number, tgtZ: number,
  fov = 45,
): Promise<{ dataURL: string; coverage: number }> {
  if (!_gl || !_scene) {
    console.warn('[pdfCapture] Scene ref not set — CameraController not mounted yet.');
    return { dataURL: '', coverage: 0 };
  }
  const gl    = _gl;
  const scene = _scene;

  // Count visible meshes for diagnostics (traversal OK here — we're just counting)
  let meshCount = 0;
  scene.traverse(obj => { if ((obj as THREE.Mesh).isMesh && obj.visible) meshCount++; });
  console.log('[pdfCapture] Meshes in scene:', meshCount, '(visible)');

  // Build a dedicated camera at the requested position
  const cam = new THREE.PerspectiveCamera(fov, outW / outH, 0.1, 2000);
  cam.position.set(camX, camY, camZ);
  cam.lookAt(tgtX, tgtY, tgtZ);
  cam.up.set(0, 1, 0);
  cam.updateMatrixWorld(true);
  console.log('[pdfCapture] Camera pos:', cam.position, '→ target:', tgtX, tgtY, tgtZ);

  // Save renderer state (all fields that will be modified)
  const prevSize      = new THREE.Vector2();
  gl.getSize(prevSize);
  const prevPixRatio  = gl.getPixelRatio();
  const prevTarget    = gl.getRenderTarget();
  const prevAutoClear = gl.autoClear;
  console.log('[pdfCapture] Renderer canvas size:', prevSize.x, '×', prevSize.y,
    '| pixelRatio:', prevPixRatio);

  let dataURL = '';
  try {
    // Resize canvas to capture resolution (updateStyle=false → CSS layout unchanged)
    gl.setPixelRatio(1);
    gl.setSize(outW, outH, false);
    gl.setRenderTarget(null);
    console.log('[pdfCapture] Base canvas size set to:', outW, '×', outH);

    // R3F may disable autoClear for its own compositing passes — clear manually
    gl.autoClear = true;
    gl.clear(true, true, true);
    gl.render(scene, cam);

    // Capture SYNCHRONOUSLY — no await between render and toDataURL
    // (preserveDrawingBuffer: true ensures buffer survives past the current JS task)
    dataURL = gl.domElement.toDataURL('image/png');
    console.log('[pdfCapture] Base render ok: true | data URL length:', dataURL.length);

  } catch (e) {
    console.error('[pdfCapture] Render/capture failed:', e);
    console.log('[pdfCapture] Base render ok: false');
    dataURL = '';
  } finally {
    // Restore ALL state BEFORE any await — keeps R3F's animation loop intact
    gl.autoClear = prevAutoClear;
    gl.setRenderTarget(prevTarget);
    gl.setPixelRatio(prevPixRatio);
    gl.setSize(prevSize.x, prevSize.y, false);
  }

  // Quick pixel-coverage sanity check (after canvas is already restored)
  let coverage = 0;
  if (dataURL) {
    coverage = await sampleCoverage(dataURL);
    console.log('[pdfCapture] Pixel coverage:', (coverage * 100).toFixed(1) + '%');
    if (coverage < 0.005) {
      console.warn('[pdfCapture] Very low coverage — frame may be blank or camera misaligned.');
    }
  }

  return { dataURL, coverage };
}

/** Sample centre 40% of the downscaled image; return fraction of non-background pixels. */
async function sampleCoverage(dataURL: string): Promise<number> {
  try {
    const W = 80, H = 45;
    const tmp = document.createElement('canvas');
    tmp.width = W; tmp.height = H;
    const ctx = tmp.getContext('2d')!;
    await new Promise<void>((res, rej) => {
      const img = new Image();
      img.onload = () => { ctx.drawImage(img, 0, 0, W, H); res(); };
      img.onerror = () => rej(new Error('img-load'));
      img.src = dataURL;
    });
    const x0 = Math.floor(W * 0.3), y0 = Math.floor(H * 0.3);
    const sw = Math.floor(W * 0.4), sh = Math.floor(H * 0.4);
    const d  = ctx.getImageData(x0, y0, sw, sh).data;
    let bright = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] > 40 || d[i + 1] > 50 || d[i + 2] > 65) bright++;
    }
    return bright / (sw * sh);
  } catch {
    return 1; // assume ok if check fails
  }
}

// Legacy camera/controls ref (used for interactive camera-reset button only)
export function getPdfCameraRef() { return _ref; }
export function setPdfCameraRef(v: { camera: any; controls: any } | null) { _ref = v; }
let _ref: { camera: any; controls: any } | null = null;
