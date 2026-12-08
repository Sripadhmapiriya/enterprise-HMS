'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  Building2,
  Stethoscope,
  CheckCircle2,
  PauseCircle,
  GitBranch,
  Boxes,
  AlertTriangle,
  RefreshCw,
  PlusCircle,
  ArrowRight,
  Activity,
} from 'lucide-react';
import { Button, Badge, Skeleton, ErrorState } from '@enterprise-hms/ui';
import { platformAdminApi } from '@/lib/api';

export default function PlatformOverviewPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await platformAdminApi.getOverview();
      setData(res.data);
    } catch (err: any) {
      setError(err.message || 'Failed to load platform overview');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4, 5, 6, 7].map((i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return <ErrorState title="Platform Overview Error" message={error} onRetry={loadOverview} />;
  }

  const kpis = [
    { label: 'Total Hospitals', value: data?.totalHospitals ?? 0, icon: Building2, tone: 'text-brand' },
    { label: 'Total Clinics', value: data?.totalClinics ?? 0, icon: Stethoscope, tone: 'text-info' },
    { label: 'Active Customers', value: data?.activeCustomers ?? 0, icon: CheckCircle2, tone: 'text-stable' },
    { label: 'Suspended Customers', value: data?.suspendedCustomers ?? 0, icon: PauseCircle, tone: 'text-critical' },
    { label: 'Total Branches', value: data?.totalBranches ?? 0, icon: GitBranch, tone: 'text-text' },
    { label: 'Enabled Modules (Total)', value: data?.enabledModulesAcrossCustomers ?? 0, icon: Boxes, tone: 'text-brand' },
    { label: 'Licenses Expiring Soon', value: data?.licensesExpiringSoon ?? 0, icon: AlertTriangle, tone: 'text-warning' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text">Platform Overview</h1>
          <p className="text-sm text-text-muted mt-0.5">
            Live database metrics across all Atriowings customer hospitals and clinics.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadOverview} disabled={loading}>
            <RefreshCw className={`w-4 h-4 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Link href="/platform/onboarding">
            <Button variant="primary" size="sm">
              <PlusCircle className="w-4 h-4 mr-1.5" />
              Add New Hospital
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="bg-surface border border-border rounded-xl p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-text-muted">{k.label}</span>
                <Icon className={`w-4 h-4 ${k.tone}`} />
              </div>
              <div className="text-2xl font-bold text-text mt-2 tabular-nums">{k.value}</div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recently Onboarded Customers */}
        <div className="bg-surface border border-border rounded-xl shadow-xs overflow-hidden">
          <div className="p-4 border-b border-border flex items-center justify-between">
            <h2 className="text-sm font-bold text-text">Recently Onboarded Customers</h2>
            <Link href="/platform/hospitals" className="text-xs text-brand hover:underline flex items-center gap-1">
              View all <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-border">
            {(data?.recentlyOnboarded || []).length === 0 ? (
              <div className="p-6 text-center text-xs text-text-muted">No customer organizations yet.</div>
            ) : (
              data.recentlyOnboarded.map((c: any) => (
                <div key={c.tenantId} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-text truncate">{c.hospitalName}</div>
                    <div className="text-xs text-text-muted truncate">
                      {c.code} &middot; {c.organizationType} &middot; {c.enabledModulesCount} modules
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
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
                    <Badge variant="outline" size="sm">
                      {c.licenseStatus}
                    </Badge>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Platform Activity */}
        <div className="bg-surface border border-border rounded-xl shadow-xs overflow-hidden">
          <div className="p-4 border-b border-border flex items-center justify-between">
            <h2 className="text-sm font-bold text-text flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-brand" />
              Recent Platform Activities
            </h2>
            <Link href="/platform/activity" className="text-xs text-brand hover:underline flex items-center gap-1">
              Full log <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-border">
            {(data?.recentActivity || []).length === 0 ? (
              <div className="p-6 text-center text-xs text-text-muted">No platform activity recorded yet.</div>
            ) : (
              data.recentActivity.map((log: any) => (
                <div key={log.id} className="p-3.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-text font-mono truncate">{log.action}</div>
                    <div className="text-text-muted truncate">
                      {log.entity} ({log.entityId.slice(0, 8)}...)
                    </div>
                  </div>
                  <span className="text-text-muted shrink-0">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
