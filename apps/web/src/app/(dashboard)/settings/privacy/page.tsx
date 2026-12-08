'use client';

import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  FileText,
  Scale,
  Clock,
  AlertTriangle,
  Plus,
  CheckCircle2,
  XCircle,
  Save,
  RefreshCw,
} from 'lucide-react';
import {
  Button,
  Badge,
  Input,
  ErrorState,
} from '@enterprise-hms/ui';
import { privacyApi } from '@/lib/api';

type TabKey = 'notice' | 'requests' | 'retention' | 'dpa';

interface PrivacyNotice {
  id: string;
  version: string;
  title: string;
  summary: string;
  dataCategories: string[];
  purposes: Array<{
    code: string;
    name: string;
    description: string;
    legalBasis: string;
    isMandatoryForCare: boolean;
  }>;
  sharingRecipients: string[];
  privacyOfficerName: string;
  privacyOfficerEmail: string;
  grievanceOfficerName: string;
  grievanceOfficerEmail: string;
  grievanceOfficerPhone?: string | null;
  publishedAt: string;
}

interface DataPrincipalRequest {
  id: string;
  requestNumber: string;
  patientId?: string | null;
  requestType: string;
  requesterName: string;
  requesterContact: string;
  requesterRelation: string;
  identityVerified: boolean;
  description: string;
  status: string;
  dueAt: string;
  retentionHoldReason?: string | null;
  resolutionNotes?: string | null;
  createdAt: string;
}

interface RetentionPolicy {
  id: string;
  category: string;
  purpose: string;
  retentionDays: number;
  legalBasis: string;
  statutoryReference?: string | null;
  autoAnonymize: boolean;
  legalHold: boolean;
}

interface DpaRecord {
  id: string;
  version: string;
  status: string;
  fiduciaryName: string;
  processorName: string;
  signatoryName?: string | null;
  signatoryRole?: string | null;
  signedAt?: string | null;
  effectiveFrom: string;
}

interface SecurityIncident {
  id: string;
  incidentNumber: string;
  title: string;
  severity: string;
  status: string;
  detectedAt: string;
  dpbNotificationDueAt: string;
  hospitalNotifiedAt?: string | null;
  summary: string;
}

export default function HospitalPrivacyPage() {
  const [activeTab, setActiveTab] = useState<TabKey>('notice');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [notice, setNotice] = useState<PrivacyNotice | null>(null);
  const [noticeForm, setNoticeForm] = useState({
    version: '1.0',
    title: '',
    summary: '',
    privacyOfficerName: '',
    privacyOfficerEmail: '',
    grievanceOfficerName: '',
    grievanceOfficerEmail: '',
    grievanceOfficerPhone: '',
  });
  const [savingNotice, setSavingNotice] = useState(false);

  const [requests, setRequests] = useState<DataPrincipalRequest[]>([]);
  const [newReq, setNewReq] = useState({
    requestType: 'ACCESS',
    requesterName: '',
    requesterContact: '',
    requesterRelation: 'SELF',
    description: '',
    patientId: '',
  });
  const [creatingReq, setCreatingReq] = useState(false);

  const [policies, setPolicies] = useState<RetentionPolicy[]>([]);
  const [dpa, setDpa] = useState<DpaRecord | null>(null);
  const [incidents, setIncidents] = useState<SecurityIncident[]>([]);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [noticeRes, reqRes, retRes, dpaRes, incRes] = await Promise.all([
        privacyApi.getNotice(),
        privacyApi.getRequests(),
        privacyApi.getRetentionPolicies(),
        privacyApi.getDpa(),
        privacyApi.getIncidents(),
      ]);
      const n: PrivacyNotice | null = noticeRes?.data?.notice || null;
      setNotice(n);
      if (n) {
        setNoticeForm({
          version: n.version,
          title: n.title,
          summary: n.summary,
          privacyOfficerName: n.privacyOfficerName,
          privacyOfficerEmail: n.privacyOfficerEmail,
          grievanceOfficerName: n.grievanceOfficerName,
          grievanceOfficerEmail: n.grievanceOfficerEmail,
          grievanceOfficerPhone: n.grievanceOfficerPhone || '',
        });
      }
      setRequests(Array.isArray(reqRes?.data) ? reqRes.data : []);
      setPolicies(Array.isArray(retRes?.data) ? retRes.data : []);
      setDpa(dpaRes?.data || null);
      setIncidents(Array.isArray(incRes?.data) ? incRes.data : []);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load DPDP compliance settings';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const handlePublishNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notice) return;
    setSavingNotice(true);
    setError(null);
    try {
      await privacyApi.updateNotice({
        ...noticeForm,
        dataCategories: notice.dataCategories,
        purposes: notice.purposes,
        sharingRecipients: notice.sharingRecipients,
      });
      showToast('Privacy notice published and active version updated.');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to publish privacy notice');
    } finally {
      setSavingNotice(false);
    }
  };

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingReq(true);
    setError(null);
    try {
      await privacyApi.createRequest({
        ...newReq,
        patientId: newReq.patientId.trim() || undefined,
      });
      setNewReq({
        requestType: 'ACCESS',
        requesterName: '',
        requesterContact: '',
        requesterRelation: 'SELF',
        description: '',
        patientId: '',
      });
      showToast('Data Principal request logged with 90-day DPDP Rule 14 SLA.');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create request');
    } finally {
      setCreatingReq(false);
    }
  };

  const handleResolve = async (
    id: string,
    action: 'COMPLETE' | 'ERASURE' | 'ESCALATE',
    notes: string
  ) => {
    setError(null);
    try {
      await privacyApi.resolveRequest(id, {
        identityVerified: true,
        action,
        resolutionNotes: notes,
      });
      showToast(`Request updated (${action}).`);
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to resolve request');
    }
  };

  const handleUpdateRetention = async (policy: RetentionPolicy, retentionDays: number) => {
    setError(null);
    try {
      await privacyApi.upsertRetentionPolicy({
        category: policy.category,
        purpose: policy.purpose,
        retentionDays,
        legalBasis: policy.legalBasis,
        statutoryReference: policy.statutoryReference || undefined,
        autoAnonymize: policy.autoAnonymize,
        legalHold: policy.legalHold,
      });
      showToast(`Retention policy for ${policy.category} updated.`);
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update retention policy');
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
            Privacy &amp; DPDP Act Compliance
          </h1>
          <p className="text-sm text-text-muted mt-1">
            Hospital Data Fiduciary controls under India&apos;s DPDP Act, 2023 &amp; DPDP Rules, 2025.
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

      {error && <ErrorState title="Privacy action failed" message={error} onRetry={loadAll} />}

      <div className="flex flex-wrap gap-2 border-b border-border pb-2">
        {[
          { key: 'notice', label: 'Privacy Notice & Purposes', icon: FileText },
          { key: 'requests', label: `Data Principal Rights (${requests.length})`, icon: Scale },
          { key: 'retention', label: 'Retention Schedule', icon: Clock },
          { key: 'dpa', label: `DPA & Breach Notices (${incidents.length})`, icon: AlertTriangle },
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

      {activeTab === 'notice' && notice && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-border bg-surface p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-text">Active Patient Privacy Notice</h2>
              <Badge variant="info">v{notice.version}</Badge>
            </div>
            <div>
              <form onSubmit={handlePublishNotice} className="space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-text-muted mb-1">Version</label>
                    <Input
                      value={noticeForm.version}
                      onChange={(e) => setNoticeForm({ ...noticeForm, version: e.target.value })}
                      required
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-medium text-text-muted mb-1">Notice Title</label>
                    <Input
                      value={noticeForm.title}
                      onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })}
                      required
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-muted mb-1">Plain-Language Summary</label>
                  <textarea
                    className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-text"
                    rows={3}
                    value={noticeForm.summary}
                    onChange={(e) => setNoticeForm({ ...noticeForm, summary: e.target.value })}
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-text-muted mb-1">Privacy Officer Name</label>
                    <Input
                      value={noticeForm.privacyOfficerName}
                      onChange={(e) => setNoticeForm({ ...noticeForm, privacyOfficerName: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-text-muted mb-1">Privacy Officer Email</label>
                    <Input
                      type="email"
                      value={noticeForm.privacyOfficerEmail}
                      onChange={(e) => setNoticeForm({ ...noticeForm, privacyOfficerEmail: e.target.value })}
                      required
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-text-muted mb-1">Grievance Officer Name</label>
                    <Input
                      value={noticeForm.grievanceOfficerName}
                      onChange={(e) => setNoticeForm({ ...noticeForm, grievanceOfficerName: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-text-muted mb-1">Grievance Officer Email</label>
                    <Input
                      type="email"
                      value={noticeForm.grievanceOfficerEmail}
                      onChange={(e) => setNoticeForm({ ...noticeForm, grievanceOfficerEmail: e.target.value })}
                      required
                    />
                  </div>
                </div>
                <Button type="submit" disabled={savingNotice}>
                  <Save className="w-4 h-4 mr-1.5" />
                  {savingNotice ? 'Publishing...' : 'Publish Notice Version'}
                </Button>
              </form>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-surface p-5 shadow-sm space-y-4">
            <h2 className="text-lg font-semibold text-text">Declared Processing Purposes &amp; Data Categories</h2>
            <div className="space-y-4 text-sm">
              <div>
                <h3 className="font-semibold text-text mb-2">Categories of Personal Data</h3>
                <ul className="list-disc pl-5 space-y-1 text-text-muted">
                  {notice.dataCategories.map((cat, idx) => (
                    <li key={idx}>{cat}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="font-semibold text-text mb-2">Itemized Purposes (DPDP Sec. 5 &amp; 6)</h3>
                <div className="space-y-2">
                  {notice.purposes.map((p) => (
                    <div key={p.code} className="p-2.5 rounded border border-border bg-surface-subtle">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-text">{p.name}</span>
                        <Badge variant={p.isMandatoryForCare ? 'info' : 'neutral'}>
                          {p.isMandatoryForCare ? 'Core Care / Statutory' : 'Optional Consent'}
                        </Badge>
                      </div>
                      <p className="text-xs text-text-muted mt-1">{p.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'requests' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-border bg-surface p-5 shadow-sm space-y-4">
            <h2 className="text-lg font-semibold text-text">Log Data Principal Request / Grievance (90-Day Rule 14 SLA)</h2>
            <div>
              <form onSubmit={handleCreateRequest} className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-text-muted mb-1">Request Type</label>
                  <select
                    className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-text"
                    value={newReq.requestType}
                    onChange={(e) => setNewReq({ ...newReq, requestType: e.target.value })}
                  >
                    <option value="ACCESS">Right to Access Summary (Sec. 11)</option>
                    <option value="CORRECTION">Right to Correction / Update (Sec. 12)</option>
                    <option value="ERASURE">Right to Erasure (Sec. 12)</option>
                    <option value="GRIEVANCE">Grievance Redressal (Sec. 13)</option>
                    <option value="NOMINATION">Nomination (Sec. 14)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-muted mb-1">Requester Name</label>
                  <Input
                    value={newReq.requesterName}
                    onChange={(e) => setNewReq({ ...newReq, requesterName: e.target.value })}
                    placeholder="Full name"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-muted mb-1">Contact (Phone / Email)</label>
                  <Input
                    value={newReq.requesterContact}
                    onChange={(e) => setNewReq({ ...newReq, requesterContact: e.target.value })}
                    placeholder="Phone or email"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-muted mb-1">Patient ID (Optional)</label>
                  <Input
                    value={newReq.patientId}
                    onChange={(e) => setNewReq({ ...newReq, patientId: e.target.value })}
                    placeholder="Patient UUID"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-text-muted mb-1">Request Details</label>
                  <Input
                    value={newReq.description}
                    onChange={(e) => setNewReq({ ...newReq, description: e.target.value })}
                    placeholder="Describe access, correction, erasure, or grievance details"
                    required
                  />
                </div>
                <div className="md:col-span-3">
                  <Button type="submit" disabled={creatingReq}>
                    <Plus className="w-4 h-4 mr-1.5" />
                    {creatingReq ? 'Submitting...' : 'Submit Request'}
                  </Button>
                </div>
              </form>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-surface p-5 shadow-sm space-y-4">
            <h2 className="text-lg font-semibold text-text">Submitted Requests &amp; Grievances</h2>
            <div className="space-y-3">
              {requests.length === 0 ? (
                <p className="text-sm text-text-muted">No Data Principal requests recorded yet.</p>
              ) : (
                requests.map((r) => (
                  <div key={r.id} className="p-3 rounded-lg border border-border bg-surface-subtle space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-text">{r.requestNumber}</span>
                        <Badge variant="info">{r.requestType}</Badge>
                        <Badge
                          variant={
                            r.status === 'COMPLETED'
                              ? 'stable'
                              : r.status === 'REJECTED_RETENTION'
                              ? 'warning'
                              : 'neutral'
                          }
                        >
                          {r.status}
                        </Badge>
                      </div>
                      <span className="text-xs text-text-muted">
                        SLA Due: {new Date(r.dueAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-sm text-text">
                      <strong>{r.requesterName}</strong> ({r.requesterRelation}) &mdash; {r.description}
                    </p>
                    {r.retentionHoldReason && (
                      <p className="text-xs text-warning">Retention Hold: {r.retentionHoldReason}</p>
                    )}
                    {r.status === 'SUBMITTED' && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {r.requestType === 'ERASURE' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              handleResolve(r.id, 'ERASURE', 'Evaluated against clinical statutory retention schedule.')
                            }
                          >
                            Evaluate Erasure / Retention Hold
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() =>
                              handleResolve(r.id, 'COMPLETE', 'Request fulfilled after identity verification.')
                            }
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                            Mark Completed
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleResolve(r.id, 'ESCALATE', 'Escalated to Grievance Officer.')}
                        >
                          <XCircle className="w-3.5 h-3.5 mr-1" />
                          Escalate
                        </Button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'retention' && (
        <div className="rounded-xl border border-border bg-surface p-5 shadow-sm space-y-4">
          <h2 className="text-lg font-semibold text-text">Data Retention &amp; Erasure Schedule (DPDP Sec. 8(7))</h2>
          <div className="space-y-3">
            {policies.map((p) => (
              <div
                key={p.id}
                className="p-3 rounded-lg border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-text">{p.category}</span>
                    <Badge variant="outline">{p.legalBasis}</Badge>
                    {p.autoAnonymize && <Badge variant="info">Auto-Anonymize</Badge>}
                  </div>
                  <p className="text-xs text-text-muted mt-1">{p.purpose}</p>
                  {p.statutoryReference && (
                    <p className="text-xs text-text-muted">Basis: {p.statutoryReference}</p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sm font-medium text-text">{p.retentionDays} days</span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleUpdateRetention(p, p.retentionDays)}
                  >
                    Verify
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'dpa' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-border bg-surface p-5 shadow-sm space-y-4">
            <h2 className="text-lg font-semibold text-text">Data Processing Agreement (Hospital &harr; Atriowings)</h2>
            <div className="text-sm space-y-2">
              {dpa ? (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-text-muted">Status</span>
                    <Badge variant={dpa.status === 'ACTIVE' ? 'stable' : 'warning'}>{dpa.status}</Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-text-muted">Data Fiduciary</span>
                    <span className="font-medium text-text">{dpa.fiduciaryName}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-text-muted">Data Processor</span>
                    <span className="font-medium text-text">{dpa.processorName}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-text-muted">DPA Version</span>
                    <span className="font-mono text-text">{dpa.version}</span>
                  </div>
                </>
              ) : (
                <p className="text-text-muted">
                  No executed DPA record found yet. Atriowings Platform Admin can record or activate the customer DPA.
                </p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-surface p-5 shadow-sm space-y-4">
            <h2 className="text-lg font-semibold text-text">Security Incident &amp; Breach Notifications</h2>
            <div className="space-y-3 text-sm">
              {incidents.length === 0 ? (
                <p className="text-text-muted">No security incidents reported for this hospital.</p>
              ) : (
                incidents.map((inc) => (
                  <div key={inc.id} className="p-3 rounded border border-border space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold text-text">{inc.incidentNumber}</span>
                      <Badge variant={inc.severity === 'CRITICAL' || inc.severity === 'HIGH' ? 'critical' : 'warning'}>
                        {inc.severity}
                      </Badge>
                    </div>
                    <p className="font-medium text-text">{inc.title}</p>
                    <p className="text-xs text-text-muted">{inc.summary}</p>
                    <p className="text-xs text-text-muted">
                      DPB 72h Deadline: {new Date(inc.dpbNotificationDueAt).toLocaleString()}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
