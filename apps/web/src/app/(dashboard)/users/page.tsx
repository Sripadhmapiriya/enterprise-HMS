'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Search, Plus, Shield, CheckCircle2, X } from 'lucide-react';
import { Button, ErrorState } from '@enterprise-hms/ui';
import { userApi, rolesApi } from '@/lib/api';

interface RoleDef {
  id: string;
  name: string;
  description?: string;
}

export default function UsersPage() {
  const router = useRouter();
  const [users, setUsers] = useState<any[]>([]);
  const [roles, setRoles] = useState<RoleDef[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const [editingUser, setEditingUser] = useState<any | null>(null);
  const [togglingRoleId, setTogglingRoleId] = useState<string | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [usersRes, rolesRes] = await Promise.all([
        userApi.getUsers(),
        rolesApi.getRoles(),
      ]);
      setUsers(Array.isArray(usersRes?.data) ? usersRes.data : []);
      setRoles(Array.isArray(rolesRes?.data) ? rolesRes.data : []);
    } catch (err: any) {
      setError(err?.message || 'Failed to load staff users');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleToggleRole = async (role: RoleDef, currentlyAssigned: boolean) => {
    if (!editingUser) return;
    setRoleError(null);
    setTogglingRoleId(role.id);
    try {
      if (currentlyAssigned) {
        await rolesApi.unassignRole(role.id, editingUser.id);
      } else {
        await rolesApi.assignRole(role.id, editingUser.id);
      }

      const nextRoles = currentlyAssigned
        ? (editingUser.roles || []).filter((r: string) => r !== role.name)
        : [...(editingUser.roles || []), role.name];

      setEditingUser({ ...editingUser, roles: nextRoles });
      setUsers((prev) =>
        prev.map((u) => (u.id === editingUser.id ? { ...u, roles: nextRoles } : u))
      );
    } catch (err: any) {
      setRoleError(err?.message || 'Failed to update role assignment');
    } finally {
      setTogglingRoleId(null);
    }
  };

  const filteredUsers = users.filter(
    (u) =>
      `${u.firstName} ${u.lastName}`.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-text tracking-tight">Users & Role Access</h1>
          <p className="text-xs text-text-muted mt-0.5">Manage staff authentication, RBAC role permissions, and access credentials.</p>
        </div>
        <Button
          variant="primary"
          size="sm"
          leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
          onClick={() => router.push('/hr/employees')}
        >
          Add User
        </Button>
      </div>

      {error && (
        <ErrorState
          title="Unable to load users"
          message={error}
          onRetry={loadUsers}
        />
      )}

      <div className="bg-surface border border-border rounded-xl shadow-xs overflow-hidden">
        <div className="p-4 border-b border-border bg-surface-subtle/50 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-text-muted absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search users by name, email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 border border-border rounded-lg text-xs focus:outline-hidden focus:ring-2 focus:ring-brand"
            />
          </div>
          <span className="text-xs text-text-muted font-medium">
            {filteredUsers.length} staff members listed
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-text-muted">
            <thead className="bg-surface-subtle border-b border-border text-text-muted uppercase font-semibold">
              <tr>
                <th className="px-6 py-3">Personnel</th>
                <th className="px-6 py-3">Assigned Roles</th>
                <th className="px-6 py-3">Account Status</th>
                <th className="px-6 py-3">Last Active</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-text-muted">
                    Loading personnel records...
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-text-muted">
                    No matching users found.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => (
                  <tr key={user.id} className="hover:bg-surface-subtle/50 transition-colors">
                    <td className="px-6 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-info-bg text-info-text font-semibold text-xs flex items-center justify-center">
                          {user.firstName?.[0] || 'U'}{user.lastName?.[0] || ''}
                        </div>
                        <div>
                          <div className="font-semibold text-text">
                            {user.firstName} {user.lastName}
                          </div>
                          <div className="text-[11px] text-text-muted">{user.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-3.5">
                      <div className="flex flex-wrap gap-1">
                        {(user.roles || []).map((role: string, idx: number) => (
                          <span
                            key={idx}
                            className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-surface-subtle text-text border border-border"
                          >
                            <Shield className="w-2.5 h-2.5 mr-1 text-text-muted" />
                            {role}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-6 py-3.5">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-stable-bg text-stable-text border border-stable-border">
                        <CheckCircle2 className="w-3 h-3 text-stable" />
                        {user.isActive ? 'Active' : 'Suspended'}
                      </span>
                    </td>
                    <td className="px-6 py-3.5 text-text-muted font-mono text-[11px]">
                      {user.lastLoginAt
                        ? new Date(user.lastLoginAt).toLocaleDateString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : 'Never'}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <button
                        onClick={() => {
                          setRoleError(null);
                          setEditingUser(user);
                        }}
                        className="text-info-text hover:underline font-medium text-xs"
                      >
                        Edit Access
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-surface p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-text">Edit Role Access</h2>
                <p className="text-xs text-text-muted">
                  {editingUser.firstName} {editingUser.lastName} ({editingUser.email})
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setEditingUser(null)}>
                <X className="w-4 h-4" />
              </Button>
            </div>

            {roleError && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {roleError}
              </div>
            )}

            <div className="space-y-2 max-h-72 overflow-y-auto">
              {roles.length === 0 ? (
                <p className="text-xs text-text-muted py-4 text-center">No roles found.</p>
              ) : (
                roles.map((role) => {
                  const assigned = (editingUser.roles || []).includes(role.name);
                  const busy = togglingRoleId === role.id;
                  return (
                    <label
                      key={role.id}
                      className="flex items-start gap-3 rounded-lg border border-border p-3 cursor-pointer hover:bg-surface-subtle/50"
                    >
                      <input
                        type="checkbox"
                        checked={assigned}
                        disabled={busy}
                        onChange={() => handleToggleRole(role, assigned)}
                        className="mt-0.5 h-4 w-4 rounded border-border"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-text flex items-center justify-between">
                          <span>{role.name}</span>
                          {busy && <span className="text-[10px] text-text-muted">Saving...</span>}
                        </div>
                        {role.description && (
                          <div className="text-[11px] text-text-muted">{role.description}</div>
                        )}
                      </div>
                    </label>
                  );
                })
              )}
            </div>

            <div className="flex justify-end pt-2">
              <Button variant="primary" size="sm" onClick={() => setEditingUser(null)}>
                Done
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
