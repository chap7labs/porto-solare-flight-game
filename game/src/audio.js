export function createProceduralFlightAudio() {
  let ctx = null, master = null, engineOsc = null, engineGain = null, windGain = null, stallOsc = null, stallGain = null;
  let muted = false;

  function ensureStarted() {
    if (ctx || muted || typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = 0.16;
    master.connect(ctx.destination);

    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 54;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 210;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0.25;
    engineOsc.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(master);
    engineOsc.start();

    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 520;
    windGain = ctx.createGain();
    windGain.gain.value = 0.04;
    noise.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    noise.start();

    stallOsc = ctx.createOscillator();
    stallOsc.type = 'triangle';
    stallOsc.frequency.value = 640;
    stallGain = ctx.createGain();
    stallGain.gain.value = 0;
    stallOsc.connect(stallGain);
    stallGain.connect(master);
    stallOsc.start();
  }

  function update(ac) {
    if (!ctx || muted) return;
    if (ctx.state === 'suspended') ctx.resume();
    const now = ctx.currentTime;
    engineOsc.frequency.setTargetAtTime(42 + ac.throttle * 68 + ac.speed * 0.22, now, 0.08);
    engineGain.gain.setTargetAtTime(0.14 + ac.throttle * 0.28, now, 0.08);
    windGain.gain.setTargetAtTime(Math.min(0.24, ac.speed * 0.0028), now, 0.1);
    stallGain.gain.setTargetAtTime(ac.stallWarning && !ac.crashed ? 0.12 : 0, now, 0.05);
  }

  function playChime(freq = 660) {
    if (!ctx || muted) return;
    const now = ctx.currentTime, osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.35, now + 0.18);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  function toggleMute() {
    muted = !muted;
    if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.16, ctx.currentTime, 0.05);
    return muted;
  }

  return { ensureStarted, update, playChime, toggleMute };
}
