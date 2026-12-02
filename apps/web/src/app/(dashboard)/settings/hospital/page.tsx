'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Building2,
  Receipt,
  Heart,
  ListOrdered,
  Layers,
  Save,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { Button, Input, Badge } from '@enterprise-hms/ui';
import { authApi, settingsApi, enterpriseApi, hospitalsApi } from '@/lib/api';
import {
  validateOrgName,
  validatePersonName,
  validateIndianMobile,
  validateEmail,
  validatePinCode,
  validateGstin,
  validatePan,
  validateIfsc,
  validateBankAccount,
  validateFreeText,
  validatePercentage,
  validateMoney,
  validateEstablishedYear,
  restrictDigits,
  restrictPersonName,
  restrictAlphanumericUpper,
} from '@/lib/validation';

// Per-hospital customization. Every hospital can make the system their own:
// name/branding, billing defaults, patient-experience links, token style,
// and which modules (edition) are switched on. Values are stored per hospital
// via the settings API and read live by the screens that use them.
function SettingsSection({
  id,
  title,
  description,
  icon,
  keys,
  savedSection,
  savingSection,
  onSave,
  children,
}: {
  id: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  keys: string[];
  savedSection: string | null;
  savingSection: string | null;
  onSave: (section: string, keys: string[]) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-surface border border-border rounded-xl shadow-sm p-6 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-text flex items-center gap-2">
            {icon}
            {title}
          </h2>
          <p className="text-xs text-text-muted mt-1">{description}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {savedSection === id && (
            <span className="flex items-center gap-1 text-xs font-medium text-stable">
              <CheckCircle2 className="w-4 h-4" /> Saved
            </span>
          )}
          <Button
            size="sm"
            onClick={() => onSave(id, keys)}
            isLoading={savingSection === id}
          >
            <Save className="w-3.5 h-3.5 mr-1" />
            Save
          </Button>
        </div>
      </div>
      {children}
    </div>
  );
}

export default function HospitalSettingsPage() {
  const [values, setValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [savingSection, setSavingSection] = useState<string | null>(null);
  const [savedSection, setSavedSection] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [presets, setPresets] = useState<any[]>([]);
  const [modules, setModules] = useState<any[]>([]);
  const [applyingPreset, setApplyingPreset] = useState<string | null>(null);
  const [isPlatformTenant, setIsPlatformTenant] = useState(false);
  const [legal, setLegal] = useState<any>({});
  const [savingLegal, setSavingLegal] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [meRes, settingsRes, modulesRes, hospRes] = await Promise.all([
        authApi.getMe().catch(() => null),
        settingsApi.getSettings('hospital').catch(() => null),
        enterpriseApi.getModules().catch(() => null),
        hospitalsApi.getCurrent().catch(() => null),
      ]);
      setIsPlatformTenant(meRes?.data?.isPlatformTenant === true);
      if (settingsRes?.data?.values) setValues(settingsRes.data.values);
      if (modulesRes?.data) {
        setPresets(modulesRes.data.presets || []);
        setModules(modulesRes.data.modules || []);
      }
      if (hospRes?.data) {
        const h = hospRes.data;
        setLegal({
          legalEntityName: h.legalEntityName || h.legalName || h.name || '',
          registrationNumber: h.registrationNumber || '',
          gstNotApplicable: Boolean(h.gstNotApplicable),
          gstNotApplicableReason: h.gstNotApplicableReason || '',
          gstin: h.gstin || '',
          pan: h.pan || '',
          drugLicenseNumber: h.drugLicenseNumber || '',
          labRegistrationNumber: h.labRegistrationNumber || '',
          nabhAccreditation: h.nabhAccreditation || '',
          establishedYear: h.establishedYear ? String(h.establishedYear) : '',
          address: h.address || '',
          area: h.area || '',
          city: h.city || '',
          district: h.district || '',
          state: h.state || '',
          postalCode: h.postalCode || '',
          phone: h.phone || '',
          email: h.email || '',
          authorizedPersonName: h.authorizedPersonName || '',
          authorizedPersonDesignation: h.authorizedPersonDesignation || '',
          authorizedPersonMobile: h.authorizedPersonMobile || '',
          authorizedPersonEmail: h.authorizedPersonEmail || '',
          bankAccountHolder: h.bankAccountHolder || '',
          bankAccountNumber: h.bankAccountNumber || '',
          bankIfsc: h.bankIfsc || '',
          verificationStatus: h.verificationStatus || 'PENDING',
          verificationNote: h.verificationNote || '',
        });
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const set = (key: string, value: string) =>
    setValues((prev) => ({ ...prev, [key]: value }));

  const saveSection = async (section: string, keys: string[]) => {
    setSavingSection(section);
    setSavedSection(null);
    setError(null);
    try {
      if (section === 'profile') {
        if (values['hospital.phone']) {
          const phoneErr = validateIndianMobile(values['hospital.phone'], 'Hospital phone');
          if (phoneErr) throw new Error(phoneErr);
        }
        if (values['hospital.email']) {
          const emailErr = validateEmail(values['hospital.email'], false, 'Hospital email');
          if (emailErr) throw new Error(emailErr);
        }
      }
      if (section === 'billing') {
        if (values['billing.gstPercent'] !== undefined && values['billing.gstPercent'] !== '') {
          const pctErr = validatePercentage(values['billing.gstPercent'], false, 'GST %');
          if (pctErr) throw new Error(pctErr);
        }
        if (values['billing.consultationFee'] !== undefined && values['billing.consultationFee'] !== '') {
          const feeErr = validateMoney(values['billing.consultationFee'], false, 'Consultation fee');
          if (feeErr) throw new Error(feeErr);
        }
      }
      const payload: Record<string, string> = {};
      for (const k of keys) payload[k] = values[k] || '';
      await settingsApi.updateSettings(payload, 'hospital');
      setSavedSection(section);
    } catch (err: any) {
      setError(
        err.message ||
          'Could not save. You may not have permission to change hospital settings.'
      );
    } finally {
      setSavingSection(null);
    }
  };

  const saveLegalDetails = async () => {
    setSavingLegal(true);
    setSavedSection(null);
    setError(null);
    try {
      const checks = [
        validateOrgName(legal.legalEntityName || '', 'Legal entity name'),
        validateFreeText(legal.registrationNumber || '', { min: 2, max: 80, required: true, label: 'Registration number' }),
        legal.gstNotApplicable
          ? validateFreeText(legal.gstNotApplicableReason || '', { min: 5, max: 200, required: true, label: 'GST exemption reason' })
          : validateGstin(legal.gstin || '', true),
        validatePan(legal.pan || '', true),
        validateEstablishedYear(legal.establishedYear || '', false),
        validateFreeText(legal.address || '', { min: 10, max: 300, required: true, label: 'Street address' }),
        validateFreeText(legal.area || '', { min: 2, max: 120, required: true, label: 'Area' }),
        validateFreeText(legal.city || '', { min: 2, max: 80, required: true, label: 'City' }),
        validateFreeText(legal.district || '', { min: 2, max: 80, required: true, label: 'District' }),
        validateFreeText(legal.state || '', { min: 2, max: 80, required: true, label: 'State' }),
        validatePinCode(legal.postalCode || '', true),
        validateIndianMobile(legal.phone || '', 'Official phone'),
        validateEmail(legal.email || '', true, 'Official email'),
        validatePersonName(legal.authorizedPersonName || '', 'Authorized person name'),
        validateFreeText(legal.authorizedPersonDesignation || '', { min: 2, max: 80, required: true, label: 'Designation' }),
        validateIndianMobile(legal.authorizedPersonMobile || '', 'Authorized person mobile'),
        validateEmail(legal.authorizedPersonEmail || '', true, 'Authorized person email'),
      ];
      if (legal.bankAccountHolder || legal.bankAccountNumber || legal.bankIfsc) {
        checks.push(
          validatePersonName(legal.bankAccountHolder || '', 'Account holder name'),
          validateBankAccount(legal.bankAccountNumber || '', true),
          validateIfsc(legal.bankIfsc || '', true)
        );
      }
      const firstErr = checks.find(Boolean);
      if (firstErr) throw new Error(firstErr);

      const res = await hospitalsApi.updateLegal({
        ...legal,
        establishedYear: legal.establishedYear ? Number(legal.establishedYear) : undefined,
      });
      if (res?.data) {
        setLegal((prev: any) => ({
          ...prev,
          verificationStatus: res.data.verificationStatus || prev.verificationStatus,
          verificationNote: res.data.verificationNote || '',
        }));
      }
      setSavedSection('legal');
    } catch (err: any) {
      setError(err.message || 'Could not update legal details');
    } finally {
      setSavingLegal(false);
    }
  };

  const applyPreset = async (presetId: string) => {
    setApplyingPreset(presetId);
    setError(null);
    try {
      await enterpriseApi.applyPreset(presetId);
      await loadAll();
      setSavedSection('modules');
    } catch (err: any) {
      setError(err.message || 'Could not apply the edition preset.');
    } finally {
      setApplyingPreset(null);
    }
  };

  const enabledCount = modules.filter((m) => m.enabled).length;


  if (loading) {
    return (
      <div className="p-8 text-center text-text-muted text-sm">
        Loading hospital settings…
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-text tracking-tight flex items-center gap-2">
          <Building2 className="w-6 h-6 text-info" />
          Hospital Settings
        </h1>
        <p className="text-text-muted mt-1">
          Customize the system for this hospital — name, billing, patient
          experience, tokens and modules. Changes apply immediately.
        </p>
      </div>

      {error && (
        <p className="p-3 rounded-xl bg-critical-bg text-critical-text border border-critical-border text-sm">
          {error}
        </p>
      )}

      {/* Hospital profile */}
      <SettingsSection
        savedSection={savedSection}
        savingSection={savingSection}
        onSave={saveSection}
        id="profile"
        title="Hospital Profile"
        description="Shown on the TV queue display, feedback page and patient messages."
        icon={<Building2 className="w-5 h-5 text-info" />}
        keys={[
          'hospital.displayName',
          'hospital.tagline',
          'hospital.phone',
          'hospital.email',
          'hospital.address',
        ]}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="Hospital Display Name"
            placeholder="e.g. Sri Care Hospital"
            value={values['hospital.displayName'] || ''}
            onChange={(e) => set('hospital.displayName', e.target.value)}
          />
          <Input
            label="Tagline"
            placeholder="e.g. Care with compassion"
            value={values['hospital.tagline'] || ''}
            onChange={(e) => set('hospital.tagline', e.target.value)}
          />
          <Input
            label="Phone"
            placeholder="e.g. 044-12345678"
            value={values['hospital.phone'] || ''}
            onChange={(e) => set('hospital.phone', e.target.value)}
          />
          <Input
            label="Email"
            placeholder="e.g. care@hospital.in"
            value={values['hospital.email'] || ''}
            onChange={(e) => set('hospital.email', e.target.value)}
          />
          <div className="md:col-span-2">
            <Input
              label="Address"
              placeholder="Full hospital address"
              value={values['hospital.address'] || ''}
              onChange={(e) => set('hospital.address', e.target.value)}
            />
          </div>
        </div>
      </SettingsSection>

      {/* Billing */}
      <SettingsSection
        savedSection={savedSection}
        savingSection={savingSection}
        onSave={saveSection}
        id="billing"
        title="Billing Defaults"
        description="Default values used when creating bills for this hospital."
        icon={<Receipt className="w-5 h-5 text-info" />}
        keys={['billing.gstPercent', 'billing.consultationFee', 'billing.footerText']}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="GST %"
            placeholder="e.g. 5"
            value={values['billing.gstPercent'] || ''}
            onChange={(e) => set('billing.gstPercent', e.target.value)}
          />
          <Input
            label="Default Consultation Fee (Rs.)"
            placeholder="e.g. 300"
            value={values['billing.consultationFee'] || ''}
            onChange={(e) => set('billing.consultationFee', e.target.value)}
          />
          <div className="md:col-span-2">
            <Input
              label="Bill Footer Text"
              placeholder="e.g. Thank you for choosing us. Get well soon!"
              value={values['billing.footerText'] || ''}
              onChange={(e) => set('billing.footerText', e.target.value)}
            />
          </div>
        </div>
      </SettingsSection>

      {/* Patient experience */}
      <SettingsSection
        savedSection={savedSection}
        savingSection={savingSection}
        onSave={saveSection}
        id="experience"
        title="Patient Experience"
        description="Happy patients (4-5 stars) are invited to review you on Google after feedback."
        icon={<Heart className="w-5 h-5 text-info" />}
        keys={['feedback.googleReviewUrl']}
      >
        <Input
          label="Google Review Link"
          placeholder="https://g.page/r/your-hospital/review"
          value={values['feedback.googleReviewUrl'] || ''}
          onChange={(e) => set('feedback.googleReviewUrl', e.target.value)}
        />
        <p className="text-xs text-text-muted">
          Get this link from your Google Business Profile → &ldquo;Ask for reviews&rdquo;.
          Staff send the feedback link to patients on WhatsApp from the
          consultation screen.
        </p>
      </SettingsSection>

      {/* Queue tokens */}
      <SettingsSection
        savedSection={savedSection}
        savingSection={savingSection}
        onSave={saveSection}
        id="queue"
        title="Queue & Tokens"
        description="Token style shown on the waiting-room TV display. Applies to new tokens."
        icon={<ListOrdered className="w-5 h-5 text-info" />}
        keys={['queue.tokenPrefix']}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="Token Prefix"
            placeholder="e.g. A- or OPD-"
            value={values['queue.tokenPrefix'] || ''}
            onChange={(e) => set('queue.tokenPrefix', e.target.value)}
          />
          <div className="flex items-end pb-1">
            <p className="text-sm text-text-muted">
              Preview:{' '}
              <span className="font-bold text-text">
                {values['queue.tokenPrefix'] || 'T-'}001
              </span>
            </p>
          </div>
        </div>
      </SettingsSection>

      {/* Modules & edition (vendor / platform tenant only) */}
      {isPlatformTenant && (
      <div className="bg-surface border border-border rounded-xl shadow-sm p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-text flex items-center gap-2">
              <Layers className="w-5 h-5 text-info" />
              Modules & Edition
            </h2>
            <p className="text-xs text-text-muted mt-1">
              Pick an edition that matches this hospital — a small clinic needs
              fewer modules than a full hospital. {enabledCount} modules
              currently enabled.
            </p>
          </div>
          {savedSection === 'modules' && (
            <span className="flex items-center gap-1 text-xs font-medium text-stable shrink-0">
              <CheckCircle2 className="w-4 h-4" /> Applied
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {presets.map((preset) => (
            <div
              key={preset.id}
              className="p-4 rounded-xl border border-border bg-surface-subtle space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-text text-sm">{preset.name}</span>
                <Badge variant="neutral" size="sm">
                  {(preset.modules || []).length} modules
                </Badge>
              </div>
              <p className="text-xs text-text-muted">{preset.description}</p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => applyPreset(preset.id)}
                isLoading={applyingPreset === preset.id}
              >
                Apply this edition
              </Button>
            </div>
          ))}
        </div>

        <Link
          href="/enterprise/modules"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-info hover:underline"
        >
          Fine-tune individual modules in Module Manager
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
      )}

      {/* Legal & Official Registration Details */}
      <div className="bg-surface border border-border rounded-xl shadow-sm p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-text flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-info" />
              Legal &amp; Official Registration
              <Badge
                variant={
                  legal.verificationStatus === 'VERIFIED'
                    ? 'stable'
                    : legal.verificationStatus === 'REJECTED'
                    ? 'critical'
                    : 'warning'
                }
                size="sm"
              >
                {legal.verificationStatus || 'PENDING'}
              </Badge>
            </h2>
            <p className="text-xs text-text-muted mt-1">
              Changing GSTIN, PAN, or Registration Number resets verification status to PENDING for provider review.
              {legal.verificationNote ? ` Note: ${legal.verificationNote}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {savedSection === 'legal' && (
              <span className="flex items-center gap-1 text-xs font-medium text-stable">
                <CheckCircle2 className="w-4 h-4" /> Saved
              </span>
            )}
            <Button size="sm" onClick={saveLegalDetails} isLoading={savingLegal}>
              <Save className="w-3.5 h-3.5 mr-1" />
              Save Legal Details
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="Registered Legal Entity Name *"
            value={legal.legalEntityName || ''}
            onChange={(e) => setLegal((p: any) => ({ ...p, legalEntityName: restrictPersonName(e.target.value) }))}
          />
          <Input
            label="Clinical Establishment Reg. No. *"
            value={legal.registrationNumber || ''}
            onChange={(e) => setLegal((p: any) => ({ ...p, registrationNumber: e.target.value }))}
          />
          <Input
            label="PAN (10 chars) *"
            maxLength={10}
            value={legal.pan || ''}
            onChange={(e) => setLegal((p: any) => ({ ...p, pan: restrictAlphanumericUpper(e.target.value, 10) }))}
          />
          <div>
            <label className="flex items-center gap-2 text-xs font-medium text-text mb-1.5">
              <input
                type="checkbox"
                checked={Boolean(legal.gstNotApplicable)}
                onChange={(e) => setLegal((p: any) => ({ ...p, gstNotApplicable: e.target.checked }))}
              />
              GST not applicable
            </label>
            {legal.gstNotApplicable ? (
              <Input
                label="GST Exemption Reason *"
                value={legal.gstNotApplicableReason || ''}
                onChange={(e) => setLegal((p: any) => ({ ...p, gstNotApplicableReason: e.target.value }))}
              />
            ) : (
              <Input
                label="GSTIN (15 chars) *"
                maxLength={15}
                value={legal.gstin || ''}
                onChange={(e) => setLegal((p: any) => ({ ...p, gstin: restrictAlphanumericUpper(e.target.value, 15) }))}
              />
            )}
          </div>
          <Input
            label="Drug License Number"
            value={legal.drugLicenseNumber || ''}
            onChange={(e) => setLegal((p: any) => ({ ...p, drugLicenseNumber: e.target.value }))}
          />
          <Input
            label="Lab Registration Number"
            value={legal.labRegistrationNumber || ''}
            onChange={(e) => setLegal((p: any) => ({ ...p, labRegistrationNumber: e.target.value }))}
          />
          <Input
            label="Street / Door Address *"
            value={legal.address || ''}
            onChange={(e) => setLegal((p: any) => ({ ...p, address: e.target.value }))}
          />
          <Input
            label="Area / Locality *"
            value={legal.area || ''}
            onChange={(e) => setLegal((p: any) => ({ ...p, area: e.target.value }))}
          />
          <Input
            label="City *"
            value={legal.city || ''}
            onChange={(e) => setLegal((p: any) => ({ ...p, city: e.target.value }))}
          />
          <Input
            label="District *"
            value={legal.district || ''}
            onChange={(e) => setLegal((p: any) => ({ ...p, district: e.target.value }))}
          />
          <Input
            label="State *"
            value={legal.state || ''}
            onChange={(e) => setLegal((p: any) => ({ ...p, state: e.target.value }))}
          />
          <Input
            label="PIN Code (6 digits) *"
            inputMode="numeric"
            maxLength={6}
            value={legal.postalCode || ''}
            onChange={(e) => setLegal((p: any) => ({ ...p, postalCode: restrictDigits(e.target.value, 6) }))}
          />
          <Input
            label="Official Phone (10 digits) *"
            inputMode="numeric"
            maxLength={10}
            value={legal.phone || ''}
            onChange={(e) => setLegal((p: any) => ({ ...p, phone: restrictDigits(e.target.value, 10) }))}
          />
          <Input
            label="Official Email *"
            type="email"
            value={legal.email || ''}
            onChange={(e) => setLegal((p: any) => ({ ...p, email: e.target.value }))}
          />
          <Input
            label="Authorized Person Name *"
            value={legal.authorizedPersonName || ''}
            onChange={(e) => setLegal((p: any) => ({ ...p, authorizedPersonName: restrictPersonName(e.target.value) }))}
          />
          <Input
            label="Authorized Person Designation *"
            value={legal.authorizedPersonDesignation || ''}
            onChange={(e) => setLegal((p: any) => ({ ...p, authorizedPersonDesignation: e.target.value }))}
          />
          <Input
            label="Authorized Person Mobile *"
            inputMode="numeric"
            maxLength={10}
            value={legal.authorizedPersonMobile || ''}
            onChange={(e) => setLegal((p: any) => ({ ...p, authorizedPersonMobile: restrictDigits(e.target.value, 10) }))}
          />
          <Input
            label="Authorized Person Email *"
            type="email"
            value={legal.authorizedPersonEmail || ''}
            onChange={(e) => setLegal((p: any) => ({ ...p, authorizedPersonEmail: e.target.value }))}
          />
        </div>
      </div>
    </div>
  );
}
