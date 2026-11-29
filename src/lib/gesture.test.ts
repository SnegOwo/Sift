import { describe, expect, it } from "vitest";
import { isLShape, type GesturePoint } from "./gesture";

function line(
  from: GesturePoint,
  to: GesturePoint,
  steps = 12,
): GesturePoint[] {
  const points: GesturePoint[] = [];
  for (let index = 0; index <= steps; index += 1) {
    const t = index / steps;
    points.push({
      x: from.x + (to.x - from.x) * t,
      y: from.y + (to.y - from.y) * t,
    });
  }
  return points;
}

function path(...corners: GesturePoint[]): GesturePoint[] {
  const points: GesturePoint[] = [];
  for (let index = 1; index < corners.length; index += 1) {
    const segment = line(corners[index - 1], corners[index]);
    points.push(...(index === 1 ? segment : segment.slice(1)));
  }
  return points;
}

describe("isLShape", () => {
  it("accepts a downward then rightward L", () => {
    expect(
      isLShape(
        path({ x: 100, y: 100 }, { x: 100, y: 210 }, { x: 230, y: 210 }),
      ),
    ).toBe(true);
  });

  it("accepts a leftward then downward L", () => {
    expect(
      isLShape(
        path({ x: 300, y: 90 }, { x: 180, y: 90 }, { x: 180, y: 240 }),
      ),
    ).toBe(true);
  });

  it("accepts an upward then rightward L", () => {
    expect(
      isLShape(
        path({ x: 90, y: 260 }, { x: 90, y: 120 }, { x: 220, y: 120 }),
      ),
    ).toBe(true);
  });

  it("rejects a short hook", () => {
    expect(
      isLShape(
        path({ x: 100, y: 100 }, { x: 100, y: 124 }, { x: 132, y: 124 }),
      ),
    ).toBe(false);
  });

  it("rejects a straight diagonal drag", () => {
    expect(isLShape(line({ x: 80, y: 80 }, { x: 260, y: 240 }))).toBe(false);
  });

  it("rejects a single straight arm", () => {
    expect(isLShape(line({ x: 100, y: 100 }, { x: 100, y: 280 }))).toBe(false);
  });

  it("rejects a shallow V shape", () => {
    expect(
      isLShape(
        path({ x: 100, y: 300 }, { x: 200, y: 180 }, { x: 300, y: 300 }),
      ),
    ).toBe(false);
  });

  it("rejects a loop that returns to the start", () => {
    const points = [
      ...path({ x: 100, y: 100 }, { x: 220, y: 100 }),
      ...line({ x: 220, y: 100 }, { x: 220, y: 220 }, 8).slice(1),
      ...line({ x: 220, y: 220 }, { x: 100, y: 220 }, 8).slice(1),
      ...line({ x: 100, y: 220 }, { x: 100, y: 100 }, 8).slice(1),
    ];
    expect(isLShape(points)).toBe(false);
  });

  it("accepts a noisy hand-drawn L", () => {
    const points = path(
      { x: 120, y: 110 },
      { x: 117, y: 208 },
      { x: 226, y: 213 },
    ).map((point, index) => ({
      x: point.x + (index % 3) - 1,
      y: point.y + ((index + 1) % 3) - 1,
    }));
    expect(isLShape(points)).toBe(true);
  });
});
