import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Download, Printer, X } from 'lucide-react';
import { FeeReceipt, PublicSiteConfig, SCHOOL_LOGO_URL } from '../types';
import { amountInWords, formatINR } from '../utils/numberToWords';

interface FeeInvoiceModalProps {
  receipt: FeeReceipt;
  siteConfig: PublicSiteConfig;
  onClose: () => void;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const FeeInvoiceModal: React.FC<FeeInvoiceModalProps> = ({
  receipt,
  siteConfig,
  onClose,
}) => {
  const logoSrc = siteConfig.logoPhoto || SCHOOL_LOGO_URL;
  const gross = receipt.particulars.reduce((sum, p) => sum + p.amount, 0);

  useEffect(() => {
    const handleAfterPrint = () => {
      document.body.classList.remove('printing-invoice');
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
      document.body.classList.remove('printing-invoice');
    };
  }, []);

  const handlePrint = () => {
    document.body.classList.add('printing-invoice');
    window.setTimeout(() => {
      try {
        window.print();
      } finally {
        window.setTimeout(() => {
          document.body.classList.remove('printing-invoice');
        }, 1200);
      }
    }, 80);
  };

  const handleDownloadInvoice = () => {
    const statusLabel =
      receipt.status === 'paid'
        ? 'PAYMENT DONE'
        : receipt.status === 'partial'
          ? 'PARTIAL PAID'
          : 'PAYMENT DUE';
    const statusColor =
      receipt.status === 'paid'
        ? '#065f46'
        : receipt.status === 'partial'
          ? '#92400e'
          : '#9f1239';
    const statusBg =
      receipt.status === 'paid'
        ? '#d1fae5'
        : receipt.status === 'partial'
          ? '#fef3c7'
          : '#ffe4e6';

    const rowsHtml = receipt.particulars
      .map(
        (item, idx) => `
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;">${idx + 1}</td>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-weight:500;">${escapeHtml(item.label)}</td>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:600;">${escapeHtml(formatINR(item.amount))}</td>
          </tr>`,
      )
      .join('');

    const discountRow =
      receipt.discount > 0
        ? `<tr>
            <td style="padding:8px 14px;border-bottom:1px solid #e2e8f0;"></td>
            <td style="padding:8px 14px;border-bottom:1px solid #e2e8f0;color:#475569;">Subtotal: ${escapeHtml(formatINR(gross))} &middot; Less Discount</td>
            <td style="padding:8px 14px;border-bottom:1px solid #e2e8f0;text-align:right;color:#e11d48;font-weight:600;">-${escapeHtml(formatINR(receipt.discount))}</td>
          </tr>`
        : '';

    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Fee Receipt ${escapeHtml(receipt.receiptNo)} - ${escapeHtml(siteConfig.schoolName)}</title>
  <style>
    body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f8fafc;color:#0f172a;margin:0;padding:24px;}
    .sheet{max-width:740px;margin:0 auto;background:#fff;border:1px solid #cbd5e1;border-radius:12px;padding:32px;}
    .header{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #0C1C33;padding-bottom:16px;margin-bottom:20px;gap:16px;}
    .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px;margin-bottom:20px;font-size:12px;}
    .label{font-size:10px;text-transform:uppercase;letter-spacing:0.06em;color:#64748b;font-weight:700;margin:0 0 3px;}
    .val{margin:0;font-weight:600;color:#0f172a;}
    table{width:100%;border-collapse:collapse;font-size:13px;margin-bottom:18px;border:1px solid #e2e8f0;}
    thead tr{background:#0C1C33;color:#fff;font-size:11px;text-transform:uppercase;letter-spacing:0.06em;}
    .totals{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px;margin-bottom:16px;}
    .btnbar{text-align:right;margin:0 auto 14px;max-width:740px;}
    .btn{background:#0C1C33;color:#fff;border:none;padding:10px 18px;border-radius:8px;font-weight:700;font-size:13px;cursor:pointer;}
    @media print{body{background:#fff;padding:0;}.sheet{border:none;border-radius:0;padding:8px;}.btnbar{display:none;}}
  </style>
</head>
<body>
  <div class="btnbar"><button class="btn" onclick="window.print()">Print Receipt</button></div>
  <div class="sheet">
    <div class="header">
      <div>
        <h1 style="margin:0;font-size:22px;color:#0C1C33;">${escapeHtml(siteConfig.schoolName)}</h1>
        <p style="margin:3px 0 0;font-size:12px;color:#475569;">${escapeHtml(siteConfig.fullAddress)}</p>
        <p style="margin:3px 0 0;font-size:11px;color:#64748b;">Reg No.: ${escapeHtml(siteConfig.registrationNo)} &middot; U-DISE: ${escapeHtml(siteConfig.udiseCode)} &middot; Ph: ${escapeHtml(siteConfig.phone)}</p>
      </div>
      <div style="text-align:right;">
        <span style="display:inline-block;padding:4px 10px;border-radius:6px;background:${statusBg};color:${statusColor};font-size:10px;font-weight:800;letter-spacing:0.06em;">${statusLabel}</span>
        <p style="margin:6px 0 0;font-size:12px;font-weight:700;">${escapeHtml(receipt.receiptNo)}</p>
        <p style="margin:2px 0 0;font-size:11px;color:#64748b;">Date: ${escapeHtml(receipt.paymentDate)}</p>
      </div>
    </div>
    <div class="grid">
      <div><p class="label">Student Name</p><p class="val">${escapeHtml(receipt.studentName)}</p></div>
      <div><p class="label">Parent / Guardian</p><p class="val">${escapeHtml(receipt.parentName)}</p></div>
      <div><p class="label">Class &amp; Section</p><p class="val">${escapeHtml(receipt.studentClass)} (${escapeHtml(receipt.section || 'A')})</p></div>
      <div><p class="label">Admission No.</p><p class="val">${escapeHtml(receipt.admissionNo || '--')}</p></div>
      <div><p class="label">Fee Period</p><p class="val">${escapeHtml(receipt.feePeriod || '--')}</p></div>
      <div><p class="label">Payment Mode</p><p class="val">${escapeHtml(receipt.paymentMode)}${receipt.transactionRef ? ` &middot; ${escapeHtml(receipt.transactionRef)}` : ''}</p></div>
    </div>
    <table>
      <thead><tr><th style="padding:10px 14px;text-align:left;">#</th><th style="padding:10px 14px;text-align:left;">Fee Particulars</th><th style="padding:10px 14px;text-align:right;">Amount (INR)</th></tr></thead>
      <tbody>${rowsHtml}${discountRow}</tbody>
    </table>
    <div class="totals">
      <div><p class="label">Total Fee</p><p style="margin:0;font-size:18px;font-weight:800;color:#0C1C33;">${escapeHtml(formatINR(receipt.totalFee))}</p></div>
      <div><p class="label" style="color:#047857;">Given by Parent</p><p style="margin:0;font-size:18px;font-weight:800;color:#047857;">${escapeHtml(formatINR(receipt.amountPaid))}</p></div>
      <div><p class="label" style="color:#be123c;">Not Done (Due)</p><p style="margin:0;font-size:18px;font-weight:800;color:#e11d48;">${escapeHtml(formatINR(receipt.dueAmount))}</p></div>
    </div>
    <p style="font-size:12px;margin:6px 0;"><strong>Paid in words:</strong> ${escapeHtml(amountInWords(receipt.amountPaid))}</p>
    ${receipt.remarks ? `<p style="font-size:12px;margin:6px 0;"><strong>Remarks:</strong> ${escapeHtml(receipt.remarks)}</p>` : ''}
    <div style="display:flex;justify-content:space-between;align-items:flex-end;border-top:1px dashed #94a3b8;margin-top:40px;padding-top:16px;font-size:12px;color:#475569;">
      <div><p style="margin:0;font-weight:600;color:#0f172a;">${escapeHtml(siteConfig.email)}</p><p style="margin:2px 0 0;">Session: ${escapeHtml(siteConfig.academicSession)} &middot; Official school receipt</p></div>
      <div style="text-align:center;min-width:170px;"><div style="border-bottom:1px solid #64748b;height:28px;"></div><p style="margin:4px 0 0;font-weight:700;color:#0f172a;">Authorised Signatory</p><p style="margin:1px 0 0;font-size:10px;">Director / Accounts Office</p></div>
    </div>
  </div>
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${receipt.receiptNo || 'fee-receipt'}-invoice.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return createPortal(
    <div className="invoice-print-portal fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="invoice-print-card w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto">
        {/* Modal Actions (hidden in print) */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 bg-[#0C1C33] text-white no-print">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-[#E8B138]">
              Official Fee Receipt
            </p>
            <p className="text-sm font-semibold truncate">{receipt.receiptNo}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="px-3.5 py-1.5 rounded-lg bg-[#E8B138] hover:bg-[#d9a22b] text-[#0C1C33] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Invoice</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadInvoice}
              className="px-3 py-1.5 rounded-lg border border-white/25 hover:bg-white/10 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-white/10 text-white cursor-pointer"
              aria-label="Close invoice"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Letterhead Body */}
        <div className="p-6 sm:p-8 text-slate-900 space-y-5">
          {/* School Letterhead */}
          <div className="flex items-center justify-between gap-4 pb-4 border-b-2 border-[#0C1C33]">
            <div className="flex items-center gap-3.5 min-w-0">
              <img
                src={logoSrc}
                alt={siteConfig.schoolName}
                referrerPolicy="no-referrer"
                className="w-14 h-14 rounded-full object-cover border-2 border-[#E8B138] shrink-0"
              />
              <div className="min-w-0">
                <h2 className="text-lg sm:text-xl font-extrabold text-[#0C1C33] leading-tight">
                  {siteConfig.schoolName}
                </h2>
                <p className="text-xs text-slate-600">{siteConfig.fullAddress}</p>
                <p className="text-[11px] text-slate-500 mt-0.5 font-mono-nums">
                  Reg No.: {siteConfig.registrationNo} · U-DISE: {siteConfig.udiseCode} · Ph: {siteConfig.phone}
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <span
                className={`inline-block px-2.5 py-1 rounded-md text-[10px] font-extrabold uppercase tracking-wider ${
                  receipt.status === 'paid'
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                    : receipt.status === 'partial'
                      ? 'bg-amber-100 text-amber-800 border border-amber-300'
                      : 'bg-rose-100 text-rose-800 border border-rose-300'
                }`}
              >
                {receipt.status === 'paid'
                  ? 'Payment Done'
                  : receipt.status === 'partial'
                    ? 'Partial Paid'
                    : 'Payment Due'}
              </span>
              <p className="text-[11px] font-mono-nums text-slate-600 mt-1">
                {receipt.receiptNo}
              </p>
              <p className="text-[11px] font-mono-nums text-slate-500">
                Date: {receipt.paymentDate}
              </p>
            </div>
          </div>

          {/* Student Details */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Student Name
              </p>
              <p className="font-bold text-slate-900 mt-0.5">{receipt.studentName}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Parent / Guardian
              </p>
              <p className="font-semibold text-slate-800 mt-0.5">{receipt.parentName}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Class &amp; Section
              </p>
              <p className="font-semibold text-slate-800 mt-0.5">
                {receipt.studentClass} ({receipt.section || 'A'})
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Admission No.
              </p>
              <p className="font-mono-nums font-semibold text-slate-800 mt-0.5">
                {receipt.admissionNo || '--'}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Fee Month / Period
              </p>
              <p className="font-semibold text-slate-800 mt-0.5">{receipt.feePeriod || '--'}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Payment Mode
              </p>
              <p className="font-semibold text-slate-800 mt-0.5">
                {receipt.paymentMode}
                {receipt.transactionRef ? ` · ${receipt.transactionRef}` : ''}
              </p>
            </div>
          </div>

          {/* Particulars Table */}
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#0C1C33] text-white text-[11px] uppercase tracking-wider">
                  <th className="py-2.5 px-4 font-semibold">#</th>
                  <th className="py-2.5 px-4 font-semibold">Fee Particulars</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Amount (INR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {receipt.particulars.map((item, idx) => (
                  <tr key={`${item.label}-${idx}`}>
                    <td className="py-2.5 px-4 text-slate-500 font-mono-nums">{idx + 1}</td>
                    <td className="py-2.5 px-4 font-medium text-slate-800">{item.label}</td>
                    <td className="py-2.5 px-4 font-mono-nums font-semibold text-right text-slate-900">
                      {formatINR(item.amount)}
                    </td>
                  </tr>
                ))}
                {receipt.discount > 0 && (
                  <tr className="bg-slate-50">
                    <td className="py-2 px-4" />
                    <td className="py-2 px-4 text-slate-600 font-medium">
                      Subtotal: {formatINR(gross)} · Less Discount
                    </td>
                    <td className="py-2 px-4 font-mono-nums text-right text-rose-600 font-semibold">
                      -{formatINR(receipt.discount)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Totals Box */}
          <div className="grid grid-cols-3 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Total Fee
              </p>
              <p className="text-base font-extrabold font-mono-nums text-[#0C1C33] mt-0.5">
                {formatINR(receipt.totalFee)}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                Given by Parent
              </p>
              <p className="text-base font-extrabold font-mono-nums text-emerald-700 mt-0.5">
                {formatINR(receipt.amountPaid)}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-rose-700">
                Not Done (Due)
              </p>
              <p className="text-base font-extrabold font-mono-nums text-rose-600 mt-0.5">
                {formatINR(receipt.dueAmount)}
              </p>
            </div>
          </div>

          <div className="text-xs text-slate-700 space-y-1">
            <p>
              <span className="font-semibold text-slate-500">Paid in words:</span>{' '}
              <span className="font-semibold">{amountInWords(receipt.amountPaid)}</span>
            </p>
            {receipt.remarks && (
              <p>
                <span className="font-semibold text-slate-500">Remarks:</span> {receipt.remarks}
              </p>
            )}
          </div>

          {/* Signature Footer */}
          <div className="pt-8 flex items-end justify-between gap-4 border-t border-dashed border-slate-300 text-xs">
            <div className="text-slate-500">
              <p className="font-medium text-slate-700">{siteConfig.email}</p>
              <p>Session: {siteConfig.academicSession} · Computer-generated school receipt</p>
            </div>
            <div className="text-center min-w-[160px]">
              <div className="border-b border-slate-400 h-8" />
              <p className="font-semibold text-slate-800 mt-1">Authorised Signatory</p>
              <p className="text-[10px] text-slate-500">Director / Accounts Office</p>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};
