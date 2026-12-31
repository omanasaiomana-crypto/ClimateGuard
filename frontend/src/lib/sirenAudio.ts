/**
 * Offline Web Audio API Emergency Siren & TTS Fallback.
 * Works 100% locally in the browser with zero internet or external API calls.
 */

let sharedCtx: AudioContext | null = null;
let loopNodes: {
  osc: OscillatorNode;
  subOsc: OscillatorNode;
  lfo: OscillatorNode;
  gain: GainNode;
} | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedCtx || sharedCtx.state === "closed") {
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === "suspended") {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function stopSirenLoop(): void {
  if (!loopNodes) return;
  try {
    loopNodes.osc.stop();
    loopNodes.subOsc.stop();
    loopNodes.lfo.stop();
    loopNodes.osc.disconnect();
    loopNodes.subOsc.disconnect();
    loopNodes.lfo.disconnect();
    loopNodes.gain.disconnect();
  } catch {
    // ignore cleanup errors
  }
  loopNodes = null;
}

export function startSirenLoop(volume = 0.55): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  stopSirenLoop();

  const osc = ctx.createOscillator();
  const subOsc = ctx.createOscillator();
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  const gain = ctx.createGain();

  osc.type = "sawtooth";
  osc.frequency.value = 980;
  subOsc.type = "square";
  subOsc.frequency.value = 490;

  lfo.type = "sine";
  lfo.frequency.value = 2.4;
  lfoGain.gain.value = 340;
  lfo.connect(lfoGain);
  lfoGain.connect(osc.frequency);

  gain.gain.value = volume;

  osc.connect(gain);
  subOsc.connect(gain);
  gain.connect(ctx.destination);

  osc.start();
  subOsc.start();
  lfo.start();

  loopNodes = { osc, subOsc, lfo, gain };
}

export function playSirenBurst(durationMs = 2800, volume = 0.6): void {
  startSirenLoop(volume);
  window.setTimeout(() => {
    stopSirenLoop();
  }, durationMs);
}

export function speakOfflineBrowser(text: string, lang = "en-IN"): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      playSirenBurst(1600, 0.5);
      resolve();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = lang.includes("-") ? lang : `${lang}-IN`;
      utter.rate = 0.95;
      utter.volume = 1.0;
      utter.onend = () => resolve();
      utter.onerror = () => {
        playSirenBurst(1600, 0.5);
        resolve();
      };
      window.speechSynthesis.speak(utter);
    } catch {
      playSirenBurst(1600, 0.5);
      resolve();
    }
  });
}
