/**
 * Maskowanie danych osobowych przed przekazaniem tekstu modelowi (RODO).
 * Wykrywa to, co ma stały format: e-maile, telefony, PESEL i numery indeksu.
 * Imion i nazwisk nie da się tak rozpoznać, dlatego formularze dodatkowo o nie ostrzegają.
 */
const MASK = "[dane osobowe pominięte]";

const PATTERNS: RegExp[] = [
  /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, // e-mail
  /(?<!\d)\d{11}(?!\d)/g, // PESEL
  /(?<!\d)(?:\+?48[\s-]?)?\d{3}[\s-]\d{3}[\s-]\d{3}(?!\d)/g, // telefon z odstępami
  /(?<!\d)(?:\+48)?\d{9}(?!\d)/g, // telefon bez odstępów
  /(?<=(?:indeks\w*|album\w*)\D{0,12})\d{6}(?!\d)/gi, // numer indeksu po słowie „indeks”
];

export const redactPersonalData = (text: string) =>
  PATTERNS.reduce((result, pattern) => result.replace(pattern, MASK), text);

export const containsPersonalData = (text: string) => redactPersonalData(text) !== text;
