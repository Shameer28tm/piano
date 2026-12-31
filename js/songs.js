// Songs for the season. All are traditional or public domain, written out as notes.
// Notation: "C4" lasts one beat, "C4:2" two beats, "r" is a rest. r is the melody, l the bass.
{
  const syneEnd = 'C5:1.5 A4:.5 A4 F4 G4:1.5 F4:.5 G4 A4 F4:1.5 D4:.5 D4 C4 F4:3';
  const syneL = 'F2:2 C3:2 C3:2 G3:2 F2:2 C3:2 A#2:2 F3:2 F2:2 C3:2 C3:2 G3:2 A#2:2 C3:2 F2:4';
  const deck = 'G4:1.5 F4:.5 E4 D4 C4 D4 E4 C4 D4:.5 E4:.5 F4:.5 D4:.5 E4:1.5 D4:.5 C4 B3 C4:2';
  const deckL = 'C3:4 C3:4 G2:2 C3:2 G2:2 C3:2';
  const jingle = 'E4 E4 E4:2 E4 E4 E4:2 E4 G4 C4:1.5 D4:.5 E4:4 F4 F4 F4:1.5 F4:.5 F4 E4 E4 E4:.5 E4:.5';
  const jingleL = 'C3:2 G3:2 C3:2 G3:2 C3:2 G3:2 C3:2 G3:2 F2:2 C3:2 C3:2 G3:2';
  const ode = 'E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4';

  const SONGS = [
    { id: 'syne', name: 'Auld Lang Syne', bpm: 100,
      r: `C4 F4:1.5 F4:.5 F4 A4 G4:1.5 F4:.5 G4 A4 F4:1.5 F4:.5 A4 C5 D5:3 D5 ${syneEnd} D5 C5:1.5 A4:.5 A4 F4 G4:1.5 F4:.5 G4 D5 C5:1.5 A4:.5 A4 C5 D5:3 D5 ${syneEnd}`,
      l: `r ${syneL} ${syneL}` },
    { id: 'wish', name: 'We Wish You a Merry Christmas and a Happy New Year', bpm: 150,
      r: 'G4 C5 C5:.5 D5:.5 C5:.5 B4:.5 A4 A4 A4 D5 D5:.5 E5:.5 D5:.5 C5:.5 B4 G4 G4 E5 E5:.5 F5:.5 E5:.5 D5:.5 C5 A4 G4:.5 G4:.5 A4 D5 B4 C5:2 G4 C5 C5 C5 B4:2 B4 C5 B4 A4 G4:2 D5 E5 D5 C5 G5 G4 G4:.5 G4:.5 A4 D5 B4 C5:2',
      l: 'r C3:3 F2:3 D3:3 G2:3 E3:3 A2:3 F2:2 G2 C3:3 C3:3 G2:3 A2:3 G2:3 C3:3 C3:3 F2:2 G2 C3:2' },
    { id: 'deck', name: 'Deck the Halls', bpm: 138,
      r: `${deck} ${deck} D4:1.5 E4:.5 F4 D4 E4:1.5 F4:.5 G4 D4 E4:.5 F#4:.5 G4 A4:.5 B4:.5 C5 B4 A4 G4:2 G4:1.5 F4:.5 E4 D4 C4 D4 E4 C4 A4:.5 A4:.5 A4:.5 A4:.5 G4:1.5 F4:.5 E4 D4 C4:2`,
      l: `${deckL} ${deckL} G2:4 C3:4 C3:2 A2:2 D3:2 G2:2 C3:4 C3:4 F2:2 C3:2 G2:2 C3:2` },
    { id: 'jingle', name: 'Jingle Bells', bpm: 160,
      r: `${jingle} E4 D4 D4 E4 D4:2 G4:2 ${jingle} G4 G4 F4 D4 C4:4`,
      l: `${jingleL} G2:2 D3:2 G2:2 D3:2 ${jingleL} G2:2 D3:2 C3:4` },
    { id: 'ode', name: 'Ode to Joy', bpm: 112,
      r: `${ode} E4:1.5 D4:.5 D4:2 ${ode} D4:1.5 C4:.5 C4:2`,
      l: 'C3:4 G2:4 C3:4 G2:4 C3:4 G2:4 C3:4 G2:2 C3:2' }
  ];

  const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const midi = n => STEP[n[0]] + (n[1] === '#' ? 1 : 0) + 12 * (+n.at(-1) + 1);
  const parse = (text, beat) => {
    let at = 0; const notes = [];
    for (const tok of text.split(/\s+/)) {
      const [n, len] = tok.split(':');
      if (n !== 'r') notes.push({ t: at * beat, m: midi(n) });
      at += +(len ?? 1);
    }
    return { notes, beats: at };
  };
  // Each step is one melody note with the bass notes that start under it: { t, m, bass }.
  window.Songs = SONGS.map(s => {
    const beat = 60 / s.bpm, mel = parse(s.r, beat), low = parse(s.l, beat);
    const steps = mel.notes.map((n, i) => ({ ...n, bass: low.notes.filter(b => b.t > n.t - .01 && b.t < (mel.notes[i + 1]?.t ?? Infinity) - .01).slice(0, 1).map(b => b.m) }));
    return { id: s.id, name: s.name, steps, beats: [mel.beats, low.beats] };
  });
}
