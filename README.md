# Clear Round

[Play the game](https://mitchellcarey.github.io/clear-round/)

![Scan to play Clear Round on your phone](play.png)

A mobile 3D show jumping game. Choose a horse, then ride a 12-fence Grand Prix course in a mountain sand arena. Fences range from 1.50 to 1.60 metres. A round has a 72-second time allowance.

## Riding

In the stable, tap the horse or the magnifying glass for a close-up. Swipe to see the next horse or tap again to zoom out.

The camera starts behind the horse and rider. Switch to the rider’s view at any point in the round. Your browser remembers your camera choice.

| Action | Phone | Keyboard |
| --- | --- | --- |
| Steer | Drag the left stick sideways | Left and right arrows or A and D |
| Change pace | Push up to accelerate, pull down to collect | Up and down arrows or W and S |
| Jump | Tap Jump when it turns green | Space |
| Switch between rider and chase views | Tap the camera | C |
| Pause and resume | Use the pause button | Escape |

Follow the blue chevrons to the numbered fence. Centre the stick for a steady canter. Hold it forward for a longer stride and jump farther out, or pull back and jump closer. The orange arrow on the sand and the timing bar move with your pace. Tap **Jump** on green. A mistimed jump drops a pole. More jump power widens the timing window, speed affects pace and agility helps you turn.

You can cut a corner by jumping diagonally. Aim through the centre of both rails and choose your line before takeoff. The sharper the angle, the less room you have for a timing or steering error. Try a diagonal across fences 10 and 11 for a shorter rollback.

Each fallen fence or missed approach adds four faults. A run-out returns you to the approach for another attempt. Each started second beyond the time allowance adds one fault. Eleven simulated riders compete with you. Fewest faults wins, with elapsed time breaking ties.

## Prize horses

Start with six horses. First place earns £1,000 in game money. Tap **Prize horses** in the stable to see the three additional horses and their stats.

| Horse | Coat | Price |
| --- | --- | ---: |
| Saffron | Buckskin | £1,000 |
| Sterling | Blue roan | £2,000 |
| Regent | Seal brown | £3,000 |

The game saves your balance, unlocked horses, selected mount and camera on this browser. Clearing site data erases your progress. If storage is blocked, progress lasts for the current session.

## Local development

Use Node.js 22.12+ or 24 and a browser with WebGL 2.

```sh
npm ci
npm run dev
```

Run `npm test` to check the course, scoring and physics at multiple frame rates. Run `npm run build` for a static build in `dist/`. Run `npm run preview` to serve it locally. For an authorised release to the configured GitHub repository, `npm run deploy` builds and publishes the static files to the gh-pages branch.

## Assets

The horses and rider use custom skinned meshes. The course, venue and animations run in Three.js. The game synthesises sounds with Web Audio.

[Cover and sky artwork](ART.md) · [Third-party notices](public/credits.txt)
