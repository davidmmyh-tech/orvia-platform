# Later decisions

Decisions left for later on purpose: what is done for now, and what must happen before the decision is made. Add a row whenever something is left "for now" or "later"; remove it once decided, and record the decision where it belongs (a feature doc or plan).

| Decision left for later | For now | Decide when | Raised |
| --- | --- | --- | --- |
| Which payment providers: one for Egypt (EGP), one global (USD). A local gateway, or a global one that needs no company documents, if possible | Both slots run the simulator, which activates the plan at once; production refuses it | Before real money | 2026-12-11, 2026-12-12 |
| Refund rule: how time used and resources used set the amount, and whether any of it can be automatic | By request only; staff type the amount or refuse | Once the system work is done | 2026-12-12 |
| How a real gateway checks the card's country on Egypt payments | The simulator reports the country after paying; a card from outside Egypt is voided (refunded in full) and the payment fails | When the Egypt gateway is integrated: authorize, check the country, then capture, so no money is taken | 2026-12-12 |
| Local wallets as a payment method | Cards only | Once a gateway is chosen and offers them | 2026-12-12 |
| AI credit cost per action, and the model cost table | Left out; usage (tokens) is still stored so real costs can be worked out | Once the AI provider is chosen | 2026-12-11 |
| Real package names, prices and limits, priced against the chosen provider's constraints | Placeholders entered by staff, never shipped as real | Once a provider is set and reviewed | 2026-12-11 |
| VAT | A note per region, never calculated; prices typed by hand as the total | With the providers and an accountant | 2026-12-11 |
| Receipt numbering and legal invoices (Egyptian e-invoicing) | A sequential number per year | Before real money, with an accountant | 2026-12-12 |
| Features a package can limit | Users, workspaces, AI credits | When new features need limits | 2026-12-11 |
| Account recovery questions tied to what the system knows | Plain questions and answers, read by staff; the system never judges an answer | Not set | 2026-12-12 |
| Dashboard design | Designs are an identity reference only, not final | Before the dashboard is designed for real | 2026-12-10 |
