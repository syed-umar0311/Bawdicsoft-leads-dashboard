export function displayValue(
  value: string | null | undefined,
  fallback = 'Not provided'
): string {
  if (value === null || value === undefined || value === '') {
    return fallback;
  }
  return String(value);
}

export function displayBoolean(
  value: boolean | null | undefined,
  trueLabel = 'Yes',
  falseLabel = 'No',
  nullLabel = 'Not provided'
): string {
  if (value === true) return trueLabel;
  if (value === false) return falseLabel;
  return nullLabel;
}

export function formatReadableDateTime(iso: string | null | undefined): string {
  if (!iso) return 'Not provided';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(parsed);
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return 'Not provided';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(parsed);
}

export function parseTimestampMs(iso: string | null | undefined): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

export function formatPropertyKey(key: string): string {
  return key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function renderDynamicValue(value: unknown): string {
  if (value === null || value === undefined) return 'Not provided';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export interface TextSegment {
  type: 'text' | 'url';
  value: string;
}

export function splitTextWithUrls(text: string): TextSegment[] {
  const urlRegex = /(https?:\/\/[^\s<>"{}|\\^`[\]]+)/g;
  const segments: TextSegment[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(urlRegex)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      segments.push({ type: 'text', value: text.slice(lastIndex, idx) });
    }
    const rawUrl = match[0];
    // Trim trailing punctuation if any
    const cleanUrl = rawUrl.replace(/[.,;!?)]+$/, '');
    const trailing = rawUrl.slice(cleanUrl.length);
    segments.push({ type: 'url', value: cleanUrl });
    if (trailing) {
      segments.push({ type: 'text', value: trailing });
    }
    lastIndex = idx + rawUrl.length;
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return segments.length > 0 ? segments : [{ type: 'text', value: text }];
}
