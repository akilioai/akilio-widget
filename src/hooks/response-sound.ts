import { useCallback, useEffect, useRef } from 'react';

type BrowserAudioContext = AudioContext & { close: () => Promise<void> };

function createAudioContext(): BrowserAudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioContextConstructor =
    window.AudioContext ||
    (window as typeof window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioContextConstructor) return null;
  try {
    return new AudioContextConstructor() as BrowserAudioContext;
  } catch {
    return null;
  }
}

/**
 * Generates a short notification chime without downloading an audio asset.
 * prepare() should run during the user's send gesture so browser autoplay
 * policies allow play() to run when the asynchronous response finishes.
 */
export function useResponseSound(enabled: boolean, volume: number) {
  const contextRef = useRef<BrowserAudioContext | null>(null);
  const effectiveVolume = Math.min(1, Math.max(0, Number(volume) || 0));

  const prepare = useCallback(() => {
    if (!enabled) return;
    const context = contextRef.current || createAudioContext();
    if (!context) return;
    contextRef.current = context;
    if (context.state === 'suspended') void context.resume().catch(() => {});
  }, [enabled]);

  const play = useCallback(() => {
    if (!enabled || effectiveVolume === 0) return;
    const context = contextRef.current;
    if (!context || context.state !== 'running') return;
    try {
      const start = context.currentTime;
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(effectiveVolume, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);
      gain.connect(context.destination);

      [659.25, 880].forEach((frequency, index) => {
        const oscillator = context.createOscillator();
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(frequency, start);
        oscillator.connect(gain);
        oscillator.start(start + index * 0.08);
        oscillator.stop(start + 0.42);
      });
    } catch {
      // Audio is an optional enhancement; never interrupt chat delivery.
    }
  }, [effectiveVolume, enabled]);

  useEffect(
    () => () => {
      const context = contextRef.current;
      contextRef.current = null;
      if (context && context.state !== 'closed')
        void context.close().catch(() => {});
    },
    []
  );

  return { prepare, play };
}
