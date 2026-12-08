"use client";

import React, { useEffect, useState } from "react";
import {
  Building,
  Plus,
  RefreshCw,
  CheckCircle,
  XCircle,
  Users,
  HelpCircle,
  MessageSquare,
  AlertCircle,
  X,
  Key,
  Trash2,
  Eye,
  EyeOff,
} from "lucide-react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { apiGateway } from "@/lib/apiGateway";

interface CompanyItem {
  id: string;
  name: string;
  publicKey: string;
  themeColor: string;
  isActive: boolean;
  createdAt: string;
  users: Array<{ id: string; name: string; email: string }>;
  stats: {
    faqCount: number;
    sessionCount: number;
    unansweredCount: number;
  };
}

export default function CompaniesManagementPage() {
  const { data: session } = useSession();
  const router = useRouter();

  const [companies, setCompanies] = useState<CompanyItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Create Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [themeColor, setThemeColor] = useState("#2563EB");
  const [allowedDomains, setAllowedDomains] = useState("localhost, 127.0.0.1");
  const [welcomeMessage, setWelcomeMessage] = useState(
    "Welcome to our support chat! Fill in your details below to start."
  );

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CompanyItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const role = (session?.user as any)?.role;

  const fetchCompanies = async () => {
    setLoading(true);
    try {
      const res = await apiGateway.get("/api/admin/companies");
      const data = await res.json();
      if (res.ok) {
        setCompanies(data.companies);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (role && role !== "SUPER_ADMIN") {
      router.push("/admin");
      return;
    }
    fetchCompanies();
  }, [role]);

  // Toggle company active (Super Admin only)
  const handleToggleActive = async (c: CompanyItem) => {
    if (role !== "SUPER_ADMIN") return;
    try {
      await apiGateway.put(`/api/admin/companies/${c.id}`, {
        isActive: !c.isActive,
      });
      fetchCompanies();
    } catch (e) {
      console.error(e);
    }
  };

  // Delete company permanently (Super Admin only)
  const handleDeleteCompany = async () => {
    if (role !== "SUPER_ADMIN" || !deleteTarget) return;
    setDeleting(true);
    try {
      const res = await apiGateway.delete(`/api/admin/companies/${deleteTarget.id}`);
      if (res.ok) {
        setDeleteTarget(null);
        fetchCompanies();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setDeleting(false);
    }
  };

  // Submit Create Company
  const handleCreateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    setSubmitting(true);

    try {
      const domainsList = allowedDomains
        .split(/[,;\n]/)
        .map((d) => d.trim())
        .filter((d) => d.length > 0);

      const res = await apiGateway.post("/api/admin/companies", {
        name: name.trim(),
        adminName: adminName.trim(),
        adminEmail: adminEmail.trim(),
        adminPassword,
        themeColor,
        allowedDomains: domainsList.length > 0 ? domainsList : ["localhost"],
        welcomeMessage: welcomeMessage.trim(),
      });

      const data = await res.json();
      if (res.ok) {
        setIsModalOpen(false);
        fetchCompanies();
      } else {
        setFormError(data.error || "Failed to create company.");
      }
    } catch {
      setFormError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Tenant Companies Management
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Super Admin control: Provision new client companies, generate API keys, and manage tenant accounts
          </p>
        </div>

        <button
          onClick={() => {
            setName("");
            setAdminName("");
            setAdminEmail("");
            setAdminPassword("");
            setFormError("");
            setIsModalOpen(true);
          }}
          className="inline-flex items-center space-x-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-sm transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>Provision New Company</span>
        </button>
      </div>

      {/* Companies List */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-20 flex justify-center items-center">
            <RefreshCw className="w-7 h-7 animate-spin text-blue-600" />
          </div>
        ) : companies.length === 0 ? (
          <div className="py-16 text-center text-slate-500 text-sm">
            No companies found. Create your first company above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-3.5 px-6">Company</th>
                  <th className="py-3.5 px-4">Public Embedding Key</th>
                  <th className="py-3.5 px-4">Assigned Admins</th>
                  <th className="py-3.5 px-4 text-center">Stats</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {companies.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-4 px-6 font-semibold text-slate-900 whitespace-nowrap">
                      <div className="flex items-center space-x-3">
                        <div
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-white font-bold text-xs"
                          style={{ backgroundColor: c.themeColor || "#2563EB" }}
                        >
                          {c.name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="font-semibold text-slate-900">{c.name}</div>
                          <div className="text-[11px] text-slate-400">
                            Created {new Date(c.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-4 px-4 whitespace-nowrap">
                      <span className="inline-flex items-center space-x-1 px-2.5 py-1 bg-slate-100 text-slate-700 font-mono text-xs rounded-md">
                        <Key className="w-3 h-3 text-slate-400" />
                        <span>{c.publicKey}</span>
                      </span>
                    </td>

                    <td className="py-4 px-4 whitespace-nowrap">
                      <div className="space-y-0.5">
                        {c.users.map((u) => (
                          <div key={u.id} className="text-xs text-slate-700">
                            <b>{u.name}</b> <span className="text-slate-400">({u.email})</span>
                          </div>
                        ))}
                      </div>
                    </td>

                    <td className="py-4 px-4 whitespace-nowrap text-center">
                      <div className="flex items-center justify-center space-x-3 text-xs text-slate-600">
                        <span title="FAQs count" className="flex items-center space-x-0.5">
                          <HelpCircle className="w-3.5 h-3.5 text-blue-500" />
                          <span>{c.stats.faqCount}</span>
                        </span>
                        <span title="Chat sessions count" className="flex items-center space-x-0.5">
                          <MessageSquare className="w-3.5 h-3.5 text-indigo-500" />
                          <span>{c.stats.sessionCount}</span>
                        </span>
                      </div>
                    </td>

                    <td className="py-4 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                          c.isActive
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-red-50 text-red-700"
                        }`}
                      >
                        {c.isActive ? (
                          <>
                            <CheckCircle className="w-3 h-3" />
                            <span>Active</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="w-3 h-3" />
                            <span>Disabled</span>
                          </>
                        )}
                      </span>
                    </td>

                    <td className="py-4 px-6 text-right whitespace-nowrap">
                      {role === "SUPER_ADMIN" && (
                        <div className="inline-flex items-center justify-end space-x-2">
                          <button
                            onClick={() => handleToggleActive(c)}
                            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                          >
                            {c.isActive ? "Deactivate" : "Activate"}
                          </button>
                          <button
                            onClick={() => setDeleteTarget(c)}
                            aria-label={`Delete ${c.name}`}
                            className="inline-flex items-center space-x-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-red-50 hover:bg-red-100 text-red-600 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* CREATE COMPANY MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 sm:p-8 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-5">
              <h2 className="text-lg font-bold text-slate-900">
                Provision New Tenant Company
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-600 flex items-start space-x-2">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleCreateCompany} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Company Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Globex Corporation"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                    Admin Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    placeholder="e.g. John Doe"
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                    Admin Email <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="admin@globex.com"
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Initial Password <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={8}
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full pl-3.5 pr-11 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    title={showPassword ? "Hide password" : "Show password"}
                    className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-400 hover:text-slate-700 transition-colors"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Allowed Domains (comma-separated)
                </label>
                <input
                  type="text"
                  value={allowedDomains}
                  onChange={(e) => setAllowedDomains(e.target.value)}
                  placeholder="globex.com, localhost"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-sm transition-all flex items-center space-x-1.5 disabled:opacity-60"
                >
                  {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Create Company & Admin</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE COMPANY CONFIRM MODAL (SUPER ADMIN ONLY) */}
      {deleteTarget && role === "SUPER_ADMIN" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl text-center">
            <div className="w-12 h-12 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-2">
              Delete &ldquo;{deleteTarget.name}&rdquo;?
            </h3>
            <p className="text-xs text-slate-500 mb-6 leading-relaxed">
              This will permanently delete this company along with its admin accounts, FAQs, customers, and chat history. This action cannot be undone.
            </p>
            <div className="flex space-x-3">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteCompany}
                className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-xl inline-flex items-center justify-center space-x-1.5 disabled:opacity-60"
              >
                {deleting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>Delete Company</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

