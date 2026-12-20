import qrcode from 'qrcode-generator';
import type { PayNowProxyType } from '../types/print';

export interface PayNowInput {
  proxyType: PayNowProxyType;
  proxyValue: string;
  recipientName: string;
  amount: string;
  amountEditable: boolean;
  reference: string;
}

export interface PayNowQrResult {
  payload: string;
  normalizedProxy: string;
  displayProxy: string;
  displayAmount: string | null;
  isValid: boolean;
  validationMessage: string | null;
  moduleCount: number;
  modules: boolean[][];
}

function toAscii(input: string, maxLength: number): string {
  return input
    .replace(/[^\x20-\x7E]/g, '')
    .trim()
    .slice(0, maxLength);
}

function tlv(id: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${id}${len}${value}`;
}

/**
 * CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF, no reflection, final XOR 0x0000)
 * required for EMVCo Tag 63 checksum verification by Singapore PayNow / SGQR scanners.
 */
export function computeCrc16CcittFalse(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i += 1) {
    crc ^= (input.charCodeAt(i) & 0xff) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function normalizeSingaporeMobile(raw: string): {
  normalized: string;
  display: string;
  isValid: boolean;
  message: string | null;
} {
  const digits = raw.replace(/\D/g, '');
  let local8 = digits;

  if (digits.startsWith('65') && digits.length >= 10) {
    local8 = digits.slice(2, 10);
  } else if (digits.length > 8) {
    local8 = digits.slice(0, 8);
  }

  if (local8.length === 0) {
    return {
      normalized: '+6591234567',
      display: '+65 9123 4567',
      isValid: false,
      message: 'Enter an 8-digit Singapore mobile number (e.g. 9123 4567).',
    };
  }

  const isSgMobile = /^[89]\d{7}$/.test(local8);
  const formattedLocal =
    local8.length > 4 ? `${local8.slice(0, 4)} ${local8.slice(4)}` : local8;

  if (!isSgMobile) {
    return {
      normalized: `+65${local8}`,
      display: `+65 ${formattedLocal}`,
      isValid: false,
      message:
        'Singapore PayNow mobile numbers should be 8 digits starting with 8 or 9.',
    };
  }

  return {
    normalized: `+65${local8}`,
    display: `+65 ${formattedLocal}`,
    isValid: true,
    message: null,
  };
}

function normalizeUen(raw: string): {
  normalized: string;
  display: string;
  isValid: boolean;
  message: string | null;
} {
  const cleaned = raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 13);

  if (cleaned.length === 0) {
    return {
      normalized: '202412345K',
      display: '202412345K',
      isValid: false,
      message: 'Enter your registered Singapore business UEN (9–13 characters).',
    };
  }

  // Standard ACRA UEN is 9 or 10 alphanumeric chars, plus optional 3-char PayNow suffix.
  const isValidUen = /^[A-Z0-9]{9,13}$/.test(cleaned);
  return {
    normalized: cleaned,
    display: cleaned,
    isValid: isValidUen,
    message: isValidUen
      ? null
      : 'UEN should be 9–10 alphanumeric characters (up to 13 with PayNow suffix).',
  };
}

function parseOptionalAmount(raw: string): {
  formatted: string | null;
  isValid: boolean;
  message: string | null;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { formatted: null, isValid: true, message: null };
  }
  const numeric = Number(trimmed.replace(/,/g, ''));
  if (!Number.isFinite(numeric) || numeric <= 0 || numeric > 999999.99) {
    return {
      formatted: null,
      isValid: false,
      message: 'Enter a valid SGD amount greater than 0, or leave blank.',
    };
  }
  return {
    formatted: numeric.toFixed(2),
    isValid: true,
    message: null,
  };
}

/**
 * Build a spec-compliant Singapore PayNow EMVCo Merchant-Presented Mode QR payload
 * and encode it offline into an ISO/IEC 18004 boolean module matrix.
 */
export function buildPayNowQr(input: PayNowInput): PayNowQrResult {
  const proxyInfo =
    input.proxyType === 'mobile'
      ? normalizeSingaporeMobile(input.proxyValue)
      : normalizeUen(input.proxyValue);

  const amountInfo = parseOptionalAmount(input.amount);
  const merchantName = toAscii(input.recipientName, 25) || 'NA';
  const reference = toAscii(input.reference, 25);

  const hasAmount = amountInfo.formatted !== null;
  const editableFlag = hasAmount && !input.amountEditable ? '0' : '1';
  const initiationMethod = hasAmount && !input.amountEditable ? '12' : '11';

  const merchantAccountInfo = [
    tlv('00', 'SG.PAYNOW'),
    tlv('01', input.proxyType === 'mobile' ? '0' : '2'),
    tlv('02', proxyInfo.normalized),
    tlv('03', editableFlag),
  ].join('');

  const segments: string[] = [
    tlv('00', '01'), // Payload Format Indicator
    tlv('01', initiationMethod), // 11 = Static reusable, 12 = Dynamic/fixed amount
    tlv('26', merchantAccountInfo), // PayNow Merchant Account Info
    tlv('52', '0000'), // Merchant Category Code
    tlv('53', '702'), // Currency: 702 = SGD
  ];

  if (amountInfo.formatted !== null) {
    segments.push(tlv('54', amountInfo.formatted));
  }

  segments.push(
    tlv('58', 'SG'),
    tlv('59', merchantName),
    tlv('60', 'Singapore')
  );

  if (reference.length > 0) {
    segments.push(tlv('62', tlv('01', reference)));
  }

  const unsignedPayload = `${segments.join('')}6304`;
  const crc = computeCrc16CcittFalse(unsignedPayload);
  const payload = `${unsignedPayload}${crc}`;

  const qr = qrcode(0, 'M');
  qr.addData(payload, 'Byte');
  qr.make();

  const moduleCount = qr.getModuleCount();
  const modules: boolean[][] = [];
  for (let row = 0; row < moduleCount; row += 1) {
    const rowCells: boolean[] = [];
    for (let col = 0; col < moduleCount; col += 1) {
      rowCells.push(qr.isDark(row, col));
    }
    modules.push(rowCells);
  }

  return {
    payload,
    normalizedProxy: proxyInfo.normalized,
    displayProxy: proxyInfo.display,
    displayAmount: amountInfo.formatted,
    isValid: proxyInfo.isValid && amountInfo.isValid,
    validationMessage: proxyInfo.message ?? amountInfo.message,
    moduleCount,
    modules,
  };
}

function fmt(n: number): string {
  return Number(n.toFixed(3)).toString();
}

/**
 * Converts a QR module matrix into a single clean pure-SVG path string by merging
 * consecutive horizontal dark modules per row. Avoids SVG transforms and eliminates
 * horizontal sub-pixel seams when compiled by svg2pdf.js.
 */
export function buildQrVectorPath(
  modules: boolean[][],
  originX: number,
  originY: number,
  sizePt: number
): string {
  const count = modules.length;
  if (count === 0) {
    return '';
  }

  const cell = sizePt / count;
  // Tiny 0.03pt bleed prevents faint white hairline gaps between stacked rows in PDF viewers.
  const cellHeight = cell + 0.03;
  const commands: string[] = [];

  for (let row = 0; row < count; row += 1) {
    const rowData = modules[row];
    let col = 0;
    while (col < count) {
      if (!rowData[col]) {
        col += 1;
        continue;
      }
      const startCol = col;
      while (col < count && rowData[col]) {
        col += 1;
      }
      const runWidth = (col - startCol) * cell + 0.03;
      const x = originX + startCol * cell;
      const y = originY + row * cell;
      commands.push(
        `M${fmt(x)} ${fmt(y)}h${fmt(runWidth)}v${fmt(cellHeight)}h${fmt(-runWidth)}Z`
      );
    }
  }

  return commands.join('');
}
