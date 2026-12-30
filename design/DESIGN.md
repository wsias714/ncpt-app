# NCPT Books redesign: build spec

The mock-up is `mockup.html` + `mockup.css` (screens by hash, listed at the top of its script); pictures are in `shots/`. Every person and amount is invented. The CSS is written to be lifted: tokens, class roles and breakpoints there are the intended ones. Where this file and the mock-up disagree, this file wins.

## 1. The idea

One system, three volumes. An item's state decides how loud it is, what ground it sits on and what kind of control it may have. No status chips.

| | Needs you | Waiting | Closed |
|---|---|---|---|
| Ground | `--paper` | `--mist` | `--haze` |
| Name | display face, 24px (the lead 42px) | text face, 17px | text face, 16px, `--ink-2` |
| Control | solid or outlined button | underlined text only | "Show" on a folded line |
| Right-hand column | amount | amount, and what it waits for | amount, how it ended |

Rules that make it work. Do not break them for a local reason:

1. **A box around a button means it needs a person.** Boxes appear only in Needs you and in sheets.
2. **One solid button per view**: the lead item's action, and it always belongs to the same person or thing as the large name. When an email is open beside the list on desktop, the pane has both, and the list's lead becomes an ordinary row.
3. **Solid never records something done elsewhere.** Mark done and Not needed are an outline and a text link at opposite edges; their confirm button is outlined too. If a check-off deadline comes first in the list, it is an ordinary row and the lead is the first item with an action of its own (on Due that is usually the payroll run). If there is none, the view has no lead.
4. **Lacquer red means late, missing, refused, in doubt or irreversible.** Never a category, never decoration, never a plain "to do".
5. **Tappable text is underlined**: opening rows, text actions, text tabs, bank lines, Menu entries. The bottom bar and the rail are the only exceptions. Names is a drawn switch.
6. **The three parts always come in the same order.**
7. **Julie's work and Wade's work never share a list, a count or a primary button** (Wade, 2026-12-29: "good to keep those workflows separate"). This holds on every screen, badge, rail and pane. The other person's work stays reachable, under their name, outside your own flow. Section 4 says how.

The one bold move is setting people's names large, like captions in a lookbook. Everything else stays quiet. No cards, shadows, radii, icons or chips.

## 2. Tokens

### Colour

| Token | Light | Dark | Use |
|---|---|---|---|
| `--paper` | `#ffffff` | `#000000` | page, Needs you, field fill |
| `--mist` | `#ecf1f0` | `#101615` | Waiting; the ground behind an email preview |
| `--haze` | `#dbe4e1` | `#1a2321` | Closed; disabled solid button |
| `--sheet` | `#ffffff` | `#161e1c` | sheets (lifted off black in dark) |
| `--ink` | `#000000` | `#ffffff` | text, solid button, selected underline, focus ring, chart line 1 |
| `--ink-2` | `#4a5553` | `#a9b6b3` | supporting text |
| `--rule` | `#cfd8d5` | `#2d3936` | hairline between items (decorative) |
| `--edge` | `#6f7c79` | `#7c8a86` | field borders, underline on tappable rows, chart axis |
| `--lacquer` | `#ad1230` | `#ff8c98` | late, missing, refused, void |
| `--sea` | `#1b6a74` | `#6cc3cd` | chart line 2 only |
| `--on-ink` | `#ffffff` | `#000000` | text on solid and danger buttons |
| `--scrim` | black 50% | black 70% | behind sheets |

Lowest contrast on any ground (computed): `--ink-2` 6.0, `--lacquer` 5.6, `--sea` 4.8, `--edge` 3.3 in light; 7.7, 7.2, 7.9, 4.5 in dark. All text passes AA. `theme-color` becomes `#ffffff` / `#000000` with a `media` attribute for each; `manifest.webmanifest` colours to `#ffffff`.

### Type

Two families, both SIL Open Font License, self-hosted through npm (no font CDN at runtime):

| Role | Family | Package | File |
|---|---|---|---|
| `--display`: names, titles, money | Ysabeau Office | `@fontsource-variable/ysabeau-office` 6.0.1 | `files/ysabeau-office-latin-wght-normal.woff2` (40 KB) |
| `--text`: everything else | Hanken Grotesk | `@fontsource-variable/hanken-grotesk` 6.0.1 | `files/hanken-grotesk-latin-wght-normal.woff2` (36 KB) |

Either import the package CSS in `src/main.tsx` (families are then named `"Ysabeau Office Variable"` and `"Hanken Grotesk Variable"`; the CSS also carries the other subsets, fetched only when a name needs them) or copy the files into `src/fonts/` with their licences. Importing the package is preferred: a client's accented name then renders correctly. The service worker already caches same-origin files on first use.

Why these: the obvious fashion choice, a Didone such as Bodoni, was tested and rejected. Its hairlines make `$1,350.00` hard to read at list size. Ysabeau Office has the same elegance without the hairlines, and its figures line up in columns.

| Class | Phone | Desktop | Weight / line / tracking | Use |
|---|---|---|---|---|
| lead | 42 | 52 (40 in the Invoices list, 44 in the email pane) | light / 1.06 / -.012em | the lead item, "Nothing needs you, Julie." |
| page | 34 | 40 | 400 / 1.1 / -.008em | page title; smaller than the lead, so the item wins |
| figure | 54 | 54 | light / 1.05 / -.015em | profit |
| menu | 32 | n/a | 400 / 1.5 / -.005em | Menu items |
| who | 72 | 128 | 400 / 1.2 / -.015em | the two names on "Who is this?" |
| day | 28 | 34 | 400 / 1.2 | Today's date |
| section | 28 | 30 | 400 / 1.15 / -.005em | Waiting, Closed, The numbers, sheet title |
| name | 24 | 24 | 400 / 1.2 | item name, item amount, statement totals (20 for items under the other person's name) |
| group | 17 | 17 | text 600 / 1.35 | "For payment", "Emails to approve" |
| body | 17 | 16 | text 400 / 1.5 | default |
| say | 16 | 16 | text 400 / 1.5, `--ink-2` | the sentence under a name; max 40em |
| small | 15 | 15 | text 400 / 1.47 | second lines, field labels, chart labels |
| count | 12 | 12 | text 500, 600 when late | the raised numbers in the bar and rail; the only text under 15 |

"Light" is weight 300, and 340 in dark mode, where thin strokes look thinner. Only the one lead and the profit figure use it; every other name and amount is 400. Selected controls are 600. Numbers use `font-variant-numeric: tabular-nums` everywhere. Sentence case throughout: the only capitals are bank descriptions, shown as the bank wrote them.

### Space, lines, shape

- Scale: 4, 8, 12, 16, 24, 32, 48, 64, 96.
- Page gutter: 20 phone, 40 from 600px, 48 from 1000px (40 in the Invoices list, 32 in the right column).
- Parts: 48 above, 64 below. Group to group 48. Item to item 32 below, 24 above, with a 1px `--rule` between.
- Radius 0 everywhere. No shadows. Hairlines separate items inside a part; grounds separate the parts.
- Targets: solid 56 high, outline 48, text action 48, fields 52, bottom bar 60, desktop rail 44. Adjacent buttons at least 16 apart. Void is on its own line, at the opposite edge on a phone.

### Motion

Only the sheet moves: 240ms, up 24px on a phone, in 32px from the right on desktop. Smooth scrolling for the index. Both inside `prefers-reduced-motion: no-preference`. Focus: 2px `--ink` outline, 3px offset.

## 3. Navigation

**Phone and tablet (under 1000px).** Header: "NCPT Books", Refresh as underlined text, then the Names switch (`role="switch"`, square, 42 by 24, filled knob when on). Bottom bar, five words: **Today, Invoices, Due, Books, Menu**. A small raised number after a screen is the signed-in person's own Needs you count there, the same number the screen's index shows; none when it is zero. It is ink. On Due and Payroll run it is lacquer when one of those items is overdue, and only then. The other person's work never adds to it.

**Menu** is a full page, not an overlay. Three groups in large type: Today, Invoices, Mileage / Due, Payroll run, Filing kits / Books, Reports, Clients, each with "4 for you" at the right when it has any. Below a rule: "Showing client names" (or "Showing codes only") with the Names switch, then Refresh, Feedback, Sign out and "Signed in as Julie".

**Desktop (1000px and up).** A 232px left rail, sticky, with the same three groups always listed, the counts, and the utilities at the bottom. No header, no bottom bar, no Menu.

`Screen` values do not change except for one new value, `menu`. `tx` is now labelled Books, `ar` Invoices, `deadlines` Due. On a phone, Payroll run and Filing kits light Due, Mileage lights Invoices, Reports and Clients light Menu. With `?names=off` the toggle is replaced by plain text "Names off", as now. The existing links between screens stay: a report line opens Books filtered, a deadline opens its kit or the payroll run, Invoices opens Mileage.

**The index** ("Needs you 7, Waiting 6, 2 late, Closed 4") is sticky under the page title on Today, Invoices, Due, Books and Payroll run. "2 late" is lacquer, 600 weight, and counts invoices past due; the Waiting heading repeats it. All three numbers are the signed-in person's own; a part with nothing of theirs is left out of the index. Where nothing on the screen is theirs, there is no index. Tapping scrolls to that part; it never filters or hides. Mark the part in view as current (600 weight and the 2px underline; the mock-up leaves it on Needs you). On a phone the "Needs you" heading is visually hidden, since the index is directly above it. On desktop the index appears only in the Invoices list, because the other screens show all three parts at once.

## 4. Who owns what

**The rule (Wade, 2026-12-29): Julie's work and Wade's work never share a list, a count or a primary button.** Use the existing `Who` label to separate the work, never to restrict it: either person can still do anything. Put the mapping in one small function so it can be changed in one place.

| Lane | Needs you | Waiting | Closed |
|---|---|---|---|
| Julie | visits to invoice, emails to approve, drafts with no email, calendar and visit note fixes | visits, payments, emails going out | paid invoices, sent emails, visits already invoiced |
| Wade | deposits to OK, bank lines to book, deadlines, payroll run and its late payments, filing kits, clients to set up, what blocks closing the month | deadlines further out, bank clearing, the hourly update | bank lines, finished deadlines, cleared payments |

**The fence.** The other person's work sits after all of yours, under "For Wade" or "For Julie" and "Not in your count.", 96px below, indented 20px behind a 1px `--edge` line. Its names are 20px, it has no lead, and every action in it is underlined text: a boxed button always means the person holding the phone. The confirm sheets are the same for both people. (After the Gemini review the other person's cards are folded behind one row, "Wade's list" or "Julie's list", until tapped; it opens by itself if something of theirs failed to load.)

- **Today:** your three parts, then inside Needs you the fence with one line per kind and a count. Each line opens its screen. Fixes outside the app open in place, because no screen owns them all. Kinds from all three parts are listed, so "Waiting for payment, 2 late" is on Wade's Today.
- **A screen with work for both** (Invoices): your three parts in full, then the fence with the other person's full cards. Julie sees Wade's deposits there. Wade sees his deposits first; Julie's visits, emails and drafts are fenced, with her Waiting and Closed as two folded lines.
- **A screen with nothing of yours** (Due, Payroll run, Filing kits for Julie): "Nothing here is yours, Julie.", then the fence with the whole flow, Waiting and Closed folded. No index and no badge. In Books the same, then Every line, which is the ledger and belongs to neither.
- **The email pane, opened by Wade:** "For Julie" above the name, and Approve and send as underlined text. The exact preview and the confirm step do not change.
- **Shared information, not work:** today's visits at the top of Today, The numbers, Reports, Clients. Same for both, never counted.
- **Order for Julie:** at-the-visit rows ready today, emails to approve, other visits to invoice (oldest first), drafts with no email, fixes outside the app.
- **Order for Wade:** late payroll run and late payments, other late deadlines (oldest first), deadlines due within 7 days, deposits to OK, bank lines, fixes outside the app.
- **The lead** is the first item with an action of its own (rule 3). It is the only large one. Bank lines are always compact rows, so Books has no lead.
- On Today show at most 5 of any one kind, then an underlined "3 more in Due". The count still includes them.

## 5. Every state in the code, mapped

Suggested home: a pure, tested `src/lib/work.ts` that takes the existing model, outbox, upcoming, matches and session maps and returns `{ needs, waiting, closed }` for each lane separately. Every count (index, headings, bottom bar, rail, Menu) is the length of the signed-in person's own list for that screen, taken from this one place, so two counts cannot disagree. Today's count is every distinct item of theirs; an item shown on two screens, such as the payroll run, counts once. No tab, column or written row changes.

### Visits (`UpState`, App Upcoming)

| State | Part | Shown as |
|---|---|---|
| `READY`, can create | Needs, Julie | Create invoice. If `noteMissing`, lacquer "No note yet." and "Bill only if the visit happened as booked." |
| `READY`, no key or fingerprint | Waiting, For the visit | "Missing its key; tap Refresh" |
| `READY`, requested this session | Waiting, To go out | "Requested. The draft appears in about a minute" (hand-over billing: "within about 15 minutes") |
| `READY`, request `notDone` | Needs, Julie | lacquer "The last request did not go through. Try again." |
| `UPCOMING`, per visit | Waiting, For the visit | "Not started" |
| `UPCOMING`, monthly | Waiting, For the visit | visits, hours and amount so far; right: "Bills 12/31". Opens to the note check per visit |
| `WAVE` | Waiting, For the visit | "bill in Wave" in the second line, no action |
| `DRAFTED` | merged by invoice number into its email or its draft with no email | never listed twice. If neither exists yet: Waiting, To go out, "Invoice 9103 drafted; tap Refresh" |
| `SENT`, `ISSUED`, `PAID`, today or later | Closed, Visits already invoiced | invoice number and state |
| `UNLINKED` | Needs, Julie, To fix outside the app | one entry with the count |

A coming visit with no address on the calendar stays in Waiting **and** adds one entry under "To fix outside the app". Everything in that group is plain text with no button, because the app cannot do it. The script's free-text `note` stays in the sentence. `VisitNotes` becomes part of the sentence for one visit ("Note complete." / "Note filed, blank: O2.") with Open note as a text link; for a month it stays an opening row.

### Invoices, emails, marks

| State | Part | Shown as |
|---|---|---|
| Outbox `READY`, `canApprove` | Needs, Julie | Read the email |
| Outbox `READY`, not `canApprove` | Needs, Julie | lacquer reason (no recipient, no PDF); Read the email. Approve is disabled there, with the reason under it |
| `SEND` requested | Waiting, To go out | "Sends within a minute", Cancel send (acts at once, as today) |
| `CANCEL` requested | back in Needs | "Send cancelled. Nothing was emailed." |
| `CLOSE_OUT` requested | Waiting, To go out | "Closed out. The draft is discarded within a minute" |
| request `notDone` | Needs | lacquer "Your last request did not go through. Read the email again and retry." |
| Outbox `SENT` | Closed, Emails sent, last 30 days | |
| Outbox not loaded (names off) | Needs | the drafts from App Invoices by code, one outlined "Turn names on". With `?names=off`, text only |
| Outbox failed (`outboxNote`) | Needs | that message in lacquer above the same list |
| `DRAFT` with an email draft but no preview, names on | Waiting, To go out | "Drafted; tap Refresh for the preview" |
| `DRAFT`, `emailDraft` N | Needs, Julie | "How did it get to them?" Handed it over (`MARK_ISSUED`), Sent it another way (`MARK_SENT`); apart: Open note, Void this invoice. The confirm sheet's button repeats the same words and says which state it records |
| marked this session | Waiting, To go out | "Marked issued. It moves in about a minute" |
| `SENT`, `ISSUED` | Waiting, For payment, the first group | late ones first, latest at the top; right: "20 days late" in lacquer when past due, else "Due today" or "31 days". Never in Needs you: the app has no action for it. The index and the Waiting heading say "2 late" |
| `PAID`, last 30 days | Closed, Paid, last 30 days | paid date, deposit |
| `PAID` older, `VOID`, `WRITTEN_OFF` | not shown | unchanged from today |

### Deposit matches

| State | Part | Shown as |
|---|---|---|
| proposed, high | Needs, Wade | "Looks like invoice 9104". Approve, Not this one |
| proposed, medium or low | Needs, Wade | lacquer "Low confidence." first, "Might be invoice 9105", why it is in doubt (reason, variance), "Could also be ..." with every alternative. For low, Approve and Not this one are two outlined buttons of equal width; for medium, as high. Neither is ever the lead |
| answered | Waiting, For the hourly update | the existing message |
| validated | Closed, through the paid invoice | |

The headline is the deposit ("$1,350.00, Zelle"), because the deposit is what is being judged. For medium and low, the Approve sheet says the doubt again in lacquer and names the alternatives ("It could also be Philippa Stonebridge, invoice 9106."). They are text: the app can only approve or reject the proposal.

### Deadlines (`DeadlineState` x `Band`)

| State | Part |
|---|---|
| open, verify **or blocked**, overdue | Needs, lacquer "3 days late". A blocked one says what blocks it |
| open or verify, due in 0 to 7 days | Needs |
| blocked, not yet due | Waiting, For something else first, "Blocked: ..." |
| open or verify, 8 to 90 days (`month`, `later`) | Waiting, by week, as now |
| undated, or verify with no date | Waiting, No date yet, "To verify: ..." |
| more than 90 days | Waiting, a folded "Later than 90 days" |
| done (published or recorded this session) | Closed, Done. Earlier ones stay a count: "1 finished earlier" |
| exempt | Closed, Exempt |

`canCheckOff`, `kitForDeadline` and `PAYROLL_IDS` keep deciding which actions appear. In Needs the action is a button; in Waiting the row opens to the same actions as text links, so anything can still be done early. When the payroll run deadline (`I1`) matches the published run, count it once.

### Payroll run

| State | Shown as |
|---|---|
| `none` | lead "Not approved", Approve run (disabled, with `approveBlockedWhy`, when it cannot be) |
| `stale` | lead "Approval out of date", "The figures changed since this was approved.", Approve again; Revoke approval as a text link |
| `revoked` | lead "Approval revoked", Approve run |
| `approved` | lead "Approved" with the detail, no solid button; Revoke approval as a text link |
| recorded this session | "Approval recorded. This updates within the hour." |
| check `block` | first in the list, lacquer |
| check `warn` / `ok` | "To check" / folded "10 other checks, OK" |
| leg `pending`, past `clearBy` | Needs, Wade, its own item: "Pay the cash paycheck", amount, lacquer "Was due Tue, Dec 22, 7 days late.", "The bank does not show it yet." On Today and Due its button opens the payroll run; on Payroll run it is Copy the amount. It leaves when the bank line matches |
| leg `pending` in time, `n/a` | Waiting, For the bank, with Copy |
| leg `mismatch` | Needs, lacquer "Bank shows $22.00, $1.00 off" |
| leg `matched` | Closed, Payments cleared |

On Today the run is in Needs unless `approved`; once approved it leaves. Run amounts and filing figures (not drawn) follow the payments as statement rows with a Copy text action on every line.

### Bank lines

| State | Part |
|---|---|
| `needsBooking` | Needs, Wade. Book it |
| rejected decision | stays in Needs when it still needs booking, with "The last change was not applied: ..." in lacquer; otherwise that text shows on its row |
| `isPending` | Waiting, For the hourly update, "Will be booked to Supplies" |
| booked, ignored, locked | Closed. On Today, the last 7 days; in Books, every line |

### Filing kits

`ready` "Ready to file"; `verify` "To verify"; `check` lacquer "1 tie-out failing"; `blocked` "Blocked: ..."; filed goes to Closed. Kits late or due within 7 days, or with a failing tie-out, are in Needs; the rest are in Waiting by date.

### Close blockers and clients to set up

Both are Needs, Wade, To fix outside the app: plain text, no button, counted.

- Each entry of `closeBlockers` is one row: "December bank rec is off by $12.00", then "Blocks closing the month." On Today and in Books. Other books warnings stay with The numbers and Reports, uncounted.
- App Onboarding: name, what it needs, and "in the Client Roster tab of the NCPT Books sheet". On Today only.

## 6. Screens

**Today.** Date; today's visits (time and name, from every row that day, partners included); index; Needs you, ending with the fence; Waiting; Closed; The numbers. Today's own visits are also in Waiting, so Today and Invoices show the same counts (changed after the Gemini review). The numbers hold everything the old cards did: profit with its periods and chart, before owner pay, net wages and 401k, the payroll swing note, cash, owed to us, card owed, mileage owed, payroll still owed, paid in 30 days, wages (behind a fold), books health and warnings, as-of date.

**Invoices.** Phone: one column, and the email opens as its own page with "All invoices" to go back. Desktop: list on the left, the chosen email on the right, sticky. Nothing is chosen until someone chooses: the pane then holds only a quiet "Choose an email to read it here.", with no email and no send button, and the list has the lead. Once an email is chosen, the pane has the large name and the solid button, the list has neither, and a 3px ink bar marks the open row. After sending or closing out, the pane is empty again; it never moves on to the next email by itself. "Mileage by day" sits at the end.

**Email preview.** Name, amount, lines and visit check, Open note; then recipient, Cc when there is one, subject, PDF and the full body on the mist ground; then Approve and send; then, past a rule, "No email: close out with the deposit". The button comes after the email on purpose: the exact email has been on the screen first. The confirm repeats the number, the recipient (and Cc), every line item from `lines` (date at the left, "1.5 h at $200.00" at the right), then the total and due date.

**Due.** Date and distance are the left column in Needs you, because on this screen the date is the subject.

**Books.** Bank lines to book, blockers, Waiting, then Every line: search, account, month, category, Needs booking, Clear, the total of what is filtered, the 200 limit. When any filter is on, hide the first two parts and show only the filtered list. Opening Books from a report does exactly that. Phone rows are grouped by day; desktop is one table: date, description, account, category, amount.

**Reports.** Four text tabs (they wrap on a phone), then year, month, period and basis, then the statement. Desktop puts those controls and Books health in a right column. Trends keep their charts, stacked, two across on desktop. Year over year is a four-column table; on a phone each line stacks its label above three figures.

**Clients** (not drawn). Range control as text tabs or a select; the six figures as statement rows, not tiles; by-year table; charts; by-client list with name at 17px, first and last month beneath, invoiced, visits and share on the right.

**Mileage** (not drawn). One group per day with its total on the right; a row per visit. "Went home first" is a checkbox-like text toggle, 48 high, `aria-pressed`. A day not counted yet shows its reason in lacquer.

**Filing kit detail** (not drawn). Title, status sentence, portal link; fields as statement rows with the form line number at the left and Copy at the right; tie-outs; the Filed form and its review step.

**Who is this?** Two names, very large. **Sign-in:** the same page with "Hi Julie." as the lead and one solid button.

## 7. Components

- **Needs item:** name and amount on one baseline, one sentence, actions. The sentence says what it is, then what is wrong, then what to do.
- **Bank line to book:** a compact row, about 80 high. Description, then amount, date and account beneath; "Book it" outlined at the right. A refused change adds one lacquer line.
- **Waiting row:** name / amount, then detail / what it waits for. If it opens it is a `<details>` with the name underlined.
- **Closed line:** tick, label, count or total, Show/Hide. Folded by default.
- **Group title:** sentence case, count on the right. Waiting groups finish the word "Waiting": For the visit, For payment, For a date, For the hourly update, For the bank, For something else first. "To go out" and "No date yet" are the two exceptions.
- **Sheet** (every confirm and booking): title is the person or thing, then the question, the consequence, the solid button, and Back beneath it. Bottom of the screen on a phone, a 480px panel from the right on desktop. Danger uses the lacquer button; Mark done and Not needed use an outlined one. The button always says the same words as the one that opened it, except Approve and send, which becomes Send now. Move focus into the sheet, keep it there, close on Escape and on the scrim (not while saving), and return focus after. Errors appear in lacquer above the button. While saving the button reads "Saving...".
- **After a tap:** the entry leaves Needs you and appears in Waiting straight away with its message. That movement is the feedback; announce it in one polite live region.
- **Text tabs** (periods, basis, report): 1px `--edge` underline; the current one is 600 with a 2px ink underline, `aria-pressed`.
- **Fields:** 52 high, 1px `--edge`, label above at 15px. Filter selects have a bottom edge only.
- **Copy:** underlined text; becomes "Copied", as now.
- **Charts:** line 1 `--ink`, line 2 `--sea`, 1.75px, the open month dashed with a hollow end, both ends labelled. Draw at the column's real width so labels stay 15px. Bars use the same two colours; expense is `--sea`, not red.
- **Feedback panel:** the shared widget, untouched. Set its `bottom` offset to clear the 60px bar.

**Empty and failed.** Needs you empty: "Nothing needs you, Julie." as the lead, then the next visit from today on. Waiting empty: "Nothing is waiting." Closed: leave out empty folds. A list that could not load is never shown as empty: keep the part and say "Deposits could not load. Tap Refresh." in lacquer. Books not published yet: keep today's sentence.

## 8. Breakpoints

| Width | Layout |
|---|---|
| under 600 | one column, gutter 20, solid buttons full width |
| 600 to 999 | one column, gutter 40, solid buttons 280 wide |
| 1000 and up | rail 232; two columns 1.42 : 1 (Needs you left; Waiting and Closed right, their ground running the full height); Invoices list and email 1 : 1.06; Books table; panel sheets |

On phone and tablet the left column is `display: contents`, so the sticky index travels the whole page. Checked at 360, 390, 820, 1000 and 1280: no sideways scroll, no control under 44px.

## 9. Copy changes

| Now | New |
|---|---|
| Txns / Transactions | Books |
| Deadlines | Due |
| Awaiting your OK | Deposits to OK |
| Ready to send | Emails to approve |
| Needs attention | Drafts with no email |
| To do, next 7 days | split into Visits to invoice and For the visit |
| Awaiting payment / Recently paid | Waiting, For payment / Closed, Paid |
| 64d overdue / 17d | 64 days late / 17 days |
| Approve and send, on the list | Read the email (Approve and send is on the email) |
| Mark issued / Mark sent | Handed it over / Sent it another way |
| Void / Done | Void this invoice / Mark done |
| Confirm, on match and close-out sheets | Approve / Not this one / Close out |
| Names on (as a button) | Names, with a switch |
| Receivable | Owed to us |
| applies at the next publish | within the hour, or at the next hourly update |

Dates: "Mon 12/28" near names, "Mon, Dec 28" on tax items, never `2026-12-28`. Join facts with commas or a new line, not " - ".

## 10. Kept and removed

**Kept on purpose:** every write and its confirm; the exact email preview; everything except the preview working by code; Copy buttons; portal links; the session-only "requested" states.

**Removed, with nothing lost:** cards, chips and the teal accent; the three invoice tiles on Today (they are now the counts and "For payment"); the same draft appearing twice, once under the visit and once under Needs attention; done visits mixed into the to-do list; the "Awaiting your OK" link that opened the top of a long page.

**Added:** one screen value (`menu`), the lane mapping, the three-part grouping, the scroll index, focus handling in sheets. No new data, fields or writes.

**Tests to add with the build:** each row of section 5 lands in exactly one part and one lane (the two noted exceptions aside); badge, index and heading are equal on every screen for each person; no entry of one lane is in the other's list or count; everything in Wade's lists is reachable when signed in as Julie, and the reverse; at most one solid button per view, never Mark done or Not needed, and none inside the fence; the Due badge is lacquer only with something overdue; desktop Invoices opens with an empty pane; nothing in the current demo data disappears; names off renders codes in every part.
