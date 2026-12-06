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
        className={`max-w-[82%] px-4 py-2.5 text-[13.5px] leading-relaxed whitespace-pre-wrap transition-all ${
          isUser
            ? "text-white rounded-2xl rounded-br-sm shadow-sm font-medium"
            : "bg-[#F1F2F6] text-slate-900 rounded-2xl rounded-tl-sm"
        }`}
        style={isUser ? { backgroundColor: themeColor } : undefined}
        title={timestamp ? formatTime(timestamp) : undefined}
      >
        {text}
      </div>
    </div>
  );
}
