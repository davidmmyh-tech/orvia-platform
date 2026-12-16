import { ContactShadows, OrbitControls } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import { Box3, type Object3D, PMREMGenerator, Spherical, Vector3 } from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/** What the stage uses of the orbit controls. */
interface Controls {
  object: { position: Vector3 };
  target: Vector3;
  update: () => void;
  reset: () => void;
}

/** How the buttons beside the stage move the view. */
export interface StageHandle {
  /** Turns around the model, in radians; positive is to the right. */
  turn: (angle: number) => void;
  /** Moves nearer (below 1) or further (above 1). */
  zoom: (factor: number) => void;
  reset: () => void;
}

/** The model is drawn this large, whatever its own units: about two metres across, centred. */
const SIZE = 2;

/**
 * A 3D model on a stage the person turns and zooms (drag, scroll, pinch, or the buttons beside
 * it). The default export of its own file: Three.js is fetched only when a model is shown. Draws
 * only; loading and failing are ModelPanel's job.
 */
/**
 * A photo studio's light all around the model, so its materials show as they are: metal reflects,
 * glass and gloss catch highlights. Built in the browser, with nothing fetched.
 */
function Studio() {
  const gl = useThree((state) => state.gl);
  const light = useMemo(() => {
    const maker = new PMREMGenerator(gl);
    const made = maker.fromScene(new RoomEnvironment(), 0.04).texture;
    maker.dispose();
    return made;
  }, [gl]);
  useEffect(() => () => light.dispose(), [light]);
  return <primitive attach="environment" object={light} />;
}

const ModelStage = forwardRef<StageHandle, { scene: Object3D; turning: boolean; label: string }>(function ModelStage({ scene, turning, label }, handle) {
  const controls = useRef<Controls | null>(null);
  // A copy, so the same loaded model can stand on two stages; scaled and moved to fit.
  const fitted = useMemo(() => {
    const copy = scene.clone(true);
    const box = new Box3().setFromObject(copy);
    const size = box.getSize(new Vector3());
    // A file with nothing in it stays as it is.
    const scale = box.isEmpty() ? 1 : SIZE / Math.max(size.x, size.y, size.z, 1e-6);
    const centre = box.getCenter(new Vector3()).multiplyScalar(-scale);
    return { copy, scale, centre, floor: box.isEmpty() ? 0 : -(size.y * scale) / 2 };
  }, [scene]);

  useImperativeHandle(handle, () => {
    const move = (change: (at: Spherical) => void) => {
      const now = controls.current;
      if (!now) return;
      const camera = now.object;
      const at = new Spherical().setFromVector3(camera.position.clone().sub(now.target));
      change(at);
      at.radius = Math.min(12, Math.max(1.2, at.radius));
      camera.position.copy(now.target).add(new Vector3().setFromSpherical(at));
      now.update();
    };
    return {
      turn: (angle) => move((at) => void (at.theta += angle)),
      zoom: (factor) => move((at) => void (at.radius *= factor)),
      reset: () => controls.current?.reset(),
    };
  }, []);

  return (
    <Canvas aria-label={label} role="img" camera={{ position: [2.6, 1.7, 3.4], fov: 35, near: 0.05, far: 100 }} dpr={[1, 2]}>
      <Studio />
      <ambientLight intensity={0.35} />
      <directionalLight position={[3, 5, 4]} intensity={1.4} />
      <directionalLight position={[-4, 2, -3]} intensity={0.5} />
      {/* The product stands on something: a soft shadow under it. */}
      <ContactShadows position={[0, fitted.floor - 0.005, 0]} scale={8} blur={2.6} far={3} opacity={0.32} />
      <group position={fitted.centre} scale={fitted.scale}>
        <primitive object={fitted.copy} />
      </group>
      <OrbitControls ref={controls as never} makeDefault enablePan={false} minDistance={1.2} maxDistance={12} autoRotate={turning} autoRotateSpeed={1.6} />
    </Canvas>
  );
});

export default ModelStage;
