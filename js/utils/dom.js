// Ajudantes para montar a página com segurança.
// Regra do projeto: texto vindo da API ou do usuário entra SÓ como texto (textContent),
// nunca como HTML (innerHTML). Assim, se alguém digitar "<script>", aparece escrito, não executa.

// Protocolos aceitos em links (href) e imagens (src). Bloqueia "javascript:" e parecidos.
const PROTOCOLOS_SEGUROS = ['http:', 'https:', 'mailto:', 'tel:'];
const ATRIBUTOS_DE_ENDERECO = ['href', 'src', 'action', 'formaction'];

/**
 * Devolve o endereço se ele for seguro, ou null se não for.
 * @param {string} valor
 * @returns {string|null}
 */
export function enderecoSeguro(valor) {
  try {
    const url = new URL(String(valor), window.location.href);
    return PROTOCOLOS_SEGUROS.includes(url.protocol) ? String(valor) : null;
  } catch {
    return null;
  }
}

/**
 * Coloca um texto dentro de um elemento (sempre como texto, nunca como HTML).
 * null/undefined viram texto vazio.
 * @param {Element} elemento
 * @param {unknown} valor
 */
export function definirTexto(elemento, valor) {
  elemento.textContent = valor === null || valor === undefined ? '' : String(valor);
}

/**
 * Remove tudo o que há dentro de um elemento.
 * @param {Element} elemento
 */
export function limpar(elemento) {
  elemento.replaceChildren();
}

/**
 * Coloca filhos dentro de um elemento.
 * Aceita elementos e textos. Textos viram nós de texto. null, undefined e false são ignorados.
 * @param {Element} pai
 * @param {Array<Node|string|number|null|undefined|false>} filhos
 */
export function adicionar(pai, filhos = []) {
  for (const filho of filhos) {
    if (filho === null || filho === undefined || filho === false) continue;
    if (typeof filho === 'string' || typeof filho === 'number') {
      pai.append(document.createTextNode(String(filho)));
    } else {
      pai.append(filho);
    }
  }
}

/**
 * Cria um elemento HTML.
 *
 * Exemplo:
 *   criar('a', { classe: 'link', texto: 'Ver produto', atributos: { href: '/produto.html?id=1' } })
 *
 * @param {string} tag             nome da tag ('div', 'a', 'button'…)
 * @param {object} [opcoes]
 * @param {string} [opcoes.classe] classes CSS (separadas por espaço)
 * @param {unknown} [opcoes.texto] texto do elemento (entra com textContent)
 * @param {Record<string, string|number|boolean|null|undefined>} [opcoes.atributos]
 *        atributos HTML; true = atributo sem valor; false/null/undefined = não coloca
 * @param {Array<Node|string|number|null|undefined|false>} [filhos]
 * @returns {HTMLElement}
 */
export function criar(tag, opcoes = {}, filhos = []) {
  const elemento = document.createElement(tag);
  const { classe, texto, atributos } = opcoes;

  if (classe) elemento.className = classe;
  if (texto !== undefined && texto !== null) definirTexto(elemento, texto);

  if (atributos) {
    for (const [nome, valor] of Object.entries(atributos)) {
      if (valor === false || valor === null || valor === undefined) continue;

      // Eventos não são colocados como atributo (ex.: onclick). Use addEventListener.
      if (/^on/i.test(nome)) {
        throw new Error(`criar(): use addEventListener em vez do atributo "${nome}".`);
      }

      let final = valor === true ? '' : String(valor);
      if (ATRIBUTOS_DE_ENDERECO.includes(nome.toLowerCase())) {
        final = enderecoSeguro(final);
        if (final === null) continue; // endereço perigoso ou inválido: não coloca
      }
      elemento.setAttribute(nome, final);
    }
  }

  adicionar(elemento, filhos);
  return elemento;
}
