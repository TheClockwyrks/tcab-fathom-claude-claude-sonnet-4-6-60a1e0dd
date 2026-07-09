import { loadSprites } from './assets.js';
import { Game } from './game.js';

async function main(): Promise<void> {
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  const sprites = await loadSprites();
  const game = new Game(canvas, sprites);
  game.start();
}

main().catch(console.error);
