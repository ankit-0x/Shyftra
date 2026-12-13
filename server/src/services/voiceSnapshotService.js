// server/src/services/voiceSnapshotService.js
// Builds the short "facts" text the voice assistant may quote about the
// CURRENT user. Identity comes only from the req.user passed in by the route.
// Only derived values leave this file: no names, emails, phones, ids, shift
// titles, addresses, employer names, escrow amounts, or any OTP/token field.
import Application from "../models/Application.js";
import Employer from "../models/Employer.js";
import Shift from "../models/Shift.js";
import { toRupees } from "../utils/money.js";
import { logError } from "../utils/logger.js";

const rupees = (paise) => {
  const r = toRupees(Number.isFinite(paise) ? paise : 0);
  return `₹${r.toLocaleString("en-IN", {
    minimumFractionDigits: Number.isInteger(r) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
};

const IST_FORMAT = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

function relative(from, now) {
  const mins = Math.round((from.getTime() - now.getTime()) / 60000);
  if (mins <= 0) return "already started";
  if (mins < 60) return `starts in ${mins} min`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `starts in about ${hours} h`;
  return `starts in about ${Math.round(hours / 24)} days`;
}

const describeShift = (startsAt, now, statusWord) =>
  `Next shift: ${IST_FORMAT.format(startsAt)} IST (${relative(startsAt, now)}, ${statusWord}).`;

async function workerFacts(user, now) {
  const [pending, next] = await Promise.all([
    Application.countDocuments({ worker: user._id, status: "pending" }),
    Application.findOne({
      worker: user._id,
      status: { $in: ["accepted", "in_progress"] },
      scheduledEndAtLock: { $gte: now },
    })
      .sort({ scheduledStartAtLock: 1 })
      .select("status scheduledStartAtLock")
      .lean(),
  ]);

  const lines = [`Pending applications: ${pending}.`];
  lines.push(
    next?.scheduledStartAtLock
      ? describeShift(
          next.scheduledStartAtLock,
          now,
          next.status === "in_progress" ? "ongoing" : "confirmed",
        )
      : "Next shift: none scheduled.",
  );
  return lines;
}

async function employerFacts(user, now) {
  const employer = await Employer.findOne({ user: user._id }).select("_id").lean();
  if (!employer) {
    return ["Open shifts: 0.", "Pending applicants on open shifts: 0.", "Next shift: none scheduled."];
  }

  // One query; capped at 200 upcoming shifts so a huge account stays cheap.
  const shifts = await Shift.find({
    employer: employer._id,
    status: { $in: ["open", "filled"] },
    endTime: { $gte: now },
  })
    .sort({ startTime: 1 })
    .limit(200)
    .select("_id status startTime")
    .lean();

  const openIds = shifts.filter((s) => s.status === "open").map((s) => s._id);
  const pendingApplicants = openIds.length
    ? await Application.countDocuments({ shift: { $in: openIds }, status: "pending" })
    : 0;

  const lines = [
    `Open shifts: ${openIds.length}.`,
    `Pending applicants on open shifts: ${pendingApplicants}.`,
  ];
  lines.push(
    shifts[0]
      ? describeShift(shifts[0].startTime, now, shifts[0].status === "filled" ? "staffed" : "still open")
      : "Next shift: none scheduled.",
  );
  return lines;
}

// Returns plain text. Never throws: a failed lookup degrades to how-to-only answers.
export async function buildVoiceFacts(user) {
  const now = new Date();
  const lines = [
    `Role: ${user.role}.`,
    `Verification status: ${user.verificationStatus ?? "unverified"}.`,
  ];

  if (user.role === "admin") {
    lines.push("No wallet or shift data is shared for admin accounts.");
    return lines.join("\n");
  }

  lines.push(`Wallet balance: ${rupees(user.walletBalance)}.`);
  try {
    lines.push(...(user.role === "worker" ? await workerFacts(user, now) : await employerFacts(user, now)));
  } catch (err) {
    logError("voice:snapshot", err);
    lines.push("Shift and application details are temporarily unavailable.");
  }
  return lines.join("\n");
}