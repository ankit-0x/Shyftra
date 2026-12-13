// client/src/utils/voiceGuest.js
// Two small, dependency-free helpers for the voice assistant:
//  1. detectLanguage: the same script + Hinglish heuristics the server uses, so the
//     client can answer a guest locally in the language they wrote in.
//  2. detectGuestBlock: spots questions that need an account (an action, or the
//     user's OWN data) so a guest gets "Please log in to ..." with NO backend call.
//     "How do I apply?" is NOT blocked: how-to questions go to the assistant.
//
// Heuristics only. The server prompt is the second line of defence: a guest has no
// personal data on the server side, so nothing can leak even if this misses.

// ---------------------------------------------------------------- language
const DEVANAGARI = /[\u0900-\u097F]/g;
const LATIN_WORDS = /[a-z]+/g;

// Keep in sync with server/src/services/voiceLanguage.js
const HINGLISH_MARKERS = new Set(
  (
    "kya kyu kyun kyon kaise kaisa kaisi kaisey kitna kitni kitne kab kahan kahaan kaun kon kisko kisne " +
    "hai hain ho hoga hogi honge hota hoti hote hoon hun nahi nahin nhi mat " +
    "mera meri mere mujhe mujhko hum humara humari hamara hamari aap aapka aapki aapke tum tumhara " +
    "apna apni apne karo karna karni karke kare karein karenge karu karun kar kiya kijiye kijiyega " +
    "batao bataiye bata batana bataye dikhao dikhaiye chahiye chahta chahti chahte " +
    "milega milta milti milenge lagega lagta lagti jao jayega " +
    "wala wali wale ka ki ke ko mein mei aur bhi toh bhai yaar sab sabhi koi kuch kuchh " +
    "ye yeh woh wo isko usko iska uska isme usme agar abhi aaj kal kaam paisa paise rupaye rupay rupiya " +
    "theek thik sahi dobara kyunki lekin magar tak namaste namaskar dhanyavad shukriya madad"
  ).split(" "),
);

function classify(text) {
  const raw = String(text ?? "");
  const devanagari = (raw.match(DEVANAGARI) ?? []).length;
  const words = raw.toLowerCase().match(LATIN_WORDS) ?? [];
  const latinLetters = words.join("").length;

  if (devanagari >= 3 && devanagari * 2 >= latinLetters) return "hi";
  if (words.length === 0) return null;
  const hits = words.filter((w) => HINGLISH_MARKERS.has(w)).length;
  if (hits >= 1 && (words.length <= 5 || hits / words.length >= 0.2)) return "hinglish";
  if (words.length < 4) return "ambiguous";
  return "en";
}

// Returns "en" | "hinglish" | "hi". previousQuestions: newest first.
export function detectLanguage(question, previousQuestions = []) {
  const current = classify(question);
  if (current === "hi" || current === "hinglish" || current === "en") return current;
  for (const earlier of previousQuestions) {
    const lang = classify(earlier);
    if (lang === "hi" || lang === "hinglish" || lang === "en") return lang;
  }
  return "en";
}

// ------------------------------------------------------------ guest intent
// Questions about HOW something works are help requests: never blocked.
const HOW_TO =
  /\b(how|where|why|steps?|process|procedure|guide|explain|can i|can we|could i|should i|do i need|am i allowed|is it possible|kaise|kese|kaisa|kaisi|kahan|kyun|kyu)\b|कैसे|कहाँ|कहां|क्यों|प्रक्रिया|क्या मैं/i;

// Plain information questions (fees, limits, rules, definitions).
const INFO =
  /\b(what is|what are|what's|whats|kya hai|kya hota|kya hoti|limit|fees?|charges?|cost|rules?|policy|policies|difference|different)\b|क्या है|क्या होता|कितना शुल्क|नियम/i;

// The user's OWN data: a possessive plus a data word.
const POSSESSIVE = /\b(my|mine|mera|meri|mere|apna|apni|apne|mujhe|mujhko)\b|मेरा|मेरी|मेरे|मुझे|अपना|अपनी|अपने/i;
const OWN_GROUPS = [
  [
    "wallet",
    /\b(balance|wallet|money|paise|paisa|earnings?|income|kamai|payments?|transactions?|withdrawals?|payouts?)\b|बैलेंस|वॉलेट|कमाई|पैसे|पैसा|ट्रांजैक्शन|लेनदेन/i,
  ],
  ["shifts", /\b(applications?|shifts?|bookings?|jobs?|aavedan)\b|आवेदन|शिफ्ट/i],
  [
    "account",
    /\b(profile|rating|ratings|reviews?|account|documents?|verification|status|strikes?)\b|प्रोफ़ाइल|प्रोफाइल|रेटिंग|अकाउंट|खाता/i,
  ],
];

// ACTION requests. A verb alone is not enough ("what happens if I cancel?" is a question):
// the sentence must START with the verb (optionally after "please" / "can you"), or carry an
// imperative cue ("karo", "for me", "I want to", ...).
const ACTIONS = [
  ["topup", /\b(top ?up|topup|add (money|funds|balance)|recharge|deposit)\b|टॉप ?अप|रिचार्ज|पैसे जोड़/i],
  ["withdraw", /\b(withdraw|withdrawal|payout|cash ?out)\b|विदड्रॉ|पैसे निकाल/i],
  ["apply", /\b(apply|applying|aplly)\b|अप्लाई|आवेदन/i],
  ["book", /\b(book|booking)\b|बुक/i],
  ["post", /\b(post|publish)\b|पोस्ट/i],
  ["cancel", /\bcancel\w*|कैंसल|रद्द/i],
  ["accept", /\b(accept|reject|hire|approve)\b|स्वीकार|हायर/i],
  ["clock", /\b(clock ?(in|out)|check ?(in|out)|checkin|checkout)\b|क्लॉक|चेक.?इन/i],
  [
    "profile",
    /\b(update|change|edit|delete|reset|modify)\b.*\b(profile|password|email|photo|account|name|phone|address)\b|(प्रोफ़ाइल|प्रोफाइल|पासवर्ड).*(बदल|अपडेट)/i,
  ],
  ["verify", /\b(verify|upload)\b|वेरिफाई|अपलोड/i],
  ["pay", /\b(pay|payment)\b|भुगतान|पेमेंट/i],
  ["rate", /\b(rate|rating|review)\b.*\b(worker|employer|him|her|them)\b|रेटिंग दे/i],
];

const STARTS_WITH_VERB =
  /^(please |pls |plz |kindly |ok |okay |hey |hi |hello |just |now |can you |could you |will you |would you |can u |kya aap |aap )?(apply|book|post|create|publish|top ?up|topup|add|withdraw|pay|cancel|accept|reject|hire|approve|clock|check ?in|check ?out|verify|upload|update|change|edit|delete|reset|modify|transfer|send|recharge|deposit|generate|submit|rate)\b/i;

const IMPERATIVE_CUE =
  /\b(karo|kardo|kar do|kar de|karde|kijiye|kijiyega|kar dijiye|karwao|karna hai|karna chahta|karna chahti|chahta hoon|chahti hoon|chahta hu|chahti hu|for me|mere liye|right now|abhi|asap|i want to|i wanna|i'd like to|i would like to|i need to|let me|help me|i will|i'll)\b|करो|कर दो|कर दीजिए|कीजिए|करिए|करना है|चाहता हूँ|चाहती हूँ|चाहता हूं|चाहती हूं|मेरे लिए|अभी/i;

// Returns an action/label key or null. Null means: send it to the assistant.
export function detectGuestBlock(question) {
  const text = String(question ?? "").trim();
  if (!text) return null;
  if (HOW_TO.test(text)) return null;

  const ownGroup = POSSESSIVE.test(text) ? OWN_GROUPS.find(([, re]) => re.test(text)) : null;
  if (INFO.test(text) && !ownGroup) return null;

  if (STARTS_WITH_VERB.test(text) || IMPERATIVE_CUE.test(text)) {
    const action = ACTIONS.find(([, re]) => re.test(text));
    if (action) return action[0];
  }
  return ownGroup ? ownGroup[0] : null;
}

// ------------------------------------------------------------------ reply
const LABELS = {
  apply: { en: "apply for shifts", hinglish: "shift apply karne", hi: "शिफ्ट आवेदन करने" },
  book: { en: "book or apply for a shift", hinglish: "shift book ya apply karne", hi: "शिफ्ट बुक या आवेदन करने" },
  post: { en: "post a shift", hinglish: "shift post karne", hi: "शिफ्ट पोस्ट करने" },
  topup: { en: "add money to your wallet", hinglish: "wallet mein paise add karne", hi: "वॉलेट में पैसे जोड़ने" },
  withdraw: { en: "withdraw money", hinglish: "paise withdraw karne", hi: "पैसे निकालने" },
  pay: { en: "make a payment", hinglish: "payment karne", hi: "भुगतान करने" },
  cancel: { en: "cancel a shift", hinglish: "shift cancel karne", hi: "शिफ्ट रद्द करने" },
  accept: { en: "hire or accept workers", hinglish: "workers ko hire ya accept karne", hi: "वर्कर को चुनने या स्वीकार करने" },
  clock: { en: "clock in or out", hinglish: "clock in ya out karne", hi: "क्लॉक इन या आउट करने" },
  profile: { en: "change your account details", hinglish: "apni account details badalne", hi: "अपनी अकाउंट जानकारी बदलने" },
  verify: { en: "verify your account", hinglish: "apna account verify karne", hi: "अपना अकाउंट वेरिफाई करने" },
  rate: { en: "leave a rating", hinglish: "rating dene", hi: "रेटिंग देने" },
  wallet: { en: "see your wallet", hinglish: "apna wallet dekhne", hi: "अपना वॉलेट देखने" },
  shifts: { en: "see your applications and shifts", hinglish: "apni applications aur shifts dekhne", hi: "अपनी एप्लीकेशन और शिफ्ट देखने" },
  account: { en: "see your account details", hinglish: "apni account details dekhne", hi: "अपनी अकाउंट जानकारी देखने" },
};

// "Please log in to [action]." in the user's language.
export function guestLoginReply(key, lang) {
  const label = LABELS[key] ?? LABELS.account;
  if (lang === "hi") return `${label.hi} के लिए कृपया लॉग इन करें।`;
  if (lang === "hinglish") return `${label.hinglish.charAt(0).toUpperCase()}${label.hinglish.slice(1)} ke liye please login karein.`;
  return `Please log in to ${label.en}.`;
}