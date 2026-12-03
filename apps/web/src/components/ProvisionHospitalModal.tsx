'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Button } from '@enterprise-hms/ui';
import { X, Upload, CheckCircle2, Copy, Check } from 'lucide-react';
import { enterpriseApi } from '@/lib/api';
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

export interface PresetOption {
  id: string;
  name: string;
  description: string;
  modules: string[];
}

export interface ProvisionedCredentials {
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

export function ProvisionedCredentialsBanner({
  createdInfo,
  onClose,
}: {
  createdInfo: ProvisionedCredentials | null;
  onClose: () => void;
}) {
  const [copiedField, setCopiedField] = useState<string | null>(null);

  if (!createdInfo) return null;

  const handleCopy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      setTimeout(() => setCopiedField((prev) => (prev === label ? null : prev)), 2000);
    } catch {}
  };

  return (
    <div className="rounded-xl border border-stable-border bg-stable-bg/40 p-5 space-y-3">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-5 w-5 text-stable shrink-0" />
          <div>
            <h2 className="font-semibold text-base text-text">
              Hospital &ldquo;{createdInfo.hospitalName}&rdquo; Provisioned
            </h2>
            <p className="text-xs text-text-muted">
              Share these login details with the client hospital administrator.
            </p>
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={onClose}>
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
            className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2"
          >
            <div className="min-w-0">
              <div className="text-xs text-text-muted">{item.label}</div>
              <div className="font-mono text-sm text-text truncate">{item.value}</div>
            </div>
            <Button variant="outline" size="sm" onClick={() => handleCopy(item.key, item.value)}>
              {copiedField === item.key ? (
                <Check className="h-3.5 w-3.5 text-stable" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProvisionHospitalModal({
  isOpen,
  presets,
  onClose,
  onProvisioned,
}: {
  isOpen: boolean;
  presets: PresetOption[];
  onClose: () => void;
  onProvisioned: (credentials: ProvisionedCredentials) => void | Promise<void>;
}) {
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

  // Bank Details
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

  useEffect(() => {
    if (presets.length > 0 && !presets.some((p) => p.id === presetId)) {
      setPresetId(presets[0].id);
    }
  }, [presets, presetId]);

  const resetForm = () => {
    setHospitalName('');
    setLegalEntityName('');
    setBranchName('Main Branch');
    setPresetId(presets[0]?.id || 'hospital-standard');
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

  useEffect(() => {
    if (isOpen) {
      setFormError(null);
    }
  }, [isOpen]);

  const selectedPreset = useMemo(
    () => presets.find((p) => p.id === presetId),
    [presets, presetId]
  );
  const requiresDrugLicense = useMemo(() => {
    const mods = selectedPreset?.modules || [];
    return (
      mods.includes('pharmacy') ||
      presetId === 'full-enterprise' ||
      presetId === 'hospital-standard' ||
      presetId === 'pharmacy-er'
    );
  }, [selectedPreset, presetId]);
  const requiresLabReg = useMemo(() => {
    const mods = selectedPreset?.modules || [];
    return (
      mods.includes('laboratory') ||
      presetId === 'full-enterprise' ||
      presetId === 'hospital-standard' ||
      presetId === 'diagnostic-centre'
    );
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
    hospitalName,
    legalEntityName,
    registrationNumber,
    gstNotApplicable,
    gstNotApplicableReason,
    gstin,
    pan,
    requiresDrugLicense,
    drugLicenseNumber,
    requiresLabReg,
    labRegistrationNumber,
    establishedYear,
    address,
    area,
    city,
    district,
    state,
    postalCode,
    officialPhone,
    officialEmail,
    authorizedPersonName,
    authorizedPersonDesignation,
    authorizedPersonMobile,
    authorizedPersonEmail,
    bankAccountHolder,
    bankAccountNumber,
    bankIfsc,
    adminFirstName,
    adminLastName,
    adminEmail,
    adminPassword,
  ]);

  const isFormValid = useMemo(
    () => Object.values(fieldErrors).every((e) => !e),
    [fieldErrors]
  );

  const markTouched = (field: string) =>
    setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));

  const showErr = (field: string) => (touched[field] ? fieldErrors[field] : null);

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
      const submittedPassword = adminPassword;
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
        adminPassword: submittedPassword,
      });

      const creds: ProvisionedCredentials = {
        hospitalName: res.data.hospitalName,
        tenantCode: res.data.tenantCode,
        adminEmail: res.data.adminEmail,
        adminPassword: submittedPassword,
        presetId: res.data.presetId,
      };
      resetForm();
      onClose();
      await onProvisioned(creds);
    } catch (err: any) {
      const detailMsg =
        Array.isArray(err?.details) && err.details.length > 0
          ? err.details.map((d: any) => `${d.field ? `${d.field}: ` : ''}${d.message}`).join(' · ')
          : null;
      setFormError(detailMsg || err.message || 'Failed to create client hospital');
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl rounded-xl border border-border bg-surface p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-text">
            Provision Client Hospital (Edition, Legal &amp; Admin Login)
          </h2>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              resetForm();
              onClose();
            }}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {formError && (
          <div
            role="alert"
            className="rounded-lg border border-critical-border bg-critical-bg px-3 py-2 text-sm text-critical-text"
          >
            {formError}
          </div>
        )}

        <form onSubmit={handleCreate} noValidate className="space-y-5">
          {/* 1. Facility & Edition */}
          <div className="space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-text-muted">
              1. Facility &amp; Edition
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium text-text">Hospital / Clinic Name *</label>
                <input
                  data-field="hospitalName"
                  type="text"
                  value={hospitalName}
                  onChange={(e) => setHospitalName(restrictPersonName(e.target.value))}
                  onBlur={() => markTouched('hospitalName')}
                  placeholder="e.g. Apollo City Care"
                  className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
                />
                <FieldError msg={showErr('hospitalName')} />
              </div>
              <div>
                <label className="text-sm font-medium text-text">Registered Legal Entity Name *</label>
                <input
                  data-field="legalEntityName"
                  type="text"
                  value={legalEntityName}
                  onChange={(e) => setLegalEntityName(restrictPersonName(e.target.value))}
                  onBlur={() => markTouched('legalEntityName')}
                  placeholder="e.g. Apollo Care Healthcare Pvt. Ltd."
                  className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
                />
                <FieldError msg={showErr('legalEntityName')} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium text-text">Main Branch Name</label>
                <input
                  type="text"
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
                />
              </div>
              <div>
                <label className="text-sm font-medium text-text">Edition Preset *</label>
                <select
                  value={presetId}
                  onChange={(e) => setPresetId(e.target.value)}
                  className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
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
          <div className="border-t border-border pt-4 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-text-muted">
              2. Official Registrations &amp; Tax IDs
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium text-text">Clinical Establishment Reg. No. *</label>
                <input
                  data-field="registrationNumber"
                  type="text"
                  value={registrationNumber}
                  onChange={(e) => setRegistrationNumber(e.target.value)}
                  onBlur={() => markTouched('registrationNumber')}
                  placeholder="e.g. TN/CHE/CEA/2026/00123"
                  className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
                />
                <FieldError msg={showErr('registrationNumber')} />
              </div>
              <div>
                <label className="text-sm font-medium text-text">PAN (10 chars) *</label>
                <input
                  data-field="pan"
                  type="text"
                  maxLength={10}
                  value={pan}
                  onChange={(e) => setPan(restrictAlphanumericUpper(e.target.value, 10))}
                  onBlur={() => markTouched('pan')}
                  placeholder="AABCU9603R"
                  className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-mono uppercase text-text"
                />
                <FieldError msg={showErr('pan')} />
              </div>
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm text-text">
                <input
                  type="checkbox"
                  checked={gstNotApplicable}
                  onChange={(e) => setGstNotApplicable(e.target.checked)}
                />
                GST not applicable (exempt / below threshold)
              </label>
              {gstNotApplicable ? (
                <div>
                  <label className="text-sm font-medium text-text">GST Exemption Reason *</label>
                  <input
                    data-field="gstNotApplicableReason"
                    type="text"
                    value={gstNotApplicableReason}
                    onChange={(e) => setGstNotApplicableReason(e.target.value)}
                    onBlur={() => markTouched('gstNotApplicableReason')}
                    placeholder="e.g. Healthcare services exempt under GST"
                    className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
                  />
                  <FieldError msg={showErr('gstNotApplicableReason')} />
                </div>
              ) : (
                <div>
                  <label className="text-sm font-medium text-text">GSTIN (15 chars) *</label>
                  <input
                    data-field="gstin"
                    type="text"
                    maxLength={15}
                    value={gstin}
                    onChange={(e) => setGstin(restrictAlphanumericUpper(e.target.value, 15))}
                    onBlur={() => markTouched('gstin')}
                    placeholder="33AABCU9603R1ZM"
                    className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-mono uppercase text-text"
                  />
                  <FieldError msg={showErr('gstin')} />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium text-text">
                  Drug License Number {requiresDrugLicense ? '*' : '(Optional)'}
                </label>
                <input
                  data-field="drugLicenseNumber"
                  type="text"
                  value={drugLicenseNumber}
                  onChange={(e) => setDrugLicenseNumber(e.target.value)}
                  onBlur={() => markTouched('drugLicenseNumber')}
                  placeholder="DL-TN-20B-12345"
                  className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
                />
                <FieldError msg={showErr('drugLicenseNumber')} />
              </div>
              <div>
                <label className="text-sm font-medium text-text">
                  Lab Registration Number {requiresLabReg ? '*' : '(Optional)'}
                </label>
                <input
                  data-field="labRegistrationNumber"
                  type="text"
                  value={labRegistrationNumber}
                  onChange={(e) => setLabRegistrationNumber(e.target.value)}
                  onBlur={() => markTouched('labRegistrationNumber')}
                  placeholder="NABL / State Lab Reg No."
                  className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
                />
                <FieldError msg={showErr('labRegistrationNumber')} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium text-text">NABH Accreditation (Optional)</label>
                <input
                  type="text"
                  value={nabhAccreditation}
                  onChange={(e) => setNabhAccreditation(e.target.value)}
                  placeholder="NABH-H-2025-..."
                  className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
                />
              </div>
              <div>
                <label className="text-sm font-medium text-text">Established Year (Optional)</label>
                <input
                  data-field="establishedYear"
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={establishedYear}
                  onChange={(e) => setEstablishedYear(restrictDigits(e.target.value, 4))}
                  onBlur={() => markTouched('establishedYear')}
                  placeholder="e.g. 2015"
                  className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
                />
                <FieldError msg={showErr('establishedYear')} />
              </div>
            </div>
          </div>

          {/* 3. Address & Official Contact */}
          <div className="border-t border-border pt-4 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-text-muted">
              3. Registered Address &amp; Official Contact
            </div>
            <div>
              <label className="text-sm font-medium text-text">Street / Door Address *</label>
              <input
                data-field="address"
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                onBlur={() => markTouched('address')}
                placeholder="No. 14, Cathedral Road, Gopalapuram"
                className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
              />
              <FieldError msg={showErr('address')} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-sm font-medium text-text">Area / Locality *</label>
                <input
                  data-field="area"
                  type="text"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  onBlur={() => markTouched('area')}
                  placeholder="Gopalapuram"
                  className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
                />
                <FieldError msg={showErr('area')} />
              </div>
              <div>
                <label className="text-sm font-medium text-text">City *</label>
                <input
                  data-field="city"
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  onBlur={() => markTouched('city')}
                  placeholder="Chennai"
                  className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
                />
                <FieldError msg={showErr('city')} />
              </div>
              <div>
                <label className="text-sm font-medium text-text">District *</label>
                <input
                  data-field="district"
                  type="text"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  onBlur={() => markTouched('district')}
                  placeholder="Chennai"
                  className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
                />
                <FieldError msg={showErr('district')} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-sm font-medium text-text">State *</label>
                <input
                  data-field="state"
                  type="text"
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  onBlur={() => markTouched('state')}
                  className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
                />
                <FieldError msg={showErr('state')} />
              </div>
              <div>
                <label className="text-sm font-medium text-text">PIN Code (6 digits) *</label>
                <input
                  data-field="postalCode"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={postalCode}
                  onChange={(e) => setPostalCode(restrictDigits(e.target.value, 6))}
                  onBlur={() => markTouched('postalCode')}
                  placeholder="600086"
                  className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-mono text-text"
                />
                <FieldError msg={showErr('postalCode')} />
              </div>
              <div>
                <label className="text-sm font-medium text-text">Official Phone (10 digits) *</label>
                <input
                  data-field="officialPhone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={officialPhone}
                  onChange={(e) => setOfficialPhone(e.target.value)}
                  onBlur={() => markTouched('officialPhone')}
                  placeholder="9876543210"
                  className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-mono text-text"
                />
                <FieldError msg={showErr('officialPhone')} />
              </div>
            </div>
            <div>
              <label className="text-sm font-medium text-text">Official Email *</label>
              <input
                data-field="officialEmail"
                type="email"
                value={officialEmail}
                onChange={(e) => setOfficialEmail(e.target.value)}
                onBlur={() => markTouched('officialEmail')}
                placeholder="contact@hospital.org"
                className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
              />
              <FieldError msg={showErr('officialEmail')} />
            </div>
          </div>

          {/* 4. Authorized Person */}
          <div className="border-t border-border pt-4 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-text-muted">
              4. Authorized Signatory / Director
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium text-text">Full Name *</label>
                <input
                  data-field="authorizedPersonName"
                  type="text"
                  value={authorizedPersonName}
                  onChange={(e) => setAuthorizedPersonName(restrictPersonName(e.target.value))}
                  onBlur={() => markTouched('authorizedPersonName')}
                  className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
                />
                <FieldError msg={showErr('authorizedPersonName')} />
              </div>
              <div>
                <label className="text-sm font-medium text-text">Designation *</label>
                <input
                  data-field="authorizedPersonDesignation"
                  type="text"
                  value={authorizedPersonDesignation}
                  onChange={(e) => setAuthorizedPersonDesignation(e.target.value)}
                  onBlur={() => markTouched('authorizedPersonDesignation')}
                  placeholder="Medical Director"
                  className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
                />
                <FieldError msg={showErr('authorizedPersonDesignation')} />
              </div>
              <div>
                <label className="text-sm font-medium text-text">Mobile (10 digits) *</label>
                <input
                  data-field="authorizedPersonMobile"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={authorizedPersonMobile}
                  onChange={(e) => setAuthorizedPersonMobile(e.target.value)}
                  onBlur={() => markTouched('authorizedPersonMobile')}
                  placeholder="9876543210"
                  className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-mono text-text"
                />
                <FieldError msg={showErr('authorizedPersonMobile')} />
              </div>
              <div>
                <label className="text-sm font-medium text-text">Email *</label>
                <input
                  data-field="authorizedPersonEmail"
                  type="email"
                  value={authorizedPersonEmail}
                  onChange={(e) => setAuthorizedPersonEmail(e.target.value)}
                  onBlur={() => markTouched('authorizedPersonEmail')}
                  placeholder="director@hospital.org"
                  className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
                />
                <FieldError msg={showErr('authorizedPersonEmail')} />
              </div>
            </div>
          </div>

          {/* 5. Bank Details & Documents */}
          <div className="border-t border-border pt-4 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-text-muted">
              5. Settlement Bank Details (Optional) &amp; Documents
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-sm font-medium text-text">Account Holder Name</label>
                <input
                  data-field="bankAccountHolder"
                  type="text"
                  value={bankAccountHolder}
                  onChange={(e) => setBankAccountHolder(restrictPersonName(e.target.value))}
                  onBlur={() => markTouched('bankAccountHolder')}
                  className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
                />
                <FieldError msg={showErr('bankAccountHolder')} />
              </div>
              <div>
                <label className="text-sm font-medium text-text">Account Number</label>
                <input
                  data-field="bankAccountNumber"
                  type="text"
                  inputMode="numeric"
                  maxLength={18}
                  value={bankAccountNumber}
                  onChange={(e) => setBankAccountNumber(restrictDigits(e.target.value, 18))}
                  onBlur={() => markTouched('bankAccountNumber')}
                  className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-mono text-text"
                />
                <FieldError msg={showErr('bankAccountNumber')} />
              </div>
              <div>
                <label className="text-sm font-medium text-text">IFSC Code</label>
                <input
                  data-field="bankIfsc"
                  type="text"
                  maxLength={11}
                  value={bankIfsc}
                  onChange={(e) => setBankIfsc(restrictAlphanumericUpper(e.target.value, 11))}
                  onBlur={() => markTouched('bankIfsc')}
                  placeholder="SBIN0001234"
                  className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-mono uppercase text-text"
                />
                <FieldError msg={showErr('bankIfsc')} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <label className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-border p-3 text-xs cursor-pointer hover:bg-surface-subtle text-text">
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
              <label className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-border p-3 text-xs cursor-pointer hover:bg-surface-subtle text-text">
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
          <div className="border-t border-border pt-4 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-text-muted">
              6. Hospital Admin Account
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium text-text">First Name *</label>
                <input
                  data-field="adminFirstName"
                  type="text"
                  value={adminFirstName}
                  onChange={(e) => setAdminFirstName(restrictPersonName(e.target.value))}
                  onBlur={() => markTouched('adminFirstName')}
                  className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
                />
                <FieldError msg={showErr('adminFirstName')} />
              </div>
              <div>
                <label className="text-sm font-medium text-text">Last Name *</label>
                <input
                  data-field="adminLastName"
                  type="text"
                  value={adminLastName}
                  onChange={(e) => setAdminLastName(restrictPersonName(e.target.value))}
                  onBlur={() => markTouched('adminLastName')}
                  className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
                />
                <FieldError msg={showErr('adminLastName')} />
              </div>
              <div>
                <label className="text-sm font-medium text-text">Admin Email *</label>
                <input
                  data-field="adminEmail"
                  type="email"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  onBlur={() => markTouched('adminEmail')}
                  placeholder="admin@hospital.org"
                  className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
                />
                <FieldError msg={showErr('adminEmail')} />
              </div>
              <div>
                <label className="text-sm font-medium text-text">Admin Password *</label>
                <input
                  data-field="adminPassword"
                  type="password"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  onBlur={() => markTouched('adminPassword')}
                  placeholder="Min 6 characters"
                  className="w-full mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
                />
                <FieldError msg={showErr('adminPassword')} />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-border">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                resetForm();
                onClose();
              }}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Provisioning...' : 'Enrol Facility'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
