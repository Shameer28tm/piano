# Playable piano

An 88-key piano that runs in the browser, with recorded grand piano sound.

- Play by touch, mouse, computer keyboard or a MIDI keyboard
- Listen to seven pieces with falling notes, or practise them: the piece waits for the right key and scores your accuracy
- Record, replay and save your playing as a WAV file
- Sustain pedal, metronome, transpose, reverb, four sounds, and key labels in C D E or Sa Re Ga

## Run it

Open `index.html` in a browser. There is nothing to install or build. To host it, upload the folder to any static web host.

## Computer keys

| Keys | Action |
| --- | --- |
| Z to / | Lower octaves (sharps on the row above) |
| Q to P | Upper octaves (sharps on the number row) |
| Space | Sustain pedal |
| Left and right arrows | Shift one octave |

## Files

- `js/songs.js`: the pieces, in a short text notation
- `js/audio.js`: sound engine and WAV export
- `js/app.js`: keyboard, practice mode, recording, falling notes
- `js/samples-offline.js`: the files in `samples/` as text, used only when the page is opened straight from disk

## Credit

Piano recordings: Salamander Grand Piano by Alexander Holm, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
