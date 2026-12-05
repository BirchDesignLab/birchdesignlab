/**
 * BDL-015 Tare: the Thermal look's sound, off until the visitor turns it on. After Tare's own spec
 * (tare/hooks/features/look/themes/thermal/sound.ts): a warm hum of brown noise through a low filter (280 to 420 Hz)
 * with two low sines, A1 and E2, quieter while the cache cools and silent once it is cold; its cues are a thermal
 * printer's: a head sweep when a message goes, a tick, and a row of ticks with a bell when a handoff lands.
 * Here the hum also rises with the conversation on screen. WebAudio, built on the first press of the toggle.
 */
export function makeSound() {
  let ac: AudioContext | null = null;
  let master: GainNode, hum: GainNode, low: BiquadFilterNode, noise: AudioBuffer;
  let on = false;

  const build = () => {
    ac = new AudioContext();
    master = ac.createGain(); master.gain.value = 0.55; master.connect(ac.destination);
    // brown noise, four seconds, looped
    const len = ac.sampleRate * 4;
    noise = ac.createBuffer(1, len, ac.sampleRate);
    const d = noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    const src = ac.createBufferSource(); src.buffer = noise; src.loop = true;
    low = ac.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 280;
    hum = ac.createGain(); hum.gain.value = 0;
    const ng = ac.createGain(); ng.gain.value = 0.22;
    src.connect(low).connect(ng).connect(hum);
    for (const hz of [55, 82.41]) { // A1, E2
      const o = ac.createOscillator(); o.frequency.value = hz;
      const g = ac.createGain(); g.gain.value = 0.08;
      o.connect(g).connect(hum); o.start();
    }
    hum.connect(master); src.start();
  };

  /** A burst of the noise buffer through a band filter: the printer's head and ticks. */
  const burst = (at: number, gain: number, release: number, hz: number, to?: number) => {
    if (!ac) return;
    const s = ac.createBufferSource(); s.buffer = noise;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(hz, at); if (to) f.frequency.linearRampToValueAtTime(to, at + release);
    const g = ac.createGain(); g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(0.0001, at + release);
    s.connect(f).connect(g).connect(master); s.start(at, Math.random() * 3); s.stop(at + release + 0.05);
  };
  const tone = (at: number, hz: number, gain: number, release: number, type: OscillatorType = 'sine') => {
    if (!ac) return;
    const o = ac.createOscillator(); o.type = type; o.frequency.value = hz;
    const g = ac.createGain(); g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(0.0001, at + release);
    o.connect(g).connect(master); o.start(at); o.stop(at + release + 0.05);
  };

  return {
    get on() { return on; },
    toggle(): boolean {
      on = !on;
      if (on && !ac) build();
      if (ac) void (on ? ac.resume() : ac.suspend());
      return on;
    },
    /** The hum: `level` 0 (silent, a cold cache) to 1 (warm), `heat` 0 to 1 with the conversation on screen. */
    hum(level: number, heat: number) {
      if (!ac || !on) return;
      hum.gain.setTargetAtTime(level * 0.7, ac.currentTime, 0.25);
      low.frequency.setTargetAtTime(280 + 140 * heat, ac.currentTime, 0.25);
    },
    /** A message going: the printer head's sweep. */
    send() { if (ac && on) { const t = ac.currentTime; burst(t, 0.18, 0.35, 400, 1600); tone(t, 98, 0.08, 0.35); } },
    /** One tick. */
    tick() { if (ac && on) burst(ac.currentTime, 0.12, 0.03, 1900); },
    /** A handoff landing: five ticks, then the bell. */
    bell() {
      if (!ac || !on) return;
      const t = ac.currentTime;
      for (let i = 0; i < 5; i++) tone(t + i * 0.05, 2600, 0.04, 0.03, 'square');
      tone(t + 0.3, 329.63, 0.18, 1.2);
    },
  };
}
export type Sound = ReturnType<typeof makeSound>;
