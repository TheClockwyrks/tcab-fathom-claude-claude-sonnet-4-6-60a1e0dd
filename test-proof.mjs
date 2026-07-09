// Playwright verification and proof capture
import { chromium } from 'playwright';
import { createServer } from 'http';
import { readFileSync, existsSync } from 'fs';
import { join, extname } from 'path';
import { fileURLToPath } from 'url';
import { mkdir } from 'fs/promises';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

const MIME = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

function serve(root, port, basePath) {
  return new Promise(resolve => {
    const server = createServer((req, res) => {
      let url = req.url;
      // Strip basePath prefix
      if (url.startsWith(basePath)) {
        url = url.slice(basePath.length);
      }
      if (!url || url === '/') url = '/index.html';
      const filePath = join(root, url);
      try {
        const data = readFileSync(filePath);
        const ext = extname(filePath);
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
        res.end(data);
      } catch {
        res.writeHead(404); res.end('Not found: ' + filePath);
      }
    });
    server.listen(port, () => resolve(server));
  });
}

async function main() {
  await mkdir('proof', { recursive: true });

  const BASE_PATH = '/sub/path/';
  const PORT = 8765;
  const server = await serve(join(__dirname, 'dist'), PORT, BASE_PATH.slice(0, -1));
  console.log(`Server running at http://localhost:${PORT}${BASE_PATH}`);

  const browser = await chromium.launch({
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
    headless: true,
  });

  const page = await browser.newPage();
  page.on('console', msg => {
    if (msg.type() === 'error') console.error('CONSOLE ERROR:', msg.text());
  });
  page.on('pageerror', err => console.error('PAGE ERROR:', err.message));

  const errors = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('pageerror', err => errors.push(err.message));

  // Check for 404s
  const notFounds = [];
  page.on('response', resp => {
    if (resp.status() === 404) notFounds.push(resp.url());
  });

  console.log('Navigating to game...');
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(`http://localhost:${PORT}${BASE_PATH}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);

  if (errors.length > 0) console.error('Errors detected:', errors);
  if (notFounds.length > 0) console.error('404s detected:', notFounds);

  // Screenshot title
  console.log('Capturing title screen...');
  await page.screenshot({ path: 'proof/title.png' });

  // Start game
  console.log('Starting game...');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(4000); // wait through dive countdown

  // Capture gameplay
  console.log('Capturing gameplay...');
  await page.screenshot({ path: 'proof/gameplay.png' });

  // Move around
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(500);
  await page.keyboard.up('ArrowRight');

  // Capture sonar clip
  console.log('Recording sonar clip...');
  const sonarPage = await browser.newPage();
  await sonarPage.setViewportSize({ width: 1280, height: 720 });
  await sonarPage.goto(`http://localhost:${PORT}${BASE_PATH}`, { waitUntil: 'networkidle' });
  await sonarPage.waitForTimeout(500);

  // Start recording for sonar
  await sonarPage.video(); // no-op, need context

  // Use context with recordVideo
  const sonarContext = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: 'proof/', size: { width: 1280, height: 720 } },
  });
  const sonarPage2 = await sonarContext.newPage();
  await sonarPage2.goto(`http://localhost:${PORT}${BASE_PATH}`, { waitUntil: 'networkidle' });
  await sonarPage2.waitForTimeout(500);
  await sonarPage2.keyboard.press('Enter'); // start game
  await sonarPage2.waitForTimeout(4000); // wait for dive
  // Move and emit sonar
  await sonarPage2.keyboard.down('ArrowRight');
  await sonarPage2.waitForTimeout(800);
  await sonarPage2.keyboard.up('ArrowRight');
  await sonarPage2.keyboard.down('ArrowUp');
  await sonarPage2.waitForTimeout(500);
  await sonarPage2.keyboard.up('ArrowUp');
  await sonarPage2.keyboard.press('Space'); // sonar
  await sonarPage2.waitForTimeout(2000);
  await sonarPage2.keyboard.press('Space'); // sonar again
  await sonarPage2.waitForTimeout(2000);
  await sonarContext.close(); // saves video

  // Rename video to sonar.webm
  const { readdirSync, renameSync } = await import('fs');
  const proofFiles = readdirSync('proof/').filter(f => f.endsWith('.webm'));
  if (proofFiles.length > 0) {
    renameSync(`proof/${proofFiles[0]}`, 'proof/sonar.webm');
    console.log('Saved sonar.webm');
  }

  // Hunt clip
  const huntContext = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: 'proof/', size: { width: 1280, height: 720 } },
  });
  const huntPage = await huntContext.newPage();
  await huntPage.goto(`http://localhost:${PORT}${BASE_PATH}`, { waitUntil: 'networkidle' });
  await huntPage.waitForTimeout(500);
  await huntPage.keyboard.press('Enter');
  await huntPage.waitForTimeout(4000);
  // Move around to attract lure
  for (let i = 0; i < 8; i++) {
    await huntPage.keyboard.down('ArrowRight');
    await huntPage.waitForTimeout(400);
    await huntPage.keyboard.up('ArrowRight');
    await huntPage.keyboard.down('ArrowUp');
    await huntPage.waitForTimeout(400);
    await huntPage.keyboard.up('ArrowUp');
    await huntPage.keyboard.down('ArrowLeft');
    await huntPage.waitForTimeout(400);
    await huntPage.keyboard.up('ArrowLeft');
    await huntPage.keyboard.down('ArrowDown');
    await huntPage.waitForTimeout(400);
    await huntPage.keyboard.up('ArrowDown');
  }
  await huntPage.waitForTimeout(2000);
  await huntContext.close();

  // Rename second webm to hunt.webm
  const proofFiles2 = readdirSync('proof/').filter(f => f.endsWith('.webm') && f !== 'sonar.webm');
  if (proofFiles2.length > 0) {
    renameSync(`proof/${proofFiles2[0]}`, 'proof/hunt.webm');
    console.log('Saved hunt.webm');
  }

  // Game over screen: lose all lives quickly
  console.log('Getting game-over screen...');
  // Navigate into the wall repeatedly by doing nothing... just wait for predator contact
  // Actually we need to let predators catch us
  const goPage = await browser.newPage();
  await goPage.setViewportSize({ width: 1280, height: 720 });
  await goPage.goto(`http://localhost:${PORT}${BASE_PATH}`, { waitUntil: 'networkidle' });
  await goPage.waitForTimeout(500);
  await goPage.keyboard.press('Enter');
  await goPage.waitForTimeout(4500); // past dive

  // Wait for predators to catch us (stay still = caught quickly)
  // Just wait - all 3 lives will be lost
  await goPage.waitForTimeout(25000);
  await goPage.screenshot({ path: 'proof/game-over.png' });
  console.log('Saved game-over.png');

  await browser.close();
  server.close();

  console.log('Done!');
  console.log('Errors:', errors.length);
  console.log('404s:', notFounds.length);
}

main().catch(err => { console.error(err); process.exit(1); });
