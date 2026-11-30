"use client";

import React from "react";

interface StatCardProps {
  label: string;
  value: string | number;
  subtitle?: string;
  icon: React.ReactNode;
  accentClass?: string;
}

export default function StatCard({
  label,
  value,
  subtitle,
  icon,
  accentClass = "bg-blue-50 text-blue-600",
}: StatCardProps) {
  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between gap-4">
      <div className="min-w-0">
        <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block truncate">
          {label}
        </span>
        <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1.5">
          {value}
        </div>
        {subtitle && (
          <span className="text-xs text-slate-400 mt-1 block truncate">
            {subtitle}
          </span>
        )}
      </div>
      <div
        className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${accentClass}`}
      >
        {icon}
      </div>
    </div>
  );
}

