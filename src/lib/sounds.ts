const cues = [
  'game-end.webm',
  'move-check.mp3',
  'promote.mp3',
  'castle.mp3',
  'capture.mp3',
  'move-self.mp3',
] as const;
type Cue = (typeof cues)[number];
let context: AudioContext | undefined;
const buffers = new Map<Cue, AudioBuffer>();
const loading = new Map<Cue, Promise<void>>();
const playing = new Set<AudioBufferSourceNode>();
let sequence = 0;

// Decode once on the first gesture. Subsequent moves start synchronously.
export function prepareSounds() {
  if (!window.AudioContext) return;
  try {
    const ctx = context ??= new AudioContext({ latencyHint: 'interactive' });
    const resume = ctx.state === 'running' ? undefined : ctx.resume().catch(() => {});
    for (const cue of cues) {
      if (buffers.has(cue) || loading.has(cue)) continue;
      const task = fetch(`/sounds/${cue}`)
        .then(response => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          return response.arrayBuffer();
        })
        .then(data => ctx.decodeAudioData(data))
        .then(buffer => { buffers.set(cue, buffer); })
        .catch(error => console.warn(`Could not load ${cue} sound`, error))
        .finally(() => loading.delete(cue));
      loading.set(cue, task);
    }
    return resume;
  } catch {
    // Some private browsing environments disable Web Audio.
  }
}

export function stopSounds() {
  sequence++;
  for (const source of playing) source.stop();
  playing.clear();
}

export async function playMoveSound(
  move: { san: string; captured?: string; promotion?: string },
  gameOver = false
) {
  const resume = prepareSounds();
  const ctx = context;
  if (!ctx) return;
  const cue: Cue = gameOver || move.san.endsWith('#') ? 'game-end.webm'
    : move.san.endsWith('+') ? 'move-check.mp3'
    : move.promotion ? 'promote.mp3'
    : move.san.startsWith('O-O') ? 'castle.mp3'
    : move.captured ? 'capture.mp3'
    : 'move-self.mp3';

  const request = ++sequence;
  if (resume) await resume;
  if (!buffers.has(cue)) await loading.get(cue);
  const buffer = buffers.get(cue);
  if (!buffer || request !== sequence || ctx.state !== 'running') return;

  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(ctx.destination);
  source.onended = () => playing.delete(source);
  playing.add(source);
  source.start();
}
