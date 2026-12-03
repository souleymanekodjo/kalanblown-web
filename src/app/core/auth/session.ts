import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, map, of, tap } from 'rxjs';
import { SessionApp } from '@shared/ms/descripteur';
import { MICROSERVICE } from '../ms/registre';

const CLE_TOKEN = 'kalanblown.session';
const CLE_ACTIVITE = 'kalanblown.activite';
/** Déconnexion automatique après 2 h d'inactivité (SFD § 6). */
export const INACTIVITE_MS = 2 * 60 * 60 * 1000;

@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly ms = inject(MICROSERVICE);
  private readonly router = inject(Router);

  private readonly courante = signal<SessionApp | null>(null);
  readonly session = this.courante.asReadonly();
  readonly connecte = computed(() => this.courante() !== null);
  readonly token = computed(() => this.courante()?.token ?? null);
  readonly nomComplet = computed(() => {
    const s = this.courante();
    return s ? `${s.prenom} ${s.nom}` : '';
  });
  readonly initiales = computed(() => {
    const s = this.courante();
    return s ? (s.prenom[0] + s.nom[0]).toUpperCase() : '';
  });
  /** Message affiché sur l'écran de connexion (ex. session expirée). */
  readonly message = signal<string | null>(null);

  private minuteur: ReturnType<typeof setInterval> | null = null;

  /** Jeton lu à chaque requête, avant même la fin de la restauration de session. */
  jetonMemorise(): string | null {
    return localStorage.getItem(CLE_TOKEN);
  }

  restaurer(): Observable<boolean> {
    const token = this.jetonMemorise();
    if (!token) return of(false);
    const derniere = Number(localStorage.getItem(CLE_ACTIVITE) ?? 0);
    if (derniere && Date.now() - derniere > INACTIVITE_MS) {
      this.vider();
      this.message.set('Votre session a expiré après 2 h d\'inactivité. Veuillez vous reconnecter.');
      return of(false);
    }
    return this.ms.restaurer(token).pipe(
      tap((s) => s && this.ouvrir(s)),
      map((s) => s !== null),
      catchError(() => {
        this.vider();
        return of(false);
      }),
    );
  }

  connexion(identifiant: string, motDePasse: string): Observable<SessionApp> {
    return this.ms.connexion(identifiant, motDePasse).pipe(tap((s) => this.ouvrir(s)));
  }

  private ouvrir(s: SessionApp): void {
    localStorage.setItem(CLE_TOKEN, s.token);
    this.noterActivite();
    this.courante.set(s);
    this.message.set(null);
    this.surveillerInactivite();
  }

  noterActivite(): void {
    localStorage.setItem(CLE_ACTIVITE, String(Date.now()));
  }

  private surveillerInactivite(): void {
    if (this.minuteur) return;
    const noter = () => this.connecte() && this.noterActivite();
    // Une trace d'activité par minute au plus.
    let dernier = 0;
    const surActivite = () => {
      const t = Date.now();
      if (t - dernier > 60_000) {
        dernier = t;
        noter();
      }
    };
    for (const e of ['click', 'keydown', 'pointermove']) window.addEventListener(e, surActivite, { passive: true });
    this.minuteur = setInterval(() => {
      const derniere = Number(localStorage.getItem(CLE_ACTIVITE) ?? Date.now());
      if (this.connecte() && Date.now() - derniere > INACTIVITE_MS) this.expirer('Votre session a expiré après 2 h d\'inactivité. Veuillez vous reconnecter.');
    }, 30_000);
  }

  expirer(message: string): void {
    this.vider();
    this.message.set(message);
    void this.router.navigate(['/connexion']);
  }

  deconnexion(): void {
    this.vider();
    void this.router.navigate(['/connexion']);
  }

  private vider(): void {
    localStorage.removeItem(CLE_TOKEN);
    localStorage.removeItem(CLE_ACTIVITE);
    this.courante.set(null);
  }
}
