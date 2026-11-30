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
} from "lucide-react";
import Toast, { ToastMessage } from "@/components/Toast";

interface FaqAnswerItem {
  id?: string;
  answer: string;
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
  const [formAnswers, setFormAnswers] = useState<string[]>(["", ""]);
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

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
      const res = await fetch(`/api/admin/questions?${q.toString()}`);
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
    setFormAnswers(["", ""]);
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
    const ansTexts = row.answers.map((a) => a.answer);
    setFormAnswers(ansTexts.length >= 2 ? ansTexts : [...ansTexts, ""]);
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
      .map((a) => a.trim())
      .filter((a) => a.length > 0);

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
      const method = modalMode === "CREATE" ? "POST" : "PUT";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: formQuestion.trim(),
          category: formCategory.trim() || "General",
          sortOrder: formSortOrder,
          isActive: formIsActive,
          answers: validAnswers.map((answer) => ({ answer })),
        }),
      });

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
      const res = await fetch(`/api/admin/questions/${row.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !row.isActive }),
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
      await fetch("/api/admin/questions/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderedIds: reordered.map((q) => q.id) }),
      });
      showToast("success", "Question order updated.");
    } catch {
      showToast("error", "Failed to save question order.");
      fetchQuestions();
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/questions/${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setDeleteConfirmId(null);
        showToast("success", "Question deleted.");
        fetchQuestions();
      }
    } catch {
      showToast("error", "Failed to delete question.");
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

        <button
          onClick={openCreateModal}
          className="inline-flex items-center space-x-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-sm transition-all self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add Question</span>
        </button>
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
          <div className="overflow-x-auto">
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
                    onClick={() => setFormAnswers([...formAnswers, ""])}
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
                        value={ans}
                        onChange={(e) => {
                          const next = [...formAnswers];
                          next[idx] = e.target.value;
                          setFormAnswers(next);
                        }}
                        placeholder={`Enter answer message #${idx + 1}...`}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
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

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

