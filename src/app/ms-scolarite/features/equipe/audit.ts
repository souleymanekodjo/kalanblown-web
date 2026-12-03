import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ColonneTable, DataTable } from '@shared/ui/data-table';
import { formaterDate } from '@shared/utils/format';
import { EquipeApi } from '../../data-access/api/equipe-api';
import { EntreeAuditDto } from '../../util-modeles/dto';

/** Journal d'audit : connexions, droits, paiements, validations (SFD § 6). */
@Component({
  selector: 'kb-equipe-audit',
  imports: [DataTable],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<kb-data-table [lignes]="liste()" [colonnes]="colonnes" [cle]="cle" legende="Journal d'audit" placeholder="Membre, action, objet" [texteRecherche]="texte" exportNom="journal-audit" etatCle="audit" videTitre="Aucune entrée" />`,
})
export class EquipeAudit {
  readonly liste = signal<EntreeAuditDto[]>([]);
  readonly cle = (e: EntreeAuditDto) => e.id;
  readonly texte = (e: EntreeAuditDto) => `${e.membre} ${e.action} ${e.objet} ${e.ancien ?? ''} ${e.nouveau ?? ''}`;
  readonly colonnes: ColonneTable<EntreeAuditDto>[] = [
    { cle: 'date', titre: 'Date', tri: (e) => e.dateHeure, texte: (e) => `${formaterDate(e.dateHeure)} ${e.dateHeure.slice(11, 16)}` },
    { cle: 'membre', titre: 'Membre', tri: (e) => e.membre, texte: (e) => e.membre },
    { cle: 'action', titre: 'Action', tri: (e) => e.action, texte: (e) => e.action },
    { cle: 'objet', titre: 'Objet', texte: (e) => e.objet },
    { cle: 'avant', titre: 'Avant', texte: (e) => e.ancien ?? '' },
    { cle: 'apres', titre: 'Après', texte: (e) => e.nouveau ?? '' },
  ];
  constructor() {
    inject(EquipeApi).audit().subscribe((l) => this.liste.set(l));
  }
}
