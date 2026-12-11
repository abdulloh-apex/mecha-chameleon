# Crown Chameleon

A 3D paint-yourself hide-and-seek game that runs in the browser. Made by Abdulloh.

## How to play

**Hide.** You start as a plain white figure. Find a spot, open Paint, use the Picker to copy colors from the room and brush them onto your body. The slider changes the brush size. The camo meter shows how well you blend in from where your camera is. When the seeker robots wake up, hold still: they notice anything that moves or stands out, and a curious seeker comes closer for a look. Survive until the timer runs out.

**If a seeker spots you, run!** Hold Run (or Shift) to sprint and get out of its sight: it gives up after a moment. **Taunt** (T) during the search for extra coins, but seekers hear it and come to look.

**Seek.** Bot hiders paint themselves into the room. Walk around and tap anything that looks a little off. You have 5 hearts: every wrong shot costs one, and at zero you lose. A hider right next to a wrong shot may jump up and run to a new spot. Catch runners for extra coins. Scan sends out a pulse that sparkles near hidden hiders.

**Friends.** Make a room and send the 4-letter code (or the Invite link) to up to 7 friends. One player is the seeker robot and everyone else hides; computer hiders fill up small rooms. The seeker changes every round. Turn on "Found hiders become seekers" in the room and every hider who gets found joins the hunt.

**Sneaky seconds.** Every second a seeker looks right at you without finding you counts, and gives coins at the end.

### Controls

| | Desktop | Phone |
|---|---|---|
| Move | WASD or arrow keys | Stick on the left side |
| Look | Drag | Drag |
| Zoom | Scroll | Pinch |
| Jump | Space | Jump button |
| Paint | E | Paint button |
| Change pose | Q | Pose button |
| Sprint | Shift | Run button |
| Taunt | T | Taunt button |

There are 10 poses: Stand, Point, Facepalm, Hands up, Cheer, Star, Pray, Sit, Curl up and Lie down. Walking makes you stand up again.

In paint mode: 1, 2 and 3 pick Brush, Picker and Fill; F takes a snap; Ctrl+Z undoes.

## Rooms

- **Toy Room** (easy): stripes, blocks and a ball pit
- **Paint Studio** (medium): splatters, canvases and a swatch wall
- **Sweet Shop** (hard): candy stripes and gumballs everywhere
- **Cozy House** (big, medium): living room, kitchen, hall, bathroom, bedroom and kids' room
- **School** (big, medium): classroom, library, art room, lab, cafeteria and a long hallway
- **Supermarket** (big, hard): long aisles, freezers, produce, checkouts and a stockroom full of boxes
- **Museum** (big, hard): statues, paintings, planets, a dinosaur and a gift shop
- **Grand Hotel** (huge): lobby with a fountain, restaurant, game room, kitchen, laundry, spa and suites
- **Shopping Mall** (huge): 9 shops, a food court, a cinema, a garden centre and a big fountain hall

Each room has 3 stars to earn in Hide and 3 in Seek. Things in the rooms have tight hitboxes, so you can stand right against a wall, a shelf or a sofa and paint yourself to match it.

## Coins, quests, levels, shop and leaderboard

The shop has 18 hats, 12 robot colors, brush styles (spray, stripes, checkers and dots, painted with your last two colors), upgrades that last forever, and powers that get used up:

| Power | For | What it does |
| --- | --- | --- |
| Decoy | Hider | Leaves a copy of you, painted and posed like you |
| Smoke bomb | Hider | Seekers lose you, and you are hidden for 3 seconds |
| Freeze ray | Hider | Seekers near you freeze |
| Ghost | Hider | Move for 8 seconds without being noticed |
| Radar | Hider | See every seeker through walls for 15 seconds |
| X-ray | Seeker | Hiders near you light up for 2 seconds |
| Rocket boots | Seeker | Run super fast for 10 seconds |
| Extra heart | Seeker | One more wrong shot allowed |
| Extra time | Seeker | 20 more seconds |
| Splash shot | Seeker | Your next shot tags every hider close to where it lands |


There are 3 daily quests (new ones every day) that give coins. Every round gives XP; every new level gives coins too.


Every round gives coins: more for stars, for surviving, for finding hiders, and a bonus on the big maps. Spend them in the Shop on hats (you can paint them too), robot colors for Seek mode, and power-ups: Extra snap, Huge brush, Quiet feet, Head start and Quick scan.

Pick a name with the name button. Nobody has to sign in. The name is shared with Abdulloh's other games, and the Leaderboard shows the most coins earned, Hide wins and Seek wins. Names are checked so they stay friendly.

## How it works

- Every body part of the figure has its own paintable texture. The brush paints in 3D, so strokes flow across the whole body.
- Seekers really look: each one renders a tiny picture of what it sees with and without you, and compares them. Good paint means nothing changes.
- The Snap tool and the bots work out which colors would make a figure disappear from one viewpoint, including its own light and shade.
- All sound is made in code, so there are no audio files to load.
- Friends mode sends small messages between players with Supabase Realtime broadcast (nothing is stored). The host keeps the clock; each player sends where they are and a picture of their paint. Add `?localnet` to the address to test with two tabs on one computer.
- Best graphics (in Settings) adds soft shadows in corners (ambient occlusion) and a vignette with three.js post-processing; light beams from windows and floating dust are on for everyone.
- Music is made in code too: drums, bass, chords and a tune that speed up when time runs out.
- Names and the leaderboard use Supabase. The page only calls database functions that check every request, and the key in `js/online.js` is the public one that is meant to be in web pages.

## Running it

It is a static site with no build step. Open it through GitHub Pages, or serve the folder locally:

```
python3 -m http.server
```

Then visit http://localhost:8000. Uses [three.js](https://threejs.org) (including its post-processing passes) and [@supabase/realtime-js](https://github.com/supabase/realtime-js) (both MIT), included in `js/lib`.
