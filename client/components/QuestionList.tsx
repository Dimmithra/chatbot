"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronUp, RotateCcw } from "lucide-react";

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
  onResetAsked?: () => void;
}

const DEFAULT_VISIBLE_COUNT = 3;

export default function QuestionList({
  questions,
  askedFaqIds,
  themeColor,
  disabled = false,
  onSelect,
  onResetAsked,
}: QuestionListProps) {
  const [showAll, setShowAll] = useState(false);

  if (questions.length === 0) {
    return (
      <div className="p-3 bg-[#F1F2F6] rounded-2xl text-center text-xs text-slate-500">
        No questions are currently available.
      </div>
    );
  }

  // Hide questions that have already been completed
  const remainingQuestions = questions.filter(
    (q) => !askedFaqIds.includes(q.id)
  );

  if (remainingQuestions.length === 0) {
    return (
      <div className="p-3.5 bg-[#F1F2F6] rounded-2xl text-center space-y-2 animate-fadeIn">
        <p className="text-xs font-medium text-slate-600">
          You&apos;ve completed all available questions!
        </p>
        {onResetAsked && (
          <button
            type="button"
            disabled={disabled}
            onClick={onResetAsked}
            className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold text-white shadow-xs hover:brightness-105 transition-all"
            style={{ backgroundColor: themeColor }}
          >
            <RotateCcw className="w-3 h-3" />
            <span>Show questions again</span>
          </button>
        )}
      </div>
    );
  }

  const hasMore = remainingQuestions.length > DEFAULT_VISIBLE_COUNT;
  const visibleQuestions = showAll
    ? remainingQuestions
    : remainingQuestions.slice(0, DEFAULT_VISIBLE_COUNT);
  const remainingCount = remainingQuestions.length - DEFAULT_VISIBLE_COUNT;

  return (
    <div
      className="flex flex-col items-end space-y-2 animate-fadeIn pt-1"
      role="region"
      aria-label="Suggested questions"
    >
      {visibleQuestions.map((q) => (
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
        </button>
      ))}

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
