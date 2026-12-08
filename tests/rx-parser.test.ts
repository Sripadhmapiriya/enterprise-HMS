import { describe, it, expect } from 'vitest';
import { parsePrescriptionText, getMissingRxFields } from '../apps/web/src/lib/rxParser';

describe('Prescription Parser (rxParser.ts) — Clinical Safety & Multi-Language', () => {
  it('1. Complete English prescription extracts all fields accurately', () => {
    const res = parsePrescriptionText(
      'Tab Paracetamol 500mg 1 tablet 1-0-1 x 5 days after food if fever'
    );
    expect(res).toHaveLength(1);
    expect(res[0].medicationName).toBe('Paracetamol');
    expect(res[0].strength).toBe('500mg');
    expect(res[0].dosage).toBe('1 tablet');
    expect(res[0].route).toBe('ORAL');
    expect(res[0].frequency).toBe('1-0-1 (Twice Daily)');
    expect(res[0].duration).toBe('5 days');
    expect(res[0].durationDays).toBe(5);
    expect(res[0].quantity).toBe(10);
    expect(res[0].timing).toBe('AFTER_FOOD');
    expect(res[0].instructions).toContain('if fever');
    expect(getMissingRxFields(res[0])).toEqual([]);
  });

  it('2. Complete Tamil prescription extracts form, frequency, duration, and food timing', () => {
    const res = parsePrescriptionText(
      'மாத்திரை பாராசிட்டமால் 500mg 1 tablet இரண்டு வேளை 3 நாட்கள் சாப்பாட்டுக்கு பின்'
    );
    expect(res).toHaveLength(1);
    expect(res[0].route).toBe('ORAL');
    expect(res[0].strength).toBe('500mg');
    expect(res[0].frequency).toBe('1-0-1 (Twice Daily)');
    expect(res[0].duration).toBe('3 days');
    expect(res[0].durationDays).toBe(3);
    expect(res[0].timing).toBe('AFTER_FOOD');
  });

  it('3. Multiple medicines separated by newlines or semicolons are all parsed', () => {
    const res = parsePrescriptionText(
      'Tab Azithromycin 500mg 1 tablet OD x 3 days after food\nSyp Ambroxol 5ml twice daily for 5 days; Inj Ceftriaxone 1g IV once daily for 2 days'
    );
    expect(res).toHaveLength(3);
    expect(res[0].medicationName).toBe('Azithromycin');
    expect(res[1].medicationName).toBe('Ambroxol');
    expect(res[1].dosage).toBe('5ml');
    expect(res[2].medicationName).toBe('Ceftriaxone');
    expect(res[2].route).toBe('IV');
  });

  it('4. Missing frequency stays empty and is flagged incomplete (never guesses BD)', () => {
    const res = parsePrescriptionText('Tab Metformin 500mg 1 tablet for 30 days after food');
    expect(res).toHaveLength(1);
    expect(res[0].frequency).toBe('');
    expect(getMissingRxFields(res[0])).toContain('frequency');
  });

  it('5. Missing duration stays empty and is flagged incomplete (never guesses 5 days)', () => {
    const res = parsePrescriptionText('Tab Atorvastatin 10mg 1 tablet 0-0-1 after food');
    expect(res).toHaveLength(1);
    expect(res[0].duration).toBe('');
    expect(res[0].durationDays).toBeUndefined();
    expect(getMissingRxFields(res[0])).toContain('duration');
  });

  it('6. Missing dosage stays empty and is flagged incomplete (never guesses 1 tablet)', () => {
    const res = parsePrescriptionText('Tab Pantoprazole 40mg OD for 14 days before food');
    expect(res).toHaveLength(1);
    expect(res[0].dosage).toBe('');
    expect(getMissingRxFields(res[0])).toContain('dosage');
  });

  it('7. Missing route stays empty and is flagged incomplete (never guesses ORAL)', () => {
    const res = parsePrescriptionText('Paracetamol 500mg 1 tablet 1-0-1 for 3 days');
    expect(res).toHaveLength(1);
    expect(res[0].route).toBe('');
    expect(getMissingRxFields(res[0])).toContain('route');
  });

  it('8. Medicine-only name populates medicationName and marks other fields incomplete', () => {
    const res = parsePrescriptionText('Paracetamol');
    expect(res).toHaveLength(1);
    expect(res[0].medicationName).toBe('Paracetamol');
    expect(res[0].dosage).toBe('');
    expect(res[0].route).toBe('');
    expect(res[0].frequency).toBe('');
    expect(res[0].duration).toBe('');
    expect(res[0].timing).toBe('');
    expect(getMissingRxFields(res[0])).toEqual(['dosage', 'route', 'frequency', 'duration']);
  });

  it('9. Unrelated conversational speech is ignored and not turned into medicines', () => {
    const res = parsePrescriptionText(
      'Good morning doctor\nPatient has fever since yesterday\nPlease sit down and drink plenty of water'
    );
    expect(res).toHaveLength(0);
  });

  it('10. Empty or whitespace-only transcript returns empty array', () => {
    expect(parsePrescriptionText('')).toEqual([]);
    expect(parsePrescriptionText('   \n\t  ')).toEqual([]);
  });
});
