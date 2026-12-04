import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Modale } from '@shared/ui/modale';
import { EtatVide } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { contientTexte, formaterDate } from '@shared/utils/format';
import { CommunicationApi } from '../../data-access/api/communication-api';
import { ElevesApi } from '../../data-access/api/eleves-api';
import { espaceDeRoute } from '../../data-access/stores/finances-etat';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { libelleCycle } from '../../util-modeles/cycles';
import { ConversationDto, EleveListeDto } from '../../util-modeles/dto';
import { FilMessages } from '../../ui/fil-messages';

/** Conversations avec les familles : liste à gauche, fil à droite (SFD § 5.14). */
@Component({
  selector: 'kb-communication-messages',
  imports: [FilMessages, FormsModule, Modale, EtatVide],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .deux { display: grid; grid-template-columns: minmax(280px, 380px) 1fr; gap: 16px; align-items: start; }
    .liste { padding: 0; overflow: hidden; }
    .liste header { padding: 12px; border-bottom: 1px solid var(--kb-separateur); display: flex; gap: 8px; }
    .liste header .inp { flex: 1; min-width: 0; }
    .onglets { padding: 0 12px; margin: 0; }
    .tete { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
    .conv { display: block; width: 100%; text-align: left; padding: 11px 14px; border: 0; border-bottom: 1px solid var(--kb-separateur); background: transparent; font: inherit; color: var(--kb-texte); cursor: pointer; }
    .conv:hover { background: var(--kb-survol-ligne); } .conv.on { background: var(--kb-primaire-doux); }
    .conv .t { display: flex; justify-content: space-between; gap: 8px; } .conv .ap { color: var(--kb-texte-3); font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: block; }
    .pastille { background: var(--kb-primaire); color: var(--kb-surface); border-radius: 999px; padding: 0 7px; font-size: 12px; font-weight: 600; }
    .res { max-height: 180px; overflow: auto; border: 1px solid var(--kb-bord); border-radius: 10px; margin-top: 8px; }
    .res button { display: block; width: 100%; text-align: left; padding: 8px 12px; border: 0; background: transparent; font: inherit; color: var(--kb-texte); cursor: pointer; } .res button:hover { background: var(--kb-primaire-doux); }
    @media (max-width: 900px) { .deux { grid-template-columns: 1fr; } }
  `,
  template: `
    <div class="deux">
      <section class="card liste" aria-label="Conversations">
        <header>
          <input class="inp" type="search" placeholder="Nom, classe, élève" aria-label="Rechercher une conversation" [ngModel]="q()" (ngModelChange)="q.set($event)" />
          @if (peutEcrire()) { <button type="button" class="btn p sm" (click)="nouveau.set(true)">Nouveau message</button> }
        </header>
        <div class="tabs onglets" role="group" aria-label="Boîte">
          <button type="button" [class.actif]="!archives()" (click)="changerBoite(false)">En cours</button>
          <button type="button" [class.actif]="archives()" (click)="changerBoite(true)">Archivés · {{ nbArchives() }}</button>
        </div>
        @for (c of filtrees(); track c.eleveId) {
          <button type="button" class="conv" [class.on]="c.eleveId === choisi()" (click)="choisi.set(c.eleveId)">
            <span class="t"><strong>{{ c.eleveNom }}</strong><span class="k">{{ jour(c.dernier.dateHeure) }}</span></span>
            <span class="k">{{ c.classeNom }} · {{ c.contact }} @if (c.nonLus) { <span class="pastille">{{ c.nonLus }}</span> }</span>
            <span class="ap">{{ c.dernier.sens === 'ecole' ? 'Vous : ' : '' }}{{ c.dernier.contenu }}</span>
          </button>
        } @empty { <kb-etat-vide icone="communication" [titre]="archives() ? 'Aucune archive' : 'Aucune conversation'" [texte]="archives() ? 'Les conversations archivées apparaîtront ici.' : 'Les échanges avec les familles apparaîtront ici.'" /> }
      </section>
      <section class="card">
        @if (choisi(); as id) {
          <div class="tete"><h2 class="h">{{ nomChoisi() }}</h2>@if (conversationChoisie(); as c) { @if (c.peutArchiver) { <button type="button" class="btn sm" (click)="archiver(c)">{{ c.archivee ? 'Désarchiver' : 'Archiver' }}</button> } }</div>
          <kb-fil-messages [eleveId]="id" (change)="recharger()" />
        }
        @else { <kb-etat-vide icone="communication" titre="Choisir une conversation" texte="Sélectionnez une famille à gauche ou écrivez un nouveau message." /> }
      </section>
    </div>
    @if (nouveau()) {
      <kb-modale titre="Nouveau message" (fermer)="nouveau.set(false)">
        <label style="font-weight:600;font-size:13px">Élève
          <input class="inp" style="width:100%;box-sizing:border-box;margin-top:4px;font-weight:400" type="search" placeholder="Nom, prénom ou matricule" [ngModel]="recherche()" (ngModelChange)="recherche.set($event)" />
        </label>
        @if (suggestions().length) { <div class="res">@for (e of suggestions(); track e.id) { <button type="button" (click)="ouvrirEleve(e)">{{ e.prenom }} {{ e.nom }} · {{ e.classeNom }}</button> }</div> }
        <div kbPied><button type="button" class="btn" (click)="nouveau.set(false)">Fermer</button></div>
      </kb-modale>
    }
  `,
})
export class CommunicationMessages {
  private readonly api = inject(CommunicationApi);
  private readonly toasts = inject(Toasts);
  private readonly elevesApi = inject(ElevesApi);
  private readonly utilisateur = inject(Utilisateur);
  private readonly route = inject(ActivatedRoute);
  readonly espace = espaceDeRoute();
  readonly liste = signal<ConversationDto[]>([]);
  readonly q = signal('');
  readonly choisi = signal<string | null>(null);
  readonly nouveau = signal(false);
  readonly recherche = signal('');
  readonly eleves = signal<EleveListeDto[]>([]);
  readonly jour = (iso: string) => formaterDate(iso);
  readonly cyc = libelleCycle;
  readonly peutEcrire = computed(() => this.utilisateur.peut('communication', 'gerer'));
  readonly archives = signal(false);
  readonly nbArchives = computed(() => this.liste().filter((c) => c.archivee).length);
  readonly conversationChoisie = computed(() => this.liste().find((c) => c.eleveId === this.choisi()));
  readonly filtrees = computed(() => this.liste().filter((c) => c.archivee === this.archives() && (!this.q().trim() || contientTexte(`${c.eleveNom} ${c.classeNom} ${c.contact}`, this.q()))));
  readonly nomChoisi = computed(() => this.liste().find((c) => c.eleveId === this.choisi())?.eleveNom ?? this.eleves().find((e) => e.id === this.choisi())?.prenom ?? '');
  readonly suggestions = computed(() => {
    const q = this.recherche().trim();
    return q.length < 2 ? [] : this.eleves().filter((e) => contientTexte(`${e.prenom} ${e.nom} ${e.matricule}`, q)).slice(0, 8);
  });

  constructor() {
    effect(() => {
      const e = this.espace();
      untracked(() => {
        this.api.conversations(e).subscribe((l) => {
          this.liste.set(l);
          const demande = this.route.snapshot.queryParamMap.get('eleve');
          if (demande) {
            this.choisi.set(demande);
            this.archives.set(!!l.find((c) => c.eleveId === demande)?.archivee);
          } else if (!this.choisi()) this.choisi.set(l.find((c) => !c.archivee)?.eleveId ?? null);
        });
        this.elevesApi.liste(e).subscribe((l) => this.eleves.set(l));
      });
    });
  }

  recharger(): void {
    this.api.conversations(this.espace()).subscribe((l) => this.liste.set(l));
  }

  changerBoite(archives: boolean): void {
    this.archives.set(archives);
    this.choisi.set(this.liste().find((c) => c.archivee === archives)?.eleveId ?? null);
  }

  archiver(c: ConversationDto): void {
    this.api.archiver(c.eleveId, !c.archivee).subscribe({
      next: (r) => {
        this.toasts.succes(r.archivee ? 'Conversation archivée' : 'Conversation désarchivée');
        this.liste.update((l) => l.map((x) => (x.eleveId === c.eleveId ? { ...x, archivee: r.archivee } : x)));
        this.choisi.set(this.liste().find((x) => x.archivee === this.archives())?.eleveId ?? null);
      },
      error: (e) => this.toasts.erreur(messageErreur(e)),
    });
  }

  ouvrirEleve(e: EleveListeDto): void {
    this.archives.set(!!this.liste().find((c) => c.eleveId === e.id)?.archivee);
    this.choisi.set(e.id);
    this.nouveau.set(false);
    this.recherche.set('');
  }
}
