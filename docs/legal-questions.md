# Legal questions

Every legal point that is open in the project, in one place, to take to a lawyer and an accountant. **These are questions, not answers, and nothing here is legal advice.** An answer is written next to its question with the date and who gave it, and then moved to where it belongs (a feature doc, the terms, the privacy policy, a retention rule).

Who: **L** = lawyer, **A** = accountant. When: the latest point by which the answer is needed.

## 1. Orvistra as a company

| # | Question | What it changes | Who | When |
| --- | --- | --- | --- | --- |
| 1.1 | Does Orvistra need a registered company to charge customers, and of which kind? | Which payment providers can be used (the provider choice is open in `later-decisions.md`) | L, A | Before real money |
| 1.2 | Is "Orvistra" free to use and register as a trademark in Egypt and in the other markets it sells to? | The name, the domains | L | Before launch |
| 1.3 | Does a stores domain with "orvistra" in its name create any problem or duty? | The stores domain's final name (plan 10) | L | Before the domain is bought |
| 1.4 | The legal facts still in `[brackets]` on the landing's legal pages (company name, address, contact, governing law) | The legal pages | L | Before launch |

## 2. Orvistra's own billing and tax

| # | Question | What it changes | Who | When |
| --- | --- | --- | --- | --- |
| 2.1 | VAT on Orvistra's packages and add-ons, in Egypt (EGP) and for customers abroad (USD): is it owed, at what rate, and must prices show it separately? | Today: a note per region, never calculated, prices typed as the total | A | Before real money |
| 2.2 | Receipt numbering and legal invoices: does Egyptian e-invoicing apply to Orvistra's sales? | Today: a sequential number per year | A | Before real money |
| 2.3 | Which country's record-keeping law applies to payments, and how long must payment records be kept? | Today: payments, refund requests and the credit ledger are kept with no end date. The answer becomes a period on those retention rules | A | Before real money |
| 2.4 | Refunds: is there a legal minimum (a cooling-off period, a right to cancel a subscription) that the refund rule must respect? | The refund rule, open in `later-decisions.md` | L | Before real money |
| 2.5 | A renewing subscription and a renewing add-on: what must the customer be told, and agree to, before being charged again? | The checkout wording, renewal emails | L | Before real money |
| 2.6 | Egypt prices go by the billing country, set only by staff; no card country is checked, since no card data is kept (owner, 2026-12-20). Must the pricing page say Egypt prices are for businesses in Egypt? | The pricing page wording | L | When the Egypt gateway is integrated |
| 2.7 | Local wallets as a way to pay Orvistra: any rule beyond what the gateway covers? | Whether wallets are offered | A | When a gateway offers them |

## 3. Orvistra's customers' personal data

| # | Question | What it changes | Who | When |
| --- | --- | --- | --- | --- |
| 3.1 | Does Egypt's data protection law require Orvistra to register, hold a licence or name a data protection officer? | Company set-up, the privacy policy | L | Before launch |
| 3.2 | The legal basis for keeping some personal data for good: staff users, the email suppression list, and the trial claims (hashes of emails) | Each `keep` retention rule states its reason in plain words, not checked by a lawyer | L | Before launch |
| 3.3 | How long may an account with no plan keep its data, and what warnings are owed before it is deleted? | Today: kept as long as the account exists | L | Before launch |
| 3.4 | Backups hold deleted data for up to 30 days. What must the privacy policy say about that? | One sentence owed in the privacy policy (plan 09) | L | Before launch |
| 3.5 | The server and some providers (email, AI models) may be outside Egypt. Are there rules on sending personal data abroad? | Where the server sits, the provider list in the privacy policy | L | Before launch |
| 3.6 | Text, pictures (product photos and logos included) and briefs are sent to AI model providers. What must customers be told, and is their agreement needed? Is "the provider does not train on the data and requests are kept a short time" enough, or is zero data retention needed? | The terms, the privacy policy; zero data retention is not used today because it would block some models | L | Before launch |
| 3.8 | Must content made by the team be marked as made with AI when it is published (posts, ads, product pictures, store pages), by law or by the social channels' rules? | The voice rule says never "AI-generated" in Orvistra's own copy; this asks what customers' published content needs | L | Before social publishing is turned on for real |
| 3.9 | Orvistra reads other people's data from social channels for a customer: comments, their authors' names, follower numbers. Comments are read when opened and not stored today. What is allowed, and what would storing them need? | Social analytics; keeping a copy of comments (open in `later-decisions.md`) | L | Before social publishing is turned on for real |
| 3.10 | The audit trail keeps who did what for 1 year with details and 2 years in all. Are those periods acceptable? | The audit retention rule | L | Before launch |
| 3.7 | Who owns what the team makes (texts, pictures, 3D models), and may the customer use it commercially without limit? | The terms; what the product may promise | L | Before launch |

## 4. Hosting merchants' stores (plan 10)

| # | Question | What it changes | Who | When |
| --- | --- | --- | --- | --- |
| 4.1 | What is Orvistra responsible for when a merchant sells something illegal, fake or harmful on a store Orvistra hosts? | The terms, the report link, how fast staff must act | L | Before the first public store |
| 4.2 | What may Orvistra forbid, and may it suspend a store at once without owing the merchant anything? | The terms, the staff suspension | L | Before the first public store |
| 4.3 | When a store's name or address copies a known brand: what must Orvistra do when the brand complains, and how fast? | The slug take-back rule | L | Before the first public store |
| 4.4 | Who owns the store's content and the shoppers' data? The plan says the merchant | The terms, export and deletion | L | Before the first public store |
| 4.5 | What happens to a store and its data when the merchant stops paying or deletes the account, and what is owed to shoppers with open orders? | The store goes unavailable at once with no grace, a workspace that is not renewed is locked with its data kept; the account purge | L | Before the first public store |
| 4.6 | Must Orvistra check who a merchant is (identity, a commercial register or tax number) before a store goes public? | Whether the store's settings ask for it | L | Before the first public store |
| 4.7 | Buying a domain for a merchant through a registrar: Orvistra would pay for it and resell it. Who is the registered owner, what about refunds, and does it count as handling customers' money? | Not done today; the wizard links to a registrar | L | Only if buying domains is ever wanted |
| 4.8 | A private template made for one account as a paid service: what contract is needed, and who owns the design? | Not offered today | L | Only if the service is offered |
| 4.9 | A merchant may upload their own font files and ticks that they hold the licence. Is that tick enough to keep Orvistra out of a licence dispute? | The font upload's wording, the terms | L | Before the first public store |
| 4.10 | An extra workspace and a workspace's website renew with the plan, and a purchase in the middle of a period is charged for the days left. Anything owed beyond question 2.5? | The renewal list's wording, renewal emails | L | Before real money |

## 5. Shoppers and consumer rules (plan 10)

| # | Question | What it changes | Who | When |
| --- | --- | --- | --- | --- |
| 5.1 | The merchant is the seller, not Orvistra. Is saying so in the footer and in emails enough to keep Orvistra out of a dispute between a shopper and a merchant? | Footer and email wording | L | Before the first public store |
| 5.2 | Must every online store show certain things: the seller's legal name, address, contact, a return policy, a right to return within a set number of days? | Required fields in the store's settings before publishing | L | Before orders are taken |
| 5.7 | A merchant connects their own payment gateway account; the shopper pays on the gateway's page, the money goes to the merchant, and Orvistra only receives "paid" and stores the merchant's keys. Does that make Orvistra anything more than software (a payment service, a party to a dispute), and what must the terms say? | Online payment in stores, the terms | L | Before online payment is turned on for real |
| 5.3 | Cash on delivery and pay at pick-up, with the order marked paid when delivered (transfers are not offered yet): are there rules for the seller, or for Orvistra as the software? | The checkout, the order statuses | L, A | Before orders are taken |
| 5.4 | Are any kinds of goods restricted online (medicine, food, cosmetics, tobacco, used goods) so that the terms must forbid them or ask for a licence? | The list of what may not be sold | L | Before the first public store |
| 5.5 | Digital products and services have different return rules from shipped goods. What are they? | Not sold today; the product model allows them | L | Before digital products or services are sold |
| 5.6 | Shopper reviews and ratings: what rules apply to showing, hiding or removing them? | Not built today | L | Only if reviews are built |

## 6. Tax on what merchants sell (plan 10)

| # | Question | What it changes | Who | When |
| --- | --- | --- | --- | --- |
| 6.1 | A store calculates no tax; the merchant types prices as the final total. Is that acceptable, or must a store show tax separately? | Prices in the store, the order summary | A | Before orders are taken |
| 6.2 | Orvistra never touches the money. Does it still have any duty to report merchants' sales, or to help issue e-invoices? | Whether orders need an invoice export | A | Before orders are taken |
| 6.3 | Does offering stores change how Orvistra's own income is taxed or what Orvistra is classed as? | Orvistra's own books | A | Before the website package is sold |

## 7. Shoppers' personal data (plan 10)

| # | Question | What it changes | Who | When |
| --- | --- | --- | --- | --- |
| 7.1 | Orvistra stores shoppers' names, phones, addresses and orders for the merchant. Is Orvistra the processor and the merchant the controller? Does either need a licence or registration? | The terms, the store's privacy page | L | Before orders are taken |
| 7.2 | Is a written data agreement needed with each merchant, and can it be part of the terms? | The terms | L | Before orders are taken |
| 7.3 | How long may orders and shopper data be kept, and what must be deleted when a shopper asks, given the merchant's own duty to keep sales records? | The retention rules for orders, carts and shopper accounts | L, A | Before orders are taken |
| 7.4 | A shopper asks for their data or its deletion. Must the request go to the merchant, to Orvistra, or either? | Who the store's privacy page names; the export and deletion flow | L | Before shopper accounts go live |
| 7.5 | Each store needs its own privacy page. May Orvistra give a default text, and who is responsible for it? | The default page the setup action drafts | L | Before the first public store |
| 7.6 | Before a shopper places an order, must they tick that they accept the store's terms (and its privacy page), or is showing the links enough? | A tick on the checkout, and what the order records of it | L | Before orders are taken |

## 8. Tracking, consent and messages (plan 10)

| # | Question | What it changes | Who | When |
| --- | --- | --- | --- | --- |
| 8.1 | A store records visits and which post a shopper came from, with a first-party identifier. Does that need a consent notice for shoppers in Egypt? For shoppers in the EU or the Gulf? | A consent banner, and whether tracking waits for it | L | Before the revenue report goes live |
| 8.2 | Emails are sent in the store's name through Orvistra. Are there rules on such messages, and may an order email carry marketing? | Email wording; abandoned-cart reminders (later) | L | Before shopper emails are sent |
| 8.3 | The WhatsApp button opens a chat with a message already written. Is anything owed to the shopper before that? | The button's wording | L | Before orders through WhatsApp |
| 8.4 | Orvistra posts to social channels for a customer and reads their numbers. Do the channels' own terms, or the law, ask anything of Orvistra beyond what the provider covers? | The terms, social publishing | L | Before social publishing is turned on for real |

| 8.5 | A merchant's own tracking pixel, and abandoned-cart reminders: what consent does each need? | Not built today | L | Only if either is built |

## Rows in `later-decisions.md` that wait for these answers

| Later decision | Question here |
| --- | --- |
| Which payment providers (a gateway that needs no company documents, if possible) | 1.1 |
| Refund rule | 2.4 |
| How the pricing page words the Egypt price | 2.6 |
| Local wallets as a payment method | 2.7 |
| VAT | 2.1 |
| Receipt numbering and legal invoices | 2.2 |
| Which country's record-keeping law applies to payments | 2.3 |
| Zero Data Retention at the AI provider | 3.6 |
| How long an account with no plan keeps its data | 3.3 |
| The legal basis for keeping personal data for good (reviewed yearly, next 2027-12-01) | 3.2 |
| Keeping a copy of a post's comments | 3.9 |
| Running social publishing against the real provider | 3.8, 8.4 |
| Digital products; service products | 5.5 |
| Buying a domain for the merchant through a registrar's API | 4.7 |
| More store templates, and a private template as a paid service | 4.8 |
| A merchant's own sending domain and tracking pixel; abandoned-cart reminders | 8.2, 8.5 |
| Helping a store be found (real reviews) | 5.6 |

Also owed, from the plans: the backup sentence in the privacy policy (plan 09), question 3.4; the landing's `[bracketed]` legal facts (`CLAUDE.md`, Status), question 1.4.

## Answers

None yet. Write each as: the question's number, the answer in one or two sentences, who gave it, the date, and where it was applied.
