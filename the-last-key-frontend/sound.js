// All sounds are generated in the browser with the Web Audio API (no audio files needed)

let audioCtx = null;
let master = null;
let heartbeatTimer = null;
let soundOn = true;

// Must be called after a click (browsers block audio before user interaction)
function initSound() {
  if (audioCtx) return;
  audioCtx = new AudioContext();
  master = audioCtx.createGain();
  master.gain.value = soundOn ? 0.7 : 0;
  master.connect(audioCtx.destination);

  // 1. Low electrical hum from the bulb
  const hum = audioCtx.createOscillator();
  hum.type = "sawtooth";
  hum.frequency.value = 50;
  const humFilter = audioCtx.createBiquadFilter();
  humFilter.type = "lowpass";
  humFilter.frequency.value = 140;
  const humGain = audioCtx.createGain();
  humGain.gain.value = 0.04;
  hum.connect(humFilter).connect(humGain).connect(master);
  hum.start();

  // 2. Dark rumble (filtered random noise, looped)
  const noise = audioCtx.createBufferSource();
  noise.buffer = makeNoiseBuffer(2);
  noise.loop = true;
  const rumbleFilter = audioCtx.createBiquadFilter();
  rumbleFilter.type = "lowpass";
  rumbleFilter.frequency.value = 180;
  const rumbleGain = audioCtx.createGain();
  rumbleGain.gain.value = 0.12;
  noise.connect(rumbleFilter).connect(rumbleGain).connect(master);
  noise.start();
}

function makeNoiseBuffer(seconds) {
  const buffer = audioCtx.createBuffer(1, audioCtx.sampleRate * seconds, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

// One low "thump" (used for heartbeat)
function thump(delay = 0, volume = 0.8) {
  if (!audioCtx) return;
  const t = audioCtx.currentTime + delay;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.frequency.setValueAtTime(70, t);
  osc.frequency.exponentialRampToValueAtTime(35, t + 0.15);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + 0.25);
}

// Start, speed up, or stop the heartbeat
function setHeartbeat(mode) {
  // mode: "off" | "normal" | "fast"
  clearInterval(heartbeatTimer);
  heartbeatTimer = null;
  if (mode === "off") return;
  const gap = mode === "fast" ? 700 : 1100;
  heartbeatTimer = setInterval(() => {
    thump(0);
    thump(0.18, 0.5); // "lub-dub"
  }, gap);
}

// Sharp scary hit when Ethan gets angry or grabs the knife
function sting() {
  if (!audioCtx) return;
  const t = audioCtx.currentTime;
  [110, 116.5, 233].forEach((freq) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sawtooth";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + 1.3);
  });
}

// Electric buzz when the light flickers
function buzz() {
  if (!audioCtx) return;
  const t = audioCtx.currentTime;
  const src = audioCtx.createBufferSource();
  src.buffer = makeNoiseBuffer(0.15);
  const filter = audioCtx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = 2500;
  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0.25, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
  src.connect(filter).connect(gain).connect(master);
  src.start(t);
}

function toggleSound() {
  soundOn = !soundOn;
  if (master) master.gain.value = soundOn ? 0.7 : 0;
  return soundOn;
}
