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
} from 'lucide-react';
import { parsePrescriptionText, ParsedRxItem } from '@/lib/rxParser';

interface AiPrescriptionPanelProps {
  onItemsParsed: (items: ParsedRxItem[]) => void;
}

type Mode = 'voice' | 'photo';

export default function AiPrescriptionPanel({ onItemsParsed }: AiPrescriptionPanelProps) {
  const [mode, setMode] = useState<Mode>('voice');
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(true);
  const [lang, setLang] = useState<'en-IN' | 'ta-IN'>('en-IN');
  const [ocrProgress, setOcrProgress] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const SR =
      typeof window !== 'undefined'
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;
    setSpeechSupported(!!SR);
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const startListening = () => {
    const SR =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      setSpeechSupported(false);
      return;
    }
    setError(null);
    setMessage(null);

    const recognition = new SR();
    recognition.lang = lang;
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event: any) => {
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          finalChunk += event.results[i][0].transcript;
        }
      }
      if (finalChunk.trim()) {
        setText((prev) => (prev ? prev.replace(/\s+$/, '') + '\n' : '') + finalChunk.trim());
      }
    };

    recognition.onerror = (event: any) => {
      if (event.error === 'not-allowed') {
        setError('Microphone permission denied. Please allow microphone access in the browser.');
      } else if (event.error === 'no-speech') {
        setError('No speech detected. Please speak closer to the microphone.');
      } else if (event.error !== 'aborted') {
        setError(`Voice input error: ${event.error}`);
      }
      setListening(false);
    };

    recognition.onend = () => setListening(false);

    recognitionRef.current = recognition;
    recognition.start();
    setListening(true);
  };

  const stopListening = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setListening(false);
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
        setMessage('Text extracted from photo. Please review and correct it below, then convert.');
      }
    } catch (err: any) {
      setError(err.message || 'Photo reading failed. Please try again.');
    } finally {
      setOcrProgress(null);
    }
  };

  const handleConvert = () => {
    setError(null);
    setMessage(null);
    const items = parsePrescriptionText(text);
    if (items.length === 0) {
      setError(
        'No medicines could be identified. Write one medicine per line, e.g. "Tab Paracetamol 500mg 1-0-1 x 5 days after food".'
      );
      return;
    }
    onItemsParsed(items);
    setMessage(
      `${items.length} medicine${items.length > 1 ? 's' : ''} added below. Please verify each one before signing.`
    );
  };

  return (
    <div className="p-3 bg-surface-subtle border border-border rounded-lg space-y-3 text-xs">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-text flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-info" />
          AI Prescription Assistant
        </span>
        <div className="flex gap-1">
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
            <div className="flex items-center gap-2">
              <select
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
                  Stop
                </Button>
              ) : (
                <Button variant="primary" size="sm" onClick={startListening}>
                  <Mic className="w-3.5 h-3.5 mr-1" />
                  Start Dictation
                </Button>
              )}
              {listening && <Badge variant="critical">Listening…</Badge>}
            </div>
          ) : (
            <p className="text-text-muted">
              Voice input is not supported in this browser. Please use Chrome, or type /
              paste the prescription text below.
            </p>
          )}
          <p className="text-text-muted">
            Dictate one medicine per line, e.g. &ldquo;Tab Paracetamol 500mg 1-0-1 x 5 days
            after food&rdquo;.
          </p>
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
            Printed prescriptions read best. Handwriting may have errors — always verify
            the extracted text below.
          </p>
        </div>
      )}

      <textarea
        className="w-full px-3 py-2 rounded-lg border border-border bg-surface text-text text-xs min-h-[96px]"
        placeholder={
          'Prescription text (one medicine per line):\nTab Paracetamol 500mg 1-0-1 x 5 days after food'
        }
        value={text}
        onChange={(e) => setText(e.target.value)}
      />

      <Button
        variant="outline"
        size="sm"
        className="w-full"
        disabled={!text.trim()}
        onClick={handleConvert}
      >
        <Wand2 className="w-3.5 h-3.5 mr-1" />
        Convert to Medicines
      </Button>

      {message && (
        <p className="p-2 rounded-lg bg-stable-bg text-stable-text border border-stable-border">
          {message}
        </p>
      )}
      {error && (
        <p className="p-2 rounded-lg bg-critical-bg text-critical-text border border-critical-border">
          {error}
        </p>
      )}

      <p className="flex items-start gap-1.5 text-text-muted">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        AI-extracted draft only. Verify every medicine, dose and duration before
        signing. The allergy safety check still runs on save.
      </p>
    </div>
  );
}
