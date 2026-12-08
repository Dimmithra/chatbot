"use client";

import React, { useEffect, useState } from "react";
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  CheckCircle,
  XCircle,
  X,
  RefreshCw,
  AlertCircle,
  ArrowUp,
  ArrowDown,
  Upload,
  Download,
  FileSpreadsheet,
} from "lucide-react";
import Toast, { ToastMessage } from "@/components/Toast";
import { apiGateway } from "@/lib/apiGateway";
import {
  downloadQuestionTemplateCsv,
  parseQuestionSpreadsheet,
  type SpreadsheetParseResult,
} from "@/lib/excelParser";

interface FaqAnswerItem {
  id?: string;
  answer: string;
  nextFaqId?: string | null;
}

interface AnswerFormItem {
  answer: string;
  nextFaqId: string | null;
}

interface QuestionRow {
  id: string;
  question: string;
  category: string;
  sortOrder: number;
  isActive: boolean;
  answers: FaqAnswerItem[];
}

export default function QuestionsManagementPage() {
  const [questions, setQuestions] = useState<QuestionRow[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"CREATE" | "EDIT">("CREATE");
  const [editingId, setEditingId] = useState<string | null>(null);

  const [formQuestion, setFormQuestion] = useState("");
  const [formCategory, setFormCategory] = useState("General");
  const [formIsActive, setFormIsActive] = useState(true);
  const [formSortOrder, setFormSortOrder] = useState(0);
  const [formAnswers, setFormAnswers] = useState<AnswerFormItem[]>([
    { answer: "", nextFaqId: null },
    { answer: "", nextFaqId: null },
  ]);
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Excel / CSV Bulk Import state
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importFileName, setImportFileName] = useState("");
  const [importResult, setImportResult] =
    useState<SpreadsheetParseResult | null>(null);
  const [importError, setImportError] = useState("");
  const [importing, setImporting] = useState(false);

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchQuestions = async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams({
        search,
        category: categoryFilter,
      });
      const res = await apiGateway.get(`/api/admin/questions?${q.toString()}`);
      const data = await res.json();
      if (res.ok) {
        setQuestions(data.data || []);
        setCategories(data.categories || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQuestions();
  }, [categoryFilter]);

  useEffect(() => {
    const t = setTimeout(() => fetchQuestions(), 300);
    return () => clearTimeout(t);
  }, [search]);

  const openCreateModal = () => {
    setModalMode("CREATE");
    setEditingId(null);
    setFormQuestion("");
    setFormCategory("General");
    setFormIsActive(true);
    setFormSortOrder(questions.length + 1);
    setFormAnswers([
      { answer: "", nextFaqId: null },
      { answer: "", nextFaqId: null },
    ]);
    setFormError("");
    setIsModalOpen(true);
  };

  const openEditModal = (row: QuestionRow) => {
    setModalMode("EDIT");
    setEditingId(row.id);
    setFormQuestion(row.question);
    setFormCategory(row.category);
    setFormIsActive(row.isActive);
    setFormSortOrder(row.sortOrder);
    const ansItems: AnswerFormItem[] = row.answers.map((a) => ({
      answer: a.answer,
      nextFaqId: a.nextFaqId ?? null,
    }));
    setFormAnswers(
      ansItems.length >= 2
        ? ansItems
        : [...ansItems, { answer: "", nextFaqId: null }]
    );
    setFormError("");
    setIsModalOpen(true);
  };

  const moveAnswer = (idx: number, direction: -1 | 1) => {
    const target = idx + direction;
    if (target < 0 || target >= formAnswers.length) return;
    const copy = [...formAnswers];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setFormAnswers(copy);
  };

  const removeAnswer = (idx: number) => {
    if (formAnswers.length <= 2) {
      setFormError("Every question must have at least 2 answers.");
      return;
    }
    setFormAnswers(formAnswers.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    const validAnswers = formAnswers
      .map((a) => ({
        answer: a.answer.trim(),
        nextFaqId: a.nextFaqId || null,
      }))
      .filter((a) => a.answer.length > 0);

    if (!formQuestion.trim()) {
      setFormError("Question text is required.");
      return;
    }

    if (validAnswers.length < 2) {
      setFormError("Every question must have at least 2 non-empty answers.");
      return;
    }

    setSubmitting(true);
    try {
      const url =
        modalMode === "CREATE"
          ? "/api/admin/questions"
          : `/api/admin/questions/${editingId}`;
      const payload = {
        question: formQuestion.trim(),
        category: formCategory.trim() || "General",
        sortOrder: formSortOrder,
        isActive: formIsActive,
        answers: validAnswers,
      };

      const res =
        modalMode === "CREATE"
          ? await apiGateway.post(url, payload)
          : await apiGateway.put(url, payload);

      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Failed to save question.");
        return;
      }

      setIsModalOpen(false);
      showToast(
        "success",
        modalMode === "CREATE"
          ? "Question created successfully."
          : "Question updated successfully."
      );
      fetchQuestions();
    } catch {
      setFormError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (row: QuestionRow) => {
    try {
      const res = await apiGateway.put(`/api/admin/questions/${row.id}`, {
        isActive: !row.isActive,
      });
      if (res.ok) {
        showToast(
          "success",
          `Question ${!row.isActive ? "activated" : "deactivated"}.`
        );
        fetchQuestions();
      }
    } catch {
      showToast("error", "Failed to update status.");
    }
  };

  const handleMoveQuestion = async (idx: number, direction: -1 | 1) => {
    const target = idx + direction;
    if (target < 0 || target >= questions.length) return;
    const reordered = [...questions];
    [reordered[idx], reordered[target]] = [reordered[target], reordered[idx]];
    setQuestions(reordered);

    try {
      await apiGateway.post("/api/admin/questions/reorder", {
        orderedIds: reordered.map((q) => q.id),
      });
      showToast("success", "Question order updated.");
    } catch {
      showToast("error", "Failed to save question order.");
      fetchQuestions();
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await apiGateway.delete(`/api/admin/questions/${id}`);
      if (res.ok) {
        setDeleteConfirmId(null);
        showToast("success", "Question deleted.");
        fetchQuestions();
      }
    } catch {
      showToast("error", "Failed to delete question.");
    }
  };

  const openImportModal = () => {
    setImportFileName("");
    setImportResult(null);
    setImportError("");
    setIsImportOpen(true);
  };

  const handleSpreadsheetUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportError("");
    setImportResult(null);
    setImportFileName(file.name);

    try {
      const parsed = await parseQuestionSpreadsheet(file);
      setImportResult(parsed);
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : "Failed to read spreadsheet."
      );
    }
  };

  const handleBulkImport = async () => {
    if (!importResult || importResult.validRows.length === 0) return;
    setImporting(true);
    setImportError("");

    try {
      const res = await apiGateway.post("/api/admin/questions/bulk", {
        questions: importResult.validRows.map((row) => ({
          question: row.question,
          category: row.category,
          isActive: row.isActive,
          answers: row.answers,
        })),
      });

      const data = await res.json();
      if (!res.ok) {
        setImportError(data.error || "Failed to import questions.");
        return;
      }

      setIsImportOpen(false);
      showToast(
        "success",
        `Imported ${data.createdCount} question${
          data.createdCount === 1 ? "" : "s"
        }${data.linkedCount ? ` (${data.linkedCount} follow-up links)` : ""}.`
      );
      fetchQuestions();
    } catch {
      setImportError("Network error while importing questions.");
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Predefined Questions & Answers
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage button-only questions and their 2+ sequential bot answers ({questions.length} total)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <button
            onClick={openImportModal}
            className="inline-flex items-center space-x-1.5 px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold rounded-xl shadow-xs transition-all"
          >
            <Upload className="w-4 h-4 text-emerald-600" />
            <span>Upload Excel / CSV</span>
          </button>

          <button
            onClick={openCreateModal}
            className="inline-flex items-center space-x-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-sm transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Add Question</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search questions or answers..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-700 font-medium"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Questions List */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-16 bg-slate-100 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : questions.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-sm font-semibold text-slate-700">No questions found</p>
            <button
              onClick={openCreateModal}
              className="mt-2 text-xs font-semibold text-blue-600 hover:underline"
            >
              + Create your first question
            </button>
          </div>
        ) : (
          <>
            {/* Mobile Card View */}
            <div className="md:hidden divide-y divide-slate-100">
              {questions.map((row, idx) => (
                <div key={row.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-sm text-slate-900 leading-snug">
                        {row.question}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-1.5">
                        <span className="inline-block px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 text-slate-700">
                          {row.category}
                        </span>
                        <button
                          onClick={() => handleToggleActive(row)}
                          className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            row.isActive
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {row.isActive ? (
                            <>
                              <CheckCircle className="w-3 h-3" />
                              <span>Active</span>
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3 h-3" />
                              <span>Inactive</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center space-x-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0 || Boolean(search || categoryFilter)}
                        onClick={() => handleMoveQuestion(idx, -1)}
                        className="p-1.5 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                        title="Move up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={
                          idx === questions.length - 1 ||
                          Boolean(search || categoryFilter)
                        }
                        onClick={() => handleMoveQuestion(idx, 1)}
                        className="p-1.5 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                        title="Move down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    {row.answers.map((a, aIdx) => (
                      <div
                        key={a.id || aIdx}
                        className="text-xs text-slate-500 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-100 line-clamp-2"
                      >
                        <span className="font-semibold text-slate-400 mr-1.5">
                          #{aIdx + 1}
                        </span>
                        {a.answer}
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-end space-x-2 pt-1">
                    <button
                      onClick={() => openEditModal(row)}
                      className="inline-flex items-center space-x-1 px-3 py-1.5 text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      onClick={() => setDeleteConfirmId(row.id)}
                      className="inline-flex items-center space-x-1 px-3 py-1.5 text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 rounded-lg"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-3.5 px-4 w-20">Order</th>
                  <th className="py-3.5 px-4">Question & Predefined Answers</th>
                  <th className="py-3.5 px-4">Category</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {questions.map((row, idx) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="py-4 px-4 whitespace-nowrap">
                      <div className="flex items-center space-x-1">
                        <button
                          type="button"
                          disabled={idx === 0 || Boolean(search || categoryFilter)}
                          onClick={() => handleMoveQuestion(idx, -1)}
                          className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                          title="Move up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={
                            idx === questions.length - 1 ||
                            Boolean(search || categoryFilter)
                          }
                          onClick={() => handleMoveQuestion(idx, 1)}
                          className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                          title="Move down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>

                    <td className="py-4 px-4 max-w-lg">
                      <div className="font-semibold text-slate-900">
                        {row.question}
                      </div>
                      <div className="mt-1.5 space-y-1">
                        {row.answers.map((a, aIdx) => (
                          <div
                            key={a.id || aIdx}
                            className="text-xs text-slate-500 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-100 line-clamp-1"
                          >
                            <span className="font-semibold text-slate-400 mr-1.5">
                              #{aIdx + 1}
                            </span>
                            {a.answer}
                          </div>
                        ))}
                      </div>
                    </td>

                    <td className="py-4 px-4 whitespace-nowrap">
                      <span className="inline-block px-2.5 py-1 rounded-md text-xs font-medium bg-slate-100 text-slate-700">
                        {row.category}
                      </span>
                    </td>

                    <td className="py-4 px-4 whitespace-nowrap">
                      <button
                        onClick={() => handleToggleActive(row)}
                        className={`inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                          row.isActive
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {row.isActive ? (
                          <>
                            <CheckCircle className="w-3.5 h-3.5" />
                            <span>Active</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Inactive</span>
                          </>
                        )}
                      </button>
                    </td>

                    <td className="py-4 px-5 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end space-x-1.5">
                        <button
                          onClick={() => openEditModal(row)}
                          className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg"
                          aria-label="Edit question"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setDeleteConfirmId(row.id)}
                          className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg"
                          aria-label="Delete question"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </>
        )}
      </div>

      {/* CREATE / EDIT MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-5">
              <h2 className="text-lg font-bold text-slate-900">
                {modalMode === "CREATE" ? "Add Predefined Question" : "Edit Question"}
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-start space-x-2">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Question Text <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formQuestion}
                  onChange={(e) => setFormQuestion(e.target.value)}
                  placeholder="e.g. What are your business hours?"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                    Category
                  </label>
                  <input
                    type="text"
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    placeholder="General, Billing, Support..."
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                    Visibility
                  </label>
                  <label className="flex items-center space-x-2.5 mt-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formIsActive}
                      onChange={(e) => setFormIsActive(e.target.checked)}
                      className="w-4 h-4 rounded text-blue-600 border-slate-300"
                    />
                    <span className="text-sm font-medium text-slate-700">
                      Active in Widget
                    </span>
                  </label>
                </div>
              </div>

              {/* Dynamic Answers List (Min 2 required) */}
              <div className="space-y-2.5 pt-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    Bot Answers (Minimum 2 required) <span className="text-red-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setFormAnswers([
                        ...formAnswers,
                        { answer: "", nextFaqId: null },
                      ])
                    }
                    className="inline-flex items-center space-x-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Answer</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  {formAnswers.map((ans, idx) => (
                    <div
                      key={idx}
                      className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2"
                    >
                      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                        <span>Answer Bubble #{idx + 1}</span>
                        <div className="flex items-center space-x-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveAnswer(idx, -1)}
                            className="p-1 hover:text-slate-800 disabled:opacity-30"
                            title="Move answer up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === formAnswers.length - 1}
                            onClick={() => moveAnswer(idx, 1)}
                            className="p-1 hover:text-slate-800 disabled:opacity-30"
                            title="Move answer down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={formAnswers.length <= 2}
                            onClick={() => removeAnswer(idx)}
                            className="p-1 text-slate-400 hover:text-red-600 disabled:opacity-30"
                            title="Remove answer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <textarea
                        rows={2}
                        required
                        value={ans.answer}
                        onChange={(e) => {
                          const next = [...formAnswers];
                          next[idx] = { ...next[idx], answer: e.target.value };
                          setFormAnswers(next);
                        }}
                        placeholder={`Enter answer message #${idx + 1}...`}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                      <div>
                        <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                          Follow-up Question when selected (optional)
                        </label>
                        <select
                          value={ans.nextFaqId || ""}
                          onChange={(e) => {
                            const next = [...formAnswers];
                            next[idx] = {
                              ...next[idx],
                              nextFaqId: e.target.value || null,
                            };
                            setFormAnswers(next);
                          }}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="">None (no follow-up question)</option>
                          {questions
                            .filter((q) => q.id !== editingId)
                            .map((q) => (
                              <option key={q.id} value={q.id}>
                                {q.question}
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-sm flex items-center space-x-1.5 disabled:opacity-60"
                >
                  {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>{modalMode === "CREATE" ? "Create Question" : "Save Changes"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRM */}
      {deleteConfirmId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl text-center">
            <div className="w-12 h-12 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-2">
              Delete Question?
            </h3>
            <p className="text-xs text-slate-500 mb-6 leading-relaxed">
              Deleting this question removes it from the widget. Past customer chat transcripts remain preserved via snapshots.
            </p>
            <div className="flex space-x-3">
              <button
                onClick={() => setDeleteConfirmId(null)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDelete(deleteConfirmId)}
                className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-xl"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EXCEL / CSV BULK IMPORT MODAL */}
      {isImportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <FileSpreadsheet className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Upload Excel / CSV Questions
                  </h2>
                  <p className="text-xs text-slate-500">
                    Each question row must include at least 2 answers (answer1, answer2, ...).
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsImportOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <div className="text-xs text-slate-600">
                  <p className="font-semibold text-slate-800">
                    Required columns: <code className="text-blue-600">question</code>,{" "}
                    <code className="text-blue-600">answer1</code>,{" "}
                    <code className="text-blue-600">answer2</code>
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Optional: <code>category</code>, <code>answer3</code>, <code>answer4</code>..., <code>isActive</code>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={downloadQuestionTemplateCsv}
                  className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-blue-600" />
                  <span>Download Template</span>
                </button>
              </div>

              <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-slate-300 hover:border-blue-400 rounded-2xl bg-slate-50/50 hover:bg-blue-50/30 cursor-pointer transition-colors">
                <Upload className="w-6 h-6 text-slate-400 mb-2" />
                <span className="text-xs font-semibold text-slate-700">
                  {importFileName || "Click to choose an Excel (.xlsx) or .csv file"}
                </span>
                <span className="text-[11px] text-slate-400 mt-0.5">
                  All 2+ answers per question will be returned when selected in chat
                </span>
                <input
                  type="file"
                  accept=".xlsx,.csv"
                  onChange={handleSpreadsheetUpload}
                  className="hidden"
                />
              </label>

              {importError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-500" />
                  <span>{importError}</span>
                </div>
              )}

              {importResult && (
                <div className="space-y-3">
                  <div className="flex items-center space-x-3 text-xs">
                    <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200">
                      {importResult.validRows.length} valid
                    </span>
                    {importResult.invalidRows.length > 0 && (
                      <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 font-semibold border border-amber-200">
                        {importResult.invalidRows.length} skipped (need 2+ answers)
                      </span>
                    )}
                  </div>

                  <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                    {importResult.validRows.map((row) => (
                      <div key={row.rowNumber} className="p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">
                            {row.question}
                          </span>
                          <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px] font-semibold shrink-0">
                            {row.category} • {row.answers.length} answers
                          </span>
                        </div>
                        <ul className="text-[11px] text-slate-500 space-y-0.5 pl-3 list-disc">
                          {row.answers.map((a, idx) => (
                            <li key={idx} className="truncate">
                              <span>{a.answer}</span>
                              {a.nextQuestion && (
                                <span className="ml-1.5 text-blue-600 font-medium">
                                  → {a.nextQuestion}
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                    {importResult.invalidRows.map((row) => (
                      <div
                        key={`err-${row.rowNumber}`}
                        className="p-3 text-xs bg-red-50/50 text-red-700 flex items-center justify-between"
                      >
                        <span>
                          Row {row.rowNumber}: {row.question || "(empty question)"}
                        </span>
                        <span className="text-[11px] font-semibold">
                          {row.error}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex justify-end space-x-3">
              <button
                type="button"
                onClick={() => setIsImportOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  importing || !importResult || importResult.validRows.length === 0
                }
                onClick={handleBulkImport}
                className="inline-flex items-center space-x-1.5 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl shadow-sm disabled:opacity-50"
              >
                {importing && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  Import{" "}
                  {importResult ? `${importResult.validRows.length} ` : ""}
                  Questions
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

