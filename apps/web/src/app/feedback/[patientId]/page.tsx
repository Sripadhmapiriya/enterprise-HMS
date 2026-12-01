'use client';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { Star, Heart, ExternalLink, Loader2 } from 'lucide-react';
import { publicFeedbackApi } from '@/lib/api';

const CATEGORIES = [
  { value: 'CLINICAL', label: 'Doctor & Treatment' },
  { value: 'NURSING', label: 'Nursing Care' },
  { value: 'CLEANLINESS', label: 'Cleanliness' },
  { value: 'BILLING', label: 'Billing' },
  { value: 'FOOD', label: 'Food' },
  { value: 'FACILITY', label: 'Facility' },
];

export default function PublicFeedbackPage() {
  const params = useParams();
  const patientId = String(params.patientId || '');

  const [info, setInfo] = useState<any>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [rating, setRating] = useState(0);
  const [category, setCategory] = useState('CLINICAL');
  const [comments, setComments] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [googleReviewUrl, setGoogleReviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    publicFeedbackApi
      .getInfo(patientId)
      .then((res: any) => setInfo(res?.data))
      .catch(() => setLoadError('This feedback link is not valid. Please contact the hospital.'));
  }, [patientId]);

  const handleSubmit = async () => {
    if (rating === 0) {
      setError('Please tap the stars to rate your experience.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res: any = await publicFeedbackApi.submit({
        patientId,
        rating,
        category,
        comments: comments.trim() || undefined,
      });
      setGoogleReviewUrl(res?.data?.googleReviewUrl || null);
      setDone(true);
    } catch (err: any) {
      setError(err.message || 'Could not submit feedback. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadError) {
    return (
      <div className="min-h-screen bg-surface-subtle flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-surface rounded-2xl border border-border shadow-sm p-8 text-center">
          <p className="text-text font-medium">{loadError}</p>
        </div>
      </div>
    );
  }

  if (done) {
    return (
      <div className="min-h-screen bg-surface-subtle flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-surface rounded-2xl border border-border shadow-sm p-8 text-center space-y-4">
          <Heart className="w-14 h-14 text-critical mx-auto" />
          <h1 className="text-2xl font-bold text-text">Thank you!</h1>
          <p className="text-text-muted">
            Your feedback helps us serve you better.
            {rating >= 4
              ? ' We are glad you had a good experience.'
              : ' We will review your feedback and improve.'}
          </p>
          {googleReviewUrl && (
            <a
              href={googleReviewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 w-full px-4 py-3.5 rounded-xl bg-brand text-brand-foreground font-semibold text-base"
            >
              <ExternalLink className="w-5 h-5" />
              Review us on Google
            </a>
          )}
          <p className="text-xs text-text-muted">Get well soon!</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-subtle flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-surface rounded-2xl border border-border shadow-sm p-8 space-y-6">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-text">
            {info?.hospitalName || 'Hospital'}
          </h1>
          <p className="text-text-muted mt-1">
            {info?.patientFirstName ? `Hello ${info.patientFirstName}, ` : ''}
            how was your experience?
          </p>
        </div>

        {/* Star rating */}
        <div className="flex justify-center gap-2">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => setRating(star)}
              className="p-1"
              aria-label={`${star} star${star > 1 ? 's' : ''}`}
            >
              <Star
                className={`w-12 h-12 ${
                  star <= rating ? 'text-warning fill-warning' : 'text-text-muted'
                }`}
              />
            </button>
          ))}
        </div>
        <p className="text-center text-sm text-text-muted -mt-3">
          {rating === 0 && 'Tap to rate'}
          {rating === 1 && 'Very poor'}
          {rating === 2 && 'Poor'}
          {rating === 3 && 'Okay'}
          {rating === 4 && 'Good'}
          {rating === 5 && 'Excellent!'}
        </p>

        {/* Category */}
        <div>
          <p className="text-sm font-semibold text-text mb-2">What is this about?</p>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setCategory(c.value)}
                className={`px-3.5 py-2 rounded-full text-sm font-medium border ${
                  category === c.value
                    ? 'bg-brand text-brand-foreground border-brand'
                    : 'bg-surface text-text border-border'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* Comment */}
        <textarea
          className="w-full px-3.5 py-3 rounded-xl border border-border bg-surface text-text text-base min-h-[96px]"
          placeholder="Tell us more (optional)…"
          value={comments}
          onChange={(e) => setComments(e.target.value)}
          maxLength={2000}
        />

        {error && (
          <p className="p-3 rounded-xl bg-critical-bg text-critical-text border border-critical-border text-sm">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={handleSubmit}
          disabled={submitting}
          className="w-full px-4 py-3.5 rounded-xl bg-brand text-brand-foreground font-semibold text-base disabled:opacity-60 flex items-center justify-center gap-2"
        >
          {submitting && <Loader2 className="w-5 h-5 animate-spin" />}
          Submit Feedback
        </button>
      </div>
    </div>
  );
}
