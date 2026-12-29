/** Centralized dictionaries. Coverage: navigation, chrome, and major headings
 *  in en + fa. Deep form labels remain English in fa mode — stated honestly
 *  in README/DEVELOPMENT_STATUS rather than claiming full localization. */
export const dict = {
  en: {
    appName: "NEXSTEP", tagline: "Turn intentions into measurable progress.",
    dashboard: "Dashboard", projects: "Projects", decomposer: "Goal Decomposer", calendar: "Calendar",
    deliverables: "Deliverables", analytics: "Analytics", knowledge: "Knowledge Vault",
    workspaces: "Workspaces", activity: "Activity", settings: "Settings", notifications: "Notifications",
    search: "Search…", newProject: "New project", signOut: "Sign out", signIn: "Sign in", signUp: "Create account",
    welcomeBack: "Welcome back", focus: "Focus & Reality Check", upcoming: "Upcoming deadlines",
    recentActivity: "Recent activity", activeProjects: "Active projects", pendingTasks: "Pending tasks",
    overdue: "Overdue", acceptedProof: "Accepted proof", loading: "Loading…", save: "Save", cancel: "Cancel",
    delete: "Delete", create: "Create", edit: "Edit", add: "Add", close: "Close",
    tasks: "Tasks", roadmap: "Roadmap", intelligence: "Intelligence", overview: "Overview",
    proofOfProgress: "Proof of Progress", nextActions: "Next actions", realityCheck: "Reality Check",
    startBuilding: "Start Building", explore: "Explore NEXSTEP", onboarding: "Onboarding",
    myProjects: "My Projects", allDeliverables: "All deliverables", teamWorkspaces: "Team workspaces",
    commandPalette: "Command palette", markAllRead: "Mark all read", noNotifications: "No notifications",
    appearance: "Appearance", language: "Language", profile: "Profile", subscription: "Subscription",
    demoData: "Demo data", loadDemo: "Load demo data", removeDemo: "Remove demo data",
  },
  fa: {
    appName: "نکست‌استپ", tagline: "نیت‌ها را به پیشرفت قابل‌اندازه‌گیری تبدیل کن.",
    dashboard: "داشبورد", projects: "پروژه‌ها", decomposer: "تجزیه هدف", calendar: "تقویم",
    deliverables: "خروجی‌ها", analytics: "تحلیل‌ها", knowledge: "گنجینه دانش",
    workspaces: "فضاهای کاری", activity: "فعالیت‌ها", settings: "تنظیمات", notifications: "اعلان‌ها",
    search: "جستجو…", newProject: "پروژه جدید", signOut: "خروج", signIn: "ورود", signUp: "ساخت حساب",
    welcomeBack: "خوش برگشتی", focus: "تمرکز و بررسی واقعیت", upcoming: "مهلت‌های پیش رو",
    recentActivity: "فعالیت‌های اخیر", activeProjects: "پروژه‌های فعال", pendingTasks: "کارهای در انتظار",
    overdue: "عقب‌افتاده", acceptedProof: "شواهد تأییدشده", loading: "در حال بارگذاری…", save: "ذخیره", cancel: "انصراف",
    delete: "حذف", create: "ایجاد", edit: "ویرایش", add: "افزودن", close: "بستن",
    tasks: "کارها", roadmap: "نقشه راه", intelligence: "هوش پروژه", overview: "نمای کلی",
    proofOfProgress: "اثبات پیشرفت", nextActions: "اقدام‌های بعدی", realityCheck: "بررسی واقعیت",
    startBuilding: "شروع کن", explore: "کاوش نکست‌استپ", onboarding: "شروع کار",
    myProjects: "پروژه‌های من", allDeliverables: "همه خروجی‌ها", teamWorkspaces: "فضاهای کاری تیمی",
    commandPalette: "پالت دستور", markAllRead: "همه خوانده شد", noNotifications: "اعلانی نیست",
    appearance: "ظاهر", language: "زبان", profile: "پروفایل", subscription: "اشتراک",
    demoData: "داده نمایشی", loadDemo: "بارگذاری داده نمایشی", removeDemo: "حذف داده نمایشی",
  },
} as const;
export type DictKey = keyof typeof dict.en;
export const t = (lang: "en" | "fa", key: DictKey): string => dict[lang][key] || dict.en[key];
