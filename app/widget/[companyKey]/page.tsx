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
} from "lucide-react";
import ContactForm from "@/components/ContactForm";
import QuestionList, { QuestionItem } from "@/components/QuestionList";
import MessageBubble from "@/components/MessageBubble";
import TypingIndicator from "@/components/TypingIndicator";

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
  const [showCurrentQuestion, setShowCurrentQuestion] = useState(true);

  const [isLoading, setIsLoading] = useState(false);
  const [isBotTyping, setIsBotTyping] = useState(false);
  const [serverError, setServerError] = useState("");
  const [chatEnded, setChatEnded] = useState(false);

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

      const payload = JSON.stringify({ sessionId: sid });
      if (typeof navigator !== "undefined" && navigator.sendBeacon) {
        const blob = new Blob([payload], { type: "application/json" });
        navigator.sendBeacon("/api/chat/end", blob);
      } else {
        fetch("/api/chat/end", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: payload,
          keepalive: true,
        }).catch(() => {});
      }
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
        const res = await fetch(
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
      }
    };

    initWidget();
  }, [companyKey]);

  const restoreSession = async (existingSessionId: string): Promise<boolean> => {
    setIsLoading(true);
    try {
      const res = await fetch(
        `/api/chat/history?sessionId=${encodeURIComponent(existingSessionId)}`
      );
      const data = await res.json();

      if (res.ok && data.sessionId && data.status !== "ENDED") {
        setSessionId(data.sessionId);
        setCustomerName(data.customerName);
        setCompany(data.company);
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
      const res = await fetch("/api/chat/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyKey,
          name: values.name,
          email: values.email,
          mobile: values.mobile,
          pageUrl: typeof window !== "undefined" ? window.location.href : null,
        }),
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
          text: `Hi ${data.customerName}! Let's go through our questions one by one.`,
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
      const res = await fetch("/api/chat/select", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, faqId: q.id }),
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

      const answers: string[] = data.answers || [];
      for (let i = 0; i < answers.length; i++) {
        await delay(600);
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

      // Advance one-by-one to the next question
      setCurrentQuestionIndex((prev) => prev + 1);
      setShowCurrentQuestion(true);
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
      await fetch("/api/chat/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ interactionId, helpful }),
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
      await fetch("/api/chat/end", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
        keepalive: true,
      });
    } catch {}

    try {
      sessionStorage.removeItem(storageKey);
    } catch {}

    setChatEnded(true);
    setShowCurrentQuestion(false);
    setPendingFeedback(null);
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
      const payload = JSON.stringify({ sessionId });
      if (typeof navigator !== "undefined" && navigator.sendBeacon) {
        navigator.sendBeacon(
          "/api/chat/end",
          new Blob([payload], { type: "application/json" })
        );
      } else {
        fetch("/api/chat/end", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: payload,
          keepalive: true,
        }).catch(() => {});
      }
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
      {/* ================= STEP 1: CONTACT FORM ================= */}
      {step === 1 && (
        <div className="flex-1 flex flex-col justify-between p-5 sm:p-6 bg-gradient-to-b from-white to-slate-100 overflow-y-auto custom-scrollbar">
          <div className="flex justify-end">
            <button
              onClick={handleCloseWidget}
              aria-label="Close chat window"
              className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-full transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="max-w-sm w-full mx-auto my-auto text-center">
            <div
              className="w-14 h-14 mx-auto mb-4 rounded-2xl flex items-center justify-center text-white shadow-lg overflow-hidden"
              style={{ backgroundColor: themeColor }}
            >
              {company?.logoUrl ? (
                <img
                  src={company.logoUrl}
                  alt={company.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Building2 className="w-7 h-7 text-white" />
              )}
            </div>

            <h1 className="text-xl font-bold tracking-tight text-slate-900 mb-1.5">
              {company?.name || "Support Chat"}
            </h1>

            <p className="text-xs sm:text-sm text-slate-600 mb-5 leading-relaxed">
              {company?.welcomeMessage ||
                "Welcome! Please fill in your contact details to view instant answers."}
            </p>

            <ContactForm
              themeColor={themeColor}
              isLoading={isLoading}
              serverError={serverError}
              onSubmit={handleStartChat}
            />
          </div>

          {company?.contactInfo && (
            <div className="text-center pt-4 text-[11px] text-slate-500 border-t border-slate-200/60 mt-4">
              {company.contactInfo}
            </div>
          )}
        </div>
      )}

      {/* ================= STEP 2: ONE-BY-ONE BUTTON CHAT ================= */}
      {step === 2 && (
        <div className="flex-1 flex flex-col h-full overflow-hidden bg-white">
          <header
            className="px-4 py-3 text-white flex items-center justify-between shadow-sm shrink-0 z-10"
            style={{ backgroundColor: themeColor }}
          >
            <div className="flex items-center space-x-3 truncate">
              {company?.logoUrl ? (
                <img
                  src={company.logoUrl}
                  alt={company.name}
                  className="w-8 h-8 rounded-full object-cover bg-white/20 border border-white/30"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center font-bold text-sm">
                  {company?.name ? company.name.charAt(0).toUpperCase() : "C"}
                </div>
              )}
              <div className="truncate">
                <h2 className="font-semibold text-sm leading-tight truncate">
                  {company?.name || "Support Assistant"}
                </h2>
                <div className="flex items-center space-x-1.5 text-[11px] text-white/85">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  <span>Instant FAQ Assistant</span>
                </div>
              </div>
            </div>

            <div className="flex items-center space-x-1">
              {!chatEnded && (
                <button
                  onClick={handleEndChat}
                  aria-label="End chat"
                  title="End Chat"
                  className="px-2 py-1 text-white/90 hover:text-white hover:bg-white/15 rounded-lg transition-colors text-xs flex items-center space-x-1"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>End</span>
                </button>
              )}
              <button
                onClick={handleCloseWidget}
                aria-label="Close chat window"
                title="Close"
                className="p-1.5 text-white/90 hover:text-white hover:bg-white/15 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </header>

          <main className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-slate-50/70 custom-scrollbar">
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

            {pendingFeedback && !isBotTyping && (
              <div className="bg-white border border-slate-200 rounded-2xl p-3 shadow-xs flex items-center justify-between gap-2 animate-fadeIn">
                <span className="text-xs font-semibold text-slate-700">
                  Was this helpful?
                </span>
                <div className="flex items-center space-x-1.5">
                  <button
                    type="button"
                    disabled={pendingFeedback.answered}
                    onClick={() => handleFeedback(true)}
                    aria-label="Yes, this was helpful"
                    className={`inline-flex items-center space-x-1 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                      pendingFeedback.helpful === true
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-slate-50 hover:bg-emerald-50 text-slate-700 border-slate-200"
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    <span>Yes</span>
                  </button>
                  <button
                    type="button"
                    disabled={pendingFeedback.answered}
                    onClick={() => handleFeedback(false)}
                    aria-label="No, this was not helpful"
                    className={`inline-flex items-center space-x-1 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                      pendingFeedback.helpful === false
                        ? "bg-red-600 text-white border-red-600"
                        : "bg-slate-50 hover:bg-red-50 text-slate-700 border-slate-200"
                    }`}
                  >
                    <ThumbsDown className="w-3.5 h-3.5" />
                    <span>No</span>
                  </button>
                </div>
              </div>
            )}

            {/* One-by-one Question Card */}
            {showCurrentQuestion && !isBotTyping && !chatEnded && (
              <div className="pt-1">
                <QuestionList
                  questions={questions}
                  currentIndex={currentQuestionIndex}
                  askedFaqIds={askedFaqIds}
                  themeColor={themeColor}
                  disabled={isBotTyping}
                  onSelect={handleSelectQuestion}
                  onSkip={handleSkipQuestion}
                  onRestart={handleRestartQuestions}
                />
              </div>
            )}

            {chatEnded && (
              <div className="pt-2 flex justify-center">
                <button
                  onClick={handleRestartChat}
                  className="inline-flex items-center space-x-1.5 px-4 py-2.5 rounded-full text-xs font-semibold text-white shadow-sm hover:brightness-105 transition-all"
                  style={{ backgroundColor: themeColor }}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Start New Chat</span>
                </button>
              </div>
            )}

            <div ref={messagesEndRef} />
          </main>

          <footer className="px-4 py-2.5 bg-white border-t border-slate-200 shrink-0 space-y-1.5">
            {!chatEnded && (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleRestartQuestions}
                  className="inline-flex items-center space-x-1 text-xs font-semibold text-slate-700 hover:text-slate-900 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>First question</span>
                </button>

                <button
                  type="button"
                  onClick={handleEndChat}
                  className="inline-flex items-center space-x-1 text-xs font-semibold text-red-600 hover:text-red-700 px-2.5 py-1.5 rounded-xl hover:bg-red-50 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>End chat</span>
                </button>
              </div>
            )}
            {company?.contactInfo && (
              <div className="text-[10px] text-slate-400 text-center truncate">
                {company.contactInfo}
              </div>
            )}
          </footer>
        </div>
      )}
    </div>
  );
}
