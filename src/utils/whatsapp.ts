import { AttendanceRecord, ROLE_LABELS, SchoolSettings, UserProfile } from '../types';
import { formatDuration, formatTime12h } from './dateAndTime';

export interface GpsCoords {
  lat: number;
  lng: number;
}

const WHATSAPP_GROUP_URL_REGEX = /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9_-]+$/;
const COORD_PAIR_REGEX = /\((-?\d{1,2}\.\d{3,}),\s*(-?\d{1,3}\.\d{3,})\)/;

export function normalizeWhatsAppGroupUrl(raw?: string | null): string {
  const cleaned = (raw || '').trim().replace(/\/+$/, '');
  if (!cleaned) return '';
  if (!WHATSAPP_GROUP_URL_REGEX.test(cleaned)) {
    throw new Error(
      'Please enter a valid WhatsApp group invite link starting with https://chat.whatsapp.com/',
    );
  }
  return cleaned;
}

export function extractCoordsFromLocation(locationText?: string | null): GpsCoords | null {
  if (!locationText) return null;
  const match = locationText.match(COORD_PAIR_REGEX);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

export function buildGoogleMapsUrl(coords: GpsCoords): string {
  return `https://www.google.com/maps?q=${coords.lat.toFixed(6)},${coords.lng.toFixed(6)}`;
}

export function formatAttendanceWhatsAppMessage(params: {
  schoolName: string;
  profile: Pick<UserProfile, 'fullName' | 'empId' | 'role' | 'department'>;
  record: AttendanceRecord;
  eventType: 'in' | 'out';
  coords?: GpsCoords | null;
  settings?: Pick<SchoolSettings, 'shiftStartTime' | 'shiftEndTime'>;
}): string {
  const { schoolName, profile, record, eventType, coords } = params;
  const resolvedCoords = coords || extractCoordsFromLocation(record.locationText);
  const roleLabel = ROLE_LABELS[record.role || profile.role] || profile.role;
  const displayName = record.staffName || profile.fullName;
  const displayEmpId = record.empId || profile.empId;
  const locationLabel = record.locationText || 'Navira Campus, Gariya Balua';

  const lines: string[] = [
    `*${schoolName.toUpperCase()} — Attendance Update*`,
    `Name: *${displayName}*`,
    `ID: *${displayEmpId}* | Role: ${roleLabel}`,
    `Date: ${record.date}`,
  ];

  if (eventType === 'in') {
    const statusText =
      record.lateByMinutes > 0 || record.status === 'late'
        ? `LATE (+${record.lateByMinutes}m)`
        : 'On Time';
    lines.push(`Entry (IN): *${formatTime12h(record.inTime)}* (${statusText})`);
  } else {
    const inText = record.inTime ? formatTime12h(record.inTime) : '--:--';
    const outText = record.outTime ? formatTime12h(record.outTime) : '--:--';
    lines.push(`Entry (IN): ${inText}`);
    lines.push(`Exit (OUT): *${outText}*`);
    lines.push(`Working Hours: *${formatDuration(record.durationMinutes)}*`);
    if (record.earlyExitMinutes > 0) {
      lines.push(`Early Exit: ${record.earlyExitMinutes}m`);
    }
  }

  lines.push(`Location: ${locationLabel}`);
  if (resolvedCoords) {
    lines.push(`GPS Map: ${buildGoogleMapsUrl(resolvedCoords)}`);
  }
  if (record.selfieVerified) {
    lines.push(`Verification: Live Selfie Verified`);
  }
  if (record.notes && record.notes.trim()) {
    lines.push(`Note: ${record.notes.trim()}`);
  }

  return lines.join('\n');
}

export function buildWhatsAppShareUrl(message: string): string {
  return `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;
}

export function formatDailyRegisterWhatsAppSummary(params: {
  schoolName: string;
  dateStr: string;
  records: AttendanceRecord[];
  totalRoster: number;
}): string {
  const { schoolName, dateStr, records, totalRoster } = params;
  const presentCount = records.filter((r) => r.status === 'present').length;
  const lateCount = records.filter((r) => r.status === 'late').length;
  const halfDayCount = records.filter((r) => r.status === 'half_day').length;
  const leaveCount = records.filter((r) => r.status === 'leave').length;
  const absentMarkedCount = records.filter((r) => r.status === 'absent').length;
  const totalPresentLike = presentCount + lateCount + halfDayCount;

  const lines: string[] = [
    `*${schoolName.toUpperCase()} — Daily Attendance Summary*`,
    `Date: *${dateStr}*`,
    `Total Staff/Teachers/Drivers/Principal: *${totalRoster}*`,
    `Present: *${presentCount}* | Late: *${lateCount}* | Leave: *${leaveCount}* | Absent: *${Math.max(absentMarkedCount, totalRoster - totalPresentLike - leaveCount)}*`,
    ``,
  ];

  const sorted = [...records].sort((a, b) =>
    a.empId.localeCompare(b.empId, undefined, { numeric: true }),
  );

  for (const r of sorted.slice(0, 40)) {
    const roleLabel = ROLE_LABELS[r.role] || r.role;
    const statusLabel =
      r.status === 'late'
        ? `LATE${r.lateByMinutes > 0 ? ` +${r.lateByMinutes}m` : ''}`
        : r.status === 'half_day'
          ? 'Half Day'
          : r.status === 'leave'
            ? 'Leave'
            : r.status === 'absent'
              ? 'Absent'
              : 'On Time';
    const timePart = r.inTime
      ? `${formatTime12h(r.inTime)}${r.outTime ? `–${formatTime12h(r.outTime)}` : ''}`
      : '--';
    const coords = extractCoordsFromLocation(r.locationText);
    lines.push(
      `• #${r.empId} ${r.staffName} (${roleLabel}): ${timePart} [${statusLabel}]${
        coords ? ` | Map: ${buildGoogleMapsUrl(coords)}` : ''
      }`,
    );
  }

  if (sorted.length > 40) {
    lines.push(`...and ${sorted.length - 40} more record(s) in the portal.`);
  }

  return lines.join('\n');
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to load selfie image for sharing.'));
    img.src = src;
  });
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality = 0.9): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Unable to export attendance photo.'));
      },
      'image/jpeg',
      quality,
    );
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function createStampedSelfieCard(params: {
  selfieDataUrl: string;
  schoolName: string;
  profile: Pick<UserProfile, 'fullName' | 'empId' | 'role' | 'department'>;
  record: AttendanceRecord;
  eventType: 'in' | 'out';
  coords?: GpsCoords | null;
}): Promise<{ file: File; dataUrl: string }> {
  const { selfieDataUrl, schoolName, profile, record, eventType, coords } = params;
  const img = await loadImageElement(selfieDataUrl);
  const resolvedCoords = coords || extractCoordsFromLocation(record.locationText);

  const width = 720;
  const photoHeight = 620;
  const footerHeight = 280;
  const height = photoHeight + footerHeight;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available.');

  // Cover-crop selfie cleanly into top area
  const imgRatio = img.width / Math.max(1, img.height);
  const boxRatio = width / photoHeight;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;
  if (imgRatio > boxRatio) {
    sw = img.height * boxRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / boxRatio;
    sy = (img.height - sh) / 2;
  }
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, width, photoHeight);

  // Subtle top bar overlay
  const topGrad = ctx.createLinearGradient(0, 0, 0, 120);
  topGrad.addColorStop(0, 'rgba(15, 23, 42, 0.78)');
  topGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, width, 120);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  ctx.fillText(schoolName.toUpperCase(), 28, 44);
  ctx.fillStyle = '#5eead4';
  ctx.font = '600 16px system-ui, -apple-system, sans-serif';
  ctx.fillText('LIVE SELFIE ATTENDANCE VERIFIED', 28, 70);

  // Date pill on top right
  const datePillText = record.date;
  ctx.font = '700 18px ui-monospace, SFMono-Regular, monospace';
  const datePillW = ctx.measureText(datePillText).width + 32;
  drawRoundedRect(ctx, width - datePillW - 24, 24, datePillW, 40, 20);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(datePillText, width - datePillW - 8, 50);

  // Footer info panel
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, photoHeight, width, footerHeight);

  // Status accent strip
  const isLate = record.lateByMinutes > 0 || record.status === 'late';
  const badgeColor = eventType === 'out' ? '#0f766e' : isLate ? '#d97706' : '#059669';
  const badgeLabel =
    eventType === 'out'
      ? `SHIFT OUT · ${formatDuration(record.durationMinutes)}`
      : isLate
        ? `LATE (+${record.lateByMinutes}m)`
        : 'ON TIME';

  ctx.fillStyle = badgeColor;
  ctx.fillRect(0, photoHeight, width, 6);

  // Name & ID
  const displayName = record.staffName || profile.fullName;
  const displayEmpId = record.empId || profile.empId;
  const roleLabel = ROLE_LABELS[record.role || profile.role] || profile.role;

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 30px system-ui, -apple-system, sans-serif';
  ctx.fillText(displayName.slice(0, 28), 28, photoHeight + 52);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 18px system-ui, -apple-system, sans-serif';
  ctx.fillText(`ID: ${displayEmpId}  •  ${roleLabel}`, 28, photoHeight + 80);

  // Status Pill on right
  ctx.font = '800 16px system-ui, -apple-system, sans-serif';
  const badgeW = ctx.measureText(badgeLabel).width + 32;
  drawRoundedRect(ctx, width - badgeW - 28, photoHeight + 28, badgeW, 36, 18);
  ctx.fillStyle = badgeColor;
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(badgeLabel, width - badgeW - 12, photoHeight + 52);

  // Time Summary Box
  drawRoundedRect(ctx, 28, photoHeight + 102, width - 56, 86, 16);
  ctx.fillStyle = '#1e293b';
  ctx.fill();

  const colW = (width - 56) / 3;
  const drawMetric = (colIdx: number, label: string, val: string, valColor: string) => {
    const x = 28 + colIdx * colW + 20;
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 13px system-ui, -apple-system, sans-serif';
    ctx.fillText(label, x, photoHeight + 132);
    ctx.fillStyle = valColor;
    ctx.font = '800 22px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(val, x, photoHeight + 165);
  };

  drawMetric(0, 'ENTRY (IN)', record.inTime ? formatTime12h(record.inTime) : '--:--', '#5eead4');
  drawMetric(
    1,
    'EXIT (OUT)',
    record.outTime ? formatTime12h(record.outTime) : eventType === 'in' ? 'ACTIVE' : '--:--',
    '#a5b4fc',
  );
  drawMetric(
    2,
    'DURATION',
    record.durationMinutes > 0 ? formatDuration(record.durationMinutes) : '0h 00m',
    '#f8fafc',
  );

  // Location & GPS Line
  const cleanPlaceName = (record.locationText || 'Navira Campus')
    .replace(/\s*\(-?\d{1,2}\.\d{3,},\s*-?\d{1,3}\.\d{3,}\)/, '')
    .trim() || 'Navira Campus';
  const locText = resolvedCoords
    ? `GPS: ${resolvedCoords.lat.toFixed(6)}, ${resolvedCoords.lng.toFixed(6)}  |  ${cleanPlaceName}`
    : `Location: ${record.locationText || 'Navira Campus, Gariya Balua'}`;

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 15px system-ui, -apple-system, sans-serif';
  ctx.fillText(locText.slice(0, 72), 28, photoHeight + 224);

  if (record.notes && record.notes.trim()) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'italic 14px system-ui, -apple-system, sans-serif';
    ctx.fillText(`Note: ${record.notes.trim().slice(0, 68)}`, 28, photoHeight + 252);
  } else if (resolvedCoords) {
    ctx.fillStyle = '#38bdf8';
    ctx.font = '600 14px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(buildGoogleMapsUrl(resolvedCoords), 28, photoHeight + 252);
  }

  const blob = await canvasToJpegBlob(canvas, 0.9);
  const safeId = displayEmpId.replace(/[^A-Za-z0-9_-]/g, '');
  const file = new File([blob], `Navira_${safeId}_${record.date}_${eventType.toUpperCase()}.jpg`, {
    type: 'image/jpeg',
  });
  const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
  return { file, dataUrl };
}

export function canShareFiles(file: File): boolean {
  if (typeof navigator === 'undefined') return false;
  if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
    return false;
  }
  try {
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

export async function copyImageDataUrlToClipboard(dataUrl: string): Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.clipboard ||
    typeof navigator.clipboard.write !== 'function' ||
    typeof ClipboardItem === 'undefined'
  ) {
    return false;
  }
  try {
    const img = await loadImageElement(dataUrl);
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(img, 0, 0);
    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((blob) => resolve(blob), 'image/png'),
    );
    if (!pngBlob) return false;
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
    return true;
  } catch {
    return false;
  }
}
