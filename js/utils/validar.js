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
