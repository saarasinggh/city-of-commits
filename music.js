// Smooth, Crack-Free Procedural Web Audio Engine + Evening Bird Sounds
// Pre-allocates reusable noise buffers, adds a DynamicsCompressor limiter,
// clamps lookahead catch-up so tab switches never burst/stall, and layers
// delicate echoing Rhine evening bird calls!
export class GothicMusicEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.limiter = null;
    this.reverb = null;
    this.bus = null;
    this.isPlaying = false;
    this.birdsEnabled = true;
    this.volume = 0.55;
    this.mood = 'organ'; // 'organ' | 'cello' | 'bells' | 'guitar'
    this.schedulerId = null;
    this.birdTimerId = null;
    this.nextBarTime = 0;
    this.lookaheadSec = 0.22;
    this.tickMs = 45;
    this.step = 0;
    this.rainNode = null;
    this.rainGain = null;
    this.snareBuf = null;
    this.hatBuf = null;
  }

  ensureContext() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx();

    // Soft brickwall limiter/compressor stops clipping & crackling permanently!
    this.limiter = this.ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -14;
    this.limiter.knee.value = 18;
    this.limiter.ratio.value = 6;
    this.limiter.attack.value = 0.008;
    this.limiter.release.value = 0.22;

    this.master = this.ctx.createGain();
    this.master.gain.value = 0.0001;

    const masterFilter = this.ctx.createBiquadFilter();
    masterFilter.type = 'lowpass';
    masterFilter.frequency.value = 3800;

    this.reverb = this.ctx.createConvolver();
    this.reverb.buffer = this.createCathedralImpulse(3.1, 2.7);

    const wet = this.ctx.createGain();
    wet.gain.value = 0.44;
    const dry = this.ctx.createGain();
    dry.gain.value = 0.68;

    this.bus = this.ctx.createGain();
    this.bus.connect(dry);
    this.bus.connect(this.reverb);
    this.reverb.connect(wet);
    dry.connect(masterFilter);
    wet.connect(masterFilter);
    masterFilter.connect(this.limiter);
    this.limiter.connect(this.master);
    this.master.connect(this.ctx.destination);

    // Pre-allocate reusable drum noise buffers ONCE (zero GC/buffer stutter!)
    this.snareBuf = this.makeNoiseBuffer(0.18, 2.4);
    this.hatBuf = this.makeNoiseBuffer(0.055, 3.8);
  }

  makeNoiseBuffer(dur, decay) {
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    return buf;
  }

  createCathedralImpulse(duration, decay) {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * duration);
    const impulse = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay) * 0.52;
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
      this.master.gain.setTargetAtTime(this.volume * 0.62, this.ctx.currentTime, 0.1);
    }
  }

  setBirdsEnabled(enabled) {
    this.birdsEnabled = enabled;
    if (enabled && this.isPlaying) this.scheduleNextBird(1200);
    else if (this.birdTimerId) { clearTimeout(this.birdTimerId); this.birdTimerId = null; }
  }

  setMood(mood) {
    this.mood = mood;
    if (this.isPlaying && this.ctx) {
      this.updateRainLevel();
      this.nextBarTime = this.ctx.currentTime + 0.08;
      this.step = 0;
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
    if (this.ctx.state !== 'running') {
      try { await this.ctx.resume(); } catch {}
    }
    this.isPlaying = true;
    this.step = 0;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(this.volume * 0.62, now, 0.35);
    this.ensureRainBed();
    this.updateRainLevel();
    this.nextBarTime = now + 0.08;
    this.startScheduler();
    if (this.birdsEnabled) this.scheduleNextBird(1800);
  }

  stop() {
    this.isPlaying = false;
    if (this.schedulerId !== null) { clearTimeout(this.schedulerId); this.schedulerId = null; }
    if (this.birdTimerId !== null) { clearTimeout(this.birdTimerId); this.birdTimerId = null; }
    if (this.ctx && this.master) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(0.0001, now, 0.22);
    }
    if (this.rainGain && this.ctx) {
      this.rainGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.25);
    }
  }

  ensureRainBed() {
    if (this.rainNode) return;
    const sr = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, sr * 3, sr);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < data.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      data[i] = (b0 + b1 + b2 + w * 0.08) * 1.25;
    }
    this.rainNode = this.ctx.createBufferSource();
    this.rainNode.buffer = buf;
    this.rainNode.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 0.45;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0.0001;
    this.rainNode.connect(bp); bp.connect(this.rainGain); this.rainGain.connect(this.bus);
    this.rainNode.start();
  }

  updateRainLevel() {
    if (!this.rainGain || !this.ctx) return;
    const level = this.mood === 'bells' ? 0.055 : this.mood === 'cello' ? 0.022 : 0.0001;
    this.rainGain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.55);
  }

  startScheduler() {
    if (this.schedulerId !== null) clearTimeout(this.schedulerId);
    const tick = () => {
      if (!this.isPlaying || !this.ctx) return;
      if (this.ctx.state !== 'running') { this.ctx.resume().catch(() => {}); }
      const now = this.ctx.currentTime;
      // CRITICAL FIX: Clamp catch-up so backgrounded tabs never burst/clip/die!
      if (this.nextBarTime < now - 0.15) {
        this.nextBarTime = now + 0.06;
      }
      while (this.nextBarTime < now + this.lookaheadSec) {
        const barDur = this.scheduleBar(this.nextBarTime, this.step);
        this.nextBarTime += Math.max(0.5, barDur);
        this.step++;
      }
      this.schedulerId = setTimeout(tick, this.tickMs);
    };
    tick();
  }

  // ---- Peaceful Evening Bird Calls (Chirps + Soft Distant Coos!) ----
  scheduleNextBird(delayMs) {
    if (this.birdTimerId) clearTimeout(this.birdTimerId);
    if (!this.isPlaying || !this.birdsEnabled) return;
    const wait = delayMs ?? (2800 + Math.random() * 4400);
    this.birdTimerId = setTimeout(() => {
      if (!this.isPlaying || !this.birdsEnabled || !this.ctx) return;
      const now = this.ctx.currentTime + 0.05;
      const roll = Math.random();
      if (roll < 0.65) {
        // Two-to-three delicate nightingale / thrush melodic chirps
        const count = 2 + Math.floor(Math.random() * 2);
        const baseF = 1650 + Math.random() * 950;
        for (let i = 0; i < count; i++) {
          this.playBirdChirp(now + i * (0.16 + Math.random() * 0.09), baseF * (0.94 + Math.random() * 0.16));
        }
      } else {
        // Soft distant twilight dove coo ("hoo-oooh")
        this.playDoveCoo(now, 460 + Math.random() * 90);
      }
      this.scheduleNextBird();
    }, wait);
  }

  playBirdChirp(t, freq) {
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * (1.28 + Math.random() * 0.18), t + 0.055);
    o.frequency.exponentialRampToValueAtTime(freq * 0.88, t + 0.14);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.048, t + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);

    o.connect(g); g.connect(this.bus);
    o.start(t); o.stop(t + 0.19);
  }

  playDoveCoo(t, freq) {
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 1.12, t + 0.18);
    o.frequency.exponentialRampToValueAtTime(freq * 0.92, t + 0.55);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.055, t + 0.09);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.62);

    o.connect(g); g.connect(this.bus);
    o.start(t); o.stop(t + 0.66);
  }

  scheduleBar(t, step) {
    if (this.mood === 'organ') return this.scheduleOrgan(t, step);
    if (this.mood === 'cello') return this.scheduleCello(t, step);
    if (this.mood === 'guitar') return this.scheduleGuitar(t, step);
    return this.scheduleBells(t, step);
  }

  // ---- Synthesis Primitives ----
  playOrganChord(midis, t, dur, gainLevel) {
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.0001, t);
    cg.gain.linearRampToValueAtTime(gainLevel, t + 0.85);
    cg.gain.setValueAtTime(gainLevel * 0.88, t + Math.max(1.0, dur - 1.1));
    cg.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(680, t);
    flt.frequency.linearRampToValueAtTime(1280, t + dur * 0.45);
    flt.frequency.linearRampToValueAtTime(560, t + dur);

    cg.connect(flt); flt.connect(this.bus);

    midis.forEach((m, idx) => {
      const f = this.midiToFreq(m);
      const o1 = this.ctx.createOscillator();
      o1.type = idx === 0 ? 'triangle' : 'sine';
      o1.frequency.value = f;
      o1.detune.value = -3 + idx * 1.5;
      const o2 = this.ctx.createOscillator();
      o2.type = 'triangle';
      o2.frequency.value = f * 2;
      const og = this.ctx.createGain(); og.gain.value = 0.12;
      o1.connect(cg); o2.connect(og); og.connect(cg);
      o1.start(t); o2.start(t);
      o1.stop(t + dur + 0.08); o2.stop(t + dur + 0.08);
    });
  }

  playMusicBoxNote(midi, t, dur, gainLevel) {
    const f = this.midiToFreq(midi);
    const o = this.ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainLevel, t + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.bus);
    o.start(t); o.stop(t + dur + 0.06);
  }

  playBell(midi, t, gainLevel, dur) {
    const f = this.midiToFreq(midi);
    for (const [ratio, amp, d] of [[0.5, 0.5, dur], [1.0, 0.9, dur * 0.85], [1.5, 0.28, dur * 0.5]]) {
      const o = this.ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * ratio;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gainLevel * amp, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(this.bus);
      o.start(t); o.stop(t + d + 0.06);
    }
  }

  playKick(t, level = 0.24) {
    const o = this.ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(128, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    o.connect(g); g.connect(this.limiter);
    o.start(t); o.stop(t + 0.26);
  }

  playDrumBuffer(buf, t, type, freq, q, level, toBus = false) {
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const flt = this.ctx.createBiquadFilter(); flt.type = type; flt.frequency.value = freq; flt.Q.value = q;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(level, t);
    src.connect(flt); flt.connect(g); g.connect(toBus ? this.bus : this.limiter);
    src.start(t);
  }

  playGuitarPluck(midi, t, dur, level) {
    const f = this.midiToFreq(midi);
    const o1 = this.ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = f;
    const o2 = this.ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = f;
    o2.detune.value = 5;
    const flt = this.ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.Q.value = 1.4;
    flt.frequency.setValueAtTime(Math.min(3200, f * 7), t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(300, f * 1.8), t + dur * 0.6);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o1.connect(flt); o2.connect(flt); flt.connect(g); g.connect(this.bus);
    o1.start(t); o2.start(t);
    o1.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }

  // ---- Schedules ----
  scheduleOrgan(t, step) {
    const chords = [
      [38, 50, 53, 57, 62], [34, 46, 53, 58, 62], [31, 43, 50, 55, 58], [33, 45, 52, 55, 61],
      [38, 50, 53, 57, 65], [41, 48, 53, 57, 60], [34, 46, 50, 57, 62], [33, 45, 52, 56, 59],
    ];
    const melody = [74, 72, 69, 70, 69, 65, 64, 69, 72, 74, 77, 76, 74, 73, 74, 69];
    const ch = chords[step % chords.length];
    this.playOrganChord(ch, t, 4.9, 0.068);
    if (step % 2 === 0) this.playBell(ch[0] + 24, t, 0.048, 4.2);
    this.playMusicBoxNote(melody[(step * 2) % melody.length], t + 1.0, 2.2, 0.055);
    this.playMusicBoxNote(melody[(step * 2 + 1) % melody.length], t + 2.8, 2.4, 0.048);
    return 4.8;
  }

  scheduleCello(t, step) {
    const chords = [[36, 48, 51, 55], [32, 44, 48, 51], [34, 46, 50, 53], [31, 43, 47, 50]];
    const arp = [60, 63, 67, 72, 68, 67, 63, 62, 60, 67, 70, 74, 71, 67, 62, 59];
    this.playOrganChord(chords[step % chords.length], t, 4.8, 0.055);
    for (let i = 0; i < 4; i++) this.playMusicBoxNote(arp[(step * 4 + i) % arp.length], t + 0.4 + i * 1.0, 2.2, 0.065);
    return 4.4;
  }

  scheduleBells(t, step) {
    const pads = [[40, 47, 52, 55], [36, 43, 48, 52], [38, 45, 50, 54], [35, 42, 47, 51]];
    const bells = [52, 55, 59, 64, 59, 54, 52, 47];
    this.playOrganChord(pads[step % pads.length], t, 5.6, 0.048);
    const b = bells[step % bells.length];
    this.playBell(b, t, 0.095, 5.4);
    this.playBell(b - 12, t + 2.6, 0.058, 4.8);
    return 5.4;
  }

  scheduleGuitar(t, step) {
    const beat = 60 / 84;
    const prog = [
      { root: 40, arp: [52, 59, 64, 67, 64, 59, 64, 71] },
      { root: 36, arp: [48, 55, 60, 64, 60, 55, 60, 67] },
      { root: 38, arp: [50, 57, 62, 66, 62, 57, 62, 69] },
      { root: 35, arp: [47, 54, 59, 62, 59, 54, 59, 66] },
    ];
    const ch = prog[step % prog.length];
    this.playGuitarPluck(ch.root, t, beat * 3.6, 0.095);
    this.playGuitarPluck(ch.root + 7, t + 0.018, beat * 3.2, 0.068);
    for (let i = 0; i < 8; i++) {
      const nt = t + i * (beat / 2);
      this.playGuitarPluck(ch.arp[i], nt, beat * 1.25, 0.048);
      this.playDrumBuffer(this.hatBuf, nt, 'highpass', 6500, 0.8, i % 2 === 0 ? 0.045 : 0.024, false);
    }
    this.playKick(t, 0.24);
    this.playDrumBuffer(this.snareBuf, t + beat, 'bandpass', 1800, 0.8, 0.11, true);
    this.playKick(t + beat * 2, 0.19);
    this.playKick(t + beat * 2.5, 0.14);
    this.playDrumBuffer(this.snareBuf, t + beat * 3, 'bandpass', 1800, 0.8, 0.12, true);
    return beat * 4;
  }
}
