import { useFrame } from "@react-three/fiber";
import { type ReactNode, useRef } from "react";
import type { Group } from "three";
import { type Look, type Point, poseAt } from "./room-rules";

const PANTS = "#2a2f45";
const SHOES = "#16181f";
const EYES = "#1b1b22";

type Props = {
  look: Look;
  /** The shirt: the role's colour. */
  shirt: string;
  path: readonly Point[];
  /** Seconds ahead of the clock, so the team does not move in step. */
  phase: number;
  /** Stands at the desk without moving (reduced motion). */
  still: boolean;
  /** Drawn a little larger: the pointer is on them. */
  lifted: boolean;
  /** What floats above the head: the name. */
  children?: ReactNode;
};

/**
 * A person, built from simple shapes: head with hair and eyes, neck, shirt, arms with hands,
 * trousers and shoes. Walks its loop (room-rules) with the arms and legs swinging, and stands at
 * its desk in between. Drawing only.
 */
export function Human({ look, shirt, path, phase, still, lifted, children }: Props) {
  const body = useRef<Group>(null);
  const leftArm = useRef<Group>(null);
  const rightArm = useRef<Group>(null);
  const leftLeg = useRef<Group>(null);
  const rightLeg = useRef<Group>(null);
  const chest = useRef<Group>(null);

  useFrame(({ clock }) => {
    const t = still ? 0 : clock.elapsedTime + phase;
    const pose = poseAt(path, t);
    const group = body.current;
    if (!group) return;
    group.position.x = pose.x;
    group.position.z = pose.z;
    // Turn the short way round, a little each frame.
    const turn = Math.atan2(Math.sin(pose.heading - group.rotation.y), Math.cos(pose.heading - group.rotation.y));
    group.rotation.y += still ? turn : turn * 0.15;
    const swing = pose.moving ? Math.sin(t * 6.2) * 0.55 : 0;
    const ease = (part: Group | null, target: number) => {
      if (part) part.rotation.x += (target - part.rotation.x) * (still ? 1 : 0.25);
    };
    ease(leftLeg.current, swing);
    ease(rightLeg.current, -swing);
    ease(leftArm.current, -swing * 0.8);
    ease(rightArm.current, swing * 0.8);
    // A step lifts the body a little; standing, it breathes.
    group.position.y = pose.moving ? Math.abs(Math.sin(t * 6.2)) * 0.035 : 0;
    if (chest.current) chest.current.scale.z = still || pose.moving ? 1 : 1 + Math.sin(t * 1.6) * 0.025;
  });

  const scale = look.height * (lifted ? 1.06 : 1);
  return (
    <group ref={body} scale={scale}>
      {/* Legs, from the hip. */}
      {([-1, 1] as const).map((side) => (
        <group key={side} ref={side === -1 ? leftLeg : rightLeg} position={[side * 0.1, 0.88, 0]}>
          <mesh position={[0, -0.4, 0]} castShadow>
            <capsuleGeometry args={[0.085, 0.62, 6, 12]} />
            <meshStandardMaterial color={PANTS} roughness={0.9} />
          </mesh>
          <mesh position={[0, -0.84, 0.05]} castShadow>
            <boxGeometry args={[0.15, 0.09, 0.27]} />
            <meshStandardMaterial color={SHOES} roughness={0.7} />
          </mesh>
        </group>
      ))}

      {/* Hips and chest. */}
      <mesh position={[0, 0.9, 0]} scale={[1, 1, 0.72]} castShadow>
        <sphereGeometry args={[0.19, 16, 12]} />
        <meshStandardMaterial color={PANTS} roughness={0.9} />
      </mesh>
      <group ref={chest} position={[0, 1.2, 0]}>
        <mesh scale={[1, 1, 0.66]} castShadow>
          <capsuleGeometry args={[0.2, 0.34, 8, 16]} />
          <meshStandardMaterial color={shirt} roughness={0.85} />
        </mesh>
      </group>

      {/* Arms, from the shoulder: sleeve, forearm and hand. */}
      {([-1, 1] as const).map((side) => (
        <group key={side} ref={side === -1 ? leftArm : rightArm} position={[side * 0.265, 1.43, 0]} rotation={[0, 0, side * 0.09]}>
          <mesh position={[0, -0.14, 0]} castShadow>
            <capsuleGeometry args={[0.062, 0.2, 6, 12]} />
            <meshStandardMaterial color={shirt} roughness={0.85} />
          </mesh>
          <mesh position={[0, -0.4, 0]} castShadow>
            <capsuleGeometry args={[0.05, 0.2, 6, 12]} />
            <meshStandardMaterial color={look.skin} roughness={0.75} />
          </mesh>
          <mesh position={[0, -0.57, 0]} castShadow>
            <sphereGeometry args={[0.058, 12, 10]} />
            <meshStandardMaterial color={look.skin} roughness={0.75} />
          </mesh>
        </group>
      ))}

      {/* Neck and head. */}
      <mesh position={[0, 1.53, 0]}>
        <cylinderGeometry args={[0.06, 0.07, 0.1, 12]} />
        <meshStandardMaterial color={look.skin} roughness={0.75} />
      </mesh>
      <group position={[0, 1.71, 0]}>
        <mesh scale={[0.92, 1.08, 0.98]} castShadow>
          <sphereGeometry args={[0.155, 24, 18]} />
          <meshStandardMaterial color={look.skin} roughness={0.75} />
        </mesh>
        {/* Ears, eyes and nose: enough for a face at this size. */}
        {([-1, 1] as const).map((side) => (
          <group key={side}>
            <mesh position={[side * 0.142, 0, 0]} scale={[0.5, 1, 0.8]}>
              <sphereGeometry args={[0.035, 8, 8]} />
              <meshStandardMaterial color={look.skin} roughness={0.75} />
            </mesh>
            <mesh position={[side * 0.052, 0.018, 0.138]}>
              <sphereGeometry args={[0.014, 8, 8]} />
              <meshStandardMaterial color={EYES} roughness={0.4} />
            </mesh>
            <mesh position={[side * 0.052, 0.062, 0.132]} rotation={[0, 0, side * -0.12]}>
              <boxGeometry args={[0.045, 0.01, 0.012]} />
              <meshStandardMaterial color={look.hair} roughness={0.9} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, -0.02, 0.152]} scale={[0.8, 1.2, 1]}>
          <sphereGeometry args={[0.017, 8, 8]} />
          <meshStandardMaterial color={look.skin} roughness={0.75} />
        </mesh>
        <mesh position={[0, -0.075, 0.135]}>
          <boxGeometry args={[0.05, 0.008, 0.01]} />
          <meshStandardMaterial color="#8a4a44" roughness={0.8} />
        </mesh>

        {/* Hair: a cap over the top and back of the head, and its cut. */}
        <mesh position={[0, 0.022, -0.012]} scale={[0.96, 1.1, 1.03]} rotation={[-0.32, 0, 0]} castShadow>
          <sphereGeometry args={[0.163, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
          <meshStandardMaterial color={look.hair} roughness={0.95} />
        </mesh>
        {look.cut === "long" && (
          <mesh position={[0, -0.1, -0.075]} scale={[1.02, 1, 0.6]} castShadow>
            <capsuleGeometry args={[0.15, 0.18, 6, 16]} />
            <meshStandardMaterial color={look.hair} roughness={0.95} />
          </mesh>
        )}
        {look.cut === "bun" && (
          <mesh position={[0, 0.15, -0.1]} castShadow>
            <sphereGeometry args={[0.07, 14, 12]} />
            <meshStandardMaterial color={look.hair} roughness={0.95} />
          </mesh>
        )}
      </group>

      {children}
    </group>
  );
}
