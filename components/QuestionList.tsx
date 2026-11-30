"use client";

import React from "react";
import { ChevronRight, SkipForward, RotateCcw, Check } from "lucide-react";

export interface QuestionItem {
  id: string;
  question: string;
  category: string;
  sortOrder: number;
}

interface QuestionListProps {
  questions: QuestionItem[];
  currentIndex: number;
  askedFaqIds: string[];
  themeColor: string;
  disabled?: boolean;
  onSelect: (question: QuestionItem) => void;
  onSkip: () => void;
  onRestart: () => void;
}

export default function QuestionList({
  questions,
  currentIndex,
  askedFaqIds,
  themeColor,
  disabled = false,
  onSelect,
  onSkip,
  onRestart,
}: QuestionListProps) {
  if (questions.length === 0) {
    return (
      <div className="p-4 bg-white rounded-2xl border border-slate-200 text-center text-xs text-slate-500">
        No questions are currently available.
      </div>
    );
  }

  // All questions reached
  if (currentIndex >= questions.length) {
    return (
      <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs text-center space-y-3 animate-fadeIn">
        <p className="text-xs font-medium text-slate-600">
          You&apos;ve gone through all {questions.length} questions!
        </p>
        <button
          type="button"
          onClick={onRestart}
          disabled={disabled}
          className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-full text-xs font-semibold text-white shadow-xs hover:brightness-105 transition-all"
          style={{ backgroundColor: themeColor }}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Start from Question 1</span>
        </button>
      </div>
    );
  }

  const currentQuestion = questions[currentIndex];
  const isAsked = askedFaqIds.includes(currentQuestion.id);

  return (
    <div
      className="bg-white rounded-2xl border border-slate-200 shadow-xs p-3.5 space-y-3 animate-fadeIn"
      role="region"
      aria-label="Current question"
    >
      <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
        <span>
          Question {currentIndex + 1} of {questions.length} •{" "}
          {currentQuestion.category || "General"}
        </span>
        {isAsked && (
          <span className="inline-flex items-center space-x-0.5 text-emerald-600">
            <Check className="w-3 h-3" />
            <span>Answered</span>
          </span>
        )}
      </div>

      <button
        type="button"
        disabled={disabled}
        onClick={() => onSelect(currentQuestion)}
        aria-label={`Ask: ${currentQuestion.question}`}
        className="group w-full text-left px-4 py-3 rounded-xl border text-xs sm:text-[13px] font-semibold transition-all flex items-center justify-between gap-2 active:scale-[0.99] disabled:opacity-50 bg-slate-50 hover:bg-white border-slate-200 hover:border-slate-300 hover:shadow-xs text-slate-900"
      >
        <span className="leading-snug">{currentQuestion.question}</span>
        <ChevronRight
          className="w-4 h-4 shrink-0 group-hover:translate-x-0.5 transition-transform"
          style={{ color: themeColor }}
        />
      </button>

      <div className="flex items-center justify-between pt-0.5">
        <span className="text-[11px] text-slate-400">
          Tap the question to view the answer
        </span>
        <button
          type="button"
          disabled={disabled}
          onClick={onSkip}
          className="inline-flex items-center space-x-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800 px-2 py-1 rounded-lg hover:bg-slate-100 transition-colors"
        >
          <span>Skip</span>
          <SkipForward className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}
