# Air String

Make a guitar out of air. Pinch with both hands, pull a string of light apart and let go: it stays there. Make as many as you like, then pluck them with your fingertips. All you need is a browser and a webcam.

**Play it: https://shameer28tm.github.io/piano/**

Created by **Shameer TM** ([@shameerverse.ai](https://www.instagram.com/shameerverse.ai/)), founder of **[Z Cloud Digitech](https://zclouddigitech.in)**.

## How to play

1. Press **Try it with your camera** and allow the camera.
2. Pinch thumb and index finger on both hands, bring the hands together, then pull them apart.
3. Open your fingers. The string stays where you left it.
4. Move any finger across a string to pluck it.

| Do this | To get |
| --- | --- |
| Pull further apart | A longer string and a lower note |
| Pluck faster | A louder note |
| Pinch the end of a string and move | A new length and note |
| Undo or Clear | One string, or all of them, removed |

Without a camera, drag with the mouse to draw a string and move across it to pluck.

Good light helps tracking. Video is processed on your device and is never uploaded or saved. The first visit downloads about 17 MB for hand tracking.

## Songs

Pick a song and each pluck plays its next note, on any string: Auld Lang Syne, We Wish You a Merry Christmas and a Happy New Year, Deck the Halls, Jingle Bells and Ode to Joy. **Play song** plays it through. Finish a song for bells and fireworks. Choose **Free play** to hear each string's own note. All songs are public domain.

## Run it yourself

There is nothing to install or build. Serve the folder with any static web host, or open `index.html` in a browser.

## Files

| File | What it does |
| --- | --- |
| `index.html`, `css/air.css`, `js/air.js` | Air String |
| `js/songs.js` | Songs, in a short text notation |
| `js/hands.js`, `js/hands-worker.js` | Webcam hand tracking |
| `models/` | MediaPipe hand model |
| `js/flow.js` | Follows fingertips between tracker answers |
| `js/audio.js` | Sound engine |
| `samples/` | Recorded notes |
| `js/samples-offline.js` | The same notes as text, for pages opened straight from disk |

## Credits

- Hand tracking: [MediaPipe](https://ai.google.dev/edge/mediapipe) Hand Landmarker
- Guitar: FluidR3 GM by Frank Wen, from [midi-js-soundfonts](https://github.com/gleitz/midi-js-soundfonts)
- Idea inspired by @alapanxart and @yurii17k on Instagram

## About the makers

| | |
| --- | --- |
| **@shameerverse.ai** | Shameer TM, AI automation and creative AI builds. [Instagram](https://www.instagram.com/shameerverse.ai/) |
| **Z Cloud Digitech** | An IT company in Nagercoil, India: AI automation, WhatsApp automation, custom software and websites. [Website](https://zclouddigitech.in) · [LinkedIn](https://www.linkedin.com/company/zclouddigitech) |
