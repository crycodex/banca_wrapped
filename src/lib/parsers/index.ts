import type { ParseResult, PdfPage } from '../types';
import { isPichincha, parsePichincha } from './pichincha';

interface BankParser {
  name: string;
  detect: (pages: PdfPage[]) => boolean;
  parse: (pages: PdfPage[]) => ParseResult;
}

/** Add more banks here. */
export const PARSERS: BankParser[] = [{ name: 'Banco Pichincha', detect: isPichincha, parse: parsePichincha }];

export class UnsupportedBankError extends Error {}

export function parseStatement(pages: PdfPage[]): ParseResult {
  const parser = PARSERS.find((p) => p.detect(pages));
  if (!parser) throw new UnsupportedBankError('Este PDF no parece un reporte de movimientos de un banco soportado.');
  const result = parser.parse(pages);
  if (!result.transactions.length) throw new UnsupportedBankError('No encontramos movimientos en el PDF.');
  return result;
}
