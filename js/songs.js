// Built-in pieces. All are traditional or public-domain melodies.
// Notation: "C4" lasts one beat, "C4:2" two beats, "r" is a rest.
{
  const elise = {
    r: 'E5:.25 D#5:.25 E5:.25 D#5:.25 E5:.25 B4:.25 D5:.25 C5:.25 A4:.5 r:.25 C4:.25 E4:.25 A4:.25 B4:.5 r:.25',
    l: 'r:1.5 A2:.25 E3:.25 A3:.25 r:.75 E2:.25 E3:.25 G#3:.25 r:.75 A2:.25 E3:.25 A3:.25 r:.75'
  };
  const odeA = 'E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4';
  const jingle = 'E4 E4 E4:2 E4 E4 E4:2 E4 G4 C4:1.5 D4:.5 E4:4 F4 F4 F4:1.5 F4:.5 F4 E4 E4 E4:.5 E4:.5';
  const jingleL = 'C3:2 G3:2 C3:2 G3:2 C3:2 G3:2 C3:2 G3:2 F2:2 C3:2 C3:2 G3:2';
  const syneEnd = 'C5:1.5 A4:.5 A4 F4 G4:1.5 F4:.5 G4 A4 F4:1.5 D4:.5 D4 C4 F4:3';
  const syneL = 'F2:2 C3:2 C3:2 G3:2 F2:2 C3:2 A#2:2 F3:2 F2:2 C3:2 C3:2 G3:2 A#2:2 C3:2 F2:4';
  const twinkleA = 'C4 C4 G4 G4 A4 A4 G4:2 F4 F4 E4 E4 D4 D4 C4:2';
  const twinkleB = 'G4 G4 F4 F4 E4 E4 D4:2';
  const twinkleL = 'C3:2 E3:2 F3:2 E3:2 F3:2 C3:2 G2:2 C3:2';

  window.SONGS = [
    { id: 'elise', name: 'Für Elise', by: 'Beethoven', level: 'Medium', bpm: 66,
      r: `${elise.r} E4:.25 G#4:.25 B4:.25 C5:.5 r:.25 E4:.25 ${elise.r} E4:.25 C5:.25 B4:.25 A4:1`,
      l: `r:.5 ${elise.l} r:1.5 A2:.25 E3:.25 A3:.25 r:.75 E2:.25 E3:.25 G#3:.25 r:.75 A2:.25 E3:.25 A3:.5` },
    { id: 'twinkle', name: 'Twinkle, Twinkle, Little Star', by: 'Traditional', level: 'Easy', bpm: 96,
      r: `${twinkleA} ${twinkleB} ${twinkleB} ${twinkleA}`,
      l: `${twinkleL} C3:2 F3:2 C3:2 G2:2 C3:2 F3:2 C3:2 G2:2 ${twinkleL}` },
    { id: 'ode', name: 'Ode to Joy', by: 'Beethoven', level: 'Easy', bpm: 108,
      r: `${odeA} E4:1.5 D4:.5 D4:2 ${odeA} D4:1.5 C4:.5 C4:2 D4 D4 E4 C4 D4 E4:.5 F4:.5 E4 C4 D4 E4:.5 F4:.5 E4 D4 C4 D4 G3:2 ${odeA} D4:1.5 C4:.5 C4:2`,
      l: 'C3:4 G2:4 C3:4 G2:4 C3:4 G2:4 C3:4 G2:2 C3:2 G2:4 G2:4 G2:4 A2:2 G2:2 C3:4 G2:4 C3:4 G2:2 C3:2' },
    { id: 'birthday', name: 'Happy Birthday', by: 'Traditional', level: 'Easy', bpm: 104,
      r: 'G4:.75 G4:.25 A4 G4 C5 B4:2 G4:.75 G4:.25 A4 G4 D5 C5:2 G4:.75 G4:.25 G5 E5 C5 B4 A4 F5:.75 F5:.25 E5 C5 D5 C5:2',
      l: 'r C3:3 G2:3 G2:3 C3:3 C3:3 F2:3 C3:2 G2 C3:2' },
    { id: 'syne', name: 'Auld Lang Syne', by: 'Traditional', level: 'Medium', bpm: 100,
      r: `C4 F4:1.5 F4:.5 F4 A4 G4:1.5 F4:.5 G4 A4 F4:1.5 F4:.5 A4 C5 D5:3 D5 ${syneEnd} D5 C5:1.5 A4:.5 A4 F4 G4:1.5 F4:.5 G4 D5 C5:1.5 A4:.5 A4 C5 D5:3 D5 ${syneEnd}`,
      l: `r ${syneL} ${syneL}` },
    { id: 'jingle', name: 'Jingle Bells', by: 'Pierpont', level: 'Easy', bpm: 150,
      r: `${jingle} E4 D4 D4 E4 D4:2 G4:2 ${jingle} G4 G4 F4 D4 C4:4`,
      l: `${jingleL} G2:2 D3:2 G2:2 D3:2 ${jingleL} G2:2 D3:2 C3:4` },
    { id: 'minuet', name: 'Minuet in G', by: 'Petzold', level: 'Harder', bpm: 112,
      r: 'D5 G4:.5 A4:.5 B4:.5 C5:.5 D5 G4 G4 E5 C5:.5 D5:.5 E5:.5 F#5:.5 G5 G4 G4 C5 D5:.5 C5:.5 B4:.5 A4:.5 B4 C5:.5 B4:.5 A4:.5 G4:.5 F#4 G4:.5 A4:.5 B4:.5 G4:.5 A4:3 D5 G4:.5 A4:.5 B4:.5 C5:.5 D5 G4 G4 E5 C5:.5 D5:.5 E5:.5 F#5:.5 G5 G4 G4 C5 D5:.5 C5:.5 B4:.5 A4:.5 B4 C5:.5 B4:.5 A4:.5 G4:.5 A4 B4:.5 A4:.5 G4:.5 F#4:.5 G4:3',
      l: 'G3:2 A3 B3:3 C4:3 B3:3 A3:3 G3:3 D4 B3 G3 D4 D3:.5 C4:.5 B3:.5 A3:.5 B3:2 A3 G3 B3 G3 C4:3 B3 C4:.5 B3:.5 A3:.5 G3:.5 A3:2 F#3 G3:2 B3 C4 D4 D3 G3:2 G2' }
  ];

  const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const midi = n => STEP[n[0]] + (n[1] === '#' ? 1 : 0) + 12 * (+n.at(-1) + 1);

  // Turns a song into { name, by, level, len, notes: [{ t, d, m, v, h }] }, times in seconds.
  window.parseSong = song => {
    const beat = 60 / song.bpm, notes = [];
    for (const h of ['r', 'l']) {
      let at = 0;
      for (const tok of song[h].split(/\s+/)) {
        const [n, len] = tok.split(':'), b = +(len ?? 1);
        if (n !== 'r') notes.push({ t: at * beat, d: b * beat * .94, m: midi(n), v: h === 'r' ? .72 : .5, h });
        at += b;
      }
      song[h + 'Beats'] = at;
    }
    notes.sort((a, b) => a.t - b.t || a.m - b.m);
    return { ...song, notes, len: Math.max(...notes.map(n => n.t + n.d)) };
  };
}
