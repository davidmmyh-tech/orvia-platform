# Later decisions

Decisions left for later on purpose: what is done for now, and what must happen before the decision is made. Add a row whenever something is left "for now" or "later"; remove it once decided, and record the decision where it belongs (a feature doc or plan).

Rows that wait for a lawyer or an accountant have their question in [legal-questions.md](legal-questions.md).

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
| A cheap preview for product shots, as 3D models have | Shots are made once at the image model's usual quality | If shots cost enough that rejected sets matter | 2026-12-16 |
| Showing a 3D model whose file is Draco-compressed | The viewer reads plain and Meshopt GLBs; any other still downloads | When a model staff choose makes one | 2026-12-16 |
| A limit on how much may be asked of the Product designer at once | None beyond credits and the daily cap | When usage shows a need | 2026-12-16 |
| Words sent straight to a 3D model that reads them | The product is drawn first and the 3D model is made from that picture, for every model | After the live 3D checks | 2026-12-16 |
| The Product designer on the landing and the sign-in panel | Not shown there | When the owner decides the copy | 2026-12-16 |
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
| Running two API copies behind the tunnel, so a deploy causes no downtime | One copy; nothing in the code prevents a second (`docs/architecture.md`) | Before launch | 2026-12-14 |
| AI replies that survive a restart: drain on shutdown, a streaming container, or the call in the worker relayed through Redis | A restart cuts every open reply | When deploys happen while customers chat | 2026-12-14 |
| A worker per kind of queue | One worker runs every queue | When a slow queue (AI, retention) delays emails or billing | 2026-12-14 |
| Caching landing pages at Cloudflare, purged on publish | Every visit reaches the Next server | When landing traffic shows on the server | 2026-12-14 |
| Postgres and staging off the app server (SETUP.md section 9, leaving the single VPS) | One VPS runs everything | With paying customers, or when memory is short | 2026-12-14 |
| Keyset pagination and monthly partitions for the tables that only grow (audit events, credit ledger, AI messages) | Plain tables | When one passes a few million rows | 2026-12-14 |
| A read replica for admin lists and reports | One database | After Postgres moves off the app server | 2026-12-14 |
| An outbox table where a database write must also enqueue a job | The job is enqueued after the write commits; a crash between the two loses it | Before real money; built with store orders (plan 10, stage 14) | 2026-12-14 |
| Object storage, with direct uploads and signed links | Files in a folder on the server, behind the storage port; a private file is sent through the API. The owner chose to stay on the server's disk (2026-12-19, plan 10 stage 10): a public store's pictures are public copies in a folder of that disk, served by the sites app (`docs/features/sites/pictures.md`) | When one server's disk or its outgoing traffic is no longer enough, or a second server must serve stores | 2026-12-14 |
| A CDN host for stores' pictures | The copies are served by the sites app on each store's own host, kept for a year by browsers and by the network in front | With object storage, or when picture traffic shows in the sites app's load | 2026-12-19 |
| 3D models (GLB files) on a store's page | Not shown on a store; a model is a private file of the workspace | With the product page (plan 10, stage 13): a public copy like a picture's, with its own size limit | 2026-12-19 |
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
| The landing's copy for the Product designer role (a fifth role) | The landing and the package cards still say four roles | When the owner decides what the landing says | 2026-12-15 |
| The Designer's pictures starting from the product's photos and the logo | Made from a written prompt only: the role reads the brief and brand in words | With the Product designer role (product shots need the photo) | 2026-12-15 |
| Recovering a stuck task by itself | Staff run it again or cancel it from the admin's AI page | If stuck tasks turn out to be more than rare | 2026-12-15 |
| Telling a person their paused tasks can run again the moment credits or a plan arrive | A paused task is tried again every 10 minutes | If the wait is noticed | 2026-12-15 |
| A role's answer appearing word by word when talking to it alone | The answer arrives whole, after a "is writing" state | If the wait feels long with the real model | 2026-12-15 |
| Websites built on the platform filling "where to send people" (`sendTo` in the brief's business section) | The person types the link or place | When the website builder exists (owner, 2026-12-15: sites will be built through the platform, so the site may be put there by default) | 2026-12-15 |
| Running social publishing against the real provider | Built and tested with the simulator only (`docs/features/social-publishing.md`); the flag stays off | When there is a key and two test accounts: the list in `docs/providers/zernio/README.md`, To confirm, and registering the webhook | 2026-12-15 |
| A limit per workspace on connected accounts or posts sent | None: one account per channel is the only bound, and the provider bills by connected account | Before the flag goes on for real workspaces | 2026-12-15 |
| The `social_publishing` flag per account | Global only: flags here have no per-account switch | If a staged rollout by account is wanted | 2026-12-15 |
| Counting each channel's posts-a-day limit ourselves | The channel refuses and the post fails with `channel_limit` | If people hit it | 2026-12-15 |
| A second social provider (Outstand) | One adapter; the port and its contract tests are ready for another | When the owner is ready | 2026-12-15 |
| An audit trail of who changed or removed a post, and staff numbers of posts stored | Log lines only (`posts.stored`, `post.saved`, `post.removed`); publishing has its numbers and audit | When someone needs to know | 2026-12-15 |
| Posts for more than the Social manager's drafts (a post from a chat reply, a post written by hand, a picture chosen from the library) | Posts come only from a created campaign's approved Social manager drafts | When the calendar is used for real | 2026-12-15 |
| A workspace's own time zone | A campaign's posts are scheduled on the clock of the person whose approval created it, and on UTC when the worker stores them | When people in different time zones share a workspace, or posts are published for real | 2026-12-15 |
| Approving one picture of a Designer's set alone, and choosing how many pictures a task may make | The set is approved whole (one picture can be made again alone); up to 8 pictures a task, each charged | When people use sets for real | 2026-12-15 |
| The brand's logo and product photos given to the image model | Pictures are made from words only; the Designer is told to draw no logo | When the image model in use takes reference pictures | 2026-12-15 |
| Video made by the team | The team is told it makes text and pictures only, and offers a script, shot list, caption and cover picture for a video the person films (`MAKES_NOTE`) | When video is offered (owner, 2026-12-15: "we don't provide vids atm") | 2026-12-15 |
| Saving an approved picture to the library by itself | An approved picture stays a temporary file until someone saves it | When approving is used for real: saving can be refused for space, so it needs its own answer | 2026-12-15 |
| Other standard campaign facts asked once in the setup rather than in each chat | Only "where to send people" is in the setup; the rest is asked in the chat with quick answers | When the same question keeps coming back in real chats | 2026-12-15 |
| Cutting the product out of a photo with a background-removal step of its own | The image model redraws the product alone from each photo (one picture action per photo); small details can change, and the review shows the picture so the person sees what is modelled | When a 3D model's details are found to drift from the photos, or a background-removal model is on offer | 2026-12-16 |
| A team a workspace chooses (letting a role go, hiring it back) | Removed 2026-12-16: every workspace has every role, and the `team_roles` table is dropped | If roles ever cost something to have, or a package limits them | 2026-12-16 |
| Deleting working files (previews, pictures of the product alone) as soon as their work is kept or discarded | They go on their date, like any unsaved made file | When their bytes are found to matter | 2026-12-16 |
| Social analytics beyond the first version: answering, hiding or deleting comments, stories, a video's retention, when followers are online, paid posts, exporting a report | Not built (`docs/features/social-analytics.md`, Notes) | When the first version is used for real | 2026-12-16 |
| A longer history when a channel is connected, and a switch for analytics alone | 90 days and 200 posts a channel; on and off with `social_publishing` | If people ask for older posts, or analytics must be stopped while publishing stays on | 2026-12-16 |
| Keeping a copy of a post's comments | Read from the channel when the post is opened, held 10 minutes, never stored | If comments must be searched, counted by mood or shown when the channel is down | 2026-12-16 |
| Digital products in a store (private, expiring download links) | Not sold; the product type and per-line fulfillment allow them (plan 10) | After object storage with signed links exists | 2026-12-17 |
| Service products: a request first, real booking (slots, calendars, reminders) after | Not sold; the product type allows them (plan 10) | When merchants who sell services ask | 2026-12-17 |
| Event pages, with or without ticketing | Skipped: marketing pages cover products and discounts (plan 10) | If merchants ask, and once "event" is defined | 2026-12-17 |
| More store templates, and a private template made for one account as a paid service (same repo, written and reviewed by us) | One generic template (plan 10) | When the first template is used for real; the slot contract is written with the second | 2026-12-17 |
| A free-layout page editor (GrapesJS) as an advanced block | Block trees only, no free HTML (plan 10) | If designers need layouts the blocks cannot make | 2026-12-17 |
| A shared page cache so `apps/sites` can run as several copies | One copy; each copy would hold its own page cache (plan 10) | Before a second copy of the sites app | 2026-12-17 |
| Checking a shopper's phone with a code before an order counts | Rate limits, and the merchant confirms before shipping (plan 10) | If fake cash-on-delivery orders are a real problem | 2026-12-17 |
| A merchant's own sending domain for store emails, and a merchant's own tracking pixel | Store emails come from Orvia's stores sending domain; tracking is first-party only (plan 10) | When merchants ask | 2026-12-17 |
| Helping a store be found beyond the basics: Search Console data, IndexNow, product feeds, real reviews, redirects the merchant types | Not built; a store has its sitemap and structured data, and the merchant adds it to Search Console themselves (plan 10, shared rules) | When stores are indexed for real | 2026-12-17 |
| Abandoned-cart reminders | Not sent; carts are saved on the server, so they are possible (plan 10) | When stores take real orders | 2026-12-17 |
| Revenue per post for a store the merchant already has elsewhere (tracked links plus a pixel or order webhook) | Only stores built on Orvia report revenue (plan 10) | When merchants with an existing store ask | 2026-12-17 |
| Buying a domain for the merchant through a registrar's API | Not done: Orvia would pay for and resell domains; the wizard links to a registrar (plan 10) | Only with a legal answer | 2026-12-17 |
| Bank and wallet transfers as a way to pay in a store (the shopper pays the merchant outside Orvia and presses "I have paid") | Cash, or online through the merchant's own gateway (plan 10) | When merchants ask | 2026-12-18 |
| Which gateways a store can connect for online payment, for Egypt and elsewhere | The port and its simulator only; cash always works (plan 10, stage 19) | Before online payment is turned on for real: each gateway must let a merchant hold their own account and send us its signed messages | 2026-12-18 |
| Taking a fee on a store's sales, or paying merchants out ourselves | Never: the money goes from the shopper to the merchant's own gateway account (plan 10) | Only with a registered company and a legal answer | 2026-12-18 |
| A person typing or pasting their own HTML into a custom page | Only the Web designer writes it; a person edits texts and pictures (plan 10, stage 22) | If merchants with a developer ask | 2026-12-18 |
| Lead forms on a store's pages | No lead form section; a page's call to action is a product, a discount or WhatsApp (plan 10) | When merchants ask; needs a leads list, spam protection and a retention rule | 2026-12-18 |
| Shipping or returning an order in parts | One status for the whole order; lines keep their own fulfillment fields (plan 10) | When merchants ship in parts | 2026-12-18 |
| Discounts that add up on one order | Only the best one applies (plan 10) | If merchants ask | 2026-12-18 |
| Limits on a store's products and pages per package | None (plan 10) | With real prices, or when a store's size costs something | 2026-12-18 |
| How long a locked workspace (not renewed) keeps its data, and the warnings before it is deleted | Kept with no end date, read-only, its store unavailable (plan 10) | Before launch, with the privacy policy (legal question 4.5) | 2026-12-18 |
| A draft copy of a published page, so edits wait for a publish | The person's own edits go live on save; only the team's drafts wait as proposals (plan 10) | If merchants publish mistakes | 2026-12-18 |
| Telling the merchant of a new order by WhatsApp or a push notice | An email to the people the merchant lists, and a count in the dashboard (plan 10) | When stores take real orders | 2026-12-18 |
| Removing "Powered by" from a store | Always shown, mounted by the platform (plan 10) | If merchants ask; it could be a line or part of a package | 2026-12-18 |
| A renewing line charged every month whatever the plan's period | Lines are priced per month and charged for the plan's own period, in one payment (plan 10, part C) | If customers on long periods want a workspace or website for a month or two | 2026-12-18 |
| Ending an order the merchant never approves | It waits; it holds no stock (plan 10) | If old unapproved orders pile up | 2026-12-18 |
| Extra users as a renewing line | Bought once and kept; only extra workspaces and websites renew (plan 10) | If one-time users cost more than they bring | 2026-12-18 |
| A published store that empties one of its policies | It stays public; the policies are checked when publishing (plan 10, stage 5) | With the lawyer's answer on what a store must state (legal questions 4.1 to 4.6) | 2026-12-19 |
| A picture made for sharing a store's link | The logo as uploaded, whatever its shape (plan 10, stage 5) | With the stage that opens stores to search engines | 2026-12-19 |
| A second model call that checks a drafted site against the brief | The model is told to state nothing the brief does not, and the person reads the draft, and approves it first on a public store (plan 10, stage 6) | If drafts carry claims the brief never made | 2026-12-19 |
| A picture made for a section the Web designer then hides | Both roles work at once, so the picture is made, paid for and kept in its place (plan 10, stage 6) | If hidden sections' pictures cost merchants real credits | 2026-12-19 |
| Submitting a store's sitemap to search engines for the merchant | The dashboard says how, with the sitemap's address; Orvia submits nothing (plan 10, stage 7) | If merchants do not do it and stores stay unlisted | 2026-12-19 |
| A share picture of the merchant's choosing | A shared link shows the logo (plan 10, stage 7) | With the catalog's pictures, or if logos read badly as share pictures | 2026-12-19 |
| The brief's link when a store is suspended or unavailable | Left as it is: both are expected to end; it is cleared only on unpublish or an address taken back (plan 10, stage 7) | If campaigns are seen sending people to a store that is down for long | 2026-12-19 |
| Approving part of a proposal, or editing it before approving | A proposal is approved or discarded whole; one section can be asked for again instead (plan 10, stage 6) | If merchants discard proposals for one bad line | 2026-12-19 |
| A count of proposals waiting, for staff | The stores page counts runs, not what became of them (plan 10, stage 6) | If proposals are left unanswered often | 2026-12-19 |
| Trying a failed run of the fill action again by itself | It ends with its reason and the person asks again (plan 10, stage 6) | If runs fail for passing reasons often | 2026-12-19 |
| A merchant's own font files on their store | Fonts are chosen from a set list (plan 10, stage 5) | When asked for: a public copy in the storage's public folder, like a picture's (`docs/features/sites/pictures.md`) | 2026-12-19 |
| A time zone for the workspace, shared with its store | The store has its own, set from its country; posts still follow the approver's clock (plan 10) | With the workspace's own time zone, already listed above | 2026-12-18 |
