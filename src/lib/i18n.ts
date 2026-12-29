export type AppLanguageCode =
  | 'system'
  | 'en'
  | 'ar'
  | 'es'
  | 'pt'
  | 'fr'
  | 'ko'
  | 'ja'
  | 'id'
  | 'de';

export type ResolvedLanguageCode = Exclude<AppLanguageCode, 'system'>;

export interface LanguageOption {
  code: AppLanguageCode;
  label: string;
  nativeLabel?: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'system', label: 'System language' },
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'ar', label: 'Arabic', nativeLabel: 'العربية' },
  { code: 'es', label: 'Spanish', nativeLabel: 'español' },
  { code: 'pt', label: 'Portuguese', nativeLabel: 'português' },
  { code: 'fr', label: 'French', nativeLabel: 'français' },
  { code: 'ko', label: 'Korean', nativeLabel: '한국어' },
  { code: 'ja', label: 'Japanese', nativeLabel: '日本語' },
  { code: 'id', label: 'Indonesian', nativeLabel: 'Indonesia' },
  { code: 'de', label: 'German', nativeLabel: 'Deutsch' },
];

export const LANG_STORAGE_KEY = 'pdfly-language';
export const ONBOARDING_LANG_DONE_KEY = 'pdfly-onboarding-lang-done';
export const ONBOARDING_WELCOME_DONE_KEY = 'pdfly-onboarding-welcome-done';

export interface TranslationStrings {
  languageTitle: string;
  next: string;
  back: string;
  welcomeTitle: string;
  welcomeSubtitle: string;
  continueWithGoogle: string;
  continueWithEmail: string;
  continueWithoutAccount: string;
  changeLanguage: string;
  signInTitle: string;
  createAccountTitle: string;
  fullNamePlaceholder: string;
  emailPlaceholder: string;
  passwordPlaceholder: string;
  signInButton: string;
  createAccountButton: string;
  needAccount: string;
  haveAccount: string;
  forgotPassword: string;
  resetSent: string;
  navHome: string;
  navTools: string;
  navScan: string;
  navAi: string;
  navAiShort: string;
  navFiles: string;
  quickSearch: string;
  lightMode: string;
  darkMode: string;
  languageLabel: string;
  signInCloudSync: string;
  cloudSyncActive: string;
  sync: string;
  signOut: string;
  account: string;
  loadingWorkspace: string;
}

const EN: TranslationStrings = {
  languageTitle: 'Language',
  next: 'Next',
  back: 'Back',
  welcomeTitle: 'Welcome to PDFLY',
  welcomeSubtitle:
    'Sign in or create an account to view, annotate, sign, and share PDFs — seamlessly across all your devices.',
  continueWithGoogle: 'Continue with Google',
  continueWithEmail: 'Continue with email',
  continueWithoutAccount: 'Continue without account',
  changeLanguage: 'Change language',
  signInTitle: 'Sign in with email',
  createAccountTitle: 'Create your account',
  fullNamePlaceholder: 'Full name',
  emailPlaceholder: 'Email address',
  passwordPlaceholder: 'Password',
  signInButton: 'Sign in',
  createAccountButton: 'Create account',
  needAccount: 'New to PDFLY? Create account',
  haveAccount: 'Already have an account? Sign in',
  forgotPassword: 'Forgot password?',
  resetSent: 'Password reset link sent to your email.',
  navHome: 'Home',
  navTools: 'Tools',
  navScan: 'Scan',
  navAi: 'AI Assistant',
  navAiShort: 'AI',
  navFiles: 'Files',
  quickSearch: 'Quick search',
  lightMode: 'Light mode',
  darkMode: 'Dark mode',
  languageLabel: 'Language',
  signInCloudSync: 'Sign in for cloud sync',
  cloudSyncActive: 'Cloud sync active',
  sync: 'Sync',
  signOut: 'Sign out',
  account: 'Account',
  loadingWorkspace: 'Loading PDFLY workspace...',
};

const TRANSLATIONS: Record<ResolvedLanguageCode, TranslationStrings> = {
  en: EN,
  ar: {
    ...EN,
    languageTitle: 'اللغة',
    next: 'التالي',
    back: 'رجوع',
    welcomeTitle: 'مرحباً بك في PDFLY',
    welcomeSubtitle:
      'سجّل الدخول أو أنشئ حساباً لعرض ملفات PDF والتعليق عليها وتوقيعها ومشاركتها بسهولة عبر جميع أجهزتك.',
    continueWithGoogle: 'المتابعة باستخدام Google',
    continueWithEmail: 'المتابعة بالبريد الإلكتروني',
    continueWithoutAccount: 'المتابعة بدون حساب',
    changeLanguage: 'تغيير اللغة',
    signInTitle: 'تسجيل الدخول بالبريد الإلكتروني',
    createAccountTitle: 'إنشاء حساب جديد',
    fullNamePlaceholder: 'الاسم الكامل',
    emailPlaceholder: 'البريد الإلكتروني',
    passwordPlaceholder: 'كلمة المرور',
    signInButton: 'تسجيل الدخول',
    createAccountButton: 'إنشاء حساب',
    needAccount: 'جديد في PDFLY؟ أنشئ حساباً',
    haveAccount: 'لديك حساب بالفعل؟ سجّل الدخول',
    forgotPassword: 'نسيت كلمة المرور؟',
    resetSent: 'تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك.',
    navHome: 'الرئيسية',
    navTools: 'الأدوات',
    navScan: 'مسح ضوئي',
    navAi: 'المساعد الذكي',
    navAiShort: 'ذكي',
    navFiles: 'الملفات',
    quickSearch: 'بحث سريع',
    lightMode: 'الوضع الفاتح',
    darkMode: 'الوضع الداكن',
    languageLabel: 'اللغة',
    signInCloudSync: 'تسجيل الدخول للمزامنة السحابية',
    cloudSyncActive: 'المزامنة السحابية نشطة',
    sync: 'مزامنة',
    signOut: 'تسجيل الخروج',
    account: 'الحساب',
    loadingWorkspace: 'جاري تحميل مساحة عمل PDFLY...',
  },
  es: {
    ...EN,
    languageTitle: 'Idioma',
    next: 'Siguiente',
    back: 'Atrás',
    welcomeTitle: 'Te damos la bienvenida a PDFLY',
    welcomeSubtitle:
      'Inicia sesión o crea una cuenta para ver, anotar, firmar y compartir archivos PDF en todos tus dispositivos.',
    continueWithGoogle: 'Continuar con Google',
    continueWithEmail: 'Continuar con correo electrónico',
    continueWithoutAccount: 'Continuar sin cuenta',
    changeLanguage: 'Cambiar idioma',
    signInTitle: 'Iniciar sesión con correo',
    createAccountTitle: 'Crea tu cuenta',
    fullNamePlaceholder: 'Nombre completo',
    emailPlaceholder: 'Correo electrónico',
    passwordPlaceholder: 'Contraseña',
    signInButton: 'Iniciar sesión',
    createAccountButton: 'Crear cuenta',
    needAccount: '¿Nuevo en PDFLY? Crear cuenta',
    haveAccount: '¿Ya tienes cuenta? Inicia sesión',
    forgotPassword: '¿Olvidaste tu contraseña?',
    resetSent: 'Enlace de restablecimiento enviado a tu correo.',
    navHome: 'Inicio',
    navTools: 'Herramientas',
    navScan: 'Escanear',
    navAi: 'Asistente IA',
    navAiShort: 'IA',
    navFiles: 'Archivos',
    quickSearch: 'Búsqueda rápida',
    lightMode: 'Modo claro',
    darkMode: 'Modo oscuro',
    languageLabel: 'Idioma',
    signInCloudSync: 'Inicia sesión para sincronizar',
    cloudSyncActive: 'Sincronización activa',
    sync: 'Sincronizar',
    signOut: 'Cerrar sesión',
    account: 'Cuenta',
    loadingWorkspace: 'Cargando PDFLY...',
  },
  pt: {
    ...EN,
    languageTitle: 'Idioma',
    next: 'Avançar',
    back: 'Voltar',
    welcomeTitle: 'Bem-vindo ao PDFLY',
    welcomeSubtitle:
      'Entre ou crie uma conta para visualizar, anotar, assinar e compartilhar PDFs em todos os seus dispositivos.',
    continueWithGoogle: 'Continuar com o Google',
    continueWithEmail: 'Continuar com e-mail',
    continueWithoutAccount: 'Continuar sem conta',
    changeLanguage: 'Alterar idioma',
    signInTitle: 'Entrar com e-mail',
    createAccountTitle: 'Crie sua conta',
    fullNamePlaceholder: 'Nome completo',
    emailPlaceholder: 'Endereço de e-mail',
    passwordPlaceholder: 'Senha',
    signInButton: 'Entrar',
    createAccountButton: 'Criar conta',
    needAccount: 'Novo no PDFLY? Criar conta',
    haveAccount: 'Já tem uma conta? Entrar',
    forgotPassword: 'Esqueceu a senha?',
    resetSent: 'Link de redefinição enviado para seu e-mail.',
    navHome: 'Início',
    navTools: 'Ferramentas',
    navScan: 'Digitalizar',
    navAi: 'Assistente IA',
    navAiShort: 'IA',
    navFiles: 'Arquivos',
    quickSearch: 'Busca rápida',
    lightMode: 'Modo claro',
    darkMode: 'Modo escuro',
    languageLabel: 'Idioma',
    signInCloudSync: 'Entrar para sincronizar',
    cloudSyncActive: 'Sincronização ativa',
    sync: 'Sincronizar',
    signOut: 'Sair',
    account: 'Conta',
    loadingWorkspace: 'Carregando PDFLY...',
  },
  fr: {
    ...EN,
    languageTitle: 'Langue',
    next: 'Suivant',
    back: 'Retour',
    welcomeTitle: 'Bienvenue sur PDFLY',
    welcomeSubtitle:
      'Connectez-vous ou créez un compte pour consulter, annoter, signer et partager vos PDF sur tous vos appareils.',
    continueWithGoogle: 'Continuer avec Google',
    continueWithEmail: 'Continuer avec un e-mail',
    continueWithoutAccount: 'Continuer sans compte',
    changeLanguage: 'Changer de langue',
    signInTitle: 'Connexion par e-mail',
    createAccountTitle: 'Créer votre compte',
    fullNamePlaceholder: 'Nom complet',
    emailPlaceholder: 'Adresse e-mail',
    passwordPlaceholder: 'Mot de passe',
    signInButton: 'Se connecter',
    createAccountButton: 'Créer un compte',
    needAccount: 'Nouveau sur PDFLY ? Créer un compte',
    haveAccount: 'Déjà inscrit ? Se connecter',
    forgotPassword: 'Mot de passe oublié ?',
    resetSent: 'Lien de réinitialisation envoyé par e-mail.',
    navHome: 'Accueil',
    navTools: 'Outils',
    navScan: 'Scanner',
    navAi: 'Assistant IA',
    navAiShort: 'IA',
    navFiles: 'Fichiers',
    quickSearch: 'Recherche rapide',
    lightMode: 'Mode clair',
    darkMode: 'Mode sombre',
    languageLabel: 'Langue',
    signInCloudSync: 'Connexion pour synchroniser',
    cloudSyncActive: 'Synchronisation active',
    sync: 'Synchroniser',
    signOut: 'Déconnexion',
    account: 'Compte',
    loadingWorkspace: 'Chargement de PDFLY...',
  },
  ko: {
    ...EN,
    languageTitle: '언어',
    next: '다음',
    back: '뒤로',
    welcomeTitle: 'PDFLY에 오신 것을 환영합니다',
    welcomeSubtitle:
      '로그인하거나 계정을 만들어 모든 기기에서 PDF를 보고, 주석을 달고, 서명하고, 공유하세요.',
    continueWithGoogle: 'Google로 계속하기',
    continueWithEmail: '이메일로 계속하기',
    continueWithoutAccount: '계정 없이 계속하기',
    changeLanguage: '언어 변경',
    signInTitle: '이메일로 로그인',
    createAccountTitle: '계정 만들기',
    fullNamePlaceholder: '이름',
    emailPlaceholder: '이메일 주소',
    passwordPlaceholder: '비밀번호',
    signInButton: '로그인',
    createAccountButton: '계정 만들기',
    needAccount: '처음이신가요? 계정 만들기',
    haveAccount: '이미 계정이 있나요? 로그인',
    forgotPassword: '비밀번호를 잊으셨나요?',
    resetSent: '비밀번호 재설정 링크가 이메일로 전송되었습니다.',
    navHome: '홈',
    navTools: '도구',
    navScan: '스캔',
    navAi: 'AI 어시스턴트',
    navAiShort: 'AI',
    navFiles: '파일',
    quickSearch: '빠른 검색',
    lightMode: '라이트 모드',
    darkMode: '다크 모드',
    languageLabel: '언어',
    signInCloudSync: '클라우드 동기화 로그인',
    cloudSyncActive: '클라우드 동기화 켜짐',
    sync: '동기화',
    signOut: '로그아웃',
    account: '계정',
    loadingWorkspace: 'PDFLY 불러오는 중...',
  },
  ja: {
    ...EN,
    languageTitle: '言語',
    next: '次へ',
    back: '戻る',
    welcomeTitle: 'PDFLY へようこそ',
    welcomeSubtitle:
      'サインインまたはアカウントを作成して、すべてのデバイスで PDF の閲覧・注釈・署名・共有をスムーズに。',
    continueWithGoogle: 'Google で続行',
    continueWithEmail: 'メールアドレスで続行',
    continueWithoutAccount: 'アカウントなしで続行',
    changeLanguage: '言語を変更',
    signInTitle: 'メールでサインイン',
    createAccountTitle: 'アカウントを作成',
    fullNamePlaceholder: '氏名',
    emailPlaceholder: 'メールアドレス',
    passwordPlaceholder: 'パスワード',
    signInButton: 'サインイン',
    createAccountButton: 'アカウント作成',
    needAccount: 'はじめての方はこちら（作成）',
    haveAccount: 'すでにアカウントをお持ちですか？',
    forgotPassword: 'パスワードをお忘れですか？',
    resetSent: '再設定リンクをメールに送信しました。',
    navHome: 'ホーム',
    navTools: 'ツール',
    navScan: 'スキャン',
    navAi: 'AI アシスタント',
    navAiShort: 'AI',
    navFiles: 'ファイル',
    quickSearch: 'クイック検索',
    lightMode: 'ライトモード',
    darkMode: 'ダークモード',
    languageLabel: '言語',
    signInCloudSync: '同期するにはサインイン',
    cloudSyncActive: 'クラウド同期中',
    sync: '同期',
    signOut: 'サインアウト',
    account: 'アカウント',
    loadingWorkspace: 'PDFLY を読み込み中...',
  },
  id: {
    ...EN,
    languageTitle: 'Bahasa',
    next: 'Berikutnya',
    back: 'Kembali',
    welcomeTitle: 'Selamat datang di PDFLY',
    welcomeSubtitle:
      'Masuk atau buat akun untuk melihat, memberi anotasi, menandatangani, dan berbagi PDF di semua perangkat Anda.',
    continueWithGoogle: 'Lanjutkan dengan Google',
    continueWithEmail: 'Lanjutkan dengan email',
    continueWithoutAccount: 'Lanjutkan tanpa akun',
    changeLanguage: 'Ganti bahasa',
    signInTitle: 'Masuk dengan email',
    createAccountTitle: 'Buat akun Anda',
    fullNamePlaceholder: 'Nama lengkap',
    emailPlaceholder: 'Alamat email',
    passwordPlaceholder: 'Kata sandi',
    signInButton: 'Masuk',
    createAccountButton: 'Buat akun',
    needAccount: 'Baru di PDFLY? Buat akun',
    haveAccount: 'Sudah punya akun? Masuk',
    forgotPassword: 'Lupa kata sandi?',
    resetSent: 'Tautan reset kata sandi telah dikirim ke email Anda.',
    navHome: 'Beranda',
    navTools: 'Alat',
    navScan: 'Pindai',
    navAi: 'Asisten AI',
    navAiShort: 'AI',
    navFiles: 'File',
    quickSearch: 'Pencarian cepat',
    lightMode: 'Mode terang',
    darkMode: 'Mode gelap',
    languageLabel: 'Bahasa',
    signInCloudSync: 'Masuk untuk sinkronisasi cloud',
    cloudSyncActive: 'Sinkronisasi aktif',
    sync: 'Sinkronkan',
    signOut: 'Keluar',
    account: 'Akun',
    loadingWorkspace: 'Memuat PDFLY...',
  },
  de: {
    ...EN,
    languageTitle: 'Sprache',
    next: 'Weiter',
    back: 'Zurück',
    welcomeTitle: 'Willkommen bei PDFLY',
    welcomeSubtitle:
      'Melden Sie sich an oder erstellen Sie ein Konto, um PDFs auf all Ihren Geräten anzusehen, zu kommentieren, zu signieren und zu teilen.',
    continueWithGoogle: 'Mit Google fortfahren',
    continueWithEmail: 'Mit E-Mail fortfahren',
    continueWithoutAccount: 'Ohne Konto fortfahren',
    changeLanguage: 'Sprache ändern',
    signInTitle: 'Mit E-Mail anmelden',
    createAccountTitle: 'Konto erstellen',
    fullNamePlaceholder: 'Vollständiger Name',
    emailPlaceholder: 'E-Mail-Adresse',
    passwordPlaceholder: 'Passwort',
    signInButton: 'Anmelden',
    createAccountButton: 'Konto erstellen',
    needAccount: 'Neu bei PDFLY? Konto erstellen',
    haveAccount: 'Bereits registriert? Anmelden',
    forgotPassword: 'Passwort vergessen?',
    resetSent: 'Link zum Zurücksetzen wurde per E-Mail gesendet.',
    navHome: 'Start',
    navTools: 'Werkzeuge',
    navScan: 'Scannen',
    navAi: 'KI-Assistent',
    navAiShort: 'KI',
    navFiles: 'Dateien',
    quickSearch: 'Schnellsuche',
    lightMode: 'Heller Modus',
    darkMode: 'Dunkler Modus',
    languageLabel: 'Sprache',
    signInCloudSync: 'Für Cloud-Sync anmelden',
    cloudSyncActive: 'Cloud-Sync aktiv',
    sync: 'Sync',
    signOut: 'Abmelden',
    account: 'Konto',
    loadingWorkspace: 'PDFLY wird geladen...',
  },
};

export function resolveLanguageCode(selected: AppLanguageCode): ResolvedLanguageCode {
  if (selected !== 'system') return selected;
  if (typeof navigator !== 'undefined') {
    const raw = (navigator.language || 'en').toLowerCase();
    const base = raw.split('-')[0];
    if (
      base === 'ar' ||
      base === 'es' ||
      base === 'pt' ||
      base === 'fr' ||
      base === 'ko' ||
      base === 'ja' ||
      base === 'id' ||
      base === 'de'
    ) {
      return base;
    }
  }
  return 'en';
}

export function getSavedLanguage(): AppLanguageCode {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved && LANGUAGE_OPTIONS.some((o) => o.code === saved)) {
      return saved as AppLanguageCode;
    }
  } catch {
    // ignore storage errors
  }
  return 'system';
}

export function saveLanguagePreference(code: AppLanguageCode): void {
  try {
    localStorage.setItem(LANG_STORAGE_KEY, code);
  } catch {
    // ignore storage errors
  }
  applyDocumentLanguage(code);
}

export function applyDocumentLanguage(code: AppLanguageCode): void {
  if (typeof document === 'undefined') return;
  const resolved = resolveLanguageCode(code);
  document.documentElement.lang = resolved;
  document.documentElement.dir = resolved === 'ar' ? 'rtl' : 'ltr';
}

export function getTranslations(selected: AppLanguageCode): TranslationStrings {
  const resolved = resolveLanguageCode(selected);
  return TRANSLATIONS[resolved] || EN;
}
