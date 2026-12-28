// Procedural Web Audio Gothic Music Engine — 100% offline, zero external files
export class GothicMusicEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.reverb = null;
    this.isPlaying = false;
    this.volume = 0.42;
    this.mood = 'organ'; // 'organ' | 'cello' | 'bells'
    this.timers = [];
    this.activeNodes = [];
    this.step = 0;
  }

  ensureContext() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx();

    this.master = this.ctx.createGain();
    this.master.gain.value = 0.0001;

    // Warm master lowpass so synthesis sounds velvety, never harsh
    const masterFilter = this.ctx.createBiquadFilter();
    masterFilter.type = 'lowpass';
    masterFilter.frequency.value = 3400;

    // Procedural Cathedral Hall Reverb impulse response
    this.reverb = this.ctx.createConvolver();
    this.reverb.buffer = this.createCathedralImpulse(3.8, 2.6);

    const wet = this.ctx.createGain();
    wet.gain.value = 0.58;
    const dry = this.ctx.createGain();
    dry.gain.value = 0.56;

    this.bus = this.ctx.createGain();
    this.bus.connect(dry);
    this.bus.connect(this.reverb);
    this.reverb.connect(wet);
    dry.connect(masterFilter);
    wet.connect(masterFilter);
    masterFilter.connect(this.master);
    this.master.connect(this.ctx.destination);
  }

  createCathedralImpulse(duration, decay) {
    const rate = this.ctx.sampleRate;
    const length = Math.floor(rate * duration);
    const impulse = this.ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.65;
      }
    }
    return impulse;
  }

  midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.ctx && this.master && this.isPlaying) {
      this.master.gain.setTargetAtTime(this.volume * 0.6, this.ctx.currentTime, 0.12);
    }
  }

  setMood(mood) {
    this.mood = mood;
    if (this.isPlaying) {
      this.stopLoops();
      this.startLoops();
    }
  }

  async toggle() {
    if (this.isPlaying) {
      this.stop();
      return false;
    }
    await this.start();
    return true;
  }

  async start() {
    this.ensureContext();
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    this.isPlaying = true;
    this.step = 0;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(this.volume * 0.6, now, 0.45);
    this.startLoops();
  }

  stop() {
    this.isPlaying = false;
    if (this.ctx && this.master) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(0.0001, now, 0.35);
    }
    this.stopLoops();
  }

  stopLoops() {
    for (const id of this.timers) {
      clearInterval(id);
      clearTimeout(id);
    }
    this.timers = [];
    for (const n of this.activeNodes) {
      try {
        if (n.stop) n.stop(this.ctx.currentTime + 0.6);
        if (n.disconnect) setTimeout(() => { try { n.disconnect(); } catch {} }, 800);
      } catch {}
    }
    this.activeNodes = [];
  }

  startLoops() {
    if (this.mood === 'organ') this.runOrganNocturne();
    else if (this.mood === 'cello') this.runMidnightCello();
    else if (this.mood === 'guitar') this.runGuitarAndDrums();
    else this.runStormAndBells();
  }

  // ---- Sound Primitives ----
  playOrganChord(midis, dur = 5.6, gainLevel = 0.085) {
    if (!this.ctx || !this.isPlaying) return;
    const now = this.ctx.currentTime;
    const chordGain = this.ctx.createGain();
    chordGain.gain.setValueAtTime(0.0001, now);
    chordGain.gain.linearRampToValueAtTime(gainLevel, now + 1.15);
    chordGain.gain.setValueAtTime(gainLevel * 0.9, now + dur - 1.4);
    chordGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(760, now);
    filter.frequency.linearRampToValueAtTime(1450, now + dur * 0.45);
    filter.frequency.linearRampToValueAtTime(620, now + dur);

    chordGain.connect(filter);
    filter.connect(this.bus);

    midis.forEach((m, idx) => {
      const f = this.midiToFreq(m);
      // Warm pipe harmonics: fundamental + soft octave + subtle detuned chorus
      const osc1 = this.ctx.createOscillator();
      osc1.type = idx === 0 ? 'sawtooth' : 'triangle';
      osc1.frequency.value = f;
      osc1.detune.value = -4 + idx * 2;

      const osc2 = this.ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.value = f * 2;
      const octGain = this.ctx.createGain();
      octGain.gain.value = 0.16;

      osc1.connect(chordGain);
      osc2.connect(octGain);
      octGain.connect(chordGain);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + dur + 0.1);
      osc2.stop(now + dur + 0.1);
      this.activeNodes.push(osc1, osc2);
    });
  }

  playMusicBoxNote(midi, dur = 2.6, gainLevel = 0.08) {
    if (!this.ctx || !this.isPlaying) return;
    const now = this.ctx.currentTime;
    const f = this.midiToFreq(midi);

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = f;

    const overtone = this.ctx.createOscillator();
    overtone.type = 'triangle';
    overtone.frequency.value = f * 3;
    const ovG = this.ctx.createGain();
    ovG.gain.value = 0.09;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gainLevel, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(g);
    overtone.connect(ovG);
    ovG.connect(g);
    g.connect(this.bus);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + dur + 0.1);
    overtone.stop(now + dur + 0.1);
    this.activeNodes.push(osc, overtone);
  }

  playBell(midi, gainLevel = 0.11, dur = 5.5) {
    if (!this.ctx || !this.isPlaying) return;
    const now = this.ctx.currentTime;
    const f = this.midiToFreq(midi);
    // Classic church bell inharmonic partial ratios
    const partials = [
      { ratio: 0.5, amp: 0.55, d: dur },
      { ratio: 1.0, amp: 1.0, d: dur * 0.9 },
      { ratio: 1.2, amp: 0.45, d: dur * 0.65 },
      { ratio: 1.5, amp: 0.35, d: dur * 0.55 },
      { ratio: 2.0, amp: 0.25, d: dur * 0.45 },
    ];
    for (const p of partials) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f * p.ratio;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(gainLevel * p.amp, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + p.d);
      osc.connect(g);
      g.connect(this.bus);
      osc.start(now);
      osc.stop(now + p.d + 0.1);
      this.activeNodes.push(osc);
    }
  }

  startRainNoise(level = 0.045) {
    if (!this.ctx || !this.isPlaying) return;
    const sr = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, sr * 3, sr);
    const data = buf.getChannelData(0);
    // Soft pink-ish rain filter
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.08) * 1.4;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1150;
    filter.Q.value = 0.45;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    g.gain.linearRampToValueAtTime(level, this.ctx.currentTime + 1.8);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.bus);
    src.start();
    this.activeNodes.push(src);
  }

  // ---- Mood 1: Cathedral Organ Nocturne (D minor) ----
  runOrganNocturne() {
    const chords = [
      [38, 50, 53, 57, 62], // Dm
      [34, 46, 53, 58, 62], // Bb
      [31, 43, 50, 55, 58], // Gm
      [33, 45, 52, 55, 61], // A7
      [38, 50, 53, 57, 65], // Dm(add b9 mood)
      [41, 48, 53, 57, 60], // F
      [34, 46, 50, 57, 62], // Bbmaj7
      [33, 45, 52, 56, 59], // E/A haunting turn
    ];
    const melody = [74, 72, 69, 70, 69, 65, 64, 69, 72, 74, 77, 76, 74, 73, 74, 69];

    const playBar = () => {
      if (!this.isPlaying) return;
      const chord = chords[this.step % chords.length];
      this.playOrganChord(chord, 5.4, 0.088);
      if (this.step % 2 === 0) {
        this.playBell(chord[0] + 24, 0.055, 4.8);
      }
      // Subtle high bell-box motif inside bar
      const m1 = melody[(this.step * 2) % melody.length];
      const m2 = melody[(this.step * 2 + 1) % melody.length];
      const t1 = setTimeout(() => this.playMusicBoxNote(m1, 2.5, 0.065), 1100);
      const t2 = setTimeout(() => this.playMusicBoxNote(m2, 2.8, 0.055), 3100);
      this.timers.push(t1, t2);
      this.step++;
    };

    playBar();
    const id = setInterval(playBar, 5200);
    this.timers.push(id);
  }

  // ---- Mood 2: Midnight Cello & Music Box (C minor) ----
  runMidnightCello() {
    this.startRainNoise(0.032);
    const chords = [
      [36, 48, 51, 55], // Cm
      [32, 44, 48, 51], // Ab
      [34, 46, 50, 53], // Bb
      [31, 43, 47, 50], // G
    ];
    const arp = [60, 63, 67, 72, 68, 67, 63, 62, 60, 67, 70, 74, 71, 67, 62, 59];

    const playBar = () => {
      if (!this.isPlaying) return;
      const c = chords[this.step % chords.length];
      this.playOrganChord(c, 5.0, 0.062);
      for (let i = 0; i < 4; i++) {
        const note = arp[(this.step * 4 + i) % arp.length];
        const tid = setTimeout(
          () => this.playMusicBoxNote(note, 2.4, 0.078),
          450 + i * 1050
        );
        this.timers.push(tid);
      }
      this.step++;
    };

    playBar();
    const id = setInterval(playBar, 4600);
    this.timers.push(id);
  }

  // ---- Mood 3: Gotham Rain & Cathedral Bells (E minor) ----
  runStormAndBells() {
    this.startRainNoise(0.075);
    const pads = [
      [40, 47, 52, 55], // Em
      [36, 43, 48, 52], // C
      [38, 45, 50, 54], // D
      [35, 42, 47, 51], // B
    ];
    const bellNotes = [52, 55, 59, 64, 59, 54, 52, 47];

    const playBar = () => {
      if (!this.isPlaying) return;
      const p = pads[this.step % pads.length];
      this.playOrganChord(p, 6.2, 0.055);
      const b = bellNotes[this.step % bellNotes.length];
      this.playBell(b, 0.115, 6.2);
      const tid = setTimeout(() => this.playBell(b - 12, 0.065, 5.6), 2800);
      this.timers.push(tid);
      this.step++;
    };

    playBar();
    const id = setInterval(playBar, 5800);
    this.timers.push(id);
  }

  // ---- Drum & Guitar Primitives ----
  playKick(time, level = 0.24) {
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(132, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(level, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.26);
    osc.connect(g);
    g.connect(this.master);
    osc.start(time);
    osc.stop(time + 0.28);
    this.activeNodes.push(osc);
  }

  playSnare(time, level = 0.11) {
    const len = Math.floor(this.ctx.sampleRate * 0.18);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 1850;
    hp.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(level, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.18);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.bus);
    src.start(time);
    this.activeNodes.push(src);
  }

  playHiHat(time, level = 0.045) {
    const len = Math.floor(this.ctx.sampleRate * 0.055);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.6);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6800;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(level, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.055);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.master);
    src.start(time);
    this.activeNodes.push(src);
  }

  playGuitarPluck(midi, time, dur = 1.6, level = 0.12) {
    const f = this.midiToFreq(midi);
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = f;

    // Plucked string warmth filter sweep + subtle harmonic grit
    const osc2 = this.ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = f * 2;
    const ovG = this.ctx.createGain();
    ovG.gain.value = 0.18;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 1.8;
    filter.frequency.setValueAtTime(Math.min(3600, f * 8), time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(320, f * 1.9), time + dur * 0.65);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(level, time + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(filter);
    osc2.connect(ovG);
    ovG.connect(filter);
    filter.connect(g);
    g.connect(this.bus);

    osc.start(time);
    osc2.start(time);
    osc.stop(time + dur + 0.05);
    osc2.stop(time + dur + 0.05);
    this.activeNodes.push(osc, osc2);
  }

  // ---- Mood 4: Atmospheric Gothic Guitar & Slow Rock Drums (E minor, ~86 BPM) ----
  runGuitarAndDrums() {
    const beat = 60 / 86; // ~0.697s per beat
    const barMs = beat * 4 * 1000;
    const progressions = [
      { root: 40, arp: [52, 59, 64, 67, 64, 59, 64, 71] }, // Em
      { root: 36, arp: [48, 55, 60, 64, 60, 55, 60, 67] }, // C
      { root: 38, arp: [50, 57, 62, 66, 62, 57, 62, 69] }, // D
      { root: 35, arp: [47, 54, 59, 62, 59, 54, 59, 66] }, // Bm
    ];

    const playBar = () => {
      if (!this.isPlaying) return;
      const now = this.ctx.currentTime + 0.04;
      const chord = progressions[this.step % progressions.length];

      // Deep strummed power chord on beat 1 (and subtle re-strum on beat 3)
      this.playGuitarPluck(chord.root, now, beat * 3.8, 0.14);
      this.playGuitarPluck(chord.root + 7, now + 0.022, beat * 3.4, 0.1);
      this.playGuitarPluck(chord.root + 12, now + 0.044, beat * 3.2, 0.085);

      // Clean Gothic arpeggiated guitar picking across 8 eighth notes
      for (let i = 0; i < 8; i++) {
        this.playGuitarPluck(chord.arp[i], now + i * (beat / 2), beat * 1.4, 0.068);
        this.playHiHat(now + i * (beat / 2), i % 2 === 0 ? 0.05 : 0.028);
      }

      // Punchy atmospheric rock drum groove
      this.playKick(now, 0.28);
      this.playSnare(now + beat, 0.115);
      this.playKick(now + beat * 2, 0.22);
      this.playKick(now + beat * 2.5, 0.16);
      this.playSnare(now + beat * 3, 0.125);

      this.step++;
    };

    playBar();
    const id = setInterval(playBar, barMs);
    this.timers.push(id);
  }
}
