"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Mail, Phone, Globe, Clock, User } from "lucide-react";
import Transcript, { TranscriptInteraction } from "@/components/Transcript";
import { apiGateway } from "@/lib/apiGateway";

interface SessionDetail {
  id: string;
  startedAt: string;
  endedAt: string | null;
  status: "ACTIVE" | "ENDED";
  pageUrl: string | null;
}

interface CustomerInfo {
  id: string;
  name: string;
  email: string | null;
  mobile: string | null;
}

export default function ConversationDetailPage() {
  const params = useParams();
  const sessionId = params?.id as string;

  const [session, setSession] = useState<SessionDetail | null>(null);
  const [customer, setCustomer] = useState<CustomerInfo | null>(null);
  const [interactions, setInteractions] = useState<TranscriptInteraction[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!sessionId) return;
    const load = async () => {
      setLoading(true);
      try {
        const res = await apiGateway.get(`/api/admin/conversations/${sessionId}`);
        const data = await res.json();
        if (res.ok) {
          setSession(data.session);
          setCustomer(data.customer);
          setInteractions(data.interactions || []);
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [sessionId]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-28 bg-white rounded-2xl border border-slate-200 animate-pulse" />
        <div className="h-72 bg-white rounded-2xl border border-slate-200 animate-pulse" />
      </div>
    );
  }

  if (!session || !customer) {
    return (
      <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center">
        <p className="text-sm text-slate-600">Conversation not found.</p>
        <Link
          href="/admin/conversations"
          className="mt-3 inline-block text-xs font-semibold text-blue-600 hover:underline"
        >
          Back to Conversations
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/admin/conversations"
          className="inline-flex items-center space-x-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Conversations</span>
        </Link>

        <Link
          href={`/admin/customers/${customer.id}`}
          className="inline-flex items-center space-x-1.5 text-xs font-semibold text-blue-600 hover:underline"
        >
          <User className="w-3.5 h-3.5" />
          <span>View Customer Profile</span>
        </Link>
      </div>

      {/* Session Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2.5">
            <h1 className="text-xl font-bold text-slate-900">
              {customer.name}
            </h1>
            <span
              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                session.status === "ACTIVE"
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              {session.status}
            </span>
          </div>
          <div className="flex flex-wrap gap-3 mt-1.5 text-xs text-slate-500">
            {customer.email && (
              <span className="inline-flex items-center space-x-1">
                <Mail className="w-3.5 h-3.5" />
                <span>{customer.email}</span>
              </span>
            )}
            {customer.mobile && (
              <span className="inline-flex items-center space-x-1">
                <Phone className="w-3.5 h-3.5" />
                <span>{customer.mobile}</span>
              </span>
            )}
            {session.pageUrl && (
              <span className="inline-flex items-center space-x-1 max-w-sm truncate">
                <Globe className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{session.pageUrl}</span>
              </span>
            )}
          </div>
        </div>

        <div className="text-xs text-slate-500 flex items-center space-x-1.5">
          <Clock className="w-4 h-4 text-slate-400" />
          <span>{new Date(session.startedAt).toLocaleString()}</span>
        </div>
      </div>

      {/* Transcript Container */}
      <div className="bg-slate-100/70 p-6 rounded-2xl border border-slate-200/80">
        <Transcript
          customerName={customer.name}
          interactions={interactions}
        />
      </div>
    </div>
  );
}

