'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { GitBranch, Plus, RefreshCw, X } from 'lucide-react';
import { Button, Badge, Input, Select, ErrorState } from '@enterprise-hms/ui';
import { platformAdminApi } from '@/lib/api';

export default function PlatformBranchesPage() {
  const [branches, setBranches] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [filterTenantId, setFilterTenantId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [targetTenantId, setTargetTenantId] = useState('');
  const [branchName, setBranchName] = useState('');
  const [branchCode, setBranchCode] = useState('');
  const [branchCity, setBranchCity] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [brRes, custRes] = await Promise.all([
        platformAdminApi.getBranches(filterTenantId || undefined),
        platformAdminApi.getCustomers({ limit: 100 }),
      ]);
      setBranches(brRes.data || []);
      const custs = custRes.data || [];
      setCustomers(custs);
      if (custs.length > 0 && !targetTenantId) {
        setTargetTenantId(custs[0].tenantId);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load branches');
    } finally {
      setLoading(false);
    }
  }, [filterTenantId, targetTenantId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetTenantId) return;
    try {
      setSaving(true);
      await platformAdminApi.addCustomerBranch(targetTenantId, {
        name: branchName.trim(),
        code: branchCode.trim().toUpperCase(),
        city: branchCity.trim() || undefined,
      });
      setAddOpen(false);
      setBranchName('');
      setBranchCode('');
      setBranchCity('');
      await load();
    } catch (err: any) {
      setError(err.message || 'Failed to add branch');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text">Branch Management</h1>
          <p className="text-sm text-text-muted mt-0.5">
            View and provision hospital branches across all customer organizations.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`w-4 h-4 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="w-4 h-4 mr-1.5" />
            Add Branch
          </Button>
        </div>
      </div>

      {error && <ErrorState title="Branches Error" message={error} onRetry={load} />}

      <div className="w-full sm:w-80">
        <Select
          label="Filter by Customer"
          value={filterTenantId}
          onChange={(e) => setFilterTenantId(e.target.value)}
          options={[
            { value: '', label: 'All Customer Organizations' },
            ...customers.map((c) => ({ value: c.tenantId, label: c.organizationName })),
          ]}
        />
      </div>

      <div className="bg-surface border border-border rounded-xl shadow-xs overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="bg-surface-subtle border-b border-border text-text-muted uppercase font-semibold">
            <tr>
              <th className="px-4 py-3">Branch</th>
              <th className="px-4 py-3">Customer / Hospital</th>
              <th className="px-4 py-3">City</th>
              <th className="px-4 py-3">Departments / Staff</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {branches.map((b) => (
              <tr key={b.id} className="hover:bg-surface-subtle/50">
                <td className="px-4 py-3">
                  <div className="font-semibold text-text flex items-center gap-1.5">
                    <GitBranch className="w-3.5 h-3.5 text-brand" />
                    {b.name}
                  </div>
                  <div className="font-mono text-[11px] text-text-muted">{b.code}</div>
                </td>
                <td className="px-4 py-3">
                  <div className="font-medium text-text">{b.hospital?.tenant?.name}</div>
                  <div className="text-[11px] text-text-muted">{b.hospital?.name}</div>
                </td>
                <td className="px-4 py-3 text-text-muted">{b.city || '—'}</td>
                <td className="px-4 py-3 text-text-muted">
                  {b._count?.departments ?? 0} depts &middot; {b._count?.staff ?? 0} staff &middot; {b._count?.doctors ?? 0} doctors
                </td>
                <td className="px-4 py-3">
                  <Badge variant={b.isActive ? 'stable' : 'neutral'} size="sm">
                    {b.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-surface border border-border rounded-xl p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Add Branch to Customer</h2>
              <Button variant="ghost" size="sm" onClick={() => setAddOpen(false)}>
                <X className="w-4 h-4" />
              </Button>
            </div>
            <form onSubmit={handleAddBranch} className="space-y-3">
              <Select
                label="Customer Organization *"
                value={targetTenantId}
                onChange={(e) => setTargetTenantId(e.target.value)}
                options={customers.map((c) => ({ value: c.tenantId, label: c.organizationName }))}
              />
              <Input label="Branch Name *" value={branchName} onChange={(e) => setBranchName(e.target.value)} placeholder="South Campus" />
              <Input label="Branch Code *" value={branchCode} onChange={(e) => setBranchCode(e.target.value.toUpperCase())} placeholder="SOUTH-02" />
              <Input label="City" value={branchCity} onChange={(e) => setBranchCity(e.target.value)} placeholder="Madurai" />
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
                <Button type="submit" variant="primary" isLoading={saving}>Create Branch</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
