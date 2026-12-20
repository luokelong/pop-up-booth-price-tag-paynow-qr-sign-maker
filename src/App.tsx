import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Download,
  Eraser,
  Loader2,
  Lock,
  X,
} from 'lucide-react';
import { WorkspaceLayout } from './components/WorkspaceLayout';
import {
  BoothCanvas,
  THEME_OPTIONS,
  getActivePages,
} from './components/BoothCanvas';
import type {
  BoothKitFormState,
  HostContext,
  HostTier,
  PaperSize,
  PayNowProxyType,
  PriceTagItem,
  SheetMode,
  SignLayout,
  TagLayout,
  ThemeId,
  ToastNotice,
} from './types/print';
import {
  DEFAULT_HOST_CONTEXT,
  EXPORT_FALLBACK_TIMEOUT_MS,
  PAPER_CONFIGS,
  createExportRequestId,
  exportSvgStream,
  formatBytes,
  hasReceivedHostInit,
  isStandaloneWindow,
  subscribeExportComplete,
  subscribeHostInit,
} from './utils/printBridge';
import { buildStorageKey, usePersistedFormState } from './utils/formStorage';
import { buildPayNowQr } from './utils/payNowQr';

const TOOL_SLUG = 'pop-up-booth-price-tag-paynow-qr-sign-maker';
const TOOL_TITLE = 'Pop-Up Booth Price Tag & PayNow QR Sign Maker';
const TOOL_SUBTITLE =
  'Customize PayNow QR sign, price tags, booth copy & themes';
const FORM_STORAGE_KEY = buildStorageKey(TOOL_SLUG, 1);

const MAX_TAG_SLOTS = 9;

const DEFAULT_TAGS: PriceTagItem[] = [
  {
    id: 'tag-1',
    name: 'Speckled Ceramic Mug',
    price: '28',
    note: '250 ml · Dishwasher safe',
  },
  {
    id: 'tag-2',
    name: 'Matcha Whisk Bowl',
    price: '36',
    note: 'Handmade stoneware',
  },
  {
    id: 'tag-3',
    name: 'Soy Wax Pillar Candle',
    price: '18',
    note: 'Cedar & bergamot',
  },
  {
    id: 'tag-4',
    name: 'Mini Incense Holder',
    price: '14',
    note: '2 for S$24',
  },
  {
    id: 'tag-5',
    name: 'Raw Linen Tote Bag',
    price: '22',
    note: 'Heavyweight weave',
  },
  {
    id: 'tag-6',
    name: 'Glazed Ring Dish',
    price: '16',
    note: 'Matte oat glaze',
  },
  {
    id: 'tag-7',
    name: 'Espresso Cup Pair',
    price: '32',
    note: 'Gift boxed set',
  },
  {
    id: 'tag-8',
    name: 'Ceramic Spoon Rest',
    price: '15',
    note: 'Kiln-fired finish',
  },
  {
    id: 'tag-9',
    name: 'Botanical Postcard Set',
    price: '12',
    note: 'Pack of 4 prints',
  },
];

const DEFAULT_FORM_STATE: BoothKitFormState = {
  sheetMode: 'both',
  paperSize: 'letter',
  themeId: 'ink-saver',
  boothName: 'Sunday Clay Studio',
  boothTagline: 'Handcrafted ceramics & small-batch home goods',
  boothFooter: '@sundayclay.sg · Thank you for visiting',
  signLayout: 'standee',
  proxyType: 'mobile',
  proxyValue: '9123 4567',
  recipientName: 'Sunday Clay Studio',
  amount: '',
  amountEditable: true,
  reference: 'POPUP-BOOTH',
  showScanSteps: true,
  tagLayout: 'hang-tag',
  currencySymbol: 'S$',
  showCutGuides: true,
  tags: DEFAULT_TAGS,
};

const VALID_THEME_IDS = new Set<ThemeId>(THEME_OPTIONS.map((option) => option.id));

function sanitizeTags(
  rawTags: unknown,
  fallback: PriceTagItem[]
): PriceTagItem[] {
  if (!Array.isArray(rawTags)) {
    return fallback.map((item) => ({ ...item }));
  }

  return Array.from({ length: MAX_TAG_SLOTS }, (_, index) => {
    const entry = rawTags[index];
    const base = fallback[index] ?? {
      id: `tag-${index + 1}`,
      name: '',
      price: '',
      note: '',
    };

    if (!entry || typeof entry !== 'object') {
      return { ...base };
    }

    const record = entry as Record<string, unknown>;
    return {
      id: `tag-${index + 1}`,
      name:
        typeof record.name === 'string'
          ? record.name.slice(0, 42)
          : base.name,
      price:
        typeof record.price === 'string'
          ? record.price.slice(0, 12)
          : base.price,
      note:
        typeof record.note === 'string'
          ? record.note.slice(0, 40)
          : base.note,
    };
  });
}

function sanitizeFormState(
  raw: Record<string, unknown>,
  defaults: BoothKitFormState
): BoothKitFormState {
  const sheetMode: SheetMode =
    raw.sheetMode === 'both' ||
    raw.sheetMode === 'sign' ||
    raw.sheetMode === 'tags'
      ? raw.sheetMode
      : defaults.sheetMode;

  const paperSize: PaperSize =
    raw.paperSize === 'letter' || raw.paperSize === 'a4'
      ? raw.paperSize
      : defaults.paperSize;

  const themeId: ThemeId =
    typeof raw.themeId === 'string' && VALID_THEME_IDS.has(raw.themeId as ThemeId)
      ? (raw.themeId as ThemeId)
      : defaults.themeId;

  const signLayout: SignLayout =
    raw.signLayout === 'standee' || raw.signLayout === 'tent'
      ? raw.signLayout
      : defaults.signLayout;

  const proxyType: PayNowProxyType =
    raw.proxyType === 'mobile' || raw.proxyType === 'uen'
      ? raw.proxyType
      : defaults.proxyType;

  const tagLayout: TagLayout =
    raw.tagLayout === 'hang-tag' || raw.tagLayout === 'tent-card'
      ? raw.tagLayout
      : defaults.tagLayout;

  return {
    sheetMode,
    paperSize,
    themeId,
    boothName:
      typeof raw.boothName === 'string'
        ? raw.boothName.slice(0, 48)
        : defaults.boothName,
    boothTagline:
      typeof raw.boothTagline === 'string'
        ? raw.boothTagline.slice(0, 64)
        : defaults.boothTagline,
    boothFooter:
      typeof raw.boothFooter === 'string'
        ? raw.boothFooter.slice(0, 48)
        : defaults.boothFooter,
    signLayout,
    proxyType,
    proxyValue:
      typeof raw.proxyValue === 'string'
        ? raw.proxyValue.slice(0, 16)
        : defaults.proxyValue,
    recipientName:
      typeof raw.recipientName === 'string'
        ? raw.recipientName.slice(0, 36)
        : defaults.recipientName,
    amount:
      typeof raw.amount === 'string' ? raw.amount.slice(0, 12) : defaults.amount,
    amountEditable:
      typeof raw.amountEditable === 'boolean'
        ? raw.amountEditable
        : defaults.amountEditable,
    reference:
      typeof raw.reference === 'string'
        ? raw.reference.slice(0, 25)
        : defaults.reference,
    showScanSteps:
      typeof raw.showScanSteps === 'boolean'
        ? raw.showScanSteps
        : defaults.showScanSteps,
    tagLayout,
    currencySymbol:
      typeof raw.currencySymbol === 'string'
        ? raw.currencySymbol.slice(0, 4)
        : defaults.currencySymbol,
    showCutGuides:
      typeof raw.showCutGuides === 'boolean'
        ? raw.showCutGuides
        : defaults.showCutGuides,
    tags: sanitizeTags(raw.tags, defaults.tags),
  };
}

function toSafeFilename(rawBoothName: string, sheetMode: SheetMode): string {
  const slug = rawBoothName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

  if (!slug) {
    return `${TOOL_SLUG}.pdf`;
  }

  const suffix =
    sheetMode === 'sign'
      ? 'paynow-qr-sign'
      : sheetMode === 'tags'
        ? 'price-tags'
        : 'booth-kit';
  return `${slug}-${suffix}.pdf`;
}

export default function App() {
  const [formState, setFormState] = usePersistedFormState(
    FORM_STORAGE_KEY,
    DEFAULT_FORM_STATE,
    sanitizeFormState
  );

  const activePages = useMemo(
    () => getActivePages(formState.sheetMode),
    [formState.sheetMode]
  );
  const pageCount = activePages.length;
  const visibleTagCount = formState.tagLayout === 'tent-card' ? 6 : 9;

  const payNowQr = useMemo(
    () =>
      buildPayNowQr({
        proxyType: formState.proxyType,
        proxyValue: formState.proxyValue,
        recipientName: formState.recipientName || formState.boothName,
        amount: formState.amount,
        amountEditable: formState.amountEditable,
        reference: formState.reference,
      }),
    [
      formState.proxyType,
      formState.proxyValue,
      formState.recipientName,
      formState.boothName,
      formState.amount,
      formState.amountEditable,
      formState.reference,
    ]
  );

  const updateFormField = useCallback(
    <K extends keyof BoothKitFormState>(field: K, value: BoothKitFormState[K]) => {
      setFormState((prev) =>
        prev[field] === value ? prev : { ...prev, [field]: value }
      );
    },
    [setFormState]
  );

  const updateTagField = useCallback(
    (index: number, field: 'name' | 'price' | 'note', value: string) => {
      setFormState((prev) => {
        const nextTags = prev.tags.map((item, idx) =>
          idx === index ? { ...item, [field]: value } : item
        );
        return { ...prev, tags: nextTags };
      });
    },
    [setFormState]
  );

  const clearSingleTag = useCallback(
    (index: number) => {
      setFormState((prev) => ({
        ...prev,
        tags: prev.tags.map((item, idx) =>
          idx === index ? { ...item, name: '', price: '', note: '' } : item
        ),
      }));
    },
    [setFormState]
  );

  const [hostContext, setHostContext] = useState<HostContext>(DEFAULT_HOST_CONTEXT);
  const showDevTierToggle = useMemo(
    () => import.meta.env.DEV && isStandaloneWindow(),
    []
  );
  const [devTierOverride, setDevTierOverride] = useState<HostTier | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const svgRefs = useRef<(SVGSVGElement | null)[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const isExportingRef = useRef(false);
  const activeExportRef = useRef<{
    requestId: string;
    filename: string;
    pageCount: number;
    paperLabel: string;
  } | null>(null);
  const exportTimerRef = useRef<number | null>(null);
  const exportRafRef = useRef<number | null>(null);
  const afterPrintCleanupRef = useRef<(() => void) | null>(null);

  const clearExportPending = useCallback(() => {
    if (exportTimerRef.current !== null) {
      window.clearTimeout(exportTimerRef.current);
      exportTimerRef.current = null;
    }
    if (exportRafRef.current !== null) {
      window.cancelAnimationFrame(exportRafRef.current);
      exportRafRef.current = null;
    }
    if (afterPrintCleanupRef.current) {
      afterPrintCleanupRef.current();
      afterPrintCleanupRef.current = null;
    }
  }, []);

  useEffect(() => {
    return subscribeHostInit((incoming) => {
      setHostContext(incoming);
    });
  }, []);

  useEffect(() => {
    svgRefs.current.length = pageCount;
  }, [pageCount]);

  useEffect(() => {
    return () => {
      clearExportPending();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [clearExportPending]);

  const showToast = useCallback((notice: Omit<ToastNotice, 'id'>) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), ...notice });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 5500);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const finishExport = useCallback(
    (notice?: Omit<ToastNotice, 'id'>) => {
      clearExportPending();
      activeExportRef.current = null;
      isExportingRef.current = false;
      setIsExporting(false);
      if (notice) {
        showToast(notice);
      }
    },
    [clearExportPending, showToast]
  );

  useEffect(() => {
    return subscribeExportComplete((event) => {
      if (!isExportingRef.current) {
        return;
      }
      const active = activeExportRef.current;
      if (event.requestId && active?.requestId && event.requestId !== active.requestId) {
        return;
      }

      if (event.status === 'error') {
        finishExport({
          tone: 'error',
          title: 'PDF export failed',
          detail:
            event.message ?? 'Unable to generate your vector PDF. Please try again.',
        });
        return;
      }

      if (event.status === 'cancelled') {
        finishExport(
          event.message
            ? {
                tone: 'info',
                title: 'Export cancelled',
                detail: event.message,
              }
            : undefined
        );
        return;
      }

      const pageWord = active?.pageCount === 1 ? 'page' : 'pages';
      finishExport({
        tone: 'success',
        title: 'Vector PDF downloaded',
        detail:
          event.message ??
          (active
            ? `${active.filename} · ${active.pageCount} ${pageWord} · ${active.paperLabel}`
            : 'Your vector PDF is ready.'),
      });
    });
  }, [finishExport]);

  const handleRegisterSvg = useCallback((pageIndex: number, el: SVGSVGElement | null) => {
    svgRefs.current[pageIndex] = el;
  }, []);

  const handleReset = useCallback(() => {
    setFormState({
      ...DEFAULT_FORM_STATE,
      tags: DEFAULT_TAGS.map((item) => ({ ...item })),
    });
    showToast({
      tone: 'info',
      title: 'Booth kit reset',
      detail: 'Restored sample booth details, PayNow QR settings, price tags, and Ink Saver theme.',
    });
  }, [setFormState, showToast]);

  const handleRepeatFirstTag = useCallback(() => {
    const first = formState.tags[0];
    if (!first) {
      return;
    }
    setFormState((prev) => ({
      ...prev,
      tags: prev.tags.map((item, idx) =>
        idx < visibleTagCount
          ? { ...item, name: first.name, price: first.price, note: first.note }
          : item
      ),
    }));
    showToast({
      tone: 'info',
      title: 'Copied tag #1 across sheet',
      detail: `Applied "${first.name || 'Blank tag'}" to all ${visibleTagCount} visible price tags.`,
    });
  }, [formState.tags, setFormState, showToast, visibleTagCount]);

  const handleBlankPrices = useCallback(() => {
    setFormState((prev) => ({
      ...prev,
      tags: prev.tags.map((item) => ({ ...item, price: '' })),
    }));
    showToast({
      tone: 'info',
      title: 'Price lines cleared',
      detail: 'Tags now display clean handwritten price lines for on-site booth updates.',
    });
  }, [setFormState, showToast]);

  const paper = PAPER_CONFIGS[formState.paperSize];
  const activeTheme =
    THEME_OPTIONS.find((option) => option.id === formState.themeId) ??
    THEME_OPTIONS[0];
  const effectiveTier: HostTier =
    showDevTierToggle && devTierOverride !== null ? devTierOverride : hostContext.tier;
  const showProLock = activeTheme.isPro && effectiveTier === 'free';

  const handleExport = () => {
    if (isExportingRef.current) {
      return;
    }

    const requestId = createExportRequestId();
    const filename = toSafeFilename(formState.boothName, formState.sheetMode);
    const activePaper = paper;
    const isProTheme = activeTheme.isPro;

    isExportingRef.current = true;
    setIsExporting(true);
    activeExportRef.current = {
      requestId,
      filename,
      pageCount,
      paperLabel: activePaper.shortLabel,
    };

    exportRafRef.current = window.requestAnimationFrame(() => {
      exportRafRef.current = window.requestAnimationFrame(() => {
        exportRafRef.current = null;
        if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
          return;
        }

        let result;
        try {
          const activeRefs = svgRefs.current.slice(0, pageCount);
          result = exportSvgStream(activeRefs, {
            pageSize: activePaper.id,
            widthPt: activePaper.widthPt,
            heightPt: activePaper.heightPt,
            filename,
            isProTheme,
            requestId,
          });
        } catch {
          finishExport({
            tone: 'error',
            title: 'PDF export failed',
            detail: 'Unable to serialize vector sheets for export. Please try again.',
          });
          return;
        }

        if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
          return;
        }

        if (result.pageCount === 0) {
          finishExport({
            tone: 'error',
            title: 'No printable vector sheets found',
            detail: 'Unable to serialize SVG stream from the preview stage.',
          });
          return;
        }

        const sizeLabel = formatBytes(result.totalBytes);
        const proFlag = isProTheme ? 'Pro theme' : 'Free theme';
        const pageWord = result.pageCount === 1 ? 'page' : 'pages';

        const shouldUseDevPdfDownload =
          import.meta.env.DEV &&
          (result.mode === 'standalone' ||
            (result.mode === 'iframe' && !hasReceivedHostInit()));

        if (import.meta.env.DEV && shouldUseDevPdfDownload) {
          void (async () => {
            try {
              const { exportDevVectorPdf } = await import('./utils/devPdfExport');
              const pdfResult = await exportDevVectorPdf(result.payload);
              if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
                return;
              }
              finishExport({
                tone: 'success',
                title: 'Vector PDF downloaded',
                detail: `${pdfResult.filename} · ${pdfResult.pageCount} ${pageWord} · ${activePaper.shortLabel} · ${formatBytes(pdfResult.pdfBytes)}`,
              });
            } catch {
              if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
                return;
              }
              finishExport({
                tone: 'error',
                title: 'PDF export failed',
                detail: 'Unable to compile your vector PDF in dev mode. Please try again.',
              });
            }
          })();
          return;
        }

        if (result.mode === 'standalone') {
          const completeStandalone = () => {
            finishExport({
              tone: 'success',
              title: 'Vector SVG stream generated',
              detail: `${result.pageCount} ${pageWord} · ${activePaper.shortLabel} · ${proFlag} · ${sizeLabel}`,
            });
          };

          const handleAfterPrint = () => {
            completeStandalone();
          };
          window.addEventListener('afterprint', handleAfterPrint, { once: true });
          afterPrintCleanupRef.current = () => {
            window.removeEventListener('afterprint', handleAfterPrint);
          };

          if (typeof window.print === 'function') {
            window.print();
          }

          exportTimerRef.current = window.setTimeout(() => {
            completeStandalone();
          }, 500);
          return;
        }

        const bridgeTitle =
          result.mode === 'iframe'
            ? 'Sent to PrintReady host'
            : result.mode === 'android'
              ? 'Sent to Android print bridge'
              : 'Sent to iOS print bridge';

        exportTimerRef.current = window.setTimeout(() => {
          finishExport({
            tone: 'info',
            title: bridgeTitle,
            detail: `${result.pageCount} ${pageWord} · ${activePaper.shortLabel} · ${sizeLabel}`,
          });
        }, EXPORT_FALLBACK_TIMEOUT_MS);
      });
    });
  };

  const headerActions = (
    <>
      <span className="text-xs font-medium text-slate-500 sm:hidden">Paper Size</span>

      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {showDevTierToggle ? (
          <div
            role="group"
            aria-label="Simulate host tier"
            className="inline-flex items-center gap-0.5 p-1 bg-slate-200/70 sm:bg-slate-100 border border-slate-200/90 sm:border-slate-200/80 rounded-xl shrink-0"
          >
            {(['free', 'pro'] as const).map((tierValue) => {
              const active = effectiveTier === tierValue;
              return (
                <button
                  key={tierValue}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDevTierOverride(tierValue)}
                  className={`min-h-[28px] sm:min-h-[30px] px-2.5 py-1 rounded-lg text-xs font-medium capitalize transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                    active
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tierValue}
                </button>
              );
            })}
          </div>
        ) : null}

        <div
          role="group"
          aria-label="Paper size"
          className="inline-flex items-center gap-0.5 p-1 bg-slate-200/70 sm:bg-slate-100 border border-slate-200/90 sm:border-slate-200/80 rounded-xl shrink-0"
        >
          {(['letter', 'a4'] as PaperSize[]).map((sizeKey) => {
            const cfg = PAPER_CONFIGS[sizeKey];
            const isSelected = formState.paperSize === sizeKey;
            return (
              <button
                key={sizeKey}
                type="button"
                aria-pressed={isSelected}
                onClick={() => updateFormField('paperSize', sizeKey)}
                className={`min-h-[28px] sm:min-h-[30px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                  isSelected
                    ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cfg.shortLabel}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );

  const primaryAction = (
    <button
      type="button"
      onClick={handleExport}
      disabled={isExporting}
      aria-busy={isExporting}
      className="w-full lg:w-auto lg:min-w-[204px] min-h-[42px] lg:min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 active:bg-slate-950 disabled:bg-slate-900/75 disabled:text-white/90 disabled:hover:bg-slate-900/75 disabled:cursor-not-allowed shadow-xs transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap touch-manipulation cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
    >
      {isExporting ? (
        <Loader2 className="w-4 h-4 text-slate-200 shrink-0 animate-spin" aria-hidden="true" />
      ) : showProLock ? (
        <Lock className="w-4 h-4 text-slate-300 shrink-0" aria-hidden="true" />
      ) : (
        <Download className="w-4 h-4 text-slate-200 shrink-0" aria-hidden="true" />
      )}
      <span className="truncate">
        {isExporting ? 'Generating PDF...' : 'Download Vector PDF'}
      </span>
    </button>
  );

  const showSignControls = formState.sheetMode !== 'tags';
  const showTagControls = formState.sheetMode !== 'sign';
  const payNowSectionNum = 2;
  const tagsSectionNum = showSignControls ? 3 : 2;
  const themeSectionNum =
    1 + (showSignControls ? 1 : 0) + (showTagControls ? 1 : 0) + 1;

  const inputClass =
    'w-full min-h-[40px] px-3 py-2 text-base lg:text-sm text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors';

  const controls = (
    <>
      {/* 1. Sheet Mode & Booth Identity */}
      <section aria-labelledby="section-booth" className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-booth" className="text-xs font-semibold text-slate-900">
            1. Sheet Mode &amp; Booth Identity
          </h2>
          <button
            type="button"
            onClick={handleReset}
            className="text-xs font-medium text-slate-400 hover:text-slate-900 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 rounded px-1 py-0.5"
          >
            Reset
          </button>
        </div>

        {/* Sheet Mode Switcher */}
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-slate-700 block">
            Printable Sheets
          </span>
          <div
            role="group"
            aria-label="Printable sheet mode"
            className="grid grid-cols-3 gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-xl"
          >
            {(
              [
                { id: 'both', label: 'Full Kit (2)' },
                { id: 'sign', label: 'PayNow Sign' },
                { id: 'tags', label: 'Price Tags' },
              ] as const
            ).map((mode) => {
              const active = formState.sheetMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => updateFormField('sheetMode', mode.id)}
                  className={`min-h-[34px] px-2 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                    active
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="booth-name" className="text-xs font-medium text-slate-700">
              Booth / Brand Name
            </label>
            <span className="text-[11px] text-slate-400 font-mono font-tabular">
              {formState.boothName.length}/48
            </span>
          </div>
          <input
            id="booth-name"
            type="text"
            value={formState.boothName}
            maxLength={48}
            onChange={(e) => updateFormField('boothName', e.target.value)}
            placeholder="Sunday Clay Studio"
            className={inputClass}
          />
        </div>

        {showSignControls ? (
          <>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="booth-tagline"
                  className="text-xs font-medium text-slate-700"
                >
                  Sign Tagline
                </label>
                <span className="text-[11px] text-slate-400 font-mono font-tabular">
                  {formState.boothTagline.length}/64
                </span>
              </div>
              <input
                id="booth-tagline"
                type="text"
                value={formState.boothTagline}
                maxLength={64}
                onChange={(e) => updateFormField('boothTagline', e.target.value)}
                placeholder="Handcrafted ceramics & small-batch home goods"
                className={inputClass}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="booth-footer"
                  className="text-xs font-medium text-slate-700"
                >
                  Social Handle / Footer Note
                </label>
                <span className="text-[11px] text-slate-400 font-mono font-tabular">
                  {formState.boothFooter.length}/48
                </span>
              </div>
              <input
                id="booth-footer"
                type="text"
                value={formState.boothFooter}
                maxLength={48}
                onChange={(e) => updateFormField('boothFooter', e.target.value)}
                placeholder="@sundayclay.sg · Thank you for visiting"
                className={inputClass}
              />
            </div>
          </>
        ) : null}
      </section>

      {/* 2. PayNow QR Sign Settings */}
      {showSignControls ? (
        <>
          <div className="border-t border-slate-100" />
          <section aria-labelledby="section-paynow" className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="section-paynow"
                className="text-xs font-semibold text-slate-900"
              >
                {payNowSectionNum}. PayNow QR Sign
              </h2>
              <span className="text-[11px] text-slate-500 font-tabular whitespace-nowrap">
                EMVCo SGQR
              </span>
            </div>

            {/* Sign Format Toggle */}
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-slate-700 block">
                Sign Format
              </span>
              <div
                role="group"
                aria-label="PayNow sign layout"
                className="grid grid-cols-2 gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-xl"
              >
                {(
                  [
                    { id: 'standee', label: 'Counter Standee' },
                    { id: 'tent', label: 'Folded Tent Sign' },
                  ] as const
                ).map((layout) => {
                  const active = formState.signLayout === layout.id;
                  return (
                    <button
                      key={layout.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updateFormField('signLayout', layout.id)}
                      className={`min-h-[34px] px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                        active
                          ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {layout.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Proxy Type Toggle */}
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-slate-700 block">
                PayNow Account Type
              </span>
              <div
                role="group"
                aria-label="PayNow account type"
                className="grid grid-cols-2 gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-xl"
              >
                {(
                  [
                    { id: 'mobile', label: 'Mobile (+65)' },
                    { id: 'uen', label: 'Corporate UEN' },
                  ] as const
                ).map((opt) => {
                  const active = formState.proxyType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        updateFormField('proxyType', opt.id);
                        if (opt.id === 'uen' && /^\d[\d\s]+$/.test(formState.proxyValue.trim())) {
                          updateFormField('proxyValue', '202412345K');
                        } else if (
                          opt.id === 'mobile' &&
                          /[A-Za-z]/.test(formState.proxyValue)
                        ) {
                          updateFormField('proxyValue', '9123 4567');
                        }
                      }}
                      className={`min-h-[34px] px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                        active
                          ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Proxy Identifier Input */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="paynow-proxy"
                  className="text-xs font-medium text-slate-700"
                >
                  {formState.proxyType === 'mobile'
                    ? 'Singapore Mobile Number'
                    : 'Business UEN'}
                </label>
                <span className="text-[11px] text-slate-400 font-mono font-tabular">
                  {formState.proxyType === 'mobile' ? '+65' : 'ACRA UEN'}
                </span>
              </div>
              <input
                id="paynow-proxy"
                type="text"
                inputMode={formState.proxyType === 'mobile' ? 'tel' : 'text'}
                value={formState.proxyValue}
                maxLength={16}
                onChange={(e) => updateFormField('proxyValue', e.target.value)}
                placeholder={
                  formState.proxyType === 'mobile' ? '9123 4567' : '202412345K'
                }
                className={`${inputClass} font-mono font-tabular`}
              />
              {payNowQr.validationMessage ? (
                <p className="flex items-start gap-1.5 text-[11px] text-amber-700 leading-snug pt-0.5">
                  <AlertCircle
                    className="w-3.5 h-3.5 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>{payNowQr.validationMessage}</span>
                </p>
              ) : (
                <p className="flex items-center gap-1.5 text-[11px] text-emerald-700 leading-snug pt-0.5">
                  <CheckCircle2
                    className="w-3.5 h-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="truncate">
                    Scannable PayNow QR ready · {payNowQr.displayProxy}
                  </span>
                </p>
              )}
            </div>

            {/* Recipient Name */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="paynow-recipient"
                  className="text-xs font-medium text-slate-700"
                >
                  PayNow Recipient Name
                </label>
                <span className="text-[11px] text-slate-400 font-mono font-tabular">
                  {formState.recipientName.length}/36
                </span>
              </div>
              <input
                id="paynow-recipient"
                type="text"
                value={formState.recipientName}
                maxLength={36}
                onChange={(e) => updateFormField('recipientName', e.target.value)}
                placeholder="Sunday Clay Studio"
                className={inputClass}
              />
            </div>

            {/* Optional Amount + Reference */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="paynow-amount"
                  className="text-xs font-medium text-slate-700 block"
                >
                  Amount (Optional)
                </label>
                <input
                  id="paynow-amount"
                  type="text"
                  inputMode="decimal"
                  value={formState.amount}
                  maxLength={12}
                  onChange={(e) => updateFormField('amount', e.target.value)}
                  placeholder="Open"
                  className={`${inputClass} font-tabular`}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="paynow-ref"
                  className="text-xs font-medium text-slate-700 block"
                >
                  Reference (Optional)
                </label>
                <input
                  id="paynow-ref"
                  type="text"
                  value={formState.reference}
                  maxLength={25}
                  onChange={(e) => updateFormField('reference', e.target.value)}
                  placeholder="POPUP-BOOTH"
                  className={`${inputClass} font-mono`}
                />
              </div>
            </div>

            {/* Sign Behavior Toggles */}
            <div className="space-y-2 pt-0.5">
              {formState.amount.trim().length > 0 ? (
                <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={formState.amountEditable}
                    onChange={(e) =>
                      updateFormField('amountEditable', e.target.checked)
                    }
                    className="w-4 h-4 rounded border-slate-300 text-slate-900 accent-slate-900 cursor-pointer"
                  />
                  <span>Allow customer to edit pre-filled amount</span>
                </label>
              ) : null}

              {formState.signLayout === 'standee' ? (
                <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={formState.showScanSteps}
                    onChange={(e) =>
                      updateFormField('showScanSteps', e.target.checked)
                    }
                    className="w-4 h-4 rounded border-slate-300 text-slate-900 accent-slate-900 cursor-pointer"
                  />
                  <span>Show 3-step scan guide at bottom of sign</span>
                </label>
              ) : null}
            </div>
          </section>
        </>
      ) : null}

      {/* 3. Price Tags Editor */}
      {showTagControls ? (
        <>
          <div className="border-t border-slate-100" />
          <section aria-labelledby="section-tags" className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="section-tags"
                className="text-xs font-semibold text-slate-900"
              >
                {tagsSectionNum}. Price Tags
              </h2>
              <span className="text-[11px] text-slate-500 font-tabular whitespace-nowrap">
                {visibleTagCount} per sheet
              </span>
            </div>

            {/* Tag Format Toggle */}
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-slate-700 block">
                Tag Cutout Format
              </span>
              <div
                role="group"
                aria-label="Price tag format"
                className="grid grid-cols-2 gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-xl"
              >
                {(
                  [
                    { id: 'hang-tag', label: 'Punched Hang Tags (9)' },
                    { id: 'tent-card', label: 'Folded Tent Cards (6)' },
                  ] as const
                ).map((opt) => {
                  const active = formState.tagLayout === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updateFormField('tagLayout', opt.id)}
                      className={`min-h-[34px] px-2 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                        active
                          ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Currency + Cut Guides */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="currency-symbol"
                  className="text-xs font-medium text-slate-700 whitespace-nowrap"
                >
                  Currency
                </label>
                <input
                  id="currency-symbol"
                  type="text"
                  value={formState.currencySymbol}
                  maxLength={4}
                  onChange={(e) =>
                    updateFormField('currencySymbol', e.target.value)
                  }
                  placeholder="S$"
                  className="w-16 min-h-[36px] px-2.5 py-1.5 text-base lg:text-sm text-center font-medium text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={formState.showCutGuides}
                  onChange={(e) =>
                    updateFormField('showCutGuides', e.target.checked)
                  }
                  className="w-4 h-4 rounded border-slate-300 text-slate-900 accent-slate-900 cursor-pointer"
                />
                <span>Dashed cut guides</span>
              </label>
            </div>

            {/* Bulk Tag Helpers */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRepeatFirstTag}
                className="flex-1 min-h-[34px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
              >
                <Copy className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                <span>Fill all from #1</span>
              </button>
              <button
                type="button"
                onClick={handleBlankPrices}
                className="flex-1 min-h-[34px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
              >
                <Eraser className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                <span>Blank prices</span>
              </button>
            </div>

            {/* Item Rows */}
            <div className="space-y-2.5">
              {formState.tags.slice(0, visibleTagCount).map((item, idx) => (
                <div
                  key={item.id}
                  className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono font-semibold text-slate-500 font-tabular">
                      Tag {String(idx + 1).padStart(2, '0')}
                    </span>
                    <button
                      type="button"
                      onClick={() => clearSingleTag(idx)}
                      aria-label={`Clear tag ${idx + 1}`}
                      className="p-1 -mr-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="grid grid-cols-[1fr_84px] gap-2">
                    <input
                      type="text"
                      aria-label={`Tag ${idx + 1} item name`}
                      value={item.name}
                      maxLength={42}
                      onChange={(e) => updateTagField(idx, 'name', e.target.value)}
                      placeholder="Item name (or blank)"
                      className="w-full min-h-[36px] px-2.5 py-1.5 text-base lg:text-sm text-slate-900 bg-white border border-slate-300 rounded-lg placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
                    />
                    <input
                      type="text"
                      aria-label={`Tag ${idx + 1} price`}
                      value={item.price}
                      maxLength={12}
                      onChange={(e) => updateTagField(idx, 'price', e.target.value)}
                      placeholder="Price"
                      className="w-full min-h-[36px] px-2.5 py-1.5 text-base lg:text-sm text-right font-tabular font-medium text-slate-900 bg-white border border-slate-300 rounded-lg placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
                    />
                  </div>

                  <input
                    type="text"
                    aria-label={`Tag ${idx + 1} detail or promo note`}
                    value={item.note}
                    maxLength={40}
                    onChange={(e) => updateTagField(idx, 'note', e.target.value)}
                    placeholder="Optional detail or bundle (e.g. 2 for S$24)"
                    className="w-full min-h-[34px] px-2.5 py-1 text-base lg:text-xs text-slate-700 bg-white border border-slate-200 rounded-lg placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
                  />
                </div>
              ))}
            </div>
          </section>
        </>
      ) : null}

      <div className="border-t border-slate-100" />

      {/* Print Themes */}
      <section aria-labelledby="section-theme" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-theme" className="text-xs font-semibold text-slate-900">
            {themeSectionNum}. Print Themes
          </h2>
          <span className="text-[11px] text-slate-500 whitespace-nowrap">
            Live preview
          </span>
        </div>

        <div role="radiogroup" aria-label="Print theme" className="space-y-2.5">
          {THEME_OPTIONS.map((option) => {
            const isSelected = formState.themeId === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => updateFormField('themeId', option.id)}
                className={`w-full p-3 rounded-xl border-2 text-left transition-colors flex items-center gap-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                  isSelected
                    ? 'border-slate-900 bg-slate-50/90 shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                }`}
              >
                <div
                  className="w-10 h-10 rounded-lg border border-slate-200 bg-white flex items-center justify-center shrink-0"
                  aria-hidden="true"
                >
                  <div className="flex items-center gap-1">
                    {option.swatchClasses.map((bgClass, idx) => (
                      <span
                        key={idx}
                        className={`w-2 h-5 rounded-xs border border-slate-900/10 block ${bgClass}`}
                      />
                    ))}
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-900 whitespace-nowrap">
                      {option.name}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span
                      className={`text-[11px] font-medium whitespace-nowrap ${
                        option.isPro ? 'text-slate-700' : 'text-slate-500'
                      }`}
                    >
                      {option.isPro ? 'Pro' : 'Free'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 leading-snug">
                    {option.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </>
  );

  const proNotice = showProLock ? (
    <div className="bg-amber-50/90 border-b border-amber-200/90 px-4 sm:px-6 py-2 flex items-center gap-2 text-xs text-amber-950">
      <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
      <p className="leading-snug min-w-0">
        <span className="font-semibold">Pro Theme</span>
        <span aria-hidden="true" className="mx-1.5 text-amber-400">
          ·
        </span>
        <span>Free to preview, Pro required to download.</span>
      </p>
    </div>
  ) : undefined;

  const printGuide = (
    <section
      aria-labelledby="print-guide-heading"
      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 text-xs text-slate-600"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
        <h2 id="print-guide-heading" className="text-sm font-semibold text-slate-900">
          Print &amp; Booth Setup Guide
        </h2>
        <span className="text-[11px] text-slate-500 font-tabular">
          Recommended · 160–220 gsm (65–80 lb) matte cardstock
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 leading-relaxed">
        <div>
          <strong className="text-slate-900 font-semibold block mb-0.5">
            1. Print at 100% Actual Size
          </strong>
          Disable &ldquo;Fit to Page&rdquo; so the 36 pt safe margins, fold centerlines,
          and price tag cut guides stay true to size on US Letter or A4 cardstock.
        </div>
        <div>
          <strong className="text-slate-900 font-semibold block mb-0.5">
            2. Test-Scan Before Market Day
          </strong>
          Scan the printed PayNow QR with your own Singapore banking app to confirm
          the recipient name, mobile/UEN, and amount before placing it in a stand.
        </div>
        <div>
          <strong className="text-slate-900 font-semibold block mb-0.5">
            3. Score Fold Lines Cleanly
          </strong>
          Lightly score dashed fold lines with a ruler and blunt edge before folding
          tent signs or tent price cards, and punch hang tags at the top guide circle.
        </div>
      </div>
    </section>
  );

  return (
    <WorkspaceLayout
      toolTitle={TOOL_TITLE}
      toolSubtitle={TOOL_SUBTITLE}
      paper={paper}
      pageCount={pageCount}
      controls={controls}
      headerActions={headerActions}
      primaryAction={primaryAction}
      proNotice={proNotice}
      printGuide={printGuide}
      toast={toast}
      onDismissToast={dismissToast}
      renderPreview={(sheetWidthClass) => (
        <BoothCanvas
          formState={formState}
          payNowQr={payNowQr}
          paper={paper}
          hostTier={effectiveTier}
          sheetWidthClass={sheetWidthClass}
          onRegisterSvg={handleRegisterSvg}
        />
      )}
    />
  );
}
