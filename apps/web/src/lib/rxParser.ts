// Rule-based prescription text parser.
// Turns dictated / OCR'd prescription text (one medicine per line) into
// structured prescription items matching the OPD prescription API shape.
// The doctor always reviews and edits the result before signing.

export interface ParsedRxItem {
  medicationName: string;
  strength?: string;
  dosage: string;
  route: string;
  frequency: string;
  duration: string;
  durationDays?: number;
  quantity?: number;
  timing: 'BEFORE_FOOD' | 'AFTER_FOOD' | 'WITH_FOOD';
  instructions?: string;
}

const FREQUENCY_LABELS: Record<string, string> = {
  '1-0-0': '1-0-0 (Once Daily)',
  '0-1-0': '0-1-0 (Once Daily)',
  '0-0-1': '0-0-1 (At Night)',
  '1-0-1': '1-0-1 (Twice Daily)',
  '1-1-0': '1-1-0 (Twice Daily)',
  '0-1-1': '0-1-1 (Twice Daily)',
  '1-1-1': '1-1-1 (Thrice Daily)',
  '1-1-1-1': '1-1-1-1 (Four Times Daily)',
  '2-0-2': '2-0-2 (Twice Daily)',
  '2-2-2': '2-2-2 (Thrice Daily)',
};

function dosesPerDay(frequency: string): number | null {
  const m = frequency.match(/^(\d+(?:-\d+){1,3})/);
  if (!m) return null;
  return m[1].split('-').reduce((sum, n) => sum + parseInt(n, 10), 0);
}

function extractTiming(text: string): { timing: ParsedRxItem['timing']; cleaned: string } {
  const cleaned = text;
  const beforePatterns = [
    /\bbefore\s+(food|meals?|eating)\b/i,
    /\bon\s+an?\s+empty\s+stomach\b/i,
    /சாப்பாட்டுக்கு\s*முன்/,
    /சாப்பிடுவதற்கு\s*முன்/,
  ];
  const withPatterns = [/\bwith\s+(food|meals?)\b/i, /சாப்பாட்டுடன்/];
  const afterPatterns = [
    /\bafter\s+(food|meals?|eating)\b/i,
    /சாப்பாட்டுக்கு\s*(பின்|பிறகு|அப்புறம்)/,
    /சாப்பிட்ட\s*பிறகு/,
  ];

  for (const p of beforePatterns) {
    if (p.test(cleaned)) return { timing: 'BEFORE_FOOD', cleaned: cleaned.replace(p, ' ') };
  }
  for (const p of withPatterns) {
    if (p.test(cleaned)) return { timing: 'WITH_FOOD', cleaned: cleaned.replace(p, ' ') };
  }
  for (const p of afterPatterns) {
    if (p.test(cleaned)) return { timing: 'AFTER_FOOD', cleaned: cleaned.replace(p, ' ') };
  }
  return { timing: 'AFTER_FOOD', cleaned };
}

function extractFrequency(text: string): { frequency: string; cleaned: string } {
  const cleaned = text;

  // Numeric pattern like 1-0-1 or 1-1-1-1
  const numeric = cleaned.match(/\b(\d(?:\s*-\s*\d){1,3})\b/);
  if (numeric) {
    const key = numeric[1].replace(/\s+/g, '');
    return {
      frequency: FREQUENCY_LABELS[key] || key,
      cleaned: cleaned.replace(numeric[0], ' '),
    };
  }

  const rules: { pattern: RegExp; frequency: string }[] = [
    { pattern: /\b(once|one\s+time|1\s+time)\s*(a\s+)?(day|daily)\b/i, frequency: '1-0-0 (Once Daily)' },
    { pattern: /\bOD\b/, frequency: '1-0-0 (Once Daily)' },
    { pattern: /ஒரு\s*வேளை/, frequency: '1-0-0 (Once Daily)' },
    { pattern: /\b(twice|two\s+times|2\s+times)\s*(a\s+)?(day|daily)\b/i, frequency: '1-0-1 (Twice Daily)' },
    { pattern: /\b(BD|BID)\b/, frequency: '1-0-1 (Twice Daily)' },
    { pattern: /(இரண்டு|ரெண்டு)\s*வேளை/, frequency: '1-0-1 (Twice Daily)' },
    { pattern: /\b(thrice|three\s+times|3\s+times)\s*(a\s+)?(day|daily)\b/i, frequency: '1-1-1 (Thrice Daily)' },
    { pattern: /\b(TDS|TID)\b/, frequency: '1-1-1 (Thrice Daily)' },
    { pattern: /மூன்று\s*வேளை/, frequency: '1-1-1 (Thrice Daily)' },
    { pattern: /\b(four\s+times|4\s+times)\s*(a\s+)?(day|daily)\b/i, frequency: '1-1-1-1 (Four Times Daily)' },
    { pattern: /\bQID\b/, frequency: '1-1-1-1 (Four Times Daily)' },
    { pattern: /\b(at\s+night|bedtime|night\s+only|HS)\b/i, frequency: '0-0-1 (At Night)' },
    { pattern: /இரவு\s*(மட்டும்|வேளை)/, frequency: '0-0-1 (At Night)' },
    { pattern: /\bmorning\s+only\b/i, frequency: '1-0-0 (Morning)' },
    { pattern: /\b(SOS|when\s+needed|as\s+needed|if\s+needed)\b/i, frequency: 'SOS (When Needed)' },
    { pattern: /தேவைப்படும்\s*போது/, frequency: 'SOS (When Needed)' },
  ];

  for (const rule of rules) {
    if (rule.pattern.test(cleaned)) {
      return { frequency: rule.frequency, cleaned: cleaned.replace(rule.pattern, ' ') };
    }
  }

  const everyHours = cleaned.match(/\bevery\s+(\d+)\s+hours?\b/i);
  if (everyHours) {
    return {
      frequency: `Every ${everyHours[1]} hours`,
      cleaned: cleaned.replace(everyHours[0], ' '),
    };
  }

  return { frequency: '1-0-1 (Twice Daily)', cleaned };
}

function extractDuration(text: string): { duration: string; durationDays?: number; cleaned: string } {
  const cleaned = text;

  const weeks = cleaned.match(/\b(?:for\s+|x\s*)?(\d+)\s*weeks?\b/i);
  if (weeks) {
    const n = parseInt(weeks[1], 10);
    return {
      duration: `${n} week${n > 1 ? 's' : ''}`,
      durationDays: n * 7,
      cleaned: cleaned.replace(weeks[0], ' '),
    };
  }

  const months = cleaned.match(/\b(?:for\s+|x\s*)?(\d+)\s*months?\b/i);
  if (months) {
    const n = parseInt(months[1], 10);
    return {
      duration: `${n} month${n > 1 ? 's' : ''}`,
      durationDays: n * 30,
      cleaned: cleaned.replace(months[0], ' '),
    };
  }

  const days = cleaned.match(/\b(?:for\s+|x\s*)?(\d+)\s*days?\b/i);
  if (days) {
    const n = parseInt(days[1], 10);
    return {
      duration: `${n} days`,
      durationDays: n,
      cleaned: cleaned.replace(days[0], ' '),
    };
  }

  const tamilDays = cleaned.match(/(\d+)\s*நாட்கள்/);
  if (tamilDays) {
    const n = parseInt(tamilDays[1], 10);
    return {
      duration: `${n} days`,
      durationDays: n,
      cleaned: cleaned.replace(tamilDays[0], ' '),
    };
  }

  return { duration: '5 days', durationDays: 5, cleaned };
}

function extractForm(text: string): { route: string; formDosage?: string; cleaned: string } {
  const cleaned = text;
  const forms: { pattern: RegExp; route: string; formDosage?: string }[] = [
    { pattern: /^(tab\.?|tablet)\s+/i, route: 'ORAL', formDosage: '1 tablet' },
    { pattern: /^(cap\.?|capsule)\s+/i, route: 'ORAL', formDosage: '1 capsule' },
    { pattern: /^(syp\.?|syrup)\s+/i, route: 'ORAL', formDosage: '5ml' },
    { pattern: /^(susp\.?|suspension)\s+/i, route: 'ORAL', formDosage: '5ml' },
    { pattern: /^(inj\.?|injection)\s+/i, route: 'INJECTION', formDosage: '1 injection' },
    { pattern: /^(cream|oint\.?|ointment|gel)\s+/i, route: 'TOPICAL', formDosage: 'Apply locally' },
    { pattern: /^(drops?|eye\s*drops?|ear\s*drops?)\s+/i, route: 'TOPICAL', formDosage: '2 drops' },
    { pattern: /^(inhaler|puff)\s+/i, route: 'INHALATION', formDosage: '1 puff' },
  ];
  for (const f of forms) {
    if (f.pattern.test(cleaned)) {
      return { route: f.route, formDosage: f.formDosage, cleaned: cleaned.replace(f.pattern, '') };
    }
  }
  return { route: 'ORAL', cleaned };
}

function extractDosage(text: string, fallback?: string): { dosage: string; cleaned: string } {
  const cleaned = text;
  const m = cleaned.match(
    /\b(\d+(?:\.\d+)?)\s*(tablets?|capsules?|ml|drops?|puffs?|teaspoons?|tsp|spoons?)\b/i
  );
  if (m) {
    const unit = m[2].toLowerCase().replace(/s$/, '');
    const amount = m[1];
    const dosage = unit === 'ml' ? `${amount}ml` : `${amount} ${unit}${amount !== '1' ? 's' : ''}`;
    return { dosage, cleaned: cleaned.replace(m[0], ' ') };
  }
  return { dosage: fallback || '1 tablet', cleaned };
}

function extractStrength(text: string): { strength?: string; cleaned: string } {
  const cleaned = text;
  // Concentration like 125mg/5ml first
  const conc = cleaned.match(/\b(\d+(?:\.\d+)?\s*(?:mg|mcg|g|iu)\s*\/\s*\d+(?:\.\d+)?\s*ml)\b/i);
  if (conc) {
    return { strength: conc[1].replace(/\s+/g, ''), cleaned: cleaned.replace(conc[0], ' ') };
  }
  const m = cleaned.match(/\b(\d+(?:\.\d+)?)\s*(mg|mcg|g|iu|%)\b/i);
  if (m) {
    return { strength: `${m[1]}${m[2].toLowerCase()}`, cleaned: cleaned.replace(m[0], ' ') };
  }
  return { cleaned };
}

function cleanName(text: string): string {
  return text
    .replace(/[,:;•·\-–—]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(and|with|take|give|rx)\s+/i, '')
    .trim();
}

function parseLine(rawLine: string): ParsedRxItem | null {
  let line = rawLine.replace(/\s+/g, ' ').trim();
  if (!line || line.replace(/[^A-Za-z\u0B80-\u0BFF]/g, '').length < 3) return null;

  const form = extractForm(line);
  line = form.cleaned;

  const timing = extractTiming(line);
  line = timing.cleaned;

  const freq = extractFrequency(line);
  line = freq.cleaned;

  const dur = extractDuration(line);
  line = dur.cleaned;

  const strength = extractStrength(line);
  line = strength.cleaned;

  const dosage = extractDosage(line, form.formDosage);
  line = dosage.cleaned;

  const name = cleanName(line);
  if (!name || name.replace(/[^A-Za-z\u0B80-\u0BFF]/g, '').length < 3) return null;

  const medicationName = strength.strength ? `${name} ${strength.strength}` : name;

  const perDay = dosesPerDay(freq.frequency);
  const quantity =
    perDay && dur.durationDays ? perDay * dur.durationDays : undefined;

  return {
    medicationName,
    strength: strength.strength,
    dosage: dosage.dosage,
    route: form.route,
    frequency: freq.frequency,
    duration: dur.duration,
    durationDays: dur.durationDays,
    quantity,
    timing: timing.timing,
  };
}

/**
 * Parse free-form prescription text (dictated or OCR'd) into structured items.
 * Splits on newlines and sentence boundaries; one medicine per line works best.
 */
export function parsePrescriptionText(text: string): ParsedRxItem[] {
  if (!text || !text.trim()) return [];

  // Protect abbreviations (Tab., Cap., Dr. ...) from the sentence splitter
  const protectedText = text.replace(/\b(Tab|Cap|Syp|Inj|Susp|Oint|Dr|Mr|Mrs|St)\./gi, '$1');

  const lines = protectedText
    .split(/\r?\n/)
    .flatMap((line) => line.split(/(?<=\.)\s+(?=[A-Z])/))
    .map((l) => l.replace(/^\s*\d+[\).\s]+/, '').trim())
    .filter(Boolean);

  const items: ParsedRxItem[] = [];
  for (const line of lines) {
    const item = parseLine(line);
    if (item) items.push(item);
  }
  return items;
}
