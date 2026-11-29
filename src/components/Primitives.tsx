import { useState, type ReactNode } from "react";
import { avatarFallback } from "../lib/format";
import type { StatusBadge } from "../lib/format";
import { IconDot } from "./Icons";

export function Avatar({
  src,
  name,
  size = 18,
  className = "",
}: {
  src: string | null;
  name: string;
  size?: number;
  className?: string;
}) {
  const [broken, setBroken] = useState(false);
  if (src && !broken) {
    return (
      <img
        className={`avatar ${className}`}
        src={src}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        onError={() => setBroken(true)}
      />
    );
  }
  return (
    <span
      className={`avatar avatar--fallback ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.4 }}
      aria-hidden="true"
    >
      {avatarFallback(name)}
    </span>
  );
}

export function StatusDot({
  tone,
  label,
  className = "",
}: StatusBadge & { className?: string }) {
  return (
    <span className={`status status--${tone} ${className}`}>
      <IconDot size={7} />
      <span>{label}</span>
    </span>
  );
}

export function Keycap({ children }: { children: ReactNode }) {
  return <kbd className="keycap">{children}</kbd>;
}

export function Spinner({ size = 14 }: { size?: number }) {
  return (
    <span
      className="spinner"
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  );
}
