"use client";

import React, { useState } from "react";
import { ArrowRight, RefreshCw, AlertCircle, User, Mail, Phone } from "lucide-react";

interface ContactFormProps {
  themeColor: string;
  isLoading: boolean;
  serverError: string;
  onSubmit: (values: { name: string; email: string; mobile: string }) => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MOBILE_REGEX = /^\+?\d{9,15}$/;

export default function ContactForm({
  themeColor,
  isLoading,
  serverError,
  onSubmit,
}: ContactFormProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [errors, setErrors] = useState<{
    name?: string;
    email?: string;
    mobile?: string;
    contact?: string;
  }>({});

  const validate = () => {
    const nextErrors: typeof errors = {};
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedMobile = mobile.trim();

    if (!trimmedName) {
      nextErrors.name = "Full name is required.";
    } else if (trimmedName.length < 2 || trimmedName.length > 50) {
      nextErrors.name = "Name must be between 2 and 50 characters.";
    }

    if (trimmedEmail && !EMAIL_REGEX.test(trimmedEmail)) {
      nextErrors.email = "Please enter a valid email address.";
    }

    if (trimmedMobile && !MOBILE_REGEX.test(trimmedMobile)) {
      nextErrors.mobile = "Mobile must be 9–15 digits (optional leading +).";
    }

    if (!trimmedEmail && !trimmedMobile) {
      nextErrors.contact = "Please enter either an email address or a mobile number.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    onSubmit({
      name: name.trim(),
      email: email.trim(),
      mobile: mobile.trim(),
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 text-left" noValidate>
      {(serverError || errors.contact) && (
        <div
          role="alert"
          className="p-3 bg-red-50/90 border border-red-200 rounded-2xl text-xs text-red-700 flex items-start space-x-2"
        >
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-500" />
          <span>{serverError || errors.contact}</span>
        </div>
      )}

      {/* Full Name */}
      <div>
        <div className="relative group">
          <User className="w-4 h-4 text-slate-400 group-focus-within:text-slate-600 absolute left-3.5 top-3.5 pointer-events-none transition-colors" />
          <input
            id="contact-name"
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
            }}
            placeholder=" "
            maxLength={50}
            aria-label="Full name"
            className={`peer w-full pl-10 pr-3.5 pt-5 pb-2 rounded-2xl border text-sm text-slate-900 bg-slate-50/80 hover:bg-white focus:bg-white focus:outline-none focus:ring-2 transition-all ${
              errors.name
                ? "border-red-300 focus:ring-red-400"
                : "border-slate-200/90 focus:border-transparent"
            }`}
            style={
              !errors.name
                ? ({ "--tw-ring-color": themeColor } as React.CSSProperties)
                : undefined
            }
          />
          <label
            htmlFor="contact-name"
            className="absolute left-10 top-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 transition-all peer-placeholder-shown:top-3.5 peer-placeholder-shown:text-sm peer-placeholder-shown:normal-case peer-placeholder-shown:tracking-normal peer-focus:top-1.5 peer-focus:text-[10px] peer-focus:uppercase peer-focus:tracking-wider pointer-events-none"
          >
            Full Name *
          </label>
        </div>
        {errors.name && (
          <p className="mt-1 text-xs text-red-600 font-medium pl-1">{errors.name}</p>
        )}
      </div>

      {/* Email */}
      <div>
        <div className="relative group">
          <Mail className="w-4 h-4 text-slate-400 group-focus-within:text-slate-600 absolute left-3.5 top-3.5 pointer-events-none transition-colors" />
          <input
            id="contact-email"
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (errors.email || errors.contact) {
                setErrors((prev) => ({ ...prev, email: undefined, contact: undefined }));
              }
            }}
            placeholder=" "
            aria-label="Email address"
            className={`peer w-full pl-10 pr-3.5 pt-5 pb-2 rounded-2xl border text-sm text-slate-900 bg-slate-50/80 hover:bg-white focus:bg-white focus:outline-none focus:ring-2 transition-all ${
              errors.email
                ? "border-red-300 focus:ring-red-400"
                : "border-slate-200/90 focus:border-transparent"
            }`}
            style={
              !errors.email
                ? ({ "--tw-ring-color": themeColor } as React.CSSProperties)
                : undefined
            }
          />
          <label
            htmlFor="contact-email"
            className="absolute left-10 top-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 transition-all peer-placeholder-shown:top-3.5 peer-placeholder-shown:text-sm peer-placeholder-shown:normal-case peer-placeholder-shown:tracking-normal peer-focus:top-1.5 peer-focus:text-[10px] peer-focus:uppercase peer-focus:tracking-wider pointer-events-none"
          >
            Email Address
          </label>
        </div>
        {errors.email && (
          <p className="mt-1 text-xs text-red-600 font-medium pl-1">{errors.email}</p>
        )}
      </div>

      {/* Mobile */}
      <div>
        <div className="relative group">
          <Phone className="w-4 h-4 text-slate-400 group-focus-within:text-slate-600 absolute left-3.5 top-3.5 pointer-events-none transition-colors" />
          <input
            id="contact-mobile"
            type="tel"
            value={mobile}
            onChange={(e) => {
              // Allow digits and optional leading +
              const cleaned = e.target.value.replace(/(?!^\+)[^\d]/g, "");
              setMobile(cleaned);
              if (errors.mobile || errors.contact) {
                setErrors((prev) => ({ ...prev, mobile: undefined, contact: undefined }));
              }
            }}
            placeholder=" "
            maxLength={16}
            aria-label="Mobile number"
            className={`peer w-full pl-10 pr-3.5 pt-5 pb-2 rounded-2xl border text-sm text-slate-900 bg-slate-50/80 hover:bg-white focus:bg-white focus:outline-none focus:ring-2 transition-all ${
              errors.mobile
                ? "border-red-300 focus:ring-red-400"
                : "border-slate-200/90 focus:border-transparent"
            }`}
            style={
              !errors.mobile
                ? ({ "--tw-ring-color": themeColor } as React.CSSProperties)
                : undefined
            }
          />
          <label
            htmlFor="contact-mobile"
            className="absolute left-10 top-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 transition-all peer-placeholder-shown:top-3.5 peer-placeholder-shown:text-sm peer-placeholder-shown:normal-case peer-placeholder-shown:tracking-normal peer-focus:top-1.5 peer-focus:text-[10px] peer-focus:uppercase peer-focus:tracking-wider pointer-events-none"
          >
            Mobile Number (e.g. +14155550123)
          </label>
        </div>
        {errors.mobile && (
          <p className="mt-1 text-xs text-red-600 font-medium pl-1">{errors.mobile}</p>
        )}
        <p className="mt-1.5 text-[11px] text-slate-400 pl-1">
          Provide at least an email or mobile number.
        </p>
      </div>

      <button
        type="submit"
        disabled={isLoading}
        className="w-full py-3.5 px-4 rounded-2xl text-white font-semibold text-sm shadow-lg hover:brightness-110 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] transition-all flex items-center justify-center space-x-2 disabled:opacity-60 disabled:hover:translate-y-0 mt-1"
        style={{
          background: `linear-gradient(135deg, ${themeColor} 0%, #4F46E5 100%)`,
          boxShadow: `0 10px 24px -6px ${themeColor}80`,
        }}
      >
        {isLoading ? (
          <>
            <RefreshCw className="w-4 h-4 animate-spin" />
            <span>Starting Chat...</span>
          </>
        ) : (
          <>
            <span>Start Chat</span>
            <ArrowRight className="w-4 h-4" />
          </>
        )}
      </button>
    </form>
  );
}

