import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Modale } from '@shared/ui/modale';
import { Bandeau } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { EquipeApi } from '../../data-access/api/equipe-api';
import { DOMAINES, NiveauDroit, PERMISSIONS, Permission } from '../../util-modeles/acces';
import { FonctionDto } from '../../util-modeles/dto';

/** Fonctions et droits par défaut : matrice domaines × fonctions et permissions détaillées (SFD § 4.2 et § 4.3). */
@Component({
  selector: 'kb-equipe-fonctions',
  imports: [FormsModule, Modale, Bandeau],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .mat { overflow-x: auto; } table { border-collapse: collapse; min-width: 100%; } th, td { padding: 8px 10px; border-bottom: 1px solid var(--kb-separateur); text-align: left; font-size: 13px; white-space: nowrap; }
    th { font-size: 12px; color: var(--kb-texte-3); } th.f { text-align: center; } td.c { text-align: center; }
    select { font: inherit; font-size: 12.5px; border: 1px solid var(--kb-bord); border-radius: 8px; padding: 3px 4px; background: var(--kb-surface); color: var(--kb-texte); }
    .gerer { font-weight: 600; } .ch { display: flex; flex-direction: column; gap: 4px; font-weight: 600; font-size: 13px; margin-bottom: 12px; } .ch .inp { width: 100%; box-sizing: border-box; font-weight: 400; }
    .tete { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 8px; }
  `,
  template: `
    @if (message()) { <kb-bandeau ton="succes">{{ message() }}</kb-bandeau> }
    @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
    <section class="card">
      <div class="tete">
        <h2 class="h" style="margin:0">Droits par fonction</h2>
        <span class="cluster">
          @if (peutModifier()) {
            <button type="button" class="btn" (click)="nouvelle.set(true)">Nouvelle fonction</button>
            <button type="button" class="btn p" [disabled]="!modifiees().size" (click)="enregistrer()">Enregistrer les modifications{{ modifiees().size ? ' (' + modifiees().size + ')' : '' }}</button>
          }
        </span>
      </div>
      <p class="k" style="margin-top:0">Ces droits s'appliquent à tous les membres de la fonction ; la fiche d'un membre permet des ajustements. La fonction Direction n'est pas modifiable.</p>
      <div class="mat">
        <table>
          <thead><tr><th>Domaine</th>@for (f of liste(); track f.id) { <th class="f">{{ f.libelle }}<br /><span class="k">{{ f.nbMembres }} membre{{ f.nbMembres > 1 ? 's' : '' }} · {{ f.type === 'globale' ? 'globale' : 'par cycle' }}</span></th> }</tr></thead>
          <tbody>
            @for (d of domaines; track d.code) {
              <tr>
                <td><strong>{{ d.libelle }}</strong></td>
                @for (f of liste(); track f.id) {
                  <td class="c">
                    @if (peutModifier() && f.id !== 'fn-direction') {
                      <select [attr.aria-label]="d.libelle + ' · ' + f.libelle" [ngModel]="f.droits[d.code]" (ngModelChange)="changerDroit(f, d.code, $event)"><option value="aucun">Aucun</option><option value="consulter">Consulter</option><option value="gerer">Gérer</option></select>
                    } @else { <span [class.gerer]="f.droits[d.code] === 'gerer'">{{ libelle(f.droits[d.code]) }}</span> }
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
    </section>
    <section class="card">
      <h2 class="h">Permissions détaillées</h2>
      <div class="mat">
        <table>
          <thead><tr><th>Permission</th>@for (f of liste(); track f.id) { <th class="f">{{ f.libelle }}</th> }</tr></thead>
          <tbody>
            @for (p of permissions; track p.code) {
              <tr>
                <td>{{ p.libelle }}</td>
                @for (f of liste(); track f.id) {
                  <td class="c"><input type="checkbox" [attr.aria-label]="p.libelle + ' · ' + f.libelle" [checked]="f.permissions.includes(p.code)" [disabled]="!peutModifier() || f.id === 'fn-direction'" (change)="changerPermission(f, p.code)" /></td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
    </section>
    @if (nouvelle()) {
      <kb-modale titre="Nouvelle fonction" (fermer)="nouvelle.set(false)">
        <label class="ch">Nom de la fonction<input class="inp" name="nom" [ngModel]="nom()" (ngModelChange)="nom.set($event)" /></label>
        <label class="ch">Partir des droits de<select class="inp" name="copie" [ngModel]="copie()" (ngModelChange)="copie.set($event)">@for (f of liste(); track f.id) { <option [value]="f.id">{{ f.libelle }}</option> }</select></label>
        @if (erreurModale()) { <kb-bandeau ton="danger">{{ erreurModale() }}</kb-bandeau> }
        <div kbPied><button type="button" class="btn" (click)="nouvelle.set(false)">Annuler</button><button type="button" class="btn p" (click)="creer()">Créer</button></div>
      </kb-modale>
    }
  `,
})
export class EquipeFonctions {
  private readonly api = inject(EquipeApi);
  private readonly toasts = inject(Toasts);
  readonly liste = signal<FonctionDto[]>([]);
  readonly modifiees = signal<Set<string>>(new Set());
  readonly peutModifier = signal(false);
  readonly message = signal<string | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly nouvelle = signal(false);
  readonly nom = signal('');
  readonly copie = signal('fn-surveillant');
  readonly erreurModale = signal<string | null>(null);
  readonly domaines = DOMAINES;
  readonly permissions = PERMISSIONS;
  readonly libelle = (n: string) => ({ aucun: 'Aucun', consulter: 'Consulter', gerer: 'Gérer' })[n] ?? n;
  readonly nbModif = computed(() => this.modifiees().size);

  constructor() {
    this.charger();
    this.api.equipe().subscribe((e) => this.peutModifier.set(e.peutFonctions));
  }

  private charger(): void {
    this.api.fonctions().subscribe((l) => {
      this.liste.set(l);
      this.modifiees.set(new Set());
    });
  }
  private marquer(f: FonctionDto): void {
    this.modifiees.update((s) => new Set(s).add(f.id));
  }
  changerDroit(f: FonctionDto, domaine: string, niveau: NiveauDroit): void {
    this.liste.update((l) => l.map((x) => (x.id === f.id ? { ...x, droits: { ...x.droits, [domaine]: niveau } } : x)));
    this.marquer(f);
  }
  changerPermission(f: FonctionDto, p: Permission): void {
    this.liste.update((l) => l.map((x) => (x.id === f.id ? { ...x, permissions: x.permissions.includes(p) ? x.permissions.filter((y) => y !== p) : [...x.permissions, p] } : x)));
    this.marquer(f);
  }
  enregistrer(): void {
    this.erreur.set(null);
    const ids = [...this.modifiees()];
    let restants = ids.length;
    let echec = false;
    for (const id of ids) {
      const f = this.liste().find((x) => x.id === id)!;
      this.api.modifierFonction(id, { droits: f.droits, permissions: f.permissions as Permission[] }).subscribe({
        next: () => {
          if (--restants === 0 && !echec) {
            this.message.set(`${ids.length} fonction${ids.length > 1 ? 's' : ''} mise${ids.length > 1 ? 's' : ''} à jour : les droits s'appliquent aux membres concernés.`);
            this.toasts.succes('Droits enregistrés');
            this.charger();
          }
        },
        error: (e) => {
          echec = true;
          this.erreur.set(messageErreur(e));
        },
      });
    }
  }
  creer(): void {
    this.api.creerFonction(this.nom(), this.copie()).subscribe({
      next: () => {
        this.nouvelle.set(false);
        this.nom.set('');
        this.toasts.succes('Fonction créée');
        this.charger();
      },
      error: (e) => this.erreurModale.set(messageErreur(e)),
    });
  }
}
