"use client";

import React from "react";

interface TypingIndicatorProps {
  themeColor: string;
}

export default function TypingIndicator({ themeColor }: TypingIndicatorProps) {
  return (
    <div className="flex flex-col items-start" aria-label="Bot is typing">
      <div className="bg-slate-100 border border-slate-200/70 rounded-2xl rounded-bl-sm px-4 py-3 shadow-xs flex items-center space-x-1.5">
        <span
          className="w-2 h-2 rounded-full animate-bounce"
          style={{ backgroundColor: themeColor }}
        />
        <span
          className="w-2 h-2 rounded-full animate-bounce [animation-delay:0.18s]"
          style={{ backgroundColor: themeColor }}
        />
        <span
          className="w-2 h-2 rounded-full animate-bounce [animation-delay:0.36s]"
          style={{ backgroundColor: themeColor }}
        />
      </div>
    </div>
  );
}

