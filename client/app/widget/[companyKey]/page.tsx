"use client";

import React, { useState, useEffect, useRef } from "react";
import { useParams } from "next/navigation";
import {
  X,
  LogOut,
  Building2,
  ThumbsUp,
  ThumbsDown,
  RotateCcw,
  Send,
} from "lucide-react";
import ContactForm from "@/components/ContactForm";
import QuestionList, { QuestionItem } from "@/components/QuestionList";
import MessageBubble from "@/components/MessageBubble";
import TypingIndicator from "@/components/TypingIndicator";
import { apiGateway } from "@/lib/apiGateway";

interface ChatBubble {
  id: string;
  sender: "CUSTOMER" | "BOT";
  text: string;
  createdAt: string;
}

interface CompanyInfo {
  name: string;
  logoUrl?: string | null;
  themeColor?: string;
  welcomeMessage?: string;
  contactInfo?: string | null;
}

interface PendingFeedback {
  interactionId: string;
  answered: boolean;
  helpful: boolean | null;
}

interface AnswerOption {
  id: string;
  answer: string;
  nextFaq: QuestionItem | null;
}

export default function ChatWidgetPage() {
  const params = useParams();
  const companyKey = params?.companyKey as string;

  const [step, setStep] = useState<1 | 2>(1);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [company, setCompany] = useState<CompanyInfo | null>(null);

  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [askedFaqIds, setAskedFaqIds] = useState<string[]>([]);
  const [bubbles, setBubbles] = useState<ChatBubble[]>([]);
  const [pendingFeedback, setPendingFeedback] = useState<PendingFeedback | null>(null);
  const [answerOptions, setAnswerOptions] = useState<AnswerOption[]>([]);
  const [showCurrentQuestion, setShowCurrentQuestion] = useState(true);

  const [isLoading, setIsLoading] = useState(false);
  const [isCompanyLoading, setIsCompanyLoading] = useState(true);
  const [isBotTyping, setIsBotTyping] = useState(false);
  const [serverError, setServerError] = useState("");
  const [chatEnded, setChatEnded] = useState(false);
  const [inputMessage, setInputMessage] = useState("");

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const sessionIdRef = useRef<string | null>(null);
  const chatEndedRef = useRef<boolean>(false);

  useEffect(() => {
    sessionIdRef.current = sessionId;
  }, [sessionId]);

  useEffect(() => {
    chatEndedRef.current = chatEnded;
  }, [chatEnded]);

  const storageKey = `tenant_chat_v2_${companyKey}`;
  const themeColor = company?.themeColor || "#2563EB";

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [bubbles, isBotTyping, pendingFeedback, showCurrentQuestion, currentQuestionIndex]);

  // Automatically save & end session if client closes the browser tab/window without clicking End Chat
  useEffect(() => {
    const autoEndOnClose = () => {
      const sid = sessionIdRef.current;
      if (!sid || chatEndedRef.current) return;

      apiGateway.sendBeacon("/api/chat/end", { sessionId: sid });
    };

    window.addEventListener("pagehide", autoEndOnClose);
    window.addEventListener("beforeunload", autoEndOnClose);
    return () => {
      window.removeEventListener("pagehide", autoEndOnClose);
      window.removeEventListener("beforeunload", autoEndOnClose);
    };
  }, []);

  // Load company config & check sessionStorage on mount
  useEffect(() => {
    if (!companyKey) return;

    const initWidget = async () => {
      try {
        const saved = sessionStorage.getItem(storageKey);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed.sessionId) {
            const restored = await restoreSession(parsed.sessionId);
            if (restored) return;
          }
        }
      } catch {
        // Ignore storage errors
      }

      try {
        const res = await apiGateway.get(
          `/api/chat/company?companyKey=${encodeURIComponent(companyKey)}`
        );
        const data = await res.json();
        if (res.ok && data.company) {
          setCompany(data.company);
        } else {
          setServerError(data.error || "Widget unavailable.");
        }
      } catch {
        setServerError("Unable to load chat widget.");
      } finally {
        setIsCompanyLoading(false);
      }
    };

    initWidget();
  }, [companyKey]);

  const restoreSession = async (existingSessionId: string): Promise<boolean> => {
    setIsLoading(true);
    try {
      const res = await apiGateway.get(
        `/api/chat/history?sessionId=${encodeURIComponent(existingSessionId)}`
      );
      const data = await res.json();

      if (res.ok && data.sessionId && data.status !== "ENDED") {
        setSessionId(data.sessionId);
        setCustomerName(data.customerName);
        setCompany(data.company);
        setIsCompanyLoading(false);
        const loadedQuestions: QuestionItem[] = data.questions || [];
        setQuestions(loadedQuestions);

        const initialBubbles: ChatBubble[] = [
          {
            id: "greeting",
            sender: "BOT",
            text: `Hi ${data.customerName}! Let's go through our questions one by one.`,
            createdAt: new Date().toISOString(),
          },
        ];

        const askedIds: string[] = [];
        for (const item of data.interactions || []) {
          if (item.faqId) askedIds.push(item.faqId);
          initialBubbles.push({
            id: `q_${item.id}`,
            sender: "CUSTOMER",
            text: item.questionText,
            createdAt: item.createdAt,
          });
          (item.answers || []).forEach((ans: string, idx: number) => {
            initialBubbles.push({
              id: `a_${item.id}_${idx}`,
              sender: "BOT",
              text: ans,
              createdAt: item.createdAt,
            });
          });
        }

        setAskedFaqIds(askedIds);
        setCurrentQuestionIndex(
          Math.min(askedIds.length, loadedQuestions.length)
        );
        setBubbles(initialBubbles);
        setStep(2);
        return true;
      }

      sessionStorage.removeItem(storageKey);
      return false;
    } catch {
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  // Step 1: Submit Contact Form (saves Customer + ChatSession immediately in DB)
  const handleStartChat = async (values: {
    name: string;
    email: string;
    mobile: string;
  }) => {
    setServerError("");
    setIsLoading(true);

    try {
      const res = await apiGateway.post("/api/chat/session", {
        companyKey,
        name: values.name,
        email: values.email,
        mobile: values.mobile,
        pageUrl: typeof window !== "undefined" ? window.location.href : null,
      });

      const data = await res.json();
      if (!res.ok) {
        setServerError(data.error || "Unable to start chat.");
        return;
      }

      setSessionId(data.sessionId);
      setCustomerName(data.customerName);
      setCompany(data.company);
      setQuestions(data.questions || []);
      setCurrentQuestionIndex(0);
      setAskedFaqIds([]);
      setChatEnded(false);
      setPendingFeedback(null);
      setShowCurrentQuestion(true);

      setBubbles([
        {
          id: "greeting",
          sender: "BOT",
          text: `Hi ${data.customerName}! Tap any question below and I'll send you the answer right away.`,
          createdAt: new Date().toISOString(),
        },
      ]);

      try {
        sessionStorage.setItem(
          storageKey,
          JSON.stringify({ sessionId: data.sessionId, name: data.customerName })
        );
      } catch {}

      setStep(2);
    } catch {
      setServerError("Network error. Please check your connection.");
    } finally {
      setIsLoading(false);
    }
  };

  const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  // Step 2: Tap current question -> saves question & answers to DB immediately, then advances to next question
  const handleSelectQuestion = async (q: QuestionItem) => {
    if (!sessionId || isBotTyping || chatEnded) return;

    setShowCurrentQuestion(false);
    setPendingFeedback(null);
    setAnswerOptions([]);

    const nowIso = new Date().toISOString();
    setBubbles((prev) => [
      ...prev,
      {
        id: `q_${Date.now()}`,
        sender: "CUSTOMER",
        text: q.question,
        createdAt: nowIso,
      },
    ]);

    setAskedFaqIds((prev) => (prev.includes(q.id) ? prev : [...prev, q.id]));
    setIsBotTyping(true);

    try {
      const res = await apiGateway.post("/api/chat/select", {
        sessionId,
        faqId: q.id,
      });

      const data = await res.json();
      if (!res.ok) {
        setIsBotTyping(false);
        setBubbles((prev) => [
          ...prev,
          {
            id: `err_${Date.now()}`,
            sender: "BOT",
            text: data.error || "Unable to load answer.",
            createdAt: new Date().toISOString(),
          },
        ]);
        setShowCurrentQuestion(true);
        return;
      }

      const options: AnswerOption[] = Array.isArray(data.answerOptions)
        ? data.answerOptions
        : [];
      const hasBranching = options.some((opt) => Boolean(opt.nextFaq));

      if (hasBranching) {
        setAnswerOptions(options);
        setIsBotTyping(false);
      } else {
        const answers: string[] = data.answers || [];
        for (let i = 0; i < answers.length; i++) {
          await delay(350);
          setBubbles((prev) => [
            ...prev,
            {
              id: `a_${data.interactionId}_${i}`,
              sender: "BOT",
              text: answers[i],
              createdAt: new Date().toISOString(),
            },
          ]);
        }

        setIsBotTyping(false);

        setPendingFeedback({
          interactionId: data.interactionId,
          answered: false,
          helpful: null,
        });

        setShowCurrentQuestion(true);
      }
    } catch {
      setIsBotTyping(false);
      setBubbles((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          sender: "BOT",
          text: "Connection error. Please try selecting the question again.",
          createdAt: new Date().toISOString(),
        },
      ]);
      setShowCurrentQuestion(true);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputMessage.trim();
    if (!trimmed || !sessionId || isBotTyping || chatEnded) return;

    setInputMessage("");
    setShowCurrentQuestion(false);
    setPendingFeedback(null);
    setAnswerOptions([]);

    setBubbles((prev) => [
      ...prev,
      {
        id: `u_${Date.now()}`,
        sender: "CUSTOMER",
        text: trimmed,
        createdAt: new Date().toISOString(),
      },
    ]);

    setIsBotTyping(true);
    try {
      const res = await apiGateway.post("/api/chat/ask", {
        sessionId,
        message: trimmed,
      });

      const data = await res.json();
      if (!res.ok) {
        setIsBotTyping(false);
        setBubbles((prev) => [
          ...prev,
          {
            id: `err_${Date.now()}`,
            sender: "BOT",
            text: data.error || "Unable to process your question.",
            createdAt: new Date().toISOString(),
          },
        ]);
        setShowCurrentQuestion(true);
        return;
      }

      const options: AnswerOption[] = Array.isArray(data.answerOptions)
        ? data.answerOptions
        : [];
      const hasBranching = options.some((opt) => Boolean(opt.nextFaq));

      if (data.matched && data.faqId) {
        setAskedFaqIds((prev) =>
          prev.includes(data.faqId) ? prev : [...prev, data.faqId]
        );
      }

      if (data.matched && hasBranching) {
        setBubbles((prev) => [
          ...prev,
          {
            id: `ask_prompt_${data.interactionId}`,
            sender: "BOT",
            text: `Here are the options for "${data.question}":`,
            createdAt: new Date().toISOString(),
          },
        ]);
        setAnswerOptions(options);
        setIsBotTyping(false);
      } else {
        const answers: string[] = data.answers || [];
        for (let i = 0; i < answers.length; i++) {
          await delay(350);
          setBubbles((prev) => [
            ...prev,
            {
              id: `ask_a_${data.interactionId}_${i}`,
              sender: "BOT",
              text: answers[i],
              createdAt: new Date().toISOString(),
            },
          ]);
        }

        setIsBotTyping(false);
        if (data.matched && data.interactionId) {
          setPendingFeedback({
            interactionId: data.interactionId,
            answered: false,
            helpful: null,
          });
        }
        setShowCurrentQuestion(true);
      }
    } catch {
      setIsBotTyping(false);
      setBubbles((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          sender: "BOT",
          text: "Connection error. Please try again.",
          createdAt: new Date().toISOString(),
        },
      ]);
      setShowCurrentQuestion(true);
    }
  };

  const handleSelectAnswerOption = async (opt: AnswerOption) => {
    if (isBotTyping || chatEnded) return;
    setAnswerOptions([]);

    if (opt.nextFaq) {
      await handleSelectQuestion(opt.nextFaq);
      return;
    }

    setBubbles((prev) => [
      ...prev,
      {
        id: `ans_pick_${Date.now()}`,
        sender: "CUSTOMER",
        text: opt.answer,
        createdAt: new Date().toISOString(),
      },
    ]);
    setShowCurrentQuestion(true);
  };

  const handleSkipQuestion = () => {
    if (isBotTyping || chatEnded) return;
    setPendingFeedback(null);
    setCurrentQuestionIndex((prev) => Math.min(prev + 1, questions.length));
  };

  const handleRestartQuestions = () => {
    if (isBotTyping || chatEnded) return;
    setPendingFeedback(null);
    setCurrentQuestionIndex(0);
    setShowCurrentQuestion(true);
  };

  const handleFeedback = async (helpful: boolean) => {
    if (!pendingFeedback || pendingFeedback.answered) return;

    const interactionId = pendingFeedback.interactionId;
    setPendingFeedback({
      interactionId,
      answered: true,
      helpful,
    });

    try {
      await apiGateway.post("/api/chat/feedback", {
        interactionId,
        helpful,
      });
    } catch {}

    if (!helpful && company?.contactInfo) {
      setBubbles((prev) => [
        ...prev,
        {
          id: `contact_${Date.now()}`,
          sender: "BOT",
          text: `Sorry that didn't fully help! You can reach our team directly:\n${company.contactInfo}`,
          createdAt: new Date().toISOString(),
        },
      ]);
    }
  };

  const handleEndChat = async () => {
    if (!sessionId || chatEnded) return;
    try {
      await apiGateway.post("/api/chat/end", { sessionId }, { keepalive: true });
    } catch {}

    try {
      sessionStorage.removeItem(storageKey);
    } catch {}

    setChatEnded(true);
    setShowCurrentQuestion(false);
    setPendingFeedback(null);
    setAnswerOptions([]);
    setBubbles((prev) => [
      ...prev,
      {
        id: `end_${Date.now()}`,
        sender: "BOT",
        text: `Thank you for chatting with us, ${customerName}! Your conversation has been saved.`,
        createdAt: new Date().toISOString(),
      },
    ]);
  };

  const handleRestartChat = () => {
    setSessionId(null);
    setBubbles([]);
    setAskedFaqIds([]);
    setCurrentQuestionIndex(0);
    setChatEnded(false);
    setPendingFeedback(null);
    setStep(1);
  };

  const handleCloseWidget = () => {
    // If closing the widget window while session is active, automatically save/end the session
    if (sessionId && !chatEnded) {
      apiGateway.sendBeacon("/api/chat/end", { sessionId });
      try {
        sessionStorage.removeItem(storageKey);
      } catch {}
      setChatEnded(true);
      setShowCurrentQuestion(false);
    }

    if (typeof window !== "undefined") {
      window.parent.postMessage({ type: "CHATBOT_CLOSE" }, "*");
    }
  };

  return (
    <div className="flex flex-col h-screen w-screen max-w-full max-h-full bg-slate-50 text-slate-900 overflow-hidden">
      {/* ================= STEP 1: MODERN START CHAT / CONTACT US UI ================= */}
      {step === 1 && (
        <div className="flex-1 flex flex-col bg-slate-50 overflow-y-auto custom-scrollbar">
          {isCompanyLoading ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 space-y-3">
              <div
                className="w-10 h-10 border-4 border-t-transparent rounded-full animate-spin"
                style={{ borderColor: `${themeColor} transparent ${themeColor} ${themeColor}` }}
              />
              <p className="text-xs font-medium text-slate-500">
                Loading support chat...
              </p>
            </div>
          ) : (
            <>
              {/* Gradient Hero Header */}
              <div
                className="relative px-5 pt-5 pb-12 text-white overflow-hidden shrink-0"
                style={{
                  background: `linear-gradient(135deg, ${themeColor} 0%, #4F46E5 60%, #7C3AED 100%)`,
                }}
              >
                <div className="absolute -top-10 -right-10 w-36 h-36 rounded-full bg-white/10 blur-2xl pointer-events-none" />
                <div className="absolute -bottom-8 -left-8 w-28 h-28 rounded-full bg-white/10 blur-xl pointer-events-none" />

                <div className="relative flex items-start justify-between mb-4">
                  <div className="flex items-center space-x-3.5">
                    <div className="w-14 h-14 rounded-2xl bg-white/95 p-0.5 flex items-center justify-center shadow-lg overflow-hidden shrink-0">
                      {company?.logoUrl ? (
                        <img
                          src={company.logoUrl}
                          alt={company.name}
                          className="w-full h-full object-cover rounded-[14px]"
                        />
                      ) : (
                        <div
                          className="w-full h-full rounded-[14px] flex items-center justify-center"
                          style={{ backgroundColor: themeColor }}
                        >
                          <Building2 className="w-6 h-6 text-white" />
                        </div>
                      )}
                    </div>
                    <div>
                      <span className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full bg-white/15 backdrop-blur-sm text-[10px] font-semibold uppercase tracking-wider text-white/95 mb-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        <span>Online • Instant Replies</span>
                      </span>
                      <h1 className="text-lg font-bold tracking-tight text-white leading-tight">
                        {company?.name || "Support Chat"}
                      </h1>
                    </div>
                  </div>

                  <button
                    onClick={handleCloseWidget}
                    aria-label="Close chat window"
                    className="p-2 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 backdrop-blur-sm rounded-full transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <p className="relative text-xs sm:text-sm text-white/90 leading-relaxed">
                  {company?.welcomeMessage ||
                    "Welcome! Please fill in your contact details to view instant answers."}
                </p>
              </div>

              {/* Elevated Contact Us / Start Chat Card */}
              <div className="relative z-10 -mt-7 px-4 pb-5 flex-1 flex flex-col justify-between">
                <div className="bg-white rounded-3xl shadow-xl shadow-slate-900/5 border border-slate-200/70 p-5">
                  <div className="mb-3.5">
                    <h2 className="text-sm font-bold text-slate-900">
                      Contact Us &amp; Start Chat
                    </h2>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Share your details below to get instant answers.
                    </p>
                  </div>

                  <ContactForm
                    themeColor={themeColor}
                    isLoading={isLoading}
                    serverError={serverError}
                    onSubmit={handleStartChat}
                  />
                </div>

                {company?.contactInfo && (
                  <div className="mt-4 p-3 bg-white rounded-2xl border border-slate-200/70 flex items-center justify-center space-x-2 text-[11px] text-slate-600 shadow-xs">
                    {company.logoUrl && (
                      <img
                        src={company.logoUrl}
                        alt={company.name}
                        className="w-5 h-5 rounded-md object-cover shrink-0"
                      />
                    )}
                    <span className="truncate">{company.contactInfo}</span>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* ================= STEP 2: CLEAN MINIMAL BOT UI ================= */}
      {step === 2 && (
        <div className="flex-1 flex flex-col h-full overflow-hidden bg-white">
          {/* Minimal White Header */}
          <header className="px-4 py-3.5 bg-white border-b border-slate-100 flex items-center justify-between shrink-0 z-10">
            <div className="flex items-center space-x-2.5 truncate">
              {company?.logoUrl ? (
                <img
                  src={company.logoUrl}
                  alt={company.name}
                  className="w-8 h-8 rounded-xl object-cover border border-slate-100"
                />
              ) : (
                <div
                  className="w-8 h-8 rounded-xl flex items-center justify-center font-bold text-sm text-white shadow-xs shrink-0"
                  style={{ backgroundColor: themeColor }}
                >
                  {company?.name ? company.name.charAt(0).toUpperCase() : "B"}
                </div>
              )}
              <h2 className="font-bold text-[15px] text-slate-900 leading-tight truncate">
                {company?.name || "Support Bot"}
              </h2>
            </div>

            <div className="flex items-center space-x-1">
              <button
                onClick={handleRestartChat}
                aria-label="Refresh chat"
                title="Refresh Chat"
                className="p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
                style={{ color: themeColor }}
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              {!chatEnded && (
                <button
                  onClick={handleEndChat}
                  aria-label="End chat"
                  title="End Chat"
                  className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              )}
              <button
                onClick={handleCloseWidget}
                aria-label="Minimize chat window"
                title="Minimize"
                className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Clean Conversation History */}
          <main className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-white custom-scrollbar">
            {/* Centered Date Divider */}
            <div className="flex items-center space-x-3 py-1">
              <div className="flex-1 h-px bg-slate-100" />
              <span className="text-[11px] font-semibold text-slate-400">
                {new Date().toLocaleDateString("en-US", {
                  month: "long",
                  day: "numeric",
                  year: "numeric",
                })}
              </span>
              <div className="flex-1 h-px bg-slate-100" />
            </div>

            {/* Online Status */}
            <div className="text-[11px] text-slate-400 font-medium pl-1 -mb-1">
              We&apos;re online ...
            </div>

            {bubbles.map((b) => (
              <MessageBubble
                key={b.id}
                sender={b.sender}
                text={b.text}
                timestamp={b.createdAt}
                themeColor={themeColor}
              />
            ))}

            {isBotTyping && <TypingIndicator themeColor={themeColor} />}

            {/* Selectable Answer Options (Left side with distinct color) */}
            {answerOptions.length > 0 && !isBotTyping && !chatEnded && (
              <div className="flex flex-col items-start space-y-2 pt-1 animate-fadeIn">
                <span className="text-[11px] font-semibold text-emerald-700 pl-1">
                  Select an option to continue:
                </span>
                {answerOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectAnswerOption(opt)}
                    className="max-w-[90%] text-left px-4 py-2 rounded-2xl rounded-tl-sm border border-emerald-300 bg-emerald-50/90 hover:bg-emerald-100 text-emerald-900 active:scale-[0.98] transition-all text-[13px] font-medium shadow-xs"
                  >
                    {opt.answer}
                  </button>
                ))}
              </div>
            )}

            {/* Quick Reply Buttons for Feedback */}
            {pendingFeedback && !isBotTyping && (
              <div className="flex flex-wrap items-center justify-end gap-2 pt-1 animate-fadeIn">
                <button
                  type="button"
                  disabled={pendingFeedback.answered}
                  onClick={() => handleFeedback(true)}
                  aria-label="Yes, this was helpful"
                  className="px-4 py-2 rounded-full text-[13px] font-medium transition-all active:scale-[0.98] disabled:opacity-60 text-white shadow-xs"
                  style={{
                    backgroundColor:
                      pendingFeedback.helpful === false ? "#94A3B8" : themeColor,
                  }}
                >
                  Yes, sure!
                </button>
                <button
                  type="button"
                  disabled={pendingFeedback.answered}
                  onClick={() => handleFeedback(false)}
                  aria-label="No, this was not helpful"
                  className="px-4 py-2 rounded-full text-[13px] font-medium border bg-white hover:bg-slate-50 transition-all active:scale-[0.98] disabled:opacity-60"
                  style={{
                    borderColor:
                      pendingFeedback.helpful === false ? "#EF4444" : themeColor,
                    color:
                      pendingFeedback.helpful === false ? "#EF4444" : themeColor,
                  }}
                >
                  No, thanks!
                </button>
              </div>
            )}

            {/* Suggested Reply Pills (First 3 unanswered questions by default) */}
            {showCurrentQuestion && !isBotTyping && !chatEnded && (
              <QuestionList
                questions={questions}
                askedFaqIds={askedFaqIds}
                themeColor={themeColor}
                disabled={isBotTyping}
                onSelect={handleSelectQuestion}
                onResetAsked={() => setAskedFaqIds([])}
              />
            )}

            {chatEnded && (
              <div className="pt-2 flex justify-center">
                <button
                  onClick={handleRestartChat}
                  className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-full text-xs font-semibold text-white shadow-sm hover:brightness-105 transition-all"
                  style={{ backgroundColor: themeColor }}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Start New Chat</span>
                </button>
              </div>
            )}

            <div ref={messagesEndRef} />
          </main>

          {!chatEnded && (
            <form
              onSubmit={handleSendMessage}
              className="px-4 py-3 bg-white border-t border-slate-100 shrink-0"
            >
              <div className="flex items-center space-x-2 bg-[#F1F2F6] rounded-full px-4 py-2 focus-within:ring-2 focus-within:ring-slate-300 transition-all">
                <input
                  type="text"
                  value={inputMessage}
                  onChange={(e) => setInputMessage(e.target.value)}
                  disabled={isBotTyping}
                  maxLength={500}
                  placeholder="Enter message"
                  aria-label="Enter message"
                  className="flex-1 bg-transparent text-[13px] text-slate-900 placeholder-slate-400 focus:outline-none disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={!inputMessage.trim() || isBotTyping}
                  aria-label="Send message"
                  className="p-1.5 rounded-full transition-all disabled:opacity-40 hover:scale-105 active:scale-95"
                  style={{ color: themeColor }}
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}

          {company?.contactInfo && (
            <footer className="px-4 pb-2 bg-white shrink-0">
              <div className="text-[10px] text-slate-400 text-center truncate">
                {company.contactInfo}
              </div>
            </footer>
          )}
        </div>
      )}
    </div>
  );
}
