// Fathom — Main game state machine

import { Sprites } from './assets.js';
import { Renderer } from './renderer.js';
import { VisibilityMap, updatePassiveVision, sonarFlood } from './visibility.js';
import {
  COLS, ROWS, TILE, MAZE_X, MAZE_Y,
  isWall, isDenTile, isGateTile, WRAP_ROW, getPlanktonTiles, bfsDirection, tileCenter
} from './maze.js';
import { Forager, Predator, InkCloud, Drifter, DIRS, Dir, FORAGER_START_COL, FORAGER_START_ROW } from './entities.js';
import { sfxEat, sfxSonar, sfxInk, sfxCaught, sfxDescend, sfxPredatorPulse, sfxFlare, initAudio } from './audio.js';

type GameState = 'title' | 'howtoplay' | 'dive' | 'playing' | 'paused' | 'gameover' | 'trenchcleared';

const FIXED_DT = 1 / 120;
const SONAR_COOLDOWN = 3.5;
const INK_COOLDOWN = 8.0;
const SONAR_MARK_DUR = 1.5;
const DEN_CENTER_COL = 17;
const DEN_CENTER_ROW = 9;

export class Game {
  private renderer: Renderer;
  private sprites: Sprites;
  private vis: VisibilityMap;
  private forager: Forager;
  private predators: Predator[];
  private plankton: Map<string, boolean>;
  private totalPlankton = 0;
  private inkClouds: InkCloud[];
  private drifter: Drifter;
  private drifterSpawnTimer = 0;
  private drifterSpawnInterval = 25;

  private state: GameState = 'title';
  private score = 0;
  private lives = 3;
  private depth = 1;

  private sonarCooldown = 0;
  private inkCooldown = 0;

  private releaseTimer = 0;
  private diveTimer = 0;
  private diveDuration = 3.0;
  private trenchClearedTimer = 0;

  private menuSelected = 0;
  private pauseSelected = 0;
  private gameoverSelected = 0;

  private keys = new Set<string>();
  private keyJustPressed = new Set<string>();

  private sonarActive = false;
  private sonarFrame = 0;
  private sonarFrameTimer = 0;
  private sonarX = 0; private sonarY = 0;

  private accum = 0;
  private lastTime = 0;
  private sonarJustEmitted = false;

  private gameTime = 0;

  constructor(canvas: HTMLCanvasElement, sprites: Sprites) {
    this.sprites = sprites;
    this.renderer = new Renderer(canvas, sprites);
    this.vis = new VisibilityMap();
    this.forager = new Forager();
    this.predators = [
      new Predator('lure', 1),
      new Predator('listener', 1),
      new Predator('flarefish', 1),
    ];
    this.plankton = new Map();
    this.inkClouds = [];
    this.drifter = this._makeDrifter();

    this._setupInput();
    this._initTrench();
  }

  private _makeDrifter(): Drifter {
    return {
      x: tileCenter(DEN_CENTER_COL, 6).x,
      y: tileCenter(DEN_CENTER_COL, 6).y,
      dir: 2 as Dir,
      timer: 0, maxTime: 12,
      animFrame: 0, animTimer: 0,
      alive: false,
    };
  }

  private _initTrench(): void {
    this.vis.reset();
    this.plankton.clear();
    const tiles = getPlanktonTiles();
    for (const { c, r } of tiles) {
      this.plankton.set(`${c},${r}`, true);
    }
    this.totalPlankton = tiles.length;
    this.forager.reset();
    for (const p of this.predators) p.reset(this.depth);
    this.inkClouds = [];
    this.drifter = this._makeDrifter();
    this.drifterSpawnTimer = 0;
    this.releaseTimer = 0;
    this.sonarCooldown = 0;
    this.inkCooldown = 0;
    this.sonarActive = false;
  }

  private _resetForLife(): void {
    this.forager.reset();
    for (const p of this.predators) p.reset(this.depth);
    this.inkClouds = [];
    this.drifter.alive = false;
    this.releaseTimer = 0;
    this.sonarActive = false;
  }

  private _setupInput(): void {
    window.addEventListener('keydown', e => {
      if (!this.keys.has(e.code)) {
        this.keyJustPressed.add(e.code);
        // Init audio on first keypress
        initAudio();
      }
      this.keys.add(e.code);
      e.preventDefault();
    });
    window.addEventListener('keyup', e => {
      this.keys.delete(e.code);
    });
  }

  start(): void {
    this.lastTime = performance.now();
    requestAnimationFrame(t => this._loop(t));
  }

  private _loop(now: number): void {
    const dt = Math.min((now - this.lastTime) / 1000, 0.1);
    this.lastTime = now;

    this._handleMenuInput();

    if (this.state === 'playing') {
      this.accum += dt;
      while (this.accum >= FIXED_DT) {
        this._tick(FIXED_DT);
        this.accum -= FIXED_DT;
      }
    } else if (this.state === 'dive') {
      this.diveTimer -= dt;
      if (this.diveTimer <= -0.5) {
        this.state = 'playing';
      }
    } else if (this.state === 'trenchcleared') {
      this.trenchClearedTimer -= dt;
      if (this.trenchClearedTimer <= 0) {
        this.depth++;
        this._initTrench();
        this.diveTimer = this.diveDuration;
        this.state = 'dive';
      }
    }

    this._render();
    this.keyJustPressed.clear();
    requestAnimationFrame(t => this._loop(t));
  }

  private _handleMenuInput(): void {
    const confirm = this.keyJustPressed.has('Enter') || this.keyJustPressed.has('Space');
    const up = this.keyJustPressed.has('ArrowUp') || this.keyJustPressed.has('KeyW');
    const down = this.keyJustPressed.has('ArrowDown') || this.keyJustPressed.has('KeyS');
    const esc = this.keyJustPressed.has('Escape') || this.keyJustPressed.has('KeyP');

    if (this.state === 'title') {
      if (up) this.menuSelected = Math.max(0, this.menuSelected - 1);
      if (down) this.menuSelected = Math.min(1, this.menuSelected + 1);
      if (confirm) {
        if (this.menuSelected === 0) this._startGame();
        else this.state = 'howtoplay';
      }
    } else if (this.state === 'howtoplay') {
      if (confirm || esc) this.state = 'title';
    } else if (this.state === 'playing') {
      if (esc) {
        this.state = 'paused';
        this.pauseSelected = 0;
      }
      if (this.keyJustPressed.has('KeyP')) {
        this.state = 'paused';
        this.pauseSelected = 0;
      }
    } else if (this.state === 'paused') {
      if (up) this.pauseSelected = Math.max(0, this.pauseSelected - 1);
      if (down) this.pauseSelected = Math.min(2, this.pauseSelected + 1);
      if (confirm) {
        if (this.pauseSelected === 0) this.state = 'playing';
        else if (this.pauseSelected === 1) { this._startGame(); }
        else { this.state = 'title'; this.menuSelected = 0; }
      }
      if (esc) this.state = 'playing';
    } else if (this.state === 'gameover') {
      if (up) this.gameoverSelected = Math.max(0, this.gameoverSelected - 1);
      if (down) this.gameoverSelected = Math.min(1, this.gameoverSelected + 1);
      if (confirm) {
        if (this.gameoverSelected === 0) this._startGame();
        else { this.state = 'title'; this.menuSelected = 0; }
      }
    }
  }

  private _startGame(): void {
    this.score = 0; this.lives = 3; this.depth = 1;
    this._initTrench();
    this.diveTimer = this.diveDuration;
    this.state = 'dive';
  }

  private _tick(dt: number): void {
    this.gameTime += dt;
    this.sonarJustEmitted = false;

    // Cooldowns
    if (this.sonarCooldown > 0) this.sonarCooldown -= dt;
    if (this.inkCooldown > 0) this.inkCooldown -= dt;
    this.releaseTimer += dt;

    // Forager input & movement
    this.forager.update(dt, this.keys);

    // Sonar
    if (this.keyJustPressed.has('Space') && this.sonarCooldown <= 0) {
      this._emitSonar();
    }

    // Ink
    if ((this.keyJustPressed.has('ShiftLeft') || this.keyJustPressed.has('ShiftRight')) && this.inkCooldown <= 0) {
      this._releaseInk();
    }

    // Update predators
    const sonarThisFrame = this.sonarJustEmitted;
    for (const p of this.predators) {
      p.update(dt, this.releaseTimer, this.forager.x, this.forager.y, this.forager.brightness, sonarThisFrame, this.inkClouds);
    }

    // Ink clouds
    for (const cloud of this.inkClouds) {
      cloud.timer -= dt;
    }
    this.inkClouds = this.inkClouds.filter(c => c.timer > 0);

    // Drifter
    this._updateDrifter(dt);

    // Visibility
    this.vis.beginFrame();
    this.vis.purgeSonarMarks(this.gameTime, SONAR_MARK_DUR);
    updatePassiveVision(this.vis, this.forager.x, this.forager.y, this.forager.visionRadius);

    // Flarefish reveal
    for (const p of this.predators) {
      if (p.type === 'flarefish' && p.flareState === 'bloom') {
        const fc2 = p.col; const fr2 = p.row;
        const flareTileRadius = Math.ceil(192 / TILE) + 1;
        for (let r2 = Math.max(0, fr2 - flareTileRadius); r2 <= Math.min(ROWS - 1, fr2 + flareTileRadius); r2++) {
          for (let c2 = Math.max(0, fc2 - flareTileRadius); c2 <= Math.min(COLS - 1, fc2 + flareTileRadius); c2++) {
            const ddx = (c2 - fc2) * TILE; const ddy = (r2 - fr2) * TILE;
            if (ddx * ddx + ddy * ddy <= 192 * 192) {
              this.vis.reveal(c2, r2);
              this.vis.markLit(c2, r2);
            }
          }
        }
      }
    }

    // Sonar effect animation
    if (this.sonarActive) {
      this.sonarFrameTimer += dt;
      if (this.sonarFrameTimer >= 0.06) {
        this.sonarFrameTimer -= 0.06;
        this.sonarFrame++;
        if (this.sonarFrame >= 8) this.sonarActive = false;
      }
    }

    // Eat plankton
    const fc = this.forager.col; const fr = this.forager.row;
    const pk = `${fc},${fr}`;
    if (this.plankton.get(pk) === true) {
      this.plankton.set(pk, false);
      this.score += 10;
      this.forager.eat();
      sfxEat();
    }

    // Eat drifter
    if (this.drifter.alive) {
      const dc = Math.floor((this.drifter.x - MAZE_X) / TILE);
      const dr = Math.floor((this.drifter.y - MAZE_Y) / TILE);
      if (dc === fc && dr === fr) {
        this.score += 200;
        this.drifter.alive = false;
      }
    }

    // Check trench cleared
    const eaten = Array.from(this.plankton.values()).filter(v => !v).length;
    if (eaten >= this.totalPlankton) {
      this.score += 500;
      sfxDescend();
      this.trenchClearedTimer = 2.5;
      this.state = 'trenchcleared';
      return;
    }

    // Contact check
    for (const p of this.predators) {
      if (p.state === 'den' || p.state === 'exiting') continue;
      const dx = p.x - this.forager.x; const dy = p.y - this.forager.y;
      if (Math.sqrt(dx * dx + dy * dy) < 14) {
        this._loseLife();
        return;
      }
    }

    // Drifter spawn
    if (!this.drifter.alive) {
      this.drifterSpawnTimer += dt;
      if (this.drifterSpawnTimer >= this.drifterSpawnInterval) {
        this._spawnDrifter();
        this.drifterSpawnTimer = 0;
      }
    }
  }

  private _emitSonar(): void {
    this.sonarCooldown = SONAR_COOLDOWN;
    this.sonarJustEmitted = true;
    const fc = this.forager.col; const fr = this.forager.row;
    const sonarRange = Math.max(5, 9 - (this.depth - 1));
    sonarFlood(this.vis, fc, fr, sonarRange, this.gameTime);
    this.sonarActive = true;
    this.sonarFrame = 0;
    this.sonarFrameTimer = 0;
    this.sonarX = this.forager.x;
    this.sonarY = this.forager.y;
    sfxSonar();
  }

  private _releaseInk(): void {
    this.inkCooldown = INK_COOLDOWN;
    this.inkClouds.push({
      x: this.forager.x, y: this.forager.y,
      radius: 80, timer: 3.0, maxTimer: 3.0,
    });
    sfxInk();
  }

  private _loseLife(): void {
    this.lives--;
    sfxCaught();
    if (this.lives <= 0) {
      this.state = 'gameover';
      this.gameoverSelected = 0;
    } else {
      this._resetForLife();
      this.diveTimer = this.diveDuration;
      this.state = 'dive';
    }
  }

  private _spawnDrifter(): void {
    this.drifter = {
      x: tileCenter(DEN_CENTER_COL, 6).x,
      y: tileCenter(DEN_CENTER_COL, 6).y,
      dir: 0 as Dir,
      timer: 0, maxTime: 12,
      animFrame: 0, animTimer: 0,
      alive: true,
    };
  }

  private _updateDrifter(dt: number): void {
    if (!this.drifter.alive) return;
    const d = this.drifter;
    d.timer += dt;
    d.animTimer += dt;
    if (d.animTimer >= 0.1) { d.animTimer = 0; d.animFrame++; }
    if (d.timer >= d.maxTime) { d.alive = false; return; }

    const spd = 64;
    const dc = Math.floor((d.x - MAZE_X) / TILE);
    const dr = Math.floor((d.y - MAZE_Y) / TILE);
    const cx = MAZE_X + dc * TILE + TILE / 2;
    const cy = MAZE_Y + dr * TILE + TILE / 2;
    const distToCenter = Math.abs(d.x - cx) + Math.abs(d.y - cy);

    if (distToCenter < spd * dt + 1) {
      d.x = cx; d.y = cy;
      // Pick random open direction (no reverse preference)
      const dirs = [0, 1, 2, 3] as Dir[];
      const opposite = ((d.dir + 2) % 4) as Dir;
      const opts = dirs.filter(dd => {
        const [ddc, ddr] = DIRS[dd];
        const nc = (dc + ddc + COLS) % COLS;
        const nr = dr + ddr;
        return !isWall(nc, nr) && !isDenTile(nc, nr) && dd !== opposite;
      });
      d.dir = opts.length > 0 ? opts[Math.floor(Math.random() * opts.length)] : opposite;
    }

    const [ddx, ddy] = DIRS[d.dir];
    d.x += ddx * spd * dt;
    d.y += ddy * spd * dt;
  }

  private _render(): void {
    const r = this.renderer;

    if (this.state === 'title') {
      r.drawTitleScreen(this.menuSelected);
      return;
    }
    if (this.state === 'howtoplay') {
      r.drawHowToPlay();
      return;
    }
    if (this.state === 'gameover') {
      r.clear();
      r.drawGameOver(this.score, this.depth, this.gameoverSelected);
      return;
    }

    // In-trench render (playing, dive, paused, trenchcleared)
    r.clear();
    r.drawMaze(this.vis, this.plankton);
    r.drawForagerGlow(this.forager);
    r.drawInkClouds(this.inkClouds);
    r.drawDrifter(this.drifter, this.vis);
    r.drawPredators(this.predators, this.vis);
    r.drawForager(this.forager);

    if (this.sonarActive) {
      r.drawSonarEffect(this.sonarX, this.sonarY, this.sonarFrame);
    }

    r.drawHUD(
      this.score, this.lives, this.depth,
      this.sonarCooldown, SONAR_COOLDOWN,
      this.inkCooldown, INK_COOLDOWN,
      'TRENCH'
    );

    if (this.state === 'dive') {
      r.drawDiveBanner(this.depth);
      r.drawDiveCountdown(this.diveTimer);
    } else if (this.state === 'paused') {
      r.drawPauseOverlay(this.pauseSelected);
    } else if (this.state === 'trenchcleared') {
      r.drawTrenchCleared(this.depth);
    }
  }
}
