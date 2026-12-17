/**
 * Modelo de datos — §4 de la especificación.
 *
 * Estos tipos describen el formato de archivo TAL Y COMO está especificado.
 * Las ambigüedades detectadas en la revisión (semántica de `anchor.type`,
 * solape entre `priority` y `dropRank`) se resuelven en el motor, no aquí:
 * el formato del archivo no cambia.
 */

/** Texto por idioma. `languages` del viaje dice cuáles se esperan. */
export type Localized = Partial<Record<string, string | null>>;

/** [lat, lng]. `null` si no se ha resuelto todavía (§4.4). */
export type Coords = [number, number];

/** §4.4 — de dónde salen las coordenadas. Las alucinadas son el fallo más caro. */
export type CoordsSource = 'places_api' | 'geocoded' | 'user' | 'unresolved';

export type Confidence = 'verified' | 'unverified';

/** Intervalo ["HH:MM", "HH:MM"]. Si el cierre < apertura, cruza medianoche. */
export type TimeRange = [string, string];

export type DayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export interface Hours {
  /** `null` = horario desconocido. Distinto de `[]`, que sería "cerrado siempre". */
  default: TimeRange[] | null;
  byDay?: Partial<Record<DayKey, TimeRange[]>>;
  closedDays?: string[];
  note?: Localized | null;
}

export interface Cost {
  adult: number | null;
  child: number | null;
  currency: string;
  note?: Localized | null;
}

export interface Fact {
  text: Localized;
  confidence: Confidence;
  /** Obligatorio cuando `confidence` es `verified` (W240). */
  source?: string | null;
}

/** `partial` = permitido con condiciones; el `note` las explica. */
export type DogAllowed = boolean | 'partial';

export interface DogPolicy {
  allowed: DogAllowed;
  note?: Localized | null;
  confidence: Confidence;
}

/**
 * Una foto. `src` es un `data:` URI: va dentro del archivo de viaje para que
 * funcione sin red. `credit` es obligatorio en la práctica (autor y licencia),
 * porque las fotos libres lo exigen. `caption` dice qué se ve.
 */
export interface Photo {
  src: string;
  /**
   * Versión pequeña (unos 240 px de ancho) para listas, miniaturas y mapas.
   * Sin ella el teléfono descodifica la foto grande entera por cada
   * miniatura, y con treinta en pantalla se queda sin memoria.
   */
  thumb?: string | null;
  credit?: string | null;
  caption?: Localized | null;
}

export interface Place {
  id: string;
  name: string;
  /** Nombre en escritura local — para enseñárselo al taxista (§4.10). */
  nameLocal?: string | null;
  coords: Coords | null;
  coordsSource: CoordsSource;
  address?: string | null;
  addressLocal?: string | null;
  category?: string | null;
  /**
   * Zona a la que pertenece, con el mismo texto que `Stay.area`. Es lo que
   * permite listar «qué hay por aquí» aunque el sitio no esté en ningún día.
   */
  area?: string | null;
  hours: Hours;
  cost?: Cost | null;
  contact?: { phone?: string | null; url?: string | null } | null;
  /** Vocabulario cerrado (§4.4). Alimenta iconos y filtros. */
  amenities?: string[];
  dog?: DogPolicy | null;
  facts?: Fact[];
  /**
   * Consejos prácticos del sitio, uno por elemento: cómo comprar la entrada,
   * por dónde se entra, qué llevar, qué timo evitar. Son del sitio, no del
   * día: salen igual en cualquier parada que lo visite.
   */
  tips?: Localized[];
  deep?: Localized | null;
  /**
   * Texto largo para leer con calma: qué es, su historia, por qué merece la
   * pena, curiosidades. Párrafos separados por una línea en blanco; una línea
   * que empieza por `## ` es un título y una que empieza por `- ` es un punto
   * de una lista. Nada más: no es Markdown completo.
   */
  story?: Localized | null;
  /**
   * Una foto del sitio. `src` es un `data:` URI: va dentro del archivo de
   * viaje para que funcione sin red. `credit` es obligatorio en la práctica
   * (autor y licencia), porque las fotos libres lo exigen.
   */
  photo?: Photo | null;
  /** Más fotos, con las mismas reglas que `photo`. En la página del sitio se reparten entre las secciones del texto. */
  gallery?: Photo[];
  links?: {
    wikipedia?: Localized | null;
    official?: string | null;
    maps?: string | null;
    /** Dónde sale en la guía de viaje, p. ej. «Bangkok › Chinatown and Pahurat › Wat Traimit». */
    guide?: string | null;
  } | null;
}

export type TravelMode = 'walking' | 'driving' | 'transit' | 'cycling' | 'flight';

export type AnchorType = 'closing' | 'opening' | 'departure' | 'booking' | 'transport';

export interface Anchor {
  type: AnchorType;
  /** "HH:MM" en la zona horaria del día. */
  time: string;
  /** Perderlo rompe el día. Alimenta el nivel rojo del aviso (§4.7). */
  hard: boolean;
  label?: Localized | null;
}

export type NoteType = 'info' | 'warn' | 'dog' | 'access';

export interface Note {
  type: NoteType;
  text: Localized;
}

/**
 * Cómo llegar a una parada desde la anterior. Va en datos y no en una nota
 * para poder enseñarlo dos veces sin escribirlo dos veces: en la parada de
 * llegada («Getting here») y en la de salida («Getting to your next stop»).
 */
export interface Directions {
  /** Una línea: medio, tiempo y coste. «Airport Rail Link + subway · about 70 min · THB 95 each». */
  summary: Localized;
  /** Los pasos en orden, cada uno una pista concreta: planta, cartel, andén, salida. */
  steps: Localized[];
  /** Otras formas de hacer el mismo trayecto, una línea cada una. */
  alternatives?: Localized[];
}

/**
 * Un capítulo de la audioguía. El audio no va en el archivo de viaje (son
 * cientos de megas): se carga aparte en la app y se casa por `file`, el
 * nombre del archivo. `day` lo lista en ese día; `place`, además, en la
 * página de ese sitio.
 */
export interface AudioTrack {
  file: string;
  title: string;
  minutes?: number | null;
  day?: string | null;
  place?: string | null;
}

export interface Waypoint {
  id: string;
  /** Referencia a `places`. Rota => E102. */
  place: string;
  /** Minutos previstos en el sitio. 0 es válido; negativo es E110. */
  duration: number;
  /** Minutos de trayecto DESDE la parada anterior. */
  travelFrom: number;
  travelMode?: TravelMode;
  /** `key` no se recorta. Redundante con `dropRank`; ver nota en el motor. */
  priority?: 'key' | 'normal' | 'optional';
  /** Orden de recorte. Menor = se suelta antes. `null` = no se suelta nunca. */
  dropRank?: number | null;
  anchor?: Anchor | null;
  notes?: Note[];
  /**
   * Sitios entre los que elegir sobre la marcha. Sirve para un hueco sin sitio
   * fijo: «comer por aquí» apunta a un sitio genérico y ofrece estos.
   */
  choices?: string[];
  /** Cómo llegar hasta aquí desde la parada anterior del día. */
  getThere?: Directions | null;
}

/**
 * `explore` = cadena elástica con anclas → línea de tiempo.
 * `transit` = casi todo anclas duras → cuenta atrás.
 * `open`    = sin plan → solo base, mapa e improvisar.
 */
export type DayType = 'explore' | 'transit' | 'open';

export interface Day {
  id: string;
  /** ISO YYYY-MM-DD. De aquí sale el día de la semana para `hours.byDay`. */
  date: string;
  type: DayType;
  title?: Localized | null;
  timezone?: string | null;
  stay?: string | null;
  map?: DayMap | null;
  /** "HH:MM". La única hora absoluta del plan (§2.2). */
  startTime: string;
  intro?: Localized | null;
  waypoints: Waypoint[];
}

export interface Stay {
  id: string;
  name: string;
  place?: string | null;
  from: string;
  to: string;
  timezone?: string | null;
  confirmation?: string | null;
  notes?: Localized | null;
  /** Zona del alojamiento. Los sitios con la misma `area` son los de alrededor. */
  area?: string | null;
  /** Color de la zona en la app (hex). Si falta, se asigna uno por orden de zonas. */
  color?: string | null;
}

export type BookingKind = 'flight' | 'activity' | 'transfer';

/**
 * Una reserva que no es un alojamiento (ésos ya viven en `stays`). Los datos
 * van en campos, no en frases, para poder enseñar la referencia en grande y
 * juntar todas las reservas del viaje en una lista.
 */
export interface Booking {
  id: string;
  kind: BookingKind;
  title: Localized;
  /** ISO YYYY-MM-DD: el día en que hace falta. */
  date: string;
  /** `todo` = sin reservar todavía. `pending` = pedida, sin confirmar. */
  status?: 'confirmed' | 'pending' | 'todo';
  ref?: string | null;
  provider?: string | null;
  /** Referencia a `places`: de ahí salen la dirección y el teléfono. */
  place?: string | null;
  lines?: Localized[];
}

/**
 * Un seguro del viaje: la póliza, a quién llamar y cómo reclamar. Va al final
 * de «All bookings» porque se busca en el mismo momento que una reserva: con
 * prisa y con el número de póliza delante.
 */
export interface Insurance {
  id: string;
  title: Localized;
  /** Quién lo gestiona («XCover · Revolut Ultra»). */
  provider?: string | null;
  /** Número de póliza: se enseña en grande, como una referencia de reserva. */
  ref?: string | null;
  /** Teléfonos que se pulsan para llamar. `number` con prefijo internacional. */
  phones?: InsurancePhone[];
  /** Qué cubre y cómo reclamar, una idea por línea. */
  lines?: Localized[];
}

export interface InsurancePhone {
  label: Localized;
  number: string;
}

/**
 * Un pase que se enseña en un mostrador, uno por viajero: la tarjeta de
 * llegada de un país, por ejemplo. Sale en «Bookings» el día `date` y en
 * «All bookings»; cada viajero tiene su propia pantalla con el QR a pantalla
 * completa, que es lo que hay que poner delante del lector.
 */
export interface Pass {
  id: string;
  title: Localized;
  /** ISO YYYY-MM-DD: el día en que se enseña. */
  date: string;
  /** Cómo y dónde se usa, una idea por línea. */
  lines?: Localized[];
  holders: PassHolder[];
}

export interface PassHolder {
  /** El nombre como se le llama («Carlos»), no el del pasaporte. */
  name: string;
  /** El número del pase: se enseña en grande por si el lector no lee el QR. */
  ref?: string | null;
  /** La imagen del QR, como `data:image/png;base64,...`, para que funcione sin red. */
  code: string;
}

/**
 * La copia de la página de datos de un pasaporte, para enseñarla o copiar el
 * número cuando el original está en la caja fuerte. No sustituye al original.
 */
export interface PassportCopy {
  /** El nombre como se le llama («Carlos»), no el del pasaporte. */
  name: string;
  /** La página de datos, como `data:image/jpeg;base64,...`, para que funcione sin red. */
  image: string;
  /** El número del pasaporte: sale en grande para copiarlo en un formulario. */
  number?: string | null;
  /** País que lo expide («Spain», «Poland»). */
  country?: string | null;
  /** ISO YYYY-MM-DD: la fecha de caducidad. */
  expires?: string | null;
}

export interface TripPayload {
  title: Localized;
  startDate: string;
  endDate: string;
  defaultTimezone: string;
  languages: string[];
  primaryLanguage: string;
  currency: string;
  travellers?: { adults: number; children: number; dogs: number };
  stays: Stay[];
  bookings?: Booking[];
  places: Record<string, Place>;
  days: Day[];
  /** Los capítulos de la audioguía, en el orden en que se escuchan. */
  audio?: AudioTrack[];
  /** Foto de portada del viaje. Si falta, se usa la del primer sitio con foto. */
  cover?: Photo | null;
  /** El contorno del país para el mapa del viaje. Lo escribe `scripts/maps/trip-map.ts`. */
  map?: TripMap | null;
  /** Listas para marcar: lo que hay que hacer antes de salir, el equipaje, la salida de cada hotel. */
  checklists?: Checklist[];
  /** Los seguros del viaje. Salen al final de «All bookings» y en la copia impresa. */
  insurance?: Insurance[];
  /** Pases con QR, uno por viajero (la tarjeta de llegada de un país). Salen en «Bookings». */
  passes?: Pass[];
  /** Copias de los pasaportes, una por viajero. Salen en «All bookings», no en la copia impresa. */
  passports?: PassportCopy[];
}

/**
 * Una lista para marcar. El archivo trae lo que hay en ella; lo marcado y lo
 * que se añade desde la app se guarda en el teléfono, no aquí, así que un
 * archivo nuevo no borra lo ya marcado.
 */
export interface Checklist {
  id: string;
  title: string;
  /** `false` = se guarda como registro y la app no la enseña. */
  inApp?: boolean;
  /**
   * `stay` = las marcas valen para una salida de hotel: en la siguiente la
   * lista empieza limpia. Sin él, lo marcado se queda marcado.
   */
  reset?: 'stay' | null;
  sections: ChecklistSection[];
}

export interface ChecklistSection {
  title?: string | null;
  items: ChecklistItem[];
}

export interface ChecklistItem {
  /** Único dentro de la lista: las marcas se guardan con él. */
  id: string;
  text: string;
  /** Una línea de detalle debajo: por qué, cuánto, dónde. */
  note?: string | null;
}

/**
 * Un mapa dibujado de antemano. `bounds` son [sur, oeste, norte, este] en
 * grados; la app coloca encima lo que tenga coordenadas con la misma
 * proyección (lineal, anchura corregida por el coseno de la latitud).
 */
export interface MapBounds {
  bounds: [number, number, number, number];
  width: number;
  height: number;
}

export interface TripMap extends MapBounds {
  /** Trazos SVG ya proyectados: el país y, en claro, los vecinos. */
  land: string;
  neighbours: string;
}

/** El mapa a pie de un día: calles, agua y ruta como SVG (`data:image/svg+xml`). Lo escribe `scripts/maps/walking-map.ts`. */
export interface DayMap extends MapBounds {
  src: string;
}

/* ── Sobre común (§4.1) ──────────────────────────────────────────────── */

export type FileKind = 'trip' | 'day' | 'patch' | 'docs';

export interface Envelope<P = unknown> {
  format: 'trip-file';
  formatVersion: number;
  tripId: string;
  kind: FileKind;
  /** Entero creciente por viaje. */
  version: number;
  generated: string;
  label?: string;
  payload: P;
}

export type PatchOp = 'set' | 'remove' | 'insertAfter' | 'insertBefore' | 'merge';

export interface PatchOperation {
  op: PatchOp;
  /** Ruta por id, nunca por índice (§4.9). Un segmento numérico es E120. */
  path: string;
  value?: unknown;
  /** Por qué. Se muestra en el diff. */
  reason?: Localized | null;
}

export interface PatchPayload {
  ops: PatchOperation[];
}

export type TripFile = Envelope<TripPayload>;
export type PatchFile = Envelope<PatchPayload>;
