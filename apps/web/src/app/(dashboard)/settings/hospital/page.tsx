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
} from 'lucide-react';
import { Button, Input, Badge } from '@enterprise-hms/ui';
import { authApi, settingsApi, enterpriseApi } from '@/lib/api';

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

  const loadAll = async () => {
    setLoading(true);
    try {
      const [meRes, settingsRes, modulesRes] = await Promise.all([
        authApi.getMe().catch(() => null),
        settingsApi.getSettings('hospital').catch(() => null),
        enterpriseApi.getModules().catch(() => null),
      ]);
      setIsPlatformTenant(meRes?.data?.isPlatformTenant === true);
      if (settingsRes?.data?.values) setValues(settingsRes.data.values);
      if (modulesRes?.data) {
        setPresets(modulesRes.data.presets || []);
        setModules(modulesRes.data.modules || []);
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
    </div>
  );
}
