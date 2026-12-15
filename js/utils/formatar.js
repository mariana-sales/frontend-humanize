// Formatos usados no painel: data/hora em horário de Brasília e status da solicitação.
// (A etapa 11 acrescenta o telefone.)

const FUSO = 'America/Sao_Paulo';

// Partes da data no fuso de Brasília (o back grava em UTC).
const PARTES = new Intl.DateTimeFormat('pt-BR', {
  timeZone: FUSO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function partes(data) {
  const resultado = {};
  for (const { type, value } of PARTES.formatToParts(data)) resultado[type] = value;
  return resultado;
}

/** Dia (aaaa-mm-dd) em Brasília, para comparar "hoje" e "ontem". */
function dia(data) {
  const { year, month, day } = partes(data);
  return `${year}-${month}-${day}`;
}

/**
 * Data de recebimento curta (decisão da etapa 10):
 * "Hoje, 10:15" · "Ontem, 16:40" · "12/12, 11:20" · outro ano: "12/12/2025, 11:20".
 * @param {Date|null} data
 * @param {Date} [agora]
 * @returns {string}
 */
export function formatarRecebida(data, agora = new Date()) {
  if (!data) return '—';
  const p = partes(data);
  const hora = `${p.hour}:${p.minute}`;

  if (dia(data) === dia(agora)) return `Hoje, ${hora}`;
  const ontem = new Date(agora.getTime() - 24 * 60 * 60 * 1000);
  if (dia(data) === dia(ontem)) return `Ontem, ${hora}`;
  if (p.year === partes(agora).year) return `${p.day}/${p.month}, ${hora}`;
  return `${p.day}/${p.month}/${p.year}, ${hora}`;
}

/**
 * Data e hora completas, para o leitor de tela e a dica ao passar o mouse:
 * "12/12/2026, 11:20".
 * @param {Date|null} data
 * @returns {string}
 */
export function formatarDataHora(data) {
  if (!data) return '';
  const p = partes(data);
  return `${p.day}/${p.month}/${p.year}, ${p.hour}:${p.minute}`;
}

/**
 * Data no formato da máquina (<time datetime>), já que a tela mostra "Hoje"/"Ontem".
 * @param {Date|null} data
 * @returns {string}
 */
export function dataIso(data) {
  return data ? data.toISOString() : '';
}

// ---------------------------------------------------------------------------
// Status da solicitação
// aguardando_cliente aparece como "Em atendimento" (decisão de 14/12/2026).
// Status desconhecido: nome escrito, selo só com contorno.
// ---------------------------------------------------------------------------

const STATUS = {
  nova: { texto: 'Nova', classe: 'selo-nova', grupo: 'novas' },
  em_atendimento: { texto: 'Em atendimento', classe: 'selo-atendimento', grupo: 'atendimento' },
  aguardando_cliente: { texto: 'Em atendimento', classe: 'selo-atendimento', grupo: 'atendimento' },
  concluida: { texto: 'Concluída', classe: 'selo-concluida', grupo: 'concluidas' },
  cancelada: { texto: 'Cancelada', classe: 'selo-cancelada', grupo: 'canceladas' },
};

/**
 * Opções de status que o funcionário pode escolher (lista e detalhe).
 * aguardando_cliente não aparece como opção: é mostrado como "Em atendimento".
 */
export const OPCOES_STATUS = [
  { valor: 'nova', texto: 'Nova' },
  { valor: 'em_atendimento', texto: 'Em atendimento' },
  { valor: 'concluida', texto: 'Concluída' },
  { valor: 'cancelada', texto: 'Cancelada' },
];

/**
 * @param {string} status como vem do back
 * @returns {{ texto: string, classe: string, grupo: string|null }}
 *          grupo = filtro da lista em que o status entra (null = só em "Todas")
 */
export function descreverStatus(status) {
  if (STATUS[status]) return STATUS[status];
  const texto = String(status || 'Sem status').replace(/_/g, ' ');
  return { texto: texto.charAt(0).toUpperCase() + texto.slice(1), classe: '', grupo: null };
}
