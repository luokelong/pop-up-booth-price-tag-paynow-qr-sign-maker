export type PaperSize = 'letter' | 'a4';

export interface PaperConfig {
  id: PaperSize;
  shortLabel: string;
  label: string;
  widthPt: number;
  heightPt: number;
  marginPt: number;
}

export type ThemeId =
  | 'ink-saver'
  | 'paynow-plum'
  | 'artisan-kraft'
  | 'boutique-serif';

export interface ThemeOption {
  id: ThemeId;
  name: string;
  description: string;
  isPro: boolean;
  swatchClasses: [string, string, string];
}

export type SheetMode = 'both' | 'sign' | 'tags';
export type SignLayout = 'standee' | 'tent';
export type TagLayout = 'hang-tag' | 'tent-card';
export type PayNowProxyType = 'mobile' | 'uen';

export interface PriceTagItem {
  id: string;
  name: string;
  price: string;
  note: string;
}

export interface BoothKitFormState extends Record<string, unknown> {
  sheetMode: SheetMode;
  paperSize: PaperSize;
  themeId: ThemeId;
  boothName: string;
  boothTagline: string;
  boothFooter: string;
  signLayout: SignLayout;
  proxyType: PayNowProxyType;
  proxyValue: string;
  recipientName: string;
  amount: string;
  amountEditable: boolean;
  reference: string;
  showScanSteps: boolean;
  tagLayout: TagLayout;
  currencySymbol: string;
  showCutGuides: boolean;
  tags: PriceTagItem[];
}

export type HostTier = 'free' | 'pro';

export interface HostContext {
  tier: HostTier;
  remainingQuota: number;
}

export interface ExportMeta {
  pageSize: PaperSize;
  widthPt: number;
  heightPt: number;
  filename: string;
  isProTheme: boolean;
  requestId?: string;
}

export interface ExportPayload extends ExportMeta {
  requestId: string;
  svgs: string[];
}

export type ExportMode = 'ios' | 'android' | 'iframe' | 'standalone';

export interface ExportResult {
  mode: ExportMode;
  requestId: string;
  pageCount: number;
  totalBytes: number;
  payload: ExportPayload;
}

export type ExportCompleteStatus = 'success' | 'error' | 'cancelled';

export interface ExportCompleteEvent {
  requestId?: string;
  status: ExportCompleteStatus;
  message?: string;
}

export interface ToastNotice {
  id: number;
  title: string;
  detail: string;
  tone: 'success' | 'info' | 'error';
}
