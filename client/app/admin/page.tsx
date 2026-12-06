"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Users,
  MessageSquare,
  HelpCircle,
  ThumbsUp,
  UserPlus,
  TrendingUp,
  RefreshCw,
  ArrowUpRight,
  Calendar,
} from "lucide-react";
import StatCard from "@/components/StatCard";
import { apiGateway } from "@/lib/apiGateway";

interface DashboardData {
  metrics: {
    totalCustomers: number;
    totalChats: number;
    totalQuestionsAsked: number;
    helpfulPercentage: number;
    helpfulTotalCount: number;
    newCustomersToday: number;
  };
  topQuestions: Array<{
    question: string;
    askCount: number;
  }>;
  chatsPerDay: Array<{
    date: string;
    count: number;
  }>;
  recentCustomers: Array<{
    id: string;
    name: string;
    email: string | null;
    mobile: string | null;
    totalChats: number;
    questionsAsked: number;
    lastSeenAt: string;
  }>;
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchDashboard = async () => {
    setLoading(true);
    try {
      const res = await apiGateway.get("/api/admin/dashboard");
      const json = await res.json();
      if (res.ok) {
        setData(json);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-28 bg-white rounded-2xl border border-slate-200 animate-pulse" />
          ))}
        </div>
        <div className="h-64 bg-white rounded-2xl border border-slate-200 animate-pulse" />
      </div>
    );
  }

  const m = data?.metrics || {
    totalCustomers: 0,
    totalChats: 0,
    totalQuestionsAsked: 0,
    helpfulPercentage: 0,
    helpfulTotalCount: 0,
    newCustomersToday: 0,
  };

  const maxDailyCount = Math.max(
    ...(data?.chatsPerDay?.map((d) => d.count) || [1]),
    5
  );

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Analytics & Overview
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Customer engagement, selected questions, and helpfulness metrics
          </p>
        </div>
        <button
          onClick={fetchDashboard}
          disabled={loading}
          className="inline-flex items-center space-x-2 px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl shadow-xs transition-colors self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* 5 Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard
          label="Total Customers"
          value={m.totalCustomers.toLocaleString()}
          subtitle="Unique contacts"
          icon={<Users className="w-5 h-5" />}
          accentClass="bg-blue-50 text-blue-600"
        />
        <StatCard
          label="Total Chats"
          value={m.totalChats.toLocaleString()}
          subtitle="Widget sessions"
          icon={<MessageSquare className="w-5 h-5" />}
          accentClass="bg-indigo-50 text-indigo-600"
        />
        <StatCard
          label="Questions Asked"
          value={m.totalQuestionsAsked.toLocaleString()}
          subtitle="Total selections"
          icon={<HelpCircle className="w-5 h-5" />}
          accentClass="bg-violet-50 text-violet-600"
        />
        <StatCard
          label="Helpful Rate"
          value={`${m.helpfulPercentage}%`}
          subtitle={`${m.helpfulTotalCount} rated`}
          icon={<ThumbsUp className="w-5 h-5" />}
          accentClass="bg-emerald-50 text-emerald-600"
        />
        <StatCard
          label="New Today"
          value={m.newCustomersToday.toLocaleString()}
          subtitle="Customers today"
          icon={<UserPlus className="w-5 h-5" />}
          accentClass="bg-amber-50 text-amber-600"
        />
      </div>

      {/* 30-Day Activity Chart */}
      <div className="bg-white p-6 sm:p-7 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center space-x-2">
            <TrendingUp className="w-5 h-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">
              Chats Per Day (Last 30 Days)
            </h2>
          </div>
          <div className="flex items-center space-x-1.5 text-xs text-slate-500">
            <Calendar className="w-4 h-4 text-slate-400" />
            <span>Daily Sessions</span>
          </div>
        </div>

        <div className="pt-4 pb-2">
          <div className="h-44 flex items-end gap-1 sm:gap-2 justify-between">
            {data?.chatsPerDay.map((item, idx) => {
              const heightPercent = Math.max(
                4,
                Math.round((item.count / maxDailyCount) * 100)
              );
              return (
                <div
                  key={idx}
                  className="flex-1 flex flex-col items-center group relative h-full justify-end"
                >
                  <div className="absolute -top-9 opacity-0 group-hover:opacity-100 transition-opacity bg-slate-900 text-white text-[11px] font-mono px-2 py-1 rounded shadow-lg pointer-events-none whitespace-nowrap z-20">
                    {item.date}: {item.count}
                  </div>
                  <div
                    style={{ height: `${heightPercent}%` }}
                    className="w-full bg-blue-100 hover:bg-blue-600 transition-colors rounded-t-sm"
                  />
                </div>
              );
            })}
          </div>
          <div className="flex justify-between text-[10px] text-slate-400 mt-3 pt-2 border-t border-slate-100 font-mono">
            <span>{data?.chatsPerDay[0]?.date}</span>
            <span>{data?.chatsPerDay[14]?.date}</span>
            <span>{data?.chatsPerDay[data.chatsPerDay.length - 1]?.date}</span>
          </div>
        </div>
      </div>

      {/* Bottom Grid: Top 5 Questions + Recent Customers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top 5 Selected Questions */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-base font-bold text-slate-900">
              Most Selected Questions (Top 5)
            </h2>
            <Link
              href="/admin/questions"
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center space-x-1"
            >
              <span>Manage Questions</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="divide-y divide-slate-100">
            {data?.topQuestions && data.topQuestions.length > 0 ? (
              data.topQuestions.map((q, idx) => (
                <div
                  key={idx}
                  className="py-3 flex items-center justify-between gap-4 first:pt-0 last:pb-0"
                >
                  <div className="flex items-center space-x-3 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-600 text-xs font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <p className="text-sm font-medium text-slate-800 truncate">
                      {q.question}
                    </p>
                  </div>
                  <span className="text-xs font-bold bg-blue-50 text-blue-700 px-2.5 py-1 rounded-full shrink-0">
                    {q.askCount}x
                  </span>
                </div>
              ))
            ) : (
              <div className="py-8 text-center text-xs text-slate-400">
                No questions selected yet.
              </div>
            )}
          </div>
        </div>

        {/* Recent Customers */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-base font-bold text-slate-900">
              Recent Customers
            </h2>
            <Link
              href="/admin/customers"
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center space-x-1"
            >
              <span>View All</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="divide-y divide-slate-100">
            {data?.recentCustomers && data.recentCustomers.length > 0 ? (
              data.recentCustomers.map((c) => (
                <Link
                  key={c.id}
                  href={`/admin/customers/${c.id}`}
                  className="py-3 flex items-center justify-between gap-4 first:pt-0 last:pb-0 hover:bg-slate-50/60 rounded-lg px-2 -mx-2 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {c.name}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {c.email || c.mobile || "No contact"}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-semibold text-slate-700">
                      {c.questionsAsked} Qs • {c.totalChats} chats
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {new Date(c.lastSeenAt).toLocaleDateString()}
                    </div>
                  </div>
                </Link>
              ))
            ) : (
              <div className="py-8 text-center text-xs text-slate-400">
                No customers recorded yet.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
