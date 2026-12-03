'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Building2, Search, Plus, MapPin, Settings } from 'lucide-react';
import { Button, ErrorState } from '@enterprise-hms/ui';
import { authApi, hospitalsApi } from '@/lib/api';

export default function HospitalsPage() {
  const [hospitals, setHospitals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [isPlatformTenant, setIsPlatformTenant] = useState(false);

  const loadHospitals = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [meRes, res] = await Promise.all([
        authApi.getMe().catch(() => null),
        hospitalsApi.getHospitals(),
      ]);
      setIsPlatformTenant(meRes?.data?.isPlatformTenant === true);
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

  const filteredHospitals = hospitals.filter(
    (h) =>
      h.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (h.city && h.city.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-text tracking-tight">Hospitals &amp; Branches</h1>
          <p className="text-xs text-text-muted mt-0.5">
            {isPlatformTenant
              ? 'Manage facilities or provision new client hospitals with edition presets and admin logins.'
              : 'Hospitals and campus branches in your organization.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isPlatformTenant ? (
            <>
              <Link href="/enterprise/hospitals">
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<Building2 className="w-4 h-4" aria-hidden="true" />}
                >
                  Client Hospitals
                </Button>
              </Link>
              <Link href="/enterprise/hospitals?provision=1">
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
                >
                  Add Hospital
                </Button>
              </Link>
            </>
          ) : (
            <Link href="/settings/hospital">
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Settings className="w-4 h-4" aria-hidden="true" />}
              >
                Hospital Settings
              </Button>
            </Link>
          )}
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
    </div>
  );
}
