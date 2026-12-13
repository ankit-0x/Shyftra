// server/src/middleware/voiceLimiter.js
// Kill switch + per-user rate limit for the voice assistant.
// Run AFTER requireAuth (the limiter keys on req.user._id).
import rateLimit from "express-rate-limit";
import redisClient from "../config/redis.js";
import { RedisRateLimitStore } from "./redisRateLimitStore.js";

// Fails closed: only the exact string "true" turns the feature on.
export const isVoiceEnabled = () => process.env.VOICE_ENABLED === "true";

// Guests (not logged in) get a limited assistant. It follows VOICE_ENABLED and
// can ALSO be switched off on its own with VOICE_GUEST_ENABLED=false.
export const isVoiceGuestEnabled = () => isVoiceEnabled() && process.env.VOICE_GUEST_ENABLED !== "false";

export function voiceEnabled(req, res, next) {
  if (!isVoiceEnabled()) {
    return res.status(503).json({ error: "Voice assistant is unavailable" });
  }
  next();
}

export function voiceGuestEnabled(req, res, next) {
  if (!isVoiceGuestEnabled()) {
    return res.status(503).json({ error: "Voice assistant is unavailable" });
  }
  next();
}

// Own prefix => own counter. Never shares a bucket with OTP / upload limiters.
export const voiceLimiter = rateLimit({
  store: new RedisRateLimitStore({ client: redisClient, prefix: "voiceLimiter" }),
  passOnStoreError: true,
  windowMs: 60 * 1000,
  limit: 15,
  keyGenerator: (req) => `voice:${req.user._id}`,
  message: { error: "Too many questions, please slow down" },
  standardHeaders: true,
  legacyHeaders: false,
});

// ---- Guests: public endpoint, so keyed by network (IP) and kept small. ----
// No keyGenerator on purpose: express-rate-limit's default uses req.ip (trust proxy
// is already configured in server.js) and handles IPv6 correctly.
export const voiceGuestLimiter = rateLimit({
  store: new RedisRateLimitStore({ client: redisClient, prefix: "voiceGuestLimiter" }),
  passOnStoreError: true,
  windowMs: 60 * 1000,
  limit: 8,
  message: { error: "Too many questions, please slow down" },
  standardHeaders: true,
  legacyHeaders: false,
});

// Daily ceiling per network so an anonymous script cannot run up the AI bill.
export const voiceGuestDailyLimiter = rateLimit({
  store: new RedisRateLimitStore({ client: redisClient, prefix: "voiceGuestDailyLimiter" }),
  passOnStoreError: true,
  windowMs: 24 * 60 * 60 * 1000,
  limit: 60,
  message: { error: "Daily limit reached. Please log in or try again tomorrow." },
  standardHeaders: true,
  legacyHeaders: false,
});