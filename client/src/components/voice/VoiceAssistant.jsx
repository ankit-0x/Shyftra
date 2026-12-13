// client/src/components/voice/VoiceAssistant.jsx
// Mounted ONCE in App.jsx, outside <Routes>, for everyone: logged-in users get the
// full assistant, guests (isGuest) get a limited, public one.
// Renders the floating action button (bottom-right), the welcome bubble and the panel.
//
// - The FAB shows only if the server says { enabled: true }
//   (VOICE_ENABLED=false, or VOICE_GUEST_ENABLED=false for guests, hides it everywhere).
// - z-40: below the sticky header (z-50), the panel (z-90), AuthModal (z-100) and
//   ConfirmActionModal (z-110), so it can never cover a modal.
// - The panel never opens by itself. It closes on route change (it is a blocking modal
//   and the page behind it just changed); the transcript is kept in memory here.
// - Welcome bubble: pops up on EVERY page load and EVERY route change with text for
//   that page, auto-dismisses after 6 s or on click. It uses no storage of any kind,
//   makes no sound and is never spoken.
// - Read aloud is ON by default for every new page load.
// - App.jsx gives this component a key per audience (guest / member), so logging in or
//   out remounts it and one person's transcript can never show up for the next.
// - A local error boundary makes any crash in here render nothing instead of taking
//   the rest of the app down.
import { Component, useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { useLocation } from "react-router";
import { AnimatePresence, motion } from "framer-motion";
import { Bot, X } from "lucide-react";
import api from "../../api/axios";
import { openAuthModal } from "../../store/authModalSlice";
import VoicePanel from "./VoicePanel";
import { getWelcomeText } from "./VoiceWelcome";

const WELCOME_MS = 6000;

class VoiceErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

// Language of the welcome text: the language the conversation has been in, else the browser's.
function welcomeLanguage(messages) {
  const last = [...messages].reverse().find((m) => m.lang && m.lang !== "auto")?.lang;
  if (last === "hi" || last === "hinglish") return last;
  if (last === "en") return "en";
  return typeof navigator !== "undefined" && navigator.language?.toLowerCase().startsWith("hi") ? "hinglish" : "en";
}

function VoiceAssistantInner({ isGuest }) {
  const dispatch = useDispatch();
  const { pathname } = useLocation();
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [welcomeKey, setWelcomeKey] = useState(0);
  const [lastPath, setLastPath] = useState(pathname);

  // Transcript + preference live here so they survive closing the panel.
  const [messages, setMessages] = useState([]);
  const [speakerOn, setSpeakerOn] = useState(true); // read aloud: ON by default

  // On every route change: close the panel and pop the welcome bubble again
  // (state adjusted during render, not in an effect).
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
    setShowWelcome(true);
    setWelcomeKey((k) => k + 1);
  }

  // Ask the server once whether the feature is on. Any failure => stay hidden.
  // When it is on, this is also the "page load" welcome.
  useEffect(() => {
    let cancelled = false;
    api
      .get(isGuest ? "/api/voice/guest/status" : "/api/voice/status")
      .then(({ data }) => {
        if (cancelled || data?.enabled !== true) return;
        setEnabled(true);
        setShowWelcome(true);
        setWelcomeKey((k) => k + 1);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isGuest]);

  useEffect(() => {
    if (!showWelcome) return undefined;
    const timer = setTimeout(() => setShowWelcome(false), WELCOME_MS);
    return () => clearTimeout(timer);
  }, [showWelcome, welcomeKey]);

  if (!enabled) return null;

  const openPanel = () => {
    setShowWelcome(false);
    setOpen(true);
  };

  // AuthModal (z-100) opens above the panel (z-90); close the panel so nothing is stacked.
  const handleLogin = () => {
    setOpen(false);
    dispatch(openAuthModal({ mode: "login" }));
  };

  return (
    <>
      <AnimatePresence>
        {showWelcome && !open && (
          <motion.button
            type="button"
            key={`voice-welcome-${welcomeKey}`}
            className="fixed z-40 right-[calc(1rem+env(safe-area-inset-right))] bottom-[calc(5.25rem+env(safe-area-inset-bottom))] max-w-60 flex items-start gap-2 text-left text-sm leading-snug bg-base-100 text-base-content border border-base-200 shadow-lg rounded-2xl rounded-br-md px-4 py-3"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.2 }}
            onClick={() => setShowWelcome(false)}
            aria-label="Dismiss tip"
          >
            <span>{getWelcomeText(pathname, welcomeLanguage(messages))}</span>
            <X className="w-4 h-4 shrink-0 mt-0.5 text-base-content/50" aria-hidden="true" />
          </motion.button>
        )}
      </AnimatePresence>

      <button
        type="button"
        className="btn btn-primary btn-circle btn-lg fixed z-40 right-[calc(1rem+env(safe-area-inset-right))] bottom-[calc(1rem+env(safe-area-inset-bottom))] shadow-lg shadow-primary/30"
        onClick={openPanel}
        aria-label="Open Shyftra assistant"
        aria-haspopup="dialog"
      >
        <Bot className="w-6 h-6" />
      </button>

      <VoicePanel
        open={open}
        onClose={() => setOpen(false)}
        messages={messages}
        setMessages={setMessages}
        speakerOn={speakerOn}
        setSpeakerOn={setSpeakerOn}
        isGuest={isGuest}
        onLogin={handleLogin}
      />
    </>
  );
}

function VoiceAssistant({ isGuest = false }) {
  return (
    <VoiceErrorBoundary>
      <VoiceAssistantInner isGuest={isGuest} />
    </VoiceErrorBoundary>
  );
}

export default VoiceAssistant;
