// client/src/components/voice/voiceWelcome.js
// Route-specific welcome bubble text for the voice assistant, in the three
// supported languages. First matching pattern wins; the last entry is the fallback.
// Nothing here is stored anywhere: the bubble is rebuilt on every route change.
import { matchPath } from "react-router";

const WELCOMES = [
  {
    pattern: "/",
    en: "Welcome to Shyftra! Ask me how it works.",
    hinglish: "Shyftra mein swagat hai! Poochiye, ye kaise kaam karta hai.",
    hi: "Shyftra में स्वागत है! पूछिए, यह कैसे काम करता है।",
  },
  {
    pattern: "/worker",
    en: "Looking for work? Ask me how to find and apply for shifts.",
    hinglish: "Kaam dhoondh rahe hain? Poochiye shift kaise dhoondhein aur apply karein.",
    hi: "काम ढूँढ रहे हैं? पूछिए शिफ्ट कैसे खोजें और आवेदन करें।",
  },
  {
    pattern: "/employer",
    en: "Need workers? Ask me how to post a shift.",
    hinglish: "Workers chahiye? Poochiye shift kaise post karein.",
    hi: "वर्कर चाहिए? पूछिए शिफ्ट कैसे पोस्ट करें।",
  },
  {
    pattern: "/browse-workers",
    en: "Looking for workers? Ask me how Browse Workers works.",
    hinglish: "Workers dhoondh rahe hain? Poochiye Browse Workers kaise kaam karta hai.",
    hi: "वर्कर खोज रहे हैं? पूछिए Browse Workers कैसे काम करता है।",
  },
  {
    pattern: "/dashboard",
    en: "This is your dashboard. Ask me about your wallet, payouts or shifts.",
    hinglish: "Ye aapka dashboard hai. Wallet, payout ya shifts ke baare mein poochiye.",
    hi: "यह आपका डैशबोर्ड है। वॉलेट, पेआउट या शिफ्ट के बारे में पूछिए।",
  },
  {
    pattern: "/applications",
    en: "Tracking your shifts? Ask me about check-in, clock-out or cancelling.",
    hinglish: "Apni shifts track kar rahe hain? Check-in, clock-out ya cancel ke baare mein poochiye.",
    hi: "अपनी शिफ्ट देख रहे हैं? चेक-इन, क्लॉक-आउट या कैंसल के बारे में पूछिए।",
  },
  {
    pattern: "/my-shifts",
    en: "Managing your shifts? Ask me about codes, accepting workers or cancelling.",
    hinglish: "Shifts manage kar rahe hain? Codes, workers accept karna ya cancel ke baare mein poochiye.",
    hi: "शिफ्ट मैनेज कर रहे हैं? कोड, वर्कर स्वीकार करना या कैंसल के बारे में पूछिए।",
  },
  {
    pattern: "/earnings",
    en: "Checking your earnings? Ask me how payouts and holds work.",
    hinglish: "Earnings dekh rahe hain? Poochiye payout aur holds kaise kaam karte hain.",
    hi: "कमाई देख रहे हैं? पूछिए पेआउट और होल्ड कैसे काम करते हैं।",
  },
  {
    pattern: "/transactions",
    en: "Reviewing your wallet activity? Ask me how your wallet works.",
    hinglish: "Wallet activity dekh rahe hain? Poochiye wallet kaise kaam karta hai.",
    hi: "वॉलेट गतिविधि देख रहे हैं? पूछिए वॉलेट कैसे काम करता है।",
  },
  {
    pattern: "/profile",
    en: "On your profile? Ask me about verification, email or password.",
    hinglish: "Profile par hain? Verification, email ya password ke baare mein poochiye.",
    hi: "प्रोफ़ाइल पर हैं? वेरिफिकेशन, ईमेल या पासवर्ड के बारे में पूछिए।",
  },
  {
    pattern: "/shifts/:id",
    en: "Viewing a shift? Ask me how applying and payment work.",
    hinglish: "Shift dekh rahe hain? Poochiye apply aur payment kaise kaam karte hain.",
    hi: "शिफ्ट देख रहे हैं? पूछिए आवेदन और भुगतान कैसे काम करते हैं।",
  },
  {
    pattern: "/reviews/:userId",
    en: "Looking at reviews? Ask me how ratings work.",
    hinglish: "Reviews dekh rahe hain? Poochiye ratings kaise kaam karti hain.",
    hi: "रिव्यू देख रहे हैं? पूछिए रेटिंग कैसे काम करती हैं।",
  },
  {
    pattern: "/profile/reviews-given",
    en: "Looking at reviews? Ask me how ratings work.",
    hinglish: "Reviews dekh rahe hain? Poochiye ratings kaise kaam karti hain.",
    hi: "रिव्यू देख रहे हैं? पूछिए रेटिंग कैसे काम करती हैं।",
  },
  {
    pattern: "/admin",
    en: "Admin area. Ask me how Shyftra's rules work.",
    hinglish: "Admin area. Shyftra ke rules ke baare mein poochiye.",
    hi: "एडमिन क्षेत्र। Shyftra के नियमों के बारे में पूछिए।",
  },
];

const FALLBACK = {
  en: "Hi! Ask me anything about Shyftra.",
  hinglish: "Namaste! Shyftra ke baare mein kuch bhi poochiye.",
  hi: "नमस्ते! Shyftra के बारे में कुछ भी पूछिए।",
};

// lang: "en" | "hinglish" | "hi"
export function getWelcomeText(pathname, lang) {
  const entry = WELCOMES.find((w) => matchPath({ path: w.pattern, end: true }, pathname));
  return (entry ?? FALLBACK)[lang] ?? (entry ?? FALLBACK).en;
}