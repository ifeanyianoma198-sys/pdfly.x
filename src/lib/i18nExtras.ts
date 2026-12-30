import type { AppLanguageCode, ResolvedLanguageCode } from './i18n';

export const LANGUAGE_DISPLAY_NAMES: Record<ResolvedLanguageCode, string> = {
  en: 'English',
  ar: 'Arabic',
  es: 'Spanish',
  pt: 'Portuguese',
  fr: 'French',
  ko: 'Korean',
  ja: 'Japanese',
  id: 'Indonesian',
  de: 'German',
};

export function isRtlLanguageCode(code: ResolvedLanguageCode): boolean {
  return code === 'ar';
}

export interface ExtendedStrings {
  // Common
  close: string;
  cancel: string;
  save: string;
  delete: string;
  view: string;
  download: string;
  share: string;
  copy: string;
  copied: string;
  retry: string;
  loading: string;
  search: string;
  edit: string;
  done: string;
  errorPrefix: string;

  // Profile & Settings
  profileTitle: string;
  guestMode: string;
  guestSubtitle: string;
  verified: string;
  unverified: string;
  memberSince: string;
  lastSignIn: string;
  userIdLabel: string;
  resendVerification: string;
  sending: string;
  signInCreateAccount: string;
  deviceStorageTitle: string;
  persistent: string;
  standard: string;
  grantStorage: string;
  requesting: string;
  accessFolder: string;
  storagePrivacyNote: string;
  appearanceTitle: string;
  themeSystem: string;
  themeLight: string;
  themeDark: string;
  themeSystemNote: string;
  termsAndPrivacy: string;
  verifyEmailForSync: string;

  // Terms & Auth Errors
  legalTitle: string;
  legalTermsTab: string;
  legalPrivacyTab: string;
  legalAgreePrefix: string;
  legalAnd: string;
  legalAgreeBtn: string;
  legalDeclineBtn: string;
  termsRequiredError: string;
  enterEmailPasswordError: string;
  enterEmailFirstError: string;
  signedOutFreshMsg: string;
  cloudSyncedMsg: string;
  cloudRestoredMsg: string;
  cloudSyncFailedMsg: string;
  welcomeUserMsg: string;

  // Poster Auth Gate
  posterAuthTitle: string;
  posterAuthSubtitle: string;
  posterAuthBenefit1: string;
  posterAuthBenefit2: string;
  posterAuthBenefit3: string;
  posterAuthLoginBtn: string;
  posterAuthCreateBtn: string;
  posterAuthBackBtn: string;

  // AI Assistant & Chat
  aiSubtitle: string;
  aiExportChat: string;
  aiAttachPdf: string;
  aiUploadPhoto: string;
  aiStepByStep: string;
  aiCreateQuiz: string;
  aiExtractDetails: string;
  aiNewConversation: string;
  aiEmptyTitle: string;
  aiEmptySubtitle: string;
  aiCardSummarize: string;
  aiCardSummarizeSub: string;
  aiCardSummarizeSubEmpty: string;
  aiCardExplain: string;
  aiCardExplainSub: string;
  aiCardTranslate: string;
  aiCardTranslateSub: string;
  aiCardNotes: string;
  aiCardNotesSub: string;
  aiChooseTargetLang: string;
  aiSuggestedTitle: string;
  aiSuggest1: string;
  aiSuggest2: string;
  aiSuggest3: string;
  aiSuggestPoster: string;
  aiThinking: string;
  aiDesigningPoster: string;
  aiEditingPoster: string;
  aiPlanningDesign: string;
  aiRenderingPreview: string;
  aiRegenerate: string;
  aiExportAsPdf: string;
  aiEditInStudio: string;
  aiDownloadPng: string;
  aiGeneralMode: string;
  aiErrorGeneric: string;
  aiPosterCreated: string;
  aiPosterUpdated: string;
  aiPosterSentToChat: string;
  aiTypeFirstPrompt: string;
  aiImageMissingProject: string;
  aiPosterDownloaded: string;
  aiCopiedMsg: string;
  aiClipboardError: string;
  aiClosePreview: string;

  // Studio & Poster Generator
  studioTitle: string;
  studioSendToChat: string;
  studioAiDesignTitle: string;
  studioGeneratePoster: string;
  studioApplyEdit: string;
  studioPromptPlaceholder: string;
  studioUndo: string;
  studioRedo: string;
  studioExport: string;
  studioLayers: string;
  studioText: string;
  studioElements: string;
  studioBackground: string;
  studioTemplates: string;
  studioPages: string;
  studioAuthBanner: string;

  // Terms summarized sections
  termsIntro: string;
  termsSec1Title: string;
  termsSec1Body: string;
  termsSec2Title: string;
  termsSec2Body: string;
  termsSec3Title: string;
  termsSec3Body: string;
  termsSec4Title: string;
  termsSec4Body: string;
  termsSec5Title: string;
  termsSec5Body: string;
  privacyIntro: string;
  privacySec1Title: string;
  privacySec1Body: string;
  privacySec2Title: string;
  privacySec2Body: string;
  privacySec3Title: string;
  privacySec3Body: string;
  privacySec4Title: string;
  privacySec4Body: string;
  privacySec5Title: string;
  privacySec5Body: string;

  // Legal/Footer UI & Misc
  quickToolQr: string;
  quickToolQrDesc: string;
  quickToolMerge: string;
  quickToolMergeDesc: string;
  quickToolSplit: string;
  quickToolSplitDesc: string;
  quickToolCompress: string;
  quickToolCompressDesc: string;
  quickToolWord: string;
  quickToolWordDesc: string;
  quickToolProtect: string;
  quickToolProtectDesc: string;
  quickToolScan: string;
  quickToolScanDesc: string;
  freshGuestNotice: string;
}

const EN_EXT: ExtendedStrings = {
  close: 'Close',
  cancel: 'Cancel',
  save: 'Save',
  delete: 'Delete',
  view: 'View',
  download: 'Download',
  share: 'Share',
  copy: 'Copy',
  copied: 'Copied',
  retry: 'Retry',
  loading: 'Loading...',
  search: 'Search',
  edit: 'Edit',
  done: 'Done',
  errorPrefix: 'Error',

  profileTitle: 'Profile & Settings',
  guestMode: 'Guest (Fresh Session)',
  guestSubtitle: 'Sign in to save your posters, settings & chat to your account',
  verified: 'Verified',
  unverified: 'Unverified',
  memberSince: 'Member since',
  lastSignIn: 'Last sign-in',
  userIdLabel: 'User ID',
  resendVerification: 'Resend verification email',
  sending: 'Sending...',
  signInCreateAccount: 'Sign in / Create Account',
  deviceStorageTitle: 'Device Storage & Access',
  persistent: 'Persistent',
  standard: 'Standard',
  grantStorage: 'Grant Persistent Storage Access',
  requesting: 'Requesting...',
  accessFolder: 'Access Folder',
  storagePrivacyNote:
    'For security, phones and browsers let you pick which files or folders an app can read. Sign in to keep your posters, projects, and settings backed up to your account.',
  appearanceTitle: 'Appearance',
  themeSystem: 'System',
  themeLight: 'Light',
  themeDark: 'Dark',
  themeSystemNote: 'System matches your phone or computer dark/light mode automatically.',
  termsAndPrivacy: 'Terms & Privacy Policy',
  verifyEmailForSync: 'Verify your email to enable account cloud sync',

  legalTitle: 'Legal & User Agreement',
  legalTermsTab: 'Terms & Conditions',
  legalPrivacyTab: 'Privacy Policy',
  legalAgreePrefix: 'I agree to the',
  legalAnd: 'and',
  legalAgreeBtn: 'I Agree',
  legalDeclineBtn: 'Decline',
  termsRequiredError: 'Please read and agree to the Terms & Conditions and Privacy Policy to continue.',
  enterEmailPasswordError: 'Please enter your email and password.',
  enterEmailFirstError: 'Enter your email address above first.',
  signedOutFreshMsg: 'Signed out. Your cloud data stays safe in your account and local cache was cleared.',
  cloudSyncedMsg: 'Account workspace synced to cloud.',
  cloudRestoredMsg: 'Welcome back! Restored your account settings and saved projects.',
  cloudSyncFailedMsg: 'Cloud sync failed.',
  welcomeUserMsg: 'Welcome back,',

  posterAuthTitle: 'Sign in to create posters',
  posterAuthSubtitle:
    'An account is required to use the AI Poster Generator and save your posters and Studio projects securely.',
  posterAuthBenefit1: 'Generate and edit custom posters with AI in your language',
  posterAuthBenefit2: 'Keep every poster and Studio project private to your account',
  posterAuthBenefit3: 'Restore your saved designs anytime you sign back in',
  posterAuthLoginBtn: 'Sign in',
  posterAuthCreateBtn: 'Create Account',
  posterAuthBackBtn: 'Not now',

  aiSubtitle: 'Your intelligent document, poster & study assistant',
  aiExportChat: 'Export Chat',
  aiAttachPdf: 'Attach PDF document',
  aiUploadPhoto: 'Upload photo / homework',
  aiStepByStep: 'Step-by-step math & science',
  aiCreateQuiz: 'Create practice quiz',
  aiExtractDetails: 'Extract key details',
  aiNewConversation: 'New conversation',
  aiEmptyTitle: 'What would you like to do?',
  aiEmptySubtitle: 'Ask anything, design posters, snap questions, or analyze any PDF.',
  aiCardSummarize: 'Summarise PDF',
  aiCardSummarizeSub: 'Get key points',
  aiCardSummarizeSubEmpty: 'Attach a PDF to start',
  aiCardExplain: 'Explain document',
  aiCardExplainSub: 'Understand difficult topics',
  aiCardTranslate: 'Translate PDF',
  aiCardTranslateSub: 'Multiple languages',
  aiCardNotes: 'Create study notes',
  aiCardNotesSub: 'Learn faster',
  aiChooseTargetLang: 'Choose target language',
  aiSuggestedTitle: 'Suggested Prompts',
  aiSuggest1: 'Explain this document in simple terms.',
  aiSuggest2: 'Solve a Math, Physics, or Chemistry problem step by step.',
  aiSuggest3: 'Find the most important information.',
  aiSuggestPoster: 'Create a modern university event poster in black and gold.',
  aiThinking: 'Thinking...',
  aiDesigningPoster: 'Designing your poster...',
  aiEditingPoster: 'Applying edits to your poster...',
  aiPlanningDesign: 'Planning your design...',
  aiRenderingPreview: 'Rendering live poster preview...',
  aiRegenerate: 'Regenerate',
  aiExportAsPdf: 'Export as PDF',
  aiEditInStudio: 'Edit in Studio',
  aiDownloadPng: 'Download PNG',
  aiGeneralMode: 'General AI (no PDF)',
  aiErrorGeneric: 'Unable to reach AI assistant.',
  aiPosterCreated: 'Poster created.',
  aiPosterUpdated: 'Poster updated.',
  aiPosterSentToChat: 'Sent poster to chat.',
  aiTypeFirstPrompt: 'Type a question, attach an image, or select a PDF first.',
  aiImageMissingProject: 'This poster project is no longer saved on this device.',
  aiPosterDownloaded: 'Poster PNG downloaded.',
  aiCopiedMsg: 'Answer copied.',
  aiClipboardError: 'Could not access clipboard.',
  aiClosePreview: 'Close preview',

  studioTitle: 'PDFLY Studio',
  studioSendToChat: 'Send to Chat',
  studioAiDesignTitle: 'AI Poster Designer',
  studioGeneratePoster: 'Generate Poster',
  studioApplyEdit: 'Apply Edit',
  studioPromptPlaceholder: 'Describe your poster or an edit...',
  studioUndo: 'Undo',
  studioRedo: 'Redo',
  studioExport: 'Export',
  studioLayers: 'Layers',
  studioText: 'Text',
  studioElements: 'Elements',
  studioBackground: 'Background',
  studioTemplates: 'Templates',
  studioPages: 'Pages',
  studioAuthBanner: 'Sign in required to create and save posters.',

  termsIntro:
    'Please read these Terms & Conditions carefully before creating an account or signing in to PDFLY.',
  termsSec1Title: '1. Acceptance of Terms',
  termsSec1Body:
    'These terms govern your use of PDFLY, including PDF viewing, editing, scanning, OCR, QR tools, AI Assistant, and PDFLY Studio poster design.',
  termsSec2Title: '2. Your Account & Security',
  termsSec2Body:
    'An account is required to create and save posters in the AI Poster Generator. You are responsible for keeping your credentials safe and accurate.',
  termsSec3Title: '3. Ownership & Acceptable Use',
  termsSec3Body:
    'You keep full ownership of all documents, images, signatures, and posters you create. Do not use PDFLY for unlawful or harmful activities.',
  termsSec4Title: '4. Guest Sessions & Account Cloud Sync',
  termsSec4Body:
    'Guest sessions start fresh without restoring previous guest activities. Signed-in accounts sync profile, language, settings, and supported projects securely in Firestore.',
  termsSec5Title: '5. AI & Automated Features',
  termsSec5Body:
    'OCR, translations, summaries, and AI poster designs are generated to assist your work. Always review important files before official use.',
  privacyIntro:
    'This Privacy Policy explains how PDFLY handles your information in guest sessions and registered accounts.',
  privacySec1Title: '1. Account Information',
  privacySec1Body:
    'When you sign in with Google or email, we receive your display name, email address, optional photo, and unique account ID for authentication and sync.',
  privacySec2Title: '2. Strict Data Separation',
  privacySec2Body:
    'Every user’s private posters, Studio projects, preferences, and synced document metadata are strictly isolated by account ID using Firestore security rules.',
  privacySec3Title: '3. Local Cache & Logout',
  privacySec3Body:
    'Signing out clears account-specific local cache from this device while keeping your cloud data safe in your account for future sign-ins.',
  privacySec4Title: '4. Camera & Storage Permissions',
  privacySec4Body:
    'Camera access is used only while scanning QR codes or documents. File access applies only to the files and folders you explicitly choose.',
  privacySec5Title: '5. Your Controls',
  privacySec5Body:
    'You can switch language, theme, clear scan history, delete saved projects, or sign out at any time from your Profile & Settings menu.',

  quickToolQr: 'QR Scanner',
  quickToolQrDesc: 'Scan & create codes',
  quickToolMerge: 'Merge PDF',
  quickToolMergeDesc: 'Combine files',
  quickToolSplit: 'Split PDF',
  quickToolSplitDesc: 'Extract ranges',
  quickToolCompress: 'Compress',
  quickToolCompressDesc: 'Shrink file size',
  quickToolWord: 'PDF to Word',
  quickToolWordDesc: 'Export .docx',
  quickToolProtect: 'Protect PDF',
  quickToolProtectDesc: 'AES-256 lock',
  quickToolScan: 'Scan & OCR',
  quickToolScanDesc: 'Searchable PDF',
  freshGuestNotice: 'Fresh guest session — sign in to save and restore your posters & settings.',
};

const AR_EXT: ExtendedStrings = {
  close: 'إغلاق',
  cancel: 'إلغاء',
  save: 'حفظ',
  delete: 'حذف',
  view: 'عرض',
  download: 'تحميل',
  share: 'مشاركة',
  copy: 'نسخ',
  copied: 'تم النسخ',
  retry: 'إعادة المحاولة',
  loading: 'جاري التحميل...',
  search: 'بحث',
  edit: 'تعديل',
  done: 'تم',
  errorPrefix: 'خطأ',

  profileTitle: 'الملف الشخصي والإعدادات',
  guestMode: 'ضيف (جلسة جديدة)',
  guestSubtitle: 'سجّل الدخول لحفظ الملصقات والإعدادات والمحادثات في حسابك',
  verified: 'موثق',
  unverified: 'غير موثق',
  memberSince: 'عضو منذ',
  lastSignIn: 'آخر تسجيل دخول',
  userIdLabel: 'معرّف المستخدم',
  resendVerification: 'إعادة إرسال رابط التحقق',
  sending: 'جاري الإرسال...',
  signInCreateAccount: 'تسجيل الدخول / إنشاء حساب',
  deviceStorageTitle: 'تخزين الجهاز والوصول',
  persistent: 'دائم',
  standard: 'قياسي',
  grantStorage: 'منح إذن التخزين الدائم',
  requesting: 'جاري الطلب...',
  accessFolder: 'الوصول إلى مجلد',
  storagePrivacyNote:
    'لحمايتك، يتيح لك المتصفح اختيار الملفات والمجلدات التي يقرأها التطبيق. سجّل الدخول لحفظ ملصقاتك ومشاريعك وإعداداتك سحابياً.',
  appearanceTitle: 'المظهر',
  themeSystem: 'النظام',
  themeLight: 'فاتح',
  themeDark: 'داكن',
  themeSystemNote: 'يتطابق خيار النظام تلقائياً مع الوضع الفاتح أو الداكن في جهازك.',
  termsAndPrivacy: 'الشروط وسياسة الخصوصية',
  verifyEmailForSync: 'تحقق من بريدك الإلكتروني لتفعيل المزامنة السحابية',

  legalTitle: 'الاتفاقية القانونية وشروط الاستخدام',
  legalTermsTab: 'الشروط والأحكام',
  legalPrivacyTab: 'سياسة الخصوصية',
  legalAgreePrefix: 'أوافق على',
  legalAnd: 'و',
  legalAgreeBtn: 'أوافق',
  legalDeclineBtn: 'رفض',
  termsRequiredError: 'يرجى قراءة والموافقة على الشروط والأحكام وسياسة الخصوصية للمتابعة.',
  enterEmailPasswordError: 'يرجى إدخال البريد الإلكتروني وكلمة المرور.',
  enterEmailFirstError: 'أدخل بريدك الإلكتروني أعلاه أولاً.',
  signedOutFreshMsg: 'تم تسجيل الخروج. بياناتك السحابية محفوظة بأمان وتم مسح الذاكرة المؤقتة المحلية.',
  cloudSyncedMsg: 'تمت مزامنة مساحة عمل حسابك مع السحابة.',
  cloudRestoredMsg: 'مرحباً بعودتك! تمت استعادة إعداداتك ومشاريعك المحفوظة.',
  cloudSyncFailedMsg: 'فشلت المزامنة السحابية.',
  welcomeUserMsg: 'مرحباً بعودتك،',

  posterAuthTitle: 'سجّل الدخول لإنشاء الملصقات',
  posterAuthSubtitle:
    'يتطلب استخدام مولّد الملصقات بالذكاء الاصطناعي وجود حساب لحفظ ملصقاتك ومشاريع الاستوديو بأمان.',
  posterAuthBenefit1: 'إنشاء وتعديل الملصقات بالذكاء الاصطناعي بلغتك المختارة',
  posterAuthBenefit2: 'حفظ جميع الملصقات والمشاريع بشكل خاص داخل حسابك',
  posterAuthBenefit3: 'استعادة تصاميمك المحفوظة في أي وقت عند تسجيل الدخول مجدداً',
  posterAuthLoginBtn: 'تسجيل الدخول',
  posterAuthCreateBtn: 'إنشاء حساب',
  posterAuthBackBtn: 'ليس الآن',

  aiSubtitle: 'مساعدك الذكي للمستندات والملصقات والدراسة',
  aiExportChat: 'تصدير المحادثة',
  aiAttachPdf: 'إرفاق مستند PDF',
  aiUploadPhoto: 'رفع صورة / سؤال',
  aiStepByStep: 'حل المسائل خطوة بخطوة',
  aiCreateQuiz: 'إنشاء اختبار تدريبي',
  aiExtractDetails: 'استخراج التفاصيل الرئيسية',
  aiNewConversation: 'محادثة جديدة',
  aiEmptyTitle: 'ماذا تريد أن تفعل؟',
  aiEmptySubtitle: 'اسأل أي سؤال، صمّم ملصقات، صوّر الأسئلة، أو حلّل أي ملف PDF.',
  aiCardSummarize: 'تلخيص PDF',
  aiCardSummarizeSub: 'احصل على النقاط الرئيسية',
  aiCardSummarizeSubEmpty: 'أرفق ملف PDF للبدء',
  aiCardExplain: 'شرح المستند',
  aiCardExplainSub: 'فهم المواضيع الصعبة',
  aiCardTranslate: 'ترجمة PDF',
  aiCardTranslateSub: 'لغات متعددة',
  aiCardNotes: 'إنشاء ملاحظات دراسية',
  aiCardNotesSub: 'تعلّم بشكل أسرع',
  aiChooseTargetLang: 'اختر اللغة المستهدفة',
  aiSuggestedTitle: 'اقتراحات سريعة',
  aiSuggest1: 'اشرح هذا المستند بعبارات بسيطة.',
  aiSuggest2: 'حل مسألة رياضيات أو فيزياء أو كيمياء خطوة بخطوة.',
  aiSuggest3: 'استخرج أهم المعلومات.',
  aiSuggestPoster: 'أنشئ ملصق فعالية جامعية عصري باللونين الأسود والذهبي.',
  aiThinking: 'جاري التفكير...',
  aiDesigningPoster: 'جاري تصميم الملصق...',
  aiEditingPoster: 'جاري تطبيق التعديلات على الملصق...',
  aiPlanningDesign: 'جاري تخطيط التصميم...',
  aiRenderingPreview: 'جاري إنشاء معاينة الملصق...',
  aiRegenerate: 'إعادة التوليد',
  aiExportAsPdf: 'تصدير كـ PDF',
  aiEditInStudio: 'تعديل في الاستوديو',
  aiDownloadPng: 'تحميل PNG',
  aiGeneralMode: 'ذكاء اصطناعي عام (بدون PDF)',
  aiErrorGeneric: 'تعذر الوصول إلى المساعد الذكي.',
  aiPosterCreated: 'تم إنشاء الملصق.',
  aiPosterUpdated: 'تم تحديث الملصق.',
  aiPosterSentToChat: 'تم إرسال الملصق إلى المحادثة.',
  aiTypeFirstPrompt: 'اكتب سؤالاً أو أرفق صورة أو اختر ملف PDF أولاً.',
  aiImageMissingProject: 'مشروع هذا الملصق لم يعد محفوظاً على هذا الجهاز.',
  aiPosterDownloaded: 'تم تحميل صورة الملصق PNG.',
  aiCopiedMsg: 'تم نسخ الإجابة.',
  aiClipboardError: 'تعذر الوصول إلى الحافظة.',
  aiClosePreview: 'إغلاق المعاينة',

  studioTitle: 'استوديو PDFLY',
  studioSendToChat: 'إرسال إلى المحادثة',
  studioAiDesignTitle: 'مصمم الملصقات الذكي',
  studioGeneratePoster: 'توليد ملصق',
  studioApplyEdit: 'تطبيق التعديل',
  studioPromptPlaceholder: 'صف الملصق أو التعديل المطلوب...',
  studioUndo: 'تراجع',
  studioRedo: 'إعادة',
  studioExport: 'تصدير',
  studioLayers: 'الطبقات',
  studioText: 'نص',
  studioElements: 'عناصر',
  studioBackground: 'الخلفية',
  studioTemplates: 'القوالب',
  studioPages: 'الصفحات',
  studioAuthBanner: 'يجب تسجيل الدخول لإنشاء الملصقات وحفظها.',

  termsIntro: 'يرجى قراءة الشروط والأحكام بعناية قبل إنشاء حساب أو تسجيل الدخول إلى PDFLY.',
  termsSec1Title: '1. قبول الشروط',
  termsSec1Body:
    'تنظم هذه الشروط استخدامك لتطبيق PDFLY بما في ذلك عرض PDF وتعديله ومسحه ضوئياً وOCR وأدوات QR والمساعد الذكي وتصميم الملصقات.',
  termsSec2Title: '2. حسابك وأمانه',
  termsSec2Body:
    'يلزم وجود حساب لإنشاء الملصقات وحفظها. أنت مسؤول عن الحفاظ على سرية بيانات الدخول الخاصة بك.',
  termsSec3Title: '3. الملكية والاستخدام المقبول',
  termsSec3Body:
    'تحتفظ بالملكية الكاملة لجميع مستنداتك وصورك وملصقاتك. يُحظر استخدام التطبيق في أي نشاط غير قانوني أو ضار.',
  termsSec4Title: '4. جلسات الضيوف والمزامنة السحابية',
  termsSec4Body:
    'تبدأ جلسات الضيوف كجلسة جديدة تماماً دون استعادة الأنشطة السابقة. الحسابات المسجلة تزامن الإعدادات والمشاريع بأمان عبر Firestore.',
  termsSec5Title: '5. الذكاء الاصطناعي والميزات الآلية',
  termsSec5Body:
    'يتم توفير OCR والترجمة والتلخيص وتصميم الملصقات لمساعدتك. يرجى مراجعة المستندات المهمة قبل استخدامها رسمياً.',
  privacyIntro: 'توضح سياسة الخصوصية كيف يتعامل PDFLY مع بياناتك في جلسات الضيوف والحسابات المسجلة.',
  privacySec1Title: '1. معلومات الحساب',
  privacySec1Body:
    'عند تسجيل الدخول عبر Google أو البريد الإلكتروني، نستلم الاسم المعروض والبريد الإلكتروني والصورة ومعرّف الحساب للمصادقة والمزامنة.',
  privacySec2Title: '2. فصل البيانات الصارم',
  privacySec2Body:
    'تُحفظ ملصقات كل مستخدم ومشاريعه وإعداداته بشكل منفصل تماماً حسب معرّف الحساب عبر قواعد أمان Firestore.',
  privacySec3Title: '3. الذاكرة المحلية وتسجيل الخروج',
  privacySec3Body:
    'يؤدي تسجيل الخروج إلى مسح الذاكرة المؤقتة المحلية للحساب من هذا الجهاز مع بقاء بياناتك السحابية آمنة في حسابك.',
  privacySec4Title: '4. أذونات الكاميرا والتخزين',
  privacySec4Body:
    'تُستخدم الكاميرا فقط أثناء المسح الضوئي أو قراءة QR. ينطبق الوصول إلى الملفات فقط على الملفات التي تختارها بنفسك.',
  privacySec5Title: '5. تحكمك في بياناتك',
  privacySec5Body:
    'يمكنك تغيير اللغة والمظهر ومسح سجل المسح وحذف المشاريع أو تسجيل الخروج في أي وقت من الإعدادات.',

  quickToolQr: 'ماسح QR',
  quickToolQrDesc: 'مسح وإنشاء الرموز',
  quickToolMerge: 'دمج PDF',
  quickToolMergeDesc: 'جمع الملفات',
  quickToolSplit: 'تقسيم PDF',
  quickToolSplitDesc: 'استخراج الصفحات',
  quickToolCompress: 'ضغط',
  quickToolCompressDesc: 'تصغير الحجم',
  quickToolWord: 'PDF إلى Word',
  quickToolWordDesc: 'تصدير .docx',
  quickToolProtect: 'حماية PDF',
  quickToolProtectDesc: 'تشفير AES-256',
  quickToolScan: 'مسح و OCR',
  quickToolScanDesc: 'PDF قابل للبحث',
  freshGuestNotice: 'جلسة ضيف جديدة — سجّل الدخول لحفظ واستعادة ملصقاتك وإعداداتك.',
};

const ES_EXT: ExtendedStrings = {
  ...EN_EXT,
  close: 'Cerrar',
  cancel: 'Cancelar',
  save: 'Guardar',
  delete: 'Eliminar',
  view: 'Ver',
  download: 'Descargar',
  share: 'Compartir',
  copy: 'Copiar',
  copied: 'Copiado',
  retry: 'Reintentar',
  loading: 'Cargando...',
  search: 'Buscar',
  edit: 'Editar',
  done: 'Listo',
  errorPrefix: 'Error',
  profileTitle: 'Perfil y ajustes',
  guestMode: 'Invitado (Sesión nueva)',
  guestSubtitle: 'Inicia sesión para guardar tus pósters, ajustes y chat',
  verified: 'Verificado',
  unverified: 'Sin verificar',
  memberSince: 'Miembro desde',
  lastSignIn: 'Último acceso',
  userIdLabel: 'ID de usuario',
  resendVerification: 'Reenviar correo de verificación',
  sending: 'Enviando...',
  signInCreateAccount: 'Iniciar sesión / Crear cuenta',
  deviceStorageTitle: 'Almacenamiento y acceso',
  persistent: 'Persistente',
  standard: 'Estándar',
  grantStorage: 'Conceder almacenamiento persistente',
  requesting: 'Solicitando...',
  accessFolder: 'Abrir carpeta',
  appearanceTitle: 'Apariencia',
  themeSystem: 'Sistema',
  themeLight: 'Claro',
  themeDark: 'Oscuro',
  themeSystemNote: 'Sistema coincide automáticamente con el modo claro/oscuro de tu dispositivo.',
  termsAndPrivacy: 'Términos y privacidad',
  verifyEmailForSync: 'Verifica tu correo para activar la sincronización',
  legalTitle: 'Acuerdo legal y de usuario',
  legalTermsTab: 'Términos y condiciones',
  legalPrivacyTab: 'Política de privacidad',
  legalAgreePrefix: 'Acepto los',
  legalAnd: 'y la',
  legalAgreeBtn: 'Acepto',
  legalDeclineBtn: 'Rechazar',
  termsRequiredError: 'Por favor lee y acepta los Términos y la Política de privacidad para continuar.',
  enterEmailPasswordError: 'Introduce tu correo y contraseña.',
  enterEmailFirstError: 'Introduce tu correo electrónico primero.',
  signedOutFreshMsg: 'Sesión cerrada. Tus datos en la nube siguen seguros y se limpió la caché local.',
  cloudSyncedMsg: 'Espacio de trabajo sincronizado en la nube.',
  cloudRestoredMsg: '¡Bienvenido de nuevo! Se restauraron tus ajustes y proyectos.',
  cloudSyncFailedMsg: 'Error al sincronizar en la nube.',
  welcomeUserMsg: 'Bienvenido de nuevo,',
  posterAuthTitle: 'Inicia sesión para crear pósters',
  posterAuthSubtitle: 'Se requiere una cuenta para usar el generador IA de pósters y guardar tus diseños.',
  posterAuthBenefit1: 'Crea y edita pósters con IA en tu idioma',
  posterAuthBenefit2: 'Mantén tus pósters y proyectos privados en tu cuenta',
  posterAuthBenefit3: 'Recupera tus diseños guardados al iniciar sesión',
  posterAuthLoginBtn: 'Iniciar sesión',
  posterAuthCreateBtn: 'Crear cuenta',
  posterAuthBackBtn: 'Ahora no',
  aiSubtitle: 'Tu asistente inteligente de documentos, pósters y estudio',
  aiExportChat: 'Exportar chat',
  aiAttachPdf: 'Adjuntar documento PDF',
  aiUploadPhoto: 'Subir foto / ejercicio',
  aiStepByStep: 'Matemáticas y ciencias paso a paso',
  aiCreateQuiz: 'Crear cuestionario',
  aiExtractDetails: 'Extraer detalles clave',
  aiNewConversation: 'Nueva conversación',
  aiEmptyTitle: '¿Qué te gustaría hacer?',
  aiEmptySubtitle: 'Pregunta lo que sea, diseña pósters o analiza cualquier PDF.',
  aiCardSummarize: 'Resumir PDF',
  aiCardSummarizeSub: 'Obtener puntos clave',
  aiCardSummarizeSubEmpty: 'Adjunta un PDF para empezar',
  aiCardExplain: 'Explicar documento',
  aiCardExplainSub: 'Comprende temas difíciles',
  aiCardTranslate: 'Traducir PDF',
  aiCardTranslateSub: 'Varios idiomas',
  aiCardNotes: 'Crear apuntes',
  aiCardNotesSub: 'Aprende más rápido',
  aiChooseTargetLang: 'Elige el idioma de destino',
  aiSuggestedTitle: 'Sugerencias',
  aiSuggest1: 'Explica este documento en términos sencillos.',
  aiSuggest2: 'Resuelve un problema de matemáticas, física o química paso a paso.',
  aiSuggest3: 'Encuentra la información más importante.',
  aiSuggestPoster: 'Crea un póster universitario moderno en negro y dorado.',
  aiThinking: 'Pensando...',
  aiDesigningPoster: 'Diseñando tu póster...',
  aiEditingPoster: 'Aplicando cambios al póster...',
  aiPlanningDesign: 'Planificando tu diseño...',
  aiRenderingPreview: 'Renderizando vista previa...',
  aiRegenerate: 'Regenerar',
  aiExportAsPdf: 'Exportar PDF',
  aiEditInStudio: 'Editar en Studio',
  aiDownloadPng: 'Descargar PNG',
  aiGeneralMode: 'IA General (sin PDF)',
  aiErrorGeneric: 'No se pudo conectar con el asistente IA.',
  aiPosterCreated: 'Póster creado.',
  aiPosterUpdated: 'Póster actualizado.',
  aiPosterSentToChat: 'Póster enviado al chat.',
  aiTypeFirstPrompt: 'Escribe una pregunta, adjunta una imagen o selecciona un PDF primero.',
  aiPosterDownloaded: 'Póster PNG descargado.',
  aiCopiedMsg: 'Respuesta copiada.',
  studioTitle: 'PDFLY Studio',
  studioSendToChat: 'Enviar al chat',
  studioAiDesignTitle: 'Diseñador IA de pósters',
  studioGeneratePoster: 'Generar póster',
  studioApplyEdit: 'Aplicar cambio',
  studioPromptPlaceholder: 'Describe tu póster o cambio...',
  studioUndo: 'Deshacer',
  studioRedo: 'Rehacer',
  studioExport: 'Exportar',
  studioLayers: 'Capas',
  studioText: 'Texto',
  studioElements: 'Elementos',
  studioBackground: 'Fondo',
  studioTemplates: 'Plantillas',
  studioPages: 'Páginas',
  studioAuthBanner: 'Inicia sesión para crear y guardar pósters.',
  quickToolQr: 'Escáner QR',
  quickToolQrDesc: 'Escanear y crear',
  quickToolMerge: 'Unir PDF',
  quickToolMergeDesc: 'Combinar archivos',
  quickToolSplit: 'Dividir PDF',
  quickToolSplitDesc: 'Extraer páginas',
  quickToolCompress: 'Comprimir',
  quickToolCompressDesc: 'Reducir tamaño',
  quickToolWord: 'PDF a Word',
  quickToolWordDesc: 'Exportar .docx',
  quickToolProtect: 'Proteger PDF',
  quickToolProtectDesc: 'Cifrado AES-256',
  quickToolScan: 'Escáner y OCR',
  quickToolScanDesc: 'PDF buscable',
  freshGuestNotice: 'Sesión de invitado nueva — inicia sesión para guardar y recuperar tus pósters.',
};

const FR_EXT: ExtendedStrings = {
  ...EN_EXT,
  close: 'Fermer',
  cancel: 'Annuler',
  save: 'Enregistrer',
  delete: 'Supprimer',
  view: 'Voir',
  download: 'Télécharger',
  share: 'Partager',
  copy: 'Copier',
  copied: 'Copié',
  retry: 'Réessayer',
  loading: 'Chargement...',
  search: 'Rechercher',
  edit: 'Modifier',
  done: 'Terminé',
  errorPrefix: 'Erreur',
  profileTitle: 'Profil et paramètres',
  guestMode: 'Invité (Nouvelle session)',
  guestSubtitle: 'Connectez-vous pour sauvegarder vos affiches, réglages et discussions',
  verified: 'Vérifié',
  unverified: 'Non vérifié',
  memberSince: 'Membre depuis',
  lastSignIn: 'Dernière connexion',
  userIdLabel: 'ID utilisateur',
  resendVerification: 'Renvoyer l’e-mail de vérification',
  sending: 'Envoi...',
  signInCreateAccount: 'Connexion / Créer un compte',
  deviceStorageTitle: 'Stockage et accès',
  persistent: 'Persistant',
  standard: 'Standard',
  grantStorage: 'Autoriser le stockage persistant',
  requesting: 'Demande...',
  accessFolder: 'Ouvrir un dossier',
  appearanceTitle: 'Apparence',
  themeSystem: 'Système',
  themeLight: 'Clair',
  themeDark: 'Sombre',
  themeSystemNote: 'Le mode Système suit automatiquement le thème clair ou sombre de votre appareil.',
  termsAndPrivacy: 'Conditions et confidentialité',
  verifyEmailForSync: 'Vérifiez votre e-mail pour activer la synchronisation',
  legalTitle: 'Conditions et accord utilisateur',
  legalTermsTab: 'Conditions générales',
  legalPrivacyTab: 'Confidentialité',
  legalAgreePrefix: 'J’accepte les',
  legalAnd: 'et la',
  legalAgreeBtn: 'J’accepte',
  legalDeclineBtn: 'Refuser',
  termsRequiredError: 'Veuillez lire et accepter les Conditions et la Politique de confidentialité.',
  enterEmailPasswordError: 'Veuillez saisir votre e-mail et mot de passe.',
  enterEmailFirstError: 'Entrez d’abord votre adresse e-mail ci-dessus.',
  signedOutFreshMsg: 'Déconnecté. Vos données cloud restent protégées et le cache local a été effacé.',
  cloudSyncedMsg: 'Espace de travail synchronisé avec le cloud.',
  cloudRestoredMsg: 'Bon retour ! Vos paramètres et projets enregistrés ont été restaurés.',
  cloudSyncFailedMsg: 'Échec de la synchronisation cloud.',
  welcomeUserMsg: 'Bon retour,',
  posterAuthTitle: 'Connectez-vous pour créer des affiches',
  posterAuthSubtitle: 'Un compte est requis pour utiliser le générateur d’affiches IA et sauvegarder vos créations.',
  posterAuthBenefit1: 'Créez et modifiez des affiches avec l’IA dans votre langue',
  posterAuthBenefit2: 'Gardez chaque affiche et projet privé sur votre compte',
  posterAuthBenefit3: 'Restaurez vos designs sauvegardés à chaque reconnexion',
  posterAuthLoginBtn: 'Se connecter',
  posterAuthCreateBtn: 'Créer un compte',
  posterAuthBackBtn: 'Plus tard',
  aiSubtitle: 'Votre assistant intelligent pour documents, affiches et études',
  aiExportChat: 'Exporter le chat',
  aiAttachPdf: 'Joindre un PDF',
  aiUploadPhoto: 'Importer une photo',
  aiStepByStep: 'Maths et sciences étape par étape',
  aiCreateQuiz: 'Créer un quiz',
  aiExtractDetails: 'Extraire les points clés',
  aiNewConversation: 'Nouvelle conversation',
  aiEmptyTitle: 'Que souhaitez-vous faire ?',
  aiEmptySubtitle: 'Posez une question, créez des affiches ou analysez un PDF.',
  aiCardSummarize: 'Résumer le PDF',
  aiCardSummarizeSub: 'Points essentiels',
  aiCardSummarizeSubEmpty: 'Joignez un PDF pour commencer',
  aiCardExplain: 'Expliquer le document',
  aiCardExplainSub: 'Comprendre les sujets complexes',
  aiCardTranslate: 'Traduire le PDF',
  aiCardTranslateSub: 'Plusieurs langues',
  aiCardNotes: 'Créer des notes',
  aiCardNotesSub: 'Apprendre plus vite',
  aiChooseTargetLang: 'Choisir la langue cible',
  aiSuggestedTitle: 'Suggestions',
  aiSuggest1: 'Explique ce document en termes simples.',
  aiSuggest2: 'Résous un problème de maths, physique ou chimie étape par étape.',
  aiSuggest3: 'Trouve les informations les plus importantes.',
  aiSuggestPoster: 'Crée une affiche universitaire moderne en noir et or.',
  aiThinking: 'Réflexion...',
  aiDesigningPoster: 'Création de votre affiche...',
  aiEditingPoster: 'Application des modifications...',
  aiPlanningDesign: 'Planification du design...',
  aiRenderingPreview: 'Rendu de l’aperçu...',
  aiRegenerate: 'Régénérer',
  aiExportAsPdf: 'Exporter en PDF',
  aiEditInStudio: 'Modifier dans Studio',
  aiDownloadPng: 'Télécharger PNG',
  aiGeneralMode: 'IA Générale (sans PDF)',
  aiErrorGeneric: 'Impossible de joindre l’assistant IA.',
  aiPosterCreated: 'Affiche créée.',
  aiPosterUpdated: 'Affiche mise à jour.',
  aiPosterSentToChat: 'Affiche envoyée au chat.',
  aiTypeFirstPrompt: 'Tapez une question, joignez une image ou sélectionnez un PDF.',
  aiPosterDownloaded: 'Affiche PNG téléchargée.',
  aiCopiedMsg: 'Réponse copiée.',
  studioTitle: 'PDFLY Studio',
  studioSendToChat: 'Envoyer au chat',
  studioAiDesignTitle: 'Designer IA d’affiches',
  studioGeneratePoster: 'Générer l’affiche',
  studioApplyEdit: 'Appliquer',
  studioPromptPlaceholder: 'Décrivez votre affiche ou modification...',
  studioUndo: 'Annuler',
  studioRedo: 'Rétablir',
  studioExport: 'Exporter',
  studioLayers: 'Calques',
  studioText: 'Texte',
  studioElements: 'Éléments',
  studioBackground: 'Arrière-plan',
  studioTemplates: 'Modèles',
  studioPages: 'Pages',
  studioAuthBanner: 'Connexion requise pour créer et sauvegarder des affiches.',
  quickToolQr: 'Scanner QR',
  quickToolQrDesc: 'Scanner et créer',
  quickToolMerge: 'Fusionner PDF',
  quickToolMergeDesc: 'Combiner',
  quickToolSplit: 'Diviser PDF',
  quickToolSplitDesc: 'Extraire des pages',
  quickToolCompress: 'Compresser',
  quickToolCompressDesc: 'Réduire la taille',
  quickToolWord: 'PDF vers Word',
  quickToolWordDesc: 'Export .docx',
  quickToolProtect: 'Protéger PDF',
  quickToolProtectDesc: 'Verrou AES-256',
  quickToolScan: 'Scan & OCR',
  quickToolScanDesc: 'PDF indexable',
  freshGuestNotice: 'Session invité vierge — connectez-vous pour sauvegarder vos affiches.',
};

const PT_EXT: ExtendedStrings = {
  ...EN_EXT,
  close: 'Fechar',
  cancel: 'Cancelar',
  save: 'Salvar',
  delete: 'Excluir',
  view: 'Ver',
  download: 'Baixar',
  share: 'Compartilhar',
  copy: 'Copiar',
  copied: 'Copiado',
  loading: 'Carregando...',
  profileTitle: 'Perfil e configurações',
  guestMode: 'Convidado (Nova sessão)',
  guestSubtitle: 'Entre para salvar cartazes, ajustes e conversas',
  signInCreateAccount: 'Entrar / Criar conta',
  deviceStorageTitle: 'Armazenamento e acesso',
  appearanceTitle: 'Aparência',
  themeSystem: 'Sistema',
  themeLight: 'Claro',
  themeDark: 'Escuro',
  termsAndPrivacy: 'Termos e privacidade',
  legalTermsTab: 'Termos de uso',
  legalPrivacyTab: 'Privacidade',
  legalAgreePrefix: 'Concordo com os',
  legalAnd: 'e',
  legalAgreeBtn: 'Concordo',
  legalDeclineBtn: 'Recusar',
  posterAuthTitle: 'Entre para criar cartazes',
  posterAuthSubtitle: 'É necessário ter uma conta para usar o gerador de cartazes IA e salvar seus projetos.',
  posterAuthLoginBtn: 'Entrar',
  posterAuthCreateBtn: 'Criar conta',
  posterAuthBackBtn: 'Agora não',
  aiSubtitle: 'Seu assistente inteligente de documentos, cartazes e estudo',
  aiEmptyTitle: 'O que você gostaria de fazer?',
  aiThinking: 'Pensando...',
  aiDesigningPoster: 'Criando seu cartaz...',
  aiEditingPoster: 'Aplicando edições...',
  aiEditInStudio: 'Editar no Studio',
  aiDownloadPng: 'Baixar PNG',
  studioSendToChat: 'Enviar ao chat',
  studioGeneratePoster: 'Gerar cartaz',
  studioApplyEdit: 'Aplicar edição',
  signedOutFreshMsg: 'Você saiu. Seus dados na nuvem permanecem seguros e o cache local foi limpo.',
  freshGuestNotice: 'Nova sessão convidado — entre para salvar e restaurar seus cartazes.',
};

const DE_EXT: ExtendedStrings = {
  ...EN_EXT,
  close: 'Schließen',
  cancel: 'Abbrechen',
  save: 'Speichern',
  delete: 'Löschen',
  view: 'Ansehen',
  download: 'Herunterladen',
  share: 'Teilen',
  copy: 'Kopieren',
  copied: 'Kopiert',
  loading: 'Wird geladen...',
  profileTitle: 'Profil & Einstellungen',
  guestMode: 'Gast (Neue Sitzung)',
  guestSubtitle: 'Anmelden, um Poster, Einstellungen & Chats zu speichern',
  signInCreateAccount: 'Anmelden / Konto erstellen',
  deviceStorageTitle: 'Speicher & Zugriff',
  appearanceTitle: 'Darstellung',
  themeSystem: 'System',
  themeLight: 'Hell',
  themeDark: 'Dunkel',
  termsAndPrivacy: 'AGB & Datenschutz',
  legalTermsTab: 'Nutzungsbedingungen',
  legalPrivacyTab: 'Datenschutz',
  legalAgreePrefix: 'Ich akzeptiere die',
  legalAnd: 'und',
  legalAgreeBtn: 'Zustimmen',
  legalDeclineBtn: 'Ablehnen',
  posterAuthTitle: 'Zum Erstellen von Postern anmelden',
  posterAuthSubtitle: 'Für den KI-Poster-Generator und zum Speichern deiner Projekte ist ein Konto erforderlich.',
  posterAuthLoginBtn: 'Anmelden',
  posterAuthCreateBtn: 'Konto erstellen',
  posterAuthBackBtn: 'Später',
  aiSubtitle: 'Dein intelligenter Dokument-, Poster- & Lernassistent',
  aiEmptyTitle: 'Was möchtest du tun?',
  aiThinking: 'Denkt nach...',
  aiDesigningPoster: 'Poster wird entworfen...',
  aiEditingPoster: 'Änderungen werden angewendet...',
  aiEditInStudio: 'Im Studio bearbeiten',
  aiDownloadPng: 'PNG laden',
  studioSendToChat: 'An Chat senden',
  studioGeneratePoster: 'Poster erstellen',
  studioApplyEdit: 'Anwenden',
  signedOutFreshMsg: 'Abgemeldet. Cloud-Daten bleiben sicher, lokaler Cache wurde gelöscht.',
  freshGuestNotice: 'Neue Gast-Sitzung — anmelden, um Poster & Einstellungen zu sichern.',
};

const KO_EXT: ExtendedStrings = {
  ...EN_EXT,
  close: '닫기',
  cancel: '취소',
  save: '저장',
  delete: '삭제',
  view: '보기',
  download: '다운로드',
  share: '공유',
  copy: '복사',
  copied: '복사됨',
  loading: '불러오는 중...',
  profileTitle: '프로필 및 설정',
  guestMode: '게스트 (새 세션)',
  guestSubtitle: '포스터, 설정, 채팅을 저장하려면 로그인하세요',
  signInCreateAccount: '로그인 / 계정 만들기',
  appearanceTitle: '테마',
  themeSystem: '시스템',
  themeLight: '라이트',
  themeDark: '다크',
  termsAndPrivacy: '이용약관 및 개인정보 처리방침',
  legalTermsTab: '이용약관',
  legalPrivacyTab: '개인정보 처리방침',
  legalAgreeBtn: '동의함',
  legalDeclineBtn: '거절',
  posterAuthTitle: '포스터 제작을 위해 로그인',
  posterAuthSubtitle: 'AI 포스터 생성기와 프로젝트 저장을 사용하려면 계정이 필요합니다.',
  posterAuthLoginBtn: '로그인',
  posterAuthCreateBtn: '계정 만들기',
  posterAuthBackBtn: '나중에',
  aiThinking: '생각 중...',
  aiDesigningPoster: '포스터 디자인 중...',
  aiEditInStudio: '스튜디오에서 편집',
  aiDownloadPng: 'PNG 다운로드',
  studioSendToChat: '채팅으로 보내기',
  studioGeneratePoster: '포스터 생성',
  signedOutFreshMsg: '로그아웃되었습니다. 클라우드 데이터는 안전하며 로컬 캐시가 삭제되었습니다.',
};

const JA_EXT: ExtendedStrings = {
  ...EN_EXT,
  close: '閉じる',
  cancel: 'キャンセル',
  save: '保存',
  delete: '削除',
  view: '表示',
  download: 'ダウンロード',
  share: '共有',
  copy: 'コピー',
  copied: 'コピーしました',
  loading: '読み込み中...',
  profileTitle: 'プロフィールと設定',
  guestMode: 'ゲスト（新規セッション）',
  guestSubtitle: 'ポスターや設定・チャットを保存するにはサインインしてください',
  signInCreateAccount: 'サインイン / アカウント作成',
  appearanceTitle: '外観',
  themeSystem: 'システム',
  themeLight: 'ライト',
  themeDark: 'ダーク',
  termsAndPrivacy: '利用規約・プライバシーポリシー',
  legalTermsTab: '利用規約',
  legalPrivacyTab: 'プライバシー',
  legalAgreeBtn: '同意する',
  legalDeclineBtn: '拒否',
  posterAuthTitle: 'ポスター作成にはサインインが必要です',
  posterAuthSubtitle: 'AIポスター生成とプロジェクト保存にはアカウントが必要です。',
  posterAuthLoginBtn: 'サインイン',
  posterAuthCreateBtn: 'アカウント作成',
  posterAuthBackBtn: 'あとで',
  aiThinking: '考えています...',
  aiDesigningPoster: 'ポスターをデザイン中...',
  aiEditInStudio: 'Studioで編集',
  aiDownloadPng: 'PNG保存',
  studioSendToChat: 'チャットに送信',
  studioGeneratePoster: 'ポスター生成',
  signedOutFreshMsg: 'サインアウトしました。クラウドデータは保持され、ローカルキャッシュを消去しました。',
};

const ID_EXT: ExtendedStrings = {
  ...EN_EXT,
  close: 'Tutup',
  cancel: 'Batal',
  save: 'Simpan',
  delete: 'Hapus',
  view: 'Lihat',
  download: 'Unduh',
  share: 'Bagikan',
  copy: 'Salin',
  copied: 'Disalin',
  loading: 'Memuat...',
  profileTitle: 'Profil & Pengaturan',
  guestMode: 'Tamu (Sesi Baru)',
  guestSubtitle: 'Masuk untuk menyimpan poster, pengaturan & chat ke akun Anda',
  signInCreateAccount: 'Masuk / Buat Akun',
  appearanceTitle: 'Tampilan',
  themeSystem: 'Sistem',
  themeLight: 'Terang',
  themeDark: 'Gelap',
  termsAndPrivacy: 'Syarat & Privasi',
  legalTermsTab: 'Syarat & Ketentuan',
  legalPrivacyTab: 'Kebijakan Privasi',
  legalAgreeBtn: 'Setuju',
  legalDeclineBtn: 'Tolak',
  posterAuthTitle: 'Masuk untuk membuat poster',
  posterAuthSubtitle: 'Akun diperlukan untuk menggunakan Generator Poster AI dan menyimpan desain Anda.',
  posterAuthLoginBtn: 'Masuk',
  posterAuthCreateBtn: 'Buat Akun',
  posterAuthBackBtn: 'Nanti saja',
  aiThinking: 'Berpikir...',
  aiDesigningPoster: 'Merancang poster Anda...',
  aiEditInStudio: 'Edit di Studio',
  aiDownloadPng: 'Unduh PNG',
  studioSendToChat: 'Kirim ke Chat',
  studioGeneratePoster: 'Buat Poster',
  signedOutFreshMsg: 'Berhasil keluar. Data cloud tetap aman dan cache lokal telah dibersihkan.',
};

const EXT_MAP: Record<ResolvedLanguageCode, ExtendedStrings> = {
  en: EN_EXT,
  ar: AR_EXT,
  es: ES_EXT,
  pt: PT_EXT,
  fr: FR_EXT,
  ko: KO_EXT,
  ja: JA_EXT,
  id: ID_EXT,
  de: DE_EXT,
};

export function getExtendedStrings(resolved: ResolvedLanguageCode): ExtendedStrings {
  return EXT_MAP[resolved] || EN_EXT;
}

export function getLanguageLabelForAi(code: AppLanguageCode | ResolvedLanguageCode): string {
  const c = (code === 'system' ? 'en' : code) as ResolvedLanguageCode;
  return LANGUAGE_DISPLAY_NAMES[c] || 'English';
}
