import "dotenv/config";

const key = process.env.GEMINI_API_KEY;
const models = [
  "gemini-3.8-flash",
  "gemini-3.7-flash",
  "gemini-3.5-flash-lite",
  "gemini-flash-latest",
  "gemini-2.5-flash",
];

for (const m of models) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`;
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ parts: [{ text: "hi" }] }] }),
    });
    const j = await r.json();
    if (r.ok) {
      const text = j?.candidates?.[0]?.content?.parts?.[0]?.text ?? "(empty)";
      console.log(`✅ WORKS  ${m}  →  "${text.trim()}"`);
    } else {
      console.log(`❌ ${r.status}  ${m}  →  ${j?.error?.status} : ${j?.error?.message?.slice(0, 120)}`);
    }
  } catch (e) {
    console.log(`❌ NETWORK  ${m}  →  ${e.message}`);
  }
}
process.exit(0);