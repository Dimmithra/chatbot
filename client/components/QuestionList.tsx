"use client";

import React, { useState } from "react";
import { Check, ChevronDown, ChevronUp } from "lucide-react";

export interface QuestionItem {
  id: string;
  question: string;
  category: string;
  sortOrder: number;
}

interface QuestionListProps {
  questions: QuestionItem[];
  askedFaqIds: string[];
  themeColor: string;
  disabled?: boolean;
  onSelect: (question: QuestionItem) => void;
}

const DEFAULT_VISIBLE_COUNT = 3;

export default function QuestionList({
  questions,
  askedFaqIds,
  themeColor,
  disabled = false,
  onSelect,
}: QuestionListProps) {
  const [showAll, setShowAll] = useState(false);

  if (questions.length === 0) {
    return (
      <div className="p-3 bg-[#F1F2F6] rounded-2xl text-center text-xs text-slate-500">
        No questions are currently available.
      </div>
    );
  }

  const hasMore = questions.length > DEFAULT_VISIBLE_COUNT;
  const visibleQuestions = showAll
    ? questions
    : questions.slice(0, DEFAULT_VISIBLE_COUNT);
  const remainingCount = questions.length - DEFAULT_VISIBLE_COUNT;

  return (
    <div
      className="flex flex-col items-end space-y-2 animate-fadeIn pt-1"
      role="region"
      aria-label="Suggested questions"
    >
      {visibleQuestions.map((q) => {
        const isAsked = askedFaqIds.includes(q.id);
        return (
          <button
            key={q.id}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(q)}
            aria-label={`Ask: ${q.question}`}
            className="group max-w-[92%] text-left px-4 py-2 rounded-full border bg-white hover:bg-slate-50 active:scale-[0.98] transition-all text-[13px] font-medium inline-flex items-center space-x-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)] disabled:opacity-50"
            style={{
              borderColor: themeColor,
              color: themeColor,
            }}
          >
            <span className="leading-snug">{q.question}</span>
            {isAsked && (
              <Check
                className="w-3.5 h-3.5 shrink-0 opacity-80"
                style={{ color: themeColor }}
              />
            )}
          </button>
        );
      })}

      {hasMore && (
        <button
          type="button"
          onClick={() => setShowAll((prev) => !prev)}
          className="inline-flex items-center space-x-1 px-3 py-1 rounded-full text-[11px] font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
        >
          {showAll ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Show fewer</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>+{remainingCount} more questions</span>
            </>
          )}
        </button>
      )}
    </div>
  );
}
