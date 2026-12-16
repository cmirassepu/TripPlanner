/**
 * El conversor de moneda: la del país del viaje (`TripPayload.currency`) y la
 * de casa. Todo es puro y se prueba en Node; el cambio lo guarda la app en el
 * teléfono y lo pide a internet cuando hay red.
 */

/** La moneda de casa. Una sola, fija: los viajeros cobran en euros. */
export const HOME_CURRENCY = 'EUR';

export interface Rate {
  /** Unidades de la moneda del viaje por una de la de casa: 36.38 baht por euro. */
  perHome: number;
  /** ISO `YYYY-MM-DD`: el día del cambio. */
  date: string;
  /** `ecb`: bajado de internet (cambio oficial del BCE). `manual`: escrito a mano. */
  source: 'ecb' | 'manual';
}

/**
 * Lee una cantidad escrita a mano. Acepta coma o punto decimal, y separadores
 * de miles con cualquiera de los dos: «1.500» y «1,500» son mil quinientos,
 * «1,5» y «1.5» son uno y medio. Si hay los dos signos, el último es el decimal.
 */
export function parseAmount(text: string): number | null {
  let s = text.replace(/[^\d.,]/g, '');
  if (!/\d/.test(s)) return null;
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) {
    const decimal = lastDot > lastComma ? '.' : ',';
    const thousands = decimal === '.' ? ',' : '.';
    s = s.split(thousands).join('').replace(decimal, '.');
  } else {
    const sep = lastDot >= 0 ? '.' : lastComma >= 0 ? ',' : null;
    if (sep) {
      const groups = s.split(sep);
      // Grupos de tres cifras detrás del signo: son miles, no decimales.
      const isThousands = groups.length > 1 && groups.slice(1).every((g) => g.length === 3) && groups[0].length <= 3 && /^[1-9]/.test(groups[0]);
      s = isThousands ? groups.join('') : groups.slice(0, -1).join('') + '.' + groups[groups.length - 1];
    }
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** De la moneda del viaje a la de casa, y al revés. */
export const toHome = (local: number, rate: Rate) => local / rate.perHome;
export const toLocal = (home: number, rate: Rate) => home * rate.perHome;

/**
 * Una cantidad para leer: «€13.74», «฿1,000». Los céntimos sólo cuando cuentan:
 * en euros por debajo de cien, en la moneda del viaje nunca si el cambio es
 * grande (un baht ya es poco dinero).
 */
export function formatMoney(n: number, currency: string, rate?: Rate): string {
  const smallUnit = currency !== HOME_CURRENCY && (rate?.perHome ?? 0) >= 10;
  const decimals = smallUnit || Math.abs(n) >= 100 ? 0 : 2;
  return new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(n);
}

/** Lo que se escribe en el otro campo al convertir: sin símbolo ni miles. */
export function plainAmount(n: number, currency: string, rate: Rate): string {
  const smallUnit = currency !== HOME_CURRENCY && rate.perHome >= 10;
  const decimals = smallUnit ? 0 : 2;
  return String(Number(n.toFixed(decimals)));
}

/**
 * Las cantidades de la tabla rápida, en la moneda del viaje: billetes redondos
 * (1, 2, 5 por potencias de diez) desde medio euro hasta unos sesenta.
 * Con 36 baht por euro salen 20, 50, 100, 200, 500, 1000 y 2000.
 */
export function quickAmounts(rate: Rate): number[] {
  const out: number[] = [];
  const low = rate.perHome * 0.5;
  const high = rate.perHome * 60;
  for (let p = 10 ** Math.floor(Math.log10(low)); p <= high; p *= 10) {
    for (const m of [1, 2, 5]) {
      const v = Math.round(m * p * 1e6) / 1e6;
      if (v >= low && v <= high) out.push(v);
    }
  }
  return out;
}

/** El cambio que devuelve el servicio del BCE, o `null` si la respuesta no sirve. */
export function rateFromEcb(body: unknown, local: string): Rate | null {
  const b = body as { date?: unknown; rates?: Record<string, unknown> } | null;
  const perHome = b?.rates?.[local];
  const date = b?.date;
  if (typeof perHome !== 'number' || !(perHome > 0) || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return null;
  }
  return { perHome, date, source: 'ecb' };
}

/** La dirección del servicio: gratis, sin clave y con el cambio del BCE de cada día laborable. */
export function ecbUrl(local: string): string {
  return `https://api.frankfurter.dev/v1/latest?base=${HOME_CURRENCY}&symbols=${encodeURIComponent(local)}`;
}

/**
 * Si conviene pedir un cambio nuevo: no hay ninguno, o el del BCE tiene más de
 * un día. Uno escrito a mano no se pisa solo: es el de la casa de cambio.
 */
export function rateIsStale(rate: Rate | null, todayIso: string): boolean {
  if (!rate) return true;
  if (rate.source === 'manual') return false;
  return daysApart(rate.date, todayIso) > 1;
}

/** Días entre dos fechas ISO. */
export function daysApart(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / 86_400_000);
}

/** Lo guardado en el teléfono, comprobado: si no es un cambio válido, `null`. */
export function readRate(raw: string | null): Rate | null {
  try {
    const r = JSON.parse(raw ?? '') as Partial<Rate>;
    if (typeof r.perHome === 'number' && r.perHome > 0 && typeof r.date === 'string' && (r.source === 'ecb' || r.source === 'manual')) {
      return { perHome: r.perHome, date: r.date, source: r.source };
    }
  } catch {
    // Nada guardado, o roto: como si no hubiera.
  }
  return null;
}

/** La clave en `localStorage`: un cambio por pareja de monedas, valga para el viaje que valga. */
export const rateKey = (local: string) => `rate:${local}:${HOME_CURRENCY}`;
