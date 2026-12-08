"use client";

import React, { useEffect, useState } from "react";
import {
  Save,
  Copy,
  Check,
  Globe,
  X,
  RefreshCw,
  AlertCircle,
  Eye,
  Mail,
  MessageCircle,
  Clock,
  Send,
  Upload,
  Trash2,
  Building2,
} from "lucide-react";
import { apiGateway } from "@/lib/apiGateway";

interface CompanySettingsData {
  id: string;
  name: string;
  publicKey: string;
  allowedDomains: string[];
  themeColor: string;
  logoUrl?: string | null;
  welcomeMessage: string;
  contactInfo?: string | null;
  dailyEmailEnabled?: boolean;
  reportEmail?: string | null;
  dailyWhatsappEnabled?: boolean;
  reportWhatsapp?: string | null;
  reportIntervalHours?: number;
  lastReportSentAt?: string | null;
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<CompanySettingsData | null>(null);
  const [embedScript, setEmbedScript] = useState("");
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [themeColor, setThemeColor] = useState("#2563EB");
  const [welcomeMessage, setWelcomeMessage] = useState("");
  const [contactInfo, setContactInfo] = useState("");
  const [allowedDomains, setAllowedDomains] = useState<string[]>([]);
  const [newDomain, setNewDomain] = useState("");

  const [dailyEmailEnabled, setDailyEmailEnabled] = useState(false);
  const [reportEmail, setReportEmail] = useState("");
  const [dailyWhatsappEnabled, setDailyWhatsappEnabled] = useState(false);
  const [reportWhatsapp, setReportWhatsapp] = useState("");
  const [reportIntervalHours, setReportIntervalHours] = useState(24);
  const [lastReportSentAt, setLastReportSentAt] = useState<string | null>(null);
  const [sendingReport, setSendingReport] = useState(false);
  const [waShareUrl, setWaShareUrl] = useState<string | null>(null);
  const [previewKey, setPreviewKey] = useState(0);

  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [copiedScript, setCopiedScript] = useState(false);

  const fetchSettings = async () => {
    setLoading(true);
    try {
      const res = await apiGateway.get("/api/admin/settings");
      const data = await res.json();
      if (res.ok && data.company) {
        setSettings(data.company);
        setEmbedScript(data.embedScript);
        setName(data.company.name || "");
        setLogoUrl(data.company.logoUrl || "");
        setThemeColor(data.company.themeColor || "#2563EB");
        setWelcomeMessage(data.company.welcomeMessage || "");
        setContactInfo(data.company.contactInfo || "");
        setAllowedDomains(data.company.allowedDomains || ["localhost"]);
        setDailyEmailEnabled(Boolean(data.company.dailyEmailEnabled));
        setReportEmail(data.company.reportEmail || "");
        setDailyWhatsappEnabled(Boolean(data.company.dailyWhatsappEnabled));
        setReportWhatsapp(data.company.reportWhatsapp || "");
        setReportIntervalHours(data.company.reportIntervalHours || 24);
        setLastReportSentAt(data.company.lastReportSentAt || null);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleAddDomain = () => {
    const trimmed = newDomain.trim().toLowerCase();
    if (trimmed && !allowedDomains.includes(trimmed)) {
      setAllowedDomains([...allowedDomains, trimmed]);
      setNewDomain("");
    }
  };

  const handleRemoveDomain = (domain: string) => {
    setAllowedDomains(allowedDomains.filter((d) => d !== domain));
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMessage(null);
    setErrorMessage("");

    try {
      const res = await apiGateway.put("/api/admin/settings", {
        name: name.trim(),
        logoUrl: logoUrl.trim() || null,
        themeColor,
        welcomeMessage: welcomeMessage.trim(),
        contactInfo: contactInfo.trim() || null,
        allowedDomains,
        dailyEmailEnabled,
        reportEmail: reportEmail.trim() || null,
        dailyWhatsappEnabled,
        reportWhatsapp: reportWhatsapp.trim() || null,
        reportIntervalHours: Number(reportIntervalHours) || 24,
      });

      const data = await res.json();
      if (res.ok) {
        setPreviewKey((k) => k + 1);
        setStatusMessage("Settings updated successfully!");
        setTimeout(() => setStatusMessage(null), 3000);
      } else {
        setErrorMessage(data.error || "Failed to update settings.");
      }
    } catch {
      setErrorMessage("Network error while saving settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleSendReportNow = async () => {
    setSendingReport(true);
    setStatusMessage(null);
    setErrorMessage("");
    setWaShareUrl(null);
    try {
      const res = await apiGateway.post("/api/admin/settings/send-report", {});
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || "Failed to send chat report.");
        return;
      }
      setLastReportSentAt(data.result?.sentAt || new Date().toISOString());

      const waUrl = data.result?.whatsapp?.waMeUrl;
      const waStatus = data.result?.whatsapp?.status;
      if (waUrl && waStatus === "ready_wa_link") {
        setWaShareUrl(waUrl);
        window.open(waUrl, "_blank", "noopener,noreferrer");
      }

      setStatusMessage(
        `Chat report prepared (${data.result?.sessionCount ?? 0} chats).`
      );
      setTimeout(() => setStatusMessage(null), 4000);
    } catch {
      setErrorMessage("Network error while sending chat report.");
    } finally {
      setSendingReport(false);
    }
  };

  const handleProfileImageUpload = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setErrorMessage("Please upload a valid image file (PNG, JPG, WEBP, SVG).");
      return;
    }

    setErrorMessage("");

    if (file.type === "image/svg+xml") {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          setLogoUrl(reader.result);
        }
      };
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 256;
        let width = img.width;
        let height = img.height;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL("image/png");
          setLogoUrl(dataUrl);
        } else if (typeof reader.result === "string") {
          setLogoUrl(reader.result);
        }
      };
      if (typeof reader.result === "string") {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 2000);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <RefreshCw className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  const presetColors = [
    "#2563EB",
    "#7C3AED",
    "#059669",
    "#DC2626",
    "#D97706",
    "#0F172A",
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Company Settings & Widget Embed
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Customize branding, contact info, allowed domains, and copy your WordPress embed script
        </p>
      </div>

      {statusMessage && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs font-semibold text-emerald-800 flex items-center space-x-2">
          <Check className="w-4 h-4 text-emerald-600" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-2xl text-xs font-semibold text-red-800 flex items-center space-x-2">
          <AlertCircle className="w-4 h-4 text-red-600" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-6">
          <form
            onSubmit={handleSaveSettings}
            className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs space-y-5"
          >
            <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
              Branding & Identity
            </h2>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Company Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                Profile Picture / Company Logo
              </label>
              <div className="flex flex-wrap items-center gap-4 p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <div
                  className="w-16 h-16 rounded-2xl flex items-center justify-center text-white font-bold text-lg shadow-sm overflow-hidden shrink-0 border border-slate-200"
                  style={{ backgroundColor: themeColor }}
                >
                  {logoUrl ? (
                    <img
                      src={logoUrl}
                      alt={name || "Company logo"}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Building2 className="w-7 h-7 text-white" />
                  )}
                </div>

                <div className="flex-1 min-w-[180px] space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl text-xs font-semibold cursor-pointer shadow-xs transition-colors">
                      <Upload className="w-3.5 h-3.5 text-blue-600" />
                      <span>Upload Profile Picture</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                        onChange={handleProfileImageUpload}
                        className="hidden"
                      />
                    </label>

                    {logoUrl && (
                      <button
                        type="button"
                        onClick={() => setLogoUrl("")}
                        className="inline-flex items-center space-x-1 px-3 py-2 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl text-xs font-semibold transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Saved as Base64 in the database and shown on the chat widget cover page.
                  </p>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Chat Theme Color
              </label>
              <div className="flex items-center space-x-3">
                <input
                  type="color"
                  value={themeColor}
                  onChange={(e) => setThemeColor(e.target.value)}
                  className="w-10 h-10 rounded-xl border border-slate-300 cursor-pointer p-0.5"
                />
                <input
                  type="text"
                  value={themeColor}
                  onChange={(e) => setThemeColor(e.target.value)}
                  className="w-32 px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono uppercase"
                />
                <div className="flex items-center space-x-1.5">
                  {presetColors.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setThemeColor(hex)}
                      className="w-7 h-7 rounded-full border border-white shadow-xs transition-transform hover:scale-110"
                      style={{ backgroundColor: hex }}
                      aria-label={`Select color ${hex}`}
                    />
                  ))}
                </div>
              </div>
            </div>

            <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3 pt-3">
              Messaging & Contact Info
            </h2>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Welcome Message (Contact Form) <span className="text-red-500">*</span>
              </label>
              <textarea
                required
                rows={2}
                value={welcomeMessage}
                onChange={(e) => setWelcomeMessage(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Contact Info (Shown in footer & after &quot;No&quot; feedback)
              </label>
              <input
                type="text"
                value={contactInfo}
                onChange={(e) => setContactInfo(e.target.value)}
                placeholder="Email: support@example.com | Phone: +1 (800) 555-0199"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3 pt-3">
              Security: Allowed Domains
            </h2>

            <div>
              <p className="text-xs text-slate-500 mb-2">
                Only websites hosted on these domains can embed your chat widget. Use{" "}
                <code className="bg-slate-100 px-1 py-0.5 rounded font-mono">*</code> to allow all.
              </p>
              <div className="flex gap-2 mb-2">
                <input
                  type="text"
                  value={newDomain}
                  onChange={(e) => setNewDomain(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddDomain();
                    }
                  }}
                  placeholder="e.g. example.com or localhost"
                  className="flex-1 px-3.5 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={handleAddDomain}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl"
                >
                  Add Domain
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5 p-2 bg-slate-50 border border-slate-200 rounded-xl min-h-[40px]">
                {allowedDomains.map((d, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center space-x-1.5 bg-white border border-slate-200 text-slate-700 text-xs px-2.5 py-1 rounded-lg shadow-xs"
                  >
                    <Globe className="w-3.5 h-3.5 text-blue-600" />
                    <span>{d}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveDomain(d)}
                      className="text-slate-400 hover:text-red-500 pl-1"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3 pt-3">
              Daily Customer Chat Reports (Email & WhatsApp)
            </h2>

            <div className="space-y-4">
              {/* Email Report Switch + Manual Input */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center space-x-2.5">
                    <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                      <Mail className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        Email Chat Reports
                      </div>
                      <div className="text-xs text-slate-500">
                        Automatically share customer chat details via email
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={dailyEmailEnabled}
                    onClick={() => setDailyEmailEnabled((v) => !v)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                      dailyEmailEnabled ? "bg-blue-600" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                        dailyEmailEnabled ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>

                {dailyEmailEnabled && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Target Email Address
                    </label>
                    <input
                      type="email"
                      value={reportEmail}
                      onChange={(e) => setReportEmail(e.target.value)}
                      placeholder="owner@company.com"
                      className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                )}
              </div>

              {/* WhatsApp Report Switch + Manual Input */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center space-x-2.5">
                    <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                      <MessageCircle className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        WhatsApp Chat Reports
                      </div>
                      <div className="text-xs text-slate-500">
                        Automatically send customer chat details to WhatsApp
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={dailyWhatsappEnabled}
                    onClick={() => setDailyWhatsappEnabled((v) => !v)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                      dailyWhatsappEnabled ? "bg-emerald-600" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                        dailyWhatsappEnabled ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>

                {dailyWhatsappEnabled && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Target WhatsApp Number (with country code)
                    </label>
                    <input
                      type="tel"
                      value={reportWhatsapp}
                      onChange={(e) => setReportWhatsapp(e.target.value)}
                      placeholder="+14155550123"
                      className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                )}
              </div>

              {/* Hourly Frequency per day */}
              {(dailyEmailEnabled || dailyWhatsappEnabled) && (
                <div className="space-y-3">
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center space-x-2.5">
                      <Clock className="w-4 h-4 text-slate-500 shrink-0" />
                      <div>
                        <div className="text-xs font-semibold text-slate-800">
                          Send Frequency (Hours per day)
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {lastReportSentAt
                            ? `Last sent: ${new Date(lastReportSentAt).toLocaleString()}`
                            : "No automated report sent yet"}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2">
                      <select
                        value={reportIntervalHours}
                        onChange={(e) =>
                          setReportIntervalHours(Number(e.target.value))
                        }
                        className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-700"
                      >
                        <option value={1}>Every 1 hour</option>
                        <option value={2}>Every 2 hours</option>
                        <option value={4}>Every 4 hours</option>
                        <option value={6}>Every 6 hours</option>
                        <option value={8}>Every 8 hours</option>
                        <option value={12}>Every 12 hours</option>
                        <option value={24}>Every 24 hours (Daily)</option>
                      </select>

                      <button
                        type="button"
                        disabled={sendingReport}
                        onClick={handleSendReportNow}
                        className="inline-flex items-center space-x-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl disabled:opacity-50 shrink-0"
                      >
                        {sendingReport ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        <span>Send Now</span>
                      </button>
                    </div>
                  </div>

                  {waShareUrl && (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-3">
                      <span className="text-xs text-emerald-800 font-medium">
                        WhatsApp message ready for {reportWhatsapp}
                      </span>
                      <a
                        href={waShareUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shrink-0"
                      >
                        Open WhatsApp
                      </a>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-100 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl shadow-sm transition-all flex items-center space-x-2 disabled:opacity-60"
              >
                {saving ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>Save Settings</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="bg-slate-900 text-slate-100 p-6 rounded-2xl shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase font-bold tracking-wider text-slate-400">
                WordPress Script Embed
              </span>
              <button
                onClick={() => copyToClipboard(embedScript)}
                className="inline-flex items-center space-x-1 text-xs text-blue-400 hover:text-blue-300 font-medium"
              >
                {copiedScript ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-400">Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Code</span>
                  </>
                )}
              </button>
            </div>

            <pre className="bg-slate-950 p-3 rounded-xl text-xs font-mono overflow-x-auto text-emerald-400 border border-slate-800 leading-relaxed">
              {embedScript}
            </pre>

            <div className="text-[11px] text-slate-400">
              Paste this tag into your WordPress footer or via the <b>WPCode</b> plugin.
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Eye className="w-4 h-4 text-blue-600" />
                <h3 className="font-bold text-slate-900 text-sm">
                  Live Widget Preview
                </h3>
              </div>
              <span className="text-[11px] text-slate-400 font-mono">
                {settings?.publicKey}
              </span>
            </div>

            {settings?.publicKey && (
              <div className="border border-slate-200 rounded-xl overflow-hidden shadow-inner bg-slate-100">
                <iframe
                  key={previewKey}
                  src={`/widget/${settings.publicKey}`}
                  className="w-full h-[560px] border-none"
                  title="Live Widget Preview"
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
