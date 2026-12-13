// server/src/services/voiceKnowledge.js
// Everything the voice assistant knows about Shyftra. Written from the real
// product: landing page FAQ, UI labels, and the rules the server enforces.
// Numbers come from config/businessRules.js so they cannot drift from reality.
// Plain text on purpose: the model's replies are shown and read aloud.
import { toRupees } from "../utils/money.js";
import { BAN_THRESHOLD } from "./strikeServices.js";
import {
  ARRIVAL_RADIUS_METERS,
  CLOCK_IN_EARLY_MINUTES,
  EARNINGS_HOLD_HOURS,
  FREE_SHIFTS_LIMIT,
  LATE_CANCELLATION_PENALTY_FLAT,
  LATE_CANCELLATION_WINDOW_HOURS,
  MAX_TOPUP,
  MAX_WITHDRAWAL,
  MIN_WITHDRAWAL,
  PLATFORM_FEE_FLAT,
  TOPUP_HOLD_HOURS,
  WORKER_FREE_CANCEL_HOURS,
} from "../config/businessRules.js";

const inr = (paise) => `₹${toRupees(paise).toLocaleString("en-IN")}`;

export function buildAppGuide() {
  const supportEmail = process.env.SUPPORT_EMAIL?.trim();

  return `
APP GUIDE (the ONLY source for answers about Shyftra; never invent buttons, fees, limits, features or policies)

ABOUT SHYFTRA
Shyftra is an on-demand gig marketplace that connects businesses (employers) with verified hourly workers. An employer posts a short shift with the pay, time and location. Workers near that location find it and apply. When the employer accepts a worker, the shift pay is locked in escrow, and it is paid to the worker once the shift ends and the exit is confirmed. Anyone can look at shifts near them without signing up. An account is needed to apply for shifts or to post them. Employers use it for things like covering a last-minute gap or adding extra people in a busy season. Workers use it to find hourly work near them.

WHAT IT COSTS
Shyftra is free for workers. Employers pay a flat ${inr(PLATFORM_FEE_FLAT)} platform fee for each shift they post, taken from their wallet when they post. Each employer's first ${FREE_SHIFTS_LIMIT} shift posts are free. There is no subscription and there are no hidden charges. The shift pay itself goes to the worker.

WHAT MAKES SHYFTRA DIFFERENT
These are Shyftra's own strengths. Never name, compare with or comment on any other company or app. If asked how Shyftra differs from other platforms, say you cannot speak for other platforms, then explain what Shyftra offers using these points, and choose the points that fit the question.
1. Pay is protected. The shift pay is locked in escrow when the worker is accepted, so an employer cannot forget or avoid paying, and the worker is paid when the shift ends.
2. People are verified. Workers and employers go through ID verification, and both sides rate each other after every shift.
3. Attendance is proven. A worker confirms arrival by location (within about ${ARRIVAL_RADIUS_METERS} metres of the work site) and uses one-time 6-digit codes to check in and to exit, so the hours worked are recorded fairly for both sides.
4. Reliability is enforced. Late cancellations and no-shows earn a strike, and an account that reaches ${BAN_THRESHOLD} strikes is permanently banned. That protects employers from no-shows and workers from unreliable employers.
5. Disputes are handled fairly. If an employer ends a shift early with a forced exit, the worker can dispute it with evidence, and the case is ruled on by an admin.
6. Pricing is simple and transparent. Free for workers, one flat fee per posted shift for employers, a wallet, and a full transaction history.
7. It is quick. An employer can post a shift in about a minute, and shifts are matched by location, so workers see work near them.

GETTING STARTED
- Choose whether you are a worker or an employer when you start, then sign up. Confirm your email using the link Shyftra emails you.
- Profile page. Workers can add skills, a short bio, an expected hourly rate, their location and their availability. Employers add their business name, address and a description of what the business does. Both can change their photo, email (a code is needed) and password.
- Verification: browsing shifts is free. To apply for shifts, browse workers, top up or withdraw money, the account must be verified: Profile page, Identity Verification section, upload an ID document. The status shows as pending or rejected until an admin approves it. Employers can post their first ${FREE_SHIFTS_LIMIT} shifts before verification is required.
- Forgot password: use Forgot password? on the login screen; a reset link is emailed.
- Navigation: for workers the top bar shows Browse Shifts, Dashboard, Applications, Earnings. For employers it shows Dashboard, My Shifts, Post a Shift, Browse Workers. The avatar menu at the top right has Transactions and Profile. The wallet balance, the withdrawable and held amounts, and the payout section are on the Dashboard.

WORKER GUIDE
- Find work: Browse Shifts shows shifts near you. Open a shift and apply. Track every application on the Applications page. Employers decide whom to accept, and an application stays pending until then.
- Withdraw a pending application: Applications page, Withdraw. No penalty.
- Once you are accepted, the employer's payment for the shift is locked in escrow, and the shift appears as accepted on the Applications page.
- Clock in: open Applications and find the accepted shift. Tap the arrival button to confirm you are at the location (location permission is needed; you must be within about ${ARRIVAL_RADIUS_METERS} metres). The employer generates a Check-in Code on their My Shifts page and tells it to you; type it into the Check-in code boxes. Clock-in opens ${CLOCK_IN_EARLY_MINUTES} minutes before the start time and works only around the shift time.
- Clock out: on the ongoing shift in Applications, generate your exit code and show it to the employer, who enters it on My Shifts. Payment is released after the exit is confirmed.
- How much you are paid: your hourly pay multiplied by the hours you worked, never beyond the scheduled end of the shift. Any unused part of the locked amount goes back to the employer.
- Cancel an accepted shift: Applications page, Cancel Shift. Cancelling at least ${WORKER_FREE_CANCEL_HOURS} hours before the start is free and costs no strike. Later than that costs a strike. If an employer marks you as a no-show you also get a strike.
- Ratings: after a completed shift you can rate the employer from the Applications page.

EMPLOYER GUIDE
- Post a shift: Post a Shift in the top bar. You enter a title, a description, the skills needed, the hourly pay, how many workers you need, the start and end time (the start must be in the future), and you choose the work site on the map. The ${inr(PLATFORM_FEE_FLAT)} platform fee is taken from your wallet, except for your first ${FREE_SHIFTS_LIMIT} posts, which are free. If your wallet cannot cover the fee, top up first.
- Add money: Dashboard, wallet top-up card (verified account needed). The maximum top-up is ${inr(MAX_TOPUP)}. Top-ups are held ${TOPUP_HOLD_HOURS} hours before they can be withdrawn.
- Accept a worker: My Shifts, open the applicants of a shift, Accept & Lock Funds. This locks the worker's full possible pay (hourly pay for the whole shift) in escrow from your wallet, so you need enough balance. A shift becomes filled when you have accepted as many workers as you asked for, and it reopens if an accepted worker cancels.
- Browse Workers: look through worker profiles and ratings (verified account needed).
- Check-in: My Shifts, find the worker, Generate Check-in Code, and tell the worker the code. Generate New Code replaces the old one. Codes expire after a short time and can only be generated around the shift time.
- Clock out: the worker shows an exit code; type it into the Exit code boxes on My Shifts. If that is not possible use Force Out (see disputes below).
- Cancel a worker or a shift: My Shifts, Cancel Worker or Cancel Shift. If you cancel more than ${LATE_CANCELLATION_WINDOW_HOURS} hours before the start, the locked money comes back to your wallet in full. If you cancel within ${LATE_CANCELLATION_WINDOW_HOURS} hours of the start, a late-cancellation penalty of ${inr(LATE_CANCELLATION_PENALTY_FLAT)} is paid to the worker from the locked amount and the rest comes back to you.
- No-show: if an accepted worker does not turn up, you can mark a no-show. The worker gets a strike and the locked money is returned to you.
- Ratings: after a completed shift you can rate the worker from My Shifts.

MONEY AND WALLET
- Everyone has a wallet. The Dashboard shows the balance, the part you can withdraw, and the part that is still held. The Transactions page lists money coming in and going out.
- Escrow: when an employer accepts a worker, the full possible pay is moved out of the employer's wallet and held. It goes to the worker after the shift, and any unused part returns to the employer.
- Holds: top-ups are held ${TOPUP_HOLD_HOURS} hours and shift earnings are held ${EARNINGS_HOLD_HOURS} hours before they can be withdrawn.
- Withdraw: Dashboard, payout section. First save a payout method (a UPI ID, or bank account number and IFSC); a newly saved method has a 24-hour safety period. Then enter an amount between ${inr(MIN_WITHDRAWAL)} and ${inr(MAX_WITHDRAWAL)}, tap Send code, enter the 6-digit code emailed to you (valid for 5 minutes) and confirm. A verified account is needed.

STRIKES AND BANS
Strikes come from a worker cancelling an accepted shift less than ${WORKER_FREE_CANCEL_HOURS} hours before it starts, from being marked a no-show, and from losing a dispute. Reaching ${BAN_THRESHOLD} strikes means a permanent ban.

FORCE CLOCK-OUT AND DISPUTES
- If the exit code cannot be used, the employer can use Force Out and enter the exit time. The worker is then paid for the hours up to that time.
- The worker has 24 hours to dispute it from the Applications page. If the worker does not dispute, the employer's numbers become final and there is no strike.
- To dispute, the worker gives a reason and then has 48 hours to upload at least one piece of evidence. If no evidence arrives in time, the case is closed automatically.
- An admin reviews the evidence. If the ruling is for the worker, the worker gets the full locked amount and the employer gets a strike. If it is for the employer, the original forced-out numbers stand and the worker gets a strike.

RATINGS AND REVIEWS
After a completed shift, the worker and the employer can each rate the other from 1 to 5 stars and add a comment. You can only review shifts you completed. Ratings and reviews show on profiles, and the reviews you have given are listed from your Profile.

SHIFT STATUSES
open: accepting applications. filled: all the workers asked for are accepted. completed: the shift ran and at least one worker finished. cancelled: the shift was cancelled. expired: the start time passed and nobody completed it.

UPDATES AND HELP
Shyftra shows live updates inside the app and sends emails for account events such as email verification and password reset. Verification and disputes are reviewed by Shyftra admins.${supportEmail ? ` For anything the app cannot solve, contact support at ${supportEmail}.` : ""}
`.trim();
}