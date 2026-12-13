// client/src/hooks/useSpeechRecognition.js
// Thin wrapper over the browser Web Speech API.
// Feature detection only (no user-agent sniffing): `supported` is false where
// the API does not exist, and the UI simply hides the mic there.
//
//   const { supported, listening, interim, error, start, stop } =
//     useSpeechRecognition({ lang: "en-IN", onFinal: (text) => {...} });
import { useCallback, useEffect, useRef, useState } from "react";

const getRecognitionCtor = () =>
  typeof window === "undefined"
    ? null
    : window.SpeechRecognition || window.webkitSpeechRecognition || null;

const BLOCKED = "Microphone access was blocked. Allow it in your browser settings, or type your question.";

const ERROR_MESSAGES = {
  "not-allowed": BLOCKED,
  "service-not-allowed": BLOCKED,
  "audio-capture": "No microphone was found.",
  "no-speech": "I didn't hear anything. Try again.",
  network: "Voice input needs an internet connection.",
};

export function useSpeechRecognition({ lang = "en-IN", onFinal } = {}) {
  const [supported] = useState(() => getRecognitionCtor() !== null);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");

  const recRef = useRef(null);
  const langRef = useRef(lang);
  const onFinalRef = useRef(onFinal);

  // Always call the latest callback / language without re-creating start().
  useEffect(() => {
    langRef.current = lang;
    onFinalRef.current = onFinal;
  }, [lang, onFinal]);

  const start = useCallback(() => {
    const Ctor = getRecognitionCtor();
    if (!Ctor || recRef.current) return;

    const rec = new Ctor();
    rec.lang = langRef.current;
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      setError("");
      setInterim("");
      setListening(true);
    };

    rec.onresult = (event) => {
      let interimText = "";
      let finalText = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const text = result[0]?.transcript ?? "";
        if (result.isFinal) finalText += text;
        else interimText += text;
      }
      setInterim(interimText.trim());
      const heard = finalText.trim();
      if (heard) onFinalRef.current?.(heard);
    };

    rec.onerror = (event) => {
      if (event.error === "aborted") return;
      setError(ERROR_MESSAGES[event.error] ?? "Voice input stopped. Please try again or type your question.");
    };

    rec.onend = () => {
      recRef.current = null;
      setListening(false);
      setInterim("");
    };

    recRef.current = rec;
    try {
      rec.start();
    } catch {
      recRef.current = null;
      setError("Voice input could not start. Please try again.");
    }
  }, []);

  // stop() lets the browser deliver any final result before onend fires.
  const stop = useCallback(() => {
    recRef.current?.stop();
  }, []);

  // Leaving the page / closing the panel must never leave the mic open.
  useEffect(
    () => () => {
      const rec = recRef.current;
      if (!rec) return;
      rec.onstart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      rec.abort();
      recRef.current = null;
    },
    [],
  );

  return { supported, listening, interim, error, start, stop };
}