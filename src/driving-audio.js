import { asset } from 'aura-kit/media.js';

const recordings = {
  idle: 'assets/motor-ralenti.mp3', cruise: 'assets/diesel-carga.mp3', power: 'assets/motor-fuerza.mp3',
  jake: 'assets/freno-motor.mp3', rub: 'assets/freno-roce.mp3', horn: 'assets/bocina.mp3', air: 'assets/aire-freno.mp3',
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const bell = (x, middle, width) => Math.exp(-(((x - middle) / width) ** 2));

// Folds the tail of a recording over its head so the loop has no click.
function seamless(ctx, source, trim = .25, overlap = .55) {
  const rate = source.sampleRate, start = Math.floor(trim * rate), fade = Math.floor(Math.min(overlap, source.duration * .2) * rate);
  const length = source.length - start * 2 - fade;
  if (length < rate * .5) return source;
  const loop = ctx.createBuffer(source.numberOfChannels, length, rate);
  for (let channel = 0; channel < source.numberOfChannels; channel++) {
    const from = source.getChannelData(channel), to = loop.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      const t = Math.min(1, i / fade);
      to[i] = from[start + i] * Math.sqrt(t) + (t < 1 ? from[start + length + i] * Math.sqrt(1 - t) : 0);
    }
  }
  return loop;
}

export function createDrivingAudio() {
  let audio, loaded = 0;
  const files = Object.fromEntries(Object.entries(recordings).map(([name, path]) => [name, (async () => {
    try {
      const response = await fetch(asset(path));
      if (!response.ok) return null;
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength) loaded++;
      return bytes;
    } catch { return null; }
  })()]));

  function unlock() {
    if (audio) {
      if (audio.ctx.state === 'suspended') void audio.ctx.resume().catch(() => {});
      return;
    }
    const Context = window.AudioContext ?? window.webkitAudioContext;
    if (!Context) return;
    const ctx = new Context();
    void ctx.resume().catch(() => {});
    const gain = (value, to) => { const g = ctx.createGain(); g.gain.value = value; g.connect(to); return g; };
    const filter = (type, frequency, q, to) => {
      const f = ctx.createBiquadFilter();
      f.type = type; f.frequency.value = frequency; f.Q.value = q; f.connect(to);
      return f;
    };
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -15; limiter.ratio.value = 5; limiter.attack.value = .006; limiter.release.value = .16;
    limiter.connect(ctx.destination);
    const master = gain(0, limiter);
    const engineTone = filter('lowpass', 1800, .5, gain(1, master));
    const chest = filter('lowshelf', 130, .7, engineTone);
    chest.gain.value = 7;
    const engines = { idle: gain(0, chest), cruise: gain(0, chest), power: gain(0, chest), jake: gain(0, chest) };

    // Six cylinders fire three times per turn. The grit makes that pulse audible on a phone.
    const grit = ctx.createWaveShaper(), curve = new Float32Array(257);
    for (let i = 0; i < 257; i++) curve[i] = Math.tanh((i / 128 - 1) * 3.4);
    grit.curve = curve;
    const pulseTone = filter('lowpass', 330, .8, chest), pulseGain = gain(0, pulseTone);
    grit.connect(pulseGain);
    const firing = ctx.createOscillator(), rumble = ctx.createOscillator();
    firing.type = 'sawtooth'; rumble.type = 'triangle';
    firing.connect(gain(.5, grit)); rumble.connect(gain(.6, grit));
    firing.start(); rumble.start();

    const hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), data = hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = to => { const n = ctx.createBufferSource(); n.buffer = hiss; n.loop = true; n.connect(to); n.start(0, Math.random()); };
    const roadGain = gain(0, master), roadTone = filter('bandpass', 120, .5, roadGain), windGain = gain(0, master);
    noise(roadTone); noise(filter('bandpass', 620, .4, windGain));
    // Compression-release bark: exhaust noise chopped once per cylinder.
    const barkGain = gain(0, chest), chopped = gain(0, barkGain);
    noise(filter('bandpass', 260, .7, chopped));
    const chopper = ctx.createOscillator(); chopper.type = 'sawtooth'; chopper.connect(gain(.75, chopped.gain)); chopper.start();
    const turboGain = gain(0, master), turbo = ctx.createOscillator(); turbo.type = 'sine'; turbo.connect(turboGain); turbo.start();
    const passing = gain(0, master), passingTone = filter('lowpass', 900, .5, passing);
    noise(passingTone);
    audio = { ctx, master, engineTone, engines, pulseGain, pulseTone, firing, rumble, roadGain, roadTone, windGain, barkGain, chopper,
      turbo, turboGain, passing, passingEngine: null, rubGain: gain(0, master), loops: {}, shots: {},
      lastBrake: 0, lastShift: 0, lastThump: 0, braked: false, hornVoice: null };

    for (const [name, pending] of Object.entries(files)) void pending.then(async bytes => {
      if (!bytes) return;
      let sound;
      try { sound = await ctx.decodeAudioData(bytes); } catch { return; }
      if (name === 'air' || name === 'horn') { audio.shots[name] = sound; return; }
      const start = (buffer, to) => {
        const source = ctx.createBufferSource();
        source.buffer = buffer; source.loop = true; source.connect(to); source.start();
        return source;
      };
      const loop = seamless(ctx, sound);
      audio.loops[name] = start(loop, name === 'rub' ? audio.rubGain : engines[name]);
      if (name === 'cruise') audio.passingEngine = start(loop, passingTone);
    });
  }

  function shot(buffer, level, rate = 1) {
    if (!buffer) return null;
    const source = audio.ctx.createBufferSource(), g = audio.ctx.createGain();
    source.buffer = buffer; source.playbackRate.value = rate; g.gain.value = level;
    source.connect(g).connect(audio.master);
    source.start();
    return { source, g };
  }
  function knock(level) {
    const { ctx, master } = audio, now = ctx.currentTime, tone = ctx.createOscillator(), g = ctx.createGain();
    tone.frequency.setValueAtTime(92, now); tone.frequency.exponentialRampToValueAtTime(38, now + .16);
    g.gain.setValueAtTime(level, now); g.gain.exponentialRampToValueAtTime(.001, now + .24);
    tone.connect(g).connect(master); tone.start(now); tone.stop(now + .26);
  }

  function update(truck, { brake, muted, volume, horn, nearest }) {
    if (audio?.ctx.state !== 'running') return;
    const a = audio, now = a.ctx.currentTime, cabin = truck.view === 'cabina', rpm = truck.rpm;
    const set = (param, value, time = .07) => param.setTargetAtTime(value, now, time);
    set(a.master.gain, muted ? 0 : volume * 1.9);
    for (const [name, reference] of [['idle', 650], ['cruise', 1050], ['power', 1600], ['jake', 1700]]) {
      if (a.loops[name]) set(a.loops[name].playbackRate, clamp(rpm / reference, .45, 2.1), .05);
    }
    const { load, jake } = truck;
    set(a.engines.idle.gain, bell(rpm, 600, 330) * (.85 - load * .3));
    set(a.engines.cruise.gain, bell(rpm, 1130, 420) * (.42 + load * .42) * (1 - jake * .55));
    set(a.engines.power.gain, (.10 + load * .92) * clamp((rpm - 760) / 620, 0, 1) * (1 - jake * .7));
    set(a.engines.jake.gain, jake * (.45 + .62 * clamp((rpm - 900) / 900, 0, 1)), .045);
    const cylinder = rpm / 20;
    set(a.firing.frequency, cylinder, .04); set(a.rumble.frequency, cylinder / 2, .04); set(a.chopper.frequency, cylinder, .04);
    set(a.pulseGain.gain, .085 + load * .15 + jake * .10);
    set(a.pulseTone.frequency, 190 + load * 330 + jake * 280);
    set(a.barkGain.gain, jake * (.35 + rpm / 3100), .04);
    set(a.engineTone.frequency, (cabin ? 640 : 2100) + load * (cabin ? 720 : 3300) + jake * (cabin ? 1100 : 4300));
    set(a.turbo.frequency, 1900 + truck.boost * 3100 + rpm * .55, .12);
    set(a.turboGain.gain, truck.boost ** 2 * (cabin ? .006 : .013));
    const loose = truck.grip < .6 ? 1 : 0;
    set(a.roadGain.gain, clamp(truck.v / 25, 0, 1) * (.16 + loose * .42) + clamp(truck.slip - .07, 0, .2) * 1.4);
    set(a.roadTone.frequency, 85 + truck.v * 14 + loose * 260);
    set(a.windGain.gain, (truck.v / 27) ** 2 * (cabin ? .035 : .06));
    set(a.rubGain.gain, truck.brakePressure * clamp(truck.v / 5, 0, 1) * (.16 + clamp((truck.brakeTemp - 120) / 500, 0, .4)) + truck.scrape * .3);
    if (a.loops.rub) set(a.loops.rub.playbackRate, .72 + truck.v * .018);

    const close = nearest ? clamp(1 - nearest.distance / 75, 0, 1) ** 2 : 0;
    set(a.passing.gain, close * (.12 + (nearest?.size ?? 0) * .3));
    if (nearest && a.passingEngine) set(a.passingEngine.playbackRate, clamp((1.35 - nearest.size * .35) * (1 + nearest.approach / 340), .5, 2));

    if (brake && truck.brakePressure > .3) a.braked = true;
    if (!brake && a.braked && now - a.lastBrake > .3) {
      a.braked = false; a.lastBrake = now;
      shot(a.shots.air, cabin ? .3 : .55);
    }
    if (truck.shift > .5 && now - a.lastShift > .5) {
      a.lastShift = now;
      shot(a.shots.air, .14, 1.9);
      knock(.12);
    }
    if (truck.thump > .34 && now - a.lastThump > .22) { a.lastThump = now; knock(clamp(truck.thump * .7, .12, .5)); }
    if (horn && !a.hornVoice && !muted) {
      a.hornVoice = shot(a.shots.horn, .7) ?? {};
      if (a.hornVoice.source) Object.assign(a.hornVoice.source, { loop: true, loopStart: .35, loopEnd: Math.max(.5, a.shots.horn.duration - .7) });
    } else if (!horn && a.hornVoice) {
      const { source, g } = a.hornVoice;
      if (source) { g.gain.setTargetAtTime(0, now, .05); source.stop(now + .3); }
      a.hornVoice = null;
    }
  }
  return { unlock, update, get loaded() { return loaded; } };
}
