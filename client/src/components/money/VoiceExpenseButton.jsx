import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, ShieldCheck } from 'lucide-react';
import { Button } from '../ui/primitives.jsx';
import { cn } from '../../lib/utils.js';

const VOICE_LANGS = [
  { code: 'en-IN', label: 'EN' },
  { code: 'hi-IN', label: 'HI' },
];

function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export default function VoiceExpenseButton({ onTranscript, disabled = false, className }) {
  const [lang, setLang] = useState('en-IN');
  const [listening, setListening] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const recognitionRef = useRef(null);
  const SpeechRecognitionCtor = getSpeechRecognitionCtor();
  const isSupported = Boolean(SpeechRecognitionCtor);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort?.();
      } catch {
        // Ignore cleanup errors.
      }
      recognitionRef.current = null;
    };
  }, []);

  function stopListening() {
    try {
      recognitionRef.current?.stop?.();
    } catch {
      // Ignore stop errors.
    }
    setListening(false);
  }

  function startListening() {
    if (!SpeechRecognitionCtor || disabled) return;
    setStatusMessage('');

    try {
      recognitionRef.current?.abort?.();
    } catch {
      // Ignore prior abort error.
    }

    try {
      const recognition = new SpeechRecognitionCtor();
      recognition.lang = lang;
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event) => {
        let combined = '';
        let isFinal = false;
        for (let i = 0; i < event.results.length; i += 1) {
          const res = event.results[i];
          if (res?.[0]?.transcript) {
            combined += `${res[0].transcript} `;
          }
          if (res.isFinal) {
            isFinal = true;
          }
        }
        const cleaned = combined.replace(/\s+/g, ' ').trim();
        if (cleaned && typeof onTranscript === 'function') {
          onTranscript(cleaned, { isFinal, lang });
        }
      };

      recognition.onerror = (event) => {
        const code = event?.error;
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setStatusMessage('Mic permission blocked — type or paste instead.');
        } else if (code === 'no-speech') {
          setStatusMessage('No speech detected — tap Speak and try again.');
        } else if (code !== 'aborted') {
          setStatusMessage('Voice recognition unavailable right now.');
        }
        setListening(false);
      };

      recognition.onend = () => {
        setListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      setListening(true);
      recognition.start();
    } catch {
      setListening(false);
      setStatusMessage('Could not start voice input in this browser.');
    }
  }

  function toggleListening() {
    if (listening) {
      stopListening();
    } else {
      startListening();
    }
  }

  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      <div
        className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-0.5"
        role="group"
        aria-label="Voice input language"
      >
        {VOICE_LANGS.map((opt) => {
          const active = lang === opt.code;
          return (
            <button
              key={opt.code}
              type="button"
              disabled={!isSupported || listening || disabled}
              onClick={() => setLang(opt.code)}
              aria-pressed={active}
              className={cn(
                'min-h-10 min-w-10 rounded-md px-2.5 text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50',
                active
                  ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]',
              )}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      <Button
        type="button"
        variant={listening ? 'danger' : 'outline'}
        onClick={toggleListening}
        disabled={!isSupported || disabled}
        aria-pressed={listening}
        aria-label={
          !isSupported
            ? 'Voice input unavailable in this browser'
            : listening
              ? 'Stop voice input'
              : `Speak expense in ${lang === 'hi-IN' ? 'Hindi' : 'English India'}`
        }
        title={
          isSupported
            ? `Speak expense (${lang})`
            : 'Web Speech API is not supported in this browser'
        }
      >
        {isSupported ? (
          <Mic className={cn('h-4 w-4', listening && 'animate-pulse')} aria-hidden="true" />
        ) : (
          <MicOff className="h-4 w-4" aria-hidden="true" />
        )}
        <span>{!isSupported ? 'Voice N/A' : listening ? 'Listening…' : 'Speak'}</span>
      </Button>

      <span className="inline-flex items-center gap-1 rounded-full bg-[#2F9E74]/14 px-2.5 py-1 text-[11px] font-semibold text-[var(--leaf-text)]">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>On-Device · Speech-to-text</span>
      </span>

      {statusMessage && (
        <p role="status" className="w-full text-xs text-[var(--text-muted)]">
          {statusMessage}
        </p>
      )}
    </div>
  );
}
