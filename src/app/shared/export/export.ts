/** Export CSV (séparateur « ; », BOM UTF-8 pour Excel) et Excel (SpreadsheetML 2003, .xls) sans dépendance. */
export interface ColonneExport {
  libelle: string;
}

function telecharger(contenu: string, nomFichier: string, type: string): void {
  const blob = new Blob([contenu], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nomFichier;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function echapperCsv(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function exporterCsv(nomFichier: string, entetes: string[], lignes: unknown[][]): void {
  const contenu = [entetes, ...lignes].map((l) => l.map(echapperCsv).join(';')).join('\r\n');
  telecharger('﻿' + contenu, nomFichier.endsWith('.csv') ? nomFichier : `${nomFichier}.csv`, 'text/csv;charset=utf-8');
}

function echapperXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function exporterExcel(nomFichier: string, entetes: string[], lignes: unknown[][], feuille = 'Export'): void {
  const cellule = (v: unknown) => {
    if (typeof v === 'number' && Number.isFinite(v)) return `<Cell><Data ss:Type="Number">${v}</Data></Cell>`;
    return `<Cell><Data ss:Type="String">${echapperXml(v === null || v === undefined ? '' : String(v))}</Data></Cell>`;
  };
  const xml =
    '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
    '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
    '<Styles><Style ss:ID="h"><Font ss:Bold="1"/></Style></Styles>' +
    `<Worksheet ss:Name="${echapperXml(feuille.slice(0, 31))}"><Table>` +
    `<Row ss:StyleID="h">${entetes.map(cellule).join('')}</Row>` +
    lignes.map((l) => `<Row>${l.map(cellule).join('')}</Row>`).join('') +
    '</Table></Worksheet></Workbook>';
  telecharger(xml, nomFichier.endsWith('.xls') ? nomFichier : `${nomFichier}.xls`, 'application/vnd.ms-excel');
}

export function telechargerJson(nomFichier: string, donnees: unknown): void {
  telecharger(JSON.stringify(donnees, null, 2), nomFichier, 'application/json');
}

/** Imprime la page, ou seulement la zone marquée `.zone-impression` (reçu, attestation, bulletin). */
export function imprimer(zoneSeule = false): void {
  if (!zoneSeule) return window.print();
  document.body.classList.add('impression-seule');
  const retirer = () => {
    document.body.classList.remove('impression-seule');
    window.removeEventListener('afterprint', retirer);
  };
  window.addEventListener('afterprint', retirer);
  window.print();
}
