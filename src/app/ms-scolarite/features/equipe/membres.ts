import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CelluleDef, ColonneTable, DataTable, PastilleFiltre } from '@shared/ui/data-table';
import { Modale } from '@shared/ui/modale';
import { Bandeau, CyclePastille, Kpi, Statut } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { formaterDate } from '@shared/utils/format';
import { EquipeApi } from '../../data-access/api/equipe-api';
import { espaceDeRoute } from '../../data-access/stores/finances-etat';
import { CYCLES, CycleCode, libelleCycle } from '../../util-modeles/cycles';
import { EquipeDto, FonctionDto, MembreListeDto } from '../../util-modeles/dto';

const STATUTS = { actif: { libelle: 'Actif', ton: 'succes' as const }, invitation: { libelle: 'Invitation envoyée', ton: 'info' as const }, suspendu: { libelle: 'Suspendu', ton: 'danger' as const } };

/** Liste des membres de l'équipe et ajout d'un membre avec invitation par SMS (SFD § 5.17). */
@Component({
  selector: 'kb-equipe-membres',
  imports: [DataTable, CelluleDef, Kpi, Statut, CyclePastille, RouterLink, Modale, FormsModule, Bandeau],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `.ch { display: flex; flex-direction: column; gap: 4px; font-weight: 600; font-size: 13px; margin-bottom: 12px; } .ch .inp { width: 100%; box-sizing: border-box; font-weight: 400; } .cases { display: flex; flex-wrap: wrap; gap: 6px 14px; margin-bottom: 12px; } .cases label { font-weight: 400; font-size: 13px; } .pc { display: flex; gap: 4px; flex-wrap: wrap; }`,
  template: `
    @if (d(); as d) {
      <div class="grid-4">
        <kb-kpi titre="Membres" [valeur]="d.resume.total" detail="un compte par personne" />
        <kb-kpi titre="Fonctions globales" [valeur]="d.resume.globales" detail="direction, caisse, secrétariat" />
        <kb-kpi titre="Plusieurs cycles" [valeur]="d.resume.plusieursCycles" detail="changent d'espace sans se déconnecter" />
        <kb-kpi titre="Invitations en attente" [valeur]="d.resume.invitations.length" [detail]="d.resume.invitations.join(', ') || 'aucune'" [ton]="d.resume.invitations.length ? 'alerte' : 'neutre'" />
      </div>
      <div style="display:flex;justify-content:flex-end">
        @if (d.peutGerer) { <button type="button" class="btn p" (click)="ouvrir()">Ajouter un membre</button> }
      </div>
      <kb-data-table [lignes]="d.membres" [colonnes]="colonnes" [cle]="cle" legende="Membres" placeholder="Nom, fonction, classe" [texteRecherche]="texte" [pastilles]="pastilles" exportNom="equipe" etatCle="equipe" videTitre="Aucun membre">
        <ng-template kbCellule="membre" let-m><a [routerLink]="['membres', m.id]"><strong>{{ m.prenom }} {{ m.nom }}</strong></a><span class="k" style="display:block">{{ m.fonctionLibelle }}</span></ng-template>
        <ng-template kbCellule="type" let-m>{{ m.typeFonction === 'globale' ? 'Globale' : 'Par cycle' }}</ng-template>
        <ng-template kbCellule="perimetre" let-m><span class="pc">@for (c of m.perimetre; track c) { <kb-cycle [code]="c" [libelle]="cyc(c)" /> }</span></ng-template>
        <ng-template kbCellule="statut" let-m><kb-statut [libelle]="statut(m).libelle" [ton]="statut(m).ton" /></ng-template>
        <ng-template kbCellule="action" let-m><a class="btn sm" [routerLink]="['membres', m.id]">Ouvrir</a></ng-template>
      </kb-data-table>
    }
    @if (ouverte()) {
      <kb-modale titre="Ajouter un membre" (fermer)="ouverte.set(false)">
        <p class="k" style="margin-top:0">Il recevra un code de connexion par SMS.</p>
        <label class="ch">Prénom<input class="inp" name="prenom" [ngModel]="prenom()" (ngModelChange)="prenom.set($event)" /></label>
        <label class="ch">Nom<input class="inp" name="nom" [ngModel]="nom()" (ngModelChange)="nom.set($event)" /></label>
        <label class="ch">Téléphone<input class="inp" type="tel" name="tel" placeholder="+223 70 00 00 00" [ngModel]="tel()" (ngModelChange)="tel.set($event)" /></label>
        <label class="ch">Fonction principale
          <select class="inp" name="fonction" [ngModel]="fonctionId()" (ngModelChange)="fonctionId.set($event)">@for (f of fonctions(); track f.id) { <option [value]="f.id">{{ f.libelle }}{{ f.type === 'globale' ? ' · fonction globale' : '' }}</option> }</select>
        </label>
        @if (fonctionCourante()?.type === 'cycle') {
          <div class="ch">Cycles accessibles
            <span class="cases">@for (c of cycles; track c.code) { <label><input type="checkbox" [checked]="perimetre().includes(c.code)" (change)="basculer(c.code)" /> {{ c.libelle }}</label> }</span>
          </div>
        } @else { <p class="k">Une fonction globale couvre tous les cycles de l'établissement.</p> }
        <label><input type="checkbox" name="inviter" [ngModel]="inviter()" (ngModelChange)="inviter.set($event)" /> Envoyer l'invitation par SMS</label>
        @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
        <div kbPied><button type="button" class="btn" (click)="ouverte.set(false)">Annuler</button><button type="button" class="btn p" (click)="ajouter()">Ajouter et inviter</button></div>
      </kb-modale>
    }
  `,
})
export class EquipeMembres {
  private readonly api = inject(EquipeApi);
  private readonly toasts = inject(Toasts);
  readonly espace = espaceDeRoute();
  readonly d = signal<EquipeDto | null>(null);
  readonly fonctions = signal<FonctionDto[]>([]);
  readonly ouverte = signal(false);
  readonly prenom = signal('');
  readonly nom = signal('');
  readonly tel = signal('+223 ');
  readonly fonctionId = signal('fn-enseignant');
  readonly perimetre = signal<CycleCode[]>([]);
  readonly inviter = signal(true);
  readonly erreur = signal<string | null>(null);
  readonly st = STATUTS;
  readonly cycles = CYCLES;
  readonly cyc = libelleCycle;
  readonly statut = (m: MembreListeDto) => STATUTS[m.statut];
  readonly fonctionCourante = computed(() => this.fonctions().find((f) => f.id === this.fonctionId()));
  readonly cle = (m: MembreListeDto) => m.id;
  readonly texte = (m: MembreListeDto) => `${m.prenom} ${m.nom} ${m.fonctionLibelle}`;
  readonly pastilles: PastilleFiltre<MembreListeDto>[] = [
    { cle: 'globales', libelle: 'Fonctions globales', test: (m) => m.typeFonction === 'globale' },
    { cle: 'multi', libelle: 'Plusieurs cycles', test: (m) => m.typeFonction === 'cycle' && m.perimetre.length > 1 },
    { cle: 'invit', libelle: 'Invitations', test: (m) => m.statut === 'invitation' },
    { cle: 'susp', libelle: 'Suspendus', test: (m) => m.statut === 'suspendu' },
  ];
  readonly colonnes: ColonneTable<MembreListeDto>[] = [
    { cle: 'membre', titre: 'Membre', tri: (m) => `${m.nom} ${m.prenom}`, texte: (m) => `${m.prenom} ${m.nom} · ${m.fonctionLibelle}`, fixe: true },
    { cle: 'type', titre: 'Type', tri: (m) => m.typeFonction, texte: (m) => (m.typeFonction === 'globale' ? 'Globale' : 'Par cycle') },
    { cle: 'perimetre', titre: 'Périmètre', texte: (m) => m.perimetre.map(libelleCycle).join(', ') },
    { cle: 'acces', titre: 'Accès principaux', texte: (m) => m.acces },
    { cle: 'connexion', titre: 'Dernière connexion', tri: (m) => m.derniereConnexion ?? '', texte: (m) => (m.derniereConnexion ? `${formaterDate(m.derniereConnexion)} ${m.derniereConnexion.slice(11, 16)}` : '—') },
    { cle: 'statut', titre: 'Statut', tri: (m) => m.statut, texte: (m) => STATUTS[m.statut].libelle },
    { cle: 'action', titre: '', fixe: true, sansExport: true },
  ];

  constructor() {
    effect(() => {
      this.espace();
      untracked(() => {
        this.recharger();
        this.api.fonctions().subscribe({ next: (f) => this.fonctions.set(f), error: () => this.fonctions.set([]) });
      });
    });
  }

  recharger(): void {
    this.api.equipe().subscribe((x) => this.d.set(x));
  }
  ouvrir(): void {
    this.prenom.set('');
    this.nom.set('');
    this.tel.set('+223 ');
    this.fonctionId.set('fn-enseignant');
    this.perimetre.set([]);
    this.inviter.set(true);
    this.erreur.set(null);
    this.ouverte.set(true);
  }
  basculer(c: CycleCode): void {
    this.perimetre.update((p) => (p.includes(c) ? p.filter((x) => x !== c) : [...p, c]));
  }
  ajouter(): void {
    this.api.ajouter({ prenom: this.prenom(), nom: this.nom(), telephone: this.tel(), fonctionId: this.fonctionId(), perimetre: this.perimetre(), inviter: this.inviter() }).subscribe({
      next: (m) => {
        this.ouverte.set(false);
        this.toasts.succes(`${m.prenom} ${m.nom} ajouté${this.inviter() ? ' : invitation envoyée par SMS' : ''}`);
        this.recharger();
      },
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }
}
