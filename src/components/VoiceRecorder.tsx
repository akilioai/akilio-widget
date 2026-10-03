import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { AkilioResolvedCopy } from '../lib/copy';
import { CloseIcon, MicrophoneIcon, SendIcon, StopIcon } from './Icons';

interface VoiceRecorderProps {
  children?: ReactNode;
  disabled: boolean;
  copy: AkilioResolvedCopy;
  onSubmit: (audio: Blob, signal: AbortSignal) => Promise<void>;
  onBusyChange?: (busy: boolean) => void;
}

export function VoiceRecorder({
  children,
  disabled,
  copy,
  onSubmit,
  onBusyChange,
}: VoiceRecorderProps) {
  const [elapsed, setElapsed] = useState(0);
  const [recording, setRecording] = useState(false);
  const [starting, setStarting] = useState(false);
  const [sending, setSending] = useState(false);
  const [audio, setAudio] = useState<Blob | null>(null);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const request = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const supported =
    typeof MediaRecorder !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia;

  const release = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
  };
  const cancel = () => {
    generation.current += 1;
    request.current?.abort();
    request.current = null;
    if (recorder.current) {
      recorder.current.onstop = null;
      if (recorder.current.state !== 'inactive') recorder.current.stop();
    }
    recorder.current = null;
    release();
    setRecording(false);
    setStarting(false);
    setSending(false);
    setAudio(null);
    onBusyChange?.(false);
  };

  useEffect(() => {
    if (disabled) cancel();
    // Permission revocation must stop capture/upload even if recording has started.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled]);
  useEffect(
    () => () => {
      generation.current += 1;
      request.current?.abort();
      if (recorder.current) {
        recorder.current.onstop = null;
        if (recorder.current.state !== 'inactive') recorder.current.stop();
      }
      release();
      onBusyChange?.(false);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    },
    []
  );
  useEffect(() => {
    if (!audio) {
      setUrl('');
      return;
    }
    const next = URL.createObjectURL(audio);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [audio]);

  useEffect(() => {
    if (!recording) return;
    const started = Date.now();
    setElapsed(0);
    const tick = setInterval(
      () => setElapsed(Math.floor((Date.now() - started) / 1000)),
      1000
    );
    return () => clearInterval(tick);
  }, [recording]);

  const start = async () => {
    if (disabled || recording || starting || sending) return;
    setStarting(true);
    setError('');
    const current = ++generation.current;
    let acquired: MediaStream | null = null;
    try {
      acquired = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (generation.current !== current) {
        acquired.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = acquired;
      const mimeType = [
        'audio/webm;codecs=opus',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ].find((type) => MediaRecorder.isTypeSupported(type));
      if (!mimeType) throw new Error('Unsupported recorder');
      const active = new MediaRecorder(acquired, { mimeType });
      recorder.current = active;
      const chunks: Blob[] = [];
      let size = 0;
      active.ondataavailable = (event) => {
        if (generation.current !== current || !event.data.size) return;
        size += event.data.size;
        if (size > 10 * 1024 * 1024) {
          cancel();
          setError(copy.voiceFailure);
          return;
        }
        chunks.push(event.data);
      };
      active.onerror = () => {
        cancel();
        setError(copy.voiceFailure);
      };
      active.onstop = () => {
        release();
        setRecording(false);
        if (generation.current === current)
          setAudio(new Blob(chunks, { type: active.mimeType }));
      };
      active.start(1000);
      setRecording(true);
      timer.current = setTimeout(
        () => active.state === 'recording' && active.stop(),
        300000
      );
    } catch {
      acquired?.getTracks().forEach((track) => track.stop());
      if (generation.current === current) {
        release();
        setError(copy.voicePermissionError);
      }
    } finally {
      if (generation.current === current) setStarting(false);
    }
  };

  const send = async () => {
    if (!audio || sending || disabled) return;
    const controller = new AbortController();
    request.current = controller;
    setSending(true);
    setError('');
    onBusyChange?.(true);
    try {
      await onSubmit(audio, controller.signal);
      if (!controller.signal.aborted) setAudio(null);
    } catch {
      if (!controller.signal.aborted) setError(copy.voiceFailure);
    } finally {
      if (request.current === controller) {
        request.current = null;
        setSending(false);
        onBusyChange?.(false);
      }
    }
  };

  const active = recording || starting || sending || !!audio;
  const duration = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`;
  return (
    <>
      <div className='akilio-composer-box'>
        {!active && children}
        {active && (
          <div className='akilio-voice-input'>
            {audio && !sending ? (
              <audio controls src={url} aria-label={copy.sendVoice} />
            ) : (
              <>
                <span
                  className={
                    recording
                      ? 'akilio-voice-dot'
                      : 'akilio-voice-dot akilio-voice-dot--waiting'
                  }
                  aria-hidden='true'
                />
                <span role='status'>
                  {sending
                    ? copy.voiceTranscribing
                    : starting
                      ? copy.recordVoice
                      : copy.stopVoice}
                </span>
                {recording && (
                  <time className='akilio-voice-duration'>{duration}</time>
                )}
              </>
            )}
          </div>
        )}
        {supported && !sending && (
          <button
            type='button'
            className='akilio-composer-submit'
            disabled={disabled || starting}
            aria-label={
              audio
                ? copy.sendVoice
                : recording
                  ? copy.stopVoice
                  : copy.recordVoice
            }
            title={
              audio
                ? copy.sendVoice
                : recording
                  ? copy.stopVoice
                  : copy.recordVoice
            }
            onClick={() =>
              audio
                ? void send()
                : recording
                  ? recorder.current?.stop()
                  : void start()
            }
          >
            {audio ? (
              <SendIcon />
            ) : recording ? (
              <StopIcon />
            ) : (
              <MicrophoneIcon />
            )}
          </button>
        )}
        {active && (
          <button
            type='button'
            className='akilio-composer-submit'
            aria-label={copy.cancelVoice}
            title={copy.cancelVoice}
            onClick={cancel}
          >
            <CloseIcon />
          </button>
        )}
      </div>
      {error && (
        <div className='akilio-voice-error' role='alert'>
          {error}
        </div>
      )}
    </>
  );
}
