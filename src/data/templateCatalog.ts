export type TemplateCategory = 'flyer' | 'resume' | 'instagram' | 'card' | 'academic';

export type TemplateLayout =
  | 'match-flyer'
  | 'research-poster'
  | 'modern-resume'
  | 'sidebar-resume'
  | 'minimal-resume'
  | 'split-poster'
  | 'editorial-poster'
  | 'bold-poster'
  | 'frame-card'
  | 'minimal-card'
  | 'center-social'
  | 'quote-social'
  | 'promo-flyer';

export type TemplatePattern = 'circles' | 'diagonals' | 'dots' | 'grid' | 'stripes' | 'none';

export interface TemplateStyle {
  bgStart: string;
  bgEnd: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  isDark: boolean;
  pattern: TemplatePattern;
  badge?: string;
}

export interface StudioTemplateDef {
  id: string;
  name: string;
  category: TemplateCategory;
  layout: TemplateLayout;
  width: number;
  height: number;
  defaultAccent: string;
  style: TemplateStyle;
  fields: Array<{ key: string; label: string; defaultValue: string; multiline?: boolean }>;
}

interface PresetSeed {
  id: string;
  name: string;
  layout: TemplateLayout;
  bgStart: string;
  bgEnd: string;
  accent: string;
  text?: string;
  muted?: string;
  surface?: string;
  isDark?: boolean;
  pattern?: TemplatePattern;
  badge?: string;
  kicker?: string;
  headline?: string;
  body?: string;
  footer?: string;
  contact?: string;
}

function makeFlyer(p: PresetSeed): StudioTemplateDef {
  const isDark = p.isDark ?? true;
  return {
    id: p.id,
    name: p.name,
    category: 'flyer',
    layout: p.layout,
    width: 1080,
    height: 1350,
    defaultAccent: p.accent,
    style: {
      bgStart: p.bgStart,
      bgEnd: p.bgEnd,
      surface: p.surface || (isDark ? 'rgba(255,255,255,0.08)' : '#FFFFFF'),
      text: p.text || (isDark ? '#FFFFFF' : '#111827'),
      muted: p.muted || (isDark ? '#CBD5E1' : '#4B5563'),
      accent: p.accent,
      isDark,
      pattern: p.pattern || 'circles',
      badge: p.badge,
    },
    fields:
      p.layout === 'match-flyer'
        ? [
            { key: 'kicker', label: 'Top Header', defaultValue: p.kicker || 'FOOTBALL TOURNAMENT' },
            { key: 'headline', label: 'Main Headline', defaultValue: p.headline || 'MATCH DAY' },
            { key: 'matchup', label: 'Subheadline / Teams', defaultValue: p.body || 'TEAM WARRIORS VS EMPEROR' },
            { key: 'date', label: 'Date & Time', defaultValue: p.footer || 'SATURDAY · 4:00 PM' },
            { key: 'venue', label: 'Venue / Contact', defaultValue: p.contact || 'City Arena · Entry Free' },
          ]
        : [
            { key: 'kicker', label: 'Category / Badge', defaultValue: p.kicker || 'SPECIAL EVENT' },
            { key: 'headline', label: 'Main Headline', defaultValue: p.headline || p.name, multiline: true },
            { key: 'body', label: 'Event Details', defaultValue: p.body || 'Join us for an unforgettable experience with live guests, highlights, and exclusive offers.', multiline: true },
            { key: 'date', label: 'Date & Time', defaultValue: p.footer || 'FRI 18 MAY · 6:00 PM' },
            { key: 'contact', label: 'Venue / Contact', defaultValue: p.contact || 'www.example.com · City Hall' },
          ],
  };
}

function makeResume(p: PresetSeed): StudioTemplateDef {
  return {
    id: p.id,
    name: p.name,
    category: 'resume',
    layout: p.layout,
    width: 1080,
    height: 1528,
    defaultAccent: p.accent,
    style: {
      bgStart: p.bgStart,
      bgEnd: p.bgEnd,
      surface: p.surface || '#FFFFFF',
      text: p.text || '#111827',
      muted: p.muted || '#4B5563',
      accent: p.accent,
      isDark: false,
      pattern: p.pattern || 'none',
      badge: p.badge,
    },
    fields: [
      { key: 'name', label: 'Full Name', defaultValue: p.headline || 'Jordan Taylor' },
      { key: 'role', label: 'Job Title', defaultValue: p.kicker || 'Product Designer' },
      { key: 'contact', label: 'Contact Info', defaultValue: p.contact || 'hello@example.com · +1 555 010 2026 · New York' },
      { key: 'summary', label: 'Summary', defaultValue: p.body || 'Detail-focused professional with 5+ years delivering measurable impact across strategy, design, and execution.', multiline: true },
      { key: 'experience', label: 'Experience', defaultValue: 'Senior Lead — Northstar Studio (2023–Present)\n• Increased delivery speed and quality by 32%\n• Led cross-functional team of 8 specialists\n\nSpecialist — Brightline Media (2020–2023)\n• Shipped 14 major campaigns on time & budget', multiline: true },
      { key: 'education', label: 'Education', defaultValue: 'B.Sc. — State University (2016–2020)' },
      { key: 'skills', label: 'Skills', defaultValue: p.footer || 'Leadership · Strategy · Communication · Design · Analytics' },
    ],
  };
}

function makeInstagram(p: PresetSeed): StudioTemplateDef {
  const isDark = p.isDark ?? true;
  return {
    id: p.id,
    name: p.name,
    category: 'instagram',
    layout: p.layout,
    width: 1080,
    height: 1080,
    defaultAccent: p.accent,
    style: {
      bgStart: p.bgStart,
      bgEnd: p.bgEnd,
      surface: p.surface || (isDark ? 'rgba(255,255,255,0.08)' : '#FFFFFF'),
      text: p.text || (isDark ? '#FFFFFF' : '#111827'),
      muted: p.muted || (isDark ? '#CBD5E1' : '#4B5563'),
      accent: p.accent,
      isDark,
      pattern: p.pattern || 'circles',
      badge: p.badge,
    },
    fields: [
      { key: 'kicker', label: 'Top Label', defaultValue: p.kicker || 'ANNOUNCEMENT' },
      { key: 'headline', label: 'Headline', defaultValue: p.headline || p.name, multiline: true },
      { key: 'body', label: 'Caption Text', defaultValue: p.body || 'Create scroll-stopping posts, quotes, and product drops in seconds.', multiline: true },
      { key: 'cta', label: 'Call to Action', defaultValue: p.footer || 'SWIPE TO LEARN MORE' },
    ],
  };
}

function makeCard(p: PresetSeed): StudioTemplateDef {
  const isDark = p.isDark ?? false;
  return {
    id: p.id,
    name: p.name,
    category: 'card',
    layout: p.layout,
    width: 1080,
    height: 1350,
    defaultAccent: p.accent,
    style: {
      bgStart: p.bgStart,
      bgEnd: p.bgEnd,
      surface: p.surface || (isDark ? 'rgba(255,255,255,0.08)' : '#FFFFFF'),
      text: p.text || (isDark ? '#FFFFFF' : '#111827'),
      muted: p.muted || (isDark ? '#E2E8F0' : '#4B5563'),
      accent: p.accent,
      isDark,
      pattern: p.pattern || 'dots',
      badge: p.badge,
    },
    fields: [
      { key: 'kicker', label: 'Occasion', defaultValue: p.kicker || 'WARM WISHES' },
      { key: 'headline', label: 'Greeting', defaultValue: p.headline || 'Wishing You Joy & Success', multiline: true },
      { key: 'message', label: 'Message', defaultValue: p.body || 'May this special day bring peace, happiness, and wonderful memories to you and your loved ones.', multiline: true },
      { key: 'from', label: 'From', defaultValue: p.footer || 'With love, Your Name' },
    ],
  };
}

function makePoster(p: PresetSeed): StudioTemplateDef {
  const isDark = p.isDark ?? true;
  if (p.layout === 'research-poster') {
    return {
      id: p.id,
      name: p.name,
      category: 'academic',
      layout: 'research-poster',
      width: 1080,
      height: 1400,
      defaultAccent: p.accent,
      style: {
        bgStart: p.bgStart,
        bgEnd: p.bgEnd,
        surface: '#FFFFFF',
        text: '#FFFFFF',
        muted: 'rgba(255,255,255,0.9)',
        accent: p.accent,
        isDark: true,
        pattern: p.pattern || 'none',
        badge: p.badge,
      },
      fields: [
        { key: 'title', label: 'Project Title', defaultValue: p.headline || p.name },
        { key: 'subtitle', label: 'Subtitle', defaultValue: p.kicker || 'Research Project' },
        { key: 'background', label: 'Background Research', defaultValue: 'Summarize key facts, prior studies, and context for your investigation.', multiline: true },
        { key: 'purpose', label: 'Purpose', defaultValue: 'State clearly what question this project answers.', multiline: true },
        { key: 'hypothesis', label: 'Hypothesis', defaultValue: 'Write your testable prediction here.', multiline: true },
        { key: 'result', label: 'Result', defaultValue: 'Key findings, measurements, and observations.', multiline: true },
        { key: 'conclusion', label: 'Conclusion', defaultValue: 'Explain whether your results supported the hypothesis.', multiline: true },
      ],
    };
  }
  return {
    id: p.id,
    name: p.name,
    category: 'academic',
    layout: p.layout,
    width: 1080,
    height: 1440,
    defaultAccent: p.accent,
    style: {
      bgStart: p.bgStart,
      bgEnd: p.bgEnd,
      surface: p.surface || (isDark ? 'rgba(255,255,255,0.08)' : '#FFFFFF'),
      text: p.text || (isDark ? '#FFFFFF' : '#111827'),
      muted: p.muted || (isDark ? '#CBD5E1' : '#4B5563'),
      accent: p.accent,
      isDark,
      pattern: p.pattern || 'diagonals',
      badge: p.badge,
    },
    fields: [
      { key: 'kicker', label: 'Tag / Subtitle', defaultValue: p.kicker || 'FEATURED POSTER' },
      { key: 'headline', label: 'Main Title', defaultValue: p.headline || p.name, multiline: true },
      { key: 'body', label: 'Description', defaultValue: p.body || 'High-impact print-ready poster built for events, exhibitions, classrooms, and studios.', multiline: true },
      { key: 'date', label: 'Date / Edition', defaultValue: p.footer || '2026 EDITION' },
      { key: 'contact', label: 'Location / Credits', defaultValue: p.contact || 'Main Hall · Presented by Studio' },
    ],
  };
}

// 20 FLYERS
const FLYER_TEMPLATES: StudioTemplateDef[] = [
  makeFlyer({ id: 'match-flyer', name: 'Football Match Day', layout: 'match-flyer', bgStart: '#F3F4F6', bgEnd: '#E5E7EB', accent: '#16A34A', isDark: false, pattern: 'diagonals', kicker: 'FOOTBALL TOURNAMENT', headline: 'MATCH DAY', body: 'TEAM WARRIORS VS EMPEROR', footer: 'SATURDAY · 4:00 PM', contact: 'City Arena · Entry Free' }),
  makeFlyer({ id: 'business-flyer', name: 'Business Workshop', layout: 'promo-flyer', bgStart: '#0F172A', bgEnd: '#1E293B', accent: '#2563EB', pattern: 'circles', kicker: 'SPECIAL OFFER', headline: 'Grand Opening Workshop', body: 'Hands-on sessions, live Q&A, and exclusive starter kits for guests.', footer: 'FRI 18 MAY · 2:00 PM' }),
  makeFlyer({ id: 'concert-night', name: 'Live Concert Night', layout: 'bold-poster', bgStart: '#09090B', bgEnd: '#3B0764', accent: '#D946EF', pattern: 'diagonals', kicker: 'LIVE MUSIC', headline: 'NEON NIGHTS TOUR', body: 'Three headline acts, full light show, and late-night DJ set.', footer: 'SAT 22 AUG · 8:00 PM', contact: 'Skyline Hall · Tickets Online' }),
  makeFlyer({ id: 'food-festival', name: 'Street Food Festival', layout: 'split-poster', bgStart: '#FFF7ED', bgEnd: '#FFEDD5', accent: '#EA580C', isDark: false, pattern: 'dots', kicker: 'TASTE & ENJOY', headline: 'Street Food Fiesta', body: '40+ local chefs, live acoustic music, desserts, and family games.', footer: 'SUN 14 JUL · 12 PM – 9 PM' }),
  makeFlyer({ id: 'gym-bootcamp', name: 'Fitness Bootcamp', layout: 'bold-poster', bgStart: '#111827', bgEnd: '#1F2937', accent: '#EF4444', pattern: 'stripes', kicker: 'GET STRONGER', headline: '30-DAY BOOTCAMP', body: 'Strength training, HIIT cardio, and personalized meal coaching.', footer: 'MON – FRI · 6:00 AM' }),
  makeFlyer({ id: 'church-sunday', name: 'Sunday Worship Service', layout: 'editorial-poster', bgStart: '#1E1B4B', bgEnd: '#312E81', accent: '#F59E0B', pattern: 'circles', kicker: 'YOU ARE INVITED', headline: 'Sunday Worship Celebration', body: 'A welcoming morning of praise, inspiring teaching, and fellowship.', footer: 'SUNDAY · 9:00 AM & 11:00 AM' }),
  makeFlyer({ id: 'flash-sale', name: 'Weekend Flash Sale', layout: 'bold-poster', bgStart: '#DC2626', bgEnd: '#991B1B', accent: '#FACC15', pattern: 'diagonals', kicker: 'LIMITED TIME', headline: 'UP TO 50% OFF', body: 'Fresh arrivals and bestselling essentials discounted all weekend.', footer: 'SHOP THIS WEEKEND' }),
  makeFlyer({ id: 'tech-meetup', name: 'Tech & Startup Meetup', layout: 'split-poster', bgStart: '#020617', bgEnd: '#0F172A', accent: '#06B6D4', pattern: 'grid', kicker: 'BUILDERS NIGHT', headline: 'AI & Product Meetup', body: 'Lightning talks, founder demos, and networking over coffee.', footer: 'THU 25 SEP · 6:30 PM' }),
  makeFlyer({ id: 'real-estate-open', name: 'Open House Listing', layout: 'editorial-poster', bgStart: '#F8FAFC', bgEnd: '#E2E8F0', accent: '#0F766E', isDark: false, pattern: 'none', kicker: 'OPEN HOUSE', headline: 'Modern 4-Bed Residence', body: 'Sunlit open floor plan, private garden terrace, and smart kitchen.', footer: 'SUN 1:00 PM – 4:00 PM', contact: '42 Maple Ave · Private Tours' }),
  makeFlyer({ id: 'salon-promo', name: 'Beauty & Spa Special', layout: 'editorial-poster', bgStart: '#FDF2F8', bgEnd: '#FCE7F3', accent: '#DB2777', isDark: false, pattern: 'circles', kicker: 'GLOW UP', headline: 'Luxury Spa Retreat', body: 'Book any facial & massage combo and enjoy 20% off your visit.', footer: 'BOOK TODAY' }),
  makeFlyer({ id: 'basketball-cup', name: 'Basketball Finals', layout: 'match-flyer', bgStart: '#18181B', bgEnd: '#27272A', accent: '#F97316', isDark: true, pattern: 'stripes', kicker: 'CHAMPIONSHIP SERIES', headline: 'TIP OFF', body: 'METRO HAWKS VS COASTAL KINGS', footer: 'FRIDAY · 7:30 PM', contact: 'Arena Court A' }),
  makeFlyer({ id: 'job-fair', name: 'Career & Hiring Fair', layout: 'split-poster', bgStart: '#EFF6FF', bgEnd: '#DBEAFE', accent: '#1D4ED8', isDark: false, pattern: 'dots', kicker: 'WE ARE HIRING', headline: 'Annual Career Fair', body: 'Meet 35+ top employers for tech, finance, health, and media roles.', footer: 'WED 10 OCT · 10:00 AM' }),
  makeFlyer({ id: 'charity-run', name: 'Community 5K Run', layout: 'bold-poster', bgStart: '#ECFDF5', bgEnd: '#D1FAE5', accent: '#059669', isDark: false, pattern: 'circles', kicker: 'RUN FOR GOOD', headline: 'City Charity 5K', body: 'All proceeds fund youth scholarships and local library books.', footer: 'SAT 02 NOV · 7:30 AM' }),
  makeFlyer({ id: 'movie-night', name: 'Outdoor Cinema Night', layout: 'promo-flyer', bgStart: '#0C0A09', bgEnd: '#1C1917', accent: '#EAB308', pattern: 'dots', kicker: 'UNDER THE STARS', headline: 'Rooftop Movie Night', body: 'Classic screenings, fresh popcorn, cozy blankets, and skyline views.', footer: 'FRI · DOORS 7:00 PM' }),
  makeFlyer({ id: 'coffee-launch', name: 'Artisan Cafe Launch', layout: 'editorial-poster', bgStart: '#292524', bgEnd: '#44403C', accent: '#F59E0B', pattern: 'none', kicker: 'NOW BREWING', headline: 'Roastery Grand Opening', body: 'Complimentary espresso tasting for the first 100 guests.', footer: 'SAT · 8:00 AM – 6:00 PM' }),
  makeFlyer({ id: 'tutoring-classes', name: 'Exam Prep Tutoring', layout: 'split-poster', bgStart: '#FFFFFF', bgEnd: '#F1F5F9', accent: '#4F46E5', isDark: false, pattern: 'grid', kicker: 'BOOST SCORES', headline: 'Math & Science Academy', body: 'Small group lessons, past paper drills, and 1-on-1 feedback.', footer: 'ENROLL FOR FALL TERM' }),
  makeFlyer({ id: 'art-exhibit', name: 'Gallery Exhibition', layout: 'editorial-poster', bgStart: '#FAFAF9', bgEnd: '#E7E5E4', accent: '#B91C1C', isDark: false, pattern: 'stripes', kicker: 'CONTEMPORARY ART', headline: 'Forms & Light Showcase', body: 'Sculpture, photography, and mixed-media works by 18 artists.', footer: 'OPEN DAILY · 10 AM – 6 PM' }),
  makeFlyer({ id: 'fashion-pop', name: 'Fashion Pop-Up Shop', layout: 'bold-poster', bgStart: '#171717', bgEnd: '#262626', accent: '#F43F5E', pattern: 'diagonals', kicker: 'EXCLUSIVE DROP', headline: 'Autumn Pop-Up Store', body: 'Limited capsule pieces, custom tailoring, and live styling.', footer: 'OCT 12–14 · SOHO' }),
  makeFlyer({ id: 'kids-camp', name: 'Summer Kids Camp', layout: 'promo-flyer', bgStart: '#FEFCE8', bgEnd: '#FEF08A', accent: '#0284C7', isDark: false, pattern: 'circles', kicker: 'AGES 6 – 12', headline: 'Creative Summer Camp', body: 'Robotics, painting, soccer, storytelling, and outdoor adventures.', footer: 'REGISTER EARLY & SAVE' }),
  makeFlyer({ id: 'car-wash', name: 'Express Auto Detailing', layout: 'bold-poster', bgStart: '#0B132B', bgEnd: '#1C2541', accent: '#38BDF8', pattern: 'stripes', kicker: 'SHINE LIKE NEW', headline: 'Full Car Detail Special', body: 'Interior steam clean, ceramic wax coat, and wheel restoration.', footer: 'ONLY $49 THIS WEEK' }),
];

// 20 RESUMES
const RESUME_TEMPLATES: StudioTemplateDef[] = [
  makeResume({ id: 'modern-resume', name: 'Modern Executive', layout: 'modern-resume', bgStart: '#FFFFFF', bgEnd: '#FFFFFF', accent: '#DC2626', kicker: 'Product Designer' }),
  makeResume({ id: 'sidebar-navy', name: 'Classic Navy Sidebar', layout: 'sidebar-resume', bgStart: '#FFFFFF', bgEnd: '#F8FAFC', accent: '#1E3A8A', kicker: 'Operations Manager' }),
  makeResume({ id: 'minimal-mono', name: 'Minimalist Monochrome', layout: 'minimal-resume', bgStart: '#FFFFFF', bgEnd: '#FFFFFF', accent: '#111827', kicker: 'Software Engineer' }),
  makeResume({ id: 'emerald-tech', name: 'Emerald Tech CV', layout: 'sidebar-resume', bgStart: '#FFFFFF', bgEnd: '#F0FDF4', accent: '#059669', kicker: 'Full-Stack Developer' }),
  makeResume({ id: 'editorial-rose', name: 'Creative Editorial', layout: 'modern-resume', bgStart: '#FFFFFF', bgEnd: '#FFF1F2', accent: '#BE123C', kicker: 'Art Director' }),
  makeResume({ id: 'slate-finance', name: 'Finance & Banking', layout: 'minimal-resume', bgStart: '#FFFFFF', bgEnd: '#F8FAFC', accent: '#334155', kicker: 'Financial Analyst' }),
  makeResume({ id: 'teal-medical', name: 'Healthcare Pro', layout: 'modern-resume', bgStart: '#FFFFFF', bgEnd: '#F0FDFA', accent: '#0F766E', kicker: 'Registered Nurse' }),
  makeResume({ id: 'amber-marketing', name: 'Marketing Strategist', layout: 'sidebar-resume', bgStart: '#FFFFFF', bgEnd: '#FFFBEB', accent: '#D97706', kicker: 'Brand Manager' }),
  makeResume({ id: 'indigo-data', name: 'Data Science CV', layout: 'modern-resume', bgStart: '#FFFFFF', bgEnd: '#EEF2FF', accent: '#4338CA', kicker: 'Data Scientist' }),
  makeResume({ id: 'violet-ux', name: 'UX Research Lead', layout: 'sidebar-resume', bgStart: '#FFFFFF', bgEnd: '#F5F3FF', accent: '#7C3AED', kicker: 'UX Researcher' }),
  makeResume({ id: 'cobalt-grad', name: 'Graduate Entry Level', layout: 'minimal-resume', bgStart: '#FFFFFF', bgEnd: '#EFF6FF', accent: '#2563EB', kicker: 'Junior Business Analyst' }),
  makeResume({ id: 'bronze-legal', name: 'Legal Counsel', layout: 'minimal-resume', bgStart: '#FFFBF5', bgEnd: '#FFFFFF', accent: '#92400E', kicker: 'Corporate Attorney' }),
  makeResume({ id: 'crimson-sales', name: 'Sales Director', layout: 'modern-resume', bgStart: '#FFFFFF', bgEnd: '#FEF2F2', accent: '#991B1B', kicker: 'Enterprise Account Exec' }),
  makeResume({ id: 'sky-architect', name: 'Architect Portfolio CV', layout: 'sidebar-resume', bgStart: '#FFFFFF', bgEnd: '#F0F9FF', accent: '#0284C7', kicker: 'Senior Architect' }),
  makeResume({ id: 'olive-teacher', name: 'Educator & Faculty', layout: 'minimal-resume', bgStart: '#FFFFFF', bgEnd: '#F7FEE7', accent: '#4D7C0F', kicker: 'High School Educator' }),
  makeResume({ id: 'plum-media', name: 'Journalist & Writer', layout: 'modern-resume', bgStart: '#FFFFFF', bgEnd: '#FAF5FF', accent: '#9333EA', kicker: 'Senior Editor' }),
  makeResume({ id: 'coral-hr', name: 'HR & Talent Lead', layout: 'sidebar-resume', bgStart: '#FFFFFF', bgEnd: '#FFF7ED', accent: '#EA580C', kicker: 'People Operations' }),
  makeResume({ id: 'cyan-devops', name: 'Cloud & DevOps', layout: 'minimal-resume', bgStart: '#FFFFFF', bgEnd: '#ECFEFF', accent: '#0E7490', kicker: 'DevOps Architect' }),
  makeResume({ id: 'charcoal-eng', name: 'Mechanical Engineer', layout: 'modern-resume', bgStart: '#FFFFFF', bgEnd: '#F4F4F5', accent: '#27272A', kicker: 'Mechanical Engineer' }),
  makeResume({ id: 'magenta-social', name: 'Social Media Manager', layout: 'sidebar-resume', bgStart: '#FFFFFF', bgEnd: '#FDF2F8', accent: '#DB2777', kicker: 'Content Strategist' }),
];

// 20 INSTAGRAM POSTS
const INSTAGRAM_TEMPLATES: StudioTemplateDef[] = [
  makeInstagram({ id: 'ig-promo', name: 'Bold Announcement', layout: 'center-social', bgStart: '#0F172A', bgEnd: '#1E293B', accent: '#DC2626', pattern: 'circles', kicker: 'NEW ANNOUNCEMENT', headline: 'Make Every Document Stand Out', footer: 'LEARN MORE TODAY' }),
  makeInstagram({ id: 'ig-quote-gold', name: 'Daily Quote Card', layout: 'quote-social', bgStart: '#18181B', bgEnd: '#09090B', accent: '#F59E0B', pattern: 'dots', kicker: 'DAILY INSPIRATION', headline: 'Consistency beats intensity every single time.', body: 'Small focused actions compound into remarkable results.', footer: 'SAVE FOR LATER' }),
  makeInstagram({ id: 'ig-product-drop', name: 'Product Launch Drop', layout: 'center-social', bgStart: '#312E81', bgEnd: '#0F172A', accent: '#38BDF8', pattern: 'diagonals', kicker: 'JUST DROPPED', headline: 'Meet The New Collection', footer: 'SHOP THE LINK' }),
  makeInstagram({ id: 'ig-carousel-cover', name: 'Carousel Guide Cover', layout: 'split-poster', bgStart: '#FFFFFF', bgEnd: '#F3F4F6', accent: '#DC2626', isDark: false, pattern: 'grid', kicker: '5 QUICK TIPS', headline: 'Work Smarter With PDFs', body: 'Swipe through to unlock shortcuts that save hours every week.', footer: 'SWIPE RIGHT →' }),
  makeInstagram({ id: 'ig-podcast', name: 'Podcast Episode Promo', layout: 'center-social', bgStart: '#064E3B', bgEnd: '#022C22', accent: '#34D399', pattern: 'stripes', kicker: 'NEW EPISODE · EP 42', headline: 'Building Habits That Stick', footer: 'LISTEN NOW' }),
  makeInstagram({ id: 'ig-review', name: 'Customer Testimonial', layout: 'quote-social', bgStart: '#FFF7ED', bgEnd: '#FFEDD5', accent: '#EA580C', isDark: false, pattern: 'circles', kicker: '★★★★★ CLIENT STORY', headline: '“The cleanest workflow our team has ever used.”', body: '— Maya Lin, Operations Director', footer: 'TRY IT FREE' }),
  makeInstagram({ id: 'ig-flash', name: 'Flash Sale Square', layout: 'bold-poster', bgStart: '#BE123C', bgEnd: '#881337', accent: '#FDE047', pattern: 'diagonals', kicker: '24 HOURS ONLY', headline: '35% OFF EVERYTHING', body: 'Use code SAVE35 at checkout before midnight.', footer: 'ORDER NOW' }),
  makeInstagram({ id: 'ig-reminder', name: 'Minimal Reminder', layout: 'quote-social', bgStart: '#FDF2F8', bgEnd: '#FCE7F3', accent: '#BE185D', isDark: false, pattern: 'none', kicker: 'GENTLE REMINDER', headline: 'Drink water, pause, and celebrate your progress.', footer: 'SHARE WITH A FRIEND' }),
  makeInstagram({ id: 'ig-webinar', name: 'Live Webinar Invite', layout: 'split-poster', bgStart: '#0F172A', bgEnd: '#1E3A8A', accent: '#60A5FA', pattern: 'dots', kicker: 'FREE LIVE CLASS', headline: 'Master Digital Design', body: 'Saturday 2 PM · Interactive demo + downloadable workbook.', footer: 'RESERVE SEAT' }),
  makeInstagram({ id: 'ig-stat', name: 'Big Stat Highlight', layout: 'center-social', bgStart: '#111827', bgEnd: '#1F2937', accent: '#22C55E', pattern: 'grid', kicker: 'YEAR IN REVIEW', headline: '98% Faster Delivery', body: 'Teams cut review cycles down from days to minutes.', footer: 'READ CASE STUDY' }),
  makeInstagram({ id: 'ig-hiring', name: 'We Are Hiring Square', layout: 'bold-poster', bgStart: '#1D4ED8', bgEnd: '#1E3A8A', accent: '#FACC15', pattern: 'circles', kicker: 'JOIN OUR TEAM', headline: 'We Are Hiring Designers', body: 'Remote-friendly role with creative freedom and great benefits.', footer: 'APPLY VIA BIO' }),
  makeInstagram({ id: 'ig-recipe', name: 'Recipe Highlight', layout: 'split-poster', bgStart: '#FEFCE8', bgEnd: '#FEF3C7', accent: '#B45309', isDark: false, pattern: 'dots', kicker: '15-MIN MEAL', headline: 'Creamy Garlic Pasta', body: 'Simple pantry ingredients, silky sauce, restaurant taste.', footer: 'GET THE RECIPE' }),
  makeInstagram({ id: 'ig-giveaway', name: 'Giveaway Contest', layout: 'center-social', bgStart: '#4C1D95', bgEnd: '#2E1065', accent: '#F472B6', pattern: 'circles', kicker: 'GIVEAWAY TIME', headline: 'Win A Creator Kit', body: 'Follow, like this post, and tag 2 friends to enter.', footer: 'ENDS SUNDAY' }),
  makeInstagram({ id: 'ig-workout', name: 'Fitness Tip Square', layout: 'bold-poster', bgStart: '#09090B', bgEnd: '#27272A', accent: '#A3E635', pattern: 'stripes', kicker: 'TRAIN SMART', headline: '4 Core Moves Daily', body: '10 minutes every morning builds balance and strength.', footer: 'BOOKMARK WORKOUT' }),
  makeInstagram({ id: 'ig-coming-soon', name: 'Coming Soon Teaser', layout: 'center-social', bgStart: '#020617', bgEnd: '#0F172A', accent: '#F43F5E', pattern: 'dots', kicker: 'STAY TUNED', headline: 'Something Big Is Coming', footer: 'TURN ON NOTIFICATIONS' }),
  makeInstagram({ id: 'ig-checklist', name: 'Weekend Checklist', layout: 'quote-social', bgStart: '#ECFDF5', bgEnd: '#D1FAE5', accent: '#047857', isDark: false, pattern: 'grid', kicker: 'WEEKEND RESET', headline: 'Rest. Reflect. Plan Ahead.', body: 'Unplug from noise so Monday feels effortless.', footer: 'HAPPY WEEKEND' }),
  makeInstagram({ id: 'ig-faq', name: 'Ask Me Anything', layout: 'center-social', bgStart: '#0C4A6E', bgEnd: '#082F49', accent: '#38BDF8', pattern: 'circles', kicker: 'Q & A SESSION', headline: 'Ask Me Anything Today', body: 'Drop your questions on design, productivity, or study tips.', footer: 'COMMENT BELOW' }),
  makeInstagram({ id: 'ig-event-countdown', name: '3 Days To Go', layout: 'bold-poster', bgStart: '#7C2D12', bgEnd: '#431407', accent: '#FB923C', pattern: 'diagonals', kicker: 'COUNTDOWN', headline: 'ONLY 3 DAYS LEFT', body: 'Early registration closes this Friday at 5 PM sharp.', footer: 'CLAIM TICKET' }),
  makeInstagram({ id: 'ig-brand-story', name: 'Behind The Scenes', layout: 'split-poster', bgStart: '#F5F5F4', bgEnd: '#E7E5E4', accent: '#111827', isDark: false, pattern: 'stripes', kicker: 'OUR STUDIO', headline: 'Crafted With Intention', body: 'A peek inside our morning sketching and prototyping flow.', footer: 'FOLLOW ALONG' }),
  makeInstagram({ id: 'ig-thank-you', name: 'Milestone Thank You', layout: 'center-social', bgStart: '#831843', bgEnd: '#500724', accent: '#FBCFE8', pattern: 'dots', kicker: '10,000 COMMUNITY', headline: 'Thank You For Being Here', body: 'We could not have reached this milestone without you.', footer: 'GRATEFUL ALWAYS' }),
];

// 20 CARDS (Greetings, Invites, Thank You, Celebration)
const CARD_TEMPLATES: StudioTemplateDef[] = [
  makeCard({ id: 'greeting-card', name: 'Warm Wishes Card', layout: 'frame-card', bgStart: '#FFF5F7', bgEnd: '#FCE7F3', accent: '#BE185D', pattern: 'dots', kicker: 'WARM WISHES', headline: 'Wishing You Joy & Success', footer: 'With love, Your Name' }),
  makeCard({ id: 'birthday-gold', name: 'Happy Birthday Gold', layout: 'frame-card', bgStart: '#0F172A', bgEnd: '#1E293B', accent: '#F59E0B', isDark: true, pattern: 'circles', kicker: 'HAPPY BIRTHDAY', headline: 'Cheers To Another Bright Year', body: 'May your year ahead be filled with laughter, health, and bold dreams.' }),
  makeCard({ id: 'birthday-confetti', name: 'Playful Birthday', layout: 'minimal-card', bgStart: '#FEFCE8', bgEnd: '#FEF08A', accent: '#E11D48', pattern: 'circles', kicker: 'IT IS YOUR DAY', headline: 'Happy Birthday To You!', body: 'Wishing you cake, joy, and unforgettable memories today.' }),
  makeCard({ id: 'wedding-ivory', name: 'Elegant Wedding Invite', layout: 'frame-card', bgStart: '#FFFBEB', bgEnd: '#FEF3C7', accent: '#92400E', pattern: 'none', kicker: 'TOGETHER FOREVER', headline: 'You Are Invited To Celebrate', body: 'Please join us for our wedding ceremony and evening reception.', footer: 'SAVE THE DATE · JUNE 14' }),
  makeCard({ id: 'thank-you-sage', name: 'Thank You Sage', layout: 'minimal-card', bgStart: '#F0FDF4', bgEnd: '#DCFCE7', accent: '#15803D', pattern: 'dots', kicker: 'WITH GRATITUDE', headline: 'Thank You So Much', body: 'Your kindness and support meant the world to us.' }),
  makeCard({ id: 'congrats-grad', name: 'Graduation Congrats', layout: 'frame-card', bgStart: '#1E1B4B', bgEnd: '#312E81', accent: '#FACC15', isDark: true, pattern: 'diagonals', kicker: 'CLASS OF 2026', headline: 'Congratulations Graduate!', body: 'So proud of your hard work, focus, and bright future ahead.' }),
  makeCard({ id: 'new-year-dark', name: 'Happy New Year', layout: 'frame-card', bgStart: '#020617', bgEnd: '#111827', accent: '#F59E0B', isDark: true, pattern: 'circles', kicker: 'HELLO 2027', headline: 'Happy New Year!', body: 'Wishing you prosperity, peace, and new adventures all year long.' }),
  makeCard({ id: 'eid-emerald', name: 'Eid Mubarak', layout: 'frame-card', bgStart: '#064E3B', bgEnd: '#022C22', accent: '#FBBF24', isDark: true, pattern: 'dots', kicker: 'BLESSED CELEBRATION', headline: 'Eid Mubarak', body: 'May this joyful occasion bring peace, blessings, and harmony to your home.' }),
  makeCard({ id: 'christmas-red', name: 'Season Greetings', layout: 'frame-card', bgStart: '#7F1D1D', bgEnd: '#450A0A', accent: '#FDE68A', isDark: true, pattern: 'dots', kicker: 'MERRY & BRIGHT', headline: 'Season’s Greetings', body: 'Sending warmth, peace, and holiday cheer to you and yours.' }),
  makeCard({ id: 'valentines-rose', name: 'Love & Romance', layout: 'minimal-card', bgStart: '#FFF1F2', bgEnd: '#FFE4E6', accent: '#E11D48', pattern: 'circles', kicker: 'ALL MY LOVE', headline: 'Happy Valentine’s Day', body: 'Every moment with you is my favorite memory.' }),
  makeCard({ id: 'mothers-day', name: 'Mother’s Day Floral', layout: 'frame-card', bgStart: '#FDF2F8', bgEnd: '#FBCFE8', accent: '#9D174D', pattern: 'dots', kicker: 'FOR THE BEST MOM', headline: 'Happy Mother’s Day', body: 'Thank you for your endless love, wisdom, and grace.' }),
  makeCard({ id: 'fathers-day', name: 'Father’s Day Classic', layout: 'minimal-card', bgStart: '#F1F5F9', bgEnd: '#E2E8F0', accent: '#1E3A8A', pattern: 'stripes', kicker: 'FOR DAD', headline: 'Happy Father’s Day', body: 'Thank you for always guiding, supporting, and inspiring us.' }),
  makeCard({ id: 'baby-shower', name: 'Baby Shower Invite', layout: 'frame-card', bgStart: '#F0F9FF', bgEnd: '#E0F2FE', accent: '#0284C7', pattern: 'circles', kicker: 'A LITTLE JOY', headline: 'Baby Shower Celebration', body: 'Join us as we welcome a sweet new arrival with games and treats.' }),
  makeCard({ id: 'good-morning', name: 'Morning Blessing', layout: 'minimal-card', bgStart: '#FFFBEB', bgEnd: '#FDE68A', accent: '#D97706', pattern: 'circles', kicker: 'RISE & SHINE', headline: 'Have A Blessed Morning', body: 'May today open doors of opportunity, peace, and joy for you.' }),
  makeCard({ id: 'anniversary', name: 'Happy Anniversary', layout: 'frame-card', bgStart: '#4C0519', bgEnd: '#881337', accent: '#FCD34D', isDark: true, pattern: 'none', kicker: 'CELEBRATING LOVE', headline: 'Happy Anniversary', body: 'Here is to many more years of partnership, laughter, and love.' }),
  makeCard({ id: 'get-well', name: 'Get Well Soon', layout: 'minimal-card', bgStart: '#ECFDF5', bgEnd: '#D1FAE5', accent: '#059669', pattern: 'dots', kicker: 'SENDING CARE', headline: 'Get Well Soon', body: 'Wishing you gentle rest and a swift, complete recovery.' }),
  makeCard({ id: 'housewarming', name: 'Housewarming Invite', layout: 'frame-card', bgStart: '#FFF7ED', bgEnd: '#FED7AA', accent: '#C2410C', pattern: 'grid', kicker: 'NEW HOME', headline: 'Come See Our New Place', body: 'Drop by for coffee, snacks, and a warm toast to new beginnings.' }),
  makeCard({ id: 'new-job', name: 'New Role Congrats', layout: 'minimal-card', bgStart: '#EEF2FF', bgEnd: '#E0E7FF', accent: '#4338CA', pattern: 'diagonals', kicker: 'SO EXCITING', headline: 'Congrats On The New Job!', body: 'You earned every bit of this success. Wishing you a great start!' }),
  makeCard({ id: 'friendship-day', name: 'Friendship Appreciation', layout: 'minimal-card', bgStart: '#FAF5FF', bgEnd: '#E9D5FF', accent: '#7E22CE', pattern: 'circles', kicker: 'BEST FRIEND', headline: 'So Lucky To Know You', body: 'Thanks for always bringing honesty, humor, and loyalty.' }),
  makeCard({ id: 'dinner-party', name: 'Dinner Party Invite', layout: 'frame-card', bgStart: '#18181B', bgEnd: '#27272A', accent: '#FB923C', isDark: true, pattern: 'none', kicker: 'EVENING INVITE', headline: 'Dinner & Conversation', body: 'Join us around the table this Saturday at 7:00 PM.' }),
];

// 20 POSTERS (Academic, Science, Music, Cinema, Motivation, Exhibitions)
const POSTER_TEMPLATES: StudioTemplateDef[] = [
  makePoster({ id: 'research-poster', name: 'Research Project Board', layout: 'research-poster', bgStart: '#B43618', bgEnd: '#9A2E14', accent: '#B43618', kicker: 'Research Project', headline: 'Project Title' }),
  makePoster({ id: 'science-fair-blue', name: 'Science Fair Blue', layout: 'research-poster', bgStart: '#1E3A8A', bgEnd: '#1E40AF', accent: '#1E3A8A', kicker: 'STEM Exhibition', headline: 'Energy Innovation' }),
  makePoster({ id: 'biology-poster', name: 'Biology Lab Study', layout: 'research-poster', bgStart: '#065F46', bgEnd: '#047857', accent: '#065F46', kicker: 'Biology Study', headline: 'Plant Growth Report' }),
  makePoster({ id: 'swiss-design', name: 'Swiss Grid Poster', layout: 'bold-poster', bgStart: '#FFFFFF', bgEnd: '#F3F4F6', accent: '#DC2626', isDark: false, pattern: 'grid', kicker: 'TYPOGRAPHY EXPO', headline: 'DESIGN IN MOTION', body: 'Clean geometry, bold rhythm, and timeless visual clarity.' }),
  makePoster({ id: 'retro-sunset', name: 'Retro Sunset Vibes', layout: 'editorial-poster', bgStart: '#7C2D12', bgEnd: '#EA580C', accent: '#FDE047', pattern: 'stripes', kicker: 'SUMMER SERIES', headline: 'Golden Hour Sound', body: 'Acoustic sessions and vinyl spins every Friday evening.' }),
  makePoster({ id: 'cyber-summit', name: 'Cyber Future Summit', layout: 'bold-poster', bgStart: '#020617', bgEnd: '#0F172A', accent: '#22D3EE', pattern: 'grid', kicker: 'TECH CONFERENCE', headline: 'FUTURE OF AI 2026', body: 'Keynotes from engineers, researchers, and product pioneers.' }),
  makePoster({ id: 'motivational-black', name: 'Focus & Discipline', layout: 'quote-social', bgStart: '#09090B', bgEnd: '#18181B', accent: '#DC2626', pattern: 'none', kicker: 'MINDSET POSTER', headline: 'STAY FOCUSED. BUILD DAILY.', body: 'Great outcomes come from showing up when it matters most.' }),
  makePoster({ id: 'climate-earth', name: 'Protect Our Planet', layout: 'editorial-poster', bgStart: '#064E3B', bgEnd: '#14532D', accent: '#4ADE80', pattern: 'circles', kicker: 'EARTH INITIATIVE', headline: 'Act For A Greener Future', body: 'Small sustainable shifts across homes and schools add up fast.' }),
  makePoster({ id: 'jazz-evening', name: 'Midnight Jazz Poster', layout: 'editorial-poster', bgStart: '#1C1917', bgEnd: '#292524', accent: '#F59E0B', pattern: 'circles', kicker: 'LIVE QUARTET', headline: 'Midnight Blue Jazz', body: 'Warm brass, upright bass, and soulful rhythms all night.' }),
  makePoster({ id: 'architecture-expo', name: 'Modern Architecture', layout: 'split-poster', bgStart: '#F5F5F4', bgEnd: '#E7E5E4', accent: '#111827', isDark: false, pattern: 'diagonals', kicker: 'DESIGN WEEK', headline: 'Spaces That Inspire', body: 'Exploring concrete, glass, light, and human-centered cities.' }),
  makePoster({ id: 'space-lecture', name: 'Astronomy Lecture', layout: 'bold-poster', bgStart: '#0B1026', bgEnd: '#1E1B4B', accent: '#818CF8', pattern: 'dots', kicker: 'PUBLIC TALK', headline: 'BEYOND THE STARS', body: 'New discoveries from deep-space telescopes and Mars rovers.' }),
  makePoster({ id: 'book-club', name: 'Reading & Book Club', layout: 'editorial-poster', bgStart: '#FFFBEB', bgEnd: '#FEF3C7', accent: '#92400E', isDark: false, pattern: 'none', kicker: 'MONTHLY PICK', headline: 'Stories Worth Sharing', body: 'Open literary discussion every first Thursday at the library.' }),
  makePoster({ id: 'film-festival', name: 'Indie Film Festival', layout: 'bold-poster', bgStart: '#111827', bgEnd: '#3F1D2E', accent: '#F43F5E', pattern: 'stripes', kicker: 'OFFICIAL SELECTION', headline: 'SHORT FILM FEST', body: '24 original films from emerging directors worldwide.' }),
  makePoster({ id: 'chemistry-symp', name: 'Chemistry Symposium', layout: 'research-poster', bgStart: '#4C1D95', bgEnd: '#5B21B6', accent: '#4C1D95', kicker: 'Chemistry Research', headline: 'Reaction Kinetics' }),
  makePoster({ id: 'health-awareness', name: 'Mental Health Week', layout: 'split-poster', bgStart: '#ECFEFF', bgEnd: '#CFFAFE', accent: '#0E7490', isDark: false, pattern: 'circles', kicker: 'WELLNESS MATTERS', headline: 'Talk, Listen & Support', body: 'Free campus workshops on mindfulness, rest, and resilience.' }),
  makePoster({ id: 'minimal-manifesto', name: 'Minimalist Quote Art', layout: 'quote-social', bgStart: '#FFFFFF', bgEnd: '#F8FAFC', accent: '#111827', isDark: false, pattern: 'none', kicker: 'WALL ART PRINT', headline: 'Less Noise. More Meaning.', body: 'Design your days around what genuinely moves you forward.' }),
  makePoster({ id: 'art-bauhaus', name: 'Geometric Art Print', layout: 'bold-poster', bgStart: '#FEF3C7', bgEnd: '#FDE68A', accent: '#1D4ED8', isDark: false, pattern: 'circles', kicker: 'LIMITED PRINT', headline: 'COLOR & FORM', body: 'Bold primary geometry inspired by classic modernist posters.' }),
  makePoster({ id: 'history-talk', name: 'History Symposium', layout: 'editorial-poster', bgStart: '#451A03', bgEnd: '#78350F', accent: '#FBBF24', pattern: 'grid', kicker: 'HERITAGE LECTURE', headline: 'Voices Of The Past', body: 'How ancient trade routes shaped modern science and culture.' }),
  makePoster({ id: 'marathon-city', name: 'City Marathon Poster', layout: 'bold-poster', bgStart: '#0C4A6E', bgEnd: '#0369A1', accent: '#38BDF8', pattern: 'diagonals', kicker: 'ANNUAL RACE', headline: 'RUN THE CITY', body: 'Full marathon, half marathon, and 10K community routes.' }),
  makePoster({ id: 'theater-drama', name: 'Stage Theater Play', layout: 'editorial-poster', bgStart: '#3B0764', bgEnd: '#581C87', accent: '#FDE047', pattern: 'dots', kicker: 'OPENING NIGHT', headline: 'The Glass Lantern', body: 'A gripping drama performed live on the Main Stage.' }),
];

export const STUDIO_TEMPLATES: StudioTemplateDef[] = [
  ...FLYER_TEMPLATES,
  ...RESUME_TEMPLATES,
  ...INSTAGRAM_TEMPLATES,
  ...CARD_TEMPLATES,
  ...POSTER_TEMPLATES,
];
