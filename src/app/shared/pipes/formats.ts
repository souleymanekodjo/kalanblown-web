import { Pipe, PipeTransform } from '@angular/core';
import {
  formaterDate,
  formaterDateCourte,
  formaterDateHeure,
  formaterDateLongue,
  formaterHeure,
  formaterMontant,
  formaterNombre,
  formaterPourcentage,
  formaterTelephone,
} from '../utils/format';

@Pipe({ name: 'montant' })
export class MontantPipe implements PipeTransform {
  transform(v: number | null | undefined, devise = true): string {
    return formaterMontant(v, devise);
  }
}

@Pipe({ name: 'telephone' })
export class TelephonePipe implements PipeTransform {
  transform(v: string | null | undefined): string {
    return formaterTelephone(v);
  }
}

@Pipe({ name: 'dateFr' })
export class DateFrPipe implements PipeTransform {
  transform(v: string | Date | null | undefined, format: 'court' | 'long' | 'jour' | 'heure' | 'complet' = 'court'): string {
    if (!v) return '—';
    switch (format) {
      case 'long':
        return formaterDateLongue(v);
      case 'jour':
        return formaterDateCourte(v);
      case 'heure':
        return formaterHeure(v);
      case 'complet':
        return formaterDateHeure(v);
      default:
        return formaterDate(v);
    }
  }
}

@Pipe({ name: 'nombre' })
export class NombrePipe implements PipeTransform {
  transform(v: number | null | undefined, decimales = 2): string {
    return formaterNombre(v, decimales);
  }
}

@Pipe({ name: 'pourcent' })
export class PourcentPipe implements PipeTransform {
  transform(v: number | null | undefined, decimales = 0): string {
    return formaterPourcentage(v, decimales);
  }
}

export const PIPES_FORMATS = [MontantPipe, TelephonePipe, DateFrPipe, NombrePipe, PourcentPipe] as const;
