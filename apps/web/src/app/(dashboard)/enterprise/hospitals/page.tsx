'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Button, Badge, Skeleton, ErrorState } from '@enterprise-hms/ui';
import {
  Building2,
  Plus,
  RefreshCw,
  MapPin,
  Users,
  UserCheck,
  Layers,
  GitBranch,
  Copy,
  Check,
  X,
  CheckCircle2,
} from 'lucide-react';
import { authApi, enterpriseApi } from '@/lib/api';

interface ClientHospital {
  tenantId: string;
  tenantCode: string;
  tenantName: string;
  isActive: boolean;
  hospitalId: string | null;
  hospitalName: string;
  city: string | null;
  state: string | null;
  branches: { id: string; name: string; code: string; isActive: boolean }[];
  adminEmail: string | null;
  userCount: number;
  patientCount: number;
  enabledModules: string[];
}

interface PresetOption {
  id: string;
  name: string;
  description: string;
  modules: string[];
}

interface ProvisionedCredentials {
  hospitalName: string;
  tenantCode: string;
  adminEmail: string;
  adminPassword: string;
  presetId: string;
}

export default function ClientHospitalsPage() {
  const [hospitals, setHospitals] = useState<ClientHospital[]>([]);
  const [presets, setPresets] = useState<PresetOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isPlatformTenant, setIsPlatformTenant] = useState<boolean | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [hospitalName, setHospitalName] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('Tamil Nadu');
  const [branchName, setBranchName] = useState('Main Branch');
  const [presetId, setPresetId] = useState('hospital-standard');
  const [adminFirstName, setAdminFirstName] = useState('');
  const [adminLastName, setAdminLastName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const [createdInfo, setCreatedInfo] = useState<ProvisionedCredentials | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const meRes = await authApi.getMe().catch(() => null);
      const isPlatform = meRes?.data?.isPlatformTenant === true;
      setIsPlatformTenant(isPlatform);
      if (!isPlatform) {
        return;
      }
      const [hospRes, modRes] = await Promise.all([
        enterpriseApi.getClientHospitals(),
        enterpriseApi.getModules(),
      ]);
      setHospitals(hospRes.data || []);
      const loadedPresets: PresetOption[] = modRes.data?.presets || [];
      setPresets(loadedPresets);
      if (loadedPresets.length > 0 && !loadedPresets.some((p) => p.id === presetId)) {
        setPresetId(loadedPresets[0].id);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load client hospitals');
    } finally {
      setLoading(false);
    }
  }, [presetId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCopy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      setTimeout(() => setCopiedField((prev) => (prev === label ? null : prev)), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const resetForm = () => {
    setHospitalName('');
    setCity('');
    setState('Tamil Nadu');
    setBranchName('Main Branch');
    setPresetId('hospital-standard');
    setAdminFirstName('');
    setAdminLastName('');
    setAdminEmail('');
    setAdminPassword('');
    setFormError(null);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      setSaving(true);
      const res = await enterpriseApi.createClientHospital({
        hospitalName,
        city: city || undefined,
        state: state || undefined,
        branchName: branchName || 'Main Branch',
        presetId,
        adminFirstName,
        adminLastName,
        adminEmail,
        adminPassword,
      });
      setCreatedInfo({
        hospitalName: res.data.hospitalName,
        tenantCode: res.data.tenantCode,
        adminEmail: res.data.adminEmail,
        adminPassword,
        presetId: res.data.presetId,
      });
      setModalOpen(false);
      resetForm();
      await loadData();
    } catch (err: any) {
      setFormError(err.message || 'Failed to create client hospital');
    } finally {
      setSaving(false);
    }
  };

  if (!loading && isPlatformTenant !== true) {
    return (
      <div className="max-w-lg mx-auto mt-12 bg-surface border border-border rounded-xl p-6 text-center space-y-2">
        <Building2 className="w-8 h-8 text-text-muted mx-auto" />
        <h1 className="text-lg font-bold text-text">Provider Only</h1>
        <p className="text-sm text-text-muted">
          Client Hospital provisioning is available only to the software provider (platform owner).
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Client Hospitals</h1>
          <p className="text-sm text-muted-foreground">
            Provision isolated hospital tenants, configure edition presets, and hand over admin credentials.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              resetForm();
              setModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4 mr-2" />
            Create Hospital
          </Button>
        </div>
      </div>

      {createdInfo && (
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-5 space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-primary shrink-0" />
              <div>
                <h2 className="font-semibold text-base">
                  Hospital &ldquo;{createdInfo.hospitalName}&rdquo; Provisioned
                </h2>
                <p className="text-xs text-muted-foreground">
                  Share these login details with the client hospital administrator.
                </p>
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setCreatedInfo(null)}>
              <X className="h-4 w-4" />
            </Button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {[
              { key: 'code', label: 'Hospital Code', value: createdInfo.tenantCode },
              { key: 'email', label: 'Admin Email', value: createdInfo.adminEmail },
              { key: 'password', label: 'Admin Password', value: createdInfo.adminPassword },
            ].map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between gap-2 rounded-lg border bg-background px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="text-xs text-muted-foreground">{item.label}</div>
                  <div className="font-mono text-sm truncate">{item.value}</div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleCopy(item.key, item.value)}
                >
                  {copiedField === item.key ? (
                    <Check className="h-3.5 w-3.5 text-primary" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <ErrorState
          title="Unable to load client hospitals"
          message={error}
          onRetry={loadData}
        />
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-52 rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {hospitals.map((h) => (
            <div
              key={h.tenantId}
              className="rounded-xl border bg-card p-5 space-y-4 shadow-sm flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                      <Building2 className="h-5 w-5 text-primary" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold truncate">{h.hospitalName}</h3>
                      <div className="text-xs font-mono text-muted-foreground truncate">
                        {h.tenantCode}
                      </div>
                    </div>
                  </div>
                  <Badge variant={h.isActive ? 'stable' : 'neutral'}>
                    {h.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                </div>

                <div className="space-y-1.5 text-xs text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {[h.city, h.state].filter(Boolean).join(', ') || 'Location not set'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <GitBranch className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {h.branches.length > 0
                        ? h.branches.map((b) => b.name).join(', ')
                        : 'No branches'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <UserCheck className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{h.adminEmail || 'No admin email'}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-3 border-t text-center">
                <div className="rounded-lg bg-muted/40 py-1.5 px-2">
                  <div className="text-xs text-muted-foreground flex items-center justify-center gap-1">
                    <Users className="h-3 w-3" /> Users
                  </div>
                  <div className="font-semibold text-sm">{h.userCount}</div>
                </div>
                <div className="rounded-lg bg-muted/40 py-1.5 px-2">
                  <div className="text-xs text-muted-foreground">Patients</div>
                  <div className="font-semibold text-sm">{h.patientCount}</div>
                </div>
                <div className="rounded-lg bg-muted/40 py-1.5 px-2">
                  <div className="text-xs text-muted-foreground flex items-center justify-center gap-1">
                    <Layers className="h-3 w-3" /> Modules
                  </div>
                  <div className="font-semibold text-sm">{h.enabledModules.length}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-xl border bg-background p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">Create Client Hospital</h2>
              <Button variant="ghost" size="sm" onClick={() => setModalOpen(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            {formError && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {formError}
              </div>
            )}

            <form onSubmit={handleCreate} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Hospital Name *</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={hospitalName}
                  onChange={(e) => setHospitalName(e.target.value)}
                  placeholder="e.g. Apollo City Care"
                  className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">City</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Chennai"
                    className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">State</label>
                  <input
                    type="text"
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Main Branch Name</label>
                  <input
                    type="text"
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                    className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Edition Preset</label>
                  <select
                    value={presetId}
                    onChange={(e) => setPresetId(e.target.value)}
                    className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
                  >
                    {presets.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="border-t pt-3 space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Hospital Admin Account
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium">First Name *</label>
                    <input
                      type="text"
                      required
                      value={adminFirstName}
                      onChange={(e) => setAdminFirstName(e.target.value)}
                      className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium">Last Name *</label>
                    <input
                      type="text"
                      required
                      value={adminLastName}
                      onChange={(e) => setAdminLastName(e.target.value)}
                      className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium">Admin Email *</label>
                    <input
                      type="email"
                      required
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      placeholder="admin@hospital.org"
                      className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium">Admin Password *</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={saving}>
                  {saving ? 'Provisioning...' : 'Create Hospital'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
