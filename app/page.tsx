import Link from "next/link";
import { MessageSquare, Shield, Layers, Code, CheckCircle, ExternalLink } from "lucide-react";

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col justify-between">
      {/* Top Navbar */}
      <header className="border-b bg-white">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-md shadow-blue-500/20">
              <MessageSquare className="w-5 h-5" />
            </div>
            <span className="font-bold text-xl text-slate-900 tracking-tight">
              TenantChat
            </span>
          </div>

          <div className="flex items-center space-x-4">
            <Link
              href="/admin/login"
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:text-slate-900 transition-colors"
            >
              Log in
            </Link>
            <Link
              href="/admin"
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm transition-all"
            >
              Admin Portal
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="max-w-6xl mx-auto px-4 py-16 flex-1 flex flex-col justify-center">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 mb-6 border border-blue-200">
            Next.js 14 • MySQL 8 • Multi-Tenant FAQ Platform
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold text-slate-900 tracking-tight leading-tight mb-6">
            Intelligent Multi-Company FAQ Chatbots for WordPress
          </h1>
          <p className="text-lg text-slate-600 mb-8 leading-relaxed">
            Empower every company to manage its own knowledge base, train FAQ keywords,
            and embed a customized chat widget into any website with a single script tag.
          </p>

          <div className="flex flex-wrap justify-center gap-4">
            <Link
              href="/admin"
              className="px-6 py-3 text-base font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-lg shadow-blue-500/20 transition-all"
            >
              Go to Admin Dashboard
            </Link>
            <a
              href="#embed"
              className="px-6 py-3 text-base font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl shadow-sm transition-all"
            >
              View Embed Instructions
            </a>
          </div>
        </div>

        {/* Feature Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-16">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
              <Layers className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-2">Multi-Tenant Isolation</h3>
            <p className="text-sm text-slate-600">
              Each company has its own isolated FAQs, chat history, customer sessions, and unique public embedding keys.
            </p>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4">
              <Shield className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-2">Domain Security & Rate Limiting</h3>
            <p className="text-sm text-slate-600">
              Strict Origin/Referer domain validation, frame-ancestors CSP, and sliding window rate limiting keep chats secure.
            </p>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mb-4">
              <Code className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-2">1-Click WordPress Embed</h3>
            <p className="text-sm text-slate-600">
              Drop a lightweight widget script into WordPress via WPCode or theme footer. Responsive on mobile and desktop.
            </p>
          </div>
        </div>

        {/* Embed Preview Box */}
        <div id="embed" className="bg-slate-900 text-slate-100 p-8 rounded-2xl shadow-xl max-w-4xl mx-auto w-full">
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs uppercase font-bold tracking-wider text-slate-400">
              WordPress Embed Snippet
            </span>
            <span className="text-xs text-blue-400 font-mono">public/widget.js</span>
          </div>
          <pre className="bg-slate-950 p-4 rounded-xl text-sm font-mono overflow-x-auto text-emerald-400 border border-slate-800">
            {`<script
  src="http://localhost:3000/widget.js"
  data-company-key="YOUR_COMPANY_PUBLIC_KEY"
  async>
</script>`}
          </pre>
          <div className="mt-4 flex items-center space-x-2 text-xs text-slate-400">
            <CheckCircle className="w-4 h-4 text-emerald-500" />
            <span>Works seamlessly with WPCode, Elementor, Divi, or standard WordPress theme footer.</span>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t bg-white py-6">
        <div className="max-w-6xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500">
          <span>&copy; {new Date().getFullYear()} Multi-Company FAQ Chatbot Platform. All rights reserved.</span>
          <div className="flex space-x-4 mt-2 sm:mt-0">
            <Link href="/admin/login" className="hover:underline">Admin Login</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

