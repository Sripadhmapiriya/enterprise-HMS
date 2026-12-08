'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Users, Plus, RefreshCw, X } from 'lucide-react';
import { Button, Badge, Input, ErrorState } from '@enterprise-hms/ui';
import { platformAdminApi } from '@/lib/api';
import { restrictPersonName } from '@/lib/validation';

export default function PlatformUsersPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await platformAdminApi.getUsers();
      setUsers(res.data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load platform users');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      setError(null);
      await platformAdminApi.createUser({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim().toLowerCase(),
        password,
      });
      setModalOpen(false);
      setFirstName('');
      setLastName('');
      setEmail('');
      setPassword('');
      await load();
    } catch (err: any) {
      setError(err.message || 'Failed to create platform user');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text">Platform Users</h1>
          <p className="text-sm text-text-muted mt-0.5">
            Atriowings internal Platform Super Admin accounts.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`w-4 h-4 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button variant="primary" size="sm" onClick={() => setModalOpen(true)}>
            <Plus className="w-4 h-4 mr-1.5" />
            Add Platform Admin
          </Button>
        </div>
      </div>

      {error && <ErrorState title="Platform Users Error" message={error} onRetry={load} />}

      <div className="bg-surface border border-border rounded-xl shadow-xs overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="bg-surface-subtle border-b border-border text-text-muted uppercase font-semibold">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Roles</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Last Login</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-surface-subtle/50">
                <td className="px-4 py-3 font-semibold text-text flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-brand" />
                  {u.firstName} {u.lastName}
                </td>
                <td className="px-4 py-3 font-mono text-text-muted">{u.email}</td>
                <td className="px-4 py-3">
                  {u.roles?.map((r: string) => (
                    <Badge key={r} variant="info" size="sm">{r}</Badge>
                  ))}
                </td>
                <td className="px-4 py-3">
                  <Badge variant={u.isActive ? 'stable' : 'neutral'} size="sm">
                    {u.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                </td>
                <td className="px-4 py-3 text-text-muted">
                  {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-surface border border-border rounded-xl p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Add Platform Super Admin</h2>
              <Button variant="ghost" size="sm" onClick={() => setModalOpen(false)}>
                <X className="w-4 h-4" />
              </Button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Input label="First Name *" value={firstName} onChange={(e) => setFirstName(restrictPersonName(e.target.value))} />
                <Input label="Last Name *" value={lastName} onChange={(e) => setLastName(restrictPersonName(e.target.value))} />
              </div>
              <Input label="Email *" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              <Input label="Password (min 8 chars) *" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
                <Button type="submit" variant="primary" isLoading={saving}>Create Admin</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
