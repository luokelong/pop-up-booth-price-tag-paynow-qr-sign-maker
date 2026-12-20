import type {
  BoothKitFormState,
  HostTier,
  PaperConfig,
  PriceTagItem,
  ThemeId,
  ThemeOption,
} from '../types/print';
import { buildQrVectorPath, type PayNowQrResult } from '../utils/payNowQr';

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'ink-saver',
    name: 'Ink Saver',
    description: 'Crisp black & white minimalist booth print',
    isPro: false,
    swatchClasses: ['bg-[#FFFFFF]', 'bg-[#111111]', 'bg-[#666666]'],
  },
  {
    id: 'paynow-plum',
    name: 'PayNow Plum',
    description: 'Signature PayNow plum accents with clean white QR card',
    isPro: true,
    swatchClasses: ['bg-[#FBF8FC]', 'bg-[#7C1B7B]', 'bg-[#2A162D]'],
  },
  {
    id: 'artisan-kraft',
    name: 'Artisan Kraft',
    description: 'Warm market parchment with espresso & terracotta tones',
    isPro: true,
    swatchClasses: ['bg-[#F7F1E5]', 'bg-[#B85D3B]', 'bg-[#3B2A20]'],
  },
  {
    id: 'boutique-serif',
    name: 'Boutique Serif',
    description: 'Navy double-rule frame with gold accents & serif type',
    isPro: true,
    swatchClasses: ['bg-[#FFFFFF]', 'bg-[#1B365D]', 'bg-[#A6864B]'],
  },
];

interface ThemeVectorPalette {
  pageFill: string;
  cardFill: string;
  qrCardFill: string;
  qrDark: string;
  qrBorder: string;
  frameStroke: string;
  frameWidth: number;
  innerFrameStroke: string | null;
  accentFill: string;
  accentText: string;
  softBandFill: string;
  headingFill: string;
  bodyFill: string;
  mutedFill: string;
  ruleStroke: string;
  cutGuideStroke: string;
  foldGuideStroke: string;
  titleFont: string;
  bodyFont: string;
  monoFont: string;
}

const THEME_PALETTES: Record<ThemeId, ThemeVectorPalette> = {
  'ink-saver': {
    pageFill: '#FFFFFF',
    cardFill: '#FFFFFF',
    qrCardFill: '#FFFFFF',
    qrDark: '#111111',
    qrBorder: '#111111',
    frameStroke: '#111111',
    frameWidth: 0.9,
    innerFrameStroke: null,
    accentFill: '#111111',
    accentText: '#FFFFFF',
    softBandFill: '#F4F4F5',
    headingFill: '#111111',
    bodyFill: '#333333',
    mutedFill: '#666666',
    ruleStroke: '#D4D4D8',
    cutGuideStroke: '#94A3B8',
    foldGuideStroke: '#64748B',
    titleFont: '"Helvetica", Arial, sans-serif',
    bodyFont: '"Helvetica", Arial, sans-serif',
    monoFont: '"Courier", monospace',
  },
  'paynow-plum': {
    pageFill: '#FBF8FC',
    cardFill: '#FFFFFF',
    qrCardFill: '#FFFFFF',
    qrDark: '#7C1B7B',
    qrBorder: '#7C1B7B',
    frameStroke: '#7C1B7B',
    frameWidth: 1.1,
    innerFrameStroke: null,
    accentFill: '#7C1B7B',
    accentText: '#FFFFFF',
    softBandFill: '#F2E5F4',
    headingFill: '#2A162D',
    bodyFill: '#513954',
    mutedFill: '#7A637D',
    ruleStroke: '#DFC8E3',
    cutGuideStroke: '#B992BF',
    foldGuideStroke: '#8F5A96',
    titleFont: '"Helvetica", Arial, sans-serif',
    bodyFont: '"Helvetica", Arial, sans-serif',
    monoFont: '"Courier", monospace',
  },
  'artisan-kraft': {
    pageFill: '#F7F1E5',
    cardFill: '#FFFDF9',
    qrCardFill: '#FFFDF9',
    qrDark: '#3B2A20',
    qrBorder: '#C7B299',
    frameStroke: '#B85D3B',
    frameWidth: 1.1,
    innerFrameStroke: null,
    accentFill: '#B85D3B',
    accentText: '#FFFDF9',
    softBandFill: '#EFE5D3',
    headingFill: '#3B2A20',
    bodyFill: '#634B3C',
    mutedFill: '#866E5E',
    ruleStroke: '#D9C8B2',
    cutGuideStroke: '#B59D82',
    foldGuideStroke: '#8E7358',
    titleFont: '"Helvetica", Arial, sans-serif',
    bodyFont: '"Helvetica", Arial, sans-serif',
    monoFont: '"Courier", monospace',
  },
  'boutique-serif': {
    pageFill: '#FFFFFF',
    cardFill: '#FFFFFF',
    qrCardFill: '#FFFFFF',
    qrDark: '#1B365D',
    qrBorder: '#A6864B',
    frameStroke: '#1B365D',
    frameWidth: 1.25,
    innerFrameStroke: '#A6864B',
    accentFill: '#1B365D',
    accentText: '#FFFFFF',
    softBandFill: '#F4F6FA',
    headingFill: '#1B365D',
    bodyFill: '#3E5270',
    mutedFill: '#647692',
    ruleStroke: '#D6DCE6',
    cutGuideStroke: '#9BA9BE',
    foldGuideStroke: '#6D7F9C',
    titleFont: '"Times", Georgia, serif',
    bodyFont: '"Times", Georgia, serif',
    monoFont: '"Courier", monospace',
  },
};

function clampText(text: string, maxChars: number): string {
  const cleaned = text.trim();
  if (cleaned.length <= maxChars) {
    return cleaned;
  }
  return `${cleaned.slice(0, maxChars - 1).trimEnd()}…`;
}

/**
 * Splits short retail labels cleanly across up to maxLines without horizontal overflow.
 */
function wrapSvgLines(
  text: string,
  maxCharsPerLine: number,
  maxLines: number
): string[] {
  const cleaned = text.trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return [];
  }

  const words = cleaned.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word;
      continue;
    }
    if (`${current} ${word}`.length <= maxCharsPerLine) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) {
        break;
      }
    }
  }

  if (current) {
    if (lines.length === maxLines - 1) {
      const usedWordsCount = lines.join(' ').split(' ').filter(Boolean).length;
      const remainder = words.slice(usedWordsCount).join(' ');
      lines.push(clampText(remainder || current, maxCharsPerLine));
    } else {
      lines.push(clampText(current, maxCharsPerLine));
    }
  }

  return lines.slice(0, maxLines);
}

function formatTagPrice(currencySymbol: string, rawPrice: string): string {
  const trimmed = rawPrice.trim();
  if (!trimmed) {
    return '';
  }
  const currency = currencySymbol.trim();
  if (!currency) {
    return trimmed;
  }
  if (trimmed.startsWith(currency)) {
    return trimmed;
  }
  return `${currency}${trimmed}`;
}

export interface BoothCanvasProps {
  formState: BoothKitFormState;
  payNowQr: PayNowQrResult;
  paper: PaperConfig;
  hostTier?: HostTier;
  sheetWidthClass?: string;
  onRegisterSvg: (pageIndex: number, el: SVGSVGElement | null) => void;
}

export function getActivePages(
  sheetMode: BoothKitFormState['sheetMode']
): Array<'sign' | 'tags'> {
  if (sheetMode === 'sign') {
    return ['sign'];
  }
  if (sheetMode === 'tags') {
    return ['tags'];
  }
  return ['sign', 'tags'];
}

export function BoothCanvas({
  formState,
  payNowQr,
  paper,
  hostTier = 'free',
  sheetWidthClass = 'sheet-fit-letter',
  onRegisterSvg,
}: BoothCanvasProps) {
  const palette = THEME_PALETTES[formState.themeId];
  const activeTheme =
    THEME_OPTIONS.find((option) => option.id === formState.themeId) ??
    THEME_OPTIONS[0];
  const showFreeWatermark = hostTier !== 'pro' && !activeTheme.isPro;

  const pages = getActivePages(formState.sheetMode);
  const totalPages = pages.length;
  const aspectClass =
    paper.id === 'a4' ? 'aspect-[595.28/841.89]' : 'aspect-[612/792]';

  return (
    <>
      {pages.map((pageType, pageIndex) => {
        const pageNumber = pageIndex + 1;
        return (
          <div
            key={`${paper.id}-${pageType}-${formState.signLayout}-${formState.tagLayout}`}
            className={`print-sheet-frame mx-auto shrink-0 overflow-hidden ${aspectClass} ${sheetWidthClass} bg-white shadow-[0_12px_32px_rgba(15,23,42,0.12),0_2px_6px_rgba(15,23,42,0.06)] ring-1 ring-slate-900/8`}
          >
            {pageType === 'sign' ? (
              <PayNowSignSvg
                formState={formState}
                payNowQr={payNowQr}
                paper={paper}
                palette={palette}
                showFreeWatermark={showFreeWatermark}
                pageNumber={pageNumber}
                totalPages={totalPages}
                svgRef={(el) => onRegisterSvg(pageIndex, el)}
              />
            ) : (
              <PriceTagsSvg
                formState={formState}
                paper={paper}
                palette={palette}
                showFreeWatermark={showFreeWatermark}
                pageNumber={pageNumber}
                totalPages={totalPages}
                svgRef={(el) => onRegisterSvg(pageIndex, el)}
              />
            )}
          </div>
        );
      })}
    </>
  );
}

interface SignSvgProps {
  formState: BoothKitFormState;
  payNowQr: PayNowQrResult;
  paper: PaperConfig;
  palette: ThemeVectorPalette;
  showFreeWatermark: boolean;
  pageNumber: number;
  totalPages: number;
  svgRef: (el: SVGSVGElement | null) => void;
}

function PayNowSignSvg({
  formState,
  payNowQr,
  paper,
  palette,
  showFreeWatermark,
  pageNumber,
  totalPages,
  svgRef,
}: SignSvgProps) {
  const { widthPt, heightPt, marginPt } = paper;
  const innerX = marginPt;
  const innerY = marginPt;
  const innerW = widthPt - marginPt * 2;
  const innerH = heightPt - marginPt * 2;
  const centerX = widthPt / 2;

  const boothName = clampText(formState.boothName || 'Sunday Clay Studio', 34);
  const boothTagline = clampText(formState.boothTagline, 58);
  const boothFooter = clampText(formState.boothFooter, 44);
  const recipientName = clampText(
    formState.recipientName || formState.boothName || 'Sunday Clay Studio',
    36
  );
  const proxyLabel = formState.proxyType === 'mobile' ? 'MOBILE' : 'UEN';
  const reference = clampText(formState.reference, 28);
  const amountLine = payNowQr.displayAmount
    ? `S$${payNowQr.displayAmount} · ${formState.amountEditable ? 'Editable' : 'Fixed Amount'}`
    : null;

  if (formState.signLayout === 'tent') {
    const midY = heightPt / 2;
    const halfInnerTop = marginPt + 10;
    const halfInnerH = midY - marginPt - 20;
    const topCenterY = halfInnerTop + halfInnerH / 2;
    const bottomStartY = midY + 10;

    const renderTentPanel = (panelTopY: number, isInverted: boolean) => {
      const panelPadX = 24;
      const panelX = innerX + panelPadX;
      const panelW = innerW - panelPadX * 2;
      const qrBoxSize = Math.min(182, halfInnerH - 46);
      const qrQuiet = 15;
      const qrDrawSize = qrBoxSize - qrQuiet * 2;
      const qrBoxX = panelX + 8;
      const qrBoxY = panelTopY + (halfInnerH - qrBoxSize) / 2 + 6;
      const qrPath = buildQrVectorPath(
        payNowQr.modules,
        qrBoxX + qrQuiet,
        qrBoxY + qrQuiet,
        qrDrawSize
      );

      const textX = qrBoxX + qrBoxSize + 28;
      const textMaxW = panelX + panelW - textX - 4;
      const nameFontSize = boothName.length > 22 ? 17 : 20;
      const nameLines = wrapSvgLines(boothName, 20, 2);
      const baseTextY = qrBoxY + 26;

      return (
        <g
          transform={
            isInverted ? `rotate(180, ${centerX}, ${topCenterY})` : undefined
          }
        >
          {/* Subtle minimalist panel frame */}
          <rect
            x={innerX}
            y={panelTopY}
            width={innerW}
            height={halfInnerH}
            fill={palette.cardFill}
            stroke={palette.frameStroke}
            strokeWidth={palette.frameWidth}
          />
          {palette.innerFrameStroke ? (
            <rect
              x={innerX + 4}
              y={panelTopY + 4}
              width={innerW - 8}
              height={halfInnerH - 8}
              fill="none"
              stroke={palette.innerFrameStroke}
              strokeWidth={0.6}
            />
          ) : null}

          {/* Left QR Card Column */}
          <rect
            x={qrBoxX}
            y={qrBoxY - 22}
            width={qrBoxSize}
            height={18}
            rx={3}
            fill={palette.accentFill}
          />
          <text
            x={qrBoxX + qrBoxSize / 2}
            y={qrBoxY - 9.5}
            fill={palette.accentText}
            fontFamily={palette.titleFont}
            fontSize={8.5}
            fontWeight={700}
            letterSpacing={1.4}
            textAnchor="middle"
            dominantBaseline="alphabetic"
          >
            PAYNOW QR
          </text>

          <rect
            x={qrBoxX}
            y={qrBoxY}
            width={qrBoxSize}
            height={qrBoxSize}
            rx={4}
            fill={palette.qrCardFill}
            stroke={palette.qrBorder}
            strokeWidth={1}
          />
          <path d={qrPath} fill={palette.qrDark} />

          {/* Right Typography Column */}
          <text
            x={textX}
            y={baseTextY - 12}
            fill={palette.mutedFill}
            fontFamily={palette.monoFont}
            fontSize={8}
            fontWeight={700}
            letterSpacing={1.2}
            dominantBaseline="alphabetic"
          >
            SCAN TO PAY · SGD
          </text>

          {nameLines.map((line, idx) => (
            <text
              key={idx}
              x={textX}
              y={baseTextY + 12 + idx * (nameFontSize + 4)}
              fill={palette.headingFill}
              fontFamily={palette.titleFont}
              fontSize={nameFontSize}
              fontWeight={700}
              dominantBaseline="alphabetic"
            >
              {line}
            </text>
          ))}

          {boothTagline ? (
            <text
              x={textX}
              y={baseTextY + 14 + nameLines.length * (nameFontSize + 4)}
              fill={palette.bodyFill}
              fontFamily={palette.bodyFont}
              fontSize={10}
              dominantBaseline="alphabetic"
            >
              {clampText(boothTagline, 34)}
            </text>
          ) : null}

          <line
            x1={textX}
            y1={qrBoxY + qrBoxSize - 88}
            x2={textX + Math.min(textMaxW, 120)}
            y2={qrBoxY + qrBoxSize - 88}
            stroke={palette.ruleStroke}
            strokeWidth={0.9}
          />

          <text
            x={textX}
            y={qrBoxY + qrBoxSize - 68}
            fill={palette.mutedFill}
            fontFamily={palette.bodyFont}
            fontSize={8.5}
            dominantBaseline="alphabetic"
          >
            PayNow Recipient
          </text>
          <text
            x={textX}
            y={qrBoxY + qrBoxSize - 51}
            fill={palette.headingFill}
            fontFamily={palette.titleFont}
            fontSize={12.5}
            fontWeight={700}
            dominantBaseline="alphabetic"
          >
            {clampText(recipientName, 26)}
          </text>
          <text
            x={textX}
            y={qrBoxY + qrBoxSize - 33}
            fill={palette.bodyFill}
            fontFamily={palette.monoFont}
            fontSize={11}
            fontWeight={700}
            dominantBaseline="alphabetic"
          >
            {`${proxyLabel}: ${payNowQr.displayProxy}`}
          </text>

          {amountLine ? (
            <text
              x={textX}
              y={qrBoxY + qrBoxSize - 16}
              fill={palette.headingFill}
              fontFamily={palette.bodyFont}
              fontSize={9.5}
              fontWeight={700}
              dominantBaseline="alphabetic"
            >
              {amountLine}
            </text>
          ) : reference ? (
            <text
              x={textX}
              y={qrBoxY + qrBoxSize - 16}
              fill={palette.mutedFill}
              fontFamily={palette.monoFont}
              fontSize={9}
              dominantBaseline="alphabetic"
            >
              {`Ref: ${clampText(reference, 22)}`}
            </text>
          ) : null}

          {boothFooter ? (
            <text
              x={textX}
              y={qrBoxY + qrBoxSize}
              fill={palette.mutedFill}
              fontFamily={palette.bodyFont}
              fontSize={8.5}
              dominantBaseline="alphabetic"
            >
              {clampText(boothFooter, 32)}
            </text>
          ) : null}
        </g>
      );
    };

    const footerY = heightPt - marginPt + 15;

    return (
      <svg
        ref={svgRef}
        xmlns="http://www.w3.org/2000/svg"
        width={widthPt}
        height={heightPt}
        viewBox={`0 0 ${widthPt} ${heightPt}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-auto block"
        role="img"
        aria-label={`${boothName} PayNow QR Folded Tent Sign - Page ${pageNumber} of ${totalPages}`}
      >
        <rect x={0} y={0} width={widthPt} height={heightPt} fill={palette.pageFill} />

        {/* Top Inverted Panel (Back of Folded Tabletop Tent) */}
        {renderTentPanel(halfInnerTop, true)}

        {/* Center Horizontal Fold Line */}
        <line
          x1={innerX - 8}
          y1={midY}
          x2={innerX + innerW + 8}
          y2={midY}
          stroke={palette.foldGuideStroke}
          strokeWidth={0.8}
          strokeDasharray="6 4"
        />
        <rect
          x={centerX - 48}
          y={midY - 7}
          width={96}
          height={14}
          fill={palette.pageFill}
        />
        <text
          x={centerX}
          y={midY + 3}
          fill={palette.mutedFill}
          fontFamily={palette.monoFont}
          fontSize={7.5}
          letterSpacing={1.1}
          textAnchor="middle"
          dominantBaseline="alphabetic"
        >
          FOLD ALONG LINE
        </text>

        {/* Bottom Upright Panel (Front of Folded Tabletop Tent) */}
        {renderTentPanel(bottomStartY, false)}

        {/* Page Footer */}
        <text
          x={innerX}
          y={footerY}
          fill={palette.mutedFill}
          fontFamily={palette.monoFont}
          fontSize={7.5}
          dominantBaseline="alphabetic"
        >
          Folded Tabletop PayNow Sign
        </text>

        {showFreeWatermark ? (
          <text
            x={centerX}
            y={footerY}
            fill="#999999"
            fontFamily={palette.bodyFont}
            fontSize={8}
            letterSpacing={0.4}
            textAnchor="middle"
            dominantBaseline="alphabetic"
          >
            PrintReadyTool.com
          </text>
        ) : null}

        <text
          x={innerX + innerW}
          y={footerY}
          fill={palette.mutedFill}
          fontFamily={palette.monoFont}
          fontSize={7.5}
          textAnchor="end"
          dominantBaseline="alphabetic"
        >
          {`Page ${pageNumber} of ${totalPages}`}
        </text>
      </svg>
    );
  }

  // Standee Layout (Full-page upright display for A4 / US Letter acrylic holders)
  const headerBandH =
    formState.themeId === 'paynow-plum' || formState.themeId === 'artisan-kraft'
      ? 10
      : 0;
  const boothFontSize = boothName.length > 24 ? 22 : 27;
  const headerStartY = innerY + headerBandH + 48;

  const qrCardSize = Math.min(256, innerW - 120);
  const qrQuiet = 22;
  const qrDrawSize = qrCardSize - qrQuiet * 2;
  const qrCardX = centerX - qrCardSize / 2;
  const qrCardY = innerY + (boothTagline ? 176 : 158);
  const qrPath = buildQrVectorPath(
    payNowQr.modules,
    qrCardX + qrQuiet,
    qrCardY + qrQuiet,
    qrDrawSize
  );

  const detailStartY = qrCardY + qrCardSize + 36;
  const stepsY = innerY + innerH - 72;
  const footerY = innerY + innerH - 18;
  const cornerLen = 14;

  return (
    <svg
      ref={svgRef}
      xmlns="http://www.w3.org/2000/svg"
      width={widthPt}
      height={heightPt}
      viewBox={`0 0 ${widthPt} ${heightPt}`}
      preserveAspectRatio="xMidYMid meet"
      className="w-full h-auto block"
      role="img"
      aria-label={`${boothName} PayNow QR Counter Sign - Page ${pageNumber} of ${totalPages}`}
    >
      {/* Flat page backdrop */}
      <rect x={0} y={0} width={widthPt} height={heightPt} fill={palette.pageFill} />

      {/* Outer print-safe margin frame */}
      <rect
        x={innerX}
        y={innerY}
        width={innerW}
        height={innerH}
        fill={formState.themeId === 'ink-saver' ? '#FFFFFF' : palette.pageFill}
        stroke={palette.frameStroke}
        strokeWidth={palette.frameWidth}
      />

      {/* Boutique Serif classic double-rule inset */}
      {palette.innerFrameStroke ? (
        <rect
          x={innerX + 5}
          y={innerY + 5}
          width={innerW - 10}
          height={innerH - 10}
          fill="none"
          stroke={palette.innerFrameStroke}
          strokeWidth={0.7}
        />
      ) : null}

      {/* Top accent strip for PayNow Plum & Artisan Kraft */}
      {headerBandH > 0 ? (
        <rect
          x={innerX}
          y={innerY}
          width={innerW}
          height={headerBandH}
          fill={palette.accentFill}
        />
      ) : null}

      {/* Booth Header */}
      <text
        x={centerX}
        y={headerStartY}
        fill={palette.headingFill}
        fontFamily={palette.titleFont}
        fontSize={boothFontSize}
        fontWeight={700}
        textAnchor="middle"
        dominantBaseline="alphabetic"
      >
        {boothName}
      </text>

      {boothTagline ? (
        <text
          x={centerX}
          y={headerStartY + 23}
          fill={palette.bodyFill}
          fontFamily={palette.bodyFont}
          fontSize={12}
          textAnchor="middle"
          dominantBaseline="alphabetic"
        >
          {boothTagline}
        </text>
      ) : null}

      <line
        x1={centerX - 64}
        y1={headerStartY + (boothTagline ? 42 : 24)}
        x2={centerX + 64}
        y2={headerStartY + (boothTagline ? 42 : 24)}
        stroke={palette.ruleStroke}
        strokeWidth={1}
      />

      {/* PayNow Kicker Badge above QR */}
      <rect
        x={centerX - 66}
        y={qrCardY - 46}
        width={132}
        height={24}
        rx={4}
        fill={palette.accentFill}
      />
      <text
        x={centerX}
        y={qrCardY - 30}
        fill={palette.accentText}
        fontFamily={palette.titleFont}
        fontSize={10.5}
        fontWeight={700}
        letterSpacing={1.8}
        textAnchor="middle"
        dominantBaseline="alphabetic"
      >
        PAYNOW
      </text>
      <text
        x={centerX}
        y={qrCardY - 10}
        fill={palette.mutedFill}
        fontFamily={palette.bodyFont}
        fontSize={9.5}
        textAnchor="middle"
        dominantBaseline="alphabetic"
      >
        Scan with any Singapore banking app
      </text>

      {/* High-Contrast Quiet-Zone QR Card */}
      <rect
        x={qrCardX}
        y={qrCardY}
        width={qrCardSize}
        height={qrCardSize}
        rx={6}
        fill={palette.qrCardFill}
        stroke={palette.qrBorder}
        strokeWidth={1.1}
      />

      {/* Subtle Vector Corner Framing Marks */}
      <g stroke={palette.accentFill} strokeWidth={2} fill="none">
        <path
          d={`M${qrCardX - 6} ${qrCardY + cornerLen}V${qrCardY - 6}H${qrCardX + cornerLen}`}
        />
        <path
          d={`M${qrCardX + qrCardSize - cornerLen} ${qrCardY - 6}H${qrCardX + qrCardSize + 6}V${qrCardY + cornerLen}`}
        />
        <path
          d={`M${qrCardX - 6} ${qrCardY + qrCardSize - cornerLen}V${qrCardY + qrCardSize + 6}H${qrCardX + cornerLen}`}
        />
        <path
          d={`M${qrCardX + qrCardSize - cornerLen} ${qrCardY + qrCardSize + 6}H${qrCardX + qrCardSize + 6}V${qrCardY + qrCardSize - cornerLen}`}
        />
      </g>

      {/* Pure Vector PayNow QR Path */}
      <path d={qrPath} fill={palette.qrDark} />

      {/* Recipient & PayNow Details */}
      <text
        x={centerX}
        y={detailStartY}
        fill={palette.headingFill}
        fontFamily={palette.titleFont}
        fontSize={16}
        fontWeight={700}
        textAnchor="middle"
        dominantBaseline="alphabetic"
      >
        {recipientName}
      </text>

      <text
        x={centerX}
        y={detailStartY + 23}
        fill={palette.bodyFill}
        fontFamily={palette.monoFont}
        fontSize={13}
        fontWeight={700}
        letterSpacing={0.5}
        textAnchor="middle"
        dominantBaseline="alphabetic"
      >
        {`${proxyLabel}: ${payNowQr.displayProxy}`}
      </text>

      {amountLine || reference ? (
        <text
          x={centerX}
          y={detailStartY + 46}
          fill={palette.mutedFill}
          fontFamily={palette.bodyFont}
          fontSize={10.5}
          textAnchor="middle"
          dominantBaseline="alphabetic"
        >
          {[amountLine, reference ? `Ref: ${reference}` : null]
            .filter(Boolean)
            .join('   ·   ')}
        </text>
      ) : null}

      {/* Optional 3-Step Counter Instructions */}
      {formState.showScanSteps ? (
        <g>
          <line
            x1={innerX + 36}
            y1={stepsY - 18}
            x2={innerX + innerW - 36}
            y2={stepsY - 18}
            stroke={palette.ruleStroke}
            strokeWidth={0.75}
          />
          {[
            { num: '01', label: 'Open Bank App' },
            { num: '02', label: 'Scan PayNow QR' },
            { num: '03', label: 'Pay & Show Screen' },
          ].map((step, idx) => {
            const colW = (innerW - 72) / 3;
            const colCenterX = innerX + 36 + colW * idx + colW / 2;
            return (
              <g key={step.num}>
                <text
                  x={colCenterX}
                  y={stepsY + 2}
                  fill={palette.accentFill}
                  fontFamily={palette.monoFont}
                  fontSize={9}
                  fontWeight={700}
                  textAnchor="middle"
                  dominantBaseline="alphabetic"
                >
                  {step.num}
                </text>
                <text
                  x={colCenterX}
                  y={stepsY + 17}
                  fill={palette.bodyFill}
                  fontFamily={palette.bodyFont}
                  fontSize={9.5}
                  textAnchor="middle"
                  dominantBaseline="alphabetic"
                >
                  {step.label}
                </text>
              </g>
            );
          })}
        </g>
      ) : null}

      {/* Footer Line (Left: Booth Handle | Center: Conditional Watermark | Right: PayNow SGD) */}
      <text
        x={innerX + 22}
        y={footerY}
        fill={palette.mutedFill}
        fontFamily={palette.bodyFont}
        fontSize={8.5}
        dominantBaseline="alphabetic"
      >
        {boothFooter || 'PayNow Instant Transfer'}
      </text>

      {showFreeWatermark ? (
        <text
          x={centerX}
          y={footerY}
          fill="#999999"
          fontFamily={palette.bodyFont}
          fontSize={8}
          letterSpacing={0.4}
          textAnchor="middle"
          dominantBaseline="alphabetic"
        >
          PrintReadyTool.com
        </text>
      ) : null}

      <text
        x={innerX + innerW - 22}
        y={footerY}
        fill={palette.mutedFill}
        fontFamily={palette.monoFont}
        fontSize={8}
        textAnchor="end"
        dominantBaseline="alphabetic"
      >
        {`PayNow · SGD`}
      </text>
    </svg>
  );
}

interface PriceTagsSvgProps {
  formState: BoothKitFormState;
  paper: PaperConfig;
  palette: ThemeVectorPalette;
  showFreeWatermark: boolean;
  pageNumber: number;
  totalPages: number;
  svgRef: (el: SVGSVGElement | null) => void;
}

function PriceTagsSvg({
  formState,
  paper,
  palette,
  showFreeWatermark,
  pageNumber,
  totalPages,
  svgRef,
}: PriceTagsSvgProps) {
  const { widthPt, heightPt, marginPt } = paper;
  const innerX = marginPt;
  const innerY = marginPt;
  const innerW = widthPt - marginPt * 2;
  const innerH = heightPt - marginPt * 2;
  const centerX = widthPt / 2;

  const isTentCard = formState.tagLayout === 'tent-card';
  const cols = isTentCard ? 2 : 3;
  const rows = 3;
  const slotCount = cols * rows;

  const boothName = clampText(formState.boothName || 'Sunday Clay Studio', 28);
  const boothUpper = boothName.toUpperCase();

  const headerH = 22;
  const footerH = 18;
  const gridTopY = innerY + headerH;
  const gridH = innerH - headerH - footerH;
  const gapX = isTentCard ? 14 : 12;
  const gapY = 12;
  const cellW = (innerW - gapX * (cols - 1)) / cols;
  const cellH = (gridH - gapY * (rows - 1)) / rows;
  const footerY = innerY + innerH - 3;

  const slots: PriceTagItem[] = Array.from({ length: slotCount }, (_, idx) => {
    return (
      formState.tags[idx] ?? {
        id: `empty-${idx}`,
        name: '',
        price: '',
        note: '',
      }
    );
  });

  return (
    <svg
      ref={svgRef}
      xmlns="http://www.w3.org/2000/svg"
      width={widthPt}
      height={heightPt}
      viewBox={`0 0 ${widthPt} ${heightPt}`}
      preserveAspectRatio="xMidYMid meet"
      className="w-full h-auto block"
      role="img"
      aria-label={`${boothName} Printable Price Tags - Page ${pageNumber} of ${totalPages}`}
    >
      <rect x={0} y={0} width={widthPt} height={heightPt} fill={palette.pageFill} />

      {/* Quiet Sheet Header */}
      <text
        x={innerX}
        y={innerY + 10}
        fill={palette.headingFill}
        fontFamily={palette.titleFont}
        fontSize={9.5}
        fontWeight={700}
        dominantBaseline="alphabetic"
      >
        {boothName}
      </text>
      <text
        x={innerX + innerW}
        y={innerY + 10}
        fill={palette.mutedFill}
        fontFamily={palette.monoFont}
        fontSize={8}
        textAnchor="end"
        dominantBaseline="alphabetic"
      >
        {isTentCard
          ? 'Folded Tent Price Cards (6 per sheet)'
          : 'Punched Hang Price Tags (9 per sheet)'}
      </text>

      {/* Price Tag Grid */}
      {slots.map((item, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const x = innerX + col * (cellW + gapX);
        const y = gridTopY + row * (cellH + gapY);
        const cx = x + cellW / 2;
        const formattedPrice = formatTagPrice(formState.currencySymbol, item.price);
        const displayNote = clampText(item.note, isTentCard ? 36 : 24);

        if (isTentCard) {
          const halfH = cellH / 2;
          const foldY = y + halfH;
          const backCenterY = y + halfH / 2;
          const nameLines = wrapSvgLines(item.name, 26, 2);
          const priceFontSize = formattedPrice.length > 8 ? 19 : 23;

          return (
            <g key={item.id}>
              {/* Outer Card Background + Cut Guide */}
              <rect
                x={x}
                y={y}
                width={cellW}
                height={cellH}
                fill={palette.cardFill}
                stroke={
                  formState.showCutGuides
                    ? palette.cutGuideStroke
                    : palette.ruleStroke
                }
                strokeWidth={0.75}
                strokeDasharray={formState.showCutGuides ? '4 3' : undefined}
              />

              {/* Back Fold Half (Rotated 180° for standing double-sided polish) */}
              <g transform={`rotate(180, ${cx}, ${backCenterY})`}>
                <text
                  x={cx}
                  y={y + halfH / 2 - 2}
                  fill={palette.headingFill}
                  fontFamily={palette.titleFont}
                  fontSize={10.5}
                  fontWeight={700}
                  letterSpacing={0.6}
                  textAnchor="middle"
                  dominantBaseline="alphabetic"
                >
                  {boothUpper}
                </text>
                <text
                  x={cx}
                  y={y + halfH / 2 + 13}
                  fill={palette.mutedFill}
                  fontFamily={palette.bodyFont}
                  fontSize={8}
                  textAnchor="middle"
                  dominantBaseline="alphabetic"
                >
                  PayNow Accepted
                </text>
              </g>

              {/* Center Dashed Fold Line */}
              <line
                x1={x}
                y1={foldY}
                x2={x + cellW}
                y2={foldY}
                stroke={palette.foldGuideStroke}
                strokeWidth={0.7}
                strokeDasharray="5 3"
              />
              <text
                x={x + cellW - 5}
                y={foldY - 3}
                fill={palette.mutedFill}
                fontFamily={palette.monoFont}
                fontSize={6.2}
                textAnchor="end"
                dominantBaseline="alphabetic"
              >
                FOLD
              </text>

              {/* Front Display Panel Accent Strip / Border */}
              {formState.themeId === 'paynow-plum' ||
              formState.themeId === 'artisan-kraft' ? (
                <rect
                  x={x + 0.5}
                  y={foldY + 0.5}
                  width={cellW - 1}
                  height={4}
                  fill={palette.accentFill}
                />
              ) : null}

              {palette.innerFrameStroke ? (
                <rect
                  x={x + 6}
                  y={foldY + 6}
                  width={cellW - 12}
                  height={halfH - 12}
                  fill="none"
                  stroke={palette.innerFrameStroke}
                  strokeWidth={0.55}
                />
              ) : null}

              {/* Front Panel Content */}
              <text
                x={cx}
                y={foldY + 20}
                fill={palette.mutedFill}
                fontFamily={palette.monoFont}
                fontSize={7}
                letterSpacing={1}
                textAnchor="middle"
                dominantBaseline="alphabetic"
              >
                {clampText(boothUpper, 28)}
              </text>

              {nameLines.length > 0 ? (
                nameLines.map((line, lineIdx) => (
                  <text
                    key={lineIdx}
                    x={cx}
                    y={foldY + 38 + lineIdx * 15}
                    fill={palette.headingFill}
                    fontFamily={palette.titleFont}
                    fontSize={13}
                    fontWeight={700}
                    textAnchor="middle"
                    dominantBaseline="alphabetic"
                  >
                    {line}
                  </text>
                ))
              ) : (
                <line
                  x1={x + 36}
                  y1={foldY + 42}
                  x2={x + cellW - 36}
                  y2={foldY + 42}
                  stroke={palette.ruleStroke}
                  strokeWidth={0.8}
                />
              )}

              {displayNote ? (
                <text
                  x={cx}
                  y={foldY + (nameLines.length > 1 ? 68 : 56)}
                  fill={palette.mutedFill}
                  fontFamily={palette.bodyFont}
                  fontSize={8.5}
                  textAnchor="middle"
                  dominantBaseline="alphabetic"
                >
                  {displayNote}
                </text>
              ) : null}

              {formattedPrice ? (
                <text
                  x={cx}
                  y={y + cellH - 15}
                  fill={palette.accentFill}
                  fontFamily={palette.titleFont}
                  fontSize={priceFontSize}
                  fontWeight={700}
                  textAnchor="middle"
                  dominantBaseline="alphabetic"
                >
                  {formattedPrice}
                </text>
              ) : (
                <g>
                  <text
                    x={cx - 40}
                    y={y + cellH - 18}
                    fill={palette.mutedFill}
                    fontFamily={palette.titleFont}
                    fontSize={14}
                    fontWeight={700}
                    dominantBaseline="alphabetic"
                  >
                    {formState.currencySymbol.trim() || 'S$'}
                  </text>
                  <line
                    x1={cx - 18}
                    y1={y + cellH - 16}
                    x2={cx + 42}
                    y2={y + cellH - 16}
                    stroke={palette.bodyFill}
                    strokeWidth={0.9}
                  />
                </g>
              )}
            </g>
          );
        }

        // Punched Retail Hang Tag (3 × 3 grid with chamfered top corners & hole punch circle)
        const bevel = 18;
        const tagOutlinePath = [
          `M${x + bevel} ${y}`,
          `L${x + cellW - bevel} ${y}`,
          `L${x + cellW} ${y + bevel}`,
          `L${x + cellW} ${y + cellH}`,
          `L${x} ${y + cellH}`,
          `L${x} ${y + bevel}`,
          'Z',
        ].join(' ');

        const inset = 6;
        const innerBevel = 14;
        const innerOutlinePath = [
          `M${x + inset + innerBevel} ${y + inset}`,
          `L${x + cellW - inset - innerBevel} ${y + inset}`,
          `L${x + cellW - inset} ${y + inset + innerBevel}`,
          `L${x + cellW - inset} ${y + cellH - inset}`,
          `L${x + inset} ${y + cellH - inset}`,
          `L${x + inset} ${y + inset + innerBevel}`,
          'Z',
        ].join(' ');

        const holeY = y + 20;
        const nameLines = wrapSvgLines(item.name, 18, 2);
        const priceFontSize = formattedPrice.length > 8 ? 20 : 24;

        return (
          <g key={item.id}>
            {/* Tag Shape + Cut Guide */}
            <path
              d={tagOutlinePath}
              fill={palette.cardFill}
              stroke={
                formState.showCutGuides
                  ? palette.cutGuideStroke
                  : palette.frameStroke
              }
              strokeWidth={formState.showCutGuides ? 0.8 : 0.9}
              strokeDasharray={formState.showCutGuides ? '4 3' : undefined}
            />

            {/* Boutique Serif inner bevel border */}
            {palette.innerFrameStroke ? (
              <path
                d={innerOutlinePath}
                fill="none"
                stroke={palette.innerFrameStroke}
                strokeWidth={0.55}
              />
            ) : null}

            {/* Subtle top band accent for PayNow Plum & Artisan Kraft */}
            {formState.themeId === 'paynow-plum' ||
            formState.themeId === 'artisan-kraft' ? (
              <rect
                x={x + 14}
                y={y + cellH - 22}
                width={cellW - 28}
                height={14}
                rx={2}
                fill={palette.softBandFill}
              />
            ) : null}

            {/* Punch Hole Guide */}
            <circle
              cx={cx}
              cy={holeY}
              r={5.5}
              fill={palette.pageFill}
              stroke={palette.frameStroke}
              strokeWidth={0.85}
            />

            {/* Booth Kicker */}
            <text
              x={cx}
              y={y + 46}
              fill={palette.mutedFill}
              fontFamily={palette.monoFont}
              fontSize={7.2}
              letterSpacing={0.9}
              textAnchor="middle"
              dominantBaseline="alphabetic"
            >
              {clampText(boothUpper, 20)}
            </text>

            <line
              x1={cx - 18}
              y1={y + 54}
              x2={cx + 18}
              y2={y + 54}
              stroke={palette.accentFill}
              strokeWidth={1}
            />

            {/* Item Name */}
            {nameLines.length > 0 ? (
              nameLines.map((line, lineIdx) => (
                <text
                  key={lineIdx}
                  x={cx}
                  y={y + 78 + lineIdx * 16}
                  fill={palette.headingFill}
                  fontFamily={palette.titleFont}
                  fontSize={13}
                  fontWeight={700}
                  textAnchor="middle"
                  dominantBaseline="alphabetic"
                >
                  {line}
                </text>
              ))
            ) : (
              <>
                <line
                  x1={x + 22}
                  y1={y + 82}
                  x2={x + cellW - 22}
                  y2={y + 82}
                  stroke={palette.ruleStroke}
                  strokeWidth={0.8}
                />
                <line
                  x1={x + 34}
                  y1={y + 98}
                  x2={x + cellW - 34}
                  y2={y + 98}
                  stroke={palette.ruleStroke}
                  strokeWidth={0.8}
                />
              </>
            )}

            {/* Promo / Detail Note */}
            {displayNote ? (
              <text
                x={cx}
                y={y + (nameLines.length > 1 ? 114 : 102)}
                fill={palette.mutedFill}
                fontFamily={palette.bodyFont}
                fontSize={8.8}
                textAnchor="middle"
                dominantBaseline="alphabetic"
              >
                {displayNote}
              </text>
            ) : null}

            {/* Prominent Price or Handwritten Fill Line */}
            {formattedPrice ? (
              <text
                x={cx}
                y={y + cellH - 42}
                fill={palette.accentFill}
                fontFamily={palette.titleFont}
                fontSize={priceFontSize}
                fontWeight={700}
                textAnchor="middle"
                dominantBaseline="alphabetic"
              >
                {formattedPrice}
              </text>
            ) : (
              <g>
                <text
                  x={cx - 38}
                  y={y + cellH - 44}
                  fill={palette.mutedFill}
                  fontFamily={palette.titleFont}
                  fontSize={14}
                  fontWeight={700}
                  dominantBaseline="alphabetic"
                >
                  {formState.currencySymbol.trim() || 'S$'}
                </text>
                <line
                  x1={cx - 16}
                  y1={y + cellH - 42}
                  x2={cx + 38}
                  y2={y + cellH - 42}
                  stroke={palette.bodyFill}
                  strokeWidth={0.9}
                />
              </g>
            )}

            {/* Bottom PayNow Micro-Footer */}
            <text
              x={cx}
              y={y + cellH - 12}
              fill={palette.mutedFill}
              fontFamily={palette.monoFont}
              fontSize={6.8}
              letterSpacing={0.6}
              textAnchor="middle"
              dominantBaseline="alphabetic"
            >
              PAYNOW ACCEPTED
            </text>
          </g>
        );
      })}

      {/* Sheet Footer */}
      <text
        x={innerX}
        y={footerY}
        fill={palette.mutedFill}
        fontFamily={palette.monoFont}
        fontSize={7.5}
        dominantBaseline="alphabetic"
      >
        {`${paper.shortLabel} · Cut along dashed guides`}
      </text>

      {showFreeWatermark ? (
        <text
          x={centerX}
          y={footerY}
          fill="#999999"
          fontFamily={palette.bodyFont}
          fontSize={8}
          letterSpacing={0.4}
          textAnchor="middle"
          dominantBaseline="alphabetic"
        >
          PrintReadyTool.com
        </text>
      ) : null}

      <text
        x={innerX + innerW}
        y={footerY}
        fill={palette.mutedFill}
        fontFamily={palette.monoFont}
        fontSize={7.5}
        textAnchor="end"
        dominantBaseline="alphabetic"
      >
        {`Page ${pageNumber} of ${totalPages}`}
      </text>
    </svg>
  );
}
