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
| Features a package can limit | Users, workspaces, AI credits; storage in MB comes with brand assets (plan 08) | When new features need limits | 2026-12-11 |
| Buying more storage as an add-on | The package sets the storage; staff can override it per account | When customers reach the limit | 2026-12-13 |
| Account recovery questions tied to what the system knows | Plain questions and answers, read by staff; the system never judges an answer | Not set | 2026-12-12 |
| How long an account with no plan keeps its data, and the warnings before it is deleted | Kept as long as it exists; read-only, never deleted for having no plan | Before launch, with the privacy policy | 2026-12-13 |
| The legal basis for keeping personal data for good: staff users, the suppression list and the trial claims (hashes of emails) | Each `keep` rule states its reason in plain words, not checked by a lawyer; reviewed yearly (2027-12-01) | Before launch, with the privacy policy | 2026-12-13 |
| Dashboard design | Designs are an identity reference only, not final | Before the dashboard is designed for real | 2026-12-10 |
| Which country's record-keeping law applies to payments, and so how long payment records are kept | Not waited for (2026-12-13): payments, refund requests and the credit ledger are retention `keep` rules with no end date. On account deletion the account link and the card's brand and last 4 digits are cleared and the records stay; a refund request keeps the reason the customer typed. The answer becomes a period on those rules | Before real money, with an accountant | 2026-12-11 |
| AI model providers for the marketing agents: one company key, or a key per customer | One Runware company key for text and media (decided 2026-12-13) | When the marketing agents are planned | 2026-12-11 |
| What a stopped AI reply is charged: whether Runware bills a stopped stream in full, and so whether our estimate is right | An estimate on the high side (the input as held, and the text written), recorded as an estimate | After one stopped call is checked against Runware's own record, with a key (`docs/providers/runware/README.md`, Live checks owed) | 2026-12-14 |
| Which providers get a sandbox in CI, and which only a manual check | Tests run on the simulators; no CI yet | When CI is set up and a real provider is integrated | 2026-12-11 |
