import * as XLSX from 'xlsx';
import {
  FeeParticular,
  FeePaymentStatus,
  FeeReceipt,
  PublicSiteConfig,
} from '../types';
import { CreateFeeReceiptInput } from '../services/schoolData';

const CLASS_ORDER = [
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

const PAYMENT_MODES: Array<'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque'> = [
  'Cash',
  'UPI',
  'Bank Transfer',
  'Cheque',
];

export type FeeColumnKey =
  | 'studentName'
  | 'parentName'
  | 'studentClass'
  | 'section'
  | 'admissionNo'
  | 'parentPhone'
  | 'feePeriod'
  | 'tuition'
  | 'transport'
  | 'admission'
  | 'exam'
  | 'annual'
  | 'other'
  | 'singleTotal'
  | 'discount'
  | 'amountPaid'
  | 'status'
  | 'paymentMode'
  | 'paymentDate'
  | 'transactionRef'
  | 'remarks';

export type FeeColumnMapping = Partial<Record<FeeColumnKey, string>>;

export interface InspectedExcelSheet {
  name: string;
  headerRowIndex: number; // 0-indexed
  headers: string[];
  rawRows: Record<string, unknown>[];
  autoMapping: FeeColumnMapping;
  rowCount: number;
}

export interface InspectedExcelWorkbook {
  fileName: string;
  sheets: InspectedExcelSheet[];
}

export interface ParsedFeeExcelResult {
  valid: CreateFeeReceiptInput[];
  errors: Array<{ row: number; sheet?: string; message: string }>;
  totalRows: number;
  skippedBlank: number;
  totalBilled: number;
  totalPaid: number;
  totalDue: number;
}

const COLUMN_ALIASES: Record<FeeColumnKey, string[]> = {
  studentName: ['studentname', 'student', 'name', 'childname', 'pupilname', 'nameofstudent', 'studentsname', 'fullname', 'sname'],
  parentName: ['parentname', 'fathername', 'fathersname', 'father', 'mothername', 'mothersname', 'guardianname', 'parent', 'guardian', 'parentguardian', 'parentguardianname', 'fname', 'so', 'do'],
  studentClass: ['class', 'studentclass', 'grade', 'std', 'standard', 'cls', 'classname'],
  section: ['section', 'sec'],
  admissionNo: ['admissionno', 'admno', 'admissionnumber', 'rollno', 'roll', 'regno', 'srno', 'id', 'studentid'],
  parentPhone: ['parentphone', 'phone', 'mobile', 'mobileno', 'contact', 'phoneno', 'mobilenumber', 'contactno', 'whatsapp'],
  feePeriod: ['feeperiod', 'feemonth', 'month', 'period', 'feemonthperiod', 'months', 'term', 'quarter'],
  tuition: ['tuitionfee', 'tuition', 'monthlytuition', 'monthlyfee', 'tutionfee', 'tution', 'schooltuition'],
  transport: ['transportfee', 'transport', 'busfee', 'vehiclefee', 'bus', 'vanfee', 'conveyance'],
  admission: ['admissionfee', 'admission', 'admfee', 'registrationfee'],
  exam: ['examfee', 'examinationfee', 'exam', 'testfee'],
  annual: ['annualcharge', 'annualfee', 'annual', 'developmentfee', 'sessionfee'],
  other: ['otherfee', 'othercharge', 'other', 'misc', 'miscfee', 'bookfee', 'uniformfee', 'dressfee'],
  singleTotal: ['totalfee', 'total', 'feeamount', 'amount', 'fees', 'fee', 'payable', 'netfee', 'billamount', 'grandtotal', 'totalpayable', 'monthlytotal'],
  discount: ['discount', 'concession', 'waiver', 'rebate', 'less'],
  amountPaid: ['amountpaid', 'paid', 'paidamount', 'givenbyparent', 'received', 'amountgiven', 'deposited', 'deposit', 'collected', 'receivedamount', 'paidrs', 'amountreceived'],
  status: ['paymentstatus', 'status', 'feestatus', 'paidstatus'],
  paymentMode: ['paymentmode', 'mode', 'method', 'paymode', 'paymentmethod'],
  paymentDate: ['paymentdate', 'date', 'paiddate', 'receiptdate', 'txndate'],
  transactionRef: ['transactionref', 'txnref', 'ref', 'utr', 'reference', 'referenceno', 'receiptno', 'invoiceno', 'chequeno'],
  remarks: ['remarks', 'remark', 'notes', 'note', 'comment', 'comments'],
};

const HEADER_MATCH_TOKENS = new Set(
  Object.values(COLUMN_ALIASES).flat(),
);

function safeFileSegment(value: string): string {
  return value.trim().replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'Navira';
}

function normalizeHeader(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

function parseAmount(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? Math.max(0, Math.round(raw)) : null;
  }
  const cleaned = String(raw).replace(/[₹Rs.\s,]/gi, '').trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.max(0, Math.round(num)) : null;
}

function normalizeExcelDate(raw: unknown, fallback: string): string {
  if (!raw) return fallback;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${String(parsed.y).padStart(4, '0')}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  const str = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const dd = dmy[1].padStart(2, '0');
    const mm = dmy[2].padStart(2, '0');
    const yyyy = dmy[3];
    if (Number(mm) >= 1 && Number(mm) <= 12 && Number(dd) >= 1 && Number(dd) <= 31) {
      return `${yyyy}-${mm}-${dd}`;
    }
  }
  return fallback;
}

function normalizePaymentMode(raw: unknown): 'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque' {
  const s = String(raw || '').toLowerCase().trim();
  if (s.includes('upi') || s.includes('phonepe') || s.includes('gpay') || s.includes('paytm') || s.includes('online')) {
    return 'UPI';
  }
  if (s.includes('bank') || s.includes('neft') || s.includes('rtgs') || s.includes('imps') || s.includes('transfer')) {
    return 'Bank Transfer';
  }
  if (s.includes('cheque') || s.includes('check') || s.includes('chq')) {
    return 'Cheque';
  }
  return 'Cash';
}

function normalizeClassName(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'Class I';
  const low = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const map: Record<string, string> = {
    nursery: 'Nursery',
    nur: 'Nursery',
    lkg: 'LKG',
    ukg: 'UKG',
    '1': 'Class I',
    '1st': 'Class I',
    i: 'Class I',
    class1: 'Class I',
    classi: 'Class I',
    std1: 'Class I',
    '2': 'Class II',
    '2nd': 'Class II',
    ii: 'Class II',
    class2: 'Class II',
    classii: 'Class II',
    std2: 'Class II',
    '3': 'Class III',
    '3rd': 'Class III',
    iii: 'Class III',
    class3: 'Class III',
    classiii: 'Class III',
    std3: 'Class III',
    '4': 'Class IV',
    '4th': 'Class IV',
    iv: 'Class IV',
    class4: 'Class IV',
    classiv: 'Class IV',
    std4: 'Class IV',
    '5': 'Class V',
    '5th': 'Class V',
    v: 'Class V',
    class5: 'Class V',
    classv: 'Class V',
    std5: 'Class V',
    '6': 'Class VI',
    '6th': 'Class VI',
    vi: 'Class VI',
    class6: 'Class VI',
    classvi: 'Class VI',
    std6: 'Class VI',
    '7': 'Class VII',
    '7th': 'Class VII',
    vii: 'Class VII',
    class7: 'Class VII',
    classvii: 'Class VII',
    std7: 'Class VII',
    '8': 'Class VIII',
    '8th': 'Class VIII',
    viii: 'Class VIII',
    class8: 'Class VIII',
    classviii: 'Class VIII',
    std8: 'Class VIII',
  };
  return map[low] || trimmed.slice(0, 32);
}

function classRank(name: string): number {
  const idx = CLASS_ORDER.findIndex((c) => c.toLowerCase() === name.trim().toLowerCase());
  return idx === -1 ? 99 : idx;
}

function detectHeaderRowIndex(matrix: unknown[][]): number {
  const scanLimit = Math.min(matrix.length, 15);
  let bestIdx = 0;
  let bestScore = -1;

  for (let i = 0; i < scanLimit; i++) {
    const row = matrix[i] || [];
    let matches = 0;
    let nonEmpty = 0;
    for (const cell of row) {
      const s = String(cell ?? '').trim();
      if (!s) continue;
      nonEmpty += 1;
      const norm = normalizeHeader(s);
      if (norm && HEADER_MATCH_TOKENS.has(norm)) {
        matches += 1;
      }
    }
    const score = matches * 10 + (nonEmpty >= 3 ? nonEmpty * 0.1 : 0);
    if (matches >= 2 && score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return bestIdx;
}

function detectAutoMapping(headers: string[]): FeeColumnMapping {
  const mapping: FeeColumnMapping = {};
  const normalizedPairs = headers.map((orig) => ({ orig, norm: normalizeHeader(orig) }));

  (Object.keys(COLUMN_ALIASES) as FeeColumnKey[]).forEach((key) => {
    const aliases = COLUMN_ALIASES[key];
    // Exact alias match first
    for (const alias of aliases) {
      const found = normalizedPairs.find((p) => p.norm === alias);
      if (found) {
        mapping[key] = found.orig;
        return;
      }
    }
    // Partial contains match for longer descriptive headers
    for (const alias of aliases) {
      if (alias.length < 4) continue;
      const found = normalizedPairs.find((p) => p.norm.includes(alias));
      if (found && !Object.values(mapping).includes(found.orig)) {
        mapping[key] = found.orig;
        return;
      }
    }
  });

  return mapping;
}

export async function inspectFeeExcelFile(file: File): Promise<InspectedExcelWorkbook> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  if (workbook.SheetNames.length === 0) {
    throw new Error('The uploaded Excel file has no sheets.');
  }

  const sheets: InspectedExcelSheet[] = [];

  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      raw: true,
    });
    if (matrix.length === 0) continue;

    const headerRowIndex = detectHeaderRowIndex(matrix);
    const rawHeaders = (matrix[headerRowIndex] || []).map((cell, colIdx) => {
      const text = String(cell ?? '').trim();
      return text || `Column ${colIdx + 1}`;
    });

    // Deduplicate header names so object keys never collide
    const seen = new Map<string, number>();
    const headers = rawHeaders.map((h) => {
      const count = seen.get(h) || 0;
      seen.set(h, count + 1);
      return count === 0 ? h : `${h} (${count + 1})`;
    });

    const dataRows = matrix.slice(headerRowIndex + 1);
    const rawRows: Record<string, unknown>[] = [];
    for (const arr of dataRows) {
      if (!arr || arr.every((v) => v === null || v === undefined || String(v).trim() === '')) {
        continue;
      }
      const obj: Record<string, unknown> = {};
      headers.forEach((h, cIdx) => {
        obj[h] = arr[cIdx] ?? '';
      });
      rawRows.push(obj);
    }

    if (rawRows.length === 0) continue;

    sheets.push({
      name,
      headerRowIndex,
      headers,
      rawRows,
      autoMapping: detectAutoMapping(headers),
      rowCount: rawRows.length,
    });
  }

  if (sheets.length === 0) {
    throw new Error('No student data rows were found in the uploaded file.');
  }

  return { fileName: file.name, sheets };
}

export function buildFeeRecordsFromSheet(params: {
  sheet: InspectedExcelSheet;
  mapping: FeeColumnMapping;
  existingReceiptCount: number;
  defaultPeriod?: string;
  defaultClassFromSheet?: boolean;
}): ParsedFeeExcelResult {
  const { sheet, mapping, existingReceiptCount, defaultPeriod, defaultClassFromSheet } = params;
  const today = new Date().toISOString().slice(0, 10);
  const year = new Date().getFullYear();
  const fallbackPeriod =
    defaultPeriod ||
    new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

  const sheetClassHint = defaultClassFromSheet
    ? normalizeClassName(sheet.name)
    : 'Class I';

  const getVal = (row: Record<string, unknown>, key: FeeColumnKey): unknown => {
    const col = mapping[key];
    if (!col) return '';
    return row[col] ?? '';
  };

  const valid: CreateFeeReceiptInput[] = [];
  const errors: Array<{ row: number; sheet?: string; message: string }> = [];
  let skippedBlank = 0;
  let totalBilled = 0;
  let totalPaid = 0;
  let totalDue = 0;

  sheet.rawRows.forEach((row, idx) => {
    const excelRowNum = sheet.headerRowIndex + idx + 2;
    const allEmpty = Object.values(row).every(
      (v) => v === null || v === undefined || String(v).trim() === '',
    );
    if (allEmpty) {
      skippedBlank += 1;
      return;
    }

    const studentName = String(getVal(row, 'studentName')).trim().slice(0, 80);
    // Skip accidental summary / total rows at the bottom of real school spreadsheets
    if (/^(total|grand\s*total|sub\s*total|summary)$/i.test(studentName)) {
      skippedBlank += 1;
      return;
    }

    if (studentName.length < 2) {
      errors.push({ row: excelRowNum, sheet: sheet.name, message: 'Missing Student Name.' });
      return;
    }

    const rawParent = String(getVal(row, 'parentName')).trim().slice(0, 80);
    const parentName = rawParent.length >= 2 ? rawParent : 'Parent / Guardian';

    const rawClass = String(getVal(row, 'studentClass')).trim();
    const studentClass = normalizeClassName(rawClass || sheetClassHint);
    const section = String(getVal(row, 'section') || 'A').trim().slice(0, 10) || 'A';

    const seqNum = existingReceiptCount + valid.length + 1;
    const receiptNo = `NES-${year}-${String(seqNum).padStart(4, '0')}`;

    const rawAdmNo = String(getVal(row, 'admissionNo')).trim();
    const admissionNo = (rawAdmNo || `NES/${String(year).slice(2)}/${100 + seqNum}`).slice(0, 40);

    const parentPhone = String(getVal(row, 'parentPhone')).trim().slice(0, 24);
    const feePeriod = (String(getVal(row, 'feePeriod')).trim() || fallbackPeriod).slice(0, 40);

    const tuition = parseAmount(getVal(row, 'tuition'));
    const transport = parseAmount(getVal(row, 'transport'));
    const admission = parseAmount(getVal(row, 'admission'));
    const exam = parseAmount(getVal(row, 'exam'));
    const annual = parseAmount(getVal(row, 'annual'));
    const other = parseAmount(getVal(row, 'other'));
    const singleTotal = parseAmount(getVal(row, 'singleTotal'));

    const particulars: FeeParticular[] = [];
    if (tuition !== null && tuition > 0) particulars.push({ label: 'Monthly Tuition Fee', amount: tuition });
    if (transport !== null && transport > 0) particulars.push({ label: 'School Vehicle / Transport Fee', amount: transport });
    if (admission !== null && admission > 0) particulars.push({ label: 'Admission Fee', amount: admission });
    if (exam !== null && exam > 0) particulars.push({ label: 'Examination Fee', amount: exam });
    if (annual !== null && annual > 0) particulars.push({ label: 'Annual Charge', amount: annual });
    if (other !== null && other > 0) particulars.push({ label: 'Other Charge', amount: other });

    if (particulars.length === 0) {
      if (singleTotal !== null && singleTotal >= 0) {
        particulars.push({ label: 'School Fee', amount: singleTotal });
      } else {
        errors.push({
          row: excelRowNum,
          sheet: sheet.name,
          message: `${studentName}: Enter at least one fee amount (Tuition Fee or Total Fee).`,
        });
        return;
      }
    }

    const gross = particulars.reduce((sum, p) => sum + p.amount, 0);
    const rawDiscount = parseAmount(getVal(row, 'discount')) ?? 0;
    const discount = Math.min(gross, rawDiscount);
    const netTotal = Math.max(0, gross - discount);

    const rawPaid = parseAmount(getVal(row, 'amountPaid'));
    const rawStatus = String(getVal(row, 'status')).toLowerCase().trim();

    let amountPaid = 0;
    let status: FeePaymentStatus = 'unpaid';

    if (rawPaid !== null) {
      amountPaid = Math.min(netTotal, rawPaid);
      if (amountPaid >= netTotal && netTotal > 0) status = 'paid';
      else if (amountPaid === 0) status = 'unpaid';
      else status = 'partial';
    } else if (rawStatus.includes('paid') && !rawStatus.includes('unpaid') && !rawStatus.includes('not')) {
      if (rawStatus.includes('partial')) {
        status = 'partial';
        amountPaid = 0;
      } else {
        status = 'paid';
        amountPaid = netTotal;
      }
    } else if (rawStatus.includes('done') && !rawStatus.includes('not')) {
      status = 'paid';
      amountPaid = netTotal;
    } else {
      status = 'unpaid';
      amountPaid = 0;
    }

    const dueAmount = Math.max(0, netTotal - amountPaid);
    const paymentMode = normalizePaymentMode(getVal(row, 'paymentMode'));
    const paymentDate = normalizeExcelDate(getVal(row, 'paymentDate'), today);
    const transactionRef = String(getVal(row, 'transactionRef')).trim().slice(0, 100);
    const remarks = (
      String(getVal(row, 'remarks')).trim() ||
      (status === 'paid' ? 'Fee payment received with thanks.' : '')
    ).slice(0, 300);

    totalBilled += netTotal;
    totalPaid += amountPaid;
    totalDue += dueAmount;

    valid.push({
      receiptNo,
      studentName,
      parentName,
      studentClass,
      section,
      admissionNo,
      parentPhone,
      feePeriod,
      particulars,
      discount,
      amountPaid,
      paymentMode,
      status,
      paymentDate,
      transactionRef,
      remarks,
    });
  });

  return {
    valid,
    errors,
    totalRows: sheet.rawRows.length - skippedBlank,
    skippedBlank,
    totalBilled,
    totalPaid,
    totalDue,
  };
}

export function buildFeeRecordsFromAllSheets(params: {
  workbook: InspectedExcelWorkbook;
  existingReceiptCount: number;
  defaultPeriod?: string;
}): ParsedFeeExcelResult {
  const { workbook, existingReceiptCount, defaultPeriod } = params;
  const combined: ParsedFeeExcelResult = {
    valid: [],
    errors: [],
    totalRows: 0,
    skippedBlank: 0,
    totalBilled: 0,
    totalPaid: 0,
    totalDue: 0,
  };

  for (const sheet of workbook.sheets) {
    // Skip clearly instructional guide sheets
    if (/guide|instruction|help|summary/i.test(sheet.name) && workbook.sheets.length > 1) {
      continue;
    }
    const res = buildFeeRecordsFromSheet({
      sheet,
      mapping: sheet.autoMapping,
      existingReceiptCount: existingReceiptCount + combined.valid.length,
      defaultPeriod,
      defaultClassFromSheet: /class|nur|lkg|ukg/i.test(sheet.name),
    });
    combined.valid.push(...res.valid);
    combined.errors.push(...res.errors);
    combined.totalRows += res.totalRows;
    combined.skippedBlank += res.skippedBlank;
    combined.totalBilled += res.totalBilled;
    combined.totalPaid += res.totalPaid;
    combined.totalDue += res.totalDue;
  }

  return combined;
}

export function downloadFeeExcelTemplate(siteConfig: PublicSiteConfig): void {
  const wb = XLSX.utils.book_new();
  const today = new Date().toISOString().slice(0, 10);
  const currentPeriod = new Date().toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });

  const headers = [
    'Student Name',
    'Parent Name',
    'Class',
    'Section',
    'Admission No',
    'Parent Phone',
    'Fee Period',
    'Tuition Fee',
    'Transport Fee',
    'Admission Fee',
    'Exam Fee',
    'Other Fee',
    'Discount',
    'Amount Paid',
    'Payment Status',
    'Payment Mode',
    'Payment Date',
    'Transaction Ref',
    'Remarks',
  ];

  const sampleRows: (string | number)[][] = [
    headers,
    [
      'Aarav Kumar',
      'Rajesh Kumar',
      'Class V',
      'A',
      'NES/26/101',
      '9876543210',
      currentPeriod,
      850,
      500,
      0,
      0,
      0,
      0,
      1350,
      'Paid',
      'Cash',
      today,
      '',
      'Sample row - replace with real students',
    ],
    [
      'Ananya Kumari',
      'Sunita Devi',
      'Class III',
      'A',
      'NES/26/102',
      '9876501234',
      currentPeriod,
      750,
      400,
      0,
      300,
      0,
      100,
      800,
      'Partial',
      'UPI',
      today,
      'UPI-452100',
      'Balance due next week (sample row)',
    ],
    [
      'Rohan Yadav',
      'Manoj Yadav',
      'LKG',
      'A',
      'NES/26/103',
      '9123456780',
      currentPeriod,
      800,
      0,
      0,
      0,
      0,
      0,
      0,
      'Unpaid',
      'Cash',
      today,
      '',
      'Pending payment (sample row)',
    ],
  ];

  const ws = XLSX.utils.aoa_to_sheet(sampleRows);
  ws['!cols'] = [
    { wch: 20 },
    { wch: 20 },
    { wch: 12 },
    { wch: 9 },
    { wch: 14 },
    { wch: 14 },
    { wch: 16 },
    { wch: 12 },
    { wch: 13 },
    { wch: 13 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 13 },
    { wch: 14 },
    { wch: 14 },
    { wch: 13 },
    { wch: 16 },
    { wch: 34 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Student Fee Data');

  const guideRows: (string | number)[][] = [
    [`${siteConfig.schoolName} — Bulk Fee Upload Guide`],
    [`Session: ${siteConfig.academicSession}  ·  Fill Sheet 1 ("Student Fee Data") and upload it in Fee Receipt & Invoice.`],
    [],
    ['Class Group', 'Admission Fee (INR)', 'Monthly Tuition (INR)', 'Annual Charge (INR)', 'Transport'],
    ...siteConfig.feeTable.map((row) => [
      row.classGroup,
      row.admissionFee,
      row.monthlyTuition,
      row.annualCharge,
      row.transportNote,
    ]),
    [],
    ['Helpful Tips'],
    ['1. Required columns: Student Name and any fee amount column (Tuition Fee or Total Fee).'],
    ['2. Delete the 3 sample rows before adding your real students.'],
    ['3. You can upload your own existing Excel sheet — headers are auto-detected even if your sheet has title rows above them.'],
    ['4. Payment Status options: Paid, Partial, or Unpaid (auto-calculated from Amount Paid if left blank).'],
    [`5. Payment Mode options: ${PAYMENT_MODES.join(', ')}.`],
    ['6. Payment Date format: YYYY-MM-DD (example: 2026-12-29). Leave blank to use today.'],
  ];

  const guideWs = XLSX.utils.aoa_to_sheet(guideRows);
  guideWs['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 4 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 4 } },
  ];
  guideWs['!cols'] = [
    { wch: 36 },
    { wch: 20 },
    { wch: 22 },
    { wch: 20 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, guideWs, 'Class Fee Guide');

  const fileName = `${safeFileSegment(siteConfig.schoolName)}_Student_Fees_Template.xlsx`;
  XLSX.writeFile(wb, fileName);
}

export function exportFeeRecordsToExcel(params: {
  siteConfig: PublicSiteConfig;
  receipts: FeeReceipt[];
  filterLabel?: string;
}): void {
  const { siteConfig, receipts, filterLabel } = params;
  const wb = XLSX.utils.book_new();
  const today = new Date().toISOString().slice(0, 10);

  const sorted = [...receipts].sort((a, b) => {
    const rankDiff = classRank(a.studentClass) - classRank(b.studentClass);
    if (rankDiff !== 0) return rankDiff;
    return a.studentName.localeCompare(b.studentName);
  });

  const totalBilled = sorted.reduce((s, r) => s + r.totalFee, 0);
  const totalPaid = sorted.reduce((s, r) => s + r.amountPaid, 0);
  const totalDue = sorted.reduce((s, r) => s + r.dueAmount, 0);
  const paidCount = sorted.filter((r) => r.status === 'paid').length;
  const partialCount = sorted.filter((r) => r.status === 'partial').length;
  const unpaidCount = sorted.filter((r) => r.status === 'unpaid').length;

  const classMap = new Map<
    string,
    { count: number; billed: number; paid: number; due: number; paidCount: number; pendingCount: number }
  >();
  for (const r of sorted) {
    const cls = r.studentClass || 'Unspecified';
    const cur = classMap.get(cls) || {
      count: 0,
      billed: 0,
      paid: 0,
      due: 0,
      paidCount: 0,
      pendingCount: 0,
    };
    cur.count += 1;
    cur.billed += r.totalFee;
    cur.paid += r.amountPaid;
    cur.due += r.dueAmount;
    if (r.status === 'paid') cur.paidCount += 1;
    else cur.pendingCount += 1;
    classMap.set(cls, cur);
  }
  const classEntries = Array.from(classMap.entries()).sort(
    ([a], [b]) => classRank(a) - classRank(b) || a.localeCompare(b),
  );

  const summaryRows: (string | number)[][] = [
    [`${siteConfig.schoolName} — Student Fee Collection Summary`],
    [
      `Session: ${siteConfig.academicSession}  ·  Generated: ${today}${filterLabel ? `  ·  View: ${filterLabel}` : ''}`,
    ],
    [],
    ['OVERALL SUMMARY', 'COUNT / AMOUNT (INR)'],
    ['Total Fee Records', sorted.length],
    ['Full Paid Receipts', paidCount],
    ['Partial Paid Receipts', partialCount],
    ['Unpaid / ₹0 Paid Receipts', unpaidCount],
    ['Total Fee Billed (INR)', totalBilled],
    ['Total Collected from Parents (INR)', totalPaid],
    ['Total Pending / Due (INR)', totalDue],
    [
      'Collection Rate',
      totalBilled > 0 ? `${Math.round((totalPaid / totalBilled) * 100)}%` : '0%',
    ],
    [],
    ['CLASS-WISE FEE BREAKDOWN'],
    ['Class', 'Students / Receipts', 'Full Paid', 'Pending / Due', 'Total Billed (INR)', 'Collected (INR)', 'Due (INR)'],
    ...classEntries.map(([cls, d]) => [
      cls,
      d.count,
      d.paidCount,
      d.pendingCount,
      d.billed,
      d.paid,
      d.due,
    ]),
    ['TOTAL', sorted.length, paidCount, partialCount + unpaidCount, totalBilled, totalPaid, totalDue],
  ];

  const summaryWs = XLSX.utils.aoa_to_sheet(summaryRows);
  summaryWs['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 6 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 6 } },
  ];
  summaryWs['!cols'] = [
    { wch: 30 },
    { wch: 20 },
    { wch: 12 },
    { wch: 15 },
    { wch: 19 },
    { wch: 16 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, summaryWs, 'Fee Summary');

  const detailHeaders = [
    'Receipt No',
    'Admission No',
    'Student Name',
    'Parent / Guardian',
    'Class',
    'Section',
    'Parent Phone',
    'Fee Period',
    'Particulars Breakdown',
    'Discount (INR)',
    'Total Fee (INR)',
    'Paid by Parent (INR)',
    'Due Amount (INR)',
    'Payment Status',
    'Payment Mode',
    'Payment Date',
    'Transaction Ref',
    'Remarks',
  ];

  const detailRows: (string | number)[][] = [
    [`${siteConfig.schoolName} — All Student Fee Records (${sorted.length})`],
    [],
    detailHeaders,
    ...sorted.map((r) => [
      r.receiptNo,
      r.admissionNo,
      r.studentName,
      r.parentName,
      r.studentClass,
      r.section || 'A',
      r.parentPhone,
      r.feePeriod,
      r.particulars.map((p) => `${p.label}: ₹${p.amount}`).join(', '),
      r.discount,
      r.totalFee,
      r.amountPaid,
      r.dueAmount,
      r.status === 'paid'
        ? 'Payment Done'
        : r.status === 'partial'
          ? 'Partial Paid'
          : 'Unpaid / Due',
      r.paymentMode,
      r.paymentDate,
      r.transactionRef,
      r.remarks,
    ]),
    [
      'TOTAL',
      `${sorted.length} Records`,
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      sorted.reduce((s, r) => s + r.discount, 0),
      totalBilled,
      totalPaid,
      totalDue,
      '',
      '',
      '',
      '',
      '',
    ],
  ];

  const detailWs = XLSX.utils.aoa_to_sheet(detailRows);
  detailWs['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: detailHeaders.length - 1 } }];
  detailWs['!cols'] = [
    { wch: 15 },
    { wch: 14 },
    { wch: 20 },
    { wch: 20 },
    { wch: 11 },
    { wch: 9 },
    { wch: 14 },
    { wch: 16 },
    { wch: 36 },
    { wch: 13 },
    { wch: 14 },
    { wch: 17 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 13 },
    { wch: 16 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, detailWs, 'All Student Fees');

  const pendingList = sorted
    .filter((r) => r.dueAmount > 0)
    .sort((a, b) => b.dueAmount - a.dueAmount || classRank(a.studentClass) - classRank(b.studentClass));

  const dueRows: (string | number)[][] = [
    [`${siteConfig.schoolName} — Pending / Due Fees List (${pendingList.length})`],
    [],
    [
      'Student Name',
      'Parent / Guardian',
      'Class',
      'Section',
      'Parent Phone',
      'Admission No',
      'Fee Period',
      'Total Fee (INR)',
      'Paid (INR)',
      'Due (INR)',
      'Status',
      'Receipt No',
    ],
    ...pendingList.map((r) => [
      r.studentName,
      r.parentName,
      r.studentClass,
      r.section || 'A',
      r.parentPhone,
      r.admissionNo,
      r.feePeriod,
      r.totalFee,
      r.amountPaid,
      r.dueAmount,
      r.status === 'partial' ? 'Partial Paid' : 'Unpaid / Due',
      r.receiptNo,
    ]),
    [
      'TOTAL DUE',
      `${pendingList.length} Students`,
      '',
      '',
      '',
      '',
      '',
      pendingList.reduce((s, r) => s + r.totalFee, 0),
      pendingList.reduce((s, r) => s + r.amountPaid, 0),
      pendingList.reduce((s, r) => s + r.dueAmount, 0),
      '',
      '',
    ],
  ];

  const dueWs = XLSX.utils.aoa_to_sheet(dueRows);
  dueWs['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 11 } }];
  dueWs['!cols'] = [
    { wch: 20 },
    { wch: 20 },
    { wch: 11 },
    { wch: 9 },
    { wch: 14 },
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
    { wch: 12 },
    { wch: 12 },
    { wch: 14 },
    { wch: 15 },
  ];
  XLSX.utils.book_append_sheet(wb, dueWs, 'Pending Dues');

  const fileName = `${safeFileSegment(siteConfig.schoolName)}_All_Student_Fees_${today}.xlsx`;
  XLSX.writeFile(wb, fileName);
}
