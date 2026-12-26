import type { LandingCopy } from "./types";

/**
 * The landing in English. Voice: calm, clear, in control. Short sentences, no hype.
 * Say "your team" and "you approve", never "AI-generated". Every claim here is something
 * Orvistra does or has decided to build (docs/features/); "Coming next" holds what is planned.
 */
export const en: LandingCopy = {
  siteName: "Orvistra",
  description:
    "The AI operating system for your business: a team that plans and makes your marketing, a store built from your brand, and one place to run your orders. You approve everything.",
  nav: [
    { label: "How it works", href: "#how" },
    { label: "Your team", href: "#team" },
    { label: "Your store", href: "#store" },
    { label: "Templates", href: "#templates" },
    { label: "Pricing", href: "#pricing" },
  ],
  cta: "Get started",
  signIn: "Sign in",
  languageSwitch: "عربي",
  themeSwitch: { toDark: "Switch to dark mode", toLight: "Switch to light mode" },

  roles: {
    chat: { name: "Team chat", summary: "Where you talk to your team. It works out what you need, hands each part to the right role, and plans your campaigns." },
    social: { name: "Social manager", summary: "Writes your posts and puts each one on its day." },
    designer: { name: "Designer", summary: "Pictures for your posts, ads and store, on brand." },
    video: { name: "Videographer", summary: "Turns your pictures into a short video with light music for your posts and your store." },
    web: { name: "Web designer", summary: "Writes your store's pages and chooses their sections and layout." },
    store: { name: "Store manager", summary: "Turns your words and photos into products ready for your store." },
    product: { name: "Product designer", summary: "3D models of your products, made from your photos, that you can download." },
  },

  hero: {
    eyebrow: "The AI operating system for your business",
    headline: "Your marketing team and your store, in one place.",
    subheadline:
      "A team that plans, writes and designs your marketing. A store built from your brand. One place to run every order. Nothing goes live until you approve it.",
    primaryCta: { label: "Get started", href: "#start" },
    secondaryCta: { label: "See how it works", href: "#how" },
    points: ["Free to start, no card", "English and Arabic", "You approve everything"],
    panel: {
      title: "Your workspace · Today",
      live: "Working now",
      rows: {
        plan: { task: "Planned the winter launch", status: "Done" },
        posts: { task: "Put 12 posts on the calendar", status: "Done" },
        site: { task: "Drafting your store's pages", status: "Working" },
        products: { task: "3 products ready for you", status: "Review" },
      },
      approval: {
        from: "Social manager sent you a draft",
        draft: "Gifts made slowly, for people you love",
        approve: "Approve",
        requestChanges: "Request changes",
      },
      order: { label: "New order", detail: "Cash on delivery · 2 items" },
    },
  },

  how: {
    eyebrow: "How it works",
    title: "One flow, from the first idea to the order at the door.",
    subtitle: "Every step reads the same brief, so your posts, your store and your products all sound like you.",
    stages: { marketing: "Marketing", store: "Store", sales: "Sales" },
    steps: {
      brief: {
        title: "Tell your team about your business",
        body: "Describe it in your own words. Your team drafts the brief: what you sell, to whom, how you sound and what never to say.",
      },
      make: {
        title: "Plan a campaign in a conversation",
        body: "Give a goal in the Team chat. It writes a plan of tasks; you change it and approve. Then the team makes the work.",
      },
      post: {
        title: "Approve, and it goes on the calendar",
        body: "Approved posts stand on their day with their picture. Connect your channels and each one goes out at its time.",
      },
      store: {
        title: "Open your store from your brief",
        body: "Your store is already there. One click drafts its pages and pictures. Add products from a photo and a few words.",
      },
      sell: {
        title: "Take orders and see what works",
        body: "Shoppers order with cash on delivery or on WhatsApp. You approve, ship and follow each order, with sales on one page.",
      },
    },
  },

  team: {
    eyebrow: "Your team",
    title: "An operating system with a team inside.",
    subtitle:
      "Seven roles share one brief, one brand kit and one calendar. Each one knows its craft, nobody is paid by the seat, and none of them publishes on its own.",
    groups: { marketing: "For your marketing", store: "For your store" },
    principlesTitle: "How the system works",
    principles: {
      approve: {
        title: "You approve",
        body: "Drafts wait for you. Nothing is posted, published or added to your catalog until you say so.",
      },
      cost: {
        title: "You see the cost",
        body: "Your team's work is paid in credits. After each run you see exactly what it took.",
      },
      languages: {
        title: "English and Arabic",
        body: "Your team writes in both, and your store has every page in each.",
      },
      ask: {
        title: "Ask, in the Team chat",
        body: "Ask about a campaign. Your team answers from your brief.",
      },
    },
  },

  setup: {
    eyebrow: "One-click setups",
    title: "Set up in a click, not in a week.",
    subtitle: "The slow parts of starting are one action each. Your team does the work; you review what comes back.",
    actions: {
      brief: { action: "Draft my brief", body: "Paste how you describe your business. Your team turns it into a brief you edit one section at a time." },
      campaign: { action: "Plan my campaign", body: "Give a goal. The Team chat returns a plan, with a task for each role it needs." },
      site: {
        action: "Draft my site",
        body: "The Web designer writes your store's texts and lays out its sections while the Designer makes its pictures.",
      },
      products: {
        action: "Prepare my products",
        body: "Up to five products a request, from your words and photos. A price or stock is kept only when you wrote it.",
      },
      shots: { action: "Make product shots", body: "Studio shots of a product from your own photos, and a 3D model in five formats." },
      publish: { action: "Publish my store", body: "Building is free. When your store is ready, publishing is one switch." },
    },
  },

  store: {
    eyebrow: "Templates",
    title: "A store that looks finished on day one.",
    subtitle:
      "Every store is drawn by a carefully built template. You bring what is yours; the template keeps it right on every page and every screen.",
    points: {
      brand: {
        title: "Your brand, read live",
        body: "Your name, colours, fonts and logo come from your brand kit. Change them there and your store follows.",
      },
      languages: {
        title: "Two languages, two addresses",
        body: "Every page in English and Arabic, right to left where it should be.",
      },
      readable: {
        title: "Always readable",
        body: "A colour that is hard to read is pointed out to you, and drawn readable on your pages.",
      },
      pictures: {
        title: "Sharp on every screen",
        body: "Pictures are sized for phones and wide screens. Your logo becomes your tab icon and share picture.",
      },
      search: {
        title: "Ready for search engines",
        body: "Titles, descriptions, a sitemap and each page's other language, set for you.",
      },
      editor: {
        title: "Edit beside your page",
        body: "Every change shows in the preview as you type. There is no save button to forget.",
      },
    },
    templates: {
      title: "Choose your store's template",
      free: "Free",
      bestFor: "Made for",
      live: "See it live",
      newTab: "opens a sample store in a new tab",
      note: "A sample store: open every page, nothing is sold.",
      thumbnail: "The {name} template, with a sample store",
    },
  },

  sell: {
    eyebrow: "Sell",
    title: "Sell, ship and see what works.",
    subtitle: "Your orders, discounts and numbers live in the same place as your marketing.",
    points: {
      cod: {
        title: "Cash on delivery and pick-up",
        body: "Shoppers order without an account. Deliver to the governorates you choose, or let them pick up.",
      },
      whatsapp: {
        title: "Orders on WhatsApp",
        body: "Shoppers can also send their order to your WhatsApp, in their language. It is placed either way.",
      },
      discounts: {
        title: "Discounts that add up right",
        body: "Codes or automatic, a percent or an amount. Only the one that saves the most applies.",
      },
      orders: {
        title: "Every order, step by step",
        body: "Approve, ship and deliver. Shoppers get an email at each step, under your store's name.",
      },
      sales: {
        title: "Sales and visits",
        body: "Compare a period with the one before, on your store's clock. Visits are counted without tracking anyone.",
      },
      social: {
        title: "Your channels, in numbers",
        body: "Each channel, post and campaign in charts, with their history brought in when you connect.",
      },
    },
    next: {
      label: "Coming next",
      items: ["Online payment through your own gateway", "Revenue by campaign and channel", "Your own domain", "Your products on marketplaces such as Amazon, noon and Jumia", "More templates"],
    },
    mock: {
      title: "Orders",
      payment: "Cash on delivery",
      states: { received: "Received", approved: "Approved", shipped: "Shipped", delivered: "Delivered" },
      sales: "Sales",
      period: "This week and the week before",
    },
  },

  pricingView: {
    kinds: { label: "Kind of plan", all: "All", marketing: "Marketing", website: "Store", bundle: "Marketing and store" },
    more: "Show all {count}",
    less: "Show less",
  },

  planPage: {
    title: "Customize your plan",
    intro: "Add what you need, and see the total as you go. Your account comes next, then paying.",
    steps: { label: "Getting your plan", plan: "Plan", account: "Account", pay: "Pay", done: "done" },
    another: "Choose another plan",
    whatsIncluded: "What this plan includes",
    items: { workspaces: "Extra workspaces", websites: "Websites", credits: "Extra monthly credits" },
    each: "{price} a month each",
    eachCredits: "{price} a month for each {credits} credits",
    included: "The plan includes: {count}",
    added: {
      workspaces: { one: "+1 workspace", two: "+{count} workspaces", few: "+{count} workspaces", other: "+{count} workspaces" },
      websites: { one: "+1 website", two: "+{count} websites", few: "+{count} websites", other: "+{count} websites" },
      credits: "+{credits} credits a month",
    },
    oneLess: "One less",
    oneMore: "One more",
    summary: "Summary",
    firstPayment: "Your first payment",
    planLine: "{package}, {period}",
    toPay: "Total to pay",
    payLater: "You pay after your account is ready.",
    noRenewal: "Nothing renews by itself: we remind you before the period ends, and you pay for the next one when you choose.",
    signUp: "Create your account",
    signIn: "I have an account",
    failed: "We couldn't work out the total.",
    retry: "Try again",
    chooseFirst: "Choose a plan first, then add to it here.",
    refused: "That plan isn't on sale as this address has it. Choose one from the plans.",
    seePlans: "See the plans",
    deal: {
      title: "{package} gives you at least the same, for {saving} less",
      price: "{price}, {period}",
      gain: "{name}: {gives} instead of {has}",
      take: "Choose {package}",
      unlimited: "Unlimited",
      features: { websites: "Store websites", customDesigns: "Free custom designs", users: "People", workspaces: "Workspaces", aiCredits: "AI credits a month", rollover: "Unused credits carried over, up to", storageMb: "Storage" },
    },
  },

  freeCard: {
    name: "Start free",
    description: "No card, and no time limit. Choose a plan when you are ready to go live.",
    priceSuffix: "to start",
    features: {
      team: "The whole dashboard, and your team",
      credits: "{count} AI credits to start, given once and never expiring",
      storage: "{size} of storage",
      solo: "You, in one workspace",
      people: "{users} people, {workspaces} workspaces",
      store: "Build and preview your store",
    },
    goLive: "Going live needs a plan: publishing your store, connecting your social accounts and posting.",
    cta: "Start free",
  },

  plansClosed: {
    cta: "Opening soon",
    note: "Plans are not open yet. Start free now, or talk to us and we will show you around.",
    demo: "Contact us for a demo",
    call: "Or call us:",
  },

  faq: {
    title: "Questions",
    items: [
      {
        question: "Do I need a plan to start?",
        answer: "No. Every account starts free, with no card and no time limit. You need a plan only to go live: to publish your store, connect your social accounts and post.",
      },
      {
        question: "Do I need a website or a designer already?",
        answer: "No. Every workspace comes with a store, and your team drafts its pages and pictures from your brief.",
      },
      {
        question: "Does anything go out without me?",
        answer: "No. Your team sends you drafts. A post goes out only after you approve it, at the time on your calendar.",
      },
      {
        question: "Is building my store free?",
        answer: "Yes, with or without a plan. Publishing it is the paid step.",
      },
      {
        question: "How do shoppers pay?",
        answer: "Cash on delivery or pick-up today. Online payment through your own payment gateway is coming next.",
      },
      {
        question: "What does the team cost?",
        answer: "Nobody is paid by the seat. Their work is paid in credits from your plan, and you see what each run took.",
      },
      {
        question: "What happens if I stop paying for something?",
        answer: "It is switched off: a workspace is locked, or a store shows as unavailable. Nothing is deleted.",
      },
    ],
  },

  closing: {
    title: "Your business, in one place.",
    subtitle: "Brief your team today. Review their first plan and your store's first draft.",
    cta: { label: "Get started", href: "#start" },
  },

  footer: {
    copyright: "© 2026 Orvistra",
    links: [
      { label: "Privacy", href: "/privacy" },
      { label: "Terms", href: "/terms" },
      { label: "Refunds & exchange", href: "/refund" },
      { label: "Contact", href: "/contact" },
    ],
    email: "Email us",
    phone: "Call us",
    address: "Address",
    headings: { product: "Product", company: "Company", contact: "Contact" },
  },
  menu: { open: "Open the menu", close: "Close the menu" },
};
