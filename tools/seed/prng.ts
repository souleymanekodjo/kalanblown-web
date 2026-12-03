/** Générateur pseudo-aléatoire déterministe (mulberry32) : le seed JSON est reproductible. */
export class Prng {
  private etat: number;
  constructor(graine: number) {
    this.etat = graine >>> 0;
  }
  suivant(): number {
    this.etat = (this.etat + 0x6d2b79f5) >>> 0;
    let t = this.etat;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  entier(min: number, max: number): number {
    return Math.floor(this.suivant() * (max - min + 1)) + min;
  }
  choisir<T>(liste: readonly T[]): T {
    return liste[Math.floor(this.suivant() * liste.length)];
  }
  proba(p: number): boolean {
    return this.suivant() < p;
  }
  /** Loi approximativement normale (Box-Muller). */
  normale(moyenne: number, ecart: number): number {
    const u = Math.max(this.suivant(), 1e-9);
    const v = this.suivant();
    return moyenne + ecart * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  melanger<T>(liste: readonly T[]): T[] {
    const l = [...liste];
    for (let i = l.length - 1; i > 0; i--) {
      const j = Math.floor(this.suivant() * (i + 1));
      [l[i], l[j]] = [l[j], l[i]];
    }
    return l;
  }
}

export const pad = (n: number, l = 2) => n.toString().padStart(l, '0');
export const dateIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const ajouterJours = (iso: string, n: number) => {
  const [a, m, j] = iso.split('-').map(Number);
  const d = new Date(a, m - 1, j + n);
  return dateIso(d);
};
export const jourSemaine = (iso: string) => {
  const [a, m, j] = iso.split('-').map(Number);
  return new Date(a, m - 1, j).getDay();
};
