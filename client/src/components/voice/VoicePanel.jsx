// client/src/components/voice/VoicePanel.jsx
// The assistant's modal: transcript, text input, mic, read-aloud indicator.
// Information only. It asks the server and shows the text reply.
//
// - Members call POST /api/voice/query; guests (not logged in) call the public
//   POST /api/voice/guest/query. A guest who asks for an ACTION or for their OWN data
//   gets "Please log in to ..." locally, with no backend call at all.
// - There is no language setting. The server detects the language of every message
//   (script + Hinglish heuristics, then the model as a fallback) and replies in it,
//   so the user can switch language mid-conversation. The mic's recognition language is
//   the one thing browsers cannot detect, so a small EN / हि switch next to the mic picks
//   it: EN (en-IN, default) writes English as English and spoken Hindi in Roman letters
//   (Hinglish); हि (hi-IN) writes Hindi in Devanagari. It only affects speech input.
// - Read aloud is ON by default. Every assistant reply is spoken in its language,
//   earlier speech is cancelled first, and only the reply to the LATEST question is spoken.
//   Hinglish replies are spoken from a Devanagari version (`speech`) with a Hindi voice,
//   because Roman-script Hindi sounds bad in an English voice.
// - The transcript lives in memory in the parent (VoiceAssistant): it survives closing
//   the panel and navigating, and is gone on reload. Nothing is persisted.
//
// z-90: sits BELOW AuthModal (z-100) and ConfirmActionModal (z-110), and set
// explicitly because DaisyUI's .modal default would otherwise cover them.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bot,
  Loader2,
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import api from '../../api/axios';
import { useSpeechRecognition } from '../../hooks/useSpeechRecognition';
import {
  detectGuestBlock,
  detectLanguage,
  guestLoginReply,
} from '../../utils/voiceGuest';

const MAX_MESSAGES = 30;
const MAX_QUESTION_CHARS = 500;
const MEMBER_EXAMPLES = [
  'How do I clock in?',
  'What is my wallet balance?',
  'How do I withdraw money?',
];
const GUEST_EXAMPLES = [
  'What is Shyftra?',
  'How does payment work?',
  'How do I apply for a shift?',
];
const NO_HINDI_VOICE =
  "Hindi voice isn't installed on this device, so I can't read this aloud.";
const HINDI_VOICE_MISSING_FALLBACK =
  'No Hindi voice on this device, so this is read with an English voice.';

// Explicit class strings (Tailwind must see each one literally; no template interpolation).
const BUBBLE_CLASSES = {
  user: 'ml-auto max-w-[85%] px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap wrap-break-word bg-primary text-primary-content rounded-2xl rounded-br-md',
  assistant:
    'mr-auto max-w-[85%] px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap wrap-break-word bg-base-200 text-base-content rounded-2xl rounded-bl-md',
  error:
    'mr-auto max-w-[85%] px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap wrap-break-word bg-error/10 text-error rounded-2xl rounded-bl-md',
};

let messageSeq = 0;

const hasTts = () =>
  typeof window !== 'undefined' &&
  'speechSynthesis' in window &&
  'SpeechSynthesisUtterance' in window;

function stopSpeaking() {
  if (hasTts()) window.speechSynthesis.cancel();
}

const normLang = (v) =>
  String(v?.lang ?? '')
    .toLowerCase()
    .replace('_', '-');

// Speaks a reply, cancelling anything already being spoken first. Returns
// "ok" | "no-hindi-voice" (Devanagari text, no Hindi voice) | "hindi-fallback" (Hinglish read with an
// English voice because no Hindi voice exists) | "unsupported".
//   - Hindi (Devanagari)  -> Hindi voice
//   - Hinglish + `speech` -> the Devanagari version with a Hindi voice (falls back to the Roman text
//                            with an English voice if the device has no Hindi voice)
//   - English             -> Indian English voice when available
function speak(text, lang, speech) {
  if (!hasTts()) return 'unsupported';
  const synth = window.speechSynthesis;
  synth.cancel();

  // The voice list loads asynchronously: when it is still empty, let the browser decide.
  const voices = synth.getVoices?.() ?? [];
  const known = voices.length > 0;
  const hindiVoice =
    voices.find((v) => normLang(v) === 'hi-in') ??
    voices.find((v) => normLang(v).startsWith('hi'));
  const say = (utterText, target, voice) => {
    const utterance = new window.SpeechSynthesisUtterance(utterText);
    utterance.lang = target;
    if (voice) utterance.voice = voice;
    synth.speak(utterance);
  };

  const isDevanagari = lang === 'hi' || /[\u0900-\u097F]/.test(text);
  if (isDevanagari) {
    if (known && !hindiVoice) return 'no-hindi-voice';
    say(text, 'hi-IN', hindiVoice);
    return 'ok';
  }

  if (speech && (hindiVoice || !known)) {
    say(speech, 'hi-IN', hindiVoice);
    return 'ok';
  }

  const englishVoice =
    voices.find((v) => normLang(v) === 'en-in') ??
    voices.find((v) => normLang(v).startsWith('en'));
  say(text, 'en-IN', englishVoice);
  return speech && known ? 'hindi-fallback' : 'ok';
}

function PanelBody({
  onClose,
  messages,
  setMessages,
  speakerOn,
  setSpeakerOn,
  isGuest,
  onLogin,
}) {
  const [input, setInput] = useState('');
  const [ttsNote, setTtsNote] = useState('');
  const [micLang, setMicLang] = useState('en-IN'); // speech input only: 'en-IN' | 'hi-IN'
  const aliveRef = useRef(false);
  const seqRef = useRef(0); // number of the latest question; only its reply is spoken
  const speakerRef = useRef(speakerOn);
  const messagesRef = useRef(messages);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const ttsAvailable = hasTts();

  useEffect(() => {
    speakerRef.current = speakerOn;
  }, [speakerOn]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      stopSpeaking();
    };
  }, []);

  const addMessage = useCallback(
    (role, text, extra = {}) => {
      messageSeq += 1;
      const message = { id: messageSeq, role, text, ...extra };
      setMessages((prev) => [...prev, message].slice(-MAX_MESSAGES));
      return message.id;
    },
    [setMessages]
  );

  const updateMessage = useCallback(
    (id, patch) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === id ? { ...m, ...patch } : m))
      );
    },
    [setMessages]
  );

  // Speak a reply only if read-aloud is on, the panel is still mounted, and no newer
  // question has been asked since (so three quick questions speak only the last answer).
  const speakIfLatest = useCallback((seq, text, lang, speech) => {
    if (!speakerRef.current || !aliveRef.current || seq !== seqRef.current)
      return;
    const status = speak(text, lang, speech);
    setTtsNote(
      status === 'no-hindi-voice'
        ? NO_HINDI_VOICE
        : status === 'hindi-fallback'
          ? HINDI_VOICE_MISSING_FALLBACK
          : ''
    );
  }, []);

  const send = useCallback(
    async (raw) => {
      const question = String(raw ?? '')
        .trim()
        .slice(0, MAX_QUESTION_CHARS);
      if (!question) return;

      // The last few questions let the language stay consistent for short follow-ups.
      // They are never stored and never sent to the AI model.
      const previousQuestions = messagesRef.current
        .filter((m) => m.role === 'user')
        .slice(-5)
        .reverse()
        .map((m) => m.text);

      seqRef.current += 1;
      const seq = seqRef.current;
      setInput('');
      setTtsNote('');
      stopSpeaking(); // a new question silences the previous answer immediately
      addMessage('user', question);

      // Guests: actions and personal data need an account. Answer locally, no network call.
      if (isGuest) {
        const block = detectGuestBlock(question);
        if (block) {
          const lang = detectLanguage(question, previousQuestions);
          const text = guestLoginReply(block, lang);
          const speech =
            lang === 'hinglish' ? guestLoginReply(block, 'hi') : undefined;
          addMessage('assistant', text, { lang, speech, loginCta: true });
          speakIfLatest(seq, text, lang, speech);
          return;
        }
      }

      const replyId = addMessage('assistant', '', { pending: true });
      try {
        const endpoint = isGuest
          ? '/api/voice/guest/query'
          : '/api/voice/query';
        const { data } = await api.post(
          endpoint,
          previousQuestions.length
            ? { question, previousQuestions }
            : { question }
        );
        const reply =
          typeof data?.reply === 'string' && data.reply
            ? data.reply
            : "Sorry, I couldn't get an answer. Please try again.";
        const speech =
          typeof data?.speech === 'string' && data.speech
            ? data.speech
            : undefined;
        updateMessage(replyId, {
          text: reply,
          pending: false,
          lang: data?.lang,
          speech,
        });
        speakIfLatest(seq, reply, data?.lang, speech);
      } catch (err) {
        updateMessage(replyId, {
          role: 'error',
          text:
            err.response?.data?.error ||
            'Something went wrong. Please try again.',
          pending: false,
        });
      }
    },
    [addMessage, updateMessage, speakIfLatest, isGuest]
  );

  const { supported, listening, interim, error, start, stop } =
    useSpeechRecognition({
      lang: micLang,
      onFinal: send,
    });

  // Browsers cannot detect the spoken language, so the user picks it. Stop first so a
  // running recognition never keeps the old language.
  const switchMicLang = () => {
    stop();
    setMicLang((l) => (l === 'en-IN' ? 'hi-IN' : 'en-IN'));
  };

  const handleClose = useCallback(() => {
    stop();
    stopSpeaking();
    onClose();
  }, [stop, onClose]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleClose]);

  // Desktop only: don't pop the on-screen keyboard on phones.
  useEffect(() => {
    if (window.matchMedia?.('(pointer: fine)').matches)
      inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const el = listRef.current;
    el?.scrollTo?.({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  const handleSubmit = (event) => {
    event.preventDefault();
    stop();
    send(input);
  };

  const toggleMic = () => {
    if (listening) {
      stop();
    } else {
      stopSpeaking(); // don't let the mic hear our own voice
      start();
    }
  };

  const toggleSpeaker = () => {
    if (speakerOn) {
      stopSpeaking(); // turning it off silences the current reply
      setTtsNote('');
    }
    setSpeakerOn((on) => !on);
  };

  const examples = isGuest ? GUEST_EXAMPLES : MEMBER_EXAMPLES;

  return (
    <div
      className="modal modal-open modal-bottom sm:modal-middle z-90"
      role="dialog"
      aria-modal="true"
      aria-label="Shyftra assistant"
    >
      <motion.div
        className="modal-backdrop bg-neutral/40 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.15 }}
        onClick={handleClose}
      />
      <motion.div
        className="modal-box sm:max-w-md p-0 bg-base-100 rounded-t-3xl sm:rounded-3xl shadow-2xl border border-base-200 relative overflow-hidden flex flex-col max-h-[85dvh] sm:max-h-[36rem]"
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 12 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
      >
        <div className="flex items-center gap-3 px-5 pt-5 pb-3 border-b border-base-200">
          <div className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 bg-primary/10 text-primary">
            <Bot className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="font-extrabold text-base text-base-content tracking-tight">
                Shyftra Assistant
              </h3>
              {isGuest && (
                <span className="badge badge-sm badge-ghost border-base-300 font-semibold">
                  Guest
                </span>
              )}
            </div>
            <p className="text-xs text-base-content/60 truncate">
              {isGuest
                ? 'General help about Shyftra. Log in for your wallet and shifts.'
                : 'Ask how Shyftra works, or about your wallet and shifts'}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm btn-circle"
            onClick={handleClose}
            aria-label="Close assistant"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          ref={listRef}
          className="flex-1 overflow-y-auto px-5 py-4 space-y-3 min-h-48"
          aria-live="polite"
        >
          {messages.length === 0 && (
            <div className="space-y-3">
              <p className="text-sm text-base-content/70 leading-relaxed">
                {isGuest
                  ? "Hi! You're using the assistant as a guest. I can explain what Shyftra is, how it works, fees and safety. Log in to ask about your own wallet and shifts."
                  : "Hi! I can explain how things work in Shyftra and tell you about your own wallet and shifts. I can't take actions for you, but I'll show you where to do them."}
              </p>
              <div className="flex flex-wrap gap-2">
                {examples.map((example) => (
                  <button
                    key={example}
                    type="button"
                    className="btn btn-sm btn-outline rounded-full"
                    onClick={() => send(example)}
                  >
                    {example}
                  </button>
                ))}
              </div>
              {isGuest && (
                <button
                  type="button"
                  className="btn btn-sm btn-primary rounded-full"
                  onClick={onLogin}
                >
                  Log in
                </button>
              )}
            </div>
          )}

          {messages.map((message) => (
            <div key={message.id} className="flex">
              {message.pending ? (
                <div
                  className={`${BUBBLE_CLASSES.assistant} flex items-center gap-2 text-base-content/60`}
                >
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Thinking…
                </div>
              ) : (
                <div
                  className={
                    BUBBLE_CLASSES[message.role] || BUBBLE_CLASSES.assistant
                  }
                >
                  <p>{message.text}</p>
                  {message.loginCta && (
                    <button
                      type="button"
                      className="btn btn-xs btn-primary rounded-full mt-2"
                      onClick={onLogin}
                    >
                      Log in
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="px-5 pt-3 pb-5 border-t border-base-200 space-y-2">
          {error && <p className="text-xs text-error">{error}</p>}
          {listening && (
            <p className="text-xs text-base-content/60 truncate">
              Listening ({micLang === 'hi-IN' ? 'Hindi' : 'English'})… {interim}
            </p>
          )}

          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              className="input flex-1 rounded-xl"
              placeholder="Type your question…"
              value={input}
              maxLength={MAX_QUESTION_CHARS}
              onChange={(event) => setInput(event.target.value)}
              aria-label="Your question"
            />
            {supported && (
              <button
                type="button"
                className="btn btn-sm btn-ghost border border-base-300 px-2 font-bold"
                onClick={switchMicLang}
                aria-label={
                  micLang === 'hi-IN'
                    ? 'Voice input language: Hindi. Switch to English'
                    : 'Voice input language: English. Switch to Hindi'
                }
                title="Voice input language"
              >
                {micLang === 'hi-IN' ? 'हि' : 'EN'}
              </button>
            )}
            {supported && (
              <button
                type="button"
                className={
                  listening
                    ? 'btn btn-circle btn-error'
                    : 'btn btn-circle btn-ghost border border-base-300'
                }
                onClick={toggleMic}
                aria-label={listening ? 'Stop listening' : 'Start voice input'}
                aria-pressed={listening}
              >
                {listening ? (
                  <MicOff className="w-4 h-4" />
                ) : (
                  <Mic className="w-4 h-4" />
                )}
              </button>
            )}
            <button
              type="submit"
              className="btn btn-circle btn-primary"
              disabled={!input.trim()}
              aria-label="Send question"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>

          <div className="flex items-center justify-between gap-2 min-h-8">
            {ttsAvailable ? (
              <button
                type="button"
                className="btn btn-xs btn-ghost gap-1 shrink-0"
                onClick={toggleSpeaker}
                aria-pressed={speakerOn}
                aria-label={
                  speakerOn
                    ? 'Read aloud is on. Turn it off'
                    : 'Read aloud is off. Turn it on'
                }
              >
                {speakerOn ? (
                  <Volume2 className="w-4 h-4" />
                ) : (
                  <VolumeX className="w-4 h-4" />
                )}
                Read aloud: {speakerOn ? 'ON' : 'OFF'}
              </button>
            ) : (
              <span />
            )}
            {ttsNote ? (
              <p className="text-xs text-base-content/60 text-right">
                {ttsNote}
              </p>
            ) : (
              !supported && (
                <p className="text-xs text-base-content/50 text-right">
                  Voice input isn&apos;t available in this browser. You can
                  still type.
                </p>
              )
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}

function VoicePanel({ open, ...panelProps }) {
  return (
    <AnimatePresence>
      {open && <PanelBody key="voice-panel" {...panelProps} />}
    </AnimatePresence>
  );
}

export default VoicePanel;
