"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Download, Mail, Phone, ExternalLink } from "lucide-react";
import DataTable, { Column } from "@/components/DataTable";
import { apiGateway } from "@/lib/apiGateway";

interface CustomerRow {
  id: string;
  name: string;
  email: string | null;
  mobile: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  totalChats: number;
  questionsAsked: number;
}

export default function CustomersPage() {
  const router = useRouter();
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const fetchCustomers = async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams({
        page: page.toString(),
        limit: "12",
        search,
        ...(startDate && { startDate }),
        ...(endDate && { endDate }),
      });
      const res = await apiGateway.get(`/api/admin/customers?${q.toString()}`);
      const data = await res.json();
      if (res.ok) {
        setCustomers(data.data);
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
    fetchCustomers();
  }, [page, startDate, endDate]);

  useEffect(() => {
    const t = setTimeout(() => {
      setPage(1);
      fetchCustomers();
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const exportUrl = apiGateway.url(
    `/api/admin/customers/export?${new URLSearchParams({
      search,
      ...(startDate && { startDate }),
      ...(endDate && { endDate }),
    }).toString()}`
  );

  const columns: Column<CustomerRow>[] = [
    {
      key: "name",
      header: "Customer",
      render: (row) => (
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center shrink-0">
            {row.name.charAt(0).toUpperCase()}
          </div>
          <span className="font-semibold text-slate-900">{row.name}</span>
        </div>
      ),
    },
    {
      key: "contact",
      header: "Email / Mobile",
      render: (row) => (
        <div className="space-y-0.5 text-xs text-slate-600">
          {row.email && (
            <div className="flex items-center space-x-1.5">
              <Mail className="w-3.5 h-3.5 text-slate-400" />
              <span>{row.email}</span>
            </div>
          )}
          {row.mobile && (
            <div className="flex items-center space-x-1.5">
              <Phone className="w-3.5 h-3.5 text-slate-400" />
              <span>{row.mobile}</span>
            </div>
          )}
        </div>
      ),
    },
    {
      key: "firstSeenAt",
      header: "First Chat",
      render: (row) => (
        <span className="text-xs text-slate-500 whitespace-nowrap">
          {new Date(row.firstSeenAt).toLocaleDateString()}
        </span>
      ),
    },
    {
      key: "lastSeenAt",
      header: "Last Chat",
      render: (row) => (
        <span className="text-xs text-slate-500 whitespace-nowrap">
          {new Date(row.lastSeenAt).toLocaleString([], {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </span>
      ),
    },
    {
      key: "totalChats",
      header: "Total Chats",
      align: "center",
      render: (row) => (
        <span className="inline-block px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
          {row.totalChats}
        </span>
      ),
    },
    {
      key: "questionsAsked",
      header: "Questions Asked",
      align: "center",
      render: (row) => (
        <span className="inline-block px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold">
          {row.questionsAsked}
        </span>
      ),
    },
    {
      key: "action",
      header: "",
      align: "right",
      render: () => (
        <span className="inline-flex items-center space-x-1 text-xs font-semibold text-blue-600">
          <span>View</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Customers
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            All customers who submitted their contact details ({total} total)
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
        <div className="relative w-full sm:flex-1 sm:min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, or mobile..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
          />
        </div>
        <div className="flex items-center space-x-2 text-xs">
          <span className="text-slate-500 font-medium">From:</span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-700 text-xs"
          />
          <span className="text-slate-500 font-medium">To:</span>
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
        data={customers}
        keyExtractor={(r) => r.id}
        loading={loading}
        page={page}
        totalPages={totalPages}
        onPageChange={setPage}
        onRowClick={(row) => router.push(`/admin/customers/${row.id}`)}
        emptyTitle="No customers yet"
        emptySubtitle="Customers will appear here after submitting the widget contact form."
      />
    </div>
  );
}

