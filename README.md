# Crown Chameleon

A 3D paint-yourself hide-and-seek game that runs in the browser. Made by Abdulloh.

## How to play

**Hide.** You start as a plain white figure. Find a spot, open Paint, grab colors from the room with the dropper and brush them onto your body. The camo meter shows how well you blend in from where your camera is. When the seeker robots wake up, hold still: they notice anything that moves or stands out, and a curious seeker comes closer for a look. Survive until the timer runs out.

**Seek.** Bot hiders paint themselves into the room. Walk around and tap anything that looks a little off. A wrong tap costs 3 seconds. Scan sends out a pulse that sparkles near hidden hiders.

### Controls

| | Desktop | Phone |
|---|---|---|
| Move | WASD or arrow keys | Stick on the left side |
| Look | Drag | Drag |
| Zoom | Scroll | Pinch |
| Jump | Space | Jump button |
| Paint | E | Paint button |
| Change pose | Q | Pose button |

There are 10 poses: Stand, Point, Facepalm, Hands up, Cheer, Star, Pray, Sit, Curl up and Lie down. Walking makes you stand up again.

In paint mode: 1, 2 and 3 pick brush, dropper and fill; F takes a snap; Ctrl+Z undoes.

## Rooms

- **Toy Room** (easy): stripes, blocks and a ball pit
- **Paint Studio** (medium): splatters, canvases and a swatch wall
- **Sweet Shop** (hard): candy stripes and gumballs everywhere

Each room has 3 stars to earn in Hide and 3 in Seek.

## How it works

- Every body part of the figure has its own paintable texture. The brush paints in 3D, so strokes flow across the whole body.
- Seekers really look: each one renders a tiny picture of what it sees with and without you, and compares them. Good paint means nothing changes.
- The Snap tool and the bots work out which colors would make a figure disappear from one viewpoint, including its own light and shade.
- All sound is made in code, so there are no audio files to load.

## Running it

It is a static site with no build step. Open it through GitHub Pages, or serve the folder locally:

```
python3 -m http.server
```

Then visit http://localhost:8000. Uses [three.js](https://threejs.org) (MIT), included in `js/lib`.
