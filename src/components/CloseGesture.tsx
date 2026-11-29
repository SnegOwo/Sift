import { useEffect, useRef, useState } from "react";
import { isLShape, type GesturePoint } from "../lib/gesture";

interface Props {
  onClose: () => void;
}

// The detail pane unmounts as soon as the L closes, so the context menu guard
// has to live outside the component and survive that unmount.
let menuGuardUntil = 0;
let menuGuardInstalled = false;

function installMenuGuard() {
  if (menuGuardInstalled) return;
  menuGuardInstalled = true;
  document.addEventListener(
    "contextmenu",
    (event) => {
      if (Date.now() < menuGuardUntil) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    true,
  );
}

/**
 * Hold the right mouse button inside the detail pane and draw an L. Two
 * roughly axis-aligned arms meeting at a corner close the pane.
 */
export function CloseGesture({ onClose }: Props) {
  const pointsRef = useRef<GesturePoint[]>([]);
  const trackingRef = useRef(false);
  const closeRef = useRef(onClose);
  const [points, setPoints] = useState<GesturePoint[]>([]);

  closeRef.current = onClose;

  useEffect(() => {
    installMenuGuard();
    const pane = document.querySelector<HTMLElement>(".detail-pane");
    if (!pane) return;

    function start(event: PointerEvent) {
      if (event.button !== 2) return;
      event.preventDefault();
      // Block the native menu from press through well past release.
      menuGuardUntil = Date.now() + 10_000;
      trackingRef.current = true;
      pointsRef.current = [{ x: event.clientX, y: event.clientY }];
      setPoints(pointsRef.current);
    }

    function move(event: PointerEvent) {
      if (!trackingRef.current) return;
      const current = pointsRef.current;
      const last = current.at(-1);
      if (
        last &&
        Math.hypot(event.clientX - last.x, event.clientY - last.y) < 4
      ) {
        return;
      }
      current.push({ x: event.clientX, y: event.clientY });
      if (current.length > 800) current.shift();
      setPoints([...current]);
    }

    function end() {
      if (!trackingRef.current) return;
      trackingRef.current = false;
      const detected = isLShape(pointsRef.current);
      pointsRef.current = [];
      setPoints([]);
      // The context menu event lands just after pointerup.
      menuGuardUntil = Date.now() + 700;
      if (detected) closeRef.current();
    }

    function cancel() {
      trackingRef.current = false;
      pointsRef.current = [];
      setPoints([]);
      menuGuardUntil = Date.now() + 700;
    }

    pane.addEventListener("pointerdown", start);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", cancel);

    return () => {
      pane.removeEventListener("pointerdown", start);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", cancel);
    };
  }, []);

  if (points.length < 2) return null;

  return (
    <div className="lshape-overlay" aria-hidden="true">
      <svg>
        <polyline
          points={points.map((point) => `${point.x},${point.y}`).join(" ")}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle
          cx={points[0].x}
          cy={points[0].y}
          r="2.6"
          fill="currentColor"
        />
      </svg>
      <span
        className="lshape-overlay__hint"
        style={{ left: points[0].x + 14, top: points[0].y + 12 }}
      >
        draw an L
      </span>
    </div>
  );
}
