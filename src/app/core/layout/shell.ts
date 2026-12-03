import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, ActivatedRouteSnapshot, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { NgComponentOutlet } from '@angular/common';
import { Subject, debounceTime, distinctUntilChanged, filter, map, of, startWith, switchMap } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { Icone } from '@shared/ui/icone';
import { Toasts } from '@shared/ui/toasts';
import { NotificationApp, ResultatRecherche } from '@shared/ms/descripteur';
import { formaterIlYa } from '@shared/utils/format';
import { SessionService } from '../auth/session';
import { MICROSERVICE } from '../ms/registre';

interface Miette {
  libelle: string;
  lien: string | null;
}

/** Cadre de l'application : barre latérale (232 px), barre du haut (60 px), fil d'Ariane, recherche Ctrl K, notifications. */
@Component({
  selector: 'kb-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icone, FormsModule, NgComponentOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
  host: { '(document:keydown)': 'toucheGlobale($event)', '(document:click)': 'cliqueGlobal($event)' },
})
export class Shell {
  private readonly ms = inject(MICROSERVICE);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  protected readonly sessionSvc = inject(SessionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly champRecherche = viewChild<ElementRef<HTMLInputElement>>('champRecherche');

  readonly session = this.sessionSvc.session;
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.router.url),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  /** Espace courant = premier segment de l'URL. */
  readonly espace = computed(() => this.url().split('?')[0].split('/')[1] || 'global');
  readonly libelleEspace = computed(() => this.ms.libelleEspace(this.espace()));
  readonly espaces = computed(() => this.ms.espaces(this.session()!));
  readonly espaceCourant = computed(() => this.espaces().espaces.find((e) => e.code === this.espace()));
  readonly menu = computed(() => this.ms.menu(this.session()!, this.espace()));
  readonly contexte = computed(() => {
    this.url();
    return this.ms.contexte();
  });
  readonly compteurs = signal<Record<string, number>>({});
  readonly notifications = signal<NotificationApp[]>([]);
  readonly nonLues = computed(() => this.notifications().filter((n) => !n.lu).length);
  readonly miettes = signal<Miette[]>([]);

  readonly selecteurEspace = signal(false);
  readonly panneauNotifs = signal(false);
  readonly menuCompte = signal(false);
  readonly recherche = signal(false);
  readonly termeRecherche = signal('');
  readonly resultats = signal<ResultatRecherche[]>([]);
  readonly indexResultat = signal(0);
  readonly demoOuvert = signal(false);
  readonly composantDemo = signal<import('@angular/core').Type<unknown> | null>(null);
  readonly menuMobile = signal(false);
  readonly aDemo = !!this.ms.panneauDemo;

  private readonly saisie$ = new Subject<string>();

  constructor() {
    this.rafraichir();
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed()).subscribe(() => {
      this.rafraichir();
      this.construireMiettes();
      this.fermerTout();
      this.ms.memoriserEspace(this.espace());
    });
    this.construireMiettes();
    this.saisie$
      .pipe(
        debounceTime(150),
        distinctUntilChanged(),
        switchMap((t) => (t.trim().length < 2 ? of([]) : this.ms.rechercher(t))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((r) => {
        this.resultats.set(r);
        this.indexResultat.set(0);
      });
    effect(() => {
      if (this.recherche()) queueMicrotask(() => this.champRecherche()?.nativeElement.focus());
    });
  }

  private rafraichir(): void {
    this.ms.compteurs().subscribe({ next: (c) => this.compteurs.set(c), error: () => void 0 });
    this.ms.notifications().subscribe({ next: (n) => this.notifications.set(n), error: () => void 0 });
  }

  private construireMiettes(): void {
    const m: Miette[] = [{ libelle: this.libelleEspace(), lien: `/${this.espace()}/tableau-de-bord` }];
    let r: ActivatedRouteSnapshot | null = this.router.routerState.snapshot.root;
    let cumul = '';
    while (r) {
      cumul += r.url.map((s) => '/' + s.path).join('');
      const titre = r.routeConfig?.data?.['titre'] as string | undefined;
      if (titre) m.push({ libelle: titre, lien: cumul });
      r = r.firstChild;
    }
    const fil = m.length > 1 ? m : [...m, { libelle: 'Tableau de bord', lien: null }];
    fil[fil.length - 1] = { ...fil[fil.length - 1], lien: null };
    this.miettes.set(fil);
  }

  // ------------------------------------------------------------------ Interactions
  basculerEspaces(ev: Event): void {
    ev.stopPropagation();
    if (this.espaces().verrouille) return;
    const ouvrir = !this.selecteurEspace();
    this.fermerTout();
    this.selecteurEspace.set(ouvrir);
  }
  basculerNotifs(ev: Event): void {
    ev.stopPropagation();
    const ouvrir = !this.panneauNotifs();
    this.fermerTout();
    this.panneauNotifs.set(ouvrir);
  }
  basculerCompte(ev: Event): void {
    ev.stopPropagation();
    const ouvrir = !this.menuCompte();
    this.fermerTout();
    this.menuCompte.set(ouvrir);
  }
  fermerTout(): void {
    this.selecteurEspace.set(false);
    this.panneauNotifs.set(false);
    this.menuCompte.set(false);
    this.menuMobile.set(false);
  }
  cliqueGlobal(ev: Event): void {
    const cible = ev.target as HTMLElement;
    if (!cible.closest('.popover')) this.fermerTout();
  }
  toucheGlobale(ev: KeyboardEvent): void {
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') {
      ev.preventDefault();
      this.ouvrirRecherche();
    } else if (ev.key === 'Escape') {
      this.fermerTout();
      this.recherche.set(false);
      this.demoOuvert.set(false);
    }
  }
  ouvrirRecherche(): void {
    this.fermerTout();
    this.termeRecherche.set('');
    this.resultats.set([]);
    this.recherche.set(true);
  }
  saisir(t: string): void {
    this.termeRecherche.set(t);
    this.saisie$.next(t);
  }
  navigationRecherche(ev: KeyboardEvent): void {
    const n = this.resultats().length;
    if (ev.key === 'ArrowDown' && n) {
      ev.preventDefault();
      this.indexResultat.update((i) => (i + 1) % n);
    } else if (ev.key === 'ArrowUp' && n) {
      ev.preventDefault();
      this.indexResultat.update((i) => (i - 1 + n) % n);
    } else if (ev.key === 'Enter' && n) {
      this.allerResultat(this.resultats()[this.indexResultat()]);
    }
  }
  allerResultat(r: ResultatRecherche): void {
    this.recherche.set(false);
    void this.router.navigateByUrl(r.lien);
  }
  ouvrirNotif(n: NotificationApp): void {
    if (!n.lu) this.ms.marquerNotificationLue(n.id).subscribe(() => this.rafraichir());
    this.fermerTout();
    if (n.lien) void this.router.navigateByUrl(n.lien);
  }
  toutesLues(): void {
    this.ms.marquerToutesLues().subscribe(() => this.rafraichir());
  }
  async ouvrirDemo(): Promise<void> {
    this.fermerTout();
    if (!this.composantDemo() && this.ms.panneauDemo) this.composantDemo.set(await this.ms.panneauDemo());
    this.demoOuvert.set(true);
  }
  aide(): void {
    this.toasts.info('Aide : consultez le panneau « Démonstration » pour changer la date simulée et voir les messages envoyés.');
  }
  deconnexion(): void {
    this.sessionSvc.deconnexion();
  }
  ilYa(d: string): string {
    return formaterIlYa(d, this.ms.contexte().maintenant);
  }
  compteur(cle?: string): number {
    return cle ? (this.compteurs()[cle] ?? 0) : 0;
  }
  espaceLien(code: string): string {
    return `/${code}/tableau-de-bord`;
  }
}
