import { ChangeDetectionStrategy, Component, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CelluleDef, ColonneTable, DataTable, PastilleFiltre } from '@shared/ui/data-table';
import { CyclePastille, Kpi, Statut } from '@shared/ui/petits-composants';
import { formaterDate } from '@shared/utils/format';
import { EquipeApi } from '../../data-access/api/equipe-api';
import { espaceDeRoute } from '../../data-access/stores/finances-etat';
import { CycleCode, libelleCycle } from '../../util-modeles/cycles';
import { EquipeDto, MembreListeDto } from '../../util-modeles/dto';

const STATUTS = { actif: { libelle: 'Actif', ton: 'succes' as const }, invitation: { libelle: 'Invitation envoyée', ton: 'info' as const }, suspendu: { libelle: 'Suspendu', ton: 'danger' as const } };

/** Liste des membres de l'équipe et ajout d'un membre avec invitation par SMS (SFD § 5.17). */
@Component({
  selector: 'kb-equipe-membres',
  imports: [DataTable, CelluleDef, Kpi, Statut, CyclePastille, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `.pc { display: flex; gap: 4px; flex-wrap: wrap; }`,
  template: `
    @if (d(); as d) {
      <div class="grid-4">
        <kb-kpi titre="Membres" [valeur]="d.resume.total" detail="un compte par personne" />
        <kb-kpi titre="Fonctions globales" [valeur]="d.resume.globales" detail="direction, caisse, secrétariat" />
        <kb-kpi titre="Plusieurs cycles" [valeur]="d.resume.plusieursCycles" detail="changent d'espace sans se déconnecter" />
        <kb-kpi titre="Invitations en attente" [valeur]="d.resume.invitations.length" [detail]="d.resume.invitations.join(', ') || 'aucune'" [ton]="d.resume.invitations.length ? 'alerte' : 'neutre'" />
      </div>
      <div style="display:flex;justify-content:flex-end">
        @if (d.peutGerer) { <a class="btn p" routerLink="membres/nouveau">Ajouter un membre</a> }
      </div>
      <kb-data-table [lignes]="d.membres" [colonnes]="colonnes" [cle]="cle" legende="Membres" placeholder="Nom, fonction, classe" [texteRecherche]="texte" [pastilles]="pastilles" exportNom="equipe" etatCle="equipe" videTitre="Aucun membre">
        <ng-template kbCellule="membre" let-m><a [routerLink]="['membres', m.id]"><strong>{{ m.prenom }} {{ m.nom }}</strong></a><span class="k" style="display:block">{{ m.fonctionLibelle }}</span></ng-template>
        <ng-template kbCellule="type" let-m>{{ m.typeFonction === 'globale' ? 'Globale' : 'Par cycle' }}</ng-template>
        <ng-template kbCellule="perimetre" let-m><span class="pc">@for (c of m.perimetre; track c) { <kb-cycle [code]="c" [libelle]="cyc(c)" /> }</span></ng-template>
        <ng-template kbCellule="statut" let-m><kb-statut [libelle]="statut(m).libelle" [ton]="statut(m).ton" /></ng-template>
        <ng-template kbCellule="action" let-m><a class="btn sm" [routerLink]="['membres', m.id]">Ouvrir</a></ng-template>
      </kb-data-table>
    }
  `,
})
export class EquipeMembres {
  private readonly api = inject(EquipeApi);
  readonly espace = espaceDeRoute();
  readonly d = signal<EquipeDto | null>(null);
  readonly st = STATUTS;
  readonly cyc = libelleCycle;
  readonly statut = (m: MembreListeDto) => STATUTS[m.statut];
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
      });
    });
  }

  recharger(): void {
    this.api.equipe().subscribe((x) => this.d.set(x));
  }
}
