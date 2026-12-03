import {
  affecterPaiement,
  appreciationAuto,
  arrondir,
  classer,
  decisionAnnuelle,
  estImpaye,
  libelleRang,
  mentionProposee,
  moyenneAnnuelle,
  moyenneDeClasse,
  moyenneGenerale,
  moyenneMatiere,
  remiseFratrie,
  resteAPayerLigne,
  statsClasse,
  statutLigne,
  statutRemplissage,
  tauxPresence,
} from './calculs';

const NOTATION = {
  mentions: { felicitations: 16, tableauHonneur: 14, encouragements: 12, avertissement: 8 },
  appreciations: { tresBien: 16, bien: 14, assezBien: 12, passable: 10 },
};

describe('arrondi (§ 8.3)', () => {
  it('arrondit au demi supérieur', () => {
    expect(arrondir(14.125)).toBe(14.13);
    expect(arrondir(1.005)).toBe(1.01);
    expect(arrondir(14.1199)).toBe(14.12);
    expect(arrondir(9.995)).toBe(10);
  });
  it('gère les décimales paramétrables', () => {
    expect(arrondir(14.125, 1)).toBe(14.1);
    expect(arrondir(14.55, 0)).toBe(15);
  });
});

describe('moyenne de classe et moyenne de matière (§ 8.1)', () => {
  it('MC pondérée par les coefficients internes', () => {
    expect(moyenneDeClasse([{ valeur: 10, coefficient: 1 }, { valeur: 16, coefficient: 2 }])).toBeCloseTo(14, 5);
  });
  it('ramène les notes au barème sur 20', () => {
    expect(moyenneDeClasse([{ valeur: 5, bareme: 10 }, { valeur: 15 }])).toBeCloseTo(12.5, 5);
  });
  it('ignore les notes non saisies et les absents', () => {
    expect(moyenneDeClasse([{ valeur: null }, { valeur: 12, absent: true }, { valeur: 14 }])).toBe(14);
    expect(moyenneDeClasse([])).toBeNull();
  });
  it('formule A : (MC + 2 CP) / 3', () => {
    expect(moyenneMatiere({ mc: 14, cp: 15 }, 'A')).toEqual({ etat: 'ok', moyenne: 44 / 3 });
  });
  it('formule B : (MC + CP) / 2', () => {
    expect(moyenneMatiere({ mc: 14, cp: 16 }, 'B')).toEqual({ etat: 'ok', moyenne: 15 });
  });
  it('formule C : CP seule', () => {
    expect(moyenneMatiere({ mc: 14, cp: 16 }, 'C')).toEqual({ etat: 'ok', moyenne: 16 });
  });
  it("composition absente : bloqué, sauf exception de la direction (moyenne = MC)", () => {
    expect(moyenneMatiere({ mc: 12, cp: null, cpAbsent: true }, 'A')).toEqual({ etat: 'bloque', raison: 'composition_absente' });
    expect(moyenneMatiere({ mc: 12, cp: null }, 'A')).toEqual({ etat: 'bloque', raison: 'composition_non_saisie' });
    expect(moyenneMatiere({ mc: 12, cp: null, exception: true }, 'A')).toEqual({ etat: 'ok', moyenne: 12 });
  });
  it('aucun devoir : moyenne = CP', () => {
    expect(moyenneMatiere({ mc: null, cp: 13 }, 'A')).toEqual({ etat: 'ok', moyenne: 13 });
  });
  it('rien de saisi : vide', () => {
    expect(moyenneMatiere({ mc: null, cp: null })).toEqual({ etat: 'vide' });
  });
  it("matière sans composition : moyenne = MC", () => {
    expect(moyenneMatiere({ mc: 11, cp: null, sansComposition: true })).toEqual({ etat: 'ok', moyenne: 11 });
  });
});

describe('cas de contrôle du SFD § 8.2 : Aïcha Traoré, 2e année B, T1', () => {
  // [coefficient, devoirs, composition] — 2e année : Lecture 3, Expression écrite 2, Calcul 3, Bamanankan 2, Sciences 1, ECM 1, Dessin 1, EPS 1
  const matieres: [string, number, number[], number][] = [
    ['lecture', 3, [13, 13.5], 16.5],
    ['expression', 2, [11.5, 12], 15.5],
    ['calcul', 3, [15.5, 16], 10.5],
    ['bamanankan', 2, [18, 19], 12],
    ['sciences', 1, [11.5, 12], 11],
    ['ecm', 1, [13, 14], 14],
    ['dessin', 1, [16, 17], 18],
    ['eps', 1, [18.5, 19], 13.5],
  ];
  const lignes = matieres.map(([matiereId, coefficient, devoirs, cp]) => {
    const r = moyenneMatiere({ mc: moyenneDeClasse(devoirs.map((valeur) => ({ valeur }))), cp }, 'A');
    return { matiereId, coefficient, moyenne: r.etat === 'ok' ? r.moyenne : null };
  });
  const mg = moyenneGenerale(lignes);

  it('total des coefficients = 14', () => expect(mg.totalCoefficients).toBe(14));
  it('total des points = 197,68', () => expect(mg.totalPoints).toBe(197.68));
  it('moyenne = 14,12', () => expect(mg.moyenne).toBe(14.12));
  it('mention : Tableau d\'honneur (≥ 14)', () => expect(mentionProposee(mg.moyenne, NOTATION)).toBe('tableau_honneur'));
  it('appréciation : Bien', () => expect(appreciationAuto(mg.moyenne, NOTATION)).toBe('Bien'));
});

describe('moyenne générale', () => {
  it('ignore les matières non évaluées', () => {
    const mg = moyenneGenerale([
      { matiereId: 'a', coefficient: 4, moyenne: 12 },
      { matiereId: 'b', coefficient: 2, moyenne: null },
    ]);
    expect(mg).toEqual({ totalCoefficients: 4, totalPoints: 48, moyenne: 12 });
  });
  it('aucune matière : moyenne nulle', () => {
    expect(moyenneGenerale([]).moyenne).toBeNull();
  });
});

describe('rang avec ex æquo (§ 8.4)', () => {
  it('6e ex, 6e ex, 8e', () => {
    const entrees = [
      { id: 'a', moyenne: 18 },
      { id: 'b', moyenne: 17 },
      { id: 'c', moyenne: 16 },
      { id: 'd', moyenne: 15 },
      { id: 'e', moyenne: 14.5 },
      { id: 'f', moyenne: 14 },
      { id: 'g', moyenne: 14.004 },
      { id: 'h', moyenne: 13 },
    ];
    const { rangs, effectif } = classer(entrees);
    expect(effectif).toBe(8);
    expect(libelleRang(rangs.get('a'))).toBe('1er');
    expect(libelleRang(rangs.get('f'))).toBe('6e ex');
    expect(libelleRang(rangs.get('g'))).toBe('6e ex');
    expect(libelleRang(rangs.get('h'))).toBe('8e');
  });
  it('le rang se calcule sur la valeur arrondie affichée', () => {
    const { rangs } = classer([
      { id: 'x', moyenne: 12.004 },
      { id: 'y', moyenne: 11.996 },
    ]);
    expect(rangs.get('x')?.exAequo).toBe(true);
  });
  it('les élèves sans moyenne ne sont pas classés', () => {
    const { rangs, effectif } = classer([
      { id: 'a', moyenne: 10 },
      { id: 'b', moyenne: null },
    ]);
    expect(effectif).toBe(1);
    expect(rangs.has('b')).toBe(false);
  });
});

describe('mentions et appréciations', () => {
  it('seuils par défaut', () => {
    expect(mentionProposee(16, NOTATION)).toBe('felicitations');
    expect(mentionProposee(15.99, NOTATION)).toBe('tableau_honneur');
    expect(mentionProposee(12, NOTATION)).toBe('encouragements');
    expect(mentionProposee(11, NOTATION)).toBe('aucune');
    expect(mentionProposee(7.99, NOTATION)).toBe('avertissement');
    expect(mentionProposee(null, NOTATION)).toBe('aucune');
  });
  it('appréciations automatiques (RG-NOT-03)', () => {
    expect([17, 14, 12, 10, 9.99].map((m) => appreciationAuto(m, NOTATION))).toEqual(['Très bien', 'Bien', 'Assez bien', 'Passable', 'Insuffisant']);
  });
});

describe('moyenne annuelle et décision (§ 8.5)', () => {
  it('simple', () => expect(moyenneAnnuelle([12, 14, 16], 'simple')).toBe(14));
  it('pondérée T3 × 2', () => expect(moyenneAnnuelle([12, 14, 16], 'ponderee', 2)).toBe(14.5));
  it('trimestres manquants ignorés', () => expect(moyenneAnnuelle([12, null, null], 'simple')).toBe(12));
  it('décision : passe si ≥ 10', () => {
    expect(decisionAnnuelle(10)).toBe('passe');
    expect(decisionAnnuelle(9.99)).toBe('redouble');
    expect(decisionAnnuelle(9.996)).toBe('passe'); // arrondi à 10,00
    expect(decisionAnnuelle(null)).toBeNull();
  });
});

describe('statistiques de classe (EF-NOT-04)', () => {
  it('moyenne, taux ≥ 10, plus forte et plus faible', () => {
    const s = statsClasse([8, 10, 12, 14, null]);
    expect(s.effectif).toBe(4);
    expect(s.moyenne).toBe(11);
    expect(s.tauxReussite).toBe(75);
    expect(s.max).toBe(14);
    expect(s.min).toBe(8);
  });
});

describe('présence (RG-PRE-01)', () => {
  it('taux = (présents + retards) / appels', () => {
    expect(tauxPresence(20, 2)).toBe(90);
    expect(tauxPresence(0, 0)).toBeNull();
  });
});

describe('finances (§ 8.7, RG-FIN-04, RG-FIN-05)', () => {
  const ligne = { montant: 125_000, remise: 12_500, paye: 50_000, echeance: '2026-11-10' };
  it('reste à payer = montant - remise - payé', () => expect(resteAPayerLigne(ligne)).toBe(62_500));
  it('impayé si échéance dépassée de plus de 15 jours', () => {
    expect(estImpaye(ligne, '2026-11-25')).toBe(false); // 15 jours : pas encore
    expect(estImpaye(ligne, '2026-11-26')).toBe(true);
    expect(estImpaye({ ...ligne, paye: 112_500 }, '2026-12-30')).toBe(false);
  });
  it('statuts de ligne', () => {
    expect(statutLigne({ ...ligne, paye: 112_500 }, '2026-11-24')).toBe('paye');
    expect(statutLigne({ ...ligne, paye: 0 }, '2026-11-24')).toBe('en_retard');
    expect(statutLigne({ ...ligne, echeance: '2026-12-10', paye: 10_000 }, '2026-11-24')).toBe('partiel');
    expect(statutLigne({ ...ligne, echeance: '2026-12-10', paye: 0 }, '2026-11-24')).toBe('a_payer');
    expect(statutLigne({ ...ligne, echeance: '2027-03-10', paye: 0 }, '2026-11-24')).toBe('a_venir');
  });
  it('remise fratrie à partir du 2e enfant', () => {
    expect(remiseFratrie(125_000, 1, 10)).toBe(0);
    expect(remiseFratrie(125_000, 2, 10)).toBe(12_500);
  });
  it('affectation au plus ancien frais dû', () => {
    const res = affecterPaiement(100_000, [
      { id: 'b', echeance: '2026-12-10', reste: 125_000 },
      { id: 'a', echeance: '2026-10-10', reste: 60_000 },
    ]);
    expect(res.affectations).toEqual([
      { ligneId: 'a', montant: 60_000 },
      { ligneId: 'b', montant: 40_000 },
    ]);
    expect(res.nonAffecte).toBe(0);
  });
});

describe('remplissage des classes (RG-CLA-01)', () => {
  it('seuils', () => {
    expect(statutRemplissage(30, 40)).toBe('ouverte');
    expect(statutRemplissage(36, 40)).toBe('presque_complete');
    expect(statutRemplissage(40, 40)).toBe('complete');
    expect(statutRemplissage(41, 40)).toBe('depassee');
  });
});
