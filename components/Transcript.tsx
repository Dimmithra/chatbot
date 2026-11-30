"use client";

import React from "react";
import { User, Bot, ThumbsUp, ThumbsDown, Clock } from "lucide-react";

export interface TranscriptInteraction {
  id: string;
  questionText: string;
  answers: string[];
  helpful: boolean | null;
  createdAt: string;
}

interface TranscriptProps {
  customerName: string;
  interactions: TranscriptInteraction[];
}

export default function Transcript({
  customerName,
  interactions,
}: TranscriptProps) {
  if (interactions.length === 0) {
    return (
      <div className="py-10 text-center text-xs text-slate-400">
        No questions were selected during this session.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {interactions.map((item) => (
        <div key={item.id} className="space-y-2.5">
          {/* Customer Selected Question */}
          <div className="flex flex-col items-end">
            <div className="flex items-center space-x-1.5 text-[11px] text-slate-500 mb-1 px-1">
              <User className="w-3 h-3" />
              <span className="font-semibold">{customerName}</span>
              <span>•</span>
              <Clock className="w-3 h-3" />
              <span>
                {new Date(item.createdAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </div>
            <div className="max-w-[85%] rounded-2xl rounded-tr-sm px-4 py-2.5 text-sm bg-blue-600 text-white shadow-xs">
              {item.questionText}
            </div>
          </div>

          {/* Bot Answers */}
          <div className="flex flex-col items-start space-y-1.5">
            <div className="flex items-center space-x-1.5 text-[11px] text-slate-500 px-1">
              <Bot className="w-3 h-3 text-blue-600" />
              <span className="font-semibold">Bot</span>
            </div>
            {item.answers.map((ans, idx) => (
              <div
                key={idx}
                className="max-w-[85%] rounded-2xl rounded-tl-sm px-4 py-2.5 text-sm bg-white text-slate-800 border border-slate-200 shadow-xs leading-relaxed"
              >
                {ans}
              </div>
            ))}

            {/* Feedback Badge */}
            <div className="pt-0.5 pl-1">
              {item.helpful === true && (
                <span className="inline-flex items-center space-x-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <ThumbsUp className="w-3 h-3" />
                  <span>Helpful: Yes</span>
                </span>
              )}
              {item.helpful === false && (
                <span className="inline-flex items-center space-x-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                  <ThumbsDown className="w-3 h-3" />
                  <span>Helpful: No</span>
                </span>
              )}
              {item.helpful === null && (
                <span className="inline-flex items-center text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                  No feedback given
                </span>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

