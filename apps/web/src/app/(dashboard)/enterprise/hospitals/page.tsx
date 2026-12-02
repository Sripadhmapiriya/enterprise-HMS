'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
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
  ShieldCheck,
  FileText,
  Upload,
  ExternalLink,
} from 'lucide-react';
import { authApi, enterpriseApi } from '@/lib/api';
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
  validateEstablishedYear,
  restrictDigits,
  restrictPersonName,
  restrictAlphanumericUpper,
  focusFirstInvalidField,
} from '@/lib/validation';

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

function FieldError({ msg }: { msg?: string | null }) {
  if (!msg) return null;
  return <p className="text-xs text-critical mt-1">{msg}</p>;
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
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  // Hospital & Edition
  const [hospitalName, setHospitalName] = useState('');
  const [legalEntityName, setLegalEntityName] = useState('');
  const [branchName, setBranchName] = useState('Main Branch');
  const [presetId, setPresetId] = useState('hospital-standard');

  // Legal & Official Registrations
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [gstNotApplicable, setGstNotApplicable] = useState(false);
  const [gstNotApplicableReason, setGstNotApplicableReason] = useState('');
  const [gstin, setGstin] = useState('');
  const [pan, setPan] = useState('');
  const [drugLicenseNumber, setDrugLicenseNumber] = useState('');
  const [labRegistrationNumber, setLabRegistrationNumber] = useState('');
  const [nabhAccreditation, setNabhAccreditation] = useState('');
  const [establishedYear, setEstablishedYear] = useState('');

  // Address & Official Contact
  const [address, setAddress] = useState('');
  const [area, setArea] = useState('');
  const [city, setCity] = useState('');
  const [district, setDistrict] = useState('');
  const [state, setState] = useState('Tamil Nadu');
  const [postalCode, setPostalCode] = useState('');
  const [officialPhone, setOfficialPhone] = useState('');
  const [officialEmail, setOfficialEmail] = useState('');

  // Authorized Person
  const [authorizedPersonName, setAuthorizedPersonName] = useState('');
  const [authorizedPersonDesignation, setAuthorizedPersonDesignation] = useState('');
  const [authorizedPersonMobile, setAuthorizedPersonMobile] = useState('');
  const [authorizedPersonEmail, setAuthorizedPersonEmail] = useState('');

  // Bank Details (optional unless any entered)
  const [bankAccountHolder, setBankAccountHolder] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');

  // Document Uploads
  const [registrationDocKey, setRegistrationDocKey] = useState<string | null>(null);
  const [registrationDocName, setRegistrationDocName] = useState<string | null>(null);
  const [gstDocKey, setGstDocKey] = useState<string | null>(null);
  const [gstDocName, setGstDocName] = useState<string | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState<'reg' | 'gst' | null>(null);

  // Admin Account
  const [adminFirstName, setAdminFirstName] = useState('');
  const [adminLastName, setAdminLastName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const [createdInfo, setCreatedInfo] = useState<ProvisionedCredentials | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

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

  const selectedPreset = useMemo(
    () => presets.find((p) => p.id === presetId),
    [presets, presetId]
  );
  const requiresDrugLicense = useMemo(() => {
    const mods = selectedPreset?.modules || [];
    return mods.includes('pharmacy') || presetId === 'full-enterprise' || presetId === 'hospital-standard' || presetId === 'pharmacy-er';
  }, [selectedPreset, presetId]);
  const requiresLabReg = useMemo(() => {
    const mods = selectedPreset?.modules || [];
    return mods.includes('laboratory') || presetId === 'full-enterprise' || presetId === 'hospital-standard' || presetId === 'diagnostic-centre';
  }, [selectedPreset, presetId]);

  const fieldErrors = useMemo(() => {
    const errs: Record<string, string | null> = {};
    errs.hospitalName = validateOrgName(hospitalName, 'Hospital name');
    errs.legalEntityName = validateOrgName(legalEntityName, 'Legal entity name');
    errs.registrationNumber = validateFreeText(registrationNumber, {
      min: 2,
      max: 80,
      required: true,
      label: 'Registration number',
    });
    if (gstNotApplicable) {
      errs.gstNotApplicableReason = validateFreeText(gstNotApplicableReason, {
        min: 5,
        max: 200,
        required: true,
        label: 'GST exemption reason',
      });
    } else {
      errs.gstin = validateGstin(gstin, true);
    }
    errs.pan = validatePan(pan, true);
    if (requiresDrugLicense) {
      errs.drugLicenseNumber = validateFreeText(drugLicenseNumber, {
        min: 3,
        max: 80,
        required: true,
        label: 'Drug license number',
      });
    }
    if (requiresLabReg) {
      errs.labRegistrationNumber = validateFreeText(labRegistrationNumber, {
        min: 3,
        max: 80,
        required: true,
        label: 'Lab registration number',
      });
    }
    errs.establishedYear = validateEstablishedYear(establishedYear, false);
    errs.address = validateFreeText(address, { min: 10, max: 300, required: true, label: 'Street address' });
    errs.area = validateFreeText(area, { min: 2, max: 120, required: true, label: 'Area / locality' });
    errs.city = validateFreeText(city, { min: 2, max: 80, required: true, label: 'City' });
    errs.district = validateFreeText(district, { min: 2, max: 80, required: true, label: 'District' });
    errs.state = validateFreeText(state, { min: 2, max: 80, required: true, label: 'State' });
    errs.postalCode = validatePinCode(postalCode, true);
    errs.officialPhone = validateIndianMobile(officialPhone, 'Official phone');
    errs.officialEmail = validateEmail(officialEmail, true, 'Official email');
    errs.authorizedPersonName = validatePersonName(authorizedPersonName, 'Authorized person name');
    errs.authorizedPersonDesignation = validateFreeText(authorizedPersonDesignation, {
      min: 2,
      max: 80,
      required: true,
      label: 'Designation',
    });
    errs.authorizedPersonMobile = validateIndianMobile(authorizedPersonMobile, 'Authorized person mobile');
    errs.authorizedPersonEmail = validateEmail(authorizedPersonEmail, true, 'Authorized person email');

    const hasAnyBank = Boolean(bankAccountHolder || bankAccountNumber || bankIfsc);
    if (hasAnyBank) {
      errs.bankAccountHolder = validatePersonName(bankAccountHolder, 'Account holder name');
      errs.bankAccountNumber = validateBankAccount(bankAccountNumber, true);
      errs.bankIfsc = validateIfsc(bankIfsc, true);
    }

    errs.adminFirstName = validatePersonName(adminFirstName, 'Admin first name');
    errs.adminLastName = validatePersonName(adminLastName, 'Admin last name');
    errs.adminEmail = validateEmail(adminEmail, true, 'Admin email');
    errs.adminPassword =
      !adminPassword || adminPassword.length < 6 ? 'Password must be at least 6 characters' : null;
    return errs;
  }, [
    hospitalName, legalEntityName, registrationNumber, gstNotApplicable, gstNotApplicableReason,
    gstin, pan, requiresDrugLicense, drugLicenseNumber, requiresLabReg, labRegistrationNumber,
    establishedYear, address, area, city, district, state, postalCode, officialPhone, officialEmail,
    authorizedPersonName, authorizedPersonDesignation, authorizedPersonMobile, authorizedPersonEmail,
    bankAccountHolder, bankAccountNumber, bankIfsc, adminFirstName, adminLastName, adminEmail, adminPassword,
  ]);

  const isFormValid = useMemo(
    () => Object.values(fieldErrors).every((e) => !e),
    [fieldErrors]
  );

  const markTouched = (field: string) =>
    setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));

  const showErr = (field: string) => (touched[field] ? fieldErrors[field] : null);

  const handleCopy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      setTimeout(() => setCopiedField((prev) => (prev === label ? null : prev)), 2000);
    } catch {}
  };

  const resetForm = () => {
    setHospitalName('');
    setLegalEntityName('');
    setBranchName('Main Branch');
    setPresetId('hospital-standard');
    setRegistrationNumber('');
    setGstNotApplicable(false);
    setGstNotApplicableReason('');
    setGstin('');
    setPan('');
    setDrugLicenseNumber('');
    setLabRegistrationNumber('');
    setNabhAccreditation('');
    setEstablishedYear('');
    setAddress('');
    setArea('');
    setCity('');
    setDistrict('');
    setState('Tamil Nadu');
    setPostalCode('');
    setOfficialPhone('');
    setOfficialEmail('');
    setAuthorizedPersonName('');
    setAuthorizedPersonDesignation('');
    setAuthorizedPersonMobile('');
    setAuthorizedPersonEmail('');
    setBankAccountHolder('');
    setBankAccountNumber('');
    setBankIfsc('');
    setRegistrationDocKey(null);
    setRegistrationDocName(null);
    setGstDocKey(null);
    setGstDocName(null);
    setAdminFirstName('');
    setAdminLastName('');
    setAdminEmail('');
    setAdminPassword('');
    setTouched({});
    setFormError(null);
  };

  const handleDocUpload = async (kind: 'reg' | 'gst', file?: File | null) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setFormError('Document must be 10 MB or smaller (PDF, JPG, or PNG).');
      return;
    }
    try {
      setUploadingDoc(kind);
      setFormError(null);
      const res = await enterpriseApi.uploadLegalDoc(file);
      if (kind === 'reg') {
        setRegistrationDocKey(res.data.fileKey);
        setRegistrationDocName(res.data.fileName);
      } else {
        setGstDocKey(res.data.fileKey);
        setGstDocName(res.data.fileName);
      }
    } catch (err: any) {
      setFormError(err.message || 'Document upload failed');
    } finally {
      setUploadingDoc(null);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const allTouched: Record<string, boolean> = {};
    Object.keys(fieldErrors).forEach((k) => {
      allTouched[k] = true;
    });
    setTouched(allTouched);

    if (!isFormValid) {
      focusFirstInvalidField(fieldErrors);
      setFormError('Please fix the highlighted mandatory fields before submitting.');
      return;
    }

    try {
      setSaving(true);
      const res = await enterpriseApi.createClientHospital({
        hospitalName: hospitalName.trim(),
        legalEntityName: legalEntityName.trim(),
        registrationNumber: registrationNumber.trim(),
        gstNotApplicable,
        gstNotApplicableReason: gstNotApplicable ? gstNotApplicableReason.trim() : undefined,
        gstin: gstNotApplicable ? undefined : gstin.trim().toUpperCase(),
        pan: pan.trim().toUpperCase(),
        drugLicenseNumber: drugLicenseNumber.trim() || undefined,
        labRegistrationNumber: labRegistrationNumber.trim() || undefined,
        nabhAccreditation: nabhAccreditation.trim() || undefined,
        establishedYear: establishedYear ? Number(establishedYear) : undefined,
        address: address.trim(),
        area: area.trim(),
        city: city.trim(),
        district: district.trim(),
        state: state.trim(),
        postalCode: postalCode.trim(),
        officialPhone: officialPhone.trim(),
        officialEmail: officialEmail.trim().toLowerCase(),
        authorizedPersonName: authorizedPersonName.trim(),
        authorizedPersonDesignation: authorizedPersonDesignation.trim(),
        authorizedPersonMobile: authorizedPersonMobile.trim(),
        authorizedPersonEmail: authorizedPersonEmail.trim().toLowerCase(),
        bankAccountHolder: bankAccountHolder.trim() || undefined,
        bankAccountNumber: bankAccountNumber.trim() || undefined,
        bankIfsc: bankIfsc.trim().toUpperCase() || undefined,
        registrationDocKey,
        gstDocKey,
        branchName: branchName.trim() || 'Main Branch',
        presetId,
        adminFirstName: adminFirstName.trim(),
        adminLastName: adminLastName.trim(),
        adminEmail: adminEmail.trim().toLowerCase(),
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
      const detailMsg = Array.isArray(err?.details) && err.details.length > 0
        ? err.details.map((d: any) => `${d.field ? `${d.field}: ` : ''}${d.message}`).join(' · ')
        : null;
      setFormError(detailMsg || err.message || 'Failed to create client hospital');
    } finally {
      setSaving(false);
    }
  };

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
          <h1 className="text-2xl font-bold tracking-tight">Client Hospitals</h1>
          <p className="text-sm text-muted-foreground">
            Provision isolated hospital tenants with verified legal registrations and edition presets.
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
                <Button variant="outline" size="sm" onClick={() => handleCopy(item.key, item.value)}>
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

                <div className="space-y-1.5 text-xs text-muted-foreground">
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

              <div className="space-y-2 pt-3 border-t">
                <div className="grid grid-cols-3 gap-2 text-center">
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
                    Review Legal & Verify
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* CREATE CLIENT HOSPITAL MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl rounded-xl border bg-background p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">Create Client Hospital (Legal & Onboarding)</h2>
              <Button variant="ghost" size="sm" onClick={() => setModalOpen(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            {formError && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {formError}
              </div>
            )}

            <form onSubmit={handleCreate} noValidate className="space-y-5">
              {/* 1. Facility & Edition */}
              <div className="space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  1. Facility & Edition
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm font-medium">Hospital / Clinic Name *</label>
                    <input
                      data-field="hospitalName"
                      type="text"
                      value={hospitalName}
                      onChange={(e) => setHospitalName(restrictPersonName(e.target.value))}
                      onBlur={() => markTouched('hospitalName')}
                      placeholder="e.g. Apollo City Care"
                      className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                    <FieldError msg={showErr('hospitalName')} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Registered Legal Entity Name *</label>
                    <input
                      data-field="legalEntityName"
                      type="text"
                      value={legalEntityName}
                      onChange={(e) => setLegalEntityName(restrictPersonName(e.target.value))}
                      onBlur={() => markTouched('legalEntityName')}
                      placeholder="e.g. Apollo Care Healthcare Pvt. Ltd."
                      className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                    <FieldError msg={showErr('legalEntityName')} />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm font-medium">Main Branch Name</label>
                    <input
                      type="text"
                      value={branchName}
                      onChange={(e) => setBranchName(e.target.value)}
                      className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Edition Preset *</label>
                    <select
                      value={presetId}
                      onChange={(e) => setPresetId(e.target.value)}
                      className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm"
                    >
                      {presets.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* 2. Legal & Regulatory Registrations */}
              <div className="border-t pt-4 space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  2. Official Registrations & Tax IDs
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm font-medium">Clinical Establishment Reg. No. *</label>
                    <input
                      data-field="registrationNumber"
                      type="text"
                      value={registrationNumber}
                      onChange={(e) => setRegistrationNumber(e.target.value)}
                      onBlur={() => markTouched('registrationNumber')}
                      placeholder="e.g. TN/CHE/CEA/2026/00123"
                      className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                    <FieldError msg={showErr('registrationNumber')} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">PAN (10 chars) *</label>
                    <input
                      data-field="pan"
                      type="text"
                      maxLength={10}
                      value={pan}
                      onChange={(e) => setPan(restrictAlphanumericUpper(e.target.value, 10))}
                      onBlur={() => markTouched('pan')}
                      placeholder="AABCU9603R"
                      className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm font-mono uppercase"
                    />
                    <FieldError msg={showErr('pan')} />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={gstNotApplicable}
                      onChange={(e) => setGstNotApplicable(e.target.checked)}
                    />
                    GST not applicable (exempt / below threshold)
                  </label>
                  {gstNotApplicable ? (
                    <div>
                      <label className="text-sm font-medium">GST Exemption Reason *</label>
                      <input
                        data-field="gstNotApplicableReason"
                        type="text"
                        value={gstNotApplicableReason}
                        onChange={(e) => setGstNotApplicableReason(e.target.value)}
                        onBlur={() => markTouched('gstNotApplicableReason')}
                        placeholder="e.g. Healthcare services exempt under GST"
                        className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm"
                      />
                      <FieldError msg={showErr('gstNotApplicableReason')} />
                    </div>
                  ) : (
                    <div>
                      <label className="text-sm font-medium">GSTIN (15 chars) *</label>
                      <input
                        data-field="gstin"
                        type="text"
                        maxLength={15}
                        value={gstin}
                        onChange={(e) => setGstin(restrictAlphanumericUpper(e.target.value, 15))}
                        onBlur={() => markTouched('gstin')}
                        placeholder="33AABCU9603R1ZM"
                        className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm font-mono uppercase"
                      />
                      <FieldError msg={showErr('gstin')} />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm font-medium">
                      Drug License Number {requiresDrugLicense ? '*' : '(Optional)'}
                    </label>
                    <input
                      data-field="drugLicenseNumber"
                      type="text"
                      value={drugLicenseNumber}
                      onChange={(e) => setDrugLicenseNumber(e.target.value)}
                      onBlur={() => markTouched('drugLicenseNumber')}
                      placeholder="DL-TN-20B-12345"
                      className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                    <FieldError msg={showErr('drugLicenseNumber')} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">
                      Lab Registration Number {requiresLabReg ? '*' : '(Optional)'}
                    </label>
                    <input
                      data-field="labRegistrationNumber"
                      type="text"
                      value={labRegistrationNumber}
                      onChange={(e) => setLabRegistrationNumber(e.target.value)}
                      onBlur={() => markTouched('labRegistrationNumber')}
                      placeholder="NABL / State Lab Reg No."
                      className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                    <FieldError msg={showErr('labRegistrationNumber')} />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm font-medium">NABH Accreditation (Optional)</label>
                    <input
                      type="text"
                      value={nabhAccreditation}
                      onChange={(e) => setNabhAccreditation(e.target.value)}
                      placeholder="NABH-H-2025-..."
                      className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Established Year (Optional)</label>
                    <input
                      data-field="establishedYear"
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={establishedYear}
                      onChange={(e) => setEstablishedYear(restrictDigits(e.target.value, 4))}
                      onBlur={() => markTouched('establishedYear')}
                      placeholder="e.g. 2015"
                      className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                    <FieldError msg={showErr('establishedYear')} />
                  </div>
                </div>
              </div>

              {/* 3. Address & Official Contact */}
              <div className="border-t pt-4 space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  3. Registered Address & Official Contact
                </div>
                <div>
                  <label className="text-sm font-medium">Street / Door Address *</label>
                  <input
                    data-field="address"
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    onBlur={() => markTouched('address')}
                    placeholder="No. 14, Cathedral Road, Gopalapuram"
                    className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm"
                  />
                  <FieldError msg={showErr('address')} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-sm font-medium">Area / Locality *</label>
                    <input
                      data-field="area"
                      type="text"
                      value={area}
                      onChange={(e) => setArea(e.target.value)}
                      onBlur={() => markTouched('area')}
                      placeholder="Gopalapuram"
                      className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                    <FieldError msg={showErr('area')} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">City *</label>
                    <input
                      data-field="city"
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      onBlur={() => markTouched('city')}
                      placeholder="Chennai"
                      className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                    <FieldError msg={showErr('city')} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">District *</label>
                    <input
                      data-field="district"
                      type="text"
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      onBlur={() => markTouched('district')}
                      placeholder="Chennai"
                      className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                    <FieldError msg={showErr('district')} />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-sm font-medium">State *</label>
                    <input
                      data-field="state"
                      type="text"
                      value={state}
                      onChange={(e) => setState(e.target.value)}
                      onBlur={() => markTouched('state')}
                      className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                    <FieldError msg={showErr('state')} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">PIN Code (6 digits) *</label>
                    <input
                      data-field="postalCode"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={postalCode}
                      onChange={(e) => setPostalCode(restrictDigits(e.target.value, 6))}
                      onBlur={() => markTouched('postalCode')}
                      placeholder="600086"
                      className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm font-mono"
                    />
                    <FieldError msg={showErr('postalCode')} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Official Phone (10 digits) *</label>
                    <input
                      data-field="officialPhone"
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={officialPhone}
                      onChange={(e) => setOfficialPhone(restrictDigits(e.target.value, 10))}
                      onBlur={() => markTouched('officialPhone')}
                      placeholder="9876543210"
                      className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm font-mono"
                    />
                    <FieldError msg={showErr('officialPhone')} />
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium">Official Email *</label>
                  <input
                    data-field="officialEmail"
                    type="email"
                    value={officialEmail}
                    onChange={(e) => setOfficialEmail(e.target.value)}
                    onBlur={() => markTouched('officialEmail')}
                    placeholder="contact@hospital.org"
                    className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm"
                  />
                  <FieldError msg={showErr('officialEmail')} />
                </div>
              </div>

              {/* 4. Authorized Person */}
              <div className="border-t pt-4 space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  4. Authorized Signatory / Director
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm font-medium">Full Name *</label>
                    <input
                      data-field="authorizedPersonName"
                      type="text"
                      value={authorizedPersonName}
                      onChange={(e) => setAuthorizedPersonName(restrictPersonName(e.target.value))}
                      onBlur={() => markTouched('authorizedPersonName')}
                      className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                    <FieldError msg={showErr('authorizedPersonName')} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Designation *</label>
                    <input
                      data-field="authorizedPersonDesignation"
                      type="text"
                      value={authorizedPersonDesignation}
                      onChange={(e) => setAuthorizedPersonDesignation(e.target.value)}
                      onBlur={() => markTouched('authorizedPersonDesignation')}
                      placeholder="Medical Director"
                      className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                    <FieldError msg={showErr('authorizedPersonDesignation')} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Mobile (10 digits) *</label>
                    <input
                      data-field="authorizedPersonMobile"
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={authorizedPersonMobile}
                      onChange={(e) => setAuthorizedPersonMobile(restrictDigits(e.target.value, 10))}
                      onBlur={() => markTouched('authorizedPersonMobile')}
                      placeholder="9876543210"
                      className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm font-mono"
                    />
                    <FieldError msg={showErr('authorizedPersonMobile')} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Email *</label>
                    <input
                      data-field="authorizedPersonEmail"
                      type="email"
                      value={authorizedPersonEmail}
                      onChange={(e) => setAuthorizedPersonEmail(e.target.value)}
                      onBlur={() => markTouched('authorizedPersonEmail')}
                      placeholder="director@hospital.org"
                      className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                    <FieldError msg={showErr('authorizedPersonEmail')} />
                  </div>
                </div>
              </div>

              {/* 5. Bank Details (Optional) & Document Uploads */}
              <div className="border-t pt-4 space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  5. Settlement Bank Details (Optional — all 3 required if any entered) & Documents
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-sm font-medium">Account Holder Name</label>
                    <input
                      data-field="bankAccountHolder"
                      type="text"
                      value={bankAccountHolder}
                      onChange={(e) => setBankAccountHolder(restrictPersonName(e.target.value))}
                      onBlur={() => markTouched('bankAccountHolder')}
                      className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                    <FieldError msg={showErr('bankAccountHolder')} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Account Number</label>
                    <input
                      data-field="bankAccountNumber"
                      type="text"
                      inputMode="numeric"
                      maxLength={18}
                      value={bankAccountNumber}
                      onChange={(e) => setBankAccountNumber(restrictDigits(e.target.value, 18))}
                      onBlur={() => markTouched('bankAccountNumber')}
                      className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm font-mono"
                    />
                    <FieldError msg={showErr('bankAccountNumber')} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">IFSC Code</label>
                    <input
                      data-field="bankIfsc"
                      type="text"
                      maxLength={11}
                      value={bankIfsc}
                      onChange={(e) => setBankIfsc(restrictAlphanumericUpper(e.target.value, 11))}
                      onBlur={() => markTouched('bankIfsc')}
                      placeholder="SBIN0001234"
                      className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm font-mono uppercase"
                    />
                    <FieldError msg={showErr('bankIfsc')} />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <label className="flex items-center justify-between gap-2 rounded-lg border border-dashed p-3 text-xs cursor-pointer hover:bg-muted/40">
                    <span className="flex items-center gap-2 truncate">
                      <Upload className="h-4 w-4 shrink-0" />
                      {uploadingDoc === 'reg'
                        ? 'Uploading...'
                        : registrationDocName || 'Upload Registration Certificate (PDF/JPG/PNG)'}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      className="hidden"
                      onChange={(e) => handleDocUpload('reg', e.target.files?.[0])}
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2 rounded-lg border border-dashed p-3 text-xs cursor-pointer hover:bg-muted/40">
                    <span className="flex items-center gap-2 truncate">
                      <Upload className="h-4 w-4 shrink-0" />
                      {uploadingDoc === 'gst'
                        ? 'Uploading...'
                        : gstDocName || 'Upload GST Certificate (PDF/JPG/PNG)'}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      className="hidden"
                      onChange={(e) => handleDocUpload('gst', e.target.files?.[0])}
                    />
                  </label>
                </div>
              </div>

              {/* 6. Hospital Admin Account */}
              <div className="border-t pt-4 space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  6. Hospital Admin Account
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm font-medium">First Name *</label>
                    <input
                      data-field="adminFirstName"
                      type="text"
                      value={adminFirstName}
                      onChange={(e) => setAdminFirstName(restrictPersonName(e.target.value))}
                      onBlur={() => markTouched('adminFirstName')}
                      className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                    <FieldError msg={showErr('adminFirstName')} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Last Name *</label>
                    <input
                      data-field="adminLastName"
                      type="text"
                      value={adminLastName}
                      onChange={(e) => setAdminLastName(restrictPersonName(e.target.value))}
                      onBlur={() => markTouched('adminLastName')}
                      className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                    <FieldError msg={showErr('adminLastName')} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Admin Email *</label>
                    <input
                      data-field="adminEmail"
                      type="email"
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      onBlur={() => markTouched('adminEmail')}
                      placeholder="admin@hospital.org"
                      className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                    <FieldError msg={showErr('adminEmail')} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Admin Password *</label>
                    <input
                      data-field="adminPassword"
                      type="password"
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      onBlur={() => markTouched('adminPassword')}
                      placeholder="Min 6 characters"
                      className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                    <FieldError msg={showErr('adminPassword')} />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)} disabled={saving}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={saving || !isFormValid}>
                  {saving ? 'Provisioning...' : 'Create Hospital'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VENDOR VERIFICATION REVIEW MODAL */}
      {reviewHospital && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-xl rounded-xl border bg-background p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold">{reviewHospital.hospitalName} — Legal Verification</h2>
                <p className="text-xs text-muted-foreground">
                  Current status: <strong>{reviewHospital.verificationStatus || 'PENDING'}</strong>
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setReviewHospital(null)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-muted/30 rounded-lg p-4">
              <div><span className="text-muted-foreground">Legal Entity:</span> <div className="font-medium">{reviewHospital.legalEntityName || '—'}</div></div>
              <div><span className="text-muted-foreground">Reg. Number:</span> <div className="font-mono font-medium">{reviewHospital.registrationNumber || '—'}</div></div>
              <div><span className="text-muted-foreground">PAN:</span> <div className="font-mono font-medium">{reviewHospital.pan || '—'}</div></div>
              <div>
                <span className="text-muted-foreground">GSTIN:</span>{' '}
                <div className="font-mono font-medium">
                  {reviewHospital.gstNotApplicable ? `Exempt (${reviewHospital.gstNotApplicableReason})` : reviewHospital.gstin || '—'}
                </div>
              </div>
              <div><span className="text-muted-foreground">Drug License:</span> <div className="font-medium">{reviewHospital.drugLicenseNumber || '—'}</div></div>
              <div><span className="text-muted-foreground">Lab Reg.:</span> <div className="font-medium">{reviewHospital.labRegistrationNumber || '—'}</div></div>
              <div className="sm:col-span-2">
                <span className="text-muted-foreground">Address:</span>{' '}
                <div className="font-medium">
                  {[reviewHospital.address, reviewHospital.area, reviewHospital.city, reviewHospital.district, reviewHospital.state, reviewHospital.postalCode]
                    .filter(Boolean)
                    .join(', ') || '—'}
                </div>
              </div>
              <div>
                <span className="text-muted-foreground">Authorized Person:</span>{' '}
                <div className="font-medium">
                  {reviewHospital.authorizedPersonName || '—'} ({reviewHospital.authorizedPersonMobile || '—'})
                </div>
              </div>
              <div>
                <span className="text-muted-foreground">Bank:</span>{' '}
                <div className="font-medium">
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
              <label className="text-xs font-medium">Verification Note (required for rejection)</label>
              <textarea
                rows={2}
                value={verifyNote}
                onChange={(e) => setVerifyNote(e.target.value)}
                placeholder="Notes on document check..."
                className="w-full mt-1 rounded-lg border bg-background px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t">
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
