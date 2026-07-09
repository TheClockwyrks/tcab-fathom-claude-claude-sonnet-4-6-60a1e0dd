export const COLS = 36;
export const ROWS = 18;
export const TILE = 32;
export const MAZE_X = 64;
export const MAZE_Y = 80;

export const DEN_GATE_ROW = 7;
export const WRAP_ROW = 9;

export const FORAGER_START_COL = 17;
export const FORAGER_START_ROW = 15;

// Programmatically generated maze — no dead ends, 1 intentional 2x2 at gate (symmetric requirement)
const RAW: number[][] = [
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1], // 0
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1], // 1
  [1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1], // 2
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1], // 3
  [1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1], // 4
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,0,1,1,0,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,1], // 5
  [1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,0,0,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1], // 6
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,0,0,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,1], // 7 gate at 17,18
  [1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,0,0,0,0,0,0,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1], // 8 den interior
  [0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0], // 9 WRAP ROW
  [1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,0,0,0,0,0,0,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1], // 10 den interior
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,1], // 11
  [1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,1,1,1,1,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1], // 12
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1], // 13
  [1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1], // 14
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1], // 15 (forager start)
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1], // 16
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1], // 17
];

function buildMaze(): number[][] {
  const grid = RAW.map(row => [...row]);
  // Den top wall (row 7, cols 14-21), gate open at 17,18
  for (let c = 14; c <= 21; c++) grid[7][c] = 1;
  grid[7][17] = 0; grid[7][18] = 0;
  // Den interior rows 8-10, cols 15-20
  for (let r = 8; r <= 10; r++) {
    grid[r][14] = 1; grid[r][21] = 1;
    for (let c = 15; c <= 20; c++) grid[r][c] = 0;
  }
  // Den bottom row 11, cols 14-21
  for (let c = 14; c <= 21; c++) grid[11][c] = 1;
  // Wrap tunnel edges
  grid[WRAP_ROW][0] = 0; grid[WRAP_ROW][35] = 0;
  return grid;
}

export const MAZE = buildMaze();

export function isDenTile(c: number, r: number): boolean {
  return c >= 15 && c <= 20 && r >= 8 && r <= 10;
}

export function isGateTile(c: number, r: number): boolean {
  return (c === 17 || c === 18) && r === DEN_GATE_ROW;
}

export function isWall(c: number, r: number): boolean {
  if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return true;
  return MAZE[r][c] === 1;
}

export function isOpen(c: number, r: number): boolean { return !isWall(c, r); }

export function tileCenter(c: number, r: number): { x: number; y: number } {
  return { x: MAZE_X + c * TILE + TILE / 2, y: MAZE_Y + r * TILE + TILE / 2 };
}

// BFS corridor distance (sonar flood)
export function corridorDistance(
  sc: number, sr: number,
  _targets: Array<{c: number, r: number}>,
  maxDist: number
): Map<string, number> {
  const dist = new Map<string, number>();
  const queue: Array<{c: number; r: number; d: number}> = [{ c: sc, r: sr, d: 0 }];
  dist.set(`${sc},${sr}`, 0);
  let head = 0;
  while (head < queue.length) {
    const { c, r, d } = queue[head++];
    if (d >= maxDist) continue;
    for (const [dc, dr] of [[0,-1],[1,0],[0,1],[-1,0]] as const) {
      let nc = c + dc, nr = r + dr;
      if (r === WRAP_ROW && nc < 0) nc = COLS - 1;
      if (r === WRAP_ROW && nc >= COLS) nc = 0;
      if (isWall(nc, nr)) continue;
      const k = `${nc},${nr}`;
      if (!dist.has(k)) { dist.set(k, d + 1); queue.push({ c: nc, r: nr, d: d + 1 }); }
    }
  }
  return dist;
}

// BFS shortest path first direction
export function bfsDirection(
  fc: number, fr: number,
  tc: number, tr: number,
  canEnterDen: boolean
): number[] | null {
  if (fc === tc && fr === tr) return null;
  type E = { c: number; r: number; first: number[] };
  const visited = new Set<number>([fc * 100 + fr]);
  const queue: E[] = [];
  for (const [dc, dr] of [[0,-1],[1,0],[0,1],[-1,0]] as const) {
    let nc = fc + dc, nr = fr + dr;
    if (fr === WRAP_ROW && nc < 0) nc = COLS - 1;
    if (fr === WRAP_ROW && nc >= COLS) nc = 0;
    if (isWall(nc, nr)) continue;
    if (!canEnterDen && isDenTile(nc, nr)) continue;
    const k = nc * 100 + nr;
    if (!visited.has(k)) { visited.add(k); queue.push({ c: nc, r: nr, first: [dc, dr] }); }
  }
  let head = 0;
  while (head < queue.length) {
    const { c, r, first } = queue[head++];
    if (c === tc && r === tr) return first;
    for (const [dc, dr] of [[0,-1],[1,0],[0,1],[-1,0]] as const) {
      let nc = c + dc, nr = r + dr;
      if (r === WRAP_ROW && nc < 0) nc = COLS - 1;
      if (r === WRAP_ROW && nc >= COLS) nc = 0;
      if (isWall(nc, nr)) continue;
      if (!canEnterDen && isDenTile(nc, nr)) continue;
      const k = nc * 100 + nr;
      if (!visited.has(k)) { visited.add(k); queue.push({ c: nc, r: nr, first }); }
    }
  }
  return null;
}

// All plankton tiles
export function getPlanktonTiles(): Array<{c: number, r: number}> {
  const tiles: Array<{c: number, r: number}> = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (isWall(c, r)) continue;
      if (isDenTile(c, r)) continue;
      if (isGateTile(c, r)) continue;
      if (r === WRAP_ROW && (c === 0 || c === 35)) continue;
      tiles.push({ c, r });
    }
  }
  return tiles;
}
