'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Building2, Search, Plus, MapPin, Settings, X } from 'lucide-react';
import { Button, ErrorState } from '@enterprise-hms/ui';
import { hospitalsApi, enterpriseApi } from '@/lib/api';

export default function HospitalsPage() {
  const [hospitals, setHospitals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('Tamil Nadu');
  const [country, setCountry] = useState('India');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [currency, setCurrency] = useState('INR');

  const loadHospitals = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await hospitalsApi.getHospitals();
      setHospitals(res?.data || []);
    } catch (err: any) {
      setError(err?.message || 'Failed to load hospital facilities');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHospitals();
  }, [loadHospitals]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      setSaving(true);
      await enterpriseApi.registerHospital({
        name,
        legalName: legalName || undefined,
        city: city || undefined,
        state: state || undefined,
        country,
        timezone,
        currency,
      });
      setCreateOpen(false);
      setName('');
      setLegalName('');
      setCity('');
      setState('Tamil Nadu');
      setCountry('India');
      setTimezone('Asia/Kolkata');
      setCurrency('INR');
      await loadHospitals();
    } catch (err: any) {
      setFormError(err?.message || 'Failed to register hospital');
    } finally {
      setSaving(false);
    }
  };

  const filteredHospitals = hospitals.filter(
    (h) =>
      h.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (h.city && h.city.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-text tracking-tight">Hospitals & Branches</h1>
          <p className="text-xs text-text-muted mt-0.5">Manage the hospital network and associated physical facilities.</p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/enterprise/hospitals">
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Building2 className="w-4 h-4" aria-hidden="true" />}
            >
              Client Hospitals
            </Button>
          </Link>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
            onClick={() => {
              setFormError(null);
              setCreateOpen(true);
            }}
          >
            Add Hospital
          </Button>
        </div>
      </div>

      {error && (
        <ErrorState
          title="Unable to load hospitals"
          message={error}
          onRetry={loadHospitals}
        />
      )}

      <div className="bg-surface border border-border rounded-xl shadow-xs overflow-hidden">
        <div className="p-4 border-b border-border bg-surface-subtle/50 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-text-muted absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search hospitals by name, city..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 border border-border rounded-lg text-xs focus:outline-hidden focus:ring-2 focus:ring-brand"
            />
          </div>
          <span className="text-xs text-text-muted font-medium">
            {filteredHospitals.length} facilities registered
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-text-muted">
            <thead className="bg-surface-subtle border-b border-border text-text-muted uppercase font-semibold">
              <tr>
                <th className="px-6 py-3">Facility Name</th>
                <th className="px-6 py-3">Location</th>
                <th className="px-6 py-3">Active Branches</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-text-muted">
                    Loading facility registry...
                  </td>
                </tr>
              ) : filteredHospitals.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-text-muted">
                    No matching hospital facilities found.
                  </td>
                </tr>
              ) : (
                filteredHospitals.map((hospital) => (
                  <tr key={hospital.id} className="hover:bg-surface-subtle/50 transition-colors">
                    <td className="px-6 py-3.5">
                      <div className="font-semibold text-text">{hospital.name}</div>
                      {hospital.legalName && (
                        <div className="text-[11px] text-text-muted">{hospital.legalName}</div>
                      )}
                    </td>
                    <td className="px-6 py-3.5">
                      <div className="flex items-center gap-1.5 text-text-muted">
                        <MapPin className="w-3.5 h-3.5 text-text-muted" />
                        <span>
                          {hospital.city ? `${hospital.city}${hospital.state ? `, ${hospital.state}` : ''}` : 'Primary Campus'}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-3.5 font-mono text-text">
                      {hospital.branchCount ?? 1} Branches
                    </td>
                    <td className="px-6 py-3.5">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-stable-bg text-stable-text border border-stable-border">
                        {hospital.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <Link
                        href="/settings/hospital"
                        className="inline-flex items-center gap-1 text-info-text hover:underline font-medium text-xs"
                      >
                        <Settings className="w-3.5 h-3.5" />
                        Manage
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-surface p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-text">Add Hospital</h2>
              <Button variant="ghost" size="sm" onClick={() => setCreateOpen(false)}>
                <X className="w-4 h-4" />
              </Button>
            </div>

            {formError && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {formError}
              </div>
            )}

            <form onSubmit={handleCreate} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-text">Hospital Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. City Care Hospital"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-text">Legal Name</label>
                <input
                  type="text"
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  placeholder="e.g. City Care Healthcare Pvt. Ltd."
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-text">City</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Chennai"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-text">State</label>
                  <input
                    type="text"
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-text">Country</label>
                  <input
                    type="text"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-text">Timezone</label>
                  <input
                    type="text"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-text">Currency</label>
                  <input
                    type="text"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setCreateOpen(false)} disabled={saving}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={saving}>
                  {saving ? 'Creating...' : 'Create Hospital'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
