# Fathom

A bioluminescent deep-sea maze chase game running entirely in the browser.

## Play

Open `dist/index.html` in any modern browser, or serve the `dist/` directory at any path.

## Controls

| Key | Action |
|-----|--------|
| Arrow keys | Move |
| Space | Sonar pulse (3.5s cooldown) |
| Shift | Ink cloud (8s cooldown) |
| P | Pause |
| Enter | Start / confirm |

## Mechanics

- Navigate a 36×18 tile maze eating glowing plankton to increase brightness
- Fog of war: walls and floors you've visited are remembered; predators are not
- Passive vision range scales with your current brightness
- **Sonar** floods corridors (BFS, not line-of-sight) to briefly reveal all predators
- **Ink cloud** blinds Lure and Flarefish for 3 seconds

### Predators

| Name | Color | Behavior |
|------|-------|---------|
| Lure | Amber | Seeks brightest tile it has seen |
| Listener | Violet | Tracks your last movement sound; accelerates when hunting |
| Flarefish | Orange | Patrols; emits blinding flare bloom every 7 seconds |

- Touching a predator costs one life; 3 lives total
- Predators respawn in the central den after catching you

### Scoring

- 10 points per plankton
- Depth increases every 50 plankton, shrinking sonar range
- Clearing all plankton advances to the next trench

## Build

```bash
npm ci
npm run build   # outputs to dist/
```

## Verify

```bash
node test-proof.mjs   # captures proof/ screenshots and video clips
```

Requires project-local Playwright (`npm ci` installs it).

## Assets

Sprite sheets in `assets/` are included in the repository and bundled by Vite as page-relative URLs (works at any base path).
