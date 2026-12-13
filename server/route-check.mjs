import "dotenv/config";
process.env.VOICE_ENABLED = "true";
const router = (await import("./src/routes/voice.js")).default;

const q = router.stack.find((l) => l.route.path === "/query").route.stack;
console.log("POST chain:", q.map((s) => s.name || "anonymous").join(" -> "));

const handler = q.at(-1).handle;
const admin = { _id: "u1", role: "admin", verificationStatus: "verified", walletBalance: 0 };
const run = async (body) => {
  const res = { code: 200, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await handler({ user: admin, body }, res, () => {});
  return `${res.code} ${JSON.stringify(res.body)}`;
};
for (const body of [{}, { question: "   " }, { question: "a".repeat(501) }, { question: "hi", role: "admin" }, { question: { $gt: "" } }]) {
  console.log(JSON.stringify(body).slice(0, 40).padEnd(42), "->", await run(body));
}
process.exit(0);