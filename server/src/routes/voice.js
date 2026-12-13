// server/src/routes/voice.js
// Information-only voice assistant. No actions, no tool calling, no history.
//
// Logged-in users:
//   GET  /api/voice/status         -> { enabled }
//   POST /api/voice/query          -> { reply, lang, speech? }   (uses the user's own facts from req.user)
// Guests (public, NO auth, never touches req.user):
//   GET  /api/voice/guest/status   -> { enabled }
//   POST /api/voice/guest/query    -> { reply, lang, speech? }   (general Shyftra help only, zero personal data)
//
// Middleware order:
//   member: requireSameOrigin (global, server.js) -> requireAuth -> voiceEnabled -> voiceLimiter -> zod -> handler
//   guest:  requireSameOrigin (global, server.js) -> voiceGuestEnabled -> per-IP minute limit
//           -> per-IP daily limit -> zod -> handler
// Identity comes ONLY from req.user, and only on the member route. The body is
// strict: a stray role / userId field is rejected, never read.
import express from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import {
  isVoiceEnabled,
  isVoiceGuestEnabled,
  voiceEnabled,
  voiceGuestDailyLimiter,
  voiceGuestEnabled,
  voiceGuestLimiter,
  voiceLimiter,
} from '../middleware/voiceLimiter.js';
import { buildVoiceFacts } from '../services/voiceSnapshotService.js';
import { askVoiceAssistant } from '../services/voiceAssistantService.js';
import { HttpError } from '../utils/HttpError.js';

const router = express.Router();

const querySchema = z.strictObject({
  question: z
    .string({ error: 'Please type or say a question' })
    .trim()
    .min(1, { error: 'Please type or say a question' })
    .max(500, { error: 'Please keep your question under 500 characters' }),
  // Optional: the user's last few questions, newest first. Used only to keep the reply language consistent.
  previousQuestions: z.array(z.string().trim().max(500)).max(5).optional(),
});

// One handler for both audiences. `guest` decides what the model may know:
// members get their own facts (built from req.user); guests get none.
const queryHandler = (guest) => async (req, res, next) => {
  const parsed = querySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0].message });
  }

  try {
    const facts = guest ? null : await buildVoiceFacts(req.user);
    const { reply, lang, speech } = await askVoiceAssistant({
      question: parsed.data.question,
      previousQuestions: parsed.data.previousQuestions,
      facts,
      guest,
    });
    return res.json(speech ? { reply, lang, speech } : { reply, lang });
  } catch (err) {
    // The global error handler hides messages for status >= 500, so upstream
    // (Gemini) failures send their own friendly message here.
    if (err instanceof HttpError && err.status >= 500) {
      return res.status(err.status).json({ error: err.message });
    }
    return next(err);
  }
};

// Status routes are not behind the kill-switch guards on purpose: the client needs a
// plain 200 to learn the feature is off, so the FAB can hide itself without a failed request.
router.get('/status', requireAuth, (req, res) => {
  res.json({ enabled: isVoiceEnabled() });
});

router.get('/guest/status', (req, res) => {
  res.json({ enabled: isVoiceGuestEnabled() });
});

router.post(
  '/query',
  requireAuth,
  voiceEnabled,
  voiceLimiter,
  queryHandler(false)
);

router.post(
  '/guest/query',
  voiceGuestEnabled,
  voiceGuestLimiter,
  voiceGuestDailyLimiter,
  queryHandler(true)
);

export default router;
