# Later decisions

Decisions left for later on purpose: what is done for now, and what must happen before the decision is made. Add a row whenever something is left "for now" or "later"; remove it once decided, and record the decision where it belongs (a feature doc or plan).

| Decision left for later | For now | Decide when | Raised |
| --- | --- | --- | --- |
| Which payment providers: one for Egypt (EGP), one global (USD). A local gateway, or a global one that needs no company documents, if possible | Both slots run the simulator, which activates the plan at once; production refuses it | Before real money | 2026-12-11, 2026-12-12 |
| Refund rule: how time used and resources used set the amount, and whether any of it can be automatic | By request only; staff type the amount or refuse | Once the system work is done | 2026-12-12 |
| How a real gateway checks the card's country on Egypt payments | The simulator reports the country after paying; a card from outside Egypt is voided (refunded in full) and the payment fails | When the Egypt gateway is integrated: authorize, check the country, then capture, so no money is taken | 2026-12-12 |
| Local wallets as a payment method | Cards only | Once a gateway is chosen and offers them | 2026-12-12 |
| Zero Data Retention at Runware | Not used (decided 2026-12-13): it would block the Claude text models and the 3D picks. Runware does not train on API data; requests set a short `ttl` | If a customer or the privacy review asks for it, or Runware's covered models come to include the ones in use | 2026-12-13 |
| Real package names, prices and limits, priced against the chosen provider's constraints | Placeholders entered by staff, never shipped as real | Once a provider is set and reviewed | 2026-12-11 |
| VAT | A note per region, never calculated; prices typed by hand as the total | With the providers and an accountant | 2026-12-11 |
| Receipt numbering and legal invoices (Egyptian e-invoicing) | A sequential number per year | Before real money, with an accountant | 2026-12-12 |
| Features a package can limit | Users, workspaces, AI credits, storage in MB | When new features need limits | 2026-12-11 |
| Real storage limits per package | Placeholders in the seed content (1 GB, 5 GB, 20 GB); staff set the real ones | With the real packages and prices | 2026-12-14 |
| Buying more storage as an add-on | The package sets the storage; staff can override it per account | When customers reach the limit | 2026-12-13 |
| Account recovery questions tied to what the system knows | Plain questions and answers, read by staff; the system never judges an answer | Not set | 2026-12-12 |
| Who may save a file the team made | The account's owner and admins, like uploading and deleting; a member cannot | With campaigns and the Designer (plan 08, steps 6 and 7), when members make files | 2026-12-15 |
| Telling people before an unsaved made file is deleted (an email, a notice) | Only the date on the Files page | With the screens that make files | 2026-12-15 |
| A change of the days an unsaved made file is kept, for files already waiting | They keep their date; the change applies to files made after it | Not set | 2026-12-15 |
| How long an account with no plan keeps its data, and the warnings before it is deleted | Kept as long as it exists and still editable; never deleted for having no plan | Before launch, with the privacy policy | 2026-12-13 |
| The legal basis for keeping personal data for good: staff users, the suppression list and the trial claims (hashes of emails) | Each `keep` rule states its reason in plain words, not checked by a lawyer; reviewed yearly (2027-12-01) | Before launch, with the privacy policy | 2026-12-13 |
| Dashboard design | Designs are an identity reference only, not final | Before the dashboard is designed for real | 2026-12-10 |
| Which country's record-keeping law applies to payments, and so how long payment records are kept | Not waited for (2026-12-13): payments, refund requests and the credit ledger are retention `keep` rules with no end date. On account deletion the account link and the card's brand and last 4 digits are cleared and the records stay; a refund request keeps the reason the customer typed. The answer becomes a period on those rules | Before real money, with an accountant | 2026-12-11 |
| AI model providers for the marketing agents: one company key, or a key per customer | One Runware company key for text and media (decided 2026-12-13) | When the marketing agents are planned | 2026-12-11 |
| What a stopped AI reply is charged: whether Runware bills a stopped stream in full, and so whether our estimate is right | An estimate on the high side (the input as held, and the text written), recorded as an estimate | After one stopped call is checked against Runware's own record, with a key (`docs/providers/runware/README.md`, Live checks owed) | 2026-12-14 |
| Which providers get a sandbox in CI, and which only a manual check | Tests run on the simulators; no CI yet | When CI is set up and a real provider is integrated | 2026-12-11 |
| CI: where lint, typecheck, tests and image builds run, and whether they block merges | None; everything is run by hand | Before the first deploy | 2026-12-14 |
| Which service receives traces and errors | Telemetry speaks OTLP and is off: no endpoint is set anywhere | Before the first deploy | 2026-12-14 |
| Point-in-time database backups (WAL archiving) and a scheduled restore test | A nightly dump, kept 30 days: up to a day can be lost | Before real customer data | 2026-12-14 |
| Running two API copies behind Caddy, so a deploy causes no downtime | One copy; nothing in the code prevents a second (`docs/architecture.md`) | Before launch | 2026-12-14 |
| AI replies that survive a restart: drain on shutdown, a streaming container, or the call in the worker relayed through Redis | A restart cuts every open reply | When deploys happen while customers chat | 2026-12-14 |
| A worker per kind of queue | One worker runs every queue | When a slow queue (AI, retention) delays emails or billing | 2026-12-14 |
| Caching landing pages at Cloudflare, purged on publish | Every visit reaches the Next server | When landing traffic shows on the server | 2026-12-14 |
| Postgres and staging off the app server (SETUP.md section 9, leaving the single VPS) | One VPS runs everything | With paying customers, or when memory is short | 2026-12-14 |
| Keyset pagination and monthly partitions for the tables that only grow (audit events, credit ledger, AI messages) | Plain tables | When one passes a few million rows | 2026-12-14 |
| A read replica for admin lists and reports | One database | After Postgres moves off the app server | 2026-12-14 |
| An outbox table where a database write must also enqueue a job | The job is enqueued after the write commits; a crash between the two loses it | Before real money | 2026-12-14 |
| Object storage, with direct uploads and signed links | Files in a folder on the server, behind the storage port; every file is sent through the API | When files outgrow one server's disk, or the API runs on more than one machine | 2026-12-14 |
| Backing up customers' files | Not backed up: the nightly backup holds the database only; files sit on the `storage-data` volume | Before `brand_assets` is turned on for real customers | 2026-12-14 |
| An alert when the nightly storage check holds, fails or finds files with no blob | Shown on the admin's File storage page and logged; nobody is told | Before `brand_assets` is turned on for real customers | 2026-12-14 |
| A media model per use case (post design, product photo, 3D) instead of one per kind | One image model and one 3D model for everything, chosen in the admin | With the Designer (plan 08, step 7) | 2026-12-14 |
| Feedback on designs and 3D models | Not taken: output feedback covers chat replies only | With the screens that make them (plan 08, steps 6 and 7) | 2026-12-14 |
| Showing staff the media calls that failed or were made and not kept, one by one | Counted per kind on the admin's AI page; each is an `AiCall` row and a log line | With the task queue (plan 08), which gives retry and cancel | 2026-12-14 |
| Giving one gift to many accounts at once (everyone hit by an incident) | One account at a time, from its page in the admin | When an incident touches more accounts than staff want to open one by one | 2026-12-14 |
| Gifts that end on a date | Every gift is permanent until staff take it back | If a time-limited gift is ever wanted | 2026-12-14 |
| Telling the customer when a gift is taken back | Nobody is told; the limit or balance just drops | If taking back is used for more than fixing a mistake | 2026-12-14 |
| A list of all gifts across accounts in the admin | Each account's page lists its own; every gift is an audit event | When gifts are given often enough to want totals | 2026-12-14 |
| Scanning uploads for malware | Not done: only images are taken, read from their content and re-encoded | If other file types are ever taken | 2026-12-14 |
| Letting staff change how many messages the team reads whole (8) and the summary's length (300 words) | Constants in `campaign-rules.ts`; plan 08 calls them settings | When real chats show the numbers are wrong | 2026-12-15 |
| Admin numbers by campaign: replies and credits per campaign | Each campaign keeps its own total, shown to its workspace; the admin's AI page counts replies by provider and calls by model | With the numbers by role (plan 08, step 7) | 2026-12-15 |
| Paging the campaigns list, and archiving a finished campaign | The newest 100, no archive | When a workspace passes a few dozen campaigns | 2026-12-15 |
| Renaming a campaign or changing its goal | Fixed when it starts; the summary can be corrected | If people ask for it | 2026-12-15 |
