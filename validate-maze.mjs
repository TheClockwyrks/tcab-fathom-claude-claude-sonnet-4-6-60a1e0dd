const COLS = 36, ROWS = 18;
const FORAGER_START_COL = 17, FORAGER_START_ROW = 15;
const DEN_GATE_ROW = 7, WRAP_ROW = 9;

const RAW = [
  [ 1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1 ],
  [ 1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1 ],
  [ 1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,0,1,1,1,1,0,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1 ],
  [ 1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1 ],
  [ 1,0,1,0,1,1,0,1,1,0,1,0,1,1,0,1,1,0,0,1,1,0,1,1,0,1,0,1,1,0,1,1,0,1,0,1 ],
  [ 1,0,1,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,1,0,1 ],
  [ 1,0,1,1,1,0,1,1,1,0,1,1,0,1,0,1,0,0,0,1,0,1,0,1,1,0,1,1,1,0,1,1,1,1,0,1 ],
  [ 1,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,0,0,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,1 ],
  [ 1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,0,0,0,0,0,0,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1 ],
  [ 0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0 ],
  [ 1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,0,0,0,0,0,0,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1 ],
  [ 1,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,1 ],
  [ 1,0,1,1,0,1,1,0,1,0,1,1,0,0,0,0,0,0,0,0,0,0,0,0,1,1,0,1,1,0,1,1,0,1,0,1 ],
  [ 1,0,0,0,0,0,0,0,1,0,0,0,0,1,0,1,0,0,0,0,1,0,1,0,0,0,0,1,0,0,0,0,0,0,0,1 ],
  [ 1,0,1,0,1,1,0,1,1,0,1,0,1,1,0,1,1,0,0,1,1,0,1,1,0,1,0,1,1,0,1,1,0,1,0,1 ],
  [ 1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1 ],
  [ 1,0,1,1,0,1,0,1,1,0,1,1,0,1,0,1,1,0,0,1,1,0,1,0,1,1,0,1,1,0,1,1,0,1,0,1 ],
  [ 1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1 ],
];

const grid = RAW.map(r => [...r]);
// Apply den
for (let c = 14; c <= 21; c++) grid[7][c] = 1;
grid[7][17] = 0; grid[7][18] = 0;
for (let r = 8; r <= 10; r++) {
  grid[r][14] = 1; grid[r][21] = 1;
  for (let c = 15; c <= 20; c++) grid[r][c] = 0;
}
for (let c = 14; c <= 21; c++) grid[11][c] = 1;
grid[6][17] = 0; grid[6][18] = 0;
grid[WRAP_ROW][0] = 0; grid[WRAP_ROW][35] = 0;
grid[FORAGER_START_ROW][FORAGER_START_COL] = 0;
grid[FORAGER_START_ROW][35 - FORAGER_START_COL] = 0;

function isWall(c, r) {
  if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return true;
  return grid[r][c] === 1;
}
function isDen(c, r) { return c >= 15 && c <= 20 && r >= 8 && r <= 10; }

// Print
for (let r = 0; r < ROWS; r++) {
  let line = `r${r.toString().padStart(2,'0')}: `;
  for (let c = 0; c < COLS; c++) {
    if (r === FORAGER_START_ROW && c === FORAGER_START_COL) line += 'F';
    else if (!isWall(c,r)) line += '.';
    else line += '#';
  }
  console.log(line);
}

console.log('\nForager start open:', !isWall(FORAGER_START_COL, FORAGER_START_ROW));

// Check dead ends (no wrapping except at WRAP_ROW)
let deadEnds = [];
for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) {
    if (isWall(c, r)) continue;
    if (isDen(c, r)) continue;
    let openNeighbors = 0;
    for (const [dc, dr] of [[0,-1],[1,0],[0,1],[-1,0]]) {
      let nc = c + dc, nr = r + dr;
      if (r === WRAP_ROW && nc < 0) nc = COLS - 1;
      if (r === WRAP_ROW && nc >= COLS) nc = 0;
      if (!isWall(nc, nr) && !isDen(nc, nr)) openNeighbors++;
    }
    if (openNeighbors < 2) deadEnds.push(`(${c},${r})`);
  }
}
console.log(`Dead ends: ${deadEnds.length}`, deadEnds.join(' '));

// BFS connectivity from forager start (wrap only at WRAP_ROW)
const visited = new Set();
const queue = [[FORAGER_START_COL, FORAGER_START_ROW]];
visited.add(`${FORAGER_START_COL},${FORAGER_START_ROW}`);
while (queue.length) {
  const [c, r] = queue.shift();
  for (const [dc, dr] of [[0,-1],[1,0],[0,1],[-1,0]]) {
    let nc = c + dc, nr = r + dr;
    if (r === WRAP_ROW && nc < 0) nc = COLS - 1;
    if (r === WRAP_ROW && nc >= COLS) nc = 0;
    if (isWall(nc, nr)) continue;
    const k = `${nc},${nr}`;
    if (!visited.has(k)) { visited.add(k); queue.push([nc, nr]); }
  }
}
let allOpen = 0;
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (!isWall(c,r)) allOpen++;
const denOpen = 6*3; // 6 cols x 3 rows den interior
console.log(`Open: ${allOpen}, reachable: ${visited.size}, non-den reachable: ${[...visited].filter(k => { const [c,r] = k.split(',').map(Number); return !isDen(c,r); }).length}`);
console.log('Fully connected:', visited.size === allOpen - denOpen + (isDen(17,9) ? 0 : 0));

// 2x2 check
let twobytwo = [];
for (let r = 0; r < ROWS-1; r++) {
  for (let c = 0; c < COLS-1; c++) {
    if (!isWall(c,r) && !isWall(c+1,r) && !isWall(c,r+1) && !isWall(c+1,r+1)) {
      if (!isDen(c,r) && !isDen(c+1,r) && !isDen(c,r+1) && !isDen(c+1,r+1)) {
        twobytwo.push(`(${c},${r})`);
      }
    }
  }
}
console.log(`2x2 open blocks: ${twobytwo.length}`, twobytwo.join(' '));
