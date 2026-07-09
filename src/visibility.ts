// Fog of war, line-of-sight, sonar flood reveal

import { COLS, ROWS, TILE, MAZE_X, MAZE_Y, isWall, tileCenter, corridorDistance } from './maze.js';

// 0 = unrevealed, 1 = remembered, 2 = lit
export type TileVis = 0 | 1 | 2;

export class VisibilityMap {
  // Persistent across lives: 0=unrevealed, 1=remembered
  private persistent: Uint8Array;
  // Current frame lit set
  private litSet: Set<number>;
  // Sonar marked tiles with timestamp
  private sonarMarks: Map<number, number>;

  constructor() {
    this.persistent = new Uint8Array(COLS * ROWS);
    this.litSet = new Set();
    this.sonarMarks = new Map();
  }

  reset(): void {
    this.persistent = new Uint8Array(COLS * ROWS);
    this.litSet.clear();
    this.sonarMarks.clear();
  }

  private idx(c: number, r: number): number { return r * COLS + c; }

  reveal(c: number, r: number): void {
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return;
    this.persistent[this.idx(c, r)] = 1;
  }

  markLit(c: number, r: number): void {
    this.litSet.add(this.idx(c, r));
    this.reveal(c, r);
  }

  addSonarMark(c: number, r: number, time: number): void {
    this.sonarMarks.set(this.idx(c, r), time);
    this.reveal(c, r);
  }

  beginFrame(): void {
    this.litSet.clear();
  }

  purgeSonarMarks(now: number, duration: number): void {
    for (const [k, t] of this.sonarMarks) {
      if (now - t > duration) this.sonarMarks.delete(k);
    }
  }

  getTileVis(c: number, r: number): TileVis {
    const i = this.idx(c, r);
    if (this.litSet.has(i)) return 2;
    if (this.sonarMarks.has(i)) return 2;
    if (this.persistent[i] === 1) return 1;
    return 0;
  }

  isSonarMarked(c: number, r: number): boolean {
    return this.sonarMarks.has(this.idx(c, r));
  }

  isLit(c: number, r: number): boolean {
    return this.litSet.has(this.idx(c, r)) || this.sonarMarks.has(this.idx(c, r));
  }

  isRevealed(c: number, r: number): boolean {
    return this.persistent[this.idx(c, r)] === 1;
  }
}

// Line-of-sight check: can forager at (fx,fy) see tile (tc,tr)?
// Uses DDA ray marching through the tile grid
export function hasLineOfSight(
  fx: number, fy: number,
  tc: number, tr: number
): boolean {
  const cx = MAZE_X + tc * TILE + TILE / 2;
  const cy = MAZE_Y + tr * TILE + TILE / 2;
  const dx = cx - fx;
  const dy = cy - fy;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist < 1) return true;
  const steps = Math.ceil(dist / (TILE * 0.4));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = fx + dx * t;
    const py = fy + dy * t;
    const pc = Math.floor((px - MAZE_X) / TILE);
    const pr = Math.floor((py - MAZE_Y) / TILE);
    if (pc < 0 || pc >= COLS || pr < 0 || pr >= ROWS) continue;
    if (isWall(pc, pr)) {
      // Allow if we're checking the wall tile itself
      if (pc === tc && pr === tr) return true;
      return false;
    }
  }
  return true;
}

// Update lit set for this frame based on forager position and vision radius
export function updatePassiveVision(
  vis: VisibilityMap,
  fx: number, fy: number,
  visionRadius: number
): void {
  const fc = Math.floor((fx - MAZE_X) / TILE);
  const fr = Math.floor((fy - MAZE_Y) / TILE);
  const tileRadius = Math.ceil(visionRadius / TILE) + 1;

  for (let r = Math.max(0, fr - tileRadius); r <= Math.min(ROWS - 1, fr + tileRadius); r++) {
    for (let c = Math.max(0, fc - tileRadius); c <= Math.min(COLS - 1, fc + tileRadius); c++) {
      const cx = MAZE_X + c * TILE + TILE / 2;
      const cy = MAZE_Y + r * TILE + TILE / 2;
      const ddx = cx - fx; const ddy = cy - fy;
      const d2 = ddx * ddx + ddy * ddy;
      if (d2 > visionRadius * visionRadius) continue;
      if (hasLineOfSight(fx, fy, c, r)) {
        vis.markLit(c, r);
      }
    }
  }
}

// Sonar flood: BFS through corridors up to E tiles, mark all lit
export function sonarFlood(
  vis: VisibilityMap,
  fc: number, fr: number,
  range: number,
  now: number
): Array<{c: number, r: number}> {
  const dist = corridorDistance(fc, fr, [], range);
  const revealed: Array<{c: number, r: number}> = [];
  for (const [k, d] of dist) {
    if (d > range) continue;
    const [c, r] = k.split(',').map(Number);
    vis.addSonarMark(c, r, now);
    revealed.push({ c, r });
  }
  return revealed;
}
