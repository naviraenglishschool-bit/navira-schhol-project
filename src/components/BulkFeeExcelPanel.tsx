import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';
import { FeeReceipt, PublicSiteConfig } from '../types';
import { CreateFeeReceiptInput } from '../services/schoolData';
import {
  buildFeeRecordsFromAllSheets,
  buildFeeRecordsFromSheet,
  downloadFeeExcelTemplate,
  exportFeeRecordsToExcel,
  FeeColumnKey,
  FeeColumnMapping,
  InspectedExcelWorkbook,
  inspectFeeExcelFile,
} from '../utils/feeExcel';
import { formatINR } from '../utils/numberToWords';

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

interface BulkFeeExcelPanelProps {
  siteConfig: PublicSiteConfig;
  feeReceipts: FeeReceipt[];
  defaultPeriod: string;
  onBulkCreateFeeReceipts: (
    inputs: CreateFeeReceiptInput[],
    onProgress?: (saved: number, total: number) => void,
  ) => Promise<FeeReceipt[]>;
  onSuccess: (msg: string) => void;
  onError: (err: unknown, fallback: string) => void;
}

const MAPPABLE_FIELDS: Array<{ key: FeeColumnKey; label: string; required?: boolean }> = [
  { key: 'studentName', label: 'Student Name', required: true },
  { key: 'parentName', label: 'Parent / Father Name' },
  { key: 'studentClass', label: 'Class' },
  { key: 'section', label: 'Section' },
  { key: 'admissionNo', label: 'Admission / Roll No' },
  { key: 'parentPhone', label: 'Parent Phone' },
  { key: 'feePeriod', label: 'Fee Month / Period' },
  { key: 'singleTotal', label: 'Total Fee (single col)' },
  { key: 'tuition', label: 'Tuition Fee' },
  { key: 'transport', label: 'Transport / Bus Fee' },
  { key: 'admission', label: 'Admission Fee' },
  { key: 'exam', label: 'Exam Fee' },
  { key: 'annual', label: 'Annual Charge' },
  { key: 'other', label: 'Other Fee' },
  { key: 'discount', label: 'Discount' },
  { key: 'amountPaid', label: 'Amount Paid' },
  { key: 'status', label: 'Payment Status' },
  { key: 'paymentMode', label: 'Payment Mode' },
  { key: 'paymentDate', label: 'Payment Date' },
  { key: 'remarks', label: 'Remarks' },
];

export const BulkFeeExcelPanel: React.FC<BulkFeeExcelPanelProps> = ({
  siteConfig,
  feeReceipts,
  defaultPeriod,
  onBulkCreateFeeReceipts,
  onSuccess,
  onError,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [parsing, setParsing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<{ saved: number; total: number } | null>(null);

  const [workbook, setWorkbook] = useState<InspectedExcelWorkbook | null>(null);
  const [selectedSheet, setSelectedSheet] = useState<string>('__all__');
  const [customMapping, setCustomMapping] = useState<FeeColumnMapping>({});
  const [showMapper, setShowMapper] = useState(false);
  const [defaultClassOverride, setDefaultClassOverride] = useState<string>('');
  const [defaultSectionOverride, setDefaultSectionOverride] = useState<string>('');
  const [rowClassOverrides, setRowClassOverrides] = useState<Record<number, { studentClass?: string; section?: string }>>({});

  const activeSheet = useMemo(() => {
    if (!workbook) return null;
    if (selectedSheet === '__all__') return workbook.sheets[0] || null;
    return workbook.sheets.find((s) => s.name === selectedSheet) || workbook.sheets[0] || null;
  }, [workbook, selectedSheet]);

  const parsed = useMemo(() => {
    if (!workbook) return null;
    const base =
      selectedSheet === '__all__' && workbook.sheets.length > 1
        ? buildFeeRecordsFromAllSheets({
            workbook,
            existingReceiptCount: feeReceipts.length,
            defaultPeriod,
          })
        : activeSheet
          ? buildFeeRecordsFromSheet({
              sheet: activeSheet,
              mapping: customMapping,
              existingReceiptCount: feeReceipts.length,
              defaultPeriod,
              defaultClassFromSheet: /class|nur|lkg|ukg/i.test(activeSheet.name),
            })
          : null;
    if (!base) return null;
    const valid = base.valid.map((item, idx) => {
      const rowOvr = rowClassOverrides[idx];
      const studentClass = rowOvr?.studentClass || defaultClassOverride || item.studentClass;
      const section = rowOvr?.section || defaultSectionOverride.trim() || item.section;
      return { ...item, studentClass, section };
    });
    return { ...base, valid };
  }, [
    workbook,
    selectedSheet,
    activeSheet,
    customMapping,
    feeReceipts.length,
    defaultPeriod,
    defaultClassOverride,
    defaultSectionOverride,
    rowClassOverrides,
  ]);

  const processFile = async (file: File | undefined) => {
    if (!file) return;
    setParsing(true);
    setWorkbook(null);
    try {
      const inspected = await inspectFeeExcelFile(file);
      setWorkbook(inspected);
      const firstSheet = inspected.sheets[0];
      const hasMultipleDataSheets =
        inspected.sheets.filter((s) => !/guide|instruction|help|summary/i.test(s.name)).length > 1;
      setSelectedSheet(hasMultipleDataSheets ? '__all__' : firstSheet.name);
      setCustomMapping(firstSheet.autoMapping);

      const missingStudent = !firstSheet.autoMapping.studentName;
      const missingFee =
        !firstSheet.autoMapping.singleTotal &&
        !firstSheet.autoMapping.tuition &&
        !firstSheet.autoMapping.transport &&
        !firstSheet.autoMapping.admission &&
        !firstSheet.autoMapping.exam &&
        !firstSheet.autoMapping.annual &&
        !firstSheet.autoMapping.other;
      setShowMapper(!hasMultipleDataSheets && (missingStudent || missingFee));
    } catch (err) {
      onError(err, 'Could not read the Excel file.');
    } finally {
      setParsing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSheetChange = (nextSheetName: string) => {
    setSelectedSheet(nextSheetName);
    setRowClassOverrides({});
    if (!workbook) return;
    if (nextSheetName === '__all__') {
      setShowMapper(false);
      return;
    }
    const found = workbook.sheets.find((s) => s.name === nextSheetName);
    if (found) setCustomMapping(found.autoMapping);
  };

  const handleSaveAll = async () => {
    if (!parsed || parsed.valid.length === 0) return;
    setImporting(true);
    setProgress({ saved: 0, total: parsed.valid.length });
    try {
      const created = await onBulkCreateFeeReceipts(parsed.valid, (saved, total) => {
        setProgress({ saved, total });
      });
      setWorkbook(null);
      setShowMapper(false);
      setDefaultClassOverride('');
      setDefaultSectionOverride('');
      setRowClassOverrides({});
      onSuccess(`Added ${created.length} student fee records from Excel.`);
    } catch (err) {
      onError(err, 'Could not save all fee records.');
    } finally {
      setImporting(false);
      setProgress(null);
    }
  };

  const clearPreview = () => {
    setWorkbook(null);
    setShowMapper(false);
    setCustomMapping({});
    setDefaultClassOverride('');
    setDefaultSectionOverride('');
    setRowClassOverrides({});
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const openFilePicker = () => {
    if (!parsing && !importing) {
      fileInputRef.current?.click();
    }
  };

  return (
    <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <FileSpreadsheet className="w-5 h-5 text-emerald-700 dark:text-emerald-400 mt-0.5 shrink-0" />
          <div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              Upload Student Fee Excel / Export All
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Upload any school Excel (.xlsx, .xls, or .csv) file — even with title rows or multiple class sheets.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => downloadFeeExcelTemplate(siteConfig)}
            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Template (.xlsx)</span>
          </button>

          <button
            type="button"
            disabled={feeReceipts.length === 0}
            onClick={() =>
              exportFeeRecordsToExcel({
                siteConfig,
                receipts: feeReceipts,
                filterLabel: `All Records (${feeReceipts.length})`,
              })
            }
            className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Export Excel ({feeReceipts.length})</span>
          </button>
        </div>
      </div>

      {/* Prominent Drag-and-Drop Upload Box */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
        className="hidden"
        disabled={parsing || importing}
        onChange={(e) => void processFile(e.target.files?.[0])}
      />

      {!workbook && (
        <div
          role="button"
          tabIndex={0}
          onClick={openFilePicker}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openFilePicker();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void processFile(e.dataTransfer.files?.[0]);
          }}
          className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors cursor-pointer ${
            dragging
              ? 'border-[#E8B138] bg-[#E8B138]/10'
              : 'border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/50 hover:border-[#0C1C33] dark:hover:border-[#E8B138]'
          }`}
        >
          <div className="mx-auto w-11 h-11 rounded-full bg-[#0C1C33] text-[#E8B138] flex items-center justify-center mb-3">
            <Upload className="w-5 h-5" />
          </div>
          <p className="text-sm font-bold text-slate-900 dark:text-white">
            {parsing ? 'Reading your Excel file...' : 'Click here to choose your Excel file'}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Supports .xlsx, .xls, and .csv — drag &amp; drop or browse from your phone or computer
          </p>
        </div>
      )}

      {/* Preview & Column Mapping */}
      {workbook && parsed && (
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                {workbook.fileName} — {parsed.valid.length} ready to save
                {parsed.errors.length > 0 ? ` · ${parsed.errors.length} skipped` : ''}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={openFilePicker}
                disabled={importing}
                className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold cursor-pointer"
              >
                Change File
              </button>
              <button
                type="button"
                onClick={clearPreview}
                disabled={importing}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Clear Excel preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Sheet Selector + Adjust Columns */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {workbook.sheets.length > 1 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  Sheet:
                </span>
                <select
                  value={selectedSheet}
                  onChange={(e) => handleSheetChange(e.target.value)}
                  className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                >
                  <option value="__all__">All Data Sheets ({workbook.sheets.length})</option>
                  {workbook.sheets.map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.name} ({s.rowCount} rows)
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <p className="text-[11px] text-slate-500">
                Sheet: <span className="font-semibold text-slate-700 dark:text-slate-300">{activeSheet?.name}</span> · Header detected on row {(activeSheet?.headerRowIndex ?? 0) + 1}
              </p>
            )}

            {selectedSheet !== '__all__' && activeSheet && (
              <button
                type="button"
                onClick={() => setShowMapper((v) => !v)}
                className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>{showMapper ? 'Hide Column Match' : 'Match Columns'}</span>
              </button>
            )}
          </div>

          {/* Interactive Column Mapper */}
          {showMapper && selectedSheet !== '__all__' && activeSheet && (
            <div className="p-3.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2.5">
              <p className="text-[11px] font-bold text-slate-800 dark:text-slate-200">
                Match your Excel columns to student fee fields:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {MAPPABLE_FIELDS.map((field) => (
                  <div key={field.key}>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-0.5">
                      {field.label}
                      {field.required ? ' *' : ''}
                    </label>
                    <select
                      value={customMapping[field.key] || ''}
                      onChange={(e) =>
                        setCustomMapping((prev) => ({
                          ...prev,
                          [field.key]: e.target.value || undefined,
                        }))
                      }
                      className="w-full px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                    >
                      <option value="">-- Not mapped --</option>
                      {activeSheet.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Manual Class & Section Override for ALL Rows */}
          <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex flex-wrap items-end gap-2.5">
            <div className="flex-1 min-w-[160px]">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                Set Class Manually for All Rows (Optional)
              </label>
              <select
                value={defaultClassOverride}
                onChange={(e) => {
                  setDefaultClassOverride(e.target.value);
                  setRowClassOverrides({});
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold"
              >
                <option value="">Keep class from Excel sheet</option>
                {CLASS_OPTIONS.map((cls) => (
                  <option key={cls} value={cls}>
                    Set ALL to {cls}
                  </option>
                ))}
              </select>
            </div>
            <div className="w-28">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                Section (All)
              </label>
              <input
                type="text"
                maxLength={10}
                value={defaultSectionOverride}
                onChange={(e) => {
                  setDefaultSectionOverride(e.target.value);
                  setRowClassOverrides({});
                }}
                placeholder="Keep Excel"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
              />
            </div>
            {(defaultClassOverride || defaultSectionOverride || Object.keys(rowClassOverrides).length > 0) && (
              <button
                type="button"
                onClick={() => {
                  setDefaultClassOverride('');
                  setDefaultSectionOverride('');
                  setRowClassOverrides({});
                }}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>

          {/* Upload Summary KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Students</p>
              <p className="text-sm font-extrabold font-mono-nums text-slate-900 dark:text-white">
                {parsed.valid.length}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Total Fee</p>
              <p className="text-sm font-extrabold font-mono-nums text-[#0C1C33] dark:text-white">
                {formatINR(parsed.totalBilled)}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Paid</p>
              <p className="text-sm font-extrabold font-mono-nums text-emerald-700 dark:text-emerald-400">
                {formatINR(parsed.totalPaid)}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-[10px] font-bold uppercase tracking-wider text-rose-600">Due</p>
              <p className="text-sm font-extrabold font-mono-nums text-rose-600 dark:text-rose-400">
                {formatINR(parsed.totalDue)}
              </p>
            </div>
          </div>

          {parsed.errors.length > 0 && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 space-y-1">
              <p className="text-[11px] font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>Rows skipped due to missing or invalid data:</span>
              </p>
              <ul className="text-[11px] text-amber-800/90 dark:text-amber-200 space-y-0.5 max-h-24 overflow-y-auto pl-5 list-disc">
                {parsed.errors.map((er, i) => (
                  <li key={`${er.row}-${i}`}>
                    {er.sheet ? `[${er.sheet}] ` : ''}Row {er.row}: {er.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {parsed.valid.length > 0 && (
            <>
              <div className="overflow-x-auto max-h-64 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <table className="w-full text-left text-[11px] min-w-[680px]">
                  <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="py-2 px-2.5">#</th>
                      <th className="py-2 px-2.5">Student</th>
                      <th className="py-2 px-2.5">Parent</th>
                      <th className="py-2 px-2.5">Class</th>
                      <th className="py-2 px-2.5">Period</th>
                      <th className="py-2 px-2.5 text-right">Total</th>
                      <th className="py-2 px-2.5 text-right">Paid</th>
                      <th className="py-2 px-2.5 text-right">Due</th>
                      <th className="py-2 px-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {parsed.valid.slice(0, 100).map((item, idx) => {
                      const gross = item.particulars.reduce((s, p) => s + p.amount, 0);
                      const total = Math.max(0, gross - item.discount);
                      const due = Math.max(0, total - item.amountPaid);
                      return (
                        <tr key={`${item.receiptNo}-${idx}`}>
                          <td className="py-1.5 px-2.5 text-slate-400 font-mono-nums">{idx + 1}</td>
                          <td className="py-1.5 px-2.5 font-semibold text-slate-900 dark:text-white">
                            {item.studentName}
                          </td>
                          <td className="py-1.5 px-2.5 text-slate-600 dark:text-slate-300">
                            {item.parentName}
                          </td>
                          <td className="py-1.5 px-2.5">
                            <div className="flex items-center gap-1">
                              <select
                                value={item.studentClass}
                                onChange={(e) =>
                                  setRowClassOverrides((prev) => ({
                                    ...prev,
                                    [idx]: { ...prev[idx], studentClass: e.target.value },
                                  }))
                                }
                                className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] font-semibold"
                              >
                                {!CLASS_OPTIONS.includes(item.studentClass) && (
                                  <option value={item.studentClass}>{item.studentClass}</option>
                                )}
                                {CLASS_OPTIONS.map((cls) => (
                                  <option key={cls} value={cls}>
                                    {cls}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="text"
                                maxLength={10}
                                value={item.section}
                                onChange={(e) =>
                                  setRowClassOverrides((prev) => ({
                                    ...prev,
                                    [idx]: { ...prev[idx], section: e.target.value },
                                  }))
                                }
                                className="w-9 px-1 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] text-center"
                                aria-label={`Section for ${item.studentName}`}
                              />
                            </div>
                          </td>
                          <td className="py-1.5 px-2.5 text-slate-500">{item.feePeriod}</td>
                          <td className="py-1.5 px-2.5 text-right font-mono-nums font-semibold">
                            {formatINR(total)}
                          </td>
                          <td className="py-1.5 px-2.5 text-right font-mono-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                            {formatINR(item.amountPaid)}
                          </td>
                          <td className="py-1.5 px-2.5 text-right font-mono-nums text-rose-600 dark:text-rose-400 font-semibold">
                            {formatINR(due)}
                          </td>
                          <td className="py-1.5 px-2.5">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                item.status === 'paid'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : item.status === 'partial'
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                    : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                              }`}
                            >
                              {item.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {parsed.valid.length > 100 && (
                  <p className="text-[11px] text-slate-500 text-center py-2 border-t border-slate-100 dark:border-slate-800">
                    Showing first 100 of {parsed.valid.length} rows. All {parsed.valid.length} will be saved.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={clearPreview}
                  disabled={importing}
                  className="min-h-[38px] px-4 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={importing}
                  onClick={() => void handleSaveAll()}
                  className="min-h-[38px] px-5 py-1.5 rounded-lg bg-[#E8B138] hover:bg-[#d9a22b] disabled:opacity-60 text-[#0C1C33] text-xs font-extrabold cursor-pointer"
                >
                  {importing && progress
                    ? `Saving ${progress.saved} / ${progress.total}...`
                    : `Save All ${parsed.valid.length} Fee Records`}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
