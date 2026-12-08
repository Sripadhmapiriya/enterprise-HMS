'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Save, CheckCircle2 } from 'lucide-react';
import { Button, Input, ErrorState } from '@enterprise-hms/ui';
import { platformAdminApi } from '@/lib/api';

export default function PlatformSettingsPage() {
  const [values, setValues] = useState<Record<string, string>>({
    'platform.companyName': 'Atriowings Healthcare Technologies',
    'platform.supportEmail': 'support@atriowings.com',
    'platform.defaultGracePeriodDays': '14',
    'platform.defaultCurrency': 'INR',
    'platform.defaultTimezone': 'Asia/Kolkata',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await platformAdminApi.getSettings();
      if (res?.data?.values) {
        setValues((prev) => ({ ...prev, ...res.data.values }));
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load platform settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      setSaved(false);
      setError(null);
      await platformAdminApi.updateSettings(values);
      setSaved(true);
    } catch (err: any) {
      setError(err.message || 'Failed to save platform settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-text">Platform Settings</h1>
        <p className="text-sm text-text-muted mt-0.5">
          Global Atriowings platform defaults for customer onboarding and licensing.
        </p>
      </div>

      {error && <ErrorState title="Settings Error" message={error} onRetry={load} />}

      <form onSubmit={handleSave} className="bg-surface border border-border rounded-xl p-6 space-y-4 shadow-xs">
        {loading ? (
          <p className="text-xs text-text-muted">Loading settings...</p>
        ) : (
          <>
            <Input
              label="Platform Company Name"
              value={values['platform.companyName'] || ''}
              onChange={(e) => setValues({ ...values, 'platform.companyName': e.target.value })}
            />
            <Input
              label="Support Email"
              type="email"
              value={values['platform.supportEmail'] || ''}
              onChange={(e) => setValues({ ...values, 'platform.supportEmail': e.target.value })}
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="Default Grace Period (Days)"
                type="number"
                value={values['platform.defaultGracePeriodDays'] || '14'}
                onChange={(e) =>
                  setValues({ ...values, 'platform.defaultGracePeriodDays': e.target.value })
                }
              />
              <Input
                label="Default Currency"
                value={values['platform.defaultCurrency'] || 'INR'}
                onChange={(e) => setValues({ ...values, 'platform.defaultCurrency': e.target.value })}
              />
              <Input
                label="Default Timezone"
                value={values['platform.defaultTimezone'] || 'Asia/Kolkata'}
                onChange={(e) => setValues({ ...values, 'platform.defaultTimezone': e.target.value })}
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-border">
              {saved && (
                <span className="text-xs text-stable flex items-center gap-1 font-medium">
                  <CheckCircle2 className="w-4 h-4" /> Saved
                </span>
              )}
              <Button type="submit" variant="primary" isLoading={saving}>
                <Save className="w-4 h-4 mr-1.5" />
                Save Platform Settings
              </Button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}
