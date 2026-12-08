'use client';

import React, { useState, useEffect, useCallback, use } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  PatientBanner,
  Button,
  Badge,
  Input,
  Select,
  Textarea,
  Dialog,
  ErrorState,
  Skeleton,
} from '@enterprise-hms/ui';
import {
  Stethoscope,
  Activity,
  FileText,
  Pill,
  Microscope,
  CheckCircle2,
  AlertTriangle,
  Printer,
  ArrowLeft,
  Plus,
  Trash2,
  MessageCircle,
} from 'lucide-react';
import { opdApi } from '@/lib/api';
import AiPrescriptionPanel from '@/components/AiPrescriptionPanel';
import { getMissingRxFields, type ParsedRxItem } from '@/lib/rxParser';
import {
  whatsAppLink,
  prescriptionWhatsAppMessage,
  feedbackWhatsAppMessage,
} from '@/lib/whatsapp';
import { settingsApi } from '@/lib/api';

export default function ConsultationWorkspacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = use(params);
  const encounterId = resolvedParams.id;
  const router = useRouter();

  const [encounter, setEncounter] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Vitals form
  const [vitals, setVitals] = useState({
    temperature: undefined as number | undefined,
    pulse: undefined as number | undefined,
    bpSystolic: undefined as number | undefined,
    bpDiastolic: undefined as number | undefined,
    respiratoryRate: undefined as number | undefined,
    spo2: undefined as number | undefined,
    height: undefined as number | undefined,
    weight: undefined as number | undefined,
  });

  // SOAP form
  const [soap, setSoap] = useState({
    chiefComplaint: '',
    historyOfPresent: '',
    examinationFindings: '',
    assessmentPlan: '',
  });

  // Diagnosis form
  const [diagnosis, setDiagnosis] = useState({
    diagnosisCode: 'J06.9',
    description: 'Acute upper respiratory infection, unspecified',
    type: 'PRIMARY',
  });

  // Prescription form (starts empty — never pre-filled with hardcoded clinical data)
  const [prescriptionItems, setPrescriptionItems] = useState<ParsedRxItem[]>([]);
  const [overrideRationale, setOverrideRationale] = useState('');
  const [hospitalName, setHospitalName] = useState('our hospital');

  useEffect(() => {
    settingsApi
      .getSettings('hospital')
      .then((res: any) => {
        const name = res?.data?.values?.['hospital.displayName'];
        if (name) setHospitalName(name);
      })
      .catch(() => null);
  }, []);

  const [overrideAllergyAlerts, setOverrideAllergyAlerts] = useState(false);
  const [allergyConflictWarning, setAllergyConflictWarning] = useState<string | null>(null);

  // Saving states
  const [savingVitals, setSavingVitals] = useState(false);
  const [savingSoap, setSavingSoap] = useState(false);
  const [savingDiagnosis, setSavingDiagnosis] = useState(false);
  const [savingPrescription, setSavingPrescription] = useState(false);
  const [closingEncounter, setClosingEncounter] = useState(false);

  const loadEncounter = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await opdApi.getEncounter(encounterId);
      setEncounter(res.data);

      if (res.data?.vitals?.[0]) {
        const v = res.data.vitals[0];
        setVitals({
          temperature: v.temperature,
          pulse: v.pulse,
          bpSystolic: v.bpSystolic,
          bpDiastolic: v.bpDiastolic,
          respiratoryRate: v.respiratoryRate,
          spo2: v.spo2,
          height: v.height,
          weight: v.weight,
        });
      }

      if (res.data?.clinicalHistory) {
        const ch = res.data.clinicalHistory;
        setSoap((prev) => ({
          ...prev,
          chiefComplaint: ch.chiefComplaint || '',
          historyOfPresent: ch.historyOfPresent || '',
        }));
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load consultation encounter');
    } finally {
      setLoading(false);
    }
  }, [encounterId]);

  useEffect(() => {
    loadEncounter();
  }, [loadEncounter]);

  // Live drug-allergy interaction check
  useEffect(() => {
    if (!encounter?.patient?.allergies) return;
    const activeAllergens = (encounter.patient.allergies as any[])
      .filter((a) => a.status === 'ACTIVE')
      .map((a) => a.allergen.toLowerCase());

    let warning: string | null = null;
    for (const item of prescriptionItems) {
      const medName = item.medicationName.toLowerCase();
      for (const allergen of activeAllergens) {
        if (
          medName.includes(allergen) ||
          (allergen.includes('penicillin') && medName.includes('amox'))
        ) {
          warning = `CRITICAL ALLERGY CONFLICT: Patient is allergic to "${allergen}". Prescribed "${item.medicationName}" carries cross-reactivity risk!`;
          break;
        }
      }
      if (warning) break;
    }
    setAllergyConflictWarning(warning);
  }, [prescriptionItems, encounter]);

  const handleSaveVitals = async () => {
    try {
      setSavingVitals(true);
      await opdApi.recordVitals(encounterId, vitals);
      alert('Vitals saved successfully');
      loadEncounter();
    } catch (err: any) {
      alert(`Failed to save vitals: ${err.message}`);
    } finally {
      setSavingVitals(false);
    }
  };

  const handleSaveSoap = async () => {
    try {
      setSavingSoap(true);
      await opdApi.recordSoap(encounterId, soap);
      alert('Clinical notes saved successfully');
      loadEncounter();
    } catch (err: any) {
      alert(`Failed to save SOAP notes: ${err.message}`);
    } finally {
      setSavingSoap(false);
    }
  };

  const handleAddDiagnosis = async () => {
    try {
      setSavingDiagnosis(true);
      await opdApi.addDiagnosis(encounterId, diagnosis);
      alert('Diagnosis documented');
      loadEncounter();
    } catch (err: any) {
      alert(`Failed to add diagnosis: ${err.message}`);
    } finally {
      setSavingDiagnosis(false);
    }
  };

  const hasIncompleteRx = prescriptionItems.some(
    (item) => getMissingRxFields(item).length > 0
  );

  const handleSavePrescription = async () => {
    if (prescriptionItems.length === 0) {
      alert('Add at least one medicine before signing.');
      return;
    }
    if (hasIncompleteRx) {
      alert('Please complete all required medicine fields (Name, Dosage, Route, Frequency, Duration) before signing.');
      return;
    }
    if (overrideAllergyAlerts && overrideRationale.trim().length < 5) {
      alert('Please enter a clinical benefit/risk rationale (at least 5 characters) for the allergy override.');
      return;
    }
    try {
      setSavingPrescription(true);
      setAllergyConflictWarning(null);
      await opdApi.createPrescription(encounterId, {
        items: prescriptionItems.map((item) => ({
          medicationName: item.medicationName,
          strength: item.strength || undefined,
          dosage: item.dosage,
          route: item.route || undefined,
          frequency: item.frequency,
          duration: item.duration,
          durationDays: item.durationDays,
          quantity: item.quantity,
          timing: item.timing || undefined,
          instructions: item.instructions || undefined,
        })),
        overrideAllergyAlerts,
        overrideRationale: overrideAllergyAlerts ? overrideRationale.trim() : undefined,
      });
      setOverrideAllergyAlerts(false);
      setOverrideRationale('');
      setAllergyConflictWarning(null);
      alert('Prescription signed and sent to pharmacy queue');
      loadEncounter();
    } catch (err: any) {
      if (err?.code === 'DRUG_ALLERGY_CONFLICT') {
        setAllergyConflictWarning(err.message);
      } else {
        alert(`Prescription failed: ${err.message}`);
      }
    } finally {
      setSavingPrescription(false);
    }
  };

  const handleCloseEncounter = async () => {
    if (!confirm('Close this consultation and capture outpatient charges?')) return;
    try {
      setClosingEncounter(true);
      await opdApi.closeEncounter(encounterId);
      alert('Encounter completed! Consultation fee recorded.');
      router.push(`/patients/${encounter.patientId}`);
    } catch (err: any) {
      alert(`Failed to close encounter: ${err.message}`);
    } finally {
      setClosingEncounter(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton height={120} className="w-full" />
        <Skeleton height={200} className="w-full" />
      </div>
    );
  }

  if (error || !encounter) {
    return (
      <ErrorState
        title="Consultation Record Unavailable"
        message={error || 'Could not load encounter'}
        onRetry={loadEncounter}
      />
    );
  }

  const pb = encounter.patientBanner;
  const bannerData = pb
    ? {
        id: pb.id || encounter.patientId,
        mrn: pb.mrn,
        name: pb.name,
        gender: pb.gender,
        ageYears: pb.age,
        bloodGroup: pb.bloodGroup,
        allergies: (pb.allergies || []).map((sub: string) => ({
          substance: sub,
          severity: 'moderate' as const,
        })),
        alerts: (pb.alerts || []).map((msg: string) => ({
          message: msg,
          level: 'critical' as const,
        })),
      }
    : null;

  return (
    <div className="space-y-6">
      {/* Top Navigation */}
      <div className="flex items-center justify-between">
        <Link
          href={`/patients/${encounter.patientId}`}
          className="inline-flex items-center text-sm font-medium text-text-muted hover:text-text"
        >
          <ArrowLeft className="w-4 h-4 mr-1.5" />
          Back to Patient 360
        </Link>
        <div className="flex items-center gap-2">
          <Badge
            variant={encounter.status === 'COMPLETED' ? 'stable' : 'warning'}
          >
            Consultation {encounter.status}
          </Badge>
          <Button
            variant="primary"
            onClick={handleCloseEncounter}
            isLoading={closingEncounter}
            disabled={encounter.status === 'COMPLETED'}
          >
            <CheckCircle2 className="w-4 h-4 mr-1.5" />
            Complete & Close Encounter
          </Button>
        </div>
      </div>

      {/* Persistent Patient Banner */}
      {bannerData && (
        <PatientBanner
          patient={bannerData}
          className="shadow-sm"
        />
      )}

      {/* Grid: Left Column Clinical Data, Right Column Orders & Prescriptions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (2 Cols) */}
        <div className="lg:col-span-2 space-y-6">
          {/* Vitals Form Card */}
          <div className="bg-surface p-5 rounded-xl border border-border shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="font-bold text-text text-sm flex items-center gap-2">
                <Activity className="w-4 h-4 text-info" />
                Vital Signs & Anthropometry
              </h3>
              <Button
                variant="outline"
                size="sm"
                onClick={handleSaveVitals}
                isLoading={savingVitals}
              >
                Save Vitals
              </Button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <Input
                label="BP Systolic (mmHg)"
                type="number"
                value={vitals.bpSystolic}
                onChange={(e) =>
                  setVitals({ ...vitals, bpSystolic: Number(e.target.value) })
                }
              />
              <Input
                label="BP Diastolic (mmHg)"
                type="number"
                value={vitals.bpDiastolic}
                onChange={(e) =>
                  setVitals({ ...vitals, bpDiastolic: Number(e.target.value) })
                }
              />
              <Input
                label="Pulse Rate (bpm)"
                type="number"
                value={vitals.pulse}
                onChange={(e) =>
                  setVitals({ ...vitals, pulse: Number(e.target.value) })
                }
              />
              <Input
                label="Temperature (°F)"
                type="number"
                step="0.1"
                value={vitals.temperature}
                onChange={(e) =>
                  setVitals({ ...vitals, temperature: Number(e.target.value) })
                }
              />
              <Input
                label="SpO2 (%)"
                type="number"
                value={vitals.spo2}
                onChange={(e) =>
                  setVitals({ ...vitals, spo2: Number(e.target.value) })
                }
              />
              <Input
                label="Resp. Rate (/min)"
                type="number"
                value={vitals.respiratoryRate}
                onChange={(e) =>
                  setVitals({
                    ...vitals,
                    respiratoryRate: Number(e.target.value),
                  })
                }
              />
              <Input
                label="Height (cm)"
                type="number"
                value={vitals.height}
                onChange={(e) =>
                  setVitals({ ...vitals, height: Number(e.target.value) })
                }
              />
              <Input
                label="Weight (kg)"
                type="number"
                value={vitals.weight}
                onChange={(e) =>
                  setVitals({ ...vitals, weight: Number(e.target.value) })
                }
              />
            </div>
          </div>

          {/* SOAP Clinical Notes Card */}
          <div className="bg-surface p-5 rounded-xl border border-border shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="font-bold text-text text-sm flex items-center gap-2">
                <FileText className="w-4 h-4 text-info" />
                SOAP Consultation Workspace
              </h3>
              <Button
                variant="outline"
                size="sm"
                onClick={handleSaveSoap}
                isLoading={savingSoap}
              >
                Save Notes
              </Button>
            </div>

            <div className="space-y-4">
              <Textarea
                label="Subjective: Chief Complaint & Symptoms"
                placeholder="Patient presents with persistent cough and fever for 3 days..."
                value={soap.chiefComplaint}
                onChange={(e) =>
                  setSoap({ ...soap, chiefComplaint: e.target.value })
                }
              />
              <Textarea
                label="Objective: Physical Examination Findings"
                placeholder="Chest clear on auscultation. Pharyngeal congestion noted..."
                value={soap.examinationFindings}
                onChange={(e) =>
                  setSoap({ ...soap, examinationFindings: e.target.value })
                }
              />
              <Textarea
                label="Assessment & Clinical Management Plan"
                placeholder="Acute upper respiratory tract infection. Advised rest, hydration, and symptomatic pharmacotherapy..."
                value={soap.assessmentPlan}
                onChange={(e) =>
                  setSoap({ ...soap, assessmentPlan: e.target.value })
                }
              />
            </div>
          </div>
        </div>

        {/* Right Column: Diagnoses & Prescriptions (1 Col) */}
        <div className="space-y-6">
          {/* ICD-10 Diagnoses Card */}
          <div className="bg-surface p-5 rounded-xl border border-border shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="font-bold text-text text-sm flex items-center gap-2">
                <Stethoscope className="w-4 h-4 text-info" />
                ICD-10 Diagnoses
              </h3>
            </div>

            {encounter.diagnoses?.length > 0 && (
              <div className="space-y-1.5">
                {encounter.diagnoses.map((d: any) => (
                  <div
                    key={d.id}
                    className="p-2.5 bg-surface-subtle border border-border rounded-lg text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-info-text">
                        {d.diagnosisCode}
                      </span>
                      <Badge variant="neutral">{d.type}</Badge>
                    </div>
                    <p className="text-text mt-1 font-medium">{d.description}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-3 pt-2">
              <Input
                label="ICD Code"
                placeholder="e.g. J06.9"
                value={diagnosis.diagnosisCode}
                onChange={(e) =>
                  setDiagnosis({ ...diagnosis, diagnosisCode: e.target.value })
                }
              />
              <Input
                label="Diagnosis Description"
                placeholder="e.g. Acute upper respiratory infection"
                value={diagnosis.description}
                onChange={(e) =>
                  setDiagnosis({ ...diagnosis, description: e.target.value })
                }
              />
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={handleAddDiagnosis}
                isLoading={savingDiagnosis}
              >
                + Add Diagnosis
              </Button>
            </div>
          </div>

          {/* E-Prescribing & Allergy Check Card */}
          <div className="bg-surface p-5 rounded-xl border border-border shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="font-bold text-text text-sm flex items-center gap-2">
                <Pill className="w-4 h-4 text-info" />
                E-Prescription &amp; Pharmacy Hook
              </h3>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setPrescriptionItems((prev) => [
                    ...prev,
                    {
                      medicationName: '',
                      strength: '',
                      dosage: '',
                      route: '',
                      frequency: '',
                      duration: '',
                      timing: '',
                      instructions: '',
                    },
                  ])
                }
              >
                <Plus className="w-3.5 h-3.5 mr-1" />
                Add Medicine
              </Button>
            </div>

            {/* Allergy Conflict Alert Box */}
            {allergyConflictWarning && (
              <div className="p-3 bg-critical-bg border border-critical-border rounded-xl space-y-2">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-5 h-5 text-critical shrink-0 mt-0.5" />
                  <p className="text-xs font-semibold text-critical-text">
                    {allergyConflictWarning}
                  </p>
                </div>
                <label className="flex items-center gap-2 text-xs text-critical-text cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={overrideAllergyAlerts}
                    onChange={(e) => setOverrideAllergyAlerts(e.target.checked)}
                    className="rounded border-critical-border text-critical focus:ring-critical"
                  />
                  <span>Clinician override with informed benefit/risk rationale</span>
                </label>
                {overrideAllergyAlerts && (
                  <Textarea
                    label="Clinical Benefit / Risk Rationale *"
                    placeholder="Document why this medication is required despite the documented allergy..."
                    value={overrideRationale}
                    onChange={(e) => setOverrideRationale(e.target.value)}
                    rows={2}
                  />
                )}
              </div>
            )}

            {/* AI Prescription Assistant (voice dictation + photo to Rx) */}
            <AiPrescriptionPanel
              onItemsParsed={(parsed: ParsedRxItem[]) => {
                setPrescriptionItems((prev) => [...prev, ...parsed]);
              }}
            />

            {/* Items List */}
            <div className="space-y-3">
              {prescriptionItems.length === 0 ? (
                <div className="p-4 text-center text-xs text-text-muted border border-dashed border-border rounded-lg">
                  No medicines added yet. Use voice dictation above or click &ldquo;+ Add Medicine&rdquo;.
                </div>
              ) : (
                prescriptionItems.map((item, idx) => {
                  const missing = getMissingRxFields(item);
                  return (
                    <div
                      key={idx}
                      className={`p-3 border rounded-lg space-y-2 text-xs ${
                        missing.length > 0
                          ? 'bg-warning-bg/30 border-warning-border'
                          : 'bg-surface-subtle border-border'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-text">Medicine #{idx + 1}</span>
                        <div className="flex items-center gap-1.5">
                          {missing.length > 0 && (
                            <Badge variant="warning" size="sm">
                              Incomplete: {missing.join(', ')}
                            </Badge>
                          )}
                          <button
                            type="button"
                            aria-label={`Remove medicine ${idx + 1}`}
                            onClick={() =>
                              setPrescriptionItems((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1 text-text-muted hover:text-critical"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div className="sm:col-span-2">
                          <Input
                            label="Medication Name *"
                            placeholder="e.g. Paracetamol"
                            value={item.medicationName}
                            onChange={(e) => {
                              const updated = [...prescriptionItems];
                              updated[idx] = { ...updated[idx], medicationName: e.target.value };
                              setPrescriptionItems(updated);
                            }}
                          />
                        </div>
                        <Input
                          label="Strength"
                          placeholder="e.g. 500mg"
                          value={item.strength || ''}
                          onChange={(e) => {
                            const updated = [...prescriptionItems];
                            updated[idx] = { ...updated[idx], strength: e.target.value };
                            setPrescriptionItems(updated);
                          }}
                        />
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        <Input
                          label="Dosage *"
                          placeholder="e.g. 1 tablet"
                          value={item.dosage}
                          onChange={(e) => {
                            const updated = [...prescriptionItems];
                            updated[idx] = { ...updated[idx], dosage: e.target.value };
                            setPrescriptionItems(updated);
                          }}
                        />
                        <Select
                          label="Route *"
                          value={item.route}
                          onChange={(e) => {
                            const updated = [...prescriptionItems];
                            updated[idx] = { ...updated[idx], route: e.target.value };
                            setPrescriptionItems(updated);
                          }}
                          options={[
                            { value: '', label: 'Select route' },
                            { value: 'ORAL', label: 'Oral' },
                            { value: 'IV', label: 'IV' },
                            { value: 'IM', label: 'IM' },
                            { value: 'TOPICAL', label: 'Topical' },
                            { value: 'INHALATION', label: 'Inhalation' },
                            { value: 'SUBLINGUAL', label: 'Sublingual' },
                            { value: 'OTHER', label: 'Other' },
                          ]}
                        />
                        <Input
                          label="Frequency *"
                          placeholder="e.g. 1-0-1 (Twice Daily)"
                          value={item.frequency}
                          onChange={(e) => {
                            const updated = [...prescriptionItems];
                            updated[idx] = { ...updated[idx], frequency: e.target.value };
                            setPrescriptionItems(updated);
                          }}
                        />
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        <Input
                          label="Duration *"
                          placeholder="e.g. 5 days"
                          value={item.duration}
                          onChange={(e) => {
                            const updated = [...prescriptionItems];
                            updated[idx] = { ...updated[idx], duration: e.target.value };
                            setPrescriptionItems(updated);
                          }}
                        />
                        <Input
                          label="Quantity"
                          type="number"
                          placeholder="e.g. 10"
                          value={item.quantity !== undefined ? String(item.quantity) : ''}
                          onChange={(e) => {
                            const updated = [...prescriptionItems];
                            const v = e.target.value;
                            updated[idx] = {
                              ...updated[idx],
                              quantity: v ? parseInt(v, 10) : undefined,
                            };
                            setPrescriptionItems(updated);
                          }}
                        />
                        <Select
                          label="Food Timing"
                          value={item.timing || ''}
                          onChange={(e) => {
                            const updated = [...prescriptionItems];
                            updated[idx] = { ...updated[idx], timing: e.target.value as any };
                            setPrescriptionItems(updated);
                          }}
                          options={[
                            { value: '', label: 'Select timing' },
                            { value: 'BEFORE_FOOD', label: 'Before Food' },
                            { value: 'AFTER_FOOD', label: 'After Food' },
                            { value: 'WITH_FOOD', label: 'With Food' },
                          ]}
                        />
                      </div>

                      <Input
                        label="Additional Instructions"
                        placeholder="e.g. If fever, with warm water"
                        value={item.instructions || ''}
                        onChange={(e) => {
                          const updated = [...prescriptionItems];
                          updated[idx] = { ...updated[idx], instructions: e.target.value };
                          setPrescriptionItems(updated);
                        }}
                      />
                    </div>
                  );
                })
              )}

              <Button
                variant="primary"
                size="sm"
                className="w-full"
                onClick={handleSavePrescription}
                isLoading={savingPrescription}
                disabled={
                  prescriptionItems.length === 0 ||
                  hasIncompleteRx ||
                  (Boolean(allergyConflictWarning) &&
                    overrideAllergyAlerts &&
                    overrideRationale.trim().length < 5)
                }
              >
                Sign &amp; Transmit E-Prescription
              </Button>

              {whatsAppLink(
                encounter.patient?.mobile,
                prescriptionWhatsAppMessage(
                  `${encounter.patient?.firstName || ''} ${encounter.patient?.lastName || ''}`.trim(),
                  prescriptionItems
                )
              ) && (
                <a
                  href={whatsAppLink(
                    encounter.patient?.mobile,
                    prescriptionWhatsAppMessage(
                      `${encounter.patient?.firstName || ''} ${encounter.patient?.lastName || ''}`.trim(),
                      prescriptionItems
                    )
                  )!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-1.5 w-full px-3 py-2 rounded-lg border border-border text-xs font-semibold text-text hover:bg-surface-subtle"
                  title="Send prescription summary on WhatsApp (free)"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  Send Prescription on WhatsApp
                </a>
              )}

              {encounter.patient?.id &&
                whatsAppLink(
                  encounter.patient?.mobile,
                  feedbackWhatsAppMessage(
                    `${encounter.patient?.firstName || ''} ${encounter.patient?.lastName || ''}`.trim(),
                    hospitalName,
                    `${typeof window !== 'undefined' ? window.location.origin : ''}/feedback/${encounter.patient.id}`
                  )
                ) && (
                  <a
                    href={whatsAppLink(
                      encounter.patient?.mobile,
                      feedbackWhatsAppMessage(
                        `${encounter.patient?.firstName || ''} ${encounter.patient?.lastName || ''}`.trim(),
                        hospitalName,
                        `${typeof window !== 'undefined' ? window.location.origin : ''}/feedback/${encounter.patient.id}`
                      )
                    )!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-1.5 w-full px-3 py-2 rounded-lg border border-border text-xs font-semibold text-text hover:bg-surface-subtle"
                    title="Send feedback link on WhatsApp (free)"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Send Feedback Link on WhatsApp
                  </a>
                )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
