'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw, PlayCircle, PauseCircle, PowerOff } from 'lucide-react';
import { Button, Badge, ErrorState } from '@enterprise-hms/ui';
import { platformAdminApi } from '@/lib/api';

export default function PlatformAccountsPage() {
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await platformAdminApi.getCustomers({ limit: 100 });
      setCustomers(res.data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load customer accounts');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (tenantId: string, action: 'activate' | 'suspend' | 'deactivate', name: string) => {
    try {
      setBusyId(tenantId);
      if (action === 'activate') {
        await platformAdminApi.activateCustomer(tenantId);
      } else if (action === 'suspend') {
        const reason = window.prompt(`Reason to suspend ${name}:`, 'Account suspended by Atriowings');
        if (reason === null) return;
        await platformAdminApi.suspendCustomer(tenantId, reason);
      } else {
        const reason = window.prompt(`Reason to deactivate ${name}:`, 'Account deactivated by Atriowings');
        if (reason === null) return;
        await platformAdminApi.deactivateCustomer(tenantId, reason);
      }
      await load();
    } catch (err: any) {
      setError(err.message || 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text">Customer Accounts</h1>
          <p className="text-sm text-text-muted mt-0.5">
            Activate, suspend, deactivate, and reactivate customer organizations. Suspended accounts block logins while preserving all records.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`w-4 h-4 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {error && <ErrorState title="Accounts Error" message={error} onRetry={load} />}

      <div className="bg-surface border border-border rounded-xl shadow-xs overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="bg-surface-subtle border-b border-border text-text-muted uppercase font-semibold">
            <tr>
              <th className="px-4 py-3">Organization</th>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Suspension Note</th>
              <th className="px-4 py-3 text-right">Lifecycle Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {customers.map((c) => (
              <tr key={c.tenantId} className="hover:bg-surface-subtle/50">
                <td className="px-4 py-3 font-semibold text-text">{c.organizationName}</td>
                <td className="px-4 py-3 font-mono text-text-muted">{c.tenantCode}</td>
                <td className="px-4 py-3">
                  <Badge
                    variant={
                      c.status === 'ACTIVE'
                        ? 'stable'
                        : c.status === 'SUSPENDED'
                        ? 'critical'
                        : 'neutral'
                    }
                    size="sm"
                  >
                    {c.status}
                  </Badge>
                </td>
                <td className="px-4 py-3 text-text-muted">{c.suspendedReason || '—'}</td>
                <td className="px-4 py-3 text-right space-x-2">
                  {c.status !== 'ACTIVE' && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busyId === c.tenantId}
                      onClick={() => act(c.tenantId, 'activate', c.organizationName)}
                    >
                      <PlayCircle className="w-3.5 h-3.5 mr-1 text-stable" />
                      Activate
                    </Button>
                  )}
                  {c.status !== 'SUSPENDED' && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busyId === c.tenantId}
                      onClick={() => act(c.tenantId, 'suspend', c.organizationName)}
                    >
                      <PauseCircle className="w-3.5 h-3.5 mr-1 text-warning" />
                      Suspend
                    </Button>
                  )}
                  {c.status !== 'INACTIVE' && (
                    <Button
                      variant="destructive"
                      size="sm"
                      disabled={busyId === c.tenantId}
                      onClick={() => act(c.tenantId, 'deactivate', c.organizationName)}
                    >
                      <PowerOff className="w-3.5 h-3.5 mr-1" />
                      Deactivate
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
