// Canvas 2D renderer for Fathom

import { Sprites, getTintedFrame } from './assets.js';
import { VisibilityMap, TileVis } from './visibility.js';
import {
  COLS, ROWS, TILE, MAZE_X, MAZE_Y,
  isWall, isDenTile, isGateTile
} from './maze.js';
import { Forager, Predator, InkCloud, Drifter, DIRS } from './entities.js';

const W = 1280, H = 720;

export class Renderer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  sprites: Sprites;

  constructor(canvas: HTMLCanvasElement, sprites: Sprites) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.sprites = sprites;
    canvas.width = W;
    canvas.height = H;
    this._resize();
    window.addEventListener('resize', () => this._resize());
  }

  _resize(): void {
    const scaleX = window.innerWidth / W;
    const scaleY = window.innerHeight / H;
    const scale = Math.min(scaleX, scaleY);
    const cssW = W * scale;
    const cssH = H * scale;
    this.canvas.style.width = cssW + 'px';
    this.canvas.style.height = cssH + 'px';
  }

  clear(): void {
    this.ctx.fillStyle = '#03060c';
    this.ctx.fillRect(0, 0, W, H);
  }

  drawMaze(vis: VisibilityMap, plankton: Map<string, boolean>): void {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const px = MAZE_X + c * TILE;
        const py = MAZE_Y + r * TILE;
        const v = vis.getTileVis(c, r);

        if (v === 0) {
          // Unrevealed: fog
          ctx.drawImage(this.sprites.trench[17], px, py, TILE, TILE);
          continue;
        }

        const wall = isWall(c, r);
        const gate = isGateTile(c, r);

        if (gate) {
          ctx.globalAlpha = v === 1 ? 0.35 : 1.0;
          ctx.drawImage(this.sprites.trench[18], px, py, TILE, TILE);
          ctx.globalAlpha = 1.0;
        } else if (wall) {
          // Wall autotile: bitmask N=1,E=2,S=4,W=8
          let mask = 0;
          if (isWall(c, r - 1)) mask |= 1;
          if (isWall(c + 1, r)) mask |= 2;
          if (isWall(c, r + 1)) mask |= 4;
          if (isWall(c - 1, r)) mask |= 8;
          ctx.globalAlpha = v === 1 ? 0.35 : 1.0;
          ctx.drawImage(this.sprites.trench[mask], px, py, TILE, TILE);
          ctx.globalAlpha = 1.0;
        } else {
          // Floor
          ctx.globalAlpha = v === 1 ? 0.35 : 1.0;
          ctx.drawImage(this.sprites.trench[16], px, py, TILE, TILE);
          ctx.globalAlpha = 1.0;

          // Plankton
          const k = `${c},${r}`;
          if (plankton.has(k) && plankton.get(k)) {
            const cx2 = px + TILE / 2;
            const cy2 = py + TILE / 2;
            if (v === 2) {
              // Full glow
              ctx.beginPath();
              ctx.arc(cx2, cy2, 6, 0, Math.PI * 2);
              ctx.fillStyle = '#b8f5c8';
              ctx.fill();
              ctx.shadowColor = '#b8f5c8';
              ctx.shadowBlur = 8;
              ctx.fill();
              ctx.shadowBlur = 0;
            } else {
              // Dim remembered
              ctx.beginPath();
              ctx.arc(cx2, cy2, 4, 0, Math.PI * 2);
              ctx.globalAlpha = 0.3;
              ctx.fillStyle = '#b8f5c8';
              ctx.fill();
              ctx.globalAlpha = 1.0;
            }
          }
        }
      }
    }
  }

  drawForagerGlow(forager: Forager): void {
    const ctx = this.ctx;
    const { x, y, visionRadius, brightness } = forager;
    // Radial gradient for the forager's light pocket
    const grad = ctx.createRadialGradient(x, y, 0, x, y, visionRadius);
    grad.addColorStop(0, `rgba(70, 240, 224, ${0.08 + 0.08 * brightness})`);
    grad.addColorStop(0.4, `rgba(70, 240, 224, ${0.05 + 0.05 * brightness})`);
    grad.addColorStop(1, 'rgba(70, 240, 224, 0)');
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, visionRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }

  drawForager(forager: Forager): void {
    const ctx = this.ctx;
    const frame = this.sprites.glimmerfin[forager.spriteFrameIndex];
    ctx.imageSmoothingEnabled = false;
    // Glow around forager sprite
    ctx.shadowColor = '#46f0e0';
    ctx.shadowBlur = 10 + 8 * forager.brightness;
    ctx.drawImage(frame, forager.x - 16, forager.y - 16, TILE, TILE);
    ctx.shadowBlur = 0;
  }

  drawPredators(predators: Predator[], vis: VisibilityMap): void {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;

    for (const p of predators) {
      if (p.state === 'den') continue;

      // Check if predator is lit or sonar-marked
      const pc = p.col; const pr = p.row;
      const isVisible = vis.isLit(pc, pr);
      if (!isVisible) continue;

      // Draw predator sprite
      let sheet: HTMLImageElement[];
      let color: string;
      if (p.type === 'lure') {
        sheet = this.sprites.lanternjaw;
        color = '#ffd166';
      } else if (p.type === 'listener') {
        sheet = this.sprites.gloamfin;
        color = '#c46bff';
      } else {
        sheet = this.sprites.flarefish;
        color = '#ff7a59';
      }

      const frame = sheet[p.spriteFrameIndex];
      ctx.shadowColor = color;
      ctx.shadowBlur = 8;
      ctx.drawImage(frame, p.x - 16, p.y - 16, TILE, TILE);
      ctx.shadowBlur = 0;

      // Listener sonar effect
      if (p.type === 'listener' && p.emittingSonar) {
        this._drawSonarRing(p.x, p.y, p.sonarFrame, '#c46bff');
      }

      // Flarefish bloom effect
      if (p.type === 'flarefish' && p.flareState !== 'idle') {
        const bloomFrame = this.sprites.flareBloom[p.flareFrame];
        const bloomSize = 384; // scale so radius ~192px
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.85;
        ctx.drawImage(bloomFrame, p.x - bloomSize / 2, p.y - bloomSize / 2, bloomSize, bloomSize);
        ctx.globalAlpha = 1.0;
        ctx.globalCompositeOperation = 'source-over';
      }
    }
  }

  drawSonarEffect(x: number, y: number, frame: number): void {
    this._drawSonarRing(x, y, frame, '#5ef2ff');
  }

  private _drawSonarRing(x: number, y: number, frame: number, color: string): void {
    if (frame >= 8) return;
    const ctx = this.ctx;
    const img = this.sprites.sonarPulse[frame];
    const tinted = getTintedFrame(img, color);
    const size = 64 + frame * 40; // grows as frames progress
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = Math.max(0, 1 - frame / 8);
    ctx.drawImage(tinted, x - size / 2, y - size / 2, size, size);
    ctx.globalAlpha = 1.0;
    ctx.globalCompositeOperation = 'source-over';
  }

  drawInkClouds(clouds: InkCloud[]): void {
    const ctx = this.ctx;
    for (const cloud of clouds) {
      const alpha = (cloud.timer / cloud.maxTimer) * 0.85;
      const grad = ctx.createRadialGradient(cloud.x, cloud.y, 0, cloud.x, cloud.y, cloud.radius);
      grad.addColorStop(0, `rgba(11, 10, 31, ${alpha})`);
      grad.addColorStop(0.7, `rgba(11, 10, 31, ${alpha * 0.8})`);
      grad.addColorStop(1, `rgba(11, 10, 31, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cloud.x, cloud.y, cloud.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawDrifter(drifter: Drifter, vis: VisibilityMap): void {
    if (!drifter.alive) return;
    const dc = Math.floor((drifter.x - MAZE_X) / TILE);
    const dr = Math.floor((drifter.y - MAZE_Y) / TILE);
    if (!vis.isLit(dc, dr)) return;

    const ctx = this.ctx;
    // Draw as a glowing jelly (code-drawn)
    const alpha = Math.min(1, drifter.timer < 1 ? drifter.timer : drifter.maxTime - drifter.timer < 1 ? drifter.maxTime - drifter.timer : 1);
    ctx.globalAlpha = alpha;
    ctx.shadowColor = '#b8f5c8';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(drifter.x, drifter.y, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#e0fff0';
    ctx.fill();
    // Tentacles
    for (let i = 0; i < 4; i++) {
      const angle = (i / 4) * Math.PI * 2 + drifter.animFrame * 0.3;
      ctx.beginPath();
      ctx.moveTo(drifter.x + Math.cos(angle) * 6, drifter.y + Math.sin(angle) * 6);
      ctx.lineTo(drifter.x + Math.cos(angle) * 12, drifter.y + Math.sin(angle) * 14);
      ctx.strokeStyle = '#b8f5c8';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1.0;
  }

  drawHUD(
    score: number, lives: number, depth: number,
    sonarCooldown: number, sonarMaxCooldown: number,
    inkCooldown: number, inkMaxCooldown: number,
    modeLabel: string
  ): void {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;

    // Top strip background
    ctx.fillStyle = '#03060c';
    ctx.fillRect(0, 0, W, 80);
    ctx.fillRect(0, 656, W, 64);

    // Score
    ctx.font = 'bold 48px monospace';
    ctx.fillStyle = '#e6edf3';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(score).padStart(6, '0'), 80, 40);

    // Mode label
    ctx.font = '16px monospace';
    ctx.fillStyle = '#8a94a6';
    ctx.textAlign = 'right';
    ctx.fillText(modeLabel, W - 20, 20);
    ctx.textAlign = 'left';

    // Bottom strip
    // Lives: forager sprite icons
    const lifeFrame = this.sprites.glimmerfin[0];
    for (let i = 0; i < lives; i++) {
      ctx.drawImage(lifeFrame, 80 + i * 36, 668, 24, 24);
    }

    // Depth label
    ctx.font = '18px monospace';
    ctx.fillStyle = '#e6edf3';
    ctx.textAlign = 'right';
    ctx.fillText(`DEPTH ${depth}`, W - 20, 688);
    ctx.textAlign = 'left';

    // Sonar gauge
    const sonarReady = sonarCooldown <= 0;
    const sonarFill = sonarReady ? 1 : 1 - sonarCooldown / sonarMaxCooldown;
    this._drawGauge(ctx, W / 2 - 80, 668, 60, 16, sonarFill, '#5ef2ff', 'SONAR');

    // Ink gauge
    const inkReady = inkCooldown <= 0;
    const inkFill = inkReady ? 1 : 1 - inkCooldown / inkMaxCooldown;
    this._drawGauge(ctx, W / 2 + 20, 668, 60, 16, inkFill, '#8a7fff', 'INK');
  }

  private _drawGauge(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: number, color: string, label: string): void {
    ctx.strokeStyle = '#24506b';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
    if (fill > 0) {
      ctx.fillStyle = color;
      ctx.globalAlpha = fill >= 1 ? 1.0 : 0.6;
      ctx.fillRect(x + 1, y + 1, (w - 2) * fill, h - 2);
      ctx.globalAlpha = 1.0;
    }
    ctx.font = '10px monospace';
    ctx.fillStyle = fill >= 1 ? color : '#8a94a6';
    ctx.fillText(label, x, y - 3);
  }

  drawTitleScreen(selected: number): void {
    const ctx = this.ctx;
    this.clear();

    // Dark trench atmosphere behind
    ctx.fillStyle = '#03060c';
    ctx.fillRect(0, 0, W, H);

    // Subtle bioluminescent bg effect
    const grad = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, 500);
    grad.addColorStop(0, 'rgba(10, 20, 40, 0.8)');
    grad.addColorStop(1, 'rgba(3, 6, 12, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Title
    ctx.font = 'bold 96px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#46f0e0';
    ctx.shadowColor = '#46f0e0';
    ctx.shadowBlur = 30;
    ctx.fillText('FATHOM', W / 2, H / 2 - 140);
    ctx.shadowBlur = 0;

    // Tagline
    ctx.font = '24px monospace';
    ctx.fillStyle = '#8a94a6';
    ctx.fillText('HUNT IN THE DARK', W / 2, H / 2 - 80);

    // Menu items
    const items = ['DIVE', 'HOW TO PLAY'];
    items.forEach((item, i) => {
      const isSelected = i === selected;
      ctx.font = isSelected ? 'bold 32px monospace' : '28px monospace';
      ctx.fillStyle = isSelected ? '#46f0e0' : '#8a94a6';
      if (isSelected) {
        ctx.shadowColor = '#46f0e0';
        ctx.shadowBlur = 12;
      }
      ctx.fillText(item, W / 2, H / 2 + i * 56);
      ctx.shadowBlur = 0;
    });

    ctx.textAlign = 'left';
  }

  drawHowToPlay(): void {
    const ctx = this.ctx;
    this.clear();

    ctx.textAlign = 'center';
    ctx.font = 'bold 36px monospace';
    ctx.fillStyle = '#46f0e0';
    ctx.fillText('HOW TO PLAY', W / 2, 80);

    const lines = [
      ['CONTROLS', ''],
      ['', ''],
      ['MOVE', 'Arrow Keys or WASD'],
      ['SONAR PULSE', 'Space  (3.5s cooldown)'],
      ['INK', 'Shift  (8s cooldown)'],
      ['PAUSE', 'Esc or P'],
      ['', ''],
      ['THE PREDATORS', ''],
      ['', ''],
      ['THE LURE (amber)', 'Hunts your LIGHT — go dim, use ink'],
      ['THE LISTENER (violet)', 'Hunts SOUND — avoid pinging near it, juke it'],
      ['THE FLAREFISH (orange)', 'Hunts via FLARE — dodge its bloom, use ink'],
      ['', ''],
      ['SENSING', ''],
      ['', ''],
      ['Your light shows only what is in direct line of sight.', ''],
      ['Sonar floods through corridors around corners,', ''],
      ['but draws the Listener. Eat to brighten — but the', ''],
      ['Lure sees your glow.', ''],
      ['', ''],
      ['Press ENTER or SPACE to return', ''],
    ];

    ctx.font = '15px monospace';
    let y = 130;
    for (const [label, value] of lines) {
      if (label.startsWith('THE ') || label === 'CONTROLS' || label === 'SENSING') {
        ctx.fillStyle = '#5ef2ff';
        ctx.font = 'bold 16px monospace';
        ctx.fillText(label, W / 2, y);
        ctx.font = '15px monospace';
      } else if (value) {
        ctx.fillStyle = '#e6edf3';
        ctx.fillText(`${label}:  ${value}`, W / 2, y);
      } else if (label) {
        ctx.fillStyle = '#8a94a6';
        ctx.fillText(label, W / 2, y);
      }
      y += 20;
    }

    ctx.textAlign = 'left';
  }

  drawPauseOverlay(selected: number): void {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(3, 6, 12, 0.75)';
    ctx.fillRect(0, 0, W, H);

    ctx.textAlign = 'center';
    ctx.font = 'bold 48px monospace';
    ctx.fillStyle = '#46f0e0';
    ctx.shadowColor = '#46f0e0';
    ctx.shadowBlur = 15;
    ctx.fillText('PAUSED', W / 2, H / 2 - 100);
    ctx.shadowBlur = 0;

    const items = ['RESUME', 'RESTART', 'QUIT TO MENU'];
    items.forEach((item, i) => {
      const isSel = i === selected;
      ctx.font = isSel ? 'bold 28px monospace' : '24px monospace';
      ctx.fillStyle = isSel ? '#46f0e0' : '#8a94a6';
      if (isSel) { ctx.shadowColor = '#46f0e0'; ctx.shadowBlur = 8; }
      ctx.fillText(item, W / 2, H / 2 - 20 + i * 50);
      ctx.shadowBlur = 0;
    });
    ctx.textAlign = 'left';
  }

  drawGameOver(score: number, depth: number, selected: number): void {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(3, 6, 12, 0.9)';
    ctx.fillRect(0, 0, W, H);

    ctx.textAlign = 'center';

    ctx.font = 'bold 72px monospace';
    ctx.fillStyle = '#ff7a59';
    ctx.shadowColor = '#ff7a59';
    ctx.shadowBlur = 20;
    ctx.fillText('GAME OVER', W / 2, H / 2 - 180);
    ctx.shadowBlur = 0;

    ctx.font = 'bold 36px monospace';
    ctx.fillStyle = '#e6edf3';
    ctx.fillText(`SCORE: ${score}`, W / 2, H / 2 - 80);

    ctx.font = '28px monospace';
    ctx.fillStyle = '#8a94a6';
    ctx.fillText(`DEPTH REACHED: ${depth}`, W / 2, H / 2 - 30);

    const items = ['PLAY AGAIN', 'MENU'];
    items.forEach((item, i) => {
      const isSel = i === selected;
      ctx.font = isSel ? 'bold 32px monospace' : '28px monospace';
      ctx.fillStyle = isSel ? '#46f0e0' : '#8a94a6';
      if (isSel) { ctx.shadowColor = '#46f0e0'; ctx.shadowBlur = 10; }
      ctx.fillText(item, W / 2, H / 2 + 60 + i * 56);
      ctx.shadowBlur = 0;
    });
    ctx.textAlign = 'left';
  }

  drawDiveCountdown(countdown: number): void {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    const n = Math.ceil(countdown);
    ctx.font = 'bold 80px monospace';
    ctx.fillStyle = '#46f0e0';
    ctx.shadowColor = '#46f0e0';
    ctx.shadowBlur = 20;
    ctx.globalAlpha = Math.min(1, countdown % 1 + 0.3);
    if (countdown > 0) {
      ctx.fillText(String(n), W / 2, H / 2);
    } else {
      ctx.font = 'bold 48px monospace';
      ctx.fillText('DIVE!', W / 2, H / 2);
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    ctx.textAlign = 'left';
  }

  drawTrenchCleared(depth: number): void {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(3, 6, 12, 0.85)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.font = 'bold 56px monospace';
    ctx.fillStyle = '#46f0e0';
    ctx.shadowColor = '#46f0e0';
    ctx.shadowBlur = 20;
    ctx.fillText(`DEPTH ${depth} CLEARED`, W / 2, H / 2 - 30);
    ctx.font = '28px monospace';
    ctx.fillStyle = '#8a94a6';
    ctx.shadowBlur = 0;
    ctx.fillText('DESCENDING DEEPER...', W / 2, H / 2 + 40);
    ctx.textAlign = 'left';
  }

  drawDiveBanner(depth: number): void {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    ctx.font = 'bold 36px monospace';
    ctx.fillStyle = '#5ef2ff';
    ctx.shadowColor = '#5ef2ff';
    ctx.shadowBlur = 12;
    ctx.fillText(`DEPTH ${depth}`, W / 2, H / 2 - 60);
    ctx.font = '24px monospace';
    ctx.fillStyle = '#8a94a6';
    ctx.shadowBlur = 0;
    ctx.fillText('DIVE', W / 2, H / 2 - 20);
    ctx.textAlign = 'left';
  }
}
