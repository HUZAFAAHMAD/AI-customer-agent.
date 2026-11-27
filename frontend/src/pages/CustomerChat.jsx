import { useState, useEffect, useRef, useCallback } from "react";
import { API_BASE_URL } from "../apiConfig";

const MAX_MESSAGE_LENGTH = 2000;

function ChatNovaAvatar({ size = 44, showStatus = false }) {
  return (
    <div className="nova-avatar-wrap" style={{ width: size, height: size }}>
      <svg
        viewBox="0 0 64 64"
        width={size}
        height={size}
        className="nova-avatar-svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="novaBg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#EDE9FE" />
            <stop offset="100%" stopColor="#DDD6FE" />
          </linearGradient>
          <linearGradient id="novaHead" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#E9E4FA" />
          </linearGradient>
          <linearGradient id="novaVisor" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#1E1B4B" />
            <stop offset="100%" stopColor="#0F0D2E" />
          </linearGradient>
        </defs>
        <circle cx="32" cy="32" r="32" fill="url(#novaBg)" />
        {/* Antenna */}
        <line x1="32" y1="14" x2="35" y2="7" stroke="#7C3AED" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="35.5" cy="6.5" r="2.5" fill="#6D28D9" />
        {/* Ear pods */}
        <rect x="11" y="25" width="5" height="12" rx="2.5" fill="#7C3AED" />
        <rect x="48" y="25" width="5" height="12" rx="2.5" fill="#7C3AED" />
        {/* Robot head */}
        <rect x="14" y="15" width="36" height="30" rx="14" fill="url(#novaHead)" stroke="#C4B5FD" strokeWidth="1.2" />
        {/* Visor */}
        <rect x="19" y="21" width="26" height="16" rx="8" fill="url(#novaVisor)" />
        {/* Happy eyes */}
        <path d="M24 29 Q26.5 26 29 29" fill="none" stroke="#A7F3D0" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M35 29 Q37.5 26 40 29" fill="none" stroke="#A7F3D0" strokeWidth="2.4" strokeLinecap="round" />
        {/* Body hint */}
        <path d="M21 48 C21 43, 43 43, 43 48 L45 58 L19 58 Z" fill="url(#novaHead)" stroke="#C4B5FD" strokeWidth="1" />
      </svg>
      {showStatus && <span className="nova-online-dot" title="Online" />}
    </div>
  );
}

export default function CustomerChat() {
  const messagesEndRef = useRef(null);
  const messagesAreaRef = useRef(null);
  const inputRef = useRef(null);
  const abortControllerRef = useRef(null);
  const shouldAutoScrollRef = useRef(true);

  const [sessionId, setSessionId] = useState(() => {
    const saved = localStorage.getItem("chat_session_id");
    if (saved) return saved;
    const newId = `session_${Date.now()}`;
    localStorage.setItem("chat_session_id", newId);
    return newId;
  });

  const [darkMode, setDarkMode] = useState(() => {
    return localStorage.getItem("chatnova_theme") === "dark";
  });

  const [messages, setMessages] = useState([
    {
      id: "welcome",
      role: "assistant",
      content: "Hello! 👋\nHow can I help you today with your orders, returns, shipping, or warranty?",
      time: "Just now",
      sources: [],
    },
  ]);

  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorState, setErrorState] = useState(null); // { type, title, message, retryText }
  const [validationError, setValidationError] = useState(null);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [copiedId, setCopiedId] = useState(null);
  const [reactions, setReactions] = useState({});
  const [isInputFocused, setIsInputFocused] = useState(false);

  const sampleQuestions = [
    "What is your return policy?",
    "How long does shipping take?",
    "What are the return fees for opened items?",
    "I bought parcel 1 year ago still not arrived, this is fraud!",
  ];

  // Responsive placeholder detection for mobile devices
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth <= 768 : false
  );

  useEffect(() => {
    function handleResize() {
      setIsMobile(window.innerWidth <= 768);
    }
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Online / Offline listener
  useEffect(() => {
    function handleOnline() {
      setIsOnline(true);
    }
    function handleOffline() {
      setIsOnline(false);
    }
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // Persist theme choice
  useEffect(() => {
    localStorage.setItem("chatnova_theme", darkMode ? "dark" : "light");
  }, [darkMode]);

  // Smart auto-scroll: only scroll smoothly if user is already near the bottom
  const handleMessagesScroll = useCallback(() => {
    const el = messagesAreaRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    shouldAutoScrollRef.current = distanceFromBottom < 110;
  }, []);

  useEffect(() => {
    if (shouldAutoScrollRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, errorState]);

  function formatCleanText(raw) {
    return (raw || "")
      .replace(/<scratchpad>[\s\S]*?<\/scratchpad>/gi, "")
      .replace(/<scratchpad>[\s\S]*/gi, "")
      .replace(/<\/?scratchpad>/gi, "")
      .replace(/\*{3,}/g, "");
  }

  function renderInlineFormatting(text) {
    // Parse inline **bold**, `code`, and [label](url) or bare https:// links
    const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s)]+)/g;
    const parts = [];
    let lastIdx = 0;
    let match;

    while ((match = tokenRegex.exec(text)) !== null) {
      if (match.index > lastIdx) {
        parts.push(text.slice(lastIdx, match.index));
      }
      const token = match[0];
      if (token.startsWith("**") && token.endsWith("**")) {
        parts.push(<strong key={match.index}>{token.slice(2, -2)}</strong>);
      } else if (token.startsWith("`") && token.endsWith("`")) {
        parts.push(<code key={match.index} className="nova-inline-code">{token.slice(1, -1)}</code>);
      } else if (token.startsWith("[")) {
        const linkMatch = token.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
        if (linkMatch) {
          parts.push(
            <a
              key={match.index}
              href={linkMatch[2]}
              target="_blank"
              rel="noopener noreferrer"
              className="nova-md-link"
            >
              {linkMatch[1]}
            </a>
          );
        } else {
          parts.push(token);
        }
      } else {
        parts.push(
          <a
            key={match.index}
            href={token}
            target="_blank"
            rel="noopener noreferrer"
            className="nova-md-link"
          >
            {token}
          </a>
        );
      }
      lastIdx = tokenRegex.lastIndex;
    }

    if (lastIdx < text.length) {
      parts.push(text.slice(lastIdx));
    }
    return parts.length > 0 ? parts : text;
  }

  function renderFormattedContent(raw) {
    const clean = formatCleanText(raw);
    const lines = clean.split("\n");
    const blocks = [];
    let listItems = [];
    let listType = null; // "ul" | "ol"

    function flushList(keyPrefix) {
      if (listItems.length === 0) return;
      if (listType === "ol") {
        blocks.push(
          <ol key={`${keyPrefix}-ol`} className="nova-md-list nova-md-ol">
            {listItems.map((item, idx) => (
              <li key={idx}>{renderInlineFormatting(item)}</li>
            ))}
          </ol>
        );
      } else {
        blocks.push(
          <ul key={`${keyPrefix}-ul`} className="nova-md-list nova-md-ul">
            {listItems.map((item, idx) => (
              <li key={idx}>{renderInlineFormatting(item)}</li>
            ))}
          </ul>
        );
      }
      listItems = [];
      listType = null;
    }

    lines.forEach((rawLine, idx) => {
      const line = rawLine.trimEnd();
      const trimmed = line.trim();

      if (!trimmed) {
        flushList(`l${idx}`);
        return;
      }

      // Headings (###, ##, #)
      const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
      if (headingMatch) {
        flushList(`l${idx}`);
        const level = headingMatch[1].length;
        blocks.push(
          level === 1 ? (
            <h4 key={`h-${idx}`} className="nova-md-h1">
              {renderInlineFormatting(headingMatch[2])}
            </h4>
          ) : (
            <h5 key={`h-${idx}`} className="nova-md-h2">
              {renderInlineFormatting(headingMatch[2])}
            </h5>
          )
        );
        return;
      }

      // Bullet list (- , * , • )
      const ulMatch = trimmed.match(/^[-*•]\s+(.+)$/);
      if (ulMatch) {
        if (listType === "ol") flushList(`l${idx}`);
        listType = "ul";
        listItems.push(ulMatch[1]);
        return;
      }

      // Numbered list (1. , 2. )
      const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
      if (olMatch) {
        if (listType === "ul") flushList(`l${idx}`);
        listType = "ol";
        listItems.push(olMatch[1]);
        return;
      }

      // Regular paragraph
      flushList(`l${idx}`);
      blocks.push(<p key={`p-${idx}`}>{renderInlineFormatting(trimmed)}</p>);
    });

    flushList("end");
    return blocks;
  }

  function handleStopGeneration() {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setMessages((prev) =>
      prev.map((msg) => (msg.isStreaming ? { ...msg, isStreaming: false } : msg))
    );
    setLoading(false);
  }

  // Keyboard accessibility: Escape stops generation
  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === "Escape" && loading) {
        handleStopGeneration();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [loading]);

  async function sendMessage(textToSend, options = {}) {
    const text = (textToSend !== undefined ? textToSend : query).trim();
    if (!text || loading) return;

    if (text.length > MAX_MESSAGE_LENGTH) {
      setValidationError({
        title: "Message is too long",
        message: "Please shorten your message and try again.",
      });
      return;
    }

    if (!navigator.onLine) {
      setIsOnline(false);
      setErrorState({
        type: "network",
        title: "Connection interrupted",
        message: "Please check your internet connection. We'll try to reconnect.",
        retryText: text,
      });
      return;
    }

    setValidationError(null);
    setErrorState(null);
    shouldAutoScrollRef.current = true;

    const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const aiMessageId = options.replaceMessageId || Date.now() + 1;

    if (options.replaceMessageId) {
      // Regenerate flow: smoothly reset the existing assistant message in place
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === options.replaceMessageId
            ? {
                ...msg,
                content: "",
                sources: [],
                cacheHit: false,
                source: undefined,
                latency: undefined,
                severity: undefined,
                time: nowTime,
                isStreaming: true,
                isFailed: false,
              }
            : msg
        )
      );
    } else {
      const userMessage = {
        id: Date.now(),
        role: "user",
        content: text,
        time: nowTime,
      };
      const initialAiMessage = {
        id: aiMessageId,
        role: "assistant",
        content: "",
        time: nowTime,
        sources: [],
        isStreaming: true,
      };
      setMessages((prev) => [...prev, userMessage, initialAiMessage]);
      if (textToSend === undefined) {
        setQuery("");
      } else {
        setQuery("");
      }
    }

    setLoading(true);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      // Connect to Server-Sent Events (SSE) streaming endpoint (100% same backend contract)
      const response = await fetch(`${API_BASE_URL}/api/chat/stream/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: text, session_id: sessionId }),
        signal: controller.signal,
      });

      if (!response.ok) {
        if (response.status === 429) {
          throw new Error("RATE_LIMIT");
        }
        throw new Error("Failed to connect to streaming server.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let accumulatedContent = "";
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop();

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const event = JSON.parse(line.slice(6));
              if (event.type === "token") {
                accumulatedContent += event.content;
                setMessages((prev) =>
                  prev.map((msg) =>
                    msg.id === aiMessageId
                      ? { ...msg, content: accumulatedContent }
                      : msg
                  )
                );
              } else if (event.type === "done") {
                setMessages((prev) =>
                  prev.map((msg) =>
                    msg.id === aiMessageId
                      ? {
                          ...msg,
                          content: event.answer || accumulatedContent,
                          sources: event.sources || [],
                          cacheHit: event.cache_hit,
                          source: event.source,
                          latency: event.latency_ms,
                          severity: event.severity,
                          isStreaming: false,
                        }
                      : msg
                  )
                );
              }
            } catch (jsonErr) {
              // ignore partial line parsing
            }
          }
        }
      }

      if (buffer.startsWith("data: ")) {
        try {
          const event = JSON.parse(buffer.slice(6));
          if (event.type === "done") {
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === aiMessageId
                  ? {
                      ...msg,
                      content: event.answer || accumulatedContent,
                      sources: event.sources || [],
                      cacheHit: event.cache_hit,
                      source: event.source,
                      latency: event.latency_ms,
                      severity: event.severity,
                      isStreaming: false,
                    }
                  : msg
              )
            );
          }
        } catch (e) {}
      }

      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === aiMessageId ? { ...msg, isStreaming: false } : msg
        )
      );
      setLoading(false);
      abortControllerRef.current = null;
    } catch (err) {
      if (err.name === "AbortError") {
        setLoading(false);
        abortControllerRef.current = null;
        return;
      }

      // Fallback: standard POST request if streaming connection drops (100% same backend logic)
      try {
        const res = await fetch(`${API_BASE_URL}/api/chat/`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query: text, session_id: sessionId }),
          signal: controller.signal,
        });

        if (!res.ok) {
          throw new Error(res.status === 429 ? "RATE_LIMIT" : "SERVER_ERROR");
        }

        const data = await res.json();
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === aiMessageId
              ? {
                  ...msg,
                  content: data.answer,
                  sources: data.sources || [],
                  cacheHit: data.cache_hit,
                  source: data.source,
                  latency: data.latency_ms,
                  severity: data.severity,
                  isStreaming: false,
                }
              : msg
          )
        );
        setLoading(false);
        abortControllerRef.current = null;
      } catch (fallbackErr) {
        if (fallbackErr.name === "AbortError") {
          setLoading(false);
          abortControllerRef.current = null;
          return;
        }

        // Friendly recoverable error without losing user's message or history
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === aiMessageId
              ? { ...msg, isStreaming: false, isFailed: true }
              : msg
          )
        );

        const isRateLimit = err.message === "RATE_LIMIT" || fallbackErr.message === "RATE_LIMIT";
        setErrorState({
          type: !navigator.onLine ? "network" : isRateLimit ? "rate_limit" : "api",
          title: !navigator.onLine
            ? "Connection interrupted"
            : isRateLimit
            ? "Too many requests"
            : "Something went wrong",
          message: !navigator.onLine
            ? "Please check your internet connection. We'll try to reconnect."
            : isRateLimit
            ? "Please wait a moment before trying again."
            : "I couldn't generate a response. Please try again.",
          retryText: text,
          failedAiId: aiMessageId,
        });
        setLoading(false);
        abortControllerRef.current = null;
      }
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    sendMessage();
  }

  function handleRetry() {
    if (!errorState?.retryText || loading) return;
    const { retryText, failedAiId } = errorState;
    sendMessage(retryText, { replaceMessageId: failedAiId });
  }

  function handleRegenerate(aiMsgId) {
    if (loading) return;
    const idx = messages.findIndex((m) => m.id === aiMsgId);
    if (idx <= 0) return;
    // Find the preceding user message
    for (let i = idx - 1; i >= 0; i--) {
      if (messages[i].role === "user") {
        sendMessage(messages[i].content, { replaceMessageId: aiMsgId });
        return;
      }
    }
  }

  async function handleCopy(msgId, rawContent) {
    const clean = formatCleanText(rawContent).trim();
    if (!clean) return;
    try {
      await navigator.clipboard.writeText(clean);
      setCopiedId(msgId);
      setTimeout(() => {
        setCopiedId((current) => (current === msgId ? null : current));
      }, 1600);
    } catch {
      // ignore clipboard errors in restricted contexts
    }
  }

  function handleReaction(msgId, type) {
    setReactions((prev) => ({
      ...prev,
      [msgId]: prev[msgId] === type ? null : type,
    }));
  }

  function handleResetChat() {
    if (loading) {
      handleStopGeneration();
    }
    fetch(`${API_BASE_URL}/api/chat/clear/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_id: sessionId }),
    }).catch(() => {});

    const newId = `session_${Date.now()}`;
    localStorage.setItem("chat_session_id", newId);
    setSessionId(newId);
    setErrorState(null);
    setValidationError(null);
    setReactions({});
    shouldAutoScrollRef.current = true;
    setMessages([
      {
        id: `welcome_${Date.now()}`,
        role: "assistant",
        content: "Hello! 👋\nNew conversation started! How may I assist you today?",
        time: "Just now",
        sources: [],
      },
    ]);
  }

  return (
    <div className={`chat-page-container nova-chat-shell ${darkMode ? "nova-dark" : "nova-light"}`}>
      {/* Subtle Decorative Lavender Wave Accents */}
      <div className="nova-wave-top" aria-hidden="true" />
      <div className="nova-wave-bottom" aria-hidden="true" />

      {/* Top Header */}
      <div className="chat-header nova-header">
        <div className="nova-header-left">
          <ChatNovaAvatar size={46} showStatus />
          <div className="chat-header-info">
            <h2>SupportAI</h2>
            <p className="nova-subtitle">
              Online · Always here to help <span className="nova-heart">💜</span>
            </p>
          </div>
        </div>

        <div className="nova-header-actions">
          <button
            type="button"
            onClick={() => setDarkMode((prev) => !prev)}
            className="nova-icon-btn"
            title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
            aria-label={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
          >
            {darkMode ? "☀️" : "🌙"}
          </button>
          <button
            type="button"
            onClick={handleResetChat}
            className="btn-secondary nova-new-chat-btn"
            title="Start a fresh chat session"
          >
            🔄 New Chat
          </button>
        </div>
      </div>

      {/* Offline / Reconnecting Banner */}
      {!isOnline && (
        <div className="nova-offline-banner" role="status" aria-live="polite">
          <span className="nova-spinner" aria-hidden="true" />
          <div>
            <strong>Connection interrupted</strong> — Please check your internet connection.{" "}
            <span className="nova-offline-sub">Offline · Retrying...</span>
          </div>
        </div>
      )}

      {/* Suggestion Chips */}
      <div className="suggestion-chips-container nova-chips-bar">
        <span className="chips-label">Try asking:</span>
        {sampleQuestions.map((q, idx) => (
          <button
            key={idx}
            type="button"
            className="chip-btn nova-chip"
            onClick={() => sendMessage(q)}
            disabled={loading}
          >
            {q}
          </button>
        ))}
      </div>

      {/* Messages Scroll Area */}
      <div
        className="messages-area nova-messages"
        ref={messagesAreaRef}
        onScroll={handleMessagesScroll}
      >
        {messages.map((msg) => {
          const isUser = msg.role === "user";
          const isThinking = msg.isStreaming && !msg.content;
          const cleanText = formatCleanText(msg.content);

          // Skip rendering empty failed assistant shell if error card is shown below
          if (!isUser && msg.isFailed && !cleanText.trim()) {
            return null;
          }

          return (
            <div
              key={msg.id}
              className={`message-row nova-msg-enter ${isUser ? "message-user" : "message-assistant"}`}
            >
              {!isUser && (
                <div className="nova-msg-avatar">
                  <ChatNovaAvatar size={32} />
                </div>
              )}

              <div className={`nova-msg-col ${isUser ? "nova-msg-col-user" : "nova-msg-col-ai"}`}>
                <div className={`message-bubble ${isUser ? "bubble-user nova-bubble-user" : "bubble-assistant nova-bubble-ai"}`}>
                  {/* Optional subtle badges when metadata exists */}
                  {!isUser && (msg.cacheHit || msg.severity === "high" || msg.latency) && (
                    <div className="bubble-top-meta nova-meta-row">
                      {msg.cacheHit && <span className="badge badge-cache">⚡ Instant</span>}
                      {msg.severity === "high" && <span className="badge badge-high">⚠️ Priority</span>}
                      {msg.latency && <span className="latency-label">{msg.latency}ms</span>}
                    </div>
                  )}

                  {/* Message Body */}
                  <div className="bubble-text">
                    {isThinking ? (
                      <div className="nova-typing-dots" aria-label="SupportAI is typing">
                        <span className="nova-dot" />
                        <span className="nova-dot" />
                        <span className="nova-dot" />
                      </div>
                    ) : (
                      renderFormattedContent(msg.content)
                    )}
                    {msg.isStreaming && loading && msg.content && (
                      <span className="streaming-cursor nova-cursor">|</span>
                    )}
                  </div>

                  {/* Cited Sources */}
                  {msg.sources && msg.sources.length > 0 && (
                    <div className="sources-container nova-sources">
                      <p className="sources-title">Verified Sources:</p>
                      <div className="sources-list">
                        {msg.sources.map((src, sidx) => (
                          <span key={sidx} className="source-tag nova-source-tag">
                            📄 {src.source} (Page {src.page})
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Below-bubble footer: timestamp, checkmarks, and subtle micro-interactions */}
                <div className={`nova-bubble-footer ${isUser ? "nova-footer-user" : "nova-footer-ai"}`}>
                  <span className="nova-time-text">{msg.time}</span>
                  {isUser && (
                    <span className="nova-checkmarks" aria-label="Delivered">
                      ✓✓
                    </span>
                  )}

                  {!isUser && !msg.isStreaming && msg.id !== "welcome" && !String(msg.id).startsWith("welcome_") && (
                    <div className="nova-msg-actions">
                      <button
                        type="button"
                        className={`nova-action-btn ${copiedId === msg.id ? "is-copied" : ""}`}
                        onClick={() => handleCopy(msg.id, msg.content)}
                        title="Copy response"
                        aria-label="Copy response"
                      >
                        {copiedId === msg.id ? "✓ Copied!" : "📋"}
                      </button>
                      <button
                        type="button"
                        className={`nova-action-btn ${reactions[msg.id] === "like" ? "is-active" : ""}`}
                        onClick={() => handleReaction(msg.id, "like")}
                        title="Helpful"
                        aria-label="Mark helpful"
                      >
                        👍
                      </button>
                      <button
                        type="button"
                        className={`nova-action-btn ${reactions[msg.id] === "dislike" ? "is-active" : ""}`}
                        onClick={() => handleReaction(msg.id, "dislike")}
                        title="Not helpful"
                        aria-label="Mark not helpful"
                      >
                        👎
                      </button>
                      <button
                        type="button"
                        className="nova-action-btn"
                        onClick={() => handleRegenerate(msg.id)}
                        disabled={loading}
                        title="Regenerate response"
                        aria-label="Regenerate response"
                      >
                        ↻
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {/* Recoverable Friendly Error Card */}
        {errorState && (
          <div className="nova-error-card" role="alert">
            <div className="nova-error-icon">⚠️</div>
            <div className="nova-error-body">
              <div className="nova-error-title">{errorState.title}</div>
              <div className="nova-error-desc">{errorState.message}</div>
            </div>
            {errorState.retryText && (
              <button
                type="button"
                className="nova-retry-btn"
                onClick={handleRetry}
                disabled={loading}
              >
                Try again
              </button>
            )}
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Validation notice (e.g. Message too long) */}
      {validationError && (
        <div className="nova-validation-toast" role="alert">
          <span>
            <strong>{validationError.title}:</strong> {validationError.message}
          </span>
          <button
            type="button"
            className="nova-toast-close"
            onClick={() => setValidationError(null)}
            aria-label="Dismiss"
          >
            ✕
          </button>
        </div>
      )}

      {/* Floating Pill Composer matching picture */}
      <div className="nova-composer-wrap">
        <form
          onSubmit={handleSubmit}
          className={`chat-input-form nova-composer ${isInputFocused ? "is-focused" : ""}`}
        >
          <span className="nova-attach-icon" title="Type a question below" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
            </svg>
          </span>

          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (validationError && e.target.value.trim().length <= MAX_MESSAGE_LENGTH) {
                setValidationError(null);
              }
            }}
            onFocus={() => setIsInputFocused(true)}
            onBlur={() => setIsInputFocused(false)}
            placeholder={isMobile ? "Type a message..." : "Type a message..."}
            disabled={loading}
            className="chat-input nova-input"
            aria-label="Type a message"
          />

          {query.length > MAX_MESSAGE_LENGTH - 200 && (
            <span
              className={`nova-char-count ${
                query.length > MAX_MESSAGE_LENGTH ? "over-limit" : ""
              }`}
            >
              {query.length}/{MAX_MESSAGE_LENGTH}
            </span>
          )}

          {loading ? (
            <button
              type="button"
              onClick={handleStopGeneration}
              className="nova-send-btn nova-stop-btn"
              title="Stop generation (Esc)"
              aria-label="Stop generation"
            >
              <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
                <rect x="6" y="6" width="12" height="12" rx="2.5" />
              </svg>
            </button>
          ) : (
            <button
              type="submit"
              disabled={!query.trim()}
              className="btn-send nova-send-btn"
              title="Send message"
              aria-label="Send message"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="22" y1="2" x2="11" y2="13" />
                <polygon points="22 2 15 22 11 13 2 9 22 2" fill="currentColor" stroke="none" />
              </svg>
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
