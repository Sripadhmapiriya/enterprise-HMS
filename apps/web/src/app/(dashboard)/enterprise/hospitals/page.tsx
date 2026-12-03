'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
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
  X,
  ShieldCheck,
  FileText,
  ExternalLink,
} from 'lucide-react';
import { authApi, enterpriseApi } from '@/lib/api';
import {
  ProvisionHospitalModal,
  ProvisionedCredentialsBanner,
  PresetOption,
  ProvisionedCredentials,
} from '@/components/ProvisionHospitalModal';

interface ClientHospital {
  tenantId: string;
  tenantCode: string;
  tenantName: string;
  isActive: boolean;
  hospitalId: string | null;
  hospitalName: string;
  legalEntityName?: string | null;
  registrationNumber?: string | null;
  gstin?: string | null;
  gstNotApplicable?: boolean;
  gstNotApplicableReason?: string | null;
  pan?: string | null;
  drugLicenseNumber?: string | null;
  labRegistrationNumber?: string | null;
  nabhAccreditation?: string | null;
  establishedYear?: number | null;
  address?: string | null;
  area?: string | null;
  city: string | null;
  district?: string | null;
  state: string | null;
  postalCode?: string | null;
  officialPhone?: string | null;
  officialEmail?: string | null;
  authorizedPersonName?: string | null;
  authorizedPersonDesignation?: string | null;
  authorizedPersonMobile?: string | null;
  authorizedPersonEmail?: string | null;
  bankAccountHolder?: string | null;
  bankAccountNumber?: string | null;
  bankIfsc?: string | null;
  registrationDocKey?: string | null;
  gstDocKey?: string | null;
  verificationStatus?: 'PENDING' | 'VERIFIED' | 'REJECTED';
  verificationNote?: string | null;
  branches: { id: string; name: string; code: string; isActive: boolean }[];
  adminEmail: string | null;
  userCount: number;
  patientCount: number;
  enabledModules: string[];
}

function ClientHospitalsContent() {
  const searchParams = useSearchParams();
  const [hospitals, setHospitals] = useState<ClientHospital[]>([]);
  const [presets, setPresets] = useState<PresetOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isPlatformTenant, setIsPlatformTenant] = useState<boolean | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [createdInfo, setCreatedInfo] = useState<ProvisionedCredentials | null>(null);

  // Vendor verification modal
  const [reviewHospital, setReviewHospital] = useState<ClientHospital | null>(null);
  const [verifyNote, setVerifyNote] = useState('');
  const [verifying, setVerifying] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const meRes = await authApi.getMe().catch(() => null);
      const isPlatform = meRes?.data?.isPlatformTenant === true;
      setIsPlatformTenant(isPlatform);
      if (!isPlatform) return;

      const [hospRes, modRes] = await Promise.all([
        enterpriseApi.getClientHospitals(),
        enterpriseApi.getModules(),
      ]);
      setHospitals(hospRes.data || []);
      setPresets(modRes.data?.presets || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load client hospitals');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (isPlatformTenant && searchParams.get('provision') === '1') {
      setModalOpen(true);
    }
  }, [isPlatformTenant, searchParams]);

  const handleOpenDoc = async (fileKey: string) => {
    try {
      const url = await enterpriseApi.fetchLegalDocObjectUrl(fileKey);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err: any) {
      setError(err.message || 'Could not open document');
    }
  };

  const handleVerify = async (status: 'VERIFIED' | 'REJECTED') => {
    if (!reviewHospital?.hospitalId) return;
    if (status === 'REJECTED' && verifyNote.trim().length < 3) {
      setError('Please enter a rejection reason (at least 3 characters).');
      return;
    }
    try {
      setVerifying(true);
      await enterpriseApi.verifyClientHospital(reviewHospital.hospitalId, {
        status,
        note: verifyNote.trim() || undefined,
      });
      setReviewHospital(null);
      setVerifyNote('');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Verification update failed');
    } finally {
      setVerifying(false);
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
          <h1 className="text-2xl font-bold tracking-tight text-text">Client Hospitals</h1>
          <p className="text-sm text-text-muted">
            Provision isolated hospital tenants with verified legal registrations and edition presets.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button variant="primary" size="sm" onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Create Hospital
          </Button>
        </div>
      </div>

      <ProvisionedCredentialsBanner
        createdInfo={createdInfo}
        onClose={() => setCreatedInfo(null)}
      />

      {error && (
        <ErrorState title="Client Hospitals Error" message={error} onRetry={loadData} />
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
              className="rounded-xl border border-border bg-surface p-5 space-y-4 shadow-sm flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="h-9 w-9 rounded-lg bg-brand/10 flex items-center justify-center shrink-0">
                      <Building2 className="h-5 w-5 text-brand" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-text truncate">{h.hospitalName}</h3>
                      <div className="text-xs font-mono text-text-muted truncate">
                        {h.tenantCode}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <Badge
                      variant={
                        h.verificationStatus === 'VERIFIED'
                          ? 'stable'
                          : h.verificationStatus === 'REJECTED'
                          ? 'critical'
                          : 'warning'
                      }
                    >
                      {h.verificationStatus || 'PENDING'}
                    </Badge>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs text-text-muted">
                  <div className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {[h.city, h.state, h.postalCode].filter(Boolean).join(', ') || 'Location not set'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <GitBranch className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {h.branches.length > 0 ? h.branches.map((b) => b.name).join(', ') : 'No branches'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <UserCheck className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{h.adminEmail || 'No admin email'}</span>
                  </div>
                  {h.registrationNumber && (
                    <div className="flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate font-mono">Reg: {h.registrationNumber}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-2 pt-3 border-t border-border">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-surface-subtle py-1.5 px-2">
                    <div className="text-xs text-text-muted flex items-center justify-center gap-1">
                      <Users className="h-3 w-3" /> Users
                    </div>
                    <div className="font-semibold text-sm text-text">{h.userCount}</div>
                  </div>
                  <div className="rounded-lg bg-surface-subtle py-1.5 px-2">
                    <div className="text-xs text-text-muted">Patients</div>
                    <div className="font-semibold text-sm text-text">{h.patientCount}</div>
                  </div>
                  <div className="rounded-lg bg-surface-subtle py-1.5 px-2">
                    <div className="text-xs text-text-muted flex items-center justify-center gap-1">
                      <Layers className="h-3 w-3" /> Modules
                    </div>
                    <div className="font-semibold text-sm text-text">{h.enabledModules.length}</div>
                  </div>
                </div>
                {h.hospitalId && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => {
                      setReviewHospital(h);
                      setVerifyNote(h.verificationNote || '');
                    }}
                  >
                    <ShieldCheck className="h-3.5 w-3.5 mr-1.5" />
                    Review Legal &amp; Verify
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ProvisionHospitalModal
        isOpen={modalOpen}
        presets={presets}
        onClose={() => setModalOpen(false)}
        onProvisioned={async (creds) => {
          setCreatedInfo(creds);
          await loadData();
        }}
      />

      {/* VENDOR VERIFICATION REVIEW MODAL */}
      {reviewHospital && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-xl rounded-xl border border-border bg-surface p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-text">
                  {reviewHospital.hospitalName} — Legal Verification
                </h2>
                <p className="text-xs text-text-muted">
                  Current status: <strong>{reviewHospital.verificationStatus || 'PENDING'}</strong>
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setReviewHospital(null)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-surface-subtle rounded-lg p-4">
              <div><span className="text-text-muted">Legal Entity:</span> <div className="font-medium text-text">{reviewHospital.legalEntityName || '—'}</div></div>
              <div><span className="text-text-muted">Reg. Number:</span> <div className="font-mono font-medium text-text">{reviewHospital.registrationNumber || '—'}</div></div>
              <div><span className="text-text-muted">PAN:</span> <div className="font-mono font-medium text-text">{reviewHospital.pan || '—'}</div></div>
              <div>
                <span className="text-text-muted">GSTIN:</span>{' '}
                <div className="font-mono font-medium text-text">
                  {reviewHospital.gstNotApplicable ? `Exempt (${reviewHospital.gstNotApplicableReason})` : reviewHospital.gstin || '—'}
                </div>
              </div>
              <div><span className="text-text-muted">Drug License:</span> <div className="font-medium text-text">{reviewHospital.drugLicenseNumber || '—'}</div></div>
              <div><span className="text-text-muted">Lab Reg.:</span> <div className="font-medium text-text">{reviewHospital.labRegistrationNumber || '—'}</div></div>
              <div className="sm:col-span-2">
                <span className="text-text-muted">Address:</span>{' '}
                <div className="font-medium text-text">
                  {[reviewHospital.address, reviewHospital.area, reviewHospital.city, reviewHospital.district, reviewHospital.state, reviewHospital.postalCode]
                    .filter(Boolean)
                    .join(', ') || '—'}
                </div>
              </div>
              <div>
                <span className="text-text-muted">Authorized Person:</span>{' '}
                <div className="font-medium text-text">
                  {reviewHospital.authorizedPersonName || '—'} ({reviewHospital.authorizedPersonMobile || '—'})
                </div>
              </div>
              <div>
                <span className="text-text-muted">Bank:</span>{' '}
                <div className="font-medium text-text">
                  {reviewHospital.bankAccountNumber ? `${reviewHospital.bankAccountHolder} · ${reviewHospital.bankIfsc}` : 'Not provided'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {reviewHospital.registrationDocKey && (
                <Button variant="outline" size="sm" onClick={() => handleOpenDoc(reviewHospital.registrationDocKey!)}>
                  <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                  View Registration Certificate
                </Button>
              )}
              {reviewHospital.gstDocKey && (
                <Button variant="outline" size="sm" onClick={() => handleOpenDoc(reviewHospital.gstDocKey!)}>
                  <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                  View GST Certificate
                </Button>
              )}
            </div>

            <div>
              <label className="text-xs font-medium text-text">Verification Note (required for rejection)</label>
              <textarea
                rows={2}
                value={verifyNote}
                onChange={(e) => setVerifyNote(e.target.value)}
                placeholder="Notes on document check..."
                className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button variant="destructive" size="sm" disabled={verifying} onClick={() => handleVerify('REJECTED')}>
                Reject
              </Button>
              <Button variant="primary" size="sm" disabled={verifying} onClick={() => handleVerify('VERIFIED')}>
                Mark VERIFIED
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ClientHospitalsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-text-muted">Loading client hospitals...</div>}>
      <ClientHospitalsContent />
    </Suspense>
  );
}
