# Later decisions

Decisions left for later on purpose: what is done for now, and what must happen before the decision is made. Add a row whenever something is left "for now" or "later"; remove it once decided, and record the decision where it belongs (a feature doc or plan).

| Decision left for later | For now | Decide when | Raised |
| --- | --- | --- | --- |
| Which payment providers: one for Egypt (EGP), one global (USD). A local gateway, or a global one that needs no company documents, if possible | Both slots run the simulator, which activates the plan at once; production refuses it | Before real money | 2026-12-11, 2026-12-12 |
| Refund rule: how time used and resources used set the amount, and whether any of it can be automatic | By request only; staff type the amount or refuse | Once the system work is done | 2026-12-12 |
| How a real gateway checks the card's country on Egypt payments | The simulator reports the country after paying; a card from outside Egypt is voided (refunded in full) and the payment fails | When the Egypt gateway is integrated: authorize, check the country, then capture, so no money is taken | 2026-12-12 |
| Local wallets as a payment method | Cards only | Once a gateway is chosen and offers them | 2026-12-12 |
| Global daily AI usage cap, with an alert to staff (plan 05) | None: each account is held to its own credits, and the local model (Ollama) costs nothing to run | Before a paid provider (Runware) is switched on | 2026-12-13 |
| Real package names, prices and limits, priced against the chosen provider's constraints | Placeholders entered by staff, never shipped as real | Once a provider is set and reviewed | 2026-12-11 |
| VAT | A note per region, never calculated; prices typed by hand as the total | With the providers and an accountant | 2026-12-11 |
| Receipt numbering and legal invoices (Egyptian e-invoicing) | A sequential number per year | Before real money, with an accountant | 2026-12-12 |
| Features a package can limit | Users, workspaces, AI credits | When new features need limits | 2026-12-11 |
| Account recovery questions tied to what the system knows | Plain questions and answers, read by staff; the system never judges an answer | Not set | 2026-12-12 |
| How long an account with no plan keeps its data, and the warnings before it is deleted | Kept as long as it exists; read-only, never deleted for having no plan | Before launch, with the privacy policy | 2026-12-13 |
| Dashboard design | Designs are an identity reference only, not final | Before the dashboard is designed for real | 2026-12-10 |
| Which country's record-keeping law applies to payments, and so how long payment records are kept | Kept with no end date; on account deletion personal details are removed and the records stay | Before real money, with an accountant | 2026-12-11 |
| Retention of lost-owner recovery answers (proposed: deleted 90 days after the decision) | Requests are kept, answers included, until the account is deleted | Before launch, with the privacy policy | 2026-12-12 |
| AI model providers for the marketing agents: one company key, or a key per customer | One company key (the AI port, Ollama locally) | When the marketing agents are planned | 2026-12-11 |
| Which providers get a sandbox in CI, and which only a manual check | Tests run on the simulators; no CI yet | When CI is set up and a real provider is integrated | 2026-12-11 |
