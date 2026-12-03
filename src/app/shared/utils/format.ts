/** Formats d'affichage (RG-ORG-07) : dates JJ/MM/AAAA, heures HH:MM, montants « 125 000 F », téléphones +223 XX XX XX XX. */
const ESPACE_FINE = ' ';

export function formaterMontant(v: number | null | undefined, avecDevise = true): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  const n = Math.round(v);
  const signe = n < 0 ? '-' : '';
  const s = Math.abs(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${signe}${s}${avecDevise ? ' F' : ''}`;
}

export function formaterTelephone(v: string | null | undefined): string {
  if (!v) return '—';
  const chiffres = v.replace(/\D/g, '');
  const local = chiffres.startsWith('223') ? chiffres.slice(3) : chiffres;
  if (local.length !== 8) return v;
  return `+223 ${local.slice(0, 2)} ${local.slice(2, 4)} ${local.slice(4, 6)} ${local.slice(6, 8)}`;
}

/** Normalise un téléphone saisi en +223XXXXXXXX (ou null si invalide). */
export function normaliserTelephone(v: string): string | null {
  const chiffres = v.replace(/\D/g, '');
  const local = chiffres.startsWith('223') && chiffres.length === 11 ? chiffres.slice(3) : chiffres;
  return local.length === 8 ? `+223${local}` : null;
}

function pad(n: number): string {
  return n.toString().padStart(2, '0');
}

export function versDate(v: string | Date): Date {
  if (v instanceof Date) return v;
  // 'AAAA-MM-JJ' ou 'AAAA-MM-JJTHH:MM' : interprété en heure locale (Bamako = UTC+0).
  const [d, t] = v.split('T');
  const [a, m, j] = d.split('-').map(Number);
  const [h, mi] = (t ?? '00:00').split(':').map(Number);
  return new Date(a, (m ?? 1) - 1, j ?? 1, h ?? 0, mi ?? 0);
}

export function formaterDate(v: string | Date | null | undefined): string {
  if (!v) return '—';
  const d = versDate(v);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function formaterHeure(v: string | Date | null | undefined): string {
  if (!v) return '—';
  if (typeof v === 'string' && /^\d{2}:\d{2}$/.test(v)) return v;
  const d = versDate(v);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formaterDateHeure(v: string | Date | null | undefined): string {
  if (!v) return '—';
  return `${formaterDate(v)} ${formaterHeure(v)}`;
}

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const JOURS_COURTS = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.'];

export function nomMois(m: number): string {
  return MOIS[m];
}

/** « Mardi 24 novembre 2026 » */
export function formaterDateLongue(v: string | Date): string {
  const d = versDate(v);
  const j = JOURS[d.getDay()];
  return `${j.charAt(0).toUpperCase()}${j.slice(1)} ${d.getDate()} ${MOIS[d.getMonth()]} ${d.getFullYear()}`;
}

/** « Ven. 04/12 » */
export function formaterDateCourte(v: string | Date): string {
  const d = versDate(v);
  return `${JOURS_COURTS[d.getDay()]} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
}

export function dateIso(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function dateHeureIso(d: Date): string {
  return `${dateIso(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ajouterJours(iso: string, n: number): string {
  const d = versDate(iso);
  d.setDate(d.getDate() + n);
  return dateIso(d);
}

export function ecartJours(de: string, a: string): number {
  const d1 = versDate(de.slice(0, 10)).getTime();
  const d2 = versDate(a.slice(0, 10)).getTime();
  return Math.round((d2 - d1) / 86_400_000);
}

export function ecartMinutes(de: string, a: string): number {
  return Math.round((versDate(a).getTime() - versDate(de).getTime()) / 60_000);
}

/** « il y a 20 min », « il y a 2 h », « hier », « 12/11/2026 ». */
export function formaterIlYa(v: string, maintenant: string): string {
  const min = ecartMinutes(v, maintenant);
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  if (min < 24 * 60 && v.slice(0, 10) === maintenant.slice(0, 10)) return `il y a ${Math.floor(min / 60)} h`;
  const j = ecartJours(v, maintenant);
  if (j === 1) return 'hier';
  if (j < 7) return `il y a ${j} jours`;
  return formaterDate(v);
}

export function formaterNombre(v: number | null | undefined, decimales = 2): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  return v.toFixed(decimales).replace('.', ',');
}

export function formaterPourcentage(v: number | null | undefined, decimales = 0): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  return `${formaterNombre(v, decimales)}${ESPACE_FINE}%`;
}

/** Âge en années révolues à une date donnée. */
export function age(naissance: string, a: string): number {
  const n = versDate(naissance);
  const d = versDate(a);
  let ans = d.getFullYear() - n.getFullYear();
  if (d.getMonth() < n.getMonth() || (d.getMonth() === n.getMonth() && d.getDate() < n.getDate())) ans--;
  return ans;
}

export function initiales(prenom: string, nom?: string): string {
  const p = (prenom ?? '').trim();
  const n = (nom ?? '').trim();
  if (!n) {
    const parts = p.split(/\s+/);
    return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase();
  }
  return `${p[0] ?? ''}${n[0] ?? ''}`.toUpperCase();
}

/** Minuscules sans accents, pour la recherche plein texte. */
export function normaliser(s: string | null | undefined): string {
  return (s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

export function contientTexte(source: string, q: string): boolean {
  const n = normaliser(q);
  if (!n) return true;
  const s = normaliser(source);
  return n.split(/\s+/).every((mot) => s.includes(mot));
}

/** Analyse une saisie de note : virgule ou point (EF-NOT-03). */
export function lireNombre(saisie: string): number | null {
  const t = saisie.trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}

export function ordinal(n: number, feminin = false): string {
  if (n === 1) return feminin ? '1re' : '1er';
  return `${n}e`;
}

export function pluriel(n: number, singulier: string, plurielForme?: string): string {
  return `${n} ${n > 1 ? (plurielForme ?? singulier + 's') : singulier}`;
}

export function trierPar<T>(liste: readonly T[], cle: (x: T) => string | number | null | undefined, sens: 'asc' | 'desc' = 'asc'): T[] {
  const f = sens === 'asc' ? 1 : -1;
  return [...liste].sort((a, b) => {
    const va = cle(a);
    const vb = cle(b);
    if (va === vb) return 0;
    if (va === null || va === undefined || va === '') return 1;
    if (vb === null || vb === undefined || vb === '') return -1;
    if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * f;
    return String(va).localeCompare(String(vb), 'fr', { numeric: true, sensitivity: 'base' }) * f;
  });
}

export function grouperPar<T, K extends string | number>(liste: readonly T[], cle: (x: T) => K): Map<K, T[]> {
  const m = new Map<K, T[]>();
  for (const x of liste) {
    const k = cle(x);
    const l = m.get(k);
    if (l) l.push(x);
    else m.set(k, [x]);
  }
  return m;
}

export function somme(liste: readonly number[]): number {
  return liste.reduce((a, b) => a + b, 0);
}
