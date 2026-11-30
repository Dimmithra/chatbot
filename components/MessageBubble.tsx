"use client";

import React from "react";

interface MessageBubbleProps {
  sender: "CUSTOMER" | "BOT";
  text: string;
  timestamp?: string;
  themeColor: string;
}

export default function MessageBubble({
  sender,
  text,
  timestamp,
  themeColor,
}: MessageBubbleProps) {
  const isUser = sender === "CUSTOMER";

  const formatTime = (iso?: string) => {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "";
    }
  };

  return (
    <div
      className={`flex flex-col animate-fadeIn ${
        isUser ? "items-end" : "items-start"
      }`}
    >
      <div
        className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm shadow-xs whitespace-pre-wrap leading-relaxed ${
          isUser
            ? "text-white rounded-br-sm"
            : "bg-slate-100 text-slate-800 border border-slate-200/70 rounded-bl-sm"
        }`}
        style={isUser ? { backgroundColor: themeColor } : undefined}
      >
        {text}
      </div>
      {timestamp && (
        <span className="text-[10px] text-slate-400 mt-1 px-1">
          {formatTime(timestamp)}
        </span>
      )}
    </div>
  );
}

