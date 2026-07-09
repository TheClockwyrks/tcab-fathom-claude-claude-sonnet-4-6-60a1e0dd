// Generate valid Pac-Man-style maze
const COLS = 36, ROWS = 18;
const WRAP_ROW = 9, DEN_GATE_ROW = 7;
const FORAGER_START_COL = 17, FORAGER_START_ROW = 15;

const g = Array.from({length: ROWS}, () => new Array(COLS).fill(1));
const open = (c,r) => { if(c>=0&&c<COLS&&r>=0&&r<ROWS) g[r][c]=0; };
const hcor = (row,c1,c2) => { for(let c=c1;c<=c2;c++) open(c,row); };
const vcor = (col,r1,r2) => { for(let r=r1;r<=r2;r++) open(col,r); };

// Horizontal corridors
hcor(1, 1, 34);   // top
hcor(3, 1, 34);
hcor(5, 1, 12); hcor(5, 23, 34);   // split around den columns
hcor(7, 1, 13); hcor(7, 22, 34);   // den gate row
hcor(9, 1, 13); hcor(9, 22, 34);   // wrap row (+ edges below)
hcor(11, 1, 13); hcor(11, 22, 34);
hcor(13, 1, 34);
hcor(15, 1, 34);  // forager start row / bottom corridor

// Wrap tunnel edges
open(0, WRAP_ROW); open(35, WRAP_ROW);

// Vertical corridors — stop at row 15 to avoid 2x2 with any bottom row
const vcols = [1,4,7,10,13, 22,25,28,31,34]; // symmetric pairs
for (const col of vcols) vcor(col, 1, 15);

// Center vertical corridors (cols 16/19) - split around den
vcor(16, 1, 6);   // above den (rows 7-11 are den area)
vcor(16, 13, 15); // below den
vcor(19, 1, 6);
vcor(19, 13, 15);

// Gate corridor (just above gate)
open(17, 6); open(18, 6);

// Apply den structure
// Top wall row 7
for (let c = 14; c <= 21; c++) g[7][c] = 1;
g[7][17] = 0; g[7][18] = 0; // gate

// Den interior rows 8-10
for (let r = 8; r <= 10; r++) {
  for (let c = 15; c <= 20; c++) g[r][c] = 0;
  g[r][14] = 1; g[r][21] = 1;
}
// Den bottom wall row 11
for (let c = 14; c <= 21; c++) g[11][c] = 1;

// Solid borders
for (let c = 0; c < COLS; c++) { g[0][c] = 1; g[17][c] = 1; }
for (let r = 0; r < ROWS; r++) { g[r][0] = 1; g[r][35] = 1; }
g[WRAP_ROW][0] = 0; g[WRAP_ROW][35] = 0;

// Force forager start
g[FORAGER_START_ROW][FORAGER_START_COL] = 0;
g[FORAGER_START_ROW][35-FORAGER_START_COL] = 0;

// ---- Validation ----
const isWall = (c,r) => (c<0||c>=COLS||r<0||r>=ROWS||g[r][c]===1);
const isDen = (c,r) => c>=15&&c<=20&&r>=8&&r<=10;

// Print
for (let r = 0; r < ROWS; r++) {
  let s = `r${String(r).padStart(2,'0')}: `;
  for (let c = 0; c < COLS; c++)
    s += (r===FORAGER_START_ROW&&c===FORAGER_START_COL)?'F':isWall(c,r)?'#':'.';
  console.log(s);
}

const neighbors = (c, r, skipDen=true) => {
  let n = 0;
  for (const [dc,dr] of [[0,-1],[1,0],[0,1],[-1,0]]) {
    let nc=c+dc, nr=r+dr;
    if (r===WRAP_ROW&&nc<0) nc=COLS-1;
    if (r===WRAP_ROW&&nc>=COLS) nc=0;
    if (!isWall(nc,nr) && (!skipDen||!isDen(nc,nr))) n++;
  }
  return n;
};

const deadEnds = [];
for (let r=0;r<ROWS;r++) for (let c=0;c<COLS;c++) {
  if (!isWall(c,r)&&!isDen(c,r)&&neighbors(c,r)<2) deadEnds.push(`(${c},${r})`);
}
console.log('Dead ends:', deadEnds.length, deadEnds.join(' '));

const twobytwo = [];
for (let r=0;r<ROWS-1;r++) for (let c=0;c<COLS-1;c++) {
  if (!isWall(c,r)&&!isWall(c+1,r)&&!isWall(c,r+1)&&!isWall(c+1,r+1)) {
    if (!isDen(c,r)&&!isDen(c+1,r)&&!isDen(c,r+1)&&!isDen(c+1,r+1))
      twobytwo.push(`(${c},${r})`);
  }
}
console.log('2x2 blocks:', twobytwo.length, twobytwo.join(' '));

// BFS connectivity
const vis = new Set([`${FORAGER_START_COL},${FORAGER_START_ROW}`]);
const q = [[FORAGER_START_COL, FORAGER_START_ROW]];
while (q.length) {
  const [c,r] = q.shift();
  for (const [dc,dr] of [[0,-1],[1,0],[0,1],[-1,0]]) {
    let nc=c+dc, nr=r+dr;
    if (r===WRAP_ROW&&nc<0) nc=COLS-1;
    if (r===WRAP_ROW&&nc>=COLS) nc=0;
    if (isWall(nc,nr)) continue;
    const k=`${nc},${nr}`;
    if (!vis.has(k)) { vis.add(k); q.push([nc,nr]); }
  }
}
let allOpen=0;
for (let r=0;r<ROWS;r++) for (let c=0;c<COLS;c++) if (!isWall(c,r)) allOpen++;
console.log(`Open:${allOpen} Reachable:${vis.size}`);

// Output JS array for maze.ts
console.log('\nconst RAW: number[][] = [');
for (let r=0;r<ROWS;r++) console.log(`  [${g[r].join(',')}], // ${r}`);
console.log('];');
