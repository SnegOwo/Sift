export interface GesturePoint {
  x: number;
  y: number;
}

function distance(left: GesturePoint, right: GesturePoint): number {
  return Math.hypot(right.x - left.x, right.y - left.y);
}

/**
 * A real L: two arms of at least 38px, each mostly axis-aligned, meeting at
 * roughly a right angle. Diagonal drags and small wiggles do not qualify.
 */
export function isLShape(points: GesturePoint[]): boolean {
  if (points.length < 4) return false;

  const clean: GesturePoint[] = [];
  for (const point of points) {
    const previous = clean.at(-1);
    if (!previous || distance(previous, point) >= 2) clean.push(point);
  }
  if (clean.length < 4) return false;

  const start = clean[0];
  const end = clean.at(-1);
  if (!end) return false;

  let pathLength = 0;
  for (let index = 1; index < clean.length; index += 1) {
    pathLength += distance(clean[index - 1], clean[index]);
  }

  for (let index = 1; index < clean.length - 1; index += 1) {
    const corner = clean[index];
    const position = index / (clean.length - 1);
    if (position < 0.1 || position > 0.9) continue;

    const first = { x: corner.x - start.x, y: corner.y - start.y };
    const second = { x: end.x - corner.x, y: end.y - corner.y };
    const firstLength = Math.hypot(first.x, first.y);
    const secondLength = Math.hypot(second.x, second.y);
    if (firstLength < 38 || secondLength < 38) continue;

    // Two arms, not a loop or a zigzag with a detour.
    if (pathLength > (firstLength + secondLength) * 1.4) continue;

    const firstVertical = Math.abs(first.y) >= Math.abs(first.x) * 1.5;
    const firstHorizontal = Math.abs(first.x) >= Math.abs(first.y) * 1.5;
    const secondVertical = Math.abs(second.y) >= Math.abs(second.x) * 1.5;
    const secondHorizontal = Math.abs(second.x) >= Math.abs(second.y) * 1.5;

    const perpendicular =
      (firstVertical && secondHorizontal) ||
      (firstHorizontal && secondVertical);
    if (!perpendicular) continue;

    const dot =
      (first.x * second.x + first.y * second.y) /
      (firstLength * secondLength);
    if (Math.abs(dot) <= 0.4) return true;
  }

  return false;
}
