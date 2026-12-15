// Validação dos formulários no front. Espelha as regras do back;
// o back continua sendo quem valida de verdade.
// Usada no login do painel (e-mail e senha) e no Humanize (nome e telefone).

// DDDs que existem no Brasil.
const DDDS = new Set(
  ('11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 51 53 54 55 '
    + '61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99').split(' '),
);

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
 * Telefone com DDD que existe: fixo com 8 números (começa com 2 a 5) ou celular com 9 (começa com 9).
 * Mesma regra do back (whatsapp_service.py).
 * @param {string} valor
 * @returns {boolean}
 */
export function telefoneValido(valor) {
  const numeros = numerosDoTelefone(valor);
  return DDDS.has(numeros.slice(0, 2)) && /^\d{2}(9\d{8}|[2-5]\d{7})$/.test(numeros);
}

/**
 * Separa o telefone do resto da mensagem: "Maria, 31 98888-0000" → { telefone: '31 98888-0000', resto: 'Maria' }.
 * @param {string} texto
 * @returns {{ telefone: string, resto: string }} telefone vazio se não houver 8 números ou mais
 */
export function separarTelefone(texto) {
  const achado = String(texto).match(/\+?\(?\d[\d\s().-]{6,}\d/);
  if (!achado) return { telefone: '', resto: String(texto) };
  const resto = String(texto).replace(achado[0], ' ').replace(/\b(e )?(o )?(meu )?(telefone|whatsapp|celular|n[uú]mero)( é(?=\s|$))?:?/gi, ' ');
  return { telefone: achado[0], resto };
}

/**
 * Lê o nome numa resposta de chat: "Oi, meu nome é Maria Silva." → "Maria Silva".
 * @param {string} texto
 * @returns {string|null} null se não parecer um nome (só cumprimento, com números, pergunta ou frase longa)
 */
export function lerNome(texto) {
  const nome = String(texto)
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(oi|ol[áa]|bom dia|boa tarde|boa noite)(?=$|[\s,!.])[\s,!.]*/i, '')
    .replace(/^((o )?meu nome (é|e)|(eu )?me chamo|pode me chamar de|aqui (é|e)( [oa])?|(eu )?sou( [oa])?)\s+/i, '')
    .replace(/^[\s,.;:!-]+|[\s,.;:!-]+$/g, '');
  const pareceNome = /^\p{L}[\p{L}\d\s.'’&-]*$/u.test(nome) && nome.split(' ').length <= 7;
  const pareceFrase = /\b(preciso|quero|queria|gostaria|quanto|caixa)\b/i.test(nome);
  return pareceNome && !pareceFrase && nome.length >= 2 && nome.length <= 120 ? nome : null;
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
