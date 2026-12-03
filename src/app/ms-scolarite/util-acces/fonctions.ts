import { DOMAINES, DroitsDomaines, Fonction, Permission } from '../util-modeles/acces';

function droits(v: string): DroitsDomaines {
  // Ordre du SFD § 4.2 : Élèves / Présences / Pédagogie / Bulletins / Finances / Équipe
  const [eleves, presences, pedagogie, bulletins, finances, equipe] = v.split(' ').map((c) => (c === 'G' ? 'gerer' : c === 'C' ? 'consulter' : 'aucun')) as ('gerer' | 'consulter' | 'aucun')[];
  const base = Object.fromEntries(DOMAINES.map((d) => [d.code, 'aucun'])) as DroitsDomaines;
  return {
    ...base,
    eleves,
    admissions: eleves,
    presences,
    pedagogie,
    bulletins,
    finances,
    equipe,
    incidents: presences === 'aucun' ? 'aucun' : presences,
    communication: eleves === 'gerer' ? 'gerer' : eleves === 'consulter' ? 'consulter' : 'aucun',
    parametres: equipe,
    rapports: finances !== 'aucun' || pedagogie !== 'aucun' || eleves !== 'aucun' ? 'consulter' : 'aucun',
  };
}

const TOUTES: Permission[] = [
  'eleves.exporter',
  'eleves.archiver',
  'admissions.decider',
  'presences.modifier_valide',
  'pedagogie.modifier_verrouillee',
  'bulletins.valider',
  'bulletins.publier',
  'finances.annuler',
  'finances.remise',
  'finances.cloturer_caisse',
  'finances.caisse_partagee',
  'communication.annonce_cycle',
  'equipe.fonctions',
];

/** Fonctions prédéfinies et droits par défaut (SFD § 4.2). */
export const FONCTIONS_PAR_DEFAUT: Fonction[] = [
  { id: 'fn-direction', libelle: 'Direction', type: 'globale', droits: { ...droits('G G G G G G'), rapports: 'gerer', communication: 'gerer', incidents: 'gerer', admissions: 'gerer', parametres: 'gerer' }, permissions: TOUTES, systeme: true },
  { id: 'fn-comptabilite', libelle: 'Comptabilité et caisse', type: 'globale', droits: { ...droits('C A A A G A'), rapports: 'consulter' }, permissions: ['finances.annuler', 'finances.remise', 'finances.cloturer_caisse', 'finances.caisse_partagee'], systeme: true },
  { id: 'fn-secretariat', libelle: 'Secrétariat', type: 'globale', droits: { ...droits('G C A C C A'), admissions: 'gerer', communication: 'gerer', incidents: 'consulter' }, permissions: ['eleves.exporter', 'admissions.decider'], systeme: true },
  { id: 'fn-directeur-cycle', libelle: 'Directeur de cycle', type: 'cycle', droits: { ...droits('G G G G C C'), admissions: 'gerer', communication: 'gerer', incidents: 'gerer', parametres: 'consulter', rapports: 'consulter' }, permissions: ['eleves.exporter', 'presences.modifier_valide', 'pedagogie.modifier_verrouillee', 'bulletins.valider', 'bulletins.publier', 'communication.annonce_cycle'], systeme: true },
  { id: 'fn-resp-pedagogique', libelle: 'Responsable pédagogique', type: 'cycle', droits: { ...droits('C G G C A A'), incidents: 'gerer', communication: 'consulter' }, permissions: ['presences.modifier_valide'], systeme: true },
  { id: 'fn-censeur', libelle: 'Censeur', type: 'cycle', droits: { ...droits('C G G C A A'), incidents: 'gerer', communication: 'consulter' }, permissions: ['presences.modifier_valide'], systeme: true },
  { id: 'fn-enseignant', libelle: 'Enseignant', type: 'cycle', droits: { ...droits('C G G A A A'), communication: 'gerer', incidents: 'gerer' }, permissions: [], systeme: true },
  { id: 'fn-educatrice', libelle: 'Éducatrice', type: 'cycle', droits: { ...droits('C G G A A A'), communication: 'gerer', incidents: 'gerer' }, permissions: [], systeme: true },
  { id: 'fn-surveillant', libelle: 'Surveillant', type: 'cycle', droits: { ...droits('C G A A A A'), incidents: 'gerer', communication: 'aucun', rapports: 'aucun' }, permissions: [], systeme: true },
];
