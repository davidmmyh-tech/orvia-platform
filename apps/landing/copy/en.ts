import type { LandingCopy } from "./types";

/**
 * The landing in English. Voice: calm, clear, in control. Short sentences, no hype.
 * Say "your team" and "you approve", never "AI-generated". Every claim here is something
 * Orvistra does or has decided to build (docs/features/); "Coming next" holds what is planned.
 */
export const en: LandingCopy = {
  siteName: "Orvistra",
  country: "Egypt",
  description:
    "One chat that runs your marketing and your store. Say what you need, your team makes the posts, pictures, videos and pages, and you approve everything.",
  nav: [
    { label: "How it works", href: "#how" },
    { label: "Your team", href: "#team" },
    { label: "Your store", href: "#store" },
    { label: "Templates", href: "#templates" },
    { label: "Coming soon", href: "#coming" },
    { label: "Pricing", href: "#pricing" },
  ],
  cta: "Get started",
  signIn: "Sign in",
  languageSwitch: "عربي",
  themeSwitch: { toDark: "Switch to dark mode", toLight: "Switch to light mode" },

  roles: {
    chat: { name: "Team chat", summary: "Where you talk to your team. It works out what is needed, plans it, and hands each part to the right role." },
    social: { name: "Social manager", summary: "Writes your posts and puts each one on its day." },
    designer: { name: "Designer", summary: "Pictures for your posts, ads and store, on brand." },
    video: { name: "Videographer", summary: "Turns your pictures into a short video with light music for your posts and your store." },
    web: { name: "Web designer", summary: "Writes your store's pages and chooses their sections and layout." },
    store: { name: "Store manager", summary: "Turns your words and photos into products ready for your store." },
    product: { name: "Product designer", summary: "3D models of your products, made from your photos, that you can download." },
  },

  hero: {
    headline: "Say it once. Your whole team gets moving.",
    subheadline: "One chat runs your marketing and your store. Tell it what you need, and it gives every role its part. Nothing goes live until you approve it.",
    primaryCta: { label: "Start today for free", href: "#pricing" },
    free: "No card needed",
    stage: {
      label: "An example: one message in the Team chat, and the roles that work on it",
      team: "Your team",
      photos: "With your photos",
      confirm: "Confirm",
      confirmed: "You confirmed",
      yours: "Look at each one, ask for changes, or approve.",
      pick: "Send another message",
      rests: "Not needed for this one",
      scenes: {
        launch: {
          pick: "Launch something new",
          message: "Our new scented candle comes out on Thursday. Get everything ready.",
          reply: "A warm, quiet launch: posts through the week, a short video, and a page of its own. Four roles are needed.",
          ready: "The launch is ready for you to review.",
          parts: { social: "Writes the launch posts", designer: "Makes a picture for each post", video: "Turns your photos into a video", web: "Drafts the launch page" },
        },
        store: {
          pick: "Set up my store",
          message: "I want to open my store. Here is what we sell.",
          reply: "I'll have your pages written, their pictures made, and your products prepared, all at the same time.",
          ready: "Your store's first draft is ready.",
          parts: { designer: "Makes your pages' pictures", web: "Writes and lays out your pages", store: "Prepares your products" },
        },
        product: {
          pick: "Add a product",
          message: "This is our new mug. Add it to the store and make it look its best.",
          reply: "Studio shots from your photos, a 3D model of the mug, and the product written up for the store.",
          ready: "Your mug is ready to check.",
          parts: { designer: "Makes the product shots", store: "Writes the product up", product: "Builds its 3D model" },
        },
        week: {
          pick: "Fill next week",
          message: "Nothing new next week. Keep us posting anyway.",
          reply: "Then we show how you work: a few calm posts from behind the scenes, each with its picture.",
          ready: "Next week's posts are ready for you.",
          parts: { social: "Writes the week's posts", designer: "Makes a picture for each post" },
        },
      },
    },
  },

  gather: {
    before: "Marketing on your own is a lot of loose pieces.",
    after: "Orvistra brings them together.",
    worries: {
      social: "What do we post today?",
      designer: "Which logo file is the right one?",
      video: "That clip is still on your phone",
      web: "The page has said “coming soon” since March",
      store: "Twelve photos, no products yet",
      product: "It looks better in real life",
    },
  },

  easier: {
    title: "Easier than using AI yourself.",
    subtitle: "With AI tools, the running around is still yours. Here you say what you need once, and the work comes back finished. Try both.",
    count: "{done} of {total} done",
    tools: {
      title: "A product launch with AI tools",
      hint: "Your turn: tick them off one by one.",
      finished: "All of that was for one launch. There is another next week.",
      chores: [
        "Explain your business, again",
        "Find the right words to ask with",
        "Copy the text somewhere safe",
        "Open another tool for the pictures",
        "Put your logo on each one",
        "Open a third tool for the video",
        "Build a page and paste it all in",
        "Post each one yourself, on the right day",
      ],
    },
    ours: {
      title: "The same launch with Orvistra",
      message: "Our new candle comes out on Thursday. Get everything ready.",
      hint: "Your part: look, then approve.",
      finished: "That was your part.",
      approve: "Approve",
      again: "Again",
      made: [
        "Posts, each on its day",
        "Pictures with your logo",
        "A short video from your photos",
        "A page in your store",
      ],
    },
  },

  how: {
    title: "You talk. You approve. That's your part.",
    subtitle: "No briefing each person, no passing files around. The chat knows your business and keeps everyone in time.",
    steps: {
      brief: {
        title: "Tell it about your business",
        body: "Once, in your own words. Your team turns it into the brief that every post, picture and page is made from.",
        example: "We make candles by hand. People buy them as gifts. Never call them cheap.",
      },
      ask: {
        title: "Say what you need",
        body: "The chat suggests an idea, then shows you the work and who does each part. One yes starts them all.",
        example: "Something for Mother's Day, but keep it simple.",
      },
      approve: {
        title: "Approve what comes back",
        body: "Drafts return to the same chat. Approved posts take their day on the calendar and go out on your channels.",
        example: "Three posts and their pictures are ready. Want to look?",
      },
    },
  },

  team: {
    title: "One conducts. Six play.",
    subtitle: "Every role reads the same brief and the same brand kit, so it all sounds like you. Hear for yourself: tap a few beats and conduct.",
    band: {
      play: "Play",
      pause: "Pause",
      another: "Another tune",
      hint: "Plays with sound",
      beats: "Beats for the {role}",
      beat: "Beat {number}",
    },
    principles: {
      approve: { title: "You approve", body: "Nothing is posted, published or added to your catalog until you say so." },
      cost: { title: "You see the cost", body: "Work is paid in credits, not by the seat. After each run you see what it took." },
      languages: { title: "English and Arabic", body: "Talk to your team in either one. It writes in both." },
      direct: { title: "Go direct when you want", body: "Prefer to ask the Designer or the Videographer yourself? Go straight to them, any time." },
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
      domain: {
        title: "Your own domain",
        body: "Open your store at an address that is yours, on the plans that include it. Its first address leads there by itself.",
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
        body: "Compare a period with the one before, and see which campaign and channel brought the money.",
      },
      social: {
        title: "Your channels, in numbers",
        body: "Each channel, post and campaign in charts, with their history brought in when you connect.",
      },
    },
    mock: {
      title: "Orders",
      payment: "Cash on delivery",
      states: { received: "Received", approved: "Approved", shipped: "Shipped", delivered: "Delivered" },
      sales: "Sales",
      period: "This week and the week before",
    },
  },

  coming: {
    title: "Next to join the team",
    subtitle: "We are working on these now. Start today, and they will be waiting in the same place when they open.",
    soon: "Soon",
    items: {
      messages: { title: "Messages from social", body: "Read and answer what people send you on Facebook, Instagram and WhatsApp, from one inbox." },
      payment: { title: "Online payment", body: "Shoppers pay by card on your own payment gateway, and the money goes straight to you." },
      couriers: { title: "Couriers and shipping", body: "Book the pick-up from the order, print its label, and follow the parcel to the door." },
      marketplaces: { title: "Marketplaces", body: "Sell on marketplaces such as Amazon, noon and Jumia, and on your own online store if you already have one, such as Shopify, from the one catalog you keep here." },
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
    name: "Start today for free",
    description: "No card needed. Choose a plan when you are ready to go live.",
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
    cta: "Start today for free",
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
        question: "Do I have to do everything in the chat?",
        answer: "No. The chat is the quickest way to start work, and you can also go straight to your calendar, your store, your orders or the Designer.",
      },
      {
        question: "Do I need a plan to start?",
        answer: "No. Every account starts free, with no card. You need a plan only to go live: to publish your store, connect your social accounts and post.",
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
        question: "Can I import and export my products?",
        answer: "Yes, both. Bring them in from an Excel or CSV file with any column names, and set a default for whatever is missing. Download them all as a CSV file whenever you like.",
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
    title: "What do you want to get done this week?",
    prompt: "Write to your team",
    subtitle: "No card needed.",
    cta: { label: "Start today for free", href: "#pricing" },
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
