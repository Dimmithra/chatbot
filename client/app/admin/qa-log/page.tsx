"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Search, Download, ThumbsUp, ThumbsDown } from "lucide-react";
import DataTable, { Column } from "@/components/DataTable";
import { apiGateway } from "@/lib/apiGateway";

interface QaLogRow {
  id: string;
  sessionId: string;
  customerId: string;
  customerName: string;
  customerEmail: string | null;
  customerMobile: string | null;
  questionText: string;
  answers: string[];
  helpful: boolean | null;
  createdAt: string;
}

export default function QaLogPage() {
  const [rows, setRows] = useState<QaLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [customerSearch, setCustomerSearch] = useState("");
  const [questionSearch, setQuestionSearch] = useState("");
  const [helpfulFilter, setHelpfulFilter] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const fetchLog = async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams({
        page: page.toString(),
        limit: "15",
        customer: customerSearch,
        question: questionSearch,
        helpful: helpfulFilter,
        ...(startDate && { startDate }),
        ...(endDate && { endDate }),
      });
      const res = await apiGateway.get(`/api/admin/qa-log?${q.toString()}`);
      const data = await res.json();
      if (res.ok) {
        setRows(data.data);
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
    fetchLog();
  }, [page, helpfulFilter, startDate, endDate]);

  useEffect(() => {
    const t = setTimeout(() => {
      setPage(1);
      fetchLog();
    }, 350);
    return () => clearTimeout(t);
  }, [customerSearch, questionSearch]);

  const exportUrl = apiGateway.url(
    `/api/admin/qa-log/export?${new URLSearchParams({
      customer: customerSearch,
      question: questionSearch,
      helpful: helpfulFilter,
      ...(startDate && { startDate }),
      ...(endDate && { endDate }),
    }).toString()}`
  );

  const columns: Column<QaLogRow>[] = [
    {
      key: "customer",
      header: "Customer",
      render: (row) => (
        <Link
          href={`/admin/customers/${row.customerId}`}
          className="hover:underline"
        >
          <div className="font-semibold text-slate-900">{row.customerName}</div>
          <div className="text-[11px] text-slate-400">
            {row.customerEmail || row.customerMobile || ""}
          </div>
        </Link>
      ),
    },
    {
      key: "question",
      header: "Question Selected",
      render: (row) => (
        <div className="font-medium text-slate-800 max-w-xs">
          {row.questionText}
        </div>
      ),
    },
    {
      key: "answers",
      header: "Answers Shown",
      render: (row) => (
        <div className="space-y-1 max-w-md">
          {row.answers.map((ans, idx) => (
            <div
              key={idx}
              className="text-xs text-slate-600 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-100"
            >
              {ans}
            </div>
          ))}
        </div>
      ),
    },
    {
      key: "helpful",
      header: "Helpful",
      align: "center",
      render: (row) => {
        if (row.helpful === true) {
          return (
            <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
              <ThumbsUp className="w-3 h-3" />
              <span>Yes</span>
            </span>
          );
        }
        if (row.helpful === false) {
          return (
            <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 text-xs font-semibold">
              <ThumbsDown className="w-3 h-3" />
              <span>No</span>
            </span>
          );
        }
        return <span className="text-xs text-slate-400">—</span>;
      },
    },
    {
      key: "createdAt",
      header: "Date",
      align: "right",
      render: (row) => (
        <span className="text-xs text-slate-500 whitespace-nowrap">
          {new Date(row.createdAt).toLocaleString([], {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Questions & Answers Log
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Immutable snapshot log of every question selected and answers shown ({total} records)
          </p>
        </div>

        <a
          href={exportUrl}
          download
          className="inline-flex items-center space-x-1.5 px-4 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl shadow-xs transition-colors self-start sm:self-auto"
        >
          <Download className="w-4 h-4 text-slate-500" />
          <span>Export CSV</span>
        </a>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-wrap gap-3 items-center">
        <div className="relative w-full sm:flex-1 sm:min-w-[180px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
          <input
            type="text"
            value={customerSearch}
            onChange={(e) => setCustomerSearch(e.target.value)}
            placeholder="Filter by customer..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
          />
        </div>

        <div className="relative w-full sm:flex-1 sm:min-w-[180px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
          <input
            type="text"
            value={questionSearch}
            onChange={(e) => setQuestionSearch(e.target.value)}
            placeholder="Filter by question..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
          />
        </div>

        <select
          value={helpfulFilter}
          onChange={(e) => {
            setHelpfulFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700"
        >
          <option value="all">All Feedback</option>
          <option value="yes">Helpful: Yes</option>
          <option value="no">Helpful: No</option>
          <option value="none">Unrated</option>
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
        data={rows}
        keyExtractor={(r) => r.id}
        loading={loading}
        page={page}
        totalPages={totalPages}
        onPageChange={setPage}
        emptyTitle="No interactions logged yet"
        emptySubtitle="Interactions appear when customers tap predefined questions."
      />
    </div>
  );
}

