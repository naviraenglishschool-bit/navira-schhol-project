import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  FileSpreadsheet,
  Globe,
  ImagePlus,
  Lock,
  Plus,
  Printer,
  Receipt,
  Save,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  AdmissionEnquiry,
  DEFAULT_SITE_FEE_TABLE,
  DEFAULT_SITE_LEADERS,
  FeeParticular,
  FeePaymentStatus,
  FeeReceipt,
  PublicSiteConfig,
  SCHOOL_LOGO_URL,
  SiteFeeRow,
  SiteGalleryCategory,
  SiteGalleryPost,
  SiteLeader,
} from '../types';
import { CreateFeeReceiptInput } from '../services/schoolData';
import { compressProfilePhoto } from '../utils/imageCompress';
import { amountInWords, formatINR } from '../utils/numberToWords';
import { exportFeeRecordsToExcel } from '../utils/feeExcel';
import { BulkFeeExcelPanel } from './BulkFeeExcelPanel';
import { FeeInvoiceModal } from './FeeInvoiceModal';

export type WebsiteManagerTab = 'fees' | 'leaders' | 'gallery' | 'school' | 'enquiries';
type ManagerTab = WebsiteManagerTab;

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

const CATEGORY_OPTIONS: Array<{ id: SiteGalleryCategory; label: string }> = [
  { id: 'classrooms', label: 'Classrooms' },
  { id: 'academics', label: 'Academics & Library' },
  { id: 'campus', label: 'Campus & Events' },
  { id: 'transport', label: 'Transport' },
];

const LEADER_ROLES: Array<SiteLeader['role']> = [
  'Director',
  'Principal',
  'Vice Principal',
  'Trustee',
];

interface OwnerWebsiteManagerCardProps {
  siteConfig: PublicSiteConfig;
  galleryPosts: SiteGalleryPost[];
  feeReceipts: FeeReceipt[];
  admissionEnquiries: AdmissionEnquiry[];
  onSaveSiteConfig: (config: PublicSiteConfig) => Promise<void>;
  onAddGalleryPost: (post: {
    title: string;
    category: SiteGalleryCategory;
    caption: string;
    imageUrl: string;
  }) => Promise<void>;
  onUpdateGalleryPost: (
    postId: string,
    updates: {
      title: string;
      category: SiteGalleryCategory;
      caption: string;
      imageUrl: string;
    },
  ) => Promise<void>;
  onDeleteGalleryPost: (postId: string) => Promise<void>;
  onCreateFeeReceipt: (input: CreateFeeReceiptInput) => Promise<FeeReceipt>;
  onBulkCreateFeeReceipts?: (
    inputs: CreateFeeReceiptInput[],
    onProgress?: (saved: number, total: number) => void,
  ) => Promise<FeeReceipt[]>;
  onUpdateFeeReceiptPayment: (receipt: FeeReceipt, newAmountPaid: number) => Promise<void>;
  onUpdateFeeReceiptClass?: (
    receipt: FeeReceipt,
    studentClass: string,
    section?: string,
  ) => Promise<void>;
  onBulkUpdateFeeReceiptsClass?: (
    receipts: FeeReceipt[],
    studentClass: string,
    section?: string,
  ) => Promise<void>;
  onDeleteFeeReceipt: (receiptId: string) => Promise<void>;
  onDeleteAllFeeReceipts?: (onProgress?: (deleted: number, total: number) => void) => Promise<number>;
  onUpdateEnquiryStatus?: (
    enquiryId: string,
    status: 'new' | 'contacted' | 'enrolled',
  ) => Promise<void>;
  onDeleteEnquiry?: (enquiryId: string) => Promise<void>;
  onPreviewWebsite?: () => void;
  controlledTab?: WebsiteManagerTab;
  onTabChange?: (tab: WebsiteManagerTab) => void;
  standalone?: boolean;
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');
}

function formatReceiptDate(dateStr?: string): string {
  if (!dateStr) return '';
  return dateStr;
}

export const OwnerWebsiteManagerCard: React.FC<OwnerWebsiteManagerCardProps> = ({
  siteConfig,
  galleryPosts,
  feeReceipts,
  admissionEnquiries,
  onSaveSiteConfig,
  onAddGalleryPost,
  onUpdateGalleryPost,
  onDeleteGalleryPost,
  onCreateFeeReceipt,
  onBulkCreateFeeReceipts,
  onUpdateFeeReceiptPayment,
  onUpdateFeeReceiptClass,
  onBulkUpdateFeeReceiptsClass,
  onDeleteFeeReceipt,
  onDeleteAllFeeReceipts,
  onUpdateEnquiryStatus,
  onDeleteEnquiry,
  onPreviewWebsite,
  controlledTab,
  onTabChange,
  standalone = false,
}) => {
  const [internalTab, setInternalTab] = useState<ManagerTab>(controlledTab || 'fees');
  const activeTab = controlledTab ?? internalTab;
  const setActiveTab = (tab: ManagerTab) => {
    setInternalTab(tab);
    if (onTabChange) onTabChange(tab);
  };
  const [form, setForm] = useState<PublicSiteConfig>(siteConfig);
  const [savingConfig, setSavingConfig] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setForm({
      ...siteConfig,
      leaders:
        siteConfig.leaders && siteConfig.leaders.length > 0
          ? siteConfig.leaders
          : DEFAULT_SITE_LEADERS,
      feeTable:
        siteConfig.feeTable && siteConfig.feeTable.length > 0
          ? siteConfig.feeTable
          : DEFAULT_SITE_FEE_TABLE,
    });
  }, [siteConfig]);

  // ---------- Fee Receipt State ----------
  const todayStr = new Date().toISOString().slice(0, 10);
  const defaultPeriod = new Date().toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });
  const [fStudent, setFStudent] = useState('');
  const [fParent, setFParent] = useState('');
  const [fClass, setFClass] = useState('Class V');
  const [fSection, setFSection] = useState('A');
  const [fAdmNo, setFAdmNo] = useState('');
  const [fPhone, setFPhone] = useState('');
  const [fPeriod, setFPeriod] = useState(defaultPeriod);
  const [fParticulars, setFParticulars] = useState<FeeParticular[]>([
    { label: 'Monthly Tuition Fee', amount: 850 },
    { label: 'School Vehicle / Transport Fee', amount: 500 },
  ]);
  const [fDiscount, setFDiscount] = useState('0');
  const [fMode, setFMode] = useState<'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque'>('Cash');
  const [fStatus, setFStatus] = useState<FeePaymentStatus>('paid');
  const [fPartialPaid, setFPartialPaid] = useState('0');
  const [fDate, setFDate] = useState(todayStr);
  const [fRef, setFRef] = useState('');
  const [fRemarks, setFRemarks] = useState('Fee payment received with thanks.');
  const [creatingReceipt, setCreatingReceipt] = useState(false);

  const [feeFilter, setFeeFilter] = useState<'all' | 'paid' | 'due' | 'zero'>('all');
  const [feeSearch, setFeeSearch] = useState('');
  const [editingPaidId, setEditingPaidId] = useState<string | null>(null);
  const [editingPaidValue, setEditingPaidValue] = useState('');
  const [feeClassFilter, setFeeClassFilter] = useState<string>('all');
  const [selectedFeeIds, setSelectedFeeIds] = useState<string[]>([]);
  const [bulkClassTarget, setBulkClassTarget] = useState<string>('Class I');
  const [bulkSectionTarget, setBulkSectionTarget] = useState<string>('');
  const [applyingBulkClass, setApplyingBulkClass] = useState(false);
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [editingClassValue, setEditingClassValue] = useState<string>('Class I');
  const [editingSectionValue, setEditingSectionValue] = useState<string>('A');
  const [activeInvoice, setActiveInvoice] = useState<FeeReceipt | null>(null);
  const [confirmClearAllFees, setConfirmClearAllFees] = useState(false);
  const [clearingAllFees, setClearingAllFees] = useState(false);
  const [clearProgress, setClearProgress] = useState<{ deleted: number; total: number } | null>(null);

  // ---------- New Leader Composer State ----------
  const [newLeaderName, setNewLeaderName] = useState('');
  const [newLeaderRole, setNewLeaderRole] = useState<SiteLeader['role']>('Director');
  const [newLeaderQual, setNewLeaderQual] = useState('');
  const [newLeaderMsg, setNewLeaderMsg] = useState('');
  const [newLeaderPhoto, setNewLeaderPhoto] = useState('');

  // ---------- Gallery Composer & Inline Edits State ----------
  const [postTitle, setPostTitle] = useState('');
  const [postCategory, setPostCategory] = useState<SiteGalleryCategory>('campus');
  const [postCaption, setPostCaption] = useState('');
  const [postImage, setPostImage] = useState('');
  const [addingPost, setAddingPost] = useState(false);
  const [galleryDrafts, setGalleryDrafts] = useState<Record<string, SiteGalleryPost>>({});
  const [savingGallery, setSavingGallery] = useState(false);

  useEffect(() => {
    const next: Record<string, SiteGalleryPost> = {};
    for (const p of galleryPosts) next[p.id] = { ...p };
    setGalleryDrafts(next);
  }, [galleryPosts]);

  // Computed fee totals
  const draftGross = fParticulars.reduce((sum, p) => sum + Math.max(0, Number(p.amount) || 0), 0);
  const draftDiscount = Math.max(0, Math.min(draftGross, Math.round(Number(fDiscount) || 0)));
  const draftTotal = Math.max(0, draftGross - draftDiscount);
  const draftPaid =
    fStatus === 'paid'
      ? draftTotal
      : fStatus === 'unpaid'
        ? 0
        : Math.max(0, Math.min(draftTotal, Math.round(Number(fPartialPaid) || 0)));
  const draftDue = Math.max(0, draftTotal - draftPaid);

  const feeStats = useMemo(() => {
    const totalBilled = feeReceipts.reduce((s, r) => s + r.totalFee, 0);
    const totalPaid = feeReceipts.reduce((s, r) => s + r.amountPaid, 0);
    const totalDue = feeReceipts.reduce((s, r) => s + r.dueAmount, 0);
    const doneCount = feeReceipts.filter((r) => r.status === 'paid').length;
    const pendingCount = feeReceipts.filter((r) => r.dueAmount > 0).length;
    const zeroCount = feeReceipts.filter((r) => r.amountPaid === 0).length;
    return { totalBilled, totalPaid, totalDue, doneCount, pendingCount, zeroCount };
  }, [feeReceipts]);

  const filteredReceipts = useMemo(() => {
    const q = feeSearch.trim().toLowerCase();
    return feeReceipts.filter((r) => {
      if (feeFilter === 'paid' && r.status !== 'paid') return false;
      if (feeFilter === 'due' && r.dueAmount <= 0) return false;
      if (feeFilter === 'zero' && r.amountPaid > 0) return false;
      if (feeClassFilter !== 'all' && r.studentClass !== feeClassFilter) return false;
      if (!q) return true;
      return (
        r.studentName.toLowerCase().includes(q) ||
        r.parentName.toLowerCase().includes(q) ||
        r.parentPhone.toLowerCase().includes(q) ||
        r.receiptNo.toLowerCase().includes(q) ||
        r.admissionNo.toLowerCase().includes(q) ||
        r.studentClass.toLowerCase().includes(q)
      );
    });
  }, [feeReceipts, feeFilter, feeClassFilter, feeSearch]);

  const availableClassOptions = useMemo(() => {
    const set = new Set<string>(CLASS_OPTIONS);
    feeReceipts.forEach((r) => {
      if (r.studentClass) set.add(r.studentClass);
    });
    return Array.from(set);
  }, [feeReceipts]);

  const allFilteredSelected =
    filteredReceipts.length > 0 &&
    filteredReceipts.every((r) => selectedFeeIds.includes(r.id));

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const visibleIds = new Set(filteredReceipts.map((r) => r.id));
      setSelectedFeeIds((prev) => prev.filter((id) => !visibleIds.has(id)));
    } else {
      setSelectedFeeIds((prev) => {
        const next = new Set(prev);
        filteredReceipts.forEach((r) => next.add(r.id));
        return Array.from(next);
      });
    }
  };

  const toggleSelectOneFee = (id: string) => {
    setSelectedFeeIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const showSuccess = (text: string) => {
    setErr(null);
    setMsg(text);
  };
  const showError = (error: unknown, fallback: string) => {
    setMsg(null);
    setErr(error instanceof Error ? error.message : fallback);
  };

  const persistConfig = async (nextConfig: PublicSiteConfig, successText: string) => {
    setSavingConfig(true);
    setMsg(null);
    setErr(null);
    try {
      await onSaveSiteConfig(nextConfig);
      setForm(nextConfig);
      showSuccess(successText);
    } catch (error) {
      showError(error, 'Unable to save website settings.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleGenerateReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingReceipt(true);
    setMsg(null);
    setErr(null);
    try {
      const year = new Date().getFullYear();
      const seq = String(feeReceipts.length + 1).padStart(4, '0');
      const receiptNo = `NES-${year}-${seq}`;
      const admNo = fAdmNo.trim() || `NES/${String(year).slice(2)}/${100 + feeReceipts.length + 1}`;
      const created = await onCreateFeeReceipt({
        receiptNo,
        studentName: fStudent.trim(),
        parentName: fParent.trim(),
        studentClass: fClass,
        section: fSection.trim() || 'A',
        admissionNo: admNo,
        parentPhone: fPhone.trim(),
        feePeriod: fPeriod.trim(),
        particulars: fParticulars,
        discount: draftDiscount,
        amountPaid: draftPaid,
        paymentMode: fMode,
        status: fStatus,
        paymentDate: fDate,
        transactionRef: fRef.trim(),
        remarks: fRemarks.trim(),
      });
      setFStudent('');
      setFParent('');
      setFAdmNo('');
      setFPhone('');
      setFDiscount('0');
      setFPartialPaid('0');
      setFRef('');
      showSuccess(`Fee receipt ${created.receiptNo} saved.`);
      setActiveInvoice(created);
    } catch (error) {
      showError(error, 'Could not create fee receipt.');
    } finally {
      setCreatingReceipt(false);
    }
  };

  const handleUploadCompressed = async (file: File | undefined, onDone: (dataUrl: string) => void) => {
    if (!file) return;
    try {
      const dataUrl = await compressProfilePhoto(file);
      onDone(dataUrl);
    } catch (error) {
      showError(error, 'Could not process image.');
    }
  };

  const handleAddLeader = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLeaderName.trim()) return;
    const leader: SiteLeader = {
      id: `leader_${Date.now()}`,
      fullName: newLeaderName.trim(),
      role: newLeaderRole,
      designation: newLeaderQual.trim() || newLeaderRole,
      initials: getInitials(newLeaderName) || 'LD',
      message: newLeaderMsg.trim(),
      photoUrl: newLeaderPhoto,
      showOnHome: true,
    };
    const nextConfig: PublicSiteConfig = {
      ...form,
      leaders: [...form.leaders, leader],
    };
    await persistConfig(nextConfig, `${leader.fullName} added to Leadership Directory.`);
    setNewLeaderName('');
    setNewLeaderQual('');
    setNewLeaderMsg('');
    setNewLeaderPhoto('');
  };

  const handleAddGalleryPostSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postTitle.trim()) return;
    setAddingPost(true);
    setMsg(null);
    setErr(null);
    try {
      await onAddGalleryPost({
        title: postTitle.trim(),
        category: postCategory,
        caption: postCaption.trim(),
        imageUrl: postImage,
      });
      setPostTitle('');
      setPostCaption('');
      setPostImage('');
      showSuccess('Photo added to the Campus Life gallery.');
    } catch (error) {
      showError(error, 'Could not add gallery photo.');
    } finally {
      setAddingPost(false);
    }
  };

  const handleSaveAllGalleryEdits = async () => {
    setSavingGallery(true);
    setMsg(null);
    setErr(null);
    try {
      for (const orig of galleryPosts) {
        const draft = galleryDrafts[orig.id];
        if (!draft) continue;
        if (
          draft.title !== orig.title ||
          draft.category !== orig.category ||
          draft.caption !== orig.caption ||
          draft.imageUrl !== orig.imageUrl
        ) {
          await onUpdateGalleryPost(orig.id, {
            title: draft.title,
            category: draft.category,
            caption: draft.caption,
            imageUrl: draft.imageUrl,
          });
        }
      }
      showSuccess('Gallery captions and photos saved.');
    } catch (error) {
      showError(error, 'Could not save gallery updates.');
    } finally {
      setSavingGallery(false);
    }
  };

  const updateFeeRow = (id: string, patch: Partial<SiteFeeRow>) => {
    setForm((prev) => ({
      ...prev,
      feeTable: prev.feeTable.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    }));
  };

  const newEnquiryCount = admissionEnquiries.filter((e) => e.status === 'new').length;
  const activeLogo = form.logoPhoto || SCHOOL_LOGO_URL;

  const tabs: Array<{ id: ManagerTab; label: string }> = [
    { id: 'fees', label: 'Fee Receipt & Invoice' },
    { id: 'leaders', label: 'Directors & Principals' },
    { id: 'gallery', label: 'Photos & Gallery' },
    { id: 'school', label: 'School & Hero Details' },
    { id: 'enquiries', label: `Enquiries (${newEnquiryCount}) & Fees` },
  ];

  return (
    <div
      className={
        standalone
          ? 'space-y-5 no-print'
          : 'pt-4 border-t border-slate-100 dark:border-slate-800 space-y-5 no-print'
      }
    >
      {/* Navy Administration Console Header */}
      <div className="rounded-2xl overflow-hidden bg-[#0C1C33] text-white shadow-sm border border-[#1a3356]">
        <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#E8B138]">
                Administration Console
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-semibold text-white">
                <Lock className="w-2.5 h-2.5 text-[#E8B138]" />
                Owner Only
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-extrabold tracking-tight mt-0.5">
              {form.schoolName || 'Navira English School'} — Website &amp; Fee Control
            </h3>
          </div>
          {onPreviewWebsite && (
            <button
              type="button"
              onClick={onPreviewWebsite}
              className="min-h-[38px] px-4 py-1.5 rounded-lg border border-white/25 hover:bg-white/10 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[#E8B138]" />
              <span>View Public Website</span>
            </button>
          )}
        </div>

        {/* 5 Tabs */}
        <div className="px-5 pb-4 flex flex-wrap gap-2">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setMsg(null);
                  setErr(null);
                }}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#E8B138] text-[#0C1C33]'
                    : 'bg-[#162a47] text-slate-200 hover:bg-[#1e375d] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Feedback Alerts */}
      {msg && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}
      {err && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{err}</span>
        </div>
      )}

      {/* ==================== TAB 1: FEE RECEIPT & INVOICE ==================== */}
      {activeTab === 'fees' && (
        <div className="space-y-5">
          {/* 3 Summary KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Total Fee Billed ({feeReceipts.length} Receipts)
              </p>
              <p className="text-2xl font-extrabold font-mono-nums text-[#0C1C33] dark:text-white mt-1">
                {formatINR(feeStats.totalBilled)}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Money Given by Parents ({feeStats.doneCount} Done)
              </p>
              <p className="text-2xl font-extrabold font-mono-nums text-emerald-700 dark:text-emerald-400 mt-1">
                {formatINR(feeStats.totalPaid)}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Payment Not Done / Due ({feeStats.pendingCount} Pending)
              </p>
              <p className="text-2xl font-extrabold font-mono-nums text-rose-600 dark:text-rose-400 mt-1">
                {formatINR(feeStats.totalDue)}
              </p>
            </div>
          </div>

          {/* Bulk Excel Import & Export */}
          {onBulkCreateFeeReceipts && (
            <BulkFeeExcelPanel
              siteConfig={form}
              feeReceipts={feeReceipts}
              defaultPeriod={defaultPeriod}
              onBulkCreateFeeReceipts={onBulkCreateFeeReceipts}
              onSuccess={showSuccess}
              onError={showError}
            />
          )}

          {/* Create Fee Receipt Form */}
          <form
            onSubmit={handleGenerateReceipt}
            className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
          >
            <div className="flex items-start gap-2.5">
              <Receipt className="w-5 h-5 text-[#E8B138] mt-0.5 shrink-0" />
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Create Fee Receipt / Payment Done Invoice
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Generates an official numbered invoice printable for students &amp; parents.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                  Student Name *
                </label>
                <input
                  type="text"
                  required
                  value={fStudent}
                  onChange={(e) => setFStudent(e.target.value)}
                  placeholder="e.g. Aarav Kumar"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                  Parent / Guardian Name *
                </label>
                <input
                  type="text"
                  required
                  value={fParent}
                  onChange={(e) => setFParent(e.target.value)}
                  placeholder="e.g. Rajesh Kumar"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                    Class *
                  </label>
                  <select
                    value={fClass}
                    onChange={(e) => setFClass(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                  >
                    {CLASS_OPTIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                    Section
                  </label>
                  <input
                    type="text"
                    maxLength={8}
                    value={fSection}
                    onChange={(e) => setFSection(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                  Admission No.
                </label>
                <input
                  type="text"
                  value={fAdmNo}
                  onChange={(e) => setFAdmNo(e.target.value)}
                  placeholder="Auto if blank"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                  Parent Phone
                </label>
                <input
                  type="text"
                  value={fPhone}
                  onChange={(e) => setFPhone(e.target.value)}
                  placeholder="10-digit mobile"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                  Fee Month / Period
                </label>
                <input
                  type="text"
                  value={fPeriod}
                  onChange={(e) => setFPeriod(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                />
              </div>
            </div>

            {/* Particulars */}
            <div className="space-y-2 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Fee Particulars (INR)
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setFParticulars((p) => [...p, { label: 'Admission Fee', amount: 800 }])
                    }
                    className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    + Admission
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setFParticulars((p) => [...p, { label: 'Examination Fee', amount: 300 }])
                    }
                    className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    + Exam Fee
                  </button>
                  <button
                    type="button"
                    onClick={() => setFParticulars((p) => [...p, { label: 'Other Charge', amount: 0 }])}
                    className="px-2.5 py-1 rounded-md bg-[#0C1C33] text-white text-[11px] font-semibold hover:bg-[#173056] cursor-pointer"
                  >
                    + Custom Row
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {fParticulars.map((row, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={row.label}
                      onChange={(e) =>
                        setFParticulars((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item)),
                        )
                      }
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                      placeholder="Particular description"
                    />
                    <input
                      type="number"
                      min={0}
                      value={row.amount}
                      onChange={(e) =>
                        setFParticulars((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, amount: Number(e.target.value) || 0 } : item,
                          ),
                        )
                      }
                      className="w-24 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono-nums text-right"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setFParticulars((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev))
                      }
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      aria-label="Remove row"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                  Discount (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={fDiscount}
                  onChange={(e) => setFDiscount(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                  Payment Mode
                </label>
                <select
                  value={fMode}
                  onChange={(e) =>
                    setFMode(e.target.value as 'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque')
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cheque">Cheque</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                  Status
                </label>
                <select
                  value={fStatus}
                  onChange={(e) => setFStatus(e.target.value as FeePaymentStatus)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                >
                  <option value="paid">Payment Done (Full Paid)</option>
                  <option value="partial">Partial Payment</option>
                  <option value="unpaid">Payment Not Done (Due)</option>
                </select>
              </div>
            </div>

            {fStatus === 'partial' && (
              <div className="sm:w-1/3">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                  Amount Given by Parent (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  max={draftTotal}
                  value={fPartialPaid}
                  onChange={(e) => setFPartialPaid(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-amber-400 bg-amber-50/50 dark:bg-amber-950/30 text-xs font-mono-nums font-bold"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                  Payment Date
                </label>
                <input
                  type="date"
                  value={fDate}
                  onChange={(e) => setFDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                  Transaction Ref / Receipt Note
                </label>
                <input
                  type="text"
                  value={fRef}
                  onChange={(e) => setFRef(e.target.value)}
                  placeholder="UPI ID / Counter Ref"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                Remarks on Invoice
              </label>
              <input
                type="text"
                value={fRemarks}
                onChange={(e) => setFRemarks(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
              />
            </div>

            {/* Live Totals Preview */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div>
                  <p className="text-[10px] font-semibold text-slate-500">Total Fee</p>
                  <p className="text-sm font-extrabold font-mono-nums text-slate-900 dark:text-white">
                    {formatINR(draftTotal)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold text-emerald-700">Given by Parent</p>
                  <p className="text-sm font-extrabold font-mono-nums text-emerald-700 dark:text-emerald-400">
                    {formatINR(draftPaid)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold text-rose-600">Not Done (Due)</p>
                  <p className="text-sm font-extrabold font-mono-nums text-rose-600 dark:text-rose-400">
                    {formatINR(draftDue)}
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 pt-1 border-t border-slate-200 dark:border-slate-800">
                <span className="font-semibold">Paid in words:</span> {amountInWords(draftPaid)}
              </p>
            </div>

            <button
              type="submit"
              disabled={creatingReceipt}
              className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-[#E8B138] hover:bg-[#d9a22b] disabled:opacity-60 text-[#0C1C33] text-xs font-extrabold transition-colors cursor-pointer"
            >
              {creatingReceipt ? 'Generating Receipt...' : 'Generate Fee Receipt & Open Invoice'}
            </button>
          </form>

          {/* Student & Parent Fee Records */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Student &amp; Parent Fee Records ({feeReceipts.length})
                </h4>
                <p className="text-[11px] text-slate-500">
                  Track how much parents have given, remaining unpaid dues, and print invoices.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:flex-none sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={feeSearch}
                    onChange={(e) => setFeeSearch(e.target.value)}
                    placeholder="Search student, parent, phone, receipt"
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                  />
                </div>
                <button
                  type="button"
                  disabled={filteredReceipts.length === 0}
                  onClick={() =>
                    exportFeeRecordsToExcel({
                      siteConfig: form,
                      receipts: filteredReceipts,
                      filterLabel:
                        feeFilter === 'all' && !feeSearch.trim()
                          ? 'All Records'
                          : `Filtered (${filteredReceipts.length})`,
                    })
                  }
                  className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Excel</span>
                </button>
                {onDeleteAllFeeReceipts && feeReceipts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setConfirmClearAllFees(true)}
                    className="px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/70 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove All</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', label: `All (${feeReceipts.length})` },
                    { id: 'paid', label: `Payment Done (${feeStats.doneCount})` },
                    { id: 'due', label: `Payment Not Done (${feeStats.pendingCount})` },
                    { id: 'zero', label: `₹0 Paid / Unpaid (${feeStats.zeroCount})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFeeFilter(f.id)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      feeFilter === f.id
                        ? 'bg-[#0C1C33] text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <select
                value={feeClassFilter}
                onChange={(e) => setFeeClassFilter(e.target.value)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] font-semibold"
                aria-label="Filter by class"
              >
                <option value="all">All Classes</option>
                {availableClassOptions.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </div>

            {/* Bulk Manual Class Assignment Toolbar */}
            {onBulkUpdateFeeReceiptsClass && filteredReceipts.length > 0 && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allFilteredSelected}
                    onChange={toggleSelectAllFiltered}
                    className="w-4 h-4 rounded border-slate-300 accent-[#0C1C33]"
                  />
                  <span>
                    Select All ({selectedFeeIds.length} selected)
                  </span>
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={bulkClassTarget}
                    onChange={(e) => setBulkClassTarget(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                  >
                    {CLASS_OPTIONS.map((cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    maxLength={10}
                    value={bulkSectionTarget}
                    onChange={(e) => setBulkSectionTarget(e.target.value)}
                    placeholder="Sec (keep)"
                    className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                  <button
                    type="button"
                    disabled={selectedFeeIds.length === 0 || applyingBulkClass}
                    onClick={async () => {
                      const targets = feeReceipts.filter((r) => selectedFeeIds.includes(r.id));
                      if (targets.length === 0) return;
                      setApplyingBulkClass(true);
                      try {
                        await onBulkUpdateFeeReceiptsClass(
                          targets,
                          bulkClassTarget,
                          bulkSectionTarget.trim() || undefined,
                        );
                        setSelectedFeeIds([]);
                        setBulkSectionTarget('');
                        showSuccess(
                          `Updated class to ${bulkClassTarget} for ${targets.length} student(s).`,
                        );
                      } catch (error) {
                        showError(error, 'Could not update student classes.');
                      } finally {
                        setApplyingBulkClass(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#0C1C33] hover:bg-[#173056] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {applyingBulkClass ? 'Updating...' : 'Apply Class'}
                  </button>
                  {selectedFeeIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedFeeIds([])}
                      className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            )}

            {filteredReceipts.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200/70 dark:border-slate-800">
                No fee receipts match this filter yet.
              </p>
            ) : (
              <div className="space-y-3">
                {filteredReceipts.map((r) => (
                  <div
                    key={r.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        {onBulkUpdateFeeReceiptsClass && (
                          <input
                            type="checkbox"
                            checked={selectedFeeIds.includes(r.id)}
                            onChange={() => toggleSelectOneFee(r.id)}
                            className="mt-1 w-4 h-4 rounded border-slate-300 accent-[#0C1C33] shrink-0"
                            aria-label={`Select ${r.studentName}`}
                          />
                        )}
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold">
                            <span className="font-mono-nums text-slate-600 dark:text-slate-400">
                              {r.receiptNo}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded uppercase tracking-wider ${
                                r.status === 'paid'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : r.status === 'partial'
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                    : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                              }`}
                            >
                              {r.status === 'paid'
                                ? 'Payment Done'
                                : r.status === 'partial'
                                  ? 'Partial Payment'
                                  : 'Payment Not Done'}
                            </span>
                            <span className="text-slate-400 font-mono-nums">
                              {formatReceiptDate(r.paymentDate)}
                            </span>
                          </div>
                          <p className="text-sm font-bold text-slate-900 dark:text-white">
                            {r.studentName} · {r.studentClass} ({r.section || 'A'}) · {r.admissionNo}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Parent: {r.parentName}
                            {r.parentPhone ? ` · ${r.parentPhone}` : ''}
                            {r.feePeriod ? ` · ${r.feePeriod}` : ''} · {r.paymentMode}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {onUpdateFeeReceiptClass && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingClassId(r.id);
                              setEditingClassValue(r.studentClass || 'Class I');
                              setEditingSectionValue(r.section || 'A');
                              setEditingPaidId(null);
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold cursor-pointer"
                          >
                            Edit Class
                          </button>
                        )}
                        {r.dueAmount > 0 && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPaidId(r.id);
                                setEditingPaidValue(String(r.amountPaid));
                                setEditingClassId(null);
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold cursor-pointer"
                            >
                              Update Paid ₹
                            </button>
                            <button
                              type="button"
                              onClick={() => void onUpdateFeeReceiptPayment(r, r.totalFee)}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Mark Full Paid
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveInvoice(r)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#0C1C33] hover:bg-[#173056] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Printer className="w-3 h-3" />
                          <span>Invoice</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteFeeReceipt(r.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          title="Delete receipt"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {editingClassId === r.id && onUpdateFeeReceiptClass && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          Class:
                        </span>
                        <select
                          value={editingClassValue}
                          onChange={(e) => setEditingClassValue(e.target.value)}
                          className="px-2.5 py-1 rounded-lg border border-amber-400 bg-white dark:bg-slate-900 text-xs font-semibold"
                        >
                          {!CLASS_OPTIONS.includes(editingClassValue) && (
                            <option value={editingClassValue}>{editingClassValue}</option>
                          )}
                          {CLASS_OPTIONS.map((cls) => (
                            <option key={cls} value={cls}>
                              {cls}
                            </option>
                          ))}
                        </select>
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          Sec:
                        </span>
                        <input
                          type="text"
                          maxLength={10}
                          value={editingSectionValue}
                          onChange={(e) => setEditingSectionValue(e.target.value)}
                          className="w-16 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-center"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await onUpdateFeeReceiptClass(
                                r,
                                editingClassValue,
                                editingSectionValue.trim() || 'A',
                              );
                              setEditingClassId(null);
                              showSuccess(
                                `Updated class for ${r.studentName} to ${editingClassValue} (${editingSectionValue.trim() || 'A'}).`,
                              );
                            } catch (error) {
                              showError(error, 'Could not update class.');
                            }
                          }}
                          className="px-3 py-1 rounded-lg bg-[#0C1C33] text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Save Class
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingClassId(null)}
                          className="px-2.5 py-1 rounded-lg border border-slate-300 text-[11px] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}

                    {editingPaidId === r.id && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          New Total Paid (₹):
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={r.totalFee}
                          value={editingPaidValue}
                          onChange={(e) => setEditingPaidValue(e.target.value)}
                          className="w-28 px-2.5 py-1 rounded-lg border border-amber-400 bg-white dark:bg-slate-900 text-xs font-mono-nums"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            await onUpdateFeeReceiptPayment(r, Number(editingPaidValue) || 0);
                            setEditingPaidId(null);
                            showSuccess(`Updated payment for ${r.studentName}.`);
                          }}
                          className="px-3 py-1 rounded-lg bg-teal-700 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingPaidId(null)}
                          className="px-2.5 py-1 rounded-lg border border-slate-300 text-[11px] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                      <div>
                        <p className="text-[10px] text-slate-500">Total Fee</p>
                        <p className="font-bold font-mono-nums text-slate-900 dark:text-white">
                          {formatINR(r.totalFee)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-emerald-700">Given by Parent</p>
                        <p className="font-bold font-mono-nums text-emerald-700 dark:text-emerald-400">
                          {formatINR(r.amountPaid)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-rose-600">Not Done (Due)</p>
                        <p className="font-bold font-mono-nums text-rose-600 dark:text-rose-400">
                          {formatINR(r.dueAmount)}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 2: DIRECTORS & PRINCIPALS ==================== */}
      {activeTab === 'leaders' && (
        <div className="space-y-5">
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Edit Directors &amp; Principals
                </h4>
                <p className="text-[11px] text-slate-500">
                  Upload photos, edit names, designations, and messages displayed on Home and About.
                </p>
              </div>
              <button
                type="button"
                disabled={savingConfig}
                onClick={() => void persistConfig(form, 'Leadership directory saved live.')}
                className="min-h-[38px] px-4 py-1.5 rounded-lg bg-[#0C1C33] hover:bg-[#173056] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingConfig ? 'Saving...' : 'Save Leadership Changes'}</span>
              </button>
            </div>

            <div className="space-y-4">
              {form.leaders.map((leader, idx) => (
                <div
                  key={leader.id}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {leader.photoUrl ? (
                        <img
                          src={leader.photoUrl}
                          alt={leader.fullName}
                          className="w-12 h-12 rounded-full object-cover border-2 border-[#E8B138]"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-full bg-[#0C1C33] text-[#E8B138] font-bold text-sm flex items-center justify-center border-2 border-[#E8B138]">
                          {leader.initials || getInitials(leader.fullName) || 'LD'}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                          <Camera className="w-3 h-3" />
                          <span>Upload Photo</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              void handleUploadCompressed(e.target.files?.[0], (dataUrl) => {
                                setForm((prev) => ({
                                  ...prev,
                                  leaders: prev.leaders.map((l, i) =>
                                    i === idx ? { ...l, photoUrl: dataUrl } : l,
                                  ),
                                }));
                              });
                              e.target.value = '';
                            }}
                          />
                        </label>
                        {leader.photoUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setForm((prev) => ({
                                ...prev,
                                leaders: prev.leaders.map((l, i) =>
                                  i === idx ? { ...l, photoUrl: '' } : l,
                                ),
                              }))
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            Remove Photo
                          </button>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          leaders: prev.leaders.filter((_, i) => i !== idx),
                        }))
                      }
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      title="Remove leader"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="lg:col-span-2">
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Full Name
                      </label>
                      <input
                        type="text"
                        value={leader.fullName}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            leaders: prev.leaders.map((l, i) =>
                              i === idx ? { ...l, fullName: e.target.value } : l,
                            ),
                          }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Role
                      </label>
                      <select
                        value={leader.role}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            leaders: prev.leaders.map((l, i) =>
                              i === idx ? { ...l, role: e.target.value as SiteLeader['role'] } : l,
                            ),
                          }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      >
                        {LEADER_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Initials
                      </label>
                      <input
                        type="text"
                        maxLength={4}
                        value={leader.initials}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            leaders: prev.leaders.map((l, i) =>
                              i === idx ? { ...l, initials: e.target.value.toUpperCase() } : l,
                            ),
                          }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                      Designation / Qualification
                    </label>
                    <input
                      type="text"
                      value={leader.designation}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          leaders: prev.leaders.map((l, i) =>
                            i === idx ? { ...l, designation: e.target.value } : l,
                          ),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                      Message
                    </label>
                    <textarea
                      rows={3}
                      maxLength={500}
                      value={leader.message}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          leaders: prev.leaders.map((l, i) =>
                            i === idx ? { ...l, message: e.target.value } : l,
                          ),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs resize-none"
                    />
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={leader.showOnHome}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          leaders: prev.leaders.map((l, i) =>
                            i === idx ? { ...l, showOnHome: e.target.checked } : l,
                          ),
                        }))
                      }
                      className="rounded border-slate-300"
                    />
                    <span>Show on Home page Leadership section</span>
                  </label>
                </div>
              ))}
            </div>
          </div>

          {/* Add New Director or Principal */}
          <form
            onSubmit={handleAddLeader}
            className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
          >
            <h4 className="text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#E8B138]" />
              <span>Add New Director or Principal</span>
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={newLeaderName}
                  onChange={(e) => setNewLeaderName(e.target.value)}
                  placeholder="e.g. Dr. Rakesh Mishra"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Role *
                </label>
                <select
                  value={newLeaderRole}
                  onChange={(e) => setNewLeaderRole(e.target.value as SiteLeader['role'])}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                >
                  {LEADER_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Qualification
                </label>
                <input
                  type="text"
                  value={newLeaderQual}
                  onChange={(e) => setNewLeaderQual(e.target.value)}
                  placeholder="e.g. M.A., B.Ed."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                />
              </div>
            </div>
            <div className="flex items-center gap-3">
              <label className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                <Camera className="w-3.5 h-3.5" />
                <span>{newLeaderPhoto ? 'Photo Ready' : 'Upload Photo (Optional)'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    void handleUploadCompressed(e.target.files?.[0], setNewLeaderPhoto);
                    e.target.value = '';
                  }}
                />
              </label>
              {newLeaderPhoto && (
                <img
                  src={newLeaderPhoto}
                  alt="Preview"
                  className="w-9 h-9 rounded-full object-cover border border-[#E8B138]"
                />
              )}
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Message
              </label>
              <textarea
                rows={2}
                maxLength={500}
                value={newLeaderMsg}
                onChange={(e) => setNewLeaderMsg(e.target.value)}
                placeholder="Write their welcome message for students & parents..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs resize-none"
              />
            </div>
            <button
              type="submit"
              disabled={savingConfig || !newLeaderName.trim()}
              className="px-4 py-2 rounded-lg bg-[#E8B138] hover:bg-[#d9a22b] disabled:opacity-60 text-[#0C1C33] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add to Leadership Directory</span>
            </button>
          </form>
        </div>
      )}

      {/* ==================== TAB 3: PHOTOS & GALLERY ==================== */}
      {activeTab === 'gallery' && (
        <div className="space-y-5">
          {/* School Emblem / Logo */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <img
                src={activeLogo}
                alt="School Logo"
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-full object-cover border-2 border-[#E8B138]"
              />
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  School Emblem / Logo Photo
                </h4>
                <p className="text-[11px] text-slate-500">
                  Upload a custom school logo image or use the default circular crest.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="px-3.5 py-2 rounded-lg bg-[#0C1C33] hover:bg-[#173056] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                <Camera className="w-3.5 h-3.5" />
                <span>Upload Logo Image</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    void handleUploadCompressed(e.target.files?.[0], (dataUrl) => {
                      void persistConfig(
                        { ...form, logoPhoto: dataUrl },
                        'School emblem / logo updated live.',
                      );
                    });
                    e.target.value = '';
                  }}
                />
              </label>
              <button
                type="button"
                onClick={() =>
                  void persistConfig(
                    { ...form, logoPhoto: '' },
                    'Restored default school crest.',
                  )
                }
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Use Default Crest
              </button>
            </div>
          </div>

          {/* Add Campus Life Gallery Photo */}
          <form
            onSubmit={handleAddGalleryPostSubmit}
            className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
          >
            <h4 className="text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
              <ImagePlus className="w-4 h-4 text-[#E8B138]" />
              <span>Add Campus Life Gallery Photo</span>
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Photo Title *
                </label>
                <input
                  type="text"
                  required
                  value={postTitle}
                  onChange={(e) => setPostTitle(e.target.value)}
                  placeholder="e.g. Morning Assembly"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Category
                </label>
                <select
                  value={postCategory}
                  onChange={(e) => setPostCategory(e.target.value as SiteGalleryCategory)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                >
                  {CATEGORY_OPTIONS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Select Image *
                </label>
                <label className="w-full min-h-[34px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>{postImage ? 'Image Selected' : 'Choose Image File'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      void handleUploadCompressed(e.target.files?.[0], setPostImage);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Caption
              </label>
              <input
                type="text"
                maxLength={500}
                value={postCaption}
                onChange={(e) => setPostCaption(e.target.value)}
                placeholder="Short description shown under the photo"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={addingPost || !postTitle.trim()}
              className="px-4 py-2 rounded-lg bg-[#E8B138] hover:bg-[#d9a22b] disabled:opacity-50 text-[#0C1C33] text-xs font-bold cursor-pointer"
            >
              {addingPost ? 'Uploading...' : 'Add Photo to Gallery'}
            </button>
          </form>

          {/* Current Gallery Photos Grid */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Current Gallery Photos ({galleryPosts.length})
              </h4>
              {galleryPosts.length > 0 && (
                <button
                  type="button"
                  disabled={savingGallery}
                  onClick={() => void handleSaveAllGalleryEdits()}
                  className="px-3.5 py-1.5 rounded-lg bg-[#0C1C33] hover:bg-[#173056] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingGallery ? 'Saving...' : 'Save Captions'}</span>
                </button>
              )}
            </div>

            {galleryPosts.length === 0 ? (
              <p className="text-xs text-slate-500 py-5 text-center rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
                No gallery photos published yet. Add your first school photo above.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {galleryPosts.map((post) => {
                  const draft = galleryDrafts[post.id] || post;
                  return (
                    <div
                      key={post.id}
                      className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 flex flex-col"
                    >
                      {draft.imageUrl ? (
                        <img
                          src={draft.imageUrl}
                          alt={draft.title}
                          className="w-full h-44 object-cover"
                        />
                      ) : (
                        <div className="w-full h-44 bg-slate-200 dark:bg-slate-800 flex items-center justify-center">
                          <Globe className="w-8 h-8 text-slate-400" />
                        </div>
                      )}
                      <div className="p-3 space-y-2">
                        <input
                          type="text"
                          value={draft.title}
                          onChange={(e) =>
                            setGalleryDrafts((prev) => ({
                              ...prev,
                              [post.id]: { ...draft, title: e.target.value },
                            }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                        />
                        <select
                          value={draft.category}
                          onChange={(e) =>
                            setGalleryDrafts((prev) => ({
                              ...prev,
                              [post.id]: {
                                ...draft,
                                category: e.target.value as SiteGalleryCategory,
                              },
                            }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        >
                          {CATEGORY_OPTIONS.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                        <textarea
                          rows={2}
                          value={draft.caption}
                          onChange={(e) =>
                            setGalleryDrafts((prev) => ({
                              ...prev,
                              [post.id]: { ...draft, caption: e.target.value },
                            }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs resize-none"
                        />
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <label className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                            <Camera className="w-3 h-3" />
                            <span>Replace Photo</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                void handleUploadCompressed(e.target.files?.[0], (dataUrl) => {
                                  setGalleryDrafts((prev) => ({
                                    ...prev,
                                    [post.id]: { ...draft, imageUrl: dataUrl },
                                  }));
                                });
                                e.target.value = '';
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => void onDeleteGalleryPost(post.id)}
                            className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 4: SCHOOL & HERO DETAILS ==================== */}
      {activeTab === 'school' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void persistConfig(form, 'All school & website details published live.');
          }}
          className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Edit School &amp; Website Details
              </h4>
              <p className="text-[11px] text-slate-500">
                Updates Home, About, Academics, Header, and Fee Invoice letterhead immediately.
              </p>
            </div>
            <button
              type="submit"
              disabled={savingConfig}
              className="min-h-[38px] px-4 py-1.5 rounded-lg bg-[#0C1C33] hover:bg-[#173056] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingConfig ? 'Saving...' : 'Save All Details'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                School Name
              </label>
              <input
                type="text"
                value={form.schoolName}
                onChange={(e) => setForm((p) => ({ ...p, schoolName: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Short Location (Header)
              </label>
              <input
                type="text"
                value={form.shortLocation}
                onChange={(e) => setForm((p) => ({ ...p, shortLocation: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Full Campus Address
              </label>
              <input
                type="text"
                value={form.fullAddress}
                onChange={(e) => setForm((p) => ({ ...p, fullAddress: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Registration No.
              </label>
              <input
                type="text"
                value={form.registrationNo}
                onChange={(e) => setForm((p) => ({ ...p, registrationNo: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono-nums"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                U-DISE Code
              </label>
              <input
                type="text"
                value={form.udiseCode}
                onChange={(e) => setForm((p) => ({ ...p, udiseCode: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono-nums"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Phone Number
              </label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono-nums"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Classes Offered
              </label>
              <input
                type="text"
                value={form.classesOffered}
                onChange={(e) => setForm((p) => ({ ...p, classesOffered: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Medium / Curriculum
              </label>
              <input
                type="text"
                value={form.curriculumText}
                onChange={(e) => setForm((p) => ({ ...p, curriculumText: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Academic Session
              </label>
              <input
                type="text"
                value={form.academicSession}
                onChange={(e) => setForm((p) => ({ ...p, academicSession: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono-nums"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Office Hours
              </label>
              <input
                type="text"
                value={form.officeHours}
                onChange={(e) => setForm((p) => ({ ...p, officeHours: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
              />
            </div>
          </div>

          {/* Golden Announcement Ribbon */}
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-2">
            <label className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300 cursor-pointer">
              <input
                type="checkbox"
                checked={form.showAnnouncement}
                onChange={(e) => setForm((p) => ({ ...p, showAnnouncement: e.target.checked }))}
              />
              <span>Show Golden Announcement Ribbon</span>
            </label>
            <input
              type="text"
              maxLength={240}
              value={form.announcementText}
              onChange={(e) => setForm((p) => ({ ...p, announcementText: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-amber-300 bg-white dark:bg-slate-900 text-xs"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Hero Headline (White Text)
              </label>
              <input
                type="text"
                value={form.heroHeadlineWhite}
                onChange={(e) => setForm((p) => ({ ...p, heroHeadlineWhite: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Hero Headline (Gold Highlight)
              </label>
              <input
                type="text"
                value={form.heroHeadlineGold}
                onChange={(e) => setForm((p) => ({ ...p, heroHeadlineGold: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Hero Description
            </label>
            <textarea
              rows={2}
              maxLength={500}
              value={form.heroDescription}
              onChange={(e) => setForm((p) => ({ ...p, heroDescription: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Welcome Heading
              </label>
              <input
                type="text"
                value={form.welcomeHeading}
                onChange={(e) => setForm((p) => ({ ...p, welcomeHeading: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Email Address
              </label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Welcome Body Text
            </label>
            <textarea
              rows={3}
              maxLength={1000}
              value={form.welcomeBody}
              onChange={(e) => setForm((p) => ({ ...p, welcomeBody: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs resize-none"
            />
          </div>

          {/* Owner-Only Security Lock Banner */}
          <div className="p-3.5 rounded-xl bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
            <Lock className="w-4 h-4 text-[#0C1C33] dark:text-[#E8B138] shrink-0 mt-0.5" />
            <p>
              <strong>Owner-Only Control Enforced:</strong> Website settings, leadership profiles, gallery photos, fee receipts, class fee table, and enquiry deletion are locked exclusively to the School Owner account. No Principal, Teacher, Staff, or Driver can edit them.
            </p>
          </div>
        </form>
      )}

      {/* ==================== TAB 5: ENQUIRIES & FEES ==================== */}
      {activeTab === 'enquiries' && (
        <div className="space-y-5">
          {/* Parent Admission Enquiries & Messages */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              Parent Admission Enquiries &amp; Messages ({admissionEnquiries.length})
            </h4>

            {admissionEnquiries.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 px-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
                No admission enquiries or messages submitted yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {admissionEnquiries.map((enq) => (
                  <div
                    key={enq.id}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 flex flex-wrap items-start justify-between gap-3"
                  >
                    <div className="space-y-0.5 min-w-0 flex-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                        {enq.classApplying === 'General Enquiry'
                          ? 'Contact Message'
                          : `Admission Enquiry · ${enq.classApplying}`}
                        {enq.needsTransport ? ' · Needs Vehicle' : ''}
                      </p>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        Parent: {enq.parentName}
                        {enq.studentName && enq.studentName !== 'General Contact'
                          ? ` · Student: ${enq.studentName}`
                          : ''}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400">
                        Phone:{' '}
                        <a
                          href={`tel:${enq.phone}`}
                          className="font-mono-nums text-teal-700 dark:text-teal-400 hover:underline"
                        >
                          {enq.phone}
                        </a>
                      </p>
                      {enq.message && (
                        <p className="text-[11px] text-slate-700 dark:text-slate-300 pt-0.5 break-words">
                          {enq.message}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={enq.status}
                        onChange={(e) => {
                          const next = e.target.value as 'new' | 'contacted' | 'enrolled';
                          if (onUpdateEnquiryStatus) void onUpdateEnquiryStatus(enq.id, next);
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold"
                      >
                        <option value="new">New</option>
                        <option value="contacted">Contacted</option>
                        <option value="enrolled">Enrolled</option>
                      </select>
                      {onDeleteEnquiry && (
                        <button
                          type="button"
                          onClick={() => void onDeleteEnquiry(enq.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          title="Delete enquiry"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Edit Class Fee Structure */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Edit Class Fee Structure
              </h4>
              <button
                type="button"
                disabled={savingConfig}
                onClick={() => void persistConfig(form, 'Class fee structure saved live.')}
                className="min-h-[36px] px-4 py-1.5 rounded-lg bg-[#0C1C33] hover:bg-[#173056] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingConfig ? 'Saving...' : 'Save Fee Table'}</span>
              </button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs min-w-[620px]">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-3">Class Group</th>
                    <th className="py-2.5 px-3">Admission (₹)</th>
                    <th className="py-2.5 px-3">Monthly Tuition (₹)</th>
                    <th className="py-2.5 px-3">Annual Charge (₹)</th>
                    <th className="py-2.5 px-3">Transport Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {form.feeTable.map((row) => (
                    <tr key={row.id}>
                      <td className="p-2">
                        <input
                          type="text"
                          value={row.classGroup}
                          onChange={(e) => updateFeeRow(row.id, { classGroup: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          min={0}
                          value={row.admissionFee}
                          onChange={(e) =>
                            updateFeeRow(row.id, { admissionFee: Number(e.target.value) || 0 })
                          }
                          className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono-nums"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          min={0}
                          value={row.monthlyTuition}
                          onChange={(e) =>
                            updateFeeRow(row.id, { monthlyTuition: Number(e.target.value) || 0 })
                          }
                          className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono-nums"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          min={0}
                          value={row.annualCharge}
                          onChange={(e) =>
                            updateFeeRow(row.id, { annualCharge: Number(e.target.value) || 0 })
                          }
                          className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono-nums"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          value={row.transportNote}
                          onChange={(e) => updateFeeRow(row.id, { transportNote: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Printable Official Fee Invoice Modal */}
      {activeInvoice && (
        <FeeInvoiceModal
          receipt={activeInvoice}
          siteConfig={form}
          onClose={() => setActiveInvoice(null)}
        />
      )}

      {/* Confirmation Modal: Remove All Student Payments & Dues */}
      {confirmClearAllFees && onDeleteAllFeeReceipts && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Remove All Student Payments &amp; Dues?
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  This will permanently delete all <strong>{feeReceipts.length}</strong> fee records from Firestore. Your class fee structure, staff data, and website settings will not be affected.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 text-xs">
              <div>
                <p className="text-[10px] text-slate-500">Total Billed</p>
                <p className="font-bold font-mono-nums text-slate-900 dark:text-white">
                  {formatINR(feeStats.totalBilled)}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-emerald-700">Paid</p>
                <p className="font-bold font-mono-nums text-emerald-700 dark:text-emerald-400">
                  {formatINR(feeStats.totalPaid)}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-rose-600">Due</p>
                <p className="font-bold font-mono-nums text-rose-600 dark:text-rose-400">
                  {formatINR(feeStats.totalDue)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={clearingAllFees}
                onClick={() =>
                  exportFeeRecordsToExcel({
                    siteConfig: form,
                    receipts: feeReceipts,
                    filterLabel: 'Backup Before Delete',
                  })
                }
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                <span>Backup Excel</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={clearingAllFees}
                  onClick={() => setConfirmClearAllFees(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={clearingAllFees}
                  onClick={async () => {
                    setClearingAllFees(true);
                    setClearProgress({ deleted: 0, total: feeReceipts.length });
                    try {
                      const count = await onDeleteAllFeeReceipts((deleted, total) => {
                        setClearProgress({ deleted, total });
                      });
                      setConfirmClearAllFees(false);
                      showSuccess(`Removed all ${count} student payment and due records.`);
                    } catch (error) {
                      showError(error, 'Could not remove all fee records.');
                    } finally {
                      setClearingAllFees(false);
                      setClearProgress(null);
                    }
                  }}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                >
                  {clearingAllFees && clearProgress
                    ? `Removing ${clearProgress.deleted} / ${clearProgress.total}...`
                    : 'Yes, Remove All'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
