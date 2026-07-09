// Asset loading — all via import.meta.glob for bundler-relative URLs

const glimmerfin = import.meta.glob('../assets/glimmerfin/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const lanternjaw = import.meta.glob('../assets/lanternjaw/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const gloamfin = import.meta.glob('../assets/gloamfin/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const flarefish = import.meta.glob('../assets/flarefish/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const sonarPulse = import.meta.glob('../assets/sonar-pulse/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const flareBloom = import.meta.glob('../assets/flare-bloom/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const trenchWalls = import.meta.glob('../assets/trench-walls/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

function sortedUrls(record: Record<string, string>): string[] {
  return Object.entries(record)
    .map(([path, url]) => {
      const match = path.match(/(\d+)\.png$/);
      return { idx: match ? parseInt(match[1]) : 0, url };
    })
    .sort((a, b) => a.idx - b.idx)
    .map(e => e.url);
}

function loadImages(urls: string[]): Promise<HTMLImageElement[]> {
  return Promise.all(
    urls.map(url => new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    }))
  );
}

export interface Sprites {
  glimmerfin: HTMLImageElement[];   // 8 frames
  lanternjaw: HTMLImageElement[];   // 16 frames
  gloamfin: HTMLImageElement[];     // 8 frames
  flarefish: HTMLImageElement[];    // 8 frames
  sonarPulse: HTMLImageElement[];   // 8 frames
  flareBloom: HTMLImageElement[];   // 8 frames
  trench: HTMLImageElement[];       // 19 frames
}

export async function loadSprites(): Promise<Sprites> {
  const [g, l, gf, ff, sp, fb, tw] = await Promise.all([
    loadImages(sortedUrls(glimmerfin)),
    loadImages(sortedUrls(lanternjaw)),
    loadImages(sortedUrls(gloamfin)),
    loadImages(sortedUrls(flarefish)),
    loadImages(sortedUrls(sonarPulse)),
    loadImages(sortedUrls(flareBloom)),
    loadImages(sortedUrls(trenchWalls)),
  ]);
  return {
    glimmerfin: g,
    lanternjaw: l,
    gloamfin: gf,
    flarefish: ff,
    sonarPulse: sp,
    flareBloom: fb,
    trench: tw,
  };
}

// Tinted canvas for sonar pulse frames
const tintCache = new Map<string, HTMLCanvasElement>();

export function getTintedFrame(img: HTMLImageElement, color: string): HTMLCanvasElement {
  const key = `${img.src}:${color}`;
  if (tintCache.has(key)) return tintCache.get(key)!;
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(img, 0, 0);
  tintCache.set(key, c);
  return c;
}
