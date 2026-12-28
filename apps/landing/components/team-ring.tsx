import type { CSSProperties } from "react";
import { logoShape } from "@orvistra/brand";
import { AgentAvatar } from "@orvistra/ui/app/agent-avatar";
import { players, ringAngle } from "./home/shared";
import styles from "./team-ring.module.css";

/** The whole team on the Orvistra ring: the shapes leave the conductor's dot and find their places as it scrolls into view. Decoration only. */
export function TeamRing({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden className={`${styles.box} ${className}`}>
      {/* The mark's drawing without its empty edge: 18 of its 24 units. */}
      <svg viewBox="3 3 18 18" fill="none" className="absolute inset-0 size-full">
        <path d={logoShape.ring} stroke="#2F5BFF" strokeWidth={0.6} strokeLinecap="round" />
      </svg>
      {players.map((role, index) => (
        <span key={role} className={styles.piece} style={{ "--at": `${((ringAngle(index) * 180) / Math.PI).toFixed(2)}deg` } as CSSProperties}>
          <AgentAvatar id={role} size={36} />
        </span>
      ))}
      <span className={`${styles.dot} bg-brand-yellow`} />
    </div>
  );
}
