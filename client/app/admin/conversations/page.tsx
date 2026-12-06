"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, ExternalLink } from "lucide-react";
import DataTable, { Column } from "@/components/DataTable";
import { apiGateway } from "@/lib/apiGateway";

interface ConversationRow {
  id: string;
  customerId: string;
  customerName: string;
  customerEmail: string | null;
  customerMobile: string | null;
  startedAt: string;
  endedAt: string | null;
  status: "ACTIVE" | "ENDED";
  pageUrl: string | null;
  questionCount: number;
}

export default function ConversationsPage() {
  const router = useRouter();
  const [sessions, setSessions] = useState<ConversationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const fetchSessions = async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams({
        page: page.toString(),
        limit: "12",
        search,
        status,
        ...(startDate && { startDate }),
        ...(endDate && { endDate }),
      });
      const res = await apiGateway.get(`/api/admin/conversations?${q.toString()}`);
      const data = await res.json();
      if (res.ok) {
        setSessions(data.data);
        setTotalPages(data.pagination.totalPages || 1);
        setTotal(data.pagination.total || 0);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSessions();
  }, [page, status, startDate, endDate]);

  useEffect(() => {
    const t = setTimeout(() => {
      setPage(1);
      fetchSessions();
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const formatDuration = (start: string, end: string | null) => {
    if (!end) return "Ongoing";
    const diffSec = Math.max(
      0,
      Math.round((new Date(end).getTime() - new Date(start).getTime()) / 1000)
    );
    if (diffSec < 60) return `${diffSec}s`;
    const mins = Math.floor(diffSec / 60);
    const secs = diffSec % 60;
    return `${mins}m ${secs}s`;
  };

  const columns: Column<ConversationRow>[] = [
    {
      key: "customer",
      header: "Customer",
      render: (row) => (
        <div>
          <div className="font-semibold text-slate-900">{row.customerName}</div>
          <div className="text-xs text-slate-400">
            {row.customerEmail || row.customerMobile || ""}
          </div>
        </div>
      ),
    },
    {
      key: "startedAt",
      header: "Date & Time",
      render: (row) => (
        <span className="text-xs text-slate-600 whitespace-nowrap">
          {new Date(row.startedAt).toLocaleString([], {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </span>
      ),
    },
    {
      key: "duration",
      header: "Duration",
      render: (row) => (
        <span className="text-xs text-slate-600 font-mono">
          {formatDuration(row.startedAt, row.endedAt)}
        </span>
      ),
    },
    {
      key: "questionCount",
      header: "Questions",
      align: "center",
      render: (row) => (
        <span className="inline-block px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold">
          {row.questionCount}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <span
          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
            row.status === "ACTIVE"
              ? "bg-emerald-50 text-emerald-700"
              : "bg-slate-100 text-slate-600"
          }`}
        >
          {row.status}
        </span>
      ),
    },
    {
      key: "action",
      header: "",
      align: "right",
      render: () => (
        <span className="inline-flex items-center space-x-1 text-xs font-semibold text-blue-600">
          <span>Transcript</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Conversations
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Click any session to inspect the full question & answer transcript ({total} sessions)
        </p>
      </div>

      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-wrap gap-3 items-center">
        <div className="relative w-full sm:flex-1 sm:min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by customer..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
          />
        </div>

        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700"
        >
          <option value="">All Statuses</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="ENDED">ENDED</option>
        </select>

        <div className="flex items-center space-x-2 text-xs">
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-700 text-xs"
          />
          <span className="text-slate-400">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-700 text-xs"
          />
        </div>
      </div>

      <DataTable
        columns={columns}
        data={sessions}
        keyExtractor={(r) => r.id}
        loading={loading}
        page={page}
        totalPages={totalPages}
        onPageChange={setPage}
        onRowClick={(row) => router.push(`/admin/conversations/${row.id}`)}
        emptyTitle="No conversations found"
        emptySubtitle="Conversations will appear here once customers start chatting."
      />
    </div>
  );
}

