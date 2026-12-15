import { PerformanceMonitor, PerspectiveCamera } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { type ReactNode, type RefObject, useMemo, useRef, useState } from "react";
import { Vector3 } from "three";
import { Human } from "./human";
import { CAMERA_FOV, cameraFor, deskAt, extentOf, type Layout, layoutOf, lookOf, pathOf, poseAt } from "./room-rules";

/** A role as the room shows it. */
export interface RoomRole {
  id: string;
  /** The role's name, in the person's language. */
  name: string;
  /** What a screen reader hears on its name tag. */
  label: string;
  /** The role's colour (@orvia/brand): the shirt and the screen. */
  color: string;
  /** On the team: off, the desk stands empty with its name tag. */
  hired: boolean;
  /** Shown after the name on an empty desk, for example "let go". */
  away: string;
  /** Making a draft now: they stay at their desk, at work, until it is done. */
  working?: boolean;
  /** Shown under the name: where the role's tasks are. Nothing when it has none. */
  status?: ReactNode;
}

/** The room's surfaces, read from the theme so it follows light and dark. */
export interface RoomColors {
  floor: string;
  wall: string;
  desk: string;
  legs: string;
  screen: string;
}

type Props = {
  roles: RoomRole[];
  colors: RoomColors;
  /** Nobody walks (reduced motion). */
  still: boolean;
  onOpen: (roleId: string) => void;
};

const WALL_HEIGHT = 3.4;
/** The floor and the wall reach past every page's edge. */
const FAR = 80;
/** How far above the floor a name tag floats: over a person's head (for someone 1.75 m), and over an empty desk. */
const TAG_OVER_HEAD = 2.14;
const TAG_OVER_DESK = 1.7;
/** Seconds between two people's rounds, so the team does not move in step. */
const PHASE = 5.3;
const TAG =
  "flex min-h-9 flex-col items-center justify-center gap-1 whitespace-nowrap rounded-2xl border py-1.5 bg-card px-3 text-[13px] font-semibold text-foreground transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-primary focus-visible:ring-4 focus-visible:ring-focus";

function Desk({ x, z, colors, glow }: { x: number; z: number; colors: RoomColors; glow: string | null }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.74, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.7, 0.06, 0.8]} />
        <meshStandardMaterial color={colors.desk} roughness={0.8} />
      </mesh>
      {([-0.78, 0.78] as const).map((dx) =>
        ([-0.33, 0.33] as const).map((dz) => (
          <mesh key={`${String(dx)}:${String(dz)}`} position={[dx, 0.36, dz]} castShadow>
            <boxGeometry args={[0.05, 0.72, 0.05]} />
            <meshStandardMaterial color={colors.legs} roughness={0.8} />
          </mesh>
        )),
      )}
      {/* The screen faces the person, who stands in front of the desk. */}
      <mesh position={[0, 1.08, -0.18]} castShadow>
        <boxGeometry args={[0.72, 0.44, 0.035]} />
        <meshStandardMaterial color={colors.screen} roughness={0.5} />
      </mesh>
      <mesh position={[0, 1.08, -0.16]}>
        <planeGeometry args={[0.66, 0.38]} />
        <meshStandardMaterial color={glow ?? colors.legs} emissive={glow ?? "#000000"} emissiveIntensity={glow ? 0.55 : 0} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.82, -0.18]}>
        <boxGeometry args={[0.08, 0.12, 0.08]} />
        <meshStandardMaterial color={colors.screen} roughness={0.5} />
      </mesh>
    </group>
  );
}

/**
 * The team room in 3D (team-roles.md, The room): a floor, a back wall, a desk for every role and
 * the people on the team walking between their desks. A person, or their name tag, opens their
 * role; a role that was let go leaves its name on an empty desk. The name tags are real buttons
 * over the picture, so the room works by keyboard and screen reader. Drawing only: where things
 * stand and how people move is room-rules.
 */
export default function RoomScene({ roles, colors, still, onOpen }: Props) {
  const [hovered, setHovered] = useState<string | null>(null);
  /** Each role's name tag, by role id: moved every frame to stay over its person or desk. */
  const tags = useRef(new Map<string, HTMLElement>());
  /** A device that cannot keep up draws the room plainer (no shadows, fewer pixels) and keeps it moving. */
  const [plain, setPlain] = useState(false);
  return (
    <>
      <Canvas style={{ cursor: hovered ? "pointer" : "auto" }} shadows={!plain} dpr={plain ? 1 : [1, 1.5]} frameloop={still ? "demand" : "always"} onPointerMissed={() => setHovered(null)}>
        <PerformanceMonitor onDecline={() => setPlain(true)} />
        <Stage roles={roles} colors={colors} still={still} hovered={hovered} onHover={setHovered} onOpen={onOpen} tags={tags} />
      </Canvas>
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {roles.map((role) => (
          <button
            key={role.id}
            ref={(element) => {
              if (element) tags.current.set(role.id, element);
              else tags.current.delete(role.id);
            }}
            type="button"
            aria-label={role.label}
            onClick={() => onOpen(role.id)}
            onPointerEnter={() => setHovered(role.hired ? role.id : null)}
            onPointerLeave={() => setHovered(null)}
            // Off the page until the scene places it, so it never flashes in a corner.
            style={{ transform: "translate3d(-200vw, 0, 0)" }}
            className={`${TAG} pointer-events-auto absolute top-0 left-0 will-change-transform ${role.hired ? "" : "text-muted-foreground"}`}
          >
            <span className="flex items-center gap-1.5">
              {role.hired ? <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: role.color }} /> : null}
              {role.name}
              {role.hired ? null : <span className="font-normal">{role.away}</span>}
            </span>
            {role.status}
          </button>
        ))}
      </div>
    </>
  );
}

/** The path of someone who is working: their desk only, so they stay there. */
const atDesk = (index: number, layout: Layout) => pathOf(index, layout).slice(0, 1);

type StageProps = Omit<Props, "onOpen"> & { hovered: string | null; onHover: (id: string | null) => void; onOpen: (roleId: string) => void; tags: RefObject<Map<string, HTMLElement>> };

/** Everything inside the picture, laid out for the page's shape. */
function Stage({ roles, colors, still, hovered, onHover, onOpen, tags }: StageProps) {
  const aspect = useThree((state) => state.size.width / Math.max(state.size.height, 1));
  const layout = useMemo(() => layoutOf(roles.length, aspect), [roles.length, aspect]);
  const camera = cameraFor(layout, aspect);
  const { back, front } = extentOf(layout);
  return (
    <>
      <PerspectiveCamera makeDefault fov={CAMERA_FOV} position={camera.position} onUpdate={(self) => self.lookAt(...camera.target)} />
      <ambientLight intensity={1.5} />
      <directionalLight position={[5, 12, front + 4]} intensity={1.9} castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-12} shadow-camera-right={12} shadow-camera-top={14} shadow-camera-bottom={-14} shadow-camera-far={60} />

      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[FAR, FAR]} />
        <meshStandardMaterial color={colors.floor} roughness={1} />
      </mesh>
      <mesh position={[0, WALL_HEIGHT / 2, back]} receiveShadow>
        <planeGeometry args={[FAR, WALL_HEIGHT]} />
        <meshStandardMaterial color={colors.wall} roughness={1} />
      </mesh>
      <mesh position={[0, 0.06, back + 0.02]}>
        <boxGeometry args={[FAR, 0.12, 0.04]} />
        <meshStandardMaterial color={colors.legs} roughness={0.9} />
      </mesh>

      {roles.map((role, index) => {
        const [x, z] = deskAt(index, layout);
        return <Desk key={role.id} x={x} z={z} colors={colors} glow={role.hired ? role.color : null} />;
      })}

      {roles.map((role, index) =>
        role.hired ? (
          <group
            key={role.id}
            onClick={(event) => {
              event.stopPropagation();
              onOpen(role.id);
            }}
            onPointerOver={(event) => {
              event.stopPropagation();
              onHover(role.id);
            }}
            onPointerOut={() => onHover(null)}
          >
            <Human look={lookOf(index)} shirt={role.color} path={role.working ? atDesk(index, layout) : pathOf(index, layout)} phase={index * PHASE} still={still} lifted={hovered === role.id} />
          </group>
        ) : null,
      )}
      <TagSync roles={roles} layout={layout} still={still} tags={tags} />
    </>
  );
}

/** Keeps each name tag over its person (who walks) or its empty desk. Runs inside the scene, draws nothing. */
function TagSync({ roles, layout, still, tags }: { roles: RoomRole[]; layout: Layout; still: boolean; tags: RefObject<Map<string, HTMLElement>> }) {
  const at = useRef(new Vector3());
  useFrame(({ camera, size, clock }) => {
    roles.forEach((role, index) => {
      const tag = tags.current.get(role.id);
      if (!tag) return;
      if (role.hired) {
        const pose = poseAt(role.working ? atDesk(index, layout) : pathOf(index, layout), still ? 0 : clock.elapsedTime + index * PHASE);
        at.current.set(pose.x, TAG_OVER_HEAD * lookOf(index).height, pose.z);
      } else {
        const [x, z] = deskAt(index, layout);
        at.current.set(x, TAG_OVER_DESK, z);
      }
      at.current.project(camera);
      // A tag stays whole on the page, also when its person walks near an edge.
      const half = tag.offsetWidth / 2 + 8;
      const x = Math.min(Math.max((at.current.x * 0.5 + 0.5) * size.width, half), Math.max(size.width - half, half));
      const y = Math.max((-at.current.y * 0.5 + 0.5) * size.height, 26);
      tag.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    });
  });
  return null;
}
