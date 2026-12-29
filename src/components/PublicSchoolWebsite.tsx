import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Bus,
  CheckCircle2,
  Clock,
  CreditCard,
  GraduationCap,
  Mail,
  MapPin,
  Menu,
  Phone,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import classroomPhoto from '../assets/images/navira_classroom_learning_1798471604227.jpg';
import {
  DEFAULT_PUBLIC_SITE_CONFIG,
  DEFAULT_SITE_FEE_TABLE,
  DEFAULT_SITE_LEADERS,
  PublicSiteConfig,
  SCHOOL_LOGO_URL,
  SiteGalleryCategory,
  SiteGalleryPost,
} from '../types';
import { submitAdmissionEnquiry } from '../services/schoolData';
import { formatINR } from '../utils/numberToWords';

type PublicPage = 'home' | 'about' | 'academics' | 'campus' | 'admissions' | 'contact';

interface PublicSchoolWebsiteProps {
  onOpenAdminLogin: () => void;
  onOpenKiosk: () => void;
  schoolName?: string;
  campusLocation?: string;
  siteConfig?: PublicSiteConfig;
  galleryPosts?: SiteGalleryPost[];
  isSignedIn?: boolean;
  onBackToPortal?: () => void;
}

const CLASS_OPTIONS = [
  'Nursery',
  'LKG',
  'UKG',
  'Class I',
  'Class II',
  'Class III',
  'Class IV',
  'Class V',
  'Class VI',
  'Class VII',
  'Class VIII',
];

const NAV_PAGES: Array<{ id: PublicPage; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'about', label: 'About' },
  { id: 'academics', label: 'Academics' },
  { id: 'campus', label: 'Campus Life' },
  { id: 'admissions', label: 'Admissions' },
];

const GALLERY_FILTERS: Array<{ id: 'all' | SiteGalleryCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'classrooms', label: 'Classrooms' },
  { id: 'academics', label: 'Academics & Library' },
  { id: 'campus', label: 'Campus & Events' },
  { id: 'transport', label: 'Transport' },
];

const CATEGORY_LABELS: Record<SiteGalleryCategory, string> = {
  classrooms: 'Classrooms',
  academics: 'Academics & Library',
  campus: 'Campus & Events',
  transport: 'Transport',
};

function getInitials(name: string): string {
  return (name || 'N')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
}

export const PublicSchoolWebsite: React.FC<PublicSchoolWebsiteProps> = ({
  onOpenAdminLogin,
  onOpenKiosk,
  schoolName = 'Navira English School',
  campusLocation = 'Garhia Balua, Ward No. 04, Purnia, Bihar',
  siteConfig = DEFAULT_PUBLIC_SITE_CONFIG,
  galleryPosts = [],
  isSignedIn = false,
  onBackToPortal,
}) => {
  const [activePage, setActivePage] = useState<PublicPage>('home');
  const [logoError, setLogoError] = useState(false);
  const [photoError, setPhotoError] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [galleryFilter, setGalleryFilter] = useState<'all' | SiteGalleryCategory>('all');

  // Admission enquiry form state
  const [studentName, setStudentName] = useState('');
  const [parentName, setParentName] = useState('');
  const [phone, setPhone] = useState('');
  const [classApplying, setClassApplying] = useState('Class I');
  const [needsTransport, setNeedsTransport] = useState(false);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  // Contact page message form state
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cMessage, setCMessage] = useState('');
  const [cSubmitting, setCSubmitting] = useState(false);
  const [cError, setCError] = useState<string | null>(null);
  const [cSubmitted, setCSubmitted] = useState(false);

  const navigateTo = (page: PublicPage) => {
    setActivePage(page);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePortalClick = () => {
    setMobileMenuOpen(false);
    if (isSignedIn && onBackToPortal) {
      onBackToPortal();
    } else {
      onOpenAdminLogin();
    }
  };

  const filteredGallery = useMemo(() => {
    if (galleryFilter === 'all') return galleryPosts;
    return galleryPosts.filter((p) => p.category === galleryFilter);
  }, [galleryPosts, galleryFilter]);

  const handleAdmissionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitting(true);
    try {
      await submitAdmissionEnquiry({
        studentName,
        parentName,
        phone,
        classApplying,
        needsTransport,
        message,
      });
      setSubmitted(true);
      setStudentName('');
      setParentName('');
      setPhone('');
      setClassApplying('Class I');
      setNeedsTransport(false);
      setMessage('');
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : `Could not submit your enquiry. Please call ${siteConfig.phone}.`,
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCError(null);
    setCSubmitting(true);
    try {
      const combinedMsg = cEmail.trim()
        ? `[Email: ${cEmail.trim()}] ${cMessage.trim()}`
        : cMessage.trim();
      await submitAdmissionEnquiry({
        studentName: 'General Contact',
        parentName: cName,
        phone: cPhone,
        classApplying: 'General Enquiry',
        needsTransport: false,
        message: combinedMsg,
      });
      setCSubmitted(true);
      setCName('');
      setCPhone('');
      setCEmail('');
      setCMessage('');
    } catch (err) {
      setCError(
        err instanceof Error
          ? err.message
          : `Could not send your message. Please call ${siteConfig.phone}.`,
      );
    } finally {
      setCSubmitting(false);
    }
  };

  const cleanAnnouncement = siteConfig.announcementText.replace(/\*\*/g, '').trim();
  const showBanner = siteConfig.showAnnouncement !== false && cleanAnnouncement.length > 0;
  const activeLogo = siteConfig.logoPhoto || SCHOOL_LOGO_URL;
  const effectiveSchoolName = siteConfig.schoolName || schoolName;
  const effectiveShortLocation = siteConfig.shortLocation || 'Garhia Balua, Purnia, Bihar';
  const effectiveFullAddress = siteConfig.fullAddress || campusLocation;
  const effectiveClasses = siteConfig.classesOffered || 'Nursery to Class VIII';
  const allLeaders =
    siteConfig.leaders && siteConfig.leaders.length > 0
      ? siteConfig.leaders
      : DEFAULT_SITE_LEADERS.map((l) =>
          l.role === 'Director'
            ? {
                ...l,
                fullName: siteConfig.directorName || l.fullName,
                message: siteConfig.directorMessage || l.message,
                photoUrl: siteConfig.directorPhoto || '',
              }
            : l.role === 'Principal'
              ? {
                  ...l,
                  fullName: siteConfig.principalName || l.fullName,
                  message: siteConfig.principalMessage || l.message,
                  photoUrl: siteConfig.principalPhoto || '',
                }
              : l,
        );
  const homeLeaders = allLeaders.filter((l) => l.showOnHome !== false);
  const feeTable =
    siteConfig.feeTable && siteConfig.feeTable.length > 0
      ? siteConfig.feeTable
      : DEFAULT_SITE_FEE_TABLE;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col">
      {/* Top Bar — 3-zone contract */}
      <header className="sticky top-0 z-40 bg-[#0C1C33] border-b border-white/10">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => navigateTo('home')}
            className="flex items-center gap-3 min-w-0 whitespace-nowrap shrink-0 cursor-pointer text-left"
          >
            <div className="w-9 h-9 rounded-full overflow-hidden bg-[#152a4a] flex items-center justify-center shrink-0">
              {!logoError ? (
                <img
                  src={activeLogo}
                  alt={effectiveSchoolName}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-xs font-bold text-[#E8B138]">NES</span>
              )}
            </div>
            <div className="min-w-0">
              <span className="block font-display text-base sm:text-lg font-bold tracking-tight text-white leading-tight whitespace-nowrap">
                {effectiveSchoolName}
              </span>
              <span className="hidden sm:block text-[10px] text-slate-300 leading-tight whitespace-nowrap">
                {effectiveShortLocation}
              </span>
            </div>
          </button>

          <div className="flex items-center gap-5 lg:gap-6 shrink-0">
            <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-white">
              {NAV_PAGES.map((link) => {
                const active = activePage === link.id;
                return (
                  <button
                    key={link.id}
                    type="button"
                    onClick={() => navigateTo(link.id)}
                    className={`relative py-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active ? 'text-white' : 'text-white/90 hover:text-white'
                    } after:content-[''] after:absolute after:left-0 after:right-0 after:-bottom-0.5 after:h-0.5 after:bg-[#E8B138] after:transition-transform after:origin-left ${
                      active ? 'after:scale-x-100' : 'after:scale-x-0 hover:after:scale-x-100'
                    }`}
                  >
                    {link.label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={handlePortalClick}
                className="relative py-1.5 text-white hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer after:content-[''] after:absolute after:left-0 after:right-0 after:-bottom-0.5 after:h-0.5 after:bg-[#E8B138] after:scale-x-100"
              >
                {isSignedIn ? 'Portal' : 'Admin'}
              </button>
            </nav>

            <button
              type="button"
              onClick={() => navigateTo('contact')}
              className="hidden sm:inline-flex items-center justify-center min-h-[40px] px-5 py-2 rounded-lg bg-[#E8B138] hover:bg-[#d9a22b] text-[#0C1C33] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Contact
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-white/15 text-white hover:bg-white/10 cursor-pointer"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="lg:hidden bg-[#091629] border-t border-white/10 px-5 py-4 space-y-1">
            {NAV_PAGES.map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => navigateTo(link.id)}
                className={`block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium cursor-pointer ${
                  activePage === link.id
                    ? 'bg-white/10 text-[#E8B138]'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                {link.label}
              </button>
            ))}
            <button
              type="button"
              onClick={handlePortalClick}
              className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#E8B138] hover:bg-white/10 cursor-pointer"
            >
              {isSignedIn ? 'Open Staff Portal' : 'Admin & Staff Login'}
            </button>
            <button
              type="button"
              onClick={() => navigateTo('contact')}
              className="mt-2 w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-[#E8B138] text-[#0C1C33] text-sm font-semibold cursor-pointer"
            >
              Contact
            </button>
          </div>
        )}
      </header>

      {/* Gold School Announcement Strip */}
      {showBanner && (
        <div className="bg-[#E8B138] text-[#0C1C33]">
          <div className="max-w-7xl mx-auto px-5 py-2 text-center text-xs sm:text-sm font-semibold">
            {cleanAnnouncement}
          </div>
        </div>
      )}

      {/* ==================== PAGE: HOME ==================== */}
      {activePage === 'home' && (
        <main className="flex-1">
          {/* Hero */}
          <section className="bg-[#0C1C33] text-white">
            <div className="max-w-7xl mx-auto px-5 sm:px-8 py-14 sm:py-20 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              <div className="lg:col-span-7 space-y-6">
                <p className="text-xs sm:text-[13px] font-medium tracking-[0.12em] uppercase text-slate-300">
                  Enter to learn · {effectiveShortLocation}
                </p>
                <h1
                  className="font-display font-extrabold tracking-tight text-white leading-[1.08]"
                  style={{ fontSize: 'clamp(2.35rem, 4.4vw, 3.85rem)', textWrap: 'balance' }}
                >
                  {siteConfig.heroHeadlineWhite || 'Where every child learns to'}{' '}
                  <span className="text-[#E8B138]">
                    {siteConfig.heroHeadlineGold || 'think, speak and lead.'}
                  </span>
                </h1>
                <p className="text-base sm:text-lg text-slate-300 max-w-xl leading-relaxed">
                  {siteConfig.heroDescription}
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => navigateTo('admissions')}
                    className="min-h-[46px] px-6 py-3 rounded-lg bg-[#E8B138] hover:bg-[#d9a22b] text-[#0C1C33] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Admission enquiry
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('about')}
                    className="min-h-[46px] px-6 py-3 rounded-lg border border-white/25 hover:border-white/50 hover:bg-white/5 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Know our school
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5">
                <div className="rounded-2xl bg-white text-slate-900 overflow-hidden shadow-2xl max-w-md lg:ml-auto">
                  <div className="h-1.5 bg-[#E8B138]" />
                  <div className="p-7 sm:p-8 space-y-5">
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0C1C33]">
                      School at a glance
                    </h2>
                    <dl className="divide-y divide-slate-100 text-sm">
                      <div className="py-2.5">
                        <dt className="text-[11px] font-semibold tracking-wider uppercase text-slate-500">
                          School
                        </dt>
                        <dd className="mt-0.5 font-medium text-[#0C1C33]">{effectiveSchoolName}</dd>
                      </div>
                      <div className="py-2.5">
                        <dt className="text-[11px] font-semibold tracking-wider uppercase text-slate-500">
                          Location
                        </dt>
                        <dd className="mt-0.5 font-medium text-[#0C1C33]">{effectiveFullAddress}</dd>
                      </div>
                      <div className="py-2.5">
                        <dt className="text-[11px] font-semibold tracking-wider uppercase text-slate-500">
                          Classes
                        </dt>
                        <dd className="mt-0.5 font-medium text-[#0C1C33]">{effectiveClasses}</dd>
                      </div>
                      <div className="py-2.5">
                        <dt className="text-[11px] font-semibold tracking-wider uppercase text-slate-500">
                          Director
                        </dt>
                        <dd className="mt-0.5 font-medium text-[#0C1C33]">
                          {siteConfig.directorName}
                        </dd>
                      </div>
                      <div className="py-2.5">
                        <dt className="text-[11px] font-semibold tracking-wider uppercase text-slate-500">
                          Principal
                        </dt>
                        <dd className="mt-0.5 font-medium text-[#0C1C33]">
                          {siteConfig.principalName}
                        </dd>
                      </div>
                      <div className="pt-2.5">
                        <dt className="text-[11px] font-semibold tracking-wider uppercase text-slate-500">
                          Phone
                        </dt>
                        <dd className="mt-0.5">
                          <a
                            href={`tel:${siteConfig.phone}`}
                            className="font-mono-nums font-bold text-[#0C1C33] hover:text-amber-700"
                          >
                            {siteConfig.phone}
                          </a>
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 4-Column Official Details Strip */}
          <section className="bg-white border-b border-slate-200">
            <div className="max-w-7xl mx-auto px-5 sm:px-8 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
              <div className="py-6 lg:pr-6">
                <p className="text-[11px] font-semibold tracking-wider uppercase text-slate-500">
                  Registration No.
                </p>
                <p className="mt-1 font-mono-nums text-base sm:text-lg font-bold text-[#0C1C33]">
                  {siteConfig.registrationNo}
                </p>
              </div>
              <div className="py-6 pl-4 lg:px-6">
                <p className="text-[11px] font-semibold tracking-wider uppercase text-slate-500">
                  U-DISE Code
                </p>
                <p className="mt-1 font-mono-nums text-base sm:text-lg font-bold text-[#0C1C33]">
                  {siteConfig.udiseCode}
                </p>
              </div>
              <div className="py-6 lg:px-6">
                <p className="text-[11px] font-semibold tracking-wider uppercase text-slate-500">
                  Classes
                </p>
                <p className="mt-1 font-display text-base sm:text-lg font-bold text-[#0C1C33]">
                  Nursery to Class VIII
                </p>
              </div>
              <div className="py-6 pl-4 lg:pl-6">
                <p className="text-[11px] font-semibold tracking-wider uppercase text-slate-500">
                  Medium / Curriculum
                </p>
                <p className="mt-1 font-display text-base sm:text-lg font-bold text-[#0C1C33]">
                  {siteConfig.curriculumText}
                </p>
              </div>
            </div>
          </section>

          {/* Welcome Band */}
          <section className="bg-[#F8FAFC] border-b border-slate-200/80">
            <div className="max-w-7xl mx-auto px-5 sm:px-8 py-16 sm:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
              <div className="lg:col-span-6 space-y-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Welcome
                </p>
                <h2
                  className="font-display text-2xl sm:text-4xl font-bold text-[#0C1C33] leading-tight"
                  style={{ textWrap: 'balance' }}
                >
                  {siteConfig.welcomeHeading || 'A school built around steady, everyday learning'}
                </h2>
                <p className="text-[15px] text-slate-600 leading-relaxed max-w-xl">
                  {siteConfig.welcomeBody}
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => navigateTo('about')}
                    className="min-h-[42px] px-5 py-2 rounded-lg border border-slate-300 bg-white hover:border-[#0C1C33] text-sm font-semibold text-[#0C1C33] transition-colors cursor-pointer"
                  >
                    Read more about us
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6 divide-y divide-slate-200 border-t border-b border-slate-200">
                <div className="py-5">
                  <h3 className="font-display text-base font-bold text-[#0C1C33]">
                    Spoken and written English
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">
                    Daily reading, speaking practice and vocabulary work from the first year.
                  </p>
                </div>
                <div className="py-5">
                  <h3 className="font-display text-base font-bold text-[#0C1C33]">
                    Discipline with care
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">
                    Clear routines, punctuality and respect for teachers, classmates and the campus.
                  </p>
                </div>
                <div className="py-5">
                  <h3 className="font-display text-base font-bold text-[#0C1C33]">
                    Teachers who follow up
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">
                    Regular tests, homework review and parent meetings so no child is left behind.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Leadership Preview */}
          <section className="bg-white">
            <div className="max-w-7xl mx-auto px-5 sm:px-8 py-16 sm:py-20 space-y-8">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Leadership
                </p>
                <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#0C1C33]">
                  Led by our Director and Principal
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {homeLeaders.map((leader) => (
                  <div
                    key={leader.id}
                    className="p-7 rounded-2xl bg-[#F8FAFC] border border-slate-200 space-y-4"
                  >
                    <div className="w-16 h-16 rounded-full overflow-hidden bg-[#0C1C33] border-2 border-[#E8B138] flex items-center justify-center">
                      {leader.photoUrl ? (
                        <img
                          src={leader.photoUrl}
                          alt={leader.fullName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-lg font-bold text-[#E8B138]">
                          {leader.initials || getInitials(leader.fullName)}
                        </span>
                      )}
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        {leader.role}
                      </p>
                      <h3 className="mt-0.5 font-display text-xl font-bold text-[#0C1C33]">
                        {leader.fullName}
                      </h3>
                      <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                        {leader.message}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => navigateTo('about')}
                className="min-h-[42px] px-5 py-2 rounded-lg border border-slate-300 bg-white hover:border-[#0C1C33] text-sm font-semibold text-[#0C1C33] transition-colors cursor-pointer"
              >
                Read their messages
              </button>
            </div>
          </section>
        </main>
      )}

      {/* ==================== PAGE: ABOUT ==================== */}
      {activePage === 'about' && (
        <main className="flex-1">
          <section className="bg-[#0C1C33] text-white">
            <div className="max-w-7xl mx-auto px-5 sm:px-8 py-14 sm:py-16 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#E8B138]">
                About Our School
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
                {schoolName} — Garhia Balua, Purnia, Bihar
              </h1>
              <p className="text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed">
                Founded to bring reliable, disciplined English-medium schooling directly to
                families in Garhia Balua and surrounding panchayats of Purnia, {schoolName}{' '}
                combines strong foundational literacy and numeracy with personal attention to
                every child from Nursery through Class VIII.
              </p>
            </div>
          </section>

          <section className="bg-white border-b border-slate-200/80">
            <div className="max-w-7xl mx-auto px-5 sm:px-8 py-14 sm:py-16 grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="p-6 rounded-2xl bg-[#F8FAFC] border border-slate-200 space-y-2.5">
                <BookOpen className="w-5 h-5 text-amber-600" />
                <h2 className="font-display text-lg font-bold text-[#0C1C33]">Our Mission</h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  To nurture confident speakers, curious learners, and disciplined citizens by
                  delivering structured CBSE-aligned English-medium education at an accessible
                  fee for local families.
                </p>
              </div>
              <div className="p-6 rounded-2xl bg-[#F8FAFC] border border-slate-200 space-y-2.5">
                <GraduationCap className="w-5 h-5 text-amber-600" />
                <h2 className="font-display text-lg font-bold text-[#0C1C33]">Our Vision</h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  To build a centre of academic excellence in Purnia where every student
                  achieves a strong command over English, Mathematics, and Science and steps
                  forward ready for Jawahar Navodaya Vidyalaya and higher secondary schooling.
                </p>
              </div>
              <div className="p-6 rounded-2xl bg-[#F8FAFC] border border-slate-200 space-y-3">
                <ShieldCheck className="w-5 h-5 text-amber-600" />
                <h2 className="font-display text-lg font-bold text-[#0C1C33]">
                  Official Recognition
                </h2>
                <dl className="divide-y divide-slate-200 text-xs">
                  <div className="py-2 flex items-center justify-between gap-2">
                    <dt className="text-slate-500">Registration No.</dt>
                    <dd className="font-mono-nums font-bold text-[#0C1C33]">
                      {siteConfig.registrationNo}
                    </dd>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <dt className="text-slate-500">U-DISE Code</dt>
                    <dd className="font-mono-nums font-bold text-[#0C1C33]">
                      {siteConfig.udiseCode}
                    </dd>
                  </div>
                  <div className="pt-2 flex items-center justify-between gap-2">
                    <dt className="text-slate-500">Medium</dt>
                    <dd className="font-semibold text-[#0C1C33]">
                      {siteConfig.curriculumText}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </section>

          <section className="bg-[#F8FAFC]">
            <div className="max-w-7xl mx-auto px-5 sm:px-8 py-14 sm:py-16 space-y-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    School Leadership
                  </p>
                  <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#0C1C33]">
                    Director &amp; Principal Messages
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => navigateTo('admissions')}
                  className="min-h-[42px] px-5 py-2 rounded-lg bg-[#0C1C33] hover:bg-[#152d52] text-white text-sm font-semibold cursor-pointer"
                >
                  Apply for Admission
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {allLeaders.map((leader) => (
                  <div
                    key={leader.id}
                    className="p-7 rounded-2xl bg-white border border-slate-200 space-y-5"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-20 h-20 rounded-full overflow-hidden bg-[#0C1C33] border-2 border-[#E8B138] flex items-center justify-center shrink-0">
                        {leader.photoUrl ? (
                          <img
                            src={leader.photoUrl}
                            alt={leader.fullName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-xl font-bold text-[#E8B138]">
                            {leader.initials || getInitials(leader.fullName)}
                          </span>
                        )}
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">
                          {leader.role}
                        </p>
                        <h3 className="font-display text-xl font-bold text-[#0C1C33]">
                          {leader.fullName}
                        </h3>
                        <p className="text-xs text-slate-500">{leader.designation}</p>
                      </div>
                    </div>
                    <p className="pt-4 border-t border-slate-100 text-sm text-slate-600 leading-relaxed">
                      &ldquo;{leader.message}&rdquo;
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </main>
      )}

      {/* ==================== PAGE: ACADEMICS ==================== */}
      {activePage === 'academics' && (
        <main className="flex-1">
          <section className="bg-[#0C1C33] text-white">
            <div className="max-w-7xl mx-auto px-5 sm:px-8 py-14 sm:py-16 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#E8B138]">
                Academics &amp; Curriculum
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
                Nursery to Class VIII · {siteConfig.curriculumText}
              </h1>
              <p className="text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed">
                Every classroom emphasizes daily English speaking and writing, clear concept
                building in Mathematics and Science, and regular teacher follow-up with parents.
              </p>
            </div>
          </section>

          <section className="bg-white border-b border-slate-200/80">
            <div className="max-w-7xl mx-auto px-5 sm:px-8 py-14 sm:py-16 space-y-8">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Learning Stages
                </p>
                <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#0C1C33]">
                  Class-Wise Academic Structure
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {[
                  {
                    index: '01 · Nursery, LKG & UKG',
                    title: 'Foundational Stage',
                    desc: 'Phonics, English conversation habits, number sense, handwriting, and joyful classroom routines.',
                    subjects: [
                      'English Phonics',
                      'Hindi',
                      'Early Mathematics',
                      'Picture Science',
                      'Drawing & Rhymes',
                    ],
                  },
                  {
                    index: '02 · Class I to Class V',
                    title: 'Primary & Navodaya Prep',
                    desc: 'Strong English grammar, arithmetic accuracy, general awareness, and dedicated JNVST Navodaya entrance readiness.',
                    subjects: [
                      'English',
                      'Hindi',
                      'Mathematics',
                      'Environmental Studies',
                      'Computer Basics',
                      'Navodaya Mental Ability',
                    ],
                  },
                  {
                    index: '03 · Class VI to Class VIII',
                    title: 'Middle School',
                    desc: 'CBSE-aligned subject depth, weekly unit tests, science practical thinking, and higher-school exam confidence.',
                    subjects: [
                      'English Literature & Grammar',
                      'Hindi & Sanskrit',
                      'Mathematics',
                      'Science',
                      'Social Science',
                      'Computer Science',
                    ],
                  },
                ].map((stage) => (
                  <div
                    key={stage.title}
                    className="p-6 rounded-2xl bg-[#F8FAFC] border border-slate-200 flex flex-col space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-semibold text-amber-700 font-mono-nums">
                        {stage.index}
                      </p>
                      <GraduationCap className="w-4 h-4 text-slate-500" />
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-bold text-[#0C1C33]">
                        {stage.title}
                      </h3>
                      <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                        {stage.desc}
                      </p>
                    </div>
                    <div className="pt-4 border-t border-slate-200 space-y-2 mt-auto">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Core Subjects
                      </p>
                      <ul className="space-y-1.5 text-xs text-slate-700">
                        {stage.subjects.map((sub) => (
                          <li key={sub} className="flex items-center gap-2">
                            <CheckCircle2 className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <span>{sub}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="bg-[#F8FAFC]">
            <div className="max-w-7xl mx-auto px-5 sm:px-8 py-14 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
                  Special Competitive Track
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0C1C33]">
                  Navodaya Vidyalaya Entrance Exam Preparation
                </h2>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
                  Guided foundation batch for Class IV and Class V students preparing for the
                  Jawahar Navodaya Vidyalaya Selection Test (JNVST), featuring mental ability
                  drills, arithmetic speed practice, and mock OMR exams conducted on campus.
                </p>
                <div className="flex flex-wrap gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => navigateTo('admissions')}
                    className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#E8B138] hover:bg-[#d9a22b] text-[#0C1C33] text-sm font-semibold cursor-pointer"
                  >
                    Enquire for Navodaya Batch
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('contact')}
                    className="min-h-[44px] px-5 py-2.5 rounded-lg border border-slate-300 bg-white hover:border-[#0C1C33] text-[#0C1C33] text-sm font-semibold cursor-pointer"
                  >
                    Schedule School Visit
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5">
                <div className="p-6 rounded-2xl bg-white border border-slate-200 space-y-4">
                  <h3 className="font-display text-base font-bold text-[#0C1C33]">
                    Assessment &amp; Parent Follow-Up
                  </h3>
                  <div className="divide-y divide-slate-100 text-sm">
                    <div className="py-3">
                      <p className="font-semibold text-[#0C1C33]">Daily Homework Diary</p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Checked daily by class teachers and reviewed with parents.
                      </p>
                    </div>
                    <div className="py-3">
                      <p className="font-semibold text-[#0C1C33]">Weekly Revision Tests</p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Saturday class tests in English, Maths, and Science.
                      </p>
                    </div>
                    <div className="pt-3">
                      <p className="font-semibold text-[#0C1C33]">Parent-Teacher Meetings</p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Regular progress feedback so every child stays on track.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </main>
      )}

      {/* ==================== PAGE: CAMPUS LIFE ==================== */}
      {activePage === 'campus' && (
        <main className="flex-1">
          <section className="bg-[#0C1C33] text-white">
            <div className="max-w-7xl mx-auto px-5 sm:px-8 py-14 sm:py-16 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#E8B138]">
                Campus Life &amp; Facilities
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
                Safe, Disciplined &amp; Engaging School Days
              </h1>
              <p className="text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed">
                From morning assembly and spoken English circles to dedicated school transport
                and cultural celebrations, every part of campus life supports student growth.
              </p>
            </div>
          </section>

          <section className="bg-white border-b border-slate-200/80">
            <div className="max-w-7xl mx-auto px-5 sm:px-8 py-14 sm:py-16 space-y-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    School Gallery
                  </p>
                  <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#0C1C33]">
                    Inside {schoolName}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
                  {GALLERY_FILTERS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setGalleryFilter(f.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        galleryFilter === f.id
                          ? 'bg-[#0C1C33] text-white'
                          : 'text-slate-600 hover:text-[#0C1C33]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredGallery.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredGallery.map((post) => (
                    <article
                      key={post.id}
                      className="rounded-2xl bg-[#F8FAFC] border border-slate-200 overflow-hidden flex flex-col"
                    >
                      {post.imageUrl ? (
                        <div className="aspect-[4/3] bg-slate-200 overflow-hidden">
                          <img
                            src={post.imageUrl}
                            alt={post.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <div className="aspect-[4/3] bg-[#0C1C33] flex items-center justify-center p-6 text-center">
                          <GraduationCap className="w-10 h-10 text-[#E8B138]" />
                        </div>
                      )}
                      <div className="p-5 space-y-2 flex-1">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">
                          {CATEGORY_LABELS[post.category] || post.category}
                        </p>
                        <h3 className="font-display text-base font-bold text-[#0C1C33]">
                          {post.title}
                        </h3>
                        {post.caption && (
                          <p className="text-xs text-slate-600 leading-relaxed">{post.caption}</p>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                  <div className="lg:col-span-6 rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 min-h-[260px]">
                    {!photoError ? (
                      <img
                        src={classroomPhoto}
                        alt="Classroom learning at Navira English School"
                        referrerPolicy="no-referrer"
                        onError={() => setPhotoError(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-[#0C1C33] text-[#E8B138]">
                        <GraduationCap className="w-12 h-12" />
                      </div>
                    )}
                  </div>
                  <div className="lg:col-span-6 p-7 rounded-2xl bg-[#F8FAFC] border border-slate-200 flex flex-col justify-center space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
                      Campus Moments
                    </p>
                    <h3 className="font-display text-xl font-bold text-[#0C1C33]">
                      Photos from assemblies, classrooms, festivals &amp; events
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      The school Owner can upload new campus photos, event updates, and
                      transport highlights directly from Owner Access Control—and they appear
                      here immediately for parents to browse.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </section>

          <section className="bg-[#F8FAFC]">
            <div className="max-w-7xl mx-auto px-5 sm:px-8 py-14 sm:py-16 grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="p-6 rounded-2xl bg-white border border-slate-200 space-y-2.5">
                <Bus className="w-5 h-5 text-amber-600" />
                <h3 className="font-display text-base font-bold text-[#0C1C33]">
                  School Vehicle Service
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Dedicated school vehicle service covering Garhia Balua, Ward No. 04, and
                  nearby areas in Purnia with punctual morning pickup and afternoon drop-off.
                </p>
              </div>
              <div className="p-6 rounded-2xl bg-white border border-slate-200 space-y-2.5">
                <Clock className="w-5 h-5 text-amber-600" />
                <h3 className="font-display text-base font-bold text-[#0C1C33]">
                  Daily Campus Routine
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Morning prayer and speaking assembly, structured 40-minute subject periods,
                  supervised lunch break, and guided homework review.
                </p>
              </div>
              <div className="p-6 rounded-2xl bg-white border border-slate-200 space-y-2.5">
                <ShieldCheck className="w-5 h-5 text-amber-600" />
                <h3 className="font-display text-base font-bold text-[#0C1C33]">
                  Safe Student Care
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Clean drinking water, gated campus supervision, RFID staff accountability,
                  and attentive care for every child from Nursery to Class VIII.
                </p>
              </div>
            </div>
          </section>
        </main>
      )}

      {/* ==================== PAGE: ADMISSIONS ==================== */}
      {activePage === 'admissions' && (
        <main className="flex-1">
          <section className="bg-[#0C1C33] text-white">
            <div className="max-w-7xl mx-auto px-5 sm:px-8 py-14 sm:py-16 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#E8B138]">
                Admissions
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
                Admission Enquiry — Nursery to Class VIII
              </h1>
              <p className="text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed">
                Submit your child&apos;s details below or call {siteConfig.phone}. Parents are
                welcome to visit our campus during school hours.
              </p>
            </div>
          </section>

          <section className="bg-[#F8FAFC]">
            <div className="max-w-7xl mx-auto px-5 sm:px-8 py-14 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              <div className="lg:col-span-5 space-y-6">
                <h2 className="font-display text-2xl font-bold text-[#0C1C33]">
                  How Admissions Work
                </h2>
                <ol className="divide-y divide-slate-200 border-t border-b border-slate-200 text-sm">
                  <li className="py-4 flex gap-3.5">
                    <span className="font-mono-nums font-bold text-amber-700 shrink-0">01</span>
                    <div>
                      <p className="font-semibold text-[#0C1C33]">Send an enquiry or call</p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Share student name, class, and mobile number online or call {siteConfig.phone}.
                      </p>
                    </div>
                  </li>
                  <li className="py-4 flex gap-3.5">
                    <span className="font-mono-nums font-bold text-amber-700 shrink-0">02</span>
                    <div>
                      <p className="font-semibold text-[#0C1C33]">Campus visit &amp; interaction</p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Meet Principal {siteConfig.principalName} and check school vehicle route availability.
                      </p>
                    </div>
                  </li>
                  <li className="py-4 flex gap-3.5">
                    <span className="font-mono-nums font-bold text-amber-700 shrink-0">03</span>
                    <div>
                      <p className="font-semibold text-[#0C1C33]">Confirm enrollment</p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Bring birth certificate, passport-size photos, Aadhaar copy, and previous report card.
                      </p>
                    </div>
                  </li>
                </ol>
              </div>

              <div className="lg:col-span-7">
                <div className="rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 shadow-sm">
                  <h3 className="font-display text-xl font-bold text-[#0C1C33]">
                    Admission Enquiry Form
                  </h3>
                  <p className="text-sm text-slate-500 mt-1">
                    Our office will call you back with fee structure, timings, and transport details.
                  </p>

                  {submitted ? (
                    <div className="mt-6 p-6 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
                      <div className="flex items-center gap-2.5 text-emerald-800">
                        <CheckCircle2 className="w-5 h-5 shrink-0" />
                        <p className="font-semibold text-sm">
                          Thank you! Your admission enquiry has been received.
                        </p>
                      </div>
                      <p className="text-xs text-emerald-700">
                        We will reach out shortly. For immediate help call{' '}
                        <a href={`tel:${siteConfig.phone}`} className="font-bold underline">
                          {siteConfig.phone}
                        </a>
                        .
                      </p>
                      <button
                        type="button"
                        onClick={() => setSubmitted(false)}
                        className="min-h-[40px] px-4 py-2 rounded-lg bg-[#0C1C33] text-white text-xs font-semibold cursor-pointer"
                      >
                        Submit another enquiry
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleAdmissionSubmit} className="mt-6 space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Student Name *
                          </label>
                          <input
                            type="text"
                            required
                            minLength={2}
                            maxLength={80}
                            value={studentName}
                            onChange={(e) => setStudentName(e.target.value)}
                            placeholder="Child's full name"
                            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-sm focus:outline-none focus:border-[#0C1C33] focus:bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Parent / Guardian Name *
                          </label>
                          <input
                            type="text"
                            required
                            minLength={2}
                            maxLength={80}
                            value={parentName}
                            onChange={(e) => setParentName(e.target.value)}
                            placeholder="Parent's full name"
                            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-sm focus:outline-none focus:border-[#0C1C33] focus:bg-white"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Mobile Number *
                          </label>
                          <input
                            type="tel"
                            required
                            maxLength={20}
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder="10-digit mobile number"
                            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-sm font-mono-nums focus:outline-none focus:border-[#0C1C33] focus:bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Class Applying For *
                          </label>
                          <select
                            value={classApplying}
                            onChange={(e) => setClassApplying(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-sm focus:outline-none focus:border-[#0C1C33] focus:bg-white"
                          >
                            {CLASS_OPTIONS.map((cls) => (
                              <option key={cls} value={cls}>
                                {cls}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          checked={needsTransport}
                          onChange={(e) => setNeedsTransport(e.target.checked)}
                          className="rounded border-slate-300 text-[#0C1C33]"
                        />
                        <span>Interested in school vehicle transport facility</span>
                      </label>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Message (Optional)
                        </label>
                        <textarea
                          rows={3}
                          maxLength={400}
                          value={message}
                          onChange={(e) => setMessage(e.target.value)}
                          placeholder="Village/locality name, previous school, or Navodaya batch question..."
                          className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-sm focus:outline-none focus:border-[#0C1C33] focus:bg-white resize-none"
                        />
                      </div>

                      {submitError && (
                        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700 flex items-start gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>{submitError}</span>
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={submitting}
                        className="min-h-[46px] px-7 py-3 rounded-lg bg-[#E8B138] hover:bg-[#d9a22b] disabled:opacity-60 text-[#0C1C33] text-sm font-semibold cursor-pointer"
                      >
                        {submitting ? 'Sending enquiry...' : 'Send Admission Enquiry'}
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Class Fee Structure Table (Owner-managed) */}
          <section className="bg-white border-t border-slate-200">
            <div className="max-w-7xl mx-auto px-5 sm:px-8 py-14 sm:py-16 space-y-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
                  Academic Session {siteConfig.academicSession || '2026-27'}
                </p>
                <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#0C1C33]">
                  Fee Structure ({effectiveClasses})
                </h2>
              </div>
              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full text-left text-sm min-w-[600px]">
                  <thead>
                    <tr className="bg-[#0C1C33] text-white text-xs uppercase tracking-wider">
                      <th className="py-3.5 px-5 font-semibold">Class Group</th>
                      <th className="py-3.5 px-5 font-semibold">Admission Fee</th>
                      <th className="py-3.5 px-5 font-semibold">Monthly Tuition</th>
                      <th className="py-3.5 px-5 font-semibold">Annual Charge</th>
                      <th className="py-3.5 px-5 font-semibold">Transport</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {feeTable.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50">
                        <td className="py-3.5 px-5 font-semibold text-[#0C1C33]">
                          {row.classGroup}
                        </td>
                        <td className="py-3.5 px-5 font-mono-nums text-slate-700">
                          {formatINR(row.admissionFee)}
                        </td>
                        <td className="py-3.5 px-5 font-mono-nums font-bold text-[#0C1C33]">
                          {formatINR(row.monthlyTuition)}
                        </td>
                        <td className="py-3.5 px-5 font-mono-nums text-slate-700">
                          {formatINR(row.annualCharge)}
                        </td>
                        <td className="py-3.5 px-5 text-slate-600 text-xs">
                          {row.transportNote}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </main>
      )}

      {/* ==================== PAGE: CONTACT ==================== */}
      {activePage === 'contact' && (
        <main className="flex-1">
          <section className="bg-[#0C1C33] text-white">
            <div className="max-w-7xl mx-auto px-5 sm:px-8 py-14 sm:py-16 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#E8B138]">
                Contact Us
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
                Visit or Reach {schoolName}
              </h1>
              <p className="text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed">
                Parents are welcome to visit our campus in Garhia Balua, Ward No. 04, Purnia
                to meet teachers, inspect classrooms, and discuss admissions.
              </p>
            </div>
          </section>

          <section className="bg-[#F8FAFC]">
            <div className="max-w-7xl mx-auto px-5 sm:px-8 py-14 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-5 space-y-4">
                <div className="p-5 rounded-2xl bg-white border border-slate-200 flex items-start gap-3.5">
                  <MapPin className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      School Campus Address
                    </p>
                    <p className="font-semibold text-[#0C1C33] mt-0.5">{schoolName}</p>
                    <p className="text-xs text-slate-600">{campusLocation}</p>
                  </div>
                </div>
                <div className="p-5 rounded-2xl bg-white border border-slate-200 flex items-start gap-3.5">
                  <Phone className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Phone Helpline
                    </p>
                    <a
                      href={`tel:${siteConfig.phone}`}
                      className="font-mono-nums font-bold text-[#0C1C33] hover:text-amber-700 mt-0.5 block"
                    >
                      {siteConfig.phone}
                    </a>
                    <p className="text-xs text-slate-600">For admissions, transport &amp; fees</p>
                  </div>
                </div>
                <div className="p-5 rounded-2xl bg-white border border-slate-200 flex items-start gap-3.5">
                  <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Office Hours
                    </p>
                    <p className="font-semibold text-[#0C1C33] text-sm mt-0.5">
                      {siteConfig.officeHours}
                    </p>
                  </div>
                </div>
                <div className="p-5 rounded-2xl bg-white border border-slate-200 flex items-start gap-3.5">
                  <Mail className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Email
                    </p>
                    <a
                      href={`mailto:${siteConfig.email}`}
                      className="font-semibold text-[#0C1C33] text-sm hover:text-amber-700 break-all mt-0.5 block"
                    >
                      {siteConfig.email}
                    </a>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7">
                <div className="rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 shadow-sm">
                  <h2 className="font-display text-2xl font-bold text-[#0C1C33]">
                    Send a Message
                  </h2>
                  <p className="text-sm text-slate-500 mt-1">
                    Leave your phone number and question below, and our office staff will respond promptly.
                  </p>

                  {cSubmitted ? (
                    <div className="mt-6 p-6 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
                      <div className="flex items-center gap-2.5 text-emerald-800">
                        <CheckCircle2 className="w-5 h-5 shrink-0" />
                        <p className="font-semibold text-sm">Message sent! Thank you for contacting us.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCSubmitted(false)}
                        className="min-h-[40px] px-4 py-2 rounded-lg bg-[#0C1C33] text-white text-xs font-semibold cursor-pointer"
                      >
                        Send another message
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleContactSubmit} className="mt-6 space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Your Name *
                          </label>
                          <input
                            type="text"
                            required
                            minLength={2}
                            maxLength={80}
                            value={cName}
                            onChange={(e) => setCName(e.target.value)}
                            placeholder="Full name"
                            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-sm focus:outline-none focus:border-[#0C1C33] focus:bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Phone Number *
                          </label>
                          <input
                            type="tel"
                            required
                            maxLength={20}
                            value={cPhone}
                            onChange={(e) => setCPhone(e.target.value)}
                            placeholder="Mobile number"
                            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-sm font-mono-nums focus:outline-none focus:border-[#0C1C33] focus:bg-white"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Email (Optional)
                        </label>
                        <input
                          type="email"
                          maxLength={120}
                          value={cEmail}
                          onChange={(e) => setCEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-sm focus:outline-none focus:border-[#0C1C33] focus:bg-white"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Message *
                        </label>
                        <textarea
                          rows={4}
                          required
                          minLength={3}
                          maxLength={350}
                          value={cMessage}
                          onChange={(e) => setCMessage(e.target.value)}
                          placeholder="How can we help you?"
                          className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-sm focus:outline-none focus:border-[#0C1C33] focus:bg-white resize-none"
                        />
                      </div>

                      {cError && (
                        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700 flex items-start gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>{cError}</span>
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={cSubmitting}
                        className="min-h-[46px] px-7 py-3 rounded-lg bg-[#E8B138] hover:bg-[#d9a22b] disabled:opacity-60 text-[#0C1C33] text-sm font-semibold cursor-pointer"
                      >
                        {cSubmitting ? 'Sending...' : 'Send Message'}
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </div>
          </section>
        </main>
      )}

      {/* Footer — consistent across all pages matching screenshot */}
      <footer className="bg-[#0C1C33] text-slate-300 mt-auto">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-14 grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-4 space-y-3.5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full overflow-hidden bg-[#152a4a] flex items-center justify-center shrink-0">
                {!logoError ? (
                  <img
                    src={activeLogo}
                    alt={effectiveSchoolName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-xs font-bold text-[#E8B138]">NES</span>
                )}
              </div>
              <div>
                <p className="font-display text-base font-bold text-white">{effectiveSchoolName}</p>
                <p className="text-xs text-slate-400">{effectiveShortLocation}</p>
              </div>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed max-w-xs">
              {effectiveClasses} · {siteConfig.curriculumText}. Focused on spoken English,
              strong discipline, and Navodaya entrance readiness.
            </p>
            <div className="text-[11px] font-mono-nums text-slate-400 space-y-0.5 pt-1">
              <p>Registration No. : {siteConfig.registrationNo}</p>
              <p>U-DISE Code : {siteConfig.udiseCode}</p>
            </div>
          </div>

          <div className="md:col-span-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#E8B138]">
              Explore School
            </h3>
            <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-sm">
              <button
                type="button"
                onClick={() => navigateTo('home')}
                className="text-left text-slate-200 hover:text-[#E8B138] cursor-pointer"
              >
                Home
              </button>
              <button
                type="button"
                onClick={() => navigateTo('about')}
                className="text-left text-slate-200 hover:text-[#E8B138] cursor-pointer"
              >
                About Us
              </button>
              <button
                type="button"
                onClick={() => navigateTo('academics')}
                className="text-left text-slate-200 hover:text-[#E8B138] cursor-pointer"
              >
                Academics
              </button>
              <button
                type="button"
                onClick={() => navigateTo('campus')}
                className="text-left text-slate-200 hover:text-[#E8B138] cursor-pointer"
              >
                Campus Life
              </button>
              <button
                type="button"
                onClick={() => navigateTo('admissions')}
                className="text-left text-slate-200 hover:text-[#E8B138] cursor-pointer"
              >
                Admissions
              </button>
              <button
                type="button"
                onClick={() => navigateTo('contact')}
                className="text-left text-slate-200 hover:text-[#E8B138] cursor-pointer"
              >
                Contact
              </button>
              <button
                type="button"
                onClick={handlePortalClick}
                className="text-left text-slate-200 hover:text-[#E8B138] cursor-pointer"
              >
                Admin Portal
              </button>
              <button
                type="button"
                onClick={onOpenKiosk}
                className="text-left text-slate-200 hover:text-[#E8B138] inline-flex items-center gap-1 cursor-pointer"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Gate Kiosk</span>
              </button>
            </div>
          </div>

          <div className="md:col-span-4 space-y-2.5 text-sm">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#E8B138]">
              Campus Office
            </h3>
            <p className="text-slate-300 text-xs">{campusLocation}</p>
            <p className="text-xs">
              Phone:{' '}
              <a
                href={`tel:${siteConfig.phone}`}
                className="font-mono-nums font-bold text-white hover:text-[#E8B138]"
              >
                {siteConfig.phone}
              </a>
            </p>
            <p className="text-xs">
              Email:{' '}
              <a
                href={`mailto:${siteConfig.email}`}
                className="text-white hover:text-[#E8B138] break-all"
              >
                {siteConfig.email}
              </a>
            </p>
            <p className="text-xs text-slate-400">{siteConfig.officeHours}</p>
          </div>
        </div>

        <div className="border-t border-white/10">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span>© {new Date().getFullYear()} {schoolName}. All rights reserved.</span>
            <span>{campusLocation}</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
