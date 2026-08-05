import { z } from "zod";

export const TARKOITUKSET = ["T", "M", "Y"] as const;
export type Tarkoitus = (typeof TARKOITUKSET)[number];

/** Stored as a single letter, always shown as the full word. */
export const TARKOITUS_NIMET: Record<Tarkoitus, string> = {
  T: "Työajo",
  M: "Työmatka",
  Y: "Yksityisajo",
};

/** A single trip longer than this asks for a second tap before it saves. */
export const EPAILYTTAVA_MATKA_KM = 2000;

const PAIVA_MUOTO = /^\d{4}-\d{2}-\d{2}$/;
const KELLO_MUOTO = /^([01]\d|2[0-3]):[0-5]\d$/;

export type Virheet = Record<string, string>;

export type Tulos<T> =
  | { ok: true; arvo: T }
  | { ok: false; virheet: Virheet };

/** Trim, collapse runs of whitespace, leave the user's capitalisation alone. */
export function siistiNimi(nimi: string): string {
  return nimi.trim().replace(/\s+/g, " ");
}

/** `"Kuopio → Siilinjärvi → Maaninka"` */
export function kokoaReittiTeksti(
  lahtopaikka: string | null,
  ajoreitti: string[],
): string {
  return [lahtopaikka, ...ajoreitti]
    .map((osa) => (osa ? siistiNimi(osa) : ""))
    .filter(Boolean)
    .join(" → ");
}

// ---------------------------------------------------------------------------
// Single trip
// ---------------------------------------------------------------------------

const ajoRaaka = z.object({
  paivamaara: z.string(),
  lahtoaika: z.string(),
  paluuaika: z.string(),
  kmAlussa: z.number().int().nullable(),
  kmLopussa: z.number().int().nullable(),
  tarkoitus: z.enum(TARKOITUKSET).nullable(),
  lahtopaikka: z.string(),
  ajoreitti: z.array(z.string()),
  taukoKotonaTaiVastaanotolla: z.boolean().nullable(),
  /** Set by the second tap on the >2000 km sanity guard. */
  vahvistettuPitkaMatka: z.boolean(),
});

export type AjoSyote = z.infer<typeof ajoRaaka>;

/** What the action actually writes, once the input has been cleaned up. */
export type AjoTallennus = {
  paivamaara: string;
  lahtoaika: string;
  paluuaika: string;
  kmAlussa: number;
  kmLopussa: number;
  matkaKm: number;
  tarkoitus: Tarkoitus;
  lahtopaikka: string | null;
  ajoreitti: string[];
  reittiTeksti: string;
  taukoKotonaTaiVastaanotolla: boolean;
};

export function validoiAjo(syote: unknown): Tulos<AjoTallennus> {
  const jasennys = ajoRaaka.safeParse(syote);
  if (!jasennys.success) {
    // The real form can never produce these; treat them as one blunt error.
    return { ok: false, virheet: { lomake: "Tarkista syöte." } };
  }

  const s = jasennys.data;
  const virheet: Virheet = {};

  if (!PAIVA_MUOTO.test(s.paivamaara)) {
    virheet.paivamaara = "Anna päivämäärä.";
  }
  if (!KELLO_MUOTO.test(s.lahtoaika)) {
    virheet.lahtoaika = "Anna lähtöaika.";
  }
  if (!KELLO_MUOTO.test(s.paluuaika)) {
    virheet.paluuaika = "Anna paluuaika.";
  }

  if (s.kmAlussa === null || s.kmAlussa < 0) {
    virheet.kmAlussa = "Anna mittarilukema matkan alussa.";
  }
  if (s.kmLopussa === null || s.kmLopussa < 0) {
    virheet.kmLopussa = "Anna mittarilukema matkan lopussa.";
  } else if (s.kmAlussa !== null && s.kmLopussa <= s.kmAlussa) {
    virheet.kmLopussa = `Loppulukeman on oltava suurempi kuin ${s.kmAlussa} km.`;
  }

  if (s.tarkoitus === null) {
    virheet.tarkoitus = "Valitse matkan tarkoitus.";
  }

  const ajoreitti = s.ajoreitti.map(siistiNimi).filter(Boolean);
  if (ajoreitti.length === 0) {
    virheet.ajoreitti = "Lisää vähintään yksi kohde.";
  }

  // Asked only for Työajo; anything else must not carry a stale answer.
  if (s.tarkoitus === "T" && s.taukoKotonaTaiVastaanotolla === null) {
    virheet.tauko = "Vastaa kysymykseen kotona tai vastaanotolla käynnistä.";
  }

  const matkaKm =
    s.kmAlussa !== null && s.kmLopussa !== null ? s.kmLopussa - s.kmAlussa : 0;

  if (
    !virheet.kmLopussa &&
    matkaKm > EPAILYTTAVA_MATKA_KM &&
    !s.vahvistettuPitkaMatka
  ) {
    virheet.matka = `Tarkista lukema — matka on ${matkaKm} km.`;
  }

  if (Object.keys(virheet).length > 0) return { ok: false, virheet };

  const lahtopaikka = siistiNimi(s.lahtopaikka) || null;

  return {
    ok: true,
    arvo: {
      paivamaara: s.paivamaara,
      lahtoaika: s.lahtoaika,
      paluuaika: s.paluuaika,
      kmAlussa: s.kmAlussa!,
      kmLopussa: s.kmLopussa!,
      matkaKm,
      tarkoitus: s.tarkoitus!,
      lahtopaikka,
      ajoreitti,
      reittiTeksti: kokoaReittiTeksti(lahtopaikka, ajoreitti),
      taukoKotonaTaiVastaanotolla:
        s.tarkoitus === "T" ? s.taukoKotonaTaiVastaanotolla === true : false,
    },
  };
}

// ---------------------------------------------------------------------------
// Bulk private drives
// ---------------------------------------------------------------------------

const massaRaaka = z.object({
  rivit: z.array(
    z.object({
      paivamaara: z.string(),
      mittarilukema: z.number().int().nullable(),
    }),
  ),
});

export type MassaSyote = z.infer<typeof massaRaaka>;

export type MassaRiviTallennus = {
  paivamaara: string;
  kmAlussa: number;
  kmLopussa: number;
};

/**
 * Sorts the days ascending and chains each one's start reading off the previous
 * day's end, beginning from the current odometer. Error keys stay pinned to the
 * row index the user actually sees, not the sorted position.
 */
export function validoiMassa(
  syote: unknown,
  mittarilukemaNyt: number,
): Tulos<MassaRiviTallennus[]> {
  const jasennys = massaRaaka.safeParse(syote);
  if (!jasennys.success) {
    return { ok: false, virheet: { lomake: "Tarkista syöte." } };
  }

  const { rivit } = jasennys.data;
  const virheet: Virheet = {};

  if (rivit.length === 0) {
    return { ok: false, virheet: { lomake: "Lisää vähintään yksi päivä." } };
  }

  rivit.forEach((rivi, i) => {
    if (!PAIVA_MUOTO.test(rivi.paivamaara)) {
      virheet[`rivit.${i}.paivamaara`] = "Anna päivämäärä.";
    }
    if (rivi.mittarilukema === null || rivi.mittarilukema < 0) {
      virheet[`rivit.${i}.mittarilukema`] = "Anna mittarilukema.";
    }
  });

  if (Object.keys(virheet).length > 0) return { ok: false, virheet };

  const jarjestetyt = rivit
    .map((rivi, i) => ({ ...rivi, i }))
    .sort((a, b) =>
      a.paivamaara === b.paivamaara
        ? a.i - b.i
        : a.paivamaara < b.paivamaara
          ? -1
          : 1,
    );

  const tallennettavat: MassaRiviTallennus[] = [];
  let edellinen = mittarilukemaNyt;

  for (const rivi of jarjestetyt) {
    const lukema = rivi.mittarilukema!;
    if (lukema <= edellinen) {
      virheet[`rivit.${rivi.i}.mittarilukema`] =
        `Mittarilukeman on oltava suurempi kuin edellinen (${edellinen} km).`;
      break;
    }
    tallennettavat.push({
      paivamaara: rivi.paivamaara,
      kmAlussa: edellinen,
      kmLopussa: lukema,
    });
    edellinen = lukema;
  }

  if (Object.keys(virheet).length > 0) return { ok: false, virheet };

  return { ok: true, arvo: tallennettavat };
}
