// Validação dos formulários no front. Espelha as regras do back (contexto/tecnico.md);
// o back continua sendo quem valida de verdade.
// Criado na etapa 9 (login do painel); a etapa 7 (Humanize) acrescenta nome, telefone e aceite.

// E-mail no formato nome@dominio.algo (sem espaços).
const FORMATO_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * @param {string} valor
 * @returns {boolean}
 */
export function emailValido(valor) {
  return FORMATO_EMAIL.test(String(valor).trim());
}

/**
 * Só os números de um telefone, sem o +55 do país.
 * "(31) 99999-0000" → "31999990000"
 * @param {string} valor
 * @returns {string}
 */
export function numerosDoTelefone(valor) {
  let numeros = String(valor ?? '').replace(/\D/g, '');
  if ((numeros.length === 12 || numeros.length === 13) && numeros.startsWith('55')) numeros = numeros.slice(2);
  return numeros;
}

/**
 * Telefone com DDD: 10 números (fixo) ou 11 (celular), DDD sem zero na frente.
 * O back pede de 10 a 20 caracteres; o front pede o formato brasileiro para a equipe conseguir ligar.
 * @param {string} valor
 * @returns {boolean}
 */
export function telefoneValido(valor) {
  return /^[1-9][1-9]\d{8,9}$/.test(numerosDoTelefone(valor));
}

/**
 * Só os números de um CPF. "123.456.789-09" → "12345678909"
 * @param {string} valor
 * @returns {string}
 */
export function numerosDoCpf(valor) {
  return String(valor ?? '').replace(/\D/g, '');
}

/**
 * CPF com 11 números e os dois dígitos verificadores certos (P12 da revisão, 15/12/2026).
 * Recusa números com todos os dígitos iguais (111.111.111-11), que passam na conta mas não existem.
 * @param {string} valor
 * @returns {boolean}
 */
export function cpfValido(valor) {
  const numeros = numerosDoCpf(valor);
  if (!/^\d{11}$/.test(numeros) || /^(\d)\1{10}$/.test(numeros)) return false;
  const digito = (quantos) => {
    let soma = 0;
    for (let i = 0; i < quantos; i += 1) soma += Number(numeros[i]) * (quantos + 1 - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return digito(9) === Number(numeros[9]) && digito(10) === Number(numeros[10]);
}

/**
 * Nome de 2 a 120 caracteres (regra do back).
 * @param {string} valor
 * @returns {'vazio'|'curto'|'longo'|null} o problema, ou null se estiver certo
 */
export function problemaNoNome(valor) {
  const nome = String(valor ?? '').trim();
  if (!nome) return 'vazio';
  if (nome.length < 2) return 'curto';
  if (nome.length > 120) return 'longo';
  return null;
}

/**
 * Marca um campo com erro: borda vermelha, mensagem embaixo, ligada ao campo para o leitor de tela.
 * O campo precisa de um <p class="campo-erro" id="<id-do-campo>-erro" hidden></p> logo depois.
 * @param {HTMLInputElement} campo
 * @param {string} mensagem
 */
export function marcarErro(campo, mensagem) {
  const erro = document.getElementById(`${campo.id}-erro`);
  campo.setAttribute('aria-invalid', 'true');
  if (!erro) return;
  erro.textContent = mensagem;
  erro.hidden = false;
  const ligados = new Set((campo.getAttribute('aria-describedby') || '').split(' ').filter(Boolean));
  ligados.add(erro.id);
  campo.setAttribute('aria-describedby', [...ligados].join(' '));
}

/**
 * Tira o erro de um campo.
 * @param {HTMLInputElement} campo
 */
export function limparErro(campo) {
  const erro = document.getElementById(`${campo.id}-erro`);
  campo.removeAttribute('aria-invalid');
  if (!erro) return;
  erro.textContent = '';
  erro.hidden = true;
  const ligados = (campo.getAttribute('aria-describedby') || '').split(' ').filter((id) => id && id !== erro.id);
  if (ligados.length) campo.setAttribute('aria-describedby', ligados.join(' '));
  else campo.removeAttribute('aria-describedby');
}
