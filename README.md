# Canyon Plane

Fly a red plane through a snowy canyon, squeeze through gaps narrower than your wings, and burst out above the clouds. Then do it again. It never ends.

## ▶ [PLAY IT NOW](https://xbtnoah.github.io/canyon-plane/)

Opens in your browser, on a computer or a phone. Nothing to install.

[![Canyon Plane](media/plane.gif)](https://xbtnoah.github.io/canyon-plane/)

Or download `index.html` and double-click it. It is one file and it works offline.

## Controls

| | Computer | Phone |
|---|---|---|
| Steer | Move the mouse, or arrow keys | Drag |
| Fly on your side | Hold the mouse button, or Space | Hold **Roll** |
| Let it fly itself | Autopilot | Autopilot |

`M` is sound, `H` hides the buttons. **Record 15 s** saves a video of your flight, computers only.

## Tips

- Red sign on screen? A gap is coming. Hold to roll before you reach it.
- Aim for the light at the end.
- Every second canyon is ice.

## Make your own

The full prompt is in [PROMPT.md](PROMPT.md). Paste it into any model and compare.

To change this one, edit the files in `src` and rebuild:

```bash
npm install
npm run build
```

Good places to start: `MOOD` in `src/main.js` for the colours, `SLOTS` and `half()` in `src/world.js` for the gaps and the width of the canyon.

## How it works

Everything is code: no 3D models, no image files. One function in `src/world.js` describes the rock. It is written once for the graphics card and once in JavaScript, with the same integer noise, so what you see is exactly what you can crash into. The clouds are ray-marched through 3D noise.

It was inspired by a GPT-6.3 Astra vs Claude Opus 5.6 flight video. It is a new build, not the code from that video.

Sounds are listed in [audio/CREDITS.md](audio/CREDITS.md). Code is MIT.
