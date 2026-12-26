# Build your own with any model

Paste this into Claude Opus 5.6, GPT-6.3 Astra or whatever you use. It describes this project.

```
Build a flying game as one HTML file that opens with a double click.
Use Three.js, bundled into the file. No downloaded models, no image files. Write everything in code.

Scene: a small red aerobatic plane flies through a deep snowy canyon, seen from behind.
Rock walls with snow on the ledges, a glacier floor, low sun on the upper walls, blue shadow below.

The flight, on a loop that never ends:
1. The canyon bends left and right.
2. Three times the walls close into a gap narrower than the wings.
   The plane only fits if it flies on its side.
3. At the end there is one last crack with bright light behind it.
4. The plane bursts out above a sea of clouds at sunset, with far peaks around.
5. It dives into the clouds and comes out in the next canyon. Every second canyon is icy blue instead of gold.

Rules that keep it honest:
- One function gives the shape of the rock. The same function draws it and decides crashes.
  Use an integer hash for the noise, so the graphics card and the JavaScript get identical rock.
- The canyon is one grid that slides along with the plane. No loading, no end.
- Ray-march the clouds through 3D noise, at half resolution.

Controls: the mouse or a finger steers, holding a button puts the plane on its side.
Help the player a little near a gap. After a crash, back in the air in two seconds.
Until someone touches it, an autopilot flies.

Sound: a real propeller recording that follows speed and roll, plus wind.
It must work on a phone and lower its own resolution on slow machines.

Before you call it done: render the canyon, a gap, the last crack, the clouds and the blue canyon.
Look at each picture, name what looks fake, fix it, and look again.
Then simulate a slow player with 0.3 seconds of delay and make sure the game is fair to them.
```

Then change one thing: a dragon instead of the plane, a city instead of the canyon, night instead of sunset.
