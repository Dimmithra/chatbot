"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import {
  LayoutDashboard,
  Users,
  MessagesSquare,
  ClipboardList,
  HelpCircle,
  Settings,
  Building,
  LogOut,
  Menu,
  X,
  MessageSquare,
} from "lucide-react";

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session, status } = useSession();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (pathname === "/admin/login" || pathname === "/admin/register") {
    return <>{children}</>;
  }

  if (status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100">
        <div className="flex flex-col items-center space-y-3">
          <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
          <span className="text-sm font-medium text-slate-600">
            Loading dashboard...
          </span>
        </div>
      </div>
    );
  }

  if (status === "unauthenticated") {
    router.push("/admin/login");
    return null;
  }

  const role = (session?.user as any)?.role;
  const companyName = (session?.user as any)?.companyName;
  const userName = session?.user?.name || "Admin";
  const isSuperAdmin = role === "SUPER_ADMIN";

  const navigation = [
    { name: "Dashboard", href: "/admin", icon: LayoutDashboard },
    { name: "Customers", href: "/admin/customers", icon: Users },
    { name: "Conversations", href: "/admin/conversations", icon: MessagesSquare },
    { name: "Q&A Log", href: "/admin/qa-log", icon: ClipboardList },
    { name: "Questions", href: "/admin/questions", icon: HelpCircle },
    { name: "Settings & Embed", href: "/admin/settings", icon: Settings },
    ...(isSuperAdmin
      ? [{ name: "Companies", href: "/admin/companies", icon: Building }]
      : []),
  ];

  const activeTitle =
    navigation.find((n) =>
      n.href === "/admin"
        ? pathname === "/admin"
        : pathname.startsWith(n.href)
    )?.name || "Admin Portal";

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-64 bg-slate-900 border-r border-slate-800 text-slate-300 shrink-0">
        <div className="h-16 flex items-center px-6 border-b border-slate-800 gap-3">
          <div className="w-9 h-9 bg-blue-600 rounded-xl flex items-center justify-center text-white shadow-md shadow-blue-500/20">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <span className="font-bold text-white tracking-tight text-base block leading-tight">
              TenantChat
            </span>
            <span className="text-[10px] text-blue-400 font-medium uppercase tracking-wider block">
              {isSuperAdmin ? "Super Admin" : "Company Admin"}
            </span>
          </div>
        </div>

        <div className="px-5 py-3 border-b border-slate-800/80 bg-slate-950/40">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold mb-0.5">
            Active Workspace
          </div>
          <div className="text-sm font-medium text-white truncate">
            {isSuperAdmin ? "All Companies (Global)" : companyName || "My Company"}
          </div>
        </div>

        <nav className="flex-1 px-4 py-4 space-y-1 overflow-y-auto">
          {navigation.map((item) => {
            const isActive =
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.name}
                href={item.href}
                className={`flex items-center space-x-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-slate-400 hover:text-white hover:bg-slate-800"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.name}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 bg-slate-950/50">
          <div className="flex items-center justify-between mb-3">
            <div className="truncate pr-2">
              <div className="text-sm font-semibold text-white truncate">
                {userName}
              </div>
              <div className="text-xs text-slate-400 truncate">
                {session?.user?.email}
              </div>
            </div>
            {isSuperAdmin && (
              <span className="bg-amber-500/20 text-amber-300 text-[10px] font-bold px-2 py-0.5 rounded border border-amber-500/30">
                SUPER
              </span>
            )}
          </div>
          <button
            onClick={() => signOut({ callbackUrl: "/admin/login" })}
            className="w-full flex items-center justify-center space-x-2 px-3 py-2 bg-slate-800 hover:bg-red-950/60 hover:text-red-300 text-slate-300 rounded-lg text-xs font-medium transition-colors border border-slate-700/60 hover:border-red-800/50"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-14 sm:h-16 bg-white/95 backdrop-blur border-b border-slate-200 flex items-center justify-between px-3.5 sm:px-8 shrink-0">
          <div className="flex items-center space-x-2.5 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-2 -ml-1 text-slate-600 hover:bg-slate-100 rounded-lg shrink-0"
              aria-label="Open mobile navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-base sm:text-lg font-bold text-slate-900 truncate">
              {activeTitle}
            </div>
          </div>

          <div className="flex items-center space-x-2 shrink-0">
            <div className="hidden sm:flex items-center space-x-2 text-xs text-slate-600 bg-slate-100 px-3 py-1.5 rounded-full border border-slate-200">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>
                {companyName ? `${companyName} • ` : ""}
                <b>{session?.user?.email}</b>
              </span>
            </div>
            <span className="sm:hidden inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200 max-w-[140px] truncate">
              {companyName || userName}
            </span>
          </div>
        </header>

        {/* Mobile Slide-Over Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <div
              className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative w-72 max-w-[82vw] bg-slate-900 text-slate-300 flex flex-col h-full shadow-2xl z-10">
              <div className="h-14 flex items-center justify-between px-5 border-b border-slate-800">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 bg-blue-600 rounded-xl flex items-center justify-center text-white">
                    <MessageSquare className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-bold text-white text-sm block leading-tight">
                      TenantChat
                    </span>
                    <span className="text-[10px] text-blue-400 font-medium uppercase tracking-wider block">
                      {isSuperAdmin ? "Super Admin" : "Company Admin"}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg"
                  aria-label="Close mobile navigation menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="px-5 py-3 border-b border-slate-800/80 bg-slate-950/40">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold mb-0.5">
                  Active Workspace
                </div>
                <div className="text-xs font-medium text-white truncate">
                  {isSuperAdmin
                    ? "All Companies (Global)"
                    : companyName || "My Company"}
                </div>
              </div>

              <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
                {navigation.map((item) => {
                  const isActive =
                    item.href === "/admin"
                      ? pathname === "/admin"
                      : pathname.startsWith(item.href);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.name}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center space-x-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                        isActive
                          ? "bg-blue-600 text-white"
                          : "text-slate-400 hover:text-white hover:bg-slate-800"
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.name}</span>
                    </Link>
                  );
                })}
              </nav>

              <div className="p-4 border-t border-slate-800 bg-slate-950/50 space-y-3">
                <div className="truncate">
                  <div className="text-xs font-semibold text-white truncate">
                    {userName}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {session?.user?.email}
                  </div>
                </div>
                <button
                  onClick={() => signOut({ callbackUrl: "/admin/login" })}
                  className="w-full flex items-center justify-center space-x-2 px-3 py-2 bg-red-950/60 hover:bg-red-950 text-red-300 rounded-lg text-xs font-medium"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </aside>
          </div>
        )}

        <main className="flex-1 overflow-y-auto p-3.5 sm:p-6 lg:p-8">
          <div className="max-w-7xl mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
}
