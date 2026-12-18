"use client";

import { useState } from "react";
import {
  UserPlus,
  Shield,
  CheckCircle2,
  XCircle,
  Trash2,
  KeyRound,
  Loader2,
  AlertCircle,
} from "lucide-react";

const ROLE_BADGE_STYLES = {
  OWNER: "bg-amber-100 text-amber-900 border-amber-300",
  MANAGER: "bg-blue-100 text-blue-900 border-blue-300",
  STAFF: "bg-emerald-100 text-emerald-900 border-emerald-300",
  KITCHEN: "bg-purple-100 text-purple-900 border-purple-300",
};

export default function UsersManager({ initialUsers, currentUserId }) {
  const [users, setUsers] = useState(initialUsers);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("STAFF");
  const [canCollectPayment, setCanCollectPayment] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [busyUserId, setBusyUserId] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [resetTarget, setResetTarget] = useState(null);
  const [resetPassword, setResetPassword] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);

  async function handleCreateUser(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setSubmitting(true);

    try {
      const response = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          password,
          role,
          canCollectPayment,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Failed to create staff user");
        return;
      }

      setUsers((prev) => [...prev, data.user]);
      setName("");
      setEmail("");
      setPassword("");
      setRole("STAFF");
      setCanCollectPayment(false);
      setSuccess(`Created account for ${data.user.name} (${data.user.role}).`);
    } catch {
      setError("Network error while creating user.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateUser(userId, patch) {
    setError("");
    setSuccess("");
    setBusyUserId(userId);

    try {
      const response = await fetch(`/api/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Failed to update user");
        return false;
      }

      setUsers((prev) =>
        prev.map((item) => (item.id === userId ? data.user : item))
      );
      setSuccess(`Updated ${data.user.name}.`);
      return true;
    } catch {
      setError("Network error while updating user.");
      return false;
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleConfirmResetPassword(event) {
    event.preventDefault();
    if (!resetTarget) return;
    const ok = await handleUpdateUser(resetTarget.id, {
      password: resetPassword,
    });
    if (ok) {
      setResetTarget(null);
      setResetPassword("");
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setError("");
    setSuccess("");
    setBusyUserId(deleteTarget.id);

    try {
      const response = await fetch(`/api/users/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Failed to delete user");
        return;
      }

      setUsers((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setSuccess(`Removed ${deleteTarget.name}.`);
      setDeleteTarget(null);
    } catch {
      setError("Network error while deleting user.");
    } finally {
      setBusyUserId(null);
    }
  }

  return (
    <div className="space-y-8">
      {(error || success) && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm flex items-center gap-2.5 ${
            error
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {error ? (
            <AlertCircle className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          )}
          <span>{error || success}</span>
        </div>
      )}

      {/* Add User Form */}
      <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2.5 mb-5">
          <UserPlus className="h-5 w-5 text-amber-700" />
          <h2 className="text-lg font-semibold text-stone-900">
            Add Staff / Role Account
          </h2>
        </div>

        <form
          onSubmit={handleCreateUser}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end"
        >
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">
              Full Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Riya Patel"
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-amber-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="riya@thehiddencafe.in"
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-amber-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">
              Password (min 8 chars)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-amber-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">
              Role
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm focus:border-amber-600 focus:outline-none"
            >
              <option value="MANAGER">MANAGER</option>
              <option value="STAFF">STAFF</option>
              <option value="KITCHEN">KITCHEN</option>
              <option value="OWNER">OWNER</option>
            </select>
          </div>

          <div className="flex flex-col gap-2">
            {role === "STAFF" && (
              <label className="inline-flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={canCollectPayment}
                  onChange={(e) => setCanCollectPayment(e.target.checked)}
                  className="rounded border-stone-300 text-amber-700"
                />
                <span>Allow payment collection</span>
              </label>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1b1612] px-4 py-2 text-sm font-semibold text-amber-200 hover:bg-stone-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Create User</span>
            </button>
          </div>
        </form>
      </section>

      {/* Users Table */}
      <section className="rounded-2xl border border-stone-200 bg-white shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-amber-700" />
            <h2 className="text-lg font-semibold text-stone-900">
              Team Accounts ({users.length})
            </h2>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-stone-50 text-xs uppercase text-stone-500 border-b border-stone-200">
              <tr>
                <th className="px-6 py-3">Name &amp; Email</th>
                <th className="px-6 py-3">Role</th>
                <th className="px-6 py-3">Collect Payments</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {users.map((item) => {
                const isSelf = item.id === currentUserId;
                const isBusy = busyUserId === item.id;
                return (
                  <tr key={item.id} className="hover:bg-stone-50/70">
                    <td className="px-6 py-4">
                      <p className="font-medium text-stone-900">
                        {item.name}{" "}
                        {isSelf && (
                          <span className="text-xs text-amber-700 font-normal">
                            (You)
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-stone-500">{item.email}</p>
                    </td>
                    <td className="px-6 py-4">
                      <select
                        disabled={isSelf || isBusy}
                        value={item.role}
                        onChange={(e) =>
                          handleUpdateUser(item.id, { role: e.target.value })
                        }
                        className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                          ROLE_BADGE_STYLES[item.role] || ""
                        } disabled:opacity-70`}
                      >
                        <option value="OWNER">OWNER</option>
                        <option value="MANAGER">MANAGER</option>
                        <option value="STAFF">STAFF</option>
                        <option value="KITCHEN">KITCHEN</option>
                      </select>
                    </td>
                    <td className="px-6 py-4">
                      {item.role === "STAFF" ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleUpdateUser(item.id, {
                              canCollectPayment: !item.canCollectPayment,
                            })
                          }
                          className={`rounded-full px-3 py-1 text-xs font-medium border cursor-pointer ${
                            item.canCollectPayment
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-stone-100 text-stone-600 border-stone-200"
                          }`}
                        >
                          {item.canCollectPayment ? "Authorized" : "Disabled"}
                        </button>
                      ) : item.role === "KITCHEN" ? (
                        <span className="text-xs text-stone-400">
                          Not permitted
                        </span>
                      ) : (
                        <span className="text-xs text-emerald-700 font-medium">
                          Always allowed
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <button
                        type="button"
                        disabled={isSelf || isBusy}
                        onClick={() =>
                          handleUpdateUser(item.id, {
                            isActive: !item.isActive,
                          })
                        }
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium border cursor-pointer disabled:cursor-not-allowed ${
                          item.isActive
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-red-50 text-red-700 border-red-200"
                        }`}
                      >
                        {item.isActive ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Active</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Inactive</span>
                          </>
                        )}
                      </button>
                    </td>
                    <td className="px-6 py-4 text-right space-x-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setResetTarget(item);
                          setResetPassword("");
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 cursor-pointer"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        <span>Reset PW</span>
                      </button>
                      {!isSelf && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setDeleteTarget(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmResetPassword}
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <h3 className="text-lg font-semibold text-stone-900">
              Reset Password for {resetTarget.name}
            </h3>
            <input
              type="password"
              required
              minLength={8}
              value={resetPassword}
              onChange={(e) => setResetPassword(e.target.value)}
              placeholder="New password (min 8 chars)"
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-amber-600 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="rounded-lg border border-stone-300 px-3.5 py-2 text-sm text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyUserId === resetTarget.id}
                className="rounded-lg bg-[#1b1612] px-4 py-2 text-sm font-semibold text-amber-200 hover:bg-stone-800 cursor-pointer"
              >
                Save Password
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Delete Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-semibold text-stone-900">
              Remove Staff Account?
            </h3>
            <p className="text-sm text-stone-600">
              Are you sure you want to deactivate and remove{" "}
              <strong>{deleteTarget.name}</strong> ({deleteTarget.email})? They
              will immediately lose access.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-stone-300 px-3.5 py-2 text-sm text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyUserId === deleteTarget.id}
                onClick={handleConfirmDelete}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 cursor-pointer"
              >
                Confirm Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
