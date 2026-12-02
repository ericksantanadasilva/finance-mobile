// Datas sem horário ("YYYY-MM-DD"), como a API recebe e devolve.

// Fuso fixo, o mesmo do servidor e do web: o "hoje" não depende do aparelho
const saoPauloDate = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** "YYYY-MM-DD" de hoje em America/Sao_Paulo. */
export function todayISO(now = new Date()) {
  const parts = saoPauloDate.formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

/**
 * "YYYY-MM-DD" → Date local ao meio-dia, para o seletor nativo (que trabalha
 * no dia do calendário local). Meio-dia: nenhuma mudança de fuso troca o dia.
 */
export function dateOnlyToLocal(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

/** Date do seletor nativo → "YYYY-MM-DD" do dia local escolhido. */
export function localToDateOnly(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** "YYYY-MM" somado de `offset` meses (negativo = antes). */
export function addMonths(month: string, offset: number) {
  const [year, m] = month.split('-').map(Number);
  return new Date(Date.UTC(year, m - 1 + offset, 1)).toISOString().slice(0, 7);
}

// Calendário. Nomes fixos em vez do Intl: o Hermes pode abreviar diferente
// conforme o aparelho ("nov." ou "nov"), e o cabeçalho precisa caber em 360px.
// As contas usam Date.UTC nas duas pontas, então o fuso do aparelho nunca
// entra: new Date("YYYY-MM-DD") é meia-noite UTC e, lido no horário local do
// Brasil, vira o dia anterior.

const WEEKDAYS_SHORT = ['dom.', 'seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.'];
const WEEKDAYS_LONG = [
  'domingo',
  'segunda-feira',
  'terça-feira',
  'quarta-feira',
  'quinta-feira',
  'sexta-feira',
  'sábado',
];
// "maio" não se abrevia
const MONTHS_SHORT = [
  'jan.',
  'fev.',
  'mar.',
  'abr.',
  'maio',
  'jun.',
  'jul.',
  'ago.',
  'set.',
  'out.',
  'nov.',
  'dez.',
];
const MONTHS_LONG = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

/** Letras dos dias da semana, de domingo a sábado (cabeçalho da grade). */
export const WEEKDAY_INITIALS = ['d', 's', 't', 'q', 'q', 's', 's'] as const;

/** "YYYY-MM-DD" → ano, mês (1 a 12), dia e dia da semana (0 = domingo). */
function dateParts(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return { year, month, day, weekday };
}

/** Cabeçalho do calendário: "2026-11-22" → "dom., 22 de nov. de 2026". */
export function formatCalendarHeader(value: string) {
  const { year, month, day, weekday } = dateParts(value);
  return `${WEEKDAYS_SHORT[weekday]}, ${day} de ${MONTHS_SHORT[month - 1]} de ${year}`;
}

/** Para o leitor de tela: "2026-11-22" → "domingo, 22 de novembro de 2026". */
export function formatSpokenDate(value: string) {
  const { year, month, day, weekday } = dateParts(value);
  return `${WEEKDAYS_LONG[weekday]}, ${day} de ${MONTHS_LONG[month - 1]} de ${year}`;
}

/** Título do mês: "2026-11" → "novembro de 2026". */
export function formatMonthYear(month: string) {
  const [year, m] = month.split('-').map(Number);
  return `${MONTHS_LONG[m - 1]} de ${year}`;
}

/**
 * Semanas do mês ("YYYY-MM"), de domingo a sábado: cada posição é o dia
 * "YYYY-MM-DD" ou null (dia de outro mês, deixado em branco).
 */
export function monthGrid(month: string): (string | null)[][] {
  const [year, m] = month.split('-').map(Number);
  const firstWeekday = new Date(Date.UTC(year, m - 1, 1)).getUTCDay();
  // Dia 0 do mês seguinte = último dia deste mês
  const daysInMonth = new Date(Date.UTC(year, m, 0)).getUTCDate();

  const cells: (string | null)[] = Array.from(
    { length: firstWeekday },
    () => null,
  );
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push(`${month}-${String(day).padStart(2, '0')}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);

  return Array.from({ length: cells.length / 7 }, (_, i) =>
    cells.slice(i * 7, i * 7 + 7),
  );
}
