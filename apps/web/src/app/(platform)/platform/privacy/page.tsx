'use client';

import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  Server,
  FileCheck2,
  Plus,
  BellRing,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import {
  Button,
  Badge,
  Input,
  ErrorState,
} from '@enterprise-hms/ui';
import { platformAdminApi } from '@/lib/api';

type TabKey = 'overview' | 'incidents' | 'subprocessors' | 'dpa';

interface PrivacyOverview {
  consentCount: number;
  withdrawnCount: number;
  openRequestsCount: number;
  openIncidentsCount: number;
  activeDpaCount: number;
  subprocessorsCount: number;
}

interface SecurityIncident {
  id: string;
  tenantId?: string | null;
  incidentNumber: string;
  title: string;
  description: string;
  severity: string;
  status: string;
  affectedIndividualsCount: number;
  detectedAt: string;
  dpbNotificationDueAt: string;
  hospitalNotifiedAt?: string | null;
  dpbNotifiedAt?: string | null;
  principalsNotifiedAt?: string | null;
}

interface Subprocessor {
  id: string;
  name: string;
  category: string;
  purpose: string;
  dataShared: string;
  processingLocation: string;
  dpaStatus: string;
  retentionPractice: string;
  transferSafeguards: string;
}

interface CustomerDpaRow {
  tenantId: string;
  organizationName: string;
  tenantCode: string;
  dpa: {
    id: string;
    dpaVersion: string;
    status: string;
    signedByHospitalName?: string | null;
    signedByAtriowingsName?: string | null;
    permittedPurposes: string;
    signedAt?: string | null;
  } | null;
}

export default function PlatformPrivacyPage() {
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [overview, setOverview] = useState<PrivacyOverview | null>(null);
  const [incidents, setIncidents] = useState<SecurityIncident[]>([]);
  const [subprocessors, setSubprocessors] = useState<Subprocessor[]>([]);
  const [dpas, setDpas] = useState<CustomerDpaRow[]>([]);

  const [incForm, setIncForm] = useState({
    title: '',
    description: '',
    severity: 'HIGH',
    affectedIndividualsCount: 0,
    containmentActions: '',
  });
  const [creatingInc, setCreatingInc] = useState(false);

  const [spForm, setSpForm] = useState({
    name: '',
    category: 'CLOUD_HOSTING',
    purpose: '',
    dataShared: '',
    processingLocation: 'India (Mumbai)',
    dpaStatus: 'ACTIVE',
    retentionPractice: 'Deleted on tenant termination or within 30 days',
    transferSafeguards: 'TLS 1.3 in transit, AES-256 at rest, contractual DPA',
  });
  const [savingSp, setSavingSp] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, inc, sp, dpa] = await Promise.all([
        platformAdminApi.getPrivacyOverview(),
        platformAdminApi.getIncidents(),
        platformAdminApi.getSubprocessors(),
        platformAdminApi.getDpas(),
      ]);
      setOverview(ov?.data || null);
      setIncidents(Array.isArray(inc?.data) ? inc.data : []);
      setSubprocessors(Array.isArray(sp?.data) ? sp.data : []);
      setDpas(Array.isArray(dpa?.data) ? dpa.data : []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load platform DPDP governance data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreateIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingInc(true);
    setError(null);
    try {
      await platformAdminApi.createIncident(incForm);
      setIncForm({
        title: '',
        description: '',
        severity: 'HIGH',
        affectedIndividualsCount: 0,
        containmentActions: '',
      });
      showToast('Security incident logged with 72-hour DPDP Rule 7 DPB notification deadline.');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create security incident');
    } finally {
      setCreatingInc(false);
    }
  };

  const handleNotify = async (
    id: string,
    payload: { notifyHospital?: boolean; notifyDpb?: boolean; notifyPrincipals?: boolean; status?: string }
  ) => {
    setError(null);
    try {
      await platformAdminApi.updateIncident(id, payload);
      showToast('Incident notification timestamps updated.');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update incident');
    }
  };

  const handleAddSubprocessor = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSp(true);
    setError(null);
    try {
      await platformAdminApi.upsertSubprocessor(spForm);
      setSpForm({
        name: '',
        category: 'CLOUD_HOSTING',
        purpose: '',
        dataShared: '',
        processingLocation: 'India (Mumbai)',
        dpaStatus: 'ACTIVE',
        retentionPractice: 'Deleted on tenant termination or within 30 days',
        transferSafeguards: 'TLS 1.3 in transit, AES-256 at rest, contractual DPA',
      });
      showToast('Subprocessor register updated.');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save subprocessor');
    } finally {
      setSavingSp(false);
    }
  };

  const handleActivateDpa = async (tenantId: string, orgName: string) => {
    setError(null);
    try {
      await platformAdminApi.updateDpa(tenantId, {
        dpaVersion: '1.0',
        status: 'ACTIVE',
        signedByHospitalName: `${orgName} Authorized Signatory`,
        signedByAtriowingsName: 'Atriowings Privacy Officer',
        permittedPurposes:
          'Hospital HMS hosting, clinical workflow processing, backups, and security monitoring strictly on Hospital Data Fiduciary instructions.',
        subprocessorsApproved: true,
      });
      showToast(`DPA marked ACTIVE for ${orgName}.`);
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update DPA');
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-4">
        <div className="h-8 w-72 bg-surface-subtle rounded animate-pulse" />
        <div className="h-48 bg-surface-subtle rounded animate-pulse" />
      </div>
    );
  }

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-brand" />
            Atriowings DPDP Privacy &amp; Breach Governance
          </h1>
          <p className="text-sm text-text-muted mt-1">
            Data Processor controls (counts only, zero patient PHI), Rule 7 72h breach tracking, subprocessors &amp; DPAs.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadAll}>
          <RefreshCw className="w-4 h-4 mr-1.5" />
          Refresh
        </Button>
      </div>

      {toast && (
        <div className="p-3 rounded-lg border border-stable bg-surface text-sm text-stable flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && <ErrorState title="Platform privacy error" message={error} onRetry={loadAll} />}

      <div className="flex flex-wrap gap-2 border-b border-border pb-2">
        {[
          { key: 'overview', label: 'Governance Overview', icon: ShieldCheck },
          { key: 'incidents', label: `Breach & 72h Rule 7 (${incidents.length})`, icon: AlertTriangle },
          { key: 'subprocessors', label: `Subprocessors (${subprocessors.length})`, icon: Server },
          { key: 'dpa', label: `Customer DPAs (${dpas.length})`, icon: FileCheck2 },
        ].map(({ key, label, icon: Icon }) => (
          <Button
            key={key}
            variant={activeTab === key ? 'primary' : 'ghost'}
            size="sm"
            onClick={() => setActiveTab(key as TabKey)}
          >
            <Icon className="w-4 h-4 mr-1.5" />
            {label}
          </Button>
        ))}
      </div>

      {activeTab === 'overview' && overview && (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {[
            { label: 'Granted Patient Consents', value: overview.consentCount },
            { label: 'Withdrawn Consents', value: overview.withdrawnCount },
            { label: 'Open Data Principal Requests', value: overview.openRequestsCount },
            { label: 'Open Security Incidents', value: overview.openIncidentsCount },
            { label: 'Active Customer DPAs', value: overview.activeDpaCount },
            { label: 'Active Subprocessors', value: overview.subprocessorsCount },
          ].map((stat) => (
            <div key={stat.label} className="rounded-xl border border-border bg-surface p-5 shadow-sm">
              <p className="text-xs text-text-muted">{stat.label}</p>
              <p className="text-2xl font-bold text-text mt-1">{stat.value}</p>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'incidents' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-border bg-surface p-5 shadow-sm space-y-4">
            <h2 className="text-lg font-semibold text-text">Report Personal Data Breach (DPDP Rule 7 — 72h SLA)</h2>
            <div>
              <form onSubmit={handleCreateIncident} className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-text-muted mb-1">Incident Title</label>
                  <Input
                    value={incForm.title}
                    onChange={(e) => setIncForm({ ...incForm, title: e.target.value })}
                    placeholder="Concise description of security/personal data incident"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-muted mb-1">Severity</label>
                  <select
                    className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-text"
                    value={incForm.severity}
                    onChange={(e) => setIncForm({ ...incForm, severity: e.target.value })}
                  >
                    <option value="LOW">LOW</option>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="HIGH">HIGH</option>
                    <option value="CRITICAL">CRITICAL</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-text-muted mb-1">Nature &amp; Impact</label>
                  <Input
                    value={incForm.description}
                    onChange={(e) => setIncForm({ ...incForm, description: e.target.value })}
                    placeholder="Describe scope, affected systems, and root cause"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-muted mb-1">Affected Individuals (Est.)</label>
                  <Input
                    type="number"
                    min={0}
                    value={incForm.affectedIndividualsCount}
                    onChange={(e) =>
                      setIncForm({ ...incForm, affectedIndividualsCount: Number(e.target.value) || 0 })
                    }
                  />
                </div>
                <div className="md:col-span-3">
                  <Button type="submit" disabled={creatingInc}>
                    <Plus className="w-4 h-4 mr-1.5" />
                    {creatingInc ? 'Logging...' : 'Log Incident & Start 72h Clock'}
                  </Button>
                </div>
              </form>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-surface p-5 shadow-sm space-y-4">
            <h2 className="text-lg font-semibold text-text">Incident Register</h2>
            <div className="space-y-3">
              {incidents.length === 0 ? (
                <p className="text-sm text-text-muted">No security incidents logged.</p>
              ) : (
                incidents.map((inc) => (
                  <div key={inc.id} className="p-3 rounded-lg border border-border bg-surface-subtle space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-text">{inc.incidentNumber}</span>
                        <Badge variant={inc.severity === 'CRITICAL' || inc.severity === 'HIGH' ? 'critical' : 'warning'}>
                          {inc.severity}
                        </Badge>
                        <Badge variant="outline">{inc.status}</Badge>
                      </div>
                      <span className="text-xs text-text-muted">
                        DPB 72h Due: {new Date(inc.dpbNotificationDueAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="font-medium text-sm text-text">{inc.title}</p>
                    <p className="text-xs text-text-muted">{inc.description}</p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={Boolean(inc.hospitalNotifiedAt)}
                        onClick={() => handleNotify(inc.id, { notifyHospital: true, status: 'INVESTIGATING' })}
                      >
                        <BellRing className="w-3.5 h-3.5 mr-1" />
                        {inc.hospitalNotifiedAt ? 'Hospital Notified' : 'Notify Hospital'}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={Boolean(inc.dpbNotifiedAt)}
                        onClick={() => handleNotify(inc.id, { notifyDpb: true, status: 'NOTIFIED' })}
                      >
                        {inc.dpbNotifiedAt ? 'DPB Notified' : 'Record DPB Notice'}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={Boolean(inc.principalsNotifiedAt)}
                        onClick={() => handleNotify(inc.id, { notifyPrincipals: true })}
                      >
                        {inc.principalsNotifiedAt ? 'Principals Notified' : 'Record Principal Notice'}
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'subprocessors' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-border bg-surface p-5 shadow-sm space-y-4">
            <h2 className="text-lg font-semibold text-text">Register / Update Subprocessor</h2>
            <div>
              <form onSubmit={handleAddSubprocessor} className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-text-muted mb-1">Vendor Name</label>
                  <Input
                    value={spForm.name}
                    onChange={(e) => setSpForm({ ...spForm, name: e.target.value })}
                    placeholder="e.g., Neon PostgreSQL"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-muted mb-1">Category</label>
                  <select
                    className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-text"
                    value={spForm.category}
                    onChange={(e) => setSpForm({ ...spForm, category: e.target.value })}
                  >
                    <option value="CLOUD_HOSTING">CLOUD_HOSTING</option>
                    <option value="DATABASE">DATABASE</option>
                    <option value="SPEECH">SPEECH</option>
                    <option value="OCR">OCR</option>
                    <option value="MESSAGING">MESSAGING</option>
                    <option value="PAYMENTS">PAYMENTS</option>
                    <option value="VIDEO">VIDEO</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-muted mb-1">Processing Location</label>
                  <Input
                    value={spForm.processingLocation}
                    onChange={(e) => setSpForm({ ...spForm, processingLocation: e.target.value })}
                    required
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-text-muted mb-1">Purpose</label>
                  <Input
                    value={spForm.purpose}
                    onChange={(e) => setSpForm({ ...spForm, purpose: e.target.value })}
                    placeholder="Managed relational database hosting"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-muted mb-1">Data Shared</label>
                  <Input
                    value={spForm.dataShared}
                    onChange={(e) => setSpForm({ ...spForm, dataShared: e.target.value })}
                    placeholder="Encrypted patient & clinical records"
                    required
                  />
                </div>
                <div className="md:col-span-3">
                  <Button type="submit" disabled={savingSp}>
                    <Plus className="w-4 h-4 mr-1.5" />
                    {savingSp ? 'Saving...' : 'Save Subprocessor'}
                  </Button>
                </div>
              </form>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-surface p-5 shadow-sm space-y-4">
            <h2 className="text-lg font-semibold text-text">Active Subprocessor Register</h2>
            <div className="space-y-3">
              {subprocessors.length === 0 ? (
                <p className="text-sm text-text-muted">No subprocessors registered in database yet.</p>
              ) : (
                subprocessors.map((sp) => (
                  <div key={sp.id} className="p-3 rounded-lg border border-border bg-surface-subtle space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-text">{sp.name}</span>
                      <div className="flex items-center gap-2">
                        <Badge variant="info">{sp.category}</Badge>
                        <Badge variant={sp.dpaStatus === 'ACTIVE' ? 'stable' : 'warning'}>{sp.dpaStatus}</Badge>
                      </div>
                    </div>
                    <p className="text-xs text-text-muted">
                      <strong>Purpose:</strong> {sp.purpose} &bull; <strong>Location:</strong> {sp.processingLocation}
                    </p>
                    <p className="text-xs text-text-muted">
                      <strong>Data:</strong> {sp.dataShared}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'dpa' && (
        <div className="rounded-xl border border-border bg-surface p-5 shadow-sm space-y-4">
          <h2 className="text-lg font-semibold text-text">Hospital Customer Data Processing Agreements (DPAs)</h2>
          <div className="space-y-3">
            {dpas.map((row) => (
              <div
                key={row.tenantId}
                className="p-3 rounded-lg border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-text">{row.organizationName}</span>
                    <span className="font-mono text-xs text-text-muted">{row.tenantCode}</span>
                    <Badge variant={row.dpa?.status === 'ACTIVE' ? 'stable' : 'warning'}>
                      {row.dpa?.status || 'NOT_EXECUTED'}
                    </Badge>
                  </div>
                  <p className="text-xs text-text-muted mt-1">
                    {row.dpa
                      ? `DPA v${row.dpa.dpaVersion} — Signed: ${
                          row.dpa.signedAt ? new Date(row.dpa.signedAt).toLocaleDateString() : 'Pending'
                        }`
                      : 'No DPA executed yet'}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant={row.dpa?.status === 'ACTIVE' ? 'outline' : 'primary'}
                  onClick={() => handleActivateDpa(row.tenantId, row.organizationName)}
                >
                  {row.dpa?.status === 'ACTIVE' ? 'Re-verify DPA' : 'Execute / Activate DPA'}
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
