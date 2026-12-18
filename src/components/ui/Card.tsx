import type { CSSProperties, HTMLAttributes, ReactNode } from "react";

export type TapeColour = "blush" | "sun" | "mist";

interface TapeProps {
  colour?: TapeColour;
  /** Degrees, -3 to 3 in the brief. Defaults to a different angle per colour
   *  so a wall of taped strips does not repeat one angle. */
  rotation?: number;
  className?: string;
  style?: CSSProperties;
}

/** A small piece of tape. Position it from the parent (cards: top centre). */
export function Tape({ colour = "blush", rotation, className = "", style }: TapeProps) {
  const angle = rotation ?? (colour === "sun" ? 3 : colour === "mist" ? -3 : -2);
  return (
    <span
      aria-hidden
      className={`tape ${className}`}
      data-colour={colour}
      style={{ ...style, "--tape-rotation": `${angle}deg` } as CSSProperties}
    />
  );
}

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  className?: string;
  /** Tape piece, top centre (blush or sun in the brief; mist for the cool families). */
  tape?: TapeColour | false;
  /** Paper grain, on by default. Off for cards on blue or cards that hold a canvas. */
  grain?: boolean;
}

/** Paper card: grain, radius 20, 1 px ink at 12 percent, paper shadow. */
export function Card({ children, className = "", tape, grain = true, ...rest }: CardProps) {
  return (
    <div className={`card ${grain ? "paper-grain" : ""} ${className}`} {...rest}>
      {tape ? <Tape colour={tape} /> : null}
      {children}
    </div>
  );
}
