'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Button, Badge } from '@enterprise-hms/ui';
import {
  Mic,
  MicOff,
  Camera,
  Sparkles,
  AlertTriangle,
  Loader2,
  Wand2,
  ShieldCheck,
} from 'lucide-react';
import { parsePrescriptionText, ParsedRxItem } from '@/lib/rxParser';

interface AiPrescriptionPanelProps {
  onItemsParsed: (items: ParsedRxItem[]) => void;
}

type Mode = 'voice' | 'photo';
type VoiceStage = 'idle' | 'listening' | 'review';

export default function AiPrescriptionPanel({ onItemsParsed }: AiPrescriptionPanelProps) {
  const [mode, setMode] = useState<Mode>('voice');
  const [stage, setStage] = useState<VoiceStage>('idle');
  const [text, setText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [listening, setListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(true);
  const [lang, setLang] = useState<'en-IN' | 'ta-IN'>('en-IN');
  const [micConsent, setMicConsent] = useState(true);
  const [ocrProgress, setOcrProgress] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<any>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textRef = useRef('');
  const pendingAutoConvertRef = useRef(false);
  const processedFinalIndicesRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    textRef.current = text;
  }, [text]);

  useEffect(() => {
    const SR =
      typeof window !== 'undefined'
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;
    setSpeechSupported(!!SR);
    return () => {
      try {
        pendingAutoConvertRef.current = false;
        recognitionRef.current?.abort?.();
        recognitionRef.current?.stop?.();
      } catch {
        // ignore cleanup errors
      }
    };
  }, []);

  const applyParsedItems = (sourceText: string, fromAutoStop: boolean) => {
    const items = parsePrescriptionText(sourceText);
    if (items.length === 0) {
      setError(
        fromAutoStop
          ? 'No medicines could be identified from the dictation. Edit the transcript below or add medicines manually.'
          : 'No medicines could be identified. Write one medicine per line, e.g. "Tab Paracetamol 500mg 1 tablet 1-0-1 x 5 days after food".'
      );
      setStage('review');
      return;
    }
    onItemsParsed(items);
    setStage('review');
    setMessage(
      `${items.length} medicine${items.length > 1 ? 's' : ''} populated below. Review and complete any missing fields before signing.`
    );
  };

  const startListening = () => {
    const SR =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      setSpeechSupported(false);
      setError('Voice dictation is not supported in this browser. Please type or use Chrome/Edge.');
      return;
    }
    if (!micConsent) {
      setError('Please confirm microphone consent before starting voice dictation.');
      return;
    }

    setError(null);
    setMessage(null);
    setInterimText('');
    processedFinalIndicesRef.current = new Set();
    pendingAutoConvertRef.current = true;

    const recognition = new SR();
    recognition.lang = lang;
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event: any) => {
      let newFinalChunk = '';
      let liveInterim = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result?.[0]?.transcript || '';
        if (result.isFinal) {
          if (!processedFinalIndicesRef.current.has(i)) {
            processedFinalIndicesRef.current.add(i);
            newFinalChunk += (newFinalChunk ? ' ' : '') + transcript.trim();
          }
        } else {
          liveInterim += transcript;
        }
      }

      setInterimText(liveInterim.trim());

      if (newFinalChunk.trim()) {
        setText((prev) => {
          const next = (prev ? prev.replace(/\s+$/, '') + '\n' : '') + newFinalChunk.trim();
          textRef.current = next;
          return next;
        });
      }
    };

    recognition.onerror = (event: any) => {
      pendingAutoConvertRef.current = false;
      setInterimText('');
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setError('Microphone permission denied. Please allow microphone access in your browser.');
      } else if (event.error === 'no-speech') {
        setError('No speech detected. Please speak closer to the microphone.');
      } else if (event.error === 'audio-capture') {
        setError('No microphone device found. Check your audio input settings.');
      } else if (event.error !== 'aborted') {
        setError(`Voice input error: ${event.error}`);
      }
      setListening(false);
      setStage(textRef.current.trim() ? 'review' : 'idle');
    };

    recognition.onend = () => {
      setListening(false);
      setInterimText('');
      if (pendingAutoConvertRef.current && textRef.current.trim()) {
        pendingAutoConvertRef.current = false;
        applyParsedItems(textRef.current, true);
      } else {
        pendingAutoConvertRef.current = false;
        setStage(textRef.current.trim() ? 'review' : 'idle');
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
      setStage('listening');
    } catch (err: any) {
      pendingAutoConvertRef.current = false;
      setError(err?.message || 'Unable to start microphone.');
      setListening(false);
    }
  };

  const stopListening = () => {
    pendingAutoConvertRef.current = true;
    try {
      recognitionRef.current?.stop();
    } catch {
      setListening(false);
      setInterimText('');
      if (textRef.current.trim()) {
        applyParsedItems(textRef.current, true);
      }
    }
  };

  const handlePhoto = async (file: File) => {
    setError(null);
    setMessage(null);
    setOcrProgress(0);
    try {
      const Tesseract = (await import('tesseract.js')).default;
      const result = await Tesseract.recognize(file, 'eng', {
        logger: (m: any) => {
          if (m.status === 'recognizing text') {
            setOcrProgress(Math.round((m.progress || 0) * 100));
          }
        },
      });
      const ocrText = result.data.text.trim();
      if (!ocrText) {
        setError('No text could be read from this photo. Try a clearer, straight photo in good light.');
      } else {
        setText(ocrText);
        textRef.current = ocrText;
        applyParsedItems(ocrText, false);
      }
    } catch (err: any) {
      setError(err.message || 'Photo reading failed. Please try again.');
    } finally {
      setOcrProgress(null);
    }
  };

  const handleManualConvert = () => {
    setError(null);
    setMessage(null);
    applyParsedItems(text, false);
  };

  return (
    <div className="p-3 bg-surface-subtle border border-border rounded-lg space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-text flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-info" />
          Voice &amp; AI Prescription Assistant
        </span>
        <div className="flex items-center gap-1.5">
          {stage !== 'idle' && (
            <Badge
              variant={stage === 'listening' ? 'critical' : 'info'}
              size="sm"
            >
              {stage === 'listening' ? 'Recording' : 'Review Draft'}
            </Badge>
          )}
          <Button
            variant={mode === 'voice' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setMode('voice')}
          >
            <Mic className="w-3.5 h-3.5 mr-1" />
            Voice
          </Button>
          <Button
            variant={mode === 'photo' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setMode('photo')}
          >
            <Camera className="w-3.5 h-3.5 mr-1" />
            Photo
          </Button>
        </div>
      </div>

      {mode === 'voice' && (
        <div className="space-y-2">
          {speechSupported ? (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Dictation language"
                className="px-2 py-1.5 rounded-md border border-border bg-surface text-text text-xs"
                value={lang}
                onChange={(e) => setLang(e.target.value as 'en-IN' | 'ta-IN')}
                disabled={listening}
              >
                <option value="en-IN">English (India)</option>
                <option value="ta-IN">Tamil</option>
              </select>
              {listening ? (
                <Button variant="destructive" size="sm" onClick={stopListening}>
                  <MicOff className="w-3.5 h-3.5 mr-1" />
                  Stop &amp; Populate
                </Button>
              ) : (
                <Button variant="primary" size="sm" onClick={startListening}>
                  <Mic className="w-3.5 h-3.5 mr-1" />
                  Start Dictation
                </Button>
              )}
              {listening && (
                <span className="inline-flex items-center gap-1.5 text-critical font-semibold">
                  <span className="w-2 h-2 rounded-full bg-critical animate-pulse" />
                  Listening…
                </span>
              )}
            </div>
          ) : (
            <p className="text-text-muted">
              Voice input is not supported in this browser. Please use Chrome/Edge, or type
              the prescription text below.
            </p>
          )}

          {listening && interimText && (
            <div
              aria-live="polite"
              className="p-2 rounded-md border border-info-border bg-info-bg/40 text-info-text italic"
            >
              Hearing: {interimText}
            </div>
          )}

          <label className="flex items-start gap-2 text-[11px] text-text-muted cursor-pointer">
            <input
              type="checkbox"
              checked={micConsent}
              onChange={(e) => setMicConsent(e.target.checked)}
              className="mt-0.5"
            />
            <span className="flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-stable shrink-0" />
              I consent to browser speech recognition. Raw audio is never recorded or stored.
            </span>
          </label>
        </div>
      )}

      {mode === 'photo' && (
        <div className="space-y-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handlePhoto(file);
              e.target.value = '';
            }}
          />
          <Button
            variant="primary"
            size="sm"
            disabled={ocrProgress !== null}
            onClick={() => fileInputRef.current?.click()}
          >
            {ocrProgress !== null ? (
              <>
                <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
                Reading photo… {ocrProgress}%
              </>
            ) : (
              <>
                <Camera className="w-3.5 h-3.5 mr-1" />
                Take / Upload Prescription Photo
              </>
            )}
          </Button>
          <p className="text-text-muted">
            Printed prescriptions read best. Always verify extracted text before signing.
          </p>
        </div>
      )}

      <textarea
        aria-label="Prescription transcript"
        className="w-full px-3 py-2 rounded-lg border border-border bg-surface text-text text-xs min-h-[88px]"
        placeholder={
          'Dictated or typed prescription (one medicine per line):\nTab Paracetamol 500mg 1 tablet 1-0-1 x 5 days after food'
        }
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          textRef.current = e.target.value;
        }}
      />

      <Button
        variant="outline"
        size="sm"
        className="w-full"
        disabled={!text.trim() || listening}
        onClick={handleManualConvert}
      >
        <Wand2 className="w-3.5 h-3.5 mr-1" />
        Apply Edited Transcript to Medicines
      </Button>

      {message && (
        <p className="p-2 rounded-lg bg-stable-bg text-stable-text border border-stable-border">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="p-2 rounded-lg bg-critical-bg text-critical-text border border-critical-border">
          {error}
        </p>
      )}

      <p className="flex items-start gap-1.5 text-text-muted">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        Draft only — stopping dictation populates the list below, never signs or transmits.
        Verify every medicine, dose, route, frequency, and duration before signing.
      </p>
    </div>
  );
}
