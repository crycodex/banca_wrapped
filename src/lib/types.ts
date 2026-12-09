export interface PdfTextItem {
  str: string;
  x: number;
  y: number;
}

export type PdfPage = PdfTextItem[];

export type TxType = 'debit' | 'credit';

export interface Transaction {
  /** ISO local date-time, e.g. 2026-12-07T18:26 */
  iso: string;
  date: Date;
  concept: string;
  doc: string;
  type: TxType;
  account: string;
  /** Signed amount: negative for debits */
  amount: number;
  balance: number;
}

export interface ParseResult {
  bank: string;
  holder: string;
  account: string;
  transactions: Transaction[];
  /** Rows whose balance does not chain with the previous one */
  warnings: number;
}

export type Category =
  | 'super'
  | 'comida'
  | 'ocio'
  | 'transporte'
  | 'suscripciones'
  | 'impuestos'
  | 'transferencias'
  | 'propias'
  | 'ingresos'
  | 'retiros'
  | 'comisiones'
  | 'pagos'
  | 'ahorro'
  | 'otros';

export interface CategorizedTx extends Transaction {
  category: Category;
  /** Merchant or person name, cleaned */
  who: string;
}
