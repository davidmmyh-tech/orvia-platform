# Features

How each Orvistra feature works: its purpose, flow and rules. One file per feature, with Mermaid diagrams. To add one, copy `_template.md`.

| Feature | Apps | Doc |
| --- | --- | --- |
| Staff login | api, admin | [staff-login.md](staff-login.md) |
| First-time setup | api, admin | [first-time-setup.md](first-time-setup.md) |
| Landing CMS | api, admin, landing | [landing-cms.md](landing-cms.md) |
| Server monitoring | api, admin | [server-monitoring.md](server-monitoring.md) |
| The outbox: work a saved change owes outside the database, sent at least once | api, admin | [outbox.md](outbox.md) |
| Health checks | api, landing | [health-checks.md](health-checks.md) |
| Websites and stores | sites, api | [sites/README.md](sites/README.md) |
| A store's catalog: products, variants, stock, prices, categories | api | [commerce/catalog.md](commerce/catalog.md) |
| The catalog on a store's pages: lists, search, filters and one product, for the sites app | api | [commerce/storefront-catalog.md](commerce/storefront-catalog.md) |
| The Store manager: a product drafted from a person's words and pictures, approved before anything changes | api, dashboard, admin | [commerce/store-manager.md](commerce/store-manager.md) |
| Cart and checkout: a shopper's cart, shipping ways, placing a cash order, ordering through chat | api, dashboard, sites | [commerce/checkout.md](commerce/checkout.md) |
| Running orders: the list, moves and stock, edits, typed orders, the shopper's emails, the shoppers | api, dashboard, sites | [commerce/orders.md](commerce/orders.md) |
| The sales page and a store's visits | api, dashboard, sites | [commerce/sales.md](commerce/sales.md) |
| Tracked links: which channel, campaign and post an order came from | api, sites, dashboard, admin | [commerce/tracked-links.md](commerce/tracked-links.md) |
| The revenue report: what each campaign and channel sold, typed sales, a campaign's cost | api, dashboard, admin | [commerce/revenue.md](commerce/revenue.md) |
| Discounts: codes and discounts that apply by themselves, the best one applied | api, dashboard, sites | [commerce/discounts.md](commerce/discounts.md) |
| Shopper accounts: signing in to a store with a code, its orders and addresses, a shopper's data | api, sites, admin | [commerce/shopper-accounts.md](commerce/shopper-accounts.md) |
| Paying online on the store's own gateway: connecting it, the 30-minute hold, the gateway's signed messages | api, sites, dashboard, admin | [commerce/online-payment.md](commerce/online-payment.md) |
| Feature flags and audit events | api, admin | [feature-flags-and-audit.md](feature-flags-and-audit.md) |
| Customer accounts (parts A to D built) | api, dashboard, admin | [customer-accounts/](customer-accounts/README.md) |
| Billing: packages, subscriptions and payments, the free account and limits, add-ons and AI credits, gifts, renewing lines (parts A to F built) | api, admin, dashboard, landing | [billing/](billing/README.md) |
| AI and chat | api, dashboard, admin | [ai-and-chat.md](ai-and-chat.md) |
| Command search | dashboard, admin | [command-search.md](command-search.md) |
| The live connection: one WebSocket per open page, by ticket, for the chats and the top bar (planned) | api, sites, dashboard, admin | [realtime.md](realtime.md) |
| Support chat: merchants ask Orvistra from the dashboard, staff answer from the admin | api, dashboard, admin | [support-chat.md](support-chat.md) |
| Onboarding: a new account sets up its first workspace, then lands on the Team lead's chat | api, dashboard, admin | [onboarding.md](onboarding.md) |
| Workspace home: what waits for you, the team now, the store and social this week, what goes out next | dashboard | [workspace-home.md](workspace-home.md) |
| Staff alerts | api, admin | [staff-alerts.md](staff-alerts.md) |
| Feedback on outputs | api, dashboard, admin | [output-feedback.md](output-feedback.md) |
| Workspace brief | api, dashboard, admin | [workspace-brief.md](workspace-brief.md) |
| Team roles (the room, talking to a role, the Product designer's studio) | api, dashboard, admin | [team-roles.md](team-roles.md) |
| Plan and tasks (the plan and its approval built; running the tasks is next) | api, dashboard | [plan-and-tasks.md](plan-and-tasks.md) |
| Posts and calendar (stored when a campaign is created, scheduled by a person; nothing published yet) | api, dashboard | [posts-and-calendar.md](posts-and-calendar.md) |
| Social publishing (built behind `social_publishing`; not yet run against the real provider) | api, dashboard, admin | [social-publishing.md](social-publishing.md) |
| Social analytics | api, dashboard, admin | [social-analytics.md](social-analytics.md) |
| Files and storage | api, dashboard, admin | [files-and-storage.md](files-and-storage.md) |
| Brand assets | api, dashboard | [brand-assets.md](brand-assets.md) |
| AI media: images and 3D models (parts 1 and 2 of 3 built; no customer screen yet) | api, admin | [ai-media.md](ai-media.md) |
| Data retention | api, admin | [data-retention.md](data-retention.md) |
