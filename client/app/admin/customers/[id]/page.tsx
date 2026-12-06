"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Mail,
  Phone,
  Calendar,
  Globe,
  ChevronDown,
  ChevronUp,
  MessageSquare,
} from "lucide-react";
import Transcript, { TranscriptInteraction } from "@/components/Transcript";
import { apiGateway } from "@/lib/apiGateway";

interface CustomerDetail {
  id: string;
  name: string;
  email: string | null;
  mobile: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  totalChats: number;
}

interface SessionTimelineItem {
  id: string;
  startedAt: string;
  endedAt: string | null;
  pageUrl: string | null;
  status: "ACTIVE" | "ENDED";
  interactions: TranscriptInteraction[];
}

export default function CustomerDetailPage() {
  const params = useParams();
  const customerId = params?.id as string;

  const [customer, setCustomer] = useState<CustomerDetail | null>(null);
  const [sessions, setSessions] = useState<SessionTimelineItem[]>([]);
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!customerId) return;
    const load = async () => {
      setLoading(true);
      try {
        const res = await apiGateway.get(`/api/admin/customers/${customerId}`);
        const data = await res.json();
        if (res.ok) {
          setCustomer(data.customer);
          setSessions(data.sessions || []);
          if (data.sessions?.length > 0) {
            setExpandedIds([data.sessions[0].id]);
          }
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [customerId]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-36 bg-white rounded-2xl border border-slate-200 animate-pulse" />
        <div className="h-64 bg-white rounded-2xl border border-slate-200 animate-pulse" />
      </div>
    );
  }

  if (!customer) {
    return (
      <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center">
        <p className="text-sm text-slate-600">Customer not found.</p>
        <Link
          href="/admin/customers"
          className="mt-3 inline-block text-xs font-semibold text-blue-600 hover:underline"
        >
          Back to Customers
        </Link>
      </div>
    );
  }

  const latestPageUrl = sessions.find((s) => s.pageUrl)?.pageUrl;

  return (
    <div className="space-y-6">
      <Link
        href="/admin/customers"
        className="inline-flex items-center space-x-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Customers</span>
      </Link>

      {/* Profile Card */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center space-x-4">
            <div className="w-14 h-14 rounded-2xl bg-blue-600 text-white text-xl font-bold flex items-center justify-center shrink-0">
              {customer.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">
                {customer.name}
              </h1>
              <div className="flex flex-wrap gap-3 mt-1.5 text-xs text-slate-600">
                {customer.email && (
                  <span className="inline-flex items-center space-x-1">
                    <Mail className="w-3.5 h-3.5 text-slate-400" />
                    <span>{customer.email}</span>
                  </span>
                )}
                {customer.mobile && (
                  <span className="inline-flex items-center space-x-1">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>{customer.mobile}</span>
                  </span>
                )}
                {latestPageUrl && (
                  <span className="inline-flex items-center space-x-1 max-w-xs truncate">
                    <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{latestPageUrl}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 text-xs">
            <div className="px-3.5 py-2 bg-slate-50 rounded-xl border border-slate-200">
              <div className="text-slate-400 font-medium">First Seen</div>
              <div className="font-semibold text-slate-800 mt-0.5">
                {new Date(customer.firstSeenAt).toLocaleDateString()}
              </div>
            </div>
            <div className="px-3.5 py-2 bg-slate-50 rounded-xl border border-slate-200">
              <div className="text-slate-400 font-medium">Last Seen</div>
              <div className="font-semibold text-slate-800 mt-0.5">
                {new Date(customer.lastSeenAt).toLocaleDateString()}
              </div>
            </div>
            <div className="px-3.5 py-2 bg-blue-50 rounded-xl border border-blue-100">
              <div className="text-blue-500 font-medium">Total Chats</div>
              <div className="font-bold text-blue-700 mt-0.5">
                {customer.totalChats}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Sessions Timeline */}
      <div className="space-y-4">
        <h2 className="text-base font-bold text-slate-900">
          Chat Sessions Timeline ({sessions.length})
        </h2>

        {sessions.map((s) => {
          const isExpanded = expandedIds.includes(s.id);
          return (
            <div
              key={s.id}
              className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden"
            >
              <button
                type="button"
                onClick={() => toggleExpand(s.id)}
                className="w-full px-6 py-4 flex items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors text-left"
              >
                <div className="flex items-center space-x-3">
                  <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                    <MessageSquare className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900 flex items-center space-x-2">
                      <span>
                        {new Date(s.startedAt).toLocaleString([], {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          s.status === "ACTIVE"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {s.status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {s.interactions.length} question
                      {s.interactions.length === 1 ? "" : "s"} selected
                      {s.pageUrl ? ` • ${s.pageUrl}` : ""}
                    </div>
                  </div>
                </div>

                {isExpanded ? (
                  <ChevronUp className="w-5 h-5 text-slate-400" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-slate-400" />
                )}
              </button>

              {isExpanded && (
                <div className="px-6 py-5 border-t border-slate-100 bg-slate-50/60">
                  <Transcript
                    customerName={customer.name}
                    interactions={s.interactions}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

