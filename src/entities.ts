// Forager, predators, drifter entity state and movement

import {
  COLS, ROWS, TILE, MAZE_X, MAZE_Y,
  isWall, isDenTile, isGateTile, WRAP_ROW,
  bfsDirection, tileCenter
} from './maze.js';

export type Dir = 0 | 1 | 2 | 3; // 0=up, 1=right, 2=down, 3=left
export const DIRS: Array<[number, number]> = [[0,-1],[1,0],[0,1],[-1,0]];

export const FORAGER_SPEED = 128; // px/s
export const FORAGER_START_COL = 17;
export const FORAGER_START_ROW = 15;

export class Forager {
  x: number; y: number;
  dir: Dir = 2; // facing down initially
  desiredDir: Dir = 2;
  moving = false;
  brightness = 0; // G in [0,1]
  visionRadius = 96;
  animFrame = 0;
  animTimer = 0;
  readonly ANIM_FPS = 9;

  constructor() {
    const { x, y } = tileCenter(FORAGER_START_COL, FORAGER_START_ROW);
    this.x = x; this.y = y;
  }

  reset(): void {
    const { x, y } = tileCenter(FORAGER_START_COL, FORAGER_START_ROW);
    this.x = x; this.y = y;
    this.dir = 2; this.desiredDir = 2;
    this.moving = false;
    this.brightness = 0; this.visionRadius = 96;
    this.animFrame = 0; this.animTimer = 0;
  }

  get col(): number { return Math.floor((this.x - MAZE_X) / TILE); }
  get row(): number { return Math.floor((this.y - MAZE_Y) / TILE); }

  get spriteFrameIndex(): number {
    // facing: 2=down(0,1), 0=up(2,3), 3=left(4,5), 1=right(6,7)
    const baseMap: Record<Dir, number> = { 2: 0, 0: 2, 3: 4, 1: 6 };
    return baseMap[this.dir] + (this.moving ? this.animFrame : 0);
  }

  update(dt: number, keys: Set<string>): void {
    // Brightness decay: G *= 0.5^(dt/0.9)
    this.brightness *= Math.pow(0.5, dt / 0.9);
    if (this.brightness < 0.001) this.brightness = 0;
    this.visionRadius = 96 + 64 * this.brightness;

    // Update desired dir from keys
    if (keys.has('ArrowUp') || keys.has('KeyW')) this.desiredDir = 0;
    else if (keys.has('ArrowRight') || keys.has('KeyD')) this.desiredDir = 1;
    else if (keys.has('ArrowDown') || keys.has('KeyS')) this.desiredDir = 2;
    else if (keys.has('ArrowLeft') || keys.has('KeyA')) this.desiredDir = 3;

    this._move(dt);

    // Animate
    if (this.moving) {
      this.animTimer += dt;
      if (this.animTimer >= 1 / this.ANIM_FPS) {
        this.animTimer -= 1 / this.ANIM_FPS;
        this.animFrame = 1 - this.animFrame;
      }
    } else {
      this.animFrame = 0;
    }
  }

  _move(dt: number): void {
    const speed = FORAGER_SPEED;
    const [ddx, ddy] = DIRS[this.dir];
    const [wdx, wdy] = DIRS[this.desiredDir];

    // Snap to tile center when close enough
    const tc = Math.round((this.x - MAZE_X - TILE / 2) / TILE);
    const tr = Math.round((this.y - MAZE_Y - TILE / 2) / TILE);
    const cx = MAZE_X + tc * TILE + TILE / 2;
    const cy = MAZE_Y + tr * TILE + TILE / 2;
    const distToCenter = Math.abs(this.x - cx) + Math.abs(this.y - cy);

    if (distToCenter < speed * dt + 1) {
      // At tile center: try desired dir
      this.x = cx; this.y = cy;
      const wc = tc + wdx; const wr = tr + wdy;
      // Wrap tunnel only at WRAP_ROW
      const wrapC = (tr === WRAP_ROW) ? (wc + COLS) % COLS : wc;
      if (!isWall(wrapC, wr) && !isDenTile(wrapC, wr)) {
        this.dir = this.desiredDir;
        this._step(dt, speed);
        return;
      }
      // Reverse always allowed
      const opposite = ((this.dir + 2) % 4) as Dir;
      if (this.desiredDir === opposite) {
        this.dir = this.desiredDir;
        this._step(dt, speed);
        return;
      }
      // Continue straight if possible
      const nc = tc + ddx; const nr = tr + ddy;
      const wrapNC = (tr === WRAP_ROW) ? (nc + COLS) % COLS : nc;
      if (!isWall(wrapNC, nr) && !isDenTile(wrapNC, nr)) {
        this._step(dt, speed);
        return;
      }
      // Stop
      this.moving = false;
    } else {
      this._step(dt, speed);
    }
  }

  _step(dt: number, speed: number): void {
    const [ddx, ddy] = DIRS[this.dir];
    let nx = this.x + ddx * speed * dt;
    let ny = this.y + ddy * speed * dt;
    // Wrap tunnel: only at WRAP_ROW, and only when moving horizontally
    if (this.row === WRAP_ROW && ddx !== 0) {
      if (nx < MAZE_X) nx = MAZE_X + COLS * TILE - TILE / 2;
      if (nx >= MAZE_X + COLS * TILE) nx = MAZE_X + TILE / 2;
    }
    // Wall collision
    const nc = Math.floor((nx - MAZE_X) / TILE);
    const nr = Math.floor((ny - MAZE_Y) / TILE);
    if (!isWall(nc, nr) && !isDenTile(nc, nr)) {
      this.x = nx; this.y = ny;
      this.moving = true;
    } else {
      // Snap back to tile center
      const tc = Math.round((this.x - MAZE_X - TILE / 2) / TILE);
      const tr = Math.round((this.y - MAZE_Y - TILE / 2) / TILE);
      this.x = MAZE_X + tc * TILE + TILE / 2;
      this.y = MAZE_Y + tr * TILE + TILE / 2;
      this.moving = false;
    }
  }

  eat(): void {
    this.brightness = Math.min(1, this.brightness + 0.34);
    this.visionRadius = 96 + 64 * this.brightness;
  }
}

export type PredatorType = 'lure' | 'listener' | 'flarefish';
export type PredatorState = 'den' | 'exiting' | 'patrol' | 'hunt';

export class Predator {
  type: PredatorType;
  x: number; y: number;
  dir: Dir = 2;
  state: PredatorState = 'den';
  fixCol = -1; fixRow = -1;
  lingerTimer = 0;
  speed: number;
  patrolSpeed: number;
  releaseTime: number;
  animFrame = 0;
  animTimer = 0;
  // Listener specific
  currentSpeed: number;
  // Flarefish specific
  flareTimer = 0;
  flareState: 'idle' | 'charge' | 'bloom' | 'fade' = 'idle';
  flareFrameTimer = 0;
  flareFrame = 0;
  // Lure specific
  lureAnimTimer = 0;
  lureAnimFrame = 0;
  // Sound mark (sonar emitted by listener)
  sonarTimer = 0;
  emittingSonar = false;
  sonarFrame = 0;
  sonarFrameTimer = 0;
  // Ink blind
  inkBlindTimer = 0;

  constructor(type: PredatorType, depth = 1) {
    this.type = type;
    const speedMult = Math.min(1.4, 1 + 0.08 * (depth - 1));
    const denCenter = tileCenter(17, 9);
    this.x = denCenter.x; this.y = denCenter.y;

    if (type === 'lure') {
      this.patrolSpeed = 116 * speedMult;
      this.speed = this.patrolSpeed;
      this.releaseTime = 0;
    } else if (type === 'listener') {
      this.patrolSpeed = 120 * speedMult;
      this.speed = this.patrolSpeed;
      this.releaseTime = 5;
    } else {
      this.patrolSpeed = 116 * speedMult;
      this.speed = this.patrolSpeed;
      this.releaseTime = 10;
    }
    this.currentSpeed = this.patrolSpeed;
  }

  reset(depth = 1): void {
    const speedMult = Math.min(1.4, 1 + 0.08 * (depth - 1));
    const denCenter = tileCenter(17, 9);
    this.x = denCenter.x; this.y = denCenter.y;
    this.dir = 2; this.state = 'den';
    this.fixCol = -1; this.fixRow = -1;
    this.lingerTimer = 0;
    this.animFrame = 0; this.animTimer = 0;
    this.lureAnimTimer = 0; this.lureAnimFrame = 0;
    this.sonarTimer = 0; this.emittingSonar = false;
    this.inkBlindTimer = 0;
    if (this.type === 'lure') {
      this.patrolSpeed = 116 * speedMult;
    } else if (this.type === 'listener') {
      this.patrolSpeed = 120 * speedMult;
    } else {
      this.patrolSpeed = 116 * speedMult;
      this.flareTimer = 0;
      this.flareState = 'idle';
      this.flareFrame = 0;
    }
    this.speed = this.patrolSpeed;
    this.currentSpeed = this.patrolSpeed;
  }

  get col(): number { return Math.floor((this.x - MAZE_X) / TILE); }
  get row(): number { return Math.floor((this.y - MAZE_Y) / TILE); }

  get spriteFrameIndex(): number {
    if (this.type === 'lure') {
      if (this.state === 'patrol') {
        // lure-bob animation frames 8-13
        return 8 + (this.lureAnimFrame % 6);
      }
      const baseMap: Record<Dir, number> = { 2: 0, 0: 2, 3: 4, 1: 6 };
      return baseMap[this.dir] + this.animFrame;
    }
    const baseMap: Record<Dir, number> = { 2: 0, 0: 2, 3: 4, 1: 6 };
    return baseMap[this.dir] + this.animFrame;
  }

  update(dt: number, releaseTimer: number, foragerX: number, foragerY: number, foragerBrightness: number, sonarJustEmitted: boolean, inkClouds: InkCloud[]): void {
    // Update ink blindness
    if (this.inkBlindTimer > 0) this.inkBlindTimer -= dt;

    // Den state - wait for release
    if (this.state === 'den') {
      if (releaseTimer >= this.releaseTime) {
        this.state = 'exiting';
        this.dir = 0; // move up toward gate
      }
      return;
    }

    // Exiting den
    if (this.state === 'exiting') {
      this._moveToward(tileCenter(17, 6).x, tileCenter(17, 6).y, dt, this.patrolSpeed, true);
      if (this.row <= 6) {
        this.state = 'patrol';
      }
      return;
    }

    // Update animations
    this.animTimer += dt;
    if (this.animTimer >= 1 / 7) {
      this.animTimer = 0;
      this.animFrame = 1 - this.animFrame;
    }

    if (this.type === 'lure') {
      this.lureAnimTimer += dt;
      if (this.lureAnimTimer >= 1 / 6) {
        this.lureAnimTimer = 0;
        this.lureAnimFrame = (this.lureAnimFrame + 1) % 6;
      }
    }

    // Listener sonar emissions
    if (this.type === 'listener') {
      this.sonarTimer += dt;
      if (this.sonarTimer >= 3.0) {
        this.sonarTimer = 0;
        this.emittingSonar = true;
        this.sonarFrame = 0;
        this.sonarFrameTimer = 0;
      }
      if (this.emittingSonar) {
        this.sonarFrameTimer += dt;
        if (this.sonarFrameTimer >= 0.05) {
          this.sonarFrameTimer = 0;
          this.sonarFrame++;
          if (this.sonarFrame >= 8) this.emittingSonar = false;
        }
      }
    }

    // Flarefish flare cycle
    if (this.type === 'flarefish') {
      this.flareTimer += dt;
      if (this.flareState === 'idle' && this.flareTimer >= 7.0) {
        this.flareState = 'charge';
        this.flareFrame = 0;
        this.flareFrameTimer = 0;
      }
      if (this.flareState === 'charge') {
        this.flareFrameTimer += dt;
        const chargeFrameDur = 0.5 / 3;
        if (this.flareFrameTimer >= chargeFrameDur) {
          this.flareFrameTimer -= chargeFrameDur;
          this.flareFrame++;
          if (this.flareFrame >= 3) {
            this.flareState = 'bloom';
            this.flareFrame = 3;
          }
        }
      } else if (this.flareState === 'bloom') {
        this.flareFrameTimer += dt;
        const bloomFrameDur = 1.0 / 3;
        if (this.flareFrameTimer >= bloomFrameDur) {
          this.flareFrameTimer -= bloomFrameDur;
          this.flareFrame++;
          if (this.flareFrame >= 6) {
            this.flareState = 'fade';
            this.flareFrame = 6;
          }
        }
      } else if (this.flareState === 'fade') {
        this.flareFrameTimer += dt;
        if (this.flareFrameTimer >= 0.3) {
          this.flareFrameTimer = 0;
          this.flareFrame++;
          if (this.flareFrame >= 8) {
            this.flareState = 'idle';
            this.flareTimer = 0;
          }
        }
      }
    }

    const fxC = Math.floor((foragerX - MAZE_X) / TILE);
    const fxR = Math.floor((foragerY - MAZE_Y) / TILE);

    // Sensing logic
    let canSense = false;
    if (this.inkBlindTimer <= 0) {
      if (this.type === 'lure') {
        const detRange = 128 + 192 * foragerBrightness;
        const dx = foragerX - this.x; const dy = foragerY - this.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d <= detRange) {
          // Need line of sight
          canSense = this._hasLOS(foragerX, foragerY);
        }
      } else if (this.type === 'listener') {
        if (sonarJustEmitted) {
          canSense = true;
          this.lingerTimer = 5.0;
        }
        // Close range hearing: 2 tiles
        const dx = foragerX - this.x; const dy = foragerY - this.y;
        if (Math.sqrt(dx * dx + dy * dy) <= TILE * 2) canSense = true;
      } else if (this.type === 'flarefish') {
        // Only senses during bloom
        if (this.flareState === 'bloom' && this.flareFrame === 5) {
          const dx = foragerX - this.x; const dy = foragerY - this.y;
          if (Math.sqrt(dx * dx + dy * dy) <= 192) canSense = true;
        }
      }
    }

    if (canSense) {
      this.fixCol = fxC; this.fixRow = fxR;
      this.state = 'hunt';
      if (this.type === 'lure') this.lingerTimer = 2.0;
      else if (this.type === 'flarefish') this.lingerTimer = 4.0;
    }

    // State transitions
    if (this.state === 'hunt') {
      if (this.type !== 'listener' || !sonarJustEmitted) {
        if (this.type !== 'listener') this.lingerTimer -= dt;
      }
      if (this.type === 'listener') this.lingerTimer -= dt;
      if (this.lingerTimer <= 0) {
        this.state = 'patrol';
        this.fixCol = -1; this.fixRow = -1;
      }
    }

    // Check ink cloud blindness
    if (this.type !== 'listener') {
      for (const cloud of inkClouds) {
        const dx = this.x - cloud.x; const dy = this.y - cloud.y;
        if (Math.sqrt(dx * dx + dy * dy) <= cloud.radius) {
          this.inkBlindTimer = 0.5;
          if (this.state === 'hunt') {
            this.state = 'patrol';
            this.fixCol = -1; this.fixRow = -1;
          }
        }
        // Also blind if their line to forager passes through cloud
        // (simplified: check if cloud center is between predator and forager)
        const fx2 = foragerX - this.x; const fy2 = foragerY - this.y;
        const fDist = Math.sqrt(fx2 * fx2 + fy2 * fy2);
        if (fDist > 1) {
          const t = ((cloud.x - this.x) * fx2 + (cloud.y - this.y) * fy2) / (fDist * fDist);
          if (t >= 0 && t <= 1) {
            const projX = this.x + t * fx2; const projY = this.y + t * fy2;
            const cdx = projX - cloud.x; const cdy = projY - cloud.y;
            if (Math.sqrt(cdx * cdx + cdy * cdy) <= cloud.radius) {
              this.inkBlindTimer = 0.5;
              if (this.state === 'hunt') {
                this.state = 'patrol';
                this.fixCol = -1; this.fixRow = -1;
              }
            }
          }
        }
      }
    }

    // Movement
    if (this.state === 'patrol') {
      if (this.type === 'listener') {
        // Decelerate to patrol speed
        this.currentSpeed = Math.max(this.patrolSpeed, this.currentSpeed - 50 * dt);
      }
      this._patrol(dt);
    } else if (this.state === 'hunt') {
      if (this.type === 'listener') {
        // Accelerate toward top speed
        const topSpeed = this.patrolSpeed * (184 / 120);
        this.currentSpeed = Math.min(topSpeed, this.currentSpeed + 50 * dt);
      }
      this._hunt(dt, this.fixCol, this.fixRow);
    }
  }

  private _hasLOS(tx: number, ty: number): boolean {
    const dx = tx - this.x; const dy = ty - this.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 1) return true;
    const steps = Math.ceil(dist / (TILE * 0.4));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const px = this.x + dx * t; const py = this.y + dy * t;
      const pc = Math.floor((px - MAZE_X) / TILE);
      const pr = Math.floor((py - MAZE_Y) / TILE);
      if (pc < 0 || pc >= COLS || pr < 0 || pr >= ROWS) continue;
      if (isWall(pc, pr)) return false;
    }
    return true;
  }

  private _patrol(dt: number): void {
    const spd = this.type === 'listener' ? this.currentSpeed : this.speed;
    const tc = Math.round((this.x - MAZE_X - TILE / 2) / TILE);
    const tr = Math.round((this.y - MAZE_Y - TILE / 2) / TILE);
    const cx = MAZE_X + tc * TILE + TILE / 2;
    const cy = MAZE_Y + tr * TILE + TILE / 2;
    const distToCenter = Math.abs(this.x - cx) + Math.abs(this.y - cy);

    if (distToCenter < spd * dt + 1) {
      this.x = cx; this.y = cy;
      // Pick random non-reverse direction
      const dirs = [0, 1, 2, 3] as Dir[];
      const opposite = ((this.dir + 2) % 4) as Dir;
      const opts = dirs.filter(d => {
        const [dc, dr] = DIRS[d];
        const nc = (tr === WRAP_ROW) ? (tc + dc + COLS) % COLS : tc + dc;
        const nr = tr + dr;
        return !isWall(nc, nr) && !isDenTile(nc, nr) && d !== opposite;
      });
      if (opts.length > 0) {
        this.dir = opts[Math.floor(Math.random() * opts.length)];
      } else {
        const [odc, odr] = DIRS[opposite];
        const onc = (tr === WRAP_ROW) ? (tc + odc + COLS) % COLS : tc + odc;
        if (!isWall(onc, tr + odr)) this.dir = opposite;
      }
    }
    this._doStep(dt, spd);
  }

  private _hunt(dt: number, fc: number, fr: number): void {
    const spd = this.type === 'listener' ? this.currentSpeed : this.speed;
    const tc = Math.round((this.x - MAZE_X - TILE / 2) / TILE);
    const tr = Math.round((this.y - MAZE_Y - TILE / 2) / TILE);
    const cx = MAZE_X + tc * TILE + TILE / 2;
    const cy = MAZE_Y + tr * TILE + TILE / 2;
    const distToCenter = Math.abs(this.x - cx) + Math.abs(this.y - cy);

    if (distToCenter < spd * dt + 1) {
      this.x = cx; this.y = cy;

      // Listener can only turn at junctions if speed <= 130
      const canTurn = this.type !== 'listener' || this.currentSpeed <= 130;
      if (canTurn) {
        const bestDir = bfsDirection(tc, tr, fc, fr, false);
        if (bestDir) {
          const [dc, dr] = bestDir;
          const nd = DIRS.findIndex(([a, b]) => a === dc && b === dr) as Dir;
          if (nd >= 0) this.dir = nd;
        }
      }
    }
    this._doStep(dt, spd);
  }

  private _doStep(dt: number, spd: number): void {
    const [ddx, ddy] = DIRS[this.dir];
    let nx = this.x + ddx * spd * dt;
    let ny = this.y + ddy * spd * dt;
    // Wrap tunnel (only at WRAP_ROW, horizontal only)
    if (this.row === WRAP_ROW && ddx !== 0) {
      if (nx < MAZE_X) nx = MAZE_X + COLS * TILE - TILE / 2;
      if (nx >= MAZE_X + COLS * TILE) nx = MAZE_X + TILE / 2;
    }
    const nc = Math.floor((nx - MAZE_X) / TILE);
    const nr = Math.floor((ny - MAZE_Y) / TILE);
    if (!isWall(nc, nr) && !isDenTile(nc, nr)) {
      this.x = nx; this.y = ny;
    } else {
      // Snap
      const tc2 = Math.round((this.x - MAZE_X - TILE / 2) / TILE);
      const tr2 = Math.round((this.y - MAZE_Y - TILE / 2) / TILE);
      this.x = MAZE_X + tc2 * TILE + TILE / 2;
      this.y = MAZE_Y + tr2 * TILE + TILE / 2;
      // Force direction change on wall
      const dirs = [0, 1, 2, 3] as Dir[];
      const opts = dirs.filter(d => {
        const [dc, dr] = DIRS[d];
        const nc2 = (tr2 === WRAP_ROW) ? (tc2 + dc + COLS) % COLS : tc2 + dc;
        const nr2 = tr2 + dr;
        return !isWall(nc2, nr2) && !isDenTile(nc2, nr2);
      });
      if (opts.length > 0) {
        this.dir = opts[Math.floor(Math.random() * opts.length)];
      }
    }
  }

  private _moveToward(tx: number, ty: number, dt: number, spd: number, canUseDen: boolean): void {
    const tc = Math.round((this.x - MAZE_X - TILE / 2) / TILE);
    const tr = Math.round((this.y - MAZE_Y - TILE / 2) / TILE);
    const fc2 = Math.round((tx - MAZE_X - TILE / 2) / TILE);
    const fr2 = Math.round((ty - MAZE_Y - TILE / 2) / TILE);

    const cx = MAZE_X + tc * TILE + TILE / 2;
    const cy = MAZE_Y + tr * TILE + TILE / 2;
    const distToCenter = Math.abs(this.x - cx) + Math.abs(this.y - cy);

    if (distToCenter < spd * dt + 1) {
      this.x = cx; this.y = cy;
      const bestDir = bfsDirection(tc, tr, fc2, fr2, canUseDen);
      if (bestDir) {
        const nd = DIRS.findIndex(([a, b]) => a === bestDir[0] && b === bestDir[1]) as Dir;
        if (nd >= 0) this.dir = nd;
      }
    }
    this._doStep(dt, spd);
  }
}

export interface InkCloud {
  x: number; y: number;
  radius: number;
  timer: number;
  maxTimer: number;
}

export interface Drifter {
  x: number; y: number;
  dir: Dir;
  timer: number; // time alive
  maxTime: number;
  animFrame: number;
  animTimer: number;
  alive: boolean;
}
