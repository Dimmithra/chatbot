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
} from "lucide-react";

interface CompanySettingsData {
  id: string;
  name: string;
  publicKey: string;
  allowedDomains: string[];
  themeColor: string;
  logoUrl?: string | null;
  welcomeMessage: string;
  contactInfo?: string | null;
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

  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [copiedScript, setCopiedScript] = useState(false);

  const fetchSettings = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/settings");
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
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          logoUrl: logoUrl.trim() || null,
          themeColor,
          welcomeMessage: welcomeMessage.trim(),
          contactInfo: contactInfo.trim() || null,
          allowedDomains,
        }),
      });

      const data = await res.json();
      if (res.ok) {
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
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Logo URL
              </label>
              <input
                type="url"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="https://example.com/logo.png"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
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
