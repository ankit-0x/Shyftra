// server/src/services/voiceLanguage.js
// Decides, in code, which language the assistant must answer in, so the model
// never has to guess. Three outputs: "en", "hinglish" (Hindi in Roman letters),
// "hi" (Hindi in Devanagari). When the code cannot tell, "auto" lets the model
// match the question's language in the same call.
//
// The decision uses the current question; when that is too short or ambiguous
// ("balance?", "check in code") it falls back to the user's previous questions,
// which the client sends as `previousQuestions`. That text is used ONLY for this
// decision and is never sent to Gemini.

// Letters and matras only (excludes the danda and Devanagari digits).
const DEVANAGARI_WORDS = /[\u0900-\u0963\u0970-\u097F]+/g;
const LATIN_WORDS = /[a-z]+/g;

// STRONG: Roman-script Hindi words that are never ordinary English words.
const STRONG = new Set(
  (
    'kya kyu kyun kyon kyunki kyonki kaise kaisa kaisi kese kitna kitni kitne kab kahan kahaan kidhar kaun kon kisko kisne kisi ' +
    'hai hain hoga hogi honge hota hoti hote hoon nahi nahin nhi ' +
    'mera meri mere mujhe mujhko tumhe unhe humara humari hamara hamari aap aapka aapki aapke tumhara tumhari apna apni apne ' +
    'karo kardo karna karni karke kare karein karenge karu karun kiya kiye kijiye kijiyega ' +
    'batao bataiye batana bataye dikhao dikhaiye chahiye chahta chahti chahte ' +
    'milega milta milti milenge mila mili mile lagega lagta lagti jao jayega jayegi jata jaata jana jaana jaye jaaye ' +
    'ka ki ke ko mein mei aur bhi toh bhai yaar sabhi koi kuch kuchh ek ' +
    'yeh woh isko usko iska uska iske uske isme usme agar abhi aaj kaam paisa paise rupaye rupay rupiya ' +
    'theek thik sahi dobara lekin magar namaste namaskar dhanyavad shukriya madad ' +
    'tha thi raha rahi rahe diya dena lena nikalna nikal nikalo jama daalna dalna shuru bahut bohot zyada jyada ' +
    'accha acha samajh samjha pata chalega chalta hua hui huye wapas vapas sirf pehle baad phir fir saath sath bina ' +
    'haan bhej bhejna dekhna dekho dekh dekhe khol kholo kholna rakhna rakho aata aana aaye aya gaya gayi gaye bharna chalu ' +
    'yahan yaha wahan idhar udhar jab tab'
  ).split(' ')
);

// WEAK: Hindi words that are also English/other words. Alone they prove nothing.
const WEAK = new Set(
  'mat kar ho hun hu bata tak sab kal hum tum ye wo se par pe ne ya le de ji bas band'.split(
    ' '
  )
);

// Fewer Latin words than this, with no Hindi marker, counts as "ambiguous".
const AMBIGUOUS_BELOW_WORDS = 4;

// Returns "hi" | "hinglish" | "en" | "ambiguous" | null (null = nothing to go on, e.g. "???").
function classify(text) {
  const raw = String(text ?? '');
  const dev = raw.match(DEVANAGARI_WORDS) ?? [];
  const words = raw.toLowerCase().match(LATIN_WORDS) ?? [];
  const strong = words.filter((w) => STRONG.has(w)).length;
  const weak = words.filter((w) => WEAK.has(w)).length;

  // Mixed script ("मेरा wallet balance kitna hai"): Hindi if Hindi words are at least
  // as many as English ones. Hinglish words typed in Latin count as Hindi here.
  if (
    dev.length > 0 &&
    dev.length + strong + weak >= words.length - strong - weak
  )
    return 'hi';

  if (words.length === 0) return dev.length > 0 ? 'en' : null;

  const hindiWords = strong + weak;
  const isHinglish = strong >= 1 || weak >= 2;
  if (isHinglish && (words.length <= 5 || hindiWords / words.length >= 0.2))
    return 'hinglish';
  if (words.length < AMBIGUOUS_BELOW_WORDS || (weak === 1 && words.length <= 5))
    return 'ambiguous';
  return 'en';
}

// Three tiers, per message (the user can switch language at any time):
//   1. Script + Hinglish heuristics on THIS question (above).
//   2. If the question alone is too short or unclear, the user's earlier questions
//      (newest first, the client sends up to 5) decide, so a run of short follow-ups
//      ("check in code", "withdraw") keeps the language the conversation was in.
//   3. If there is still nothing to go on, return "auto": the model itself is told to
//      match the question's language in the SAME call (no extra API round trip).
export function detectReplyLanguage(question, previousQuestions = []) {
  const current = classify(question);
  if (current === 'hi' || current === 'hinglish' || current === 'en')
    return current;

  for (const earlier of previousQuestions) {
    const lang = classify(earlier);
    if (lang === 'hi' || lang === 'hinglish' || lang === 'en') return lang;
  }
  return 'auto';
}

const INSTRUCTIONS = {
  en: 'Reply in English only, from the first word to the last. Do not use Hindi words or Devanagari script.',
  hinglish:
    'Reply in Hinglish only, from the first word to the last: Hindi written in Roman (English) letters, the way friendly people text in India, for example: Aap Applications page par jaakar accepted shift kholiye. Do NOT use Devanagari script and do NOT reply in plain English. Keep app button and page names in English exactly as they appear in the app.',
  auto: 'Reply in the same language and script the user wrote the question in. English question: reply in English. Hindi written in Roman letters (for example: mera balance kitna hai): reply in Hinglish, which is Hindi in Roman letters, with no Devanagari. Hindi written in Devanagari: reply in Hindi in Devanagari. If the question mixes languages, reply in the language of its main words. If you truly cannot tell, reply in English. Never mix languages inside one reply, and keep app button and page names in English exactly as they appear in the app.',
  hi: 'Reply in Hindi only, written in Devanagari script (हिन्दी), from the first word to the last. Do NOT reply in plain English. Keep app button and page names in English exactly as they appear in the app (for example Applications, My Shifts, Generate Check-in Code).',
};

export const languageInstruction = (lang) =>
  INSTRUCTIONS[lang] ?? INSTRUCTIONS.auto;
