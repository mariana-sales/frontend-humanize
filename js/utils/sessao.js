// Sessão do painel (versão mínima da etapa 1: só ler e apagar o token).
// Na etapa 9 (login do painel) entram: salvar o token, ler o perfil e bloquear páginas sem login.
//
// O token fica no sessionStorage: some quando a aba do navegador é fechada.
// O token do back expira em 60 minutos; depois disso a API responde 401.

const CHAVE_TOKEN = 'humanize.token';

/**
 * Devolve o token salvo, ou null se não houver.
 * @returns {string|null}
 */
export function obterToken() {
  try {
    return window.sessionStorage.getItem(CHAVE_TOKEN);
  } catch {
    return null; // navegador bloqueou o armazenamento
  }
}

/** Apaga o token (sair do painel ou sessão expirada). */
export function apagarSessao() {
  try {
    window.sessionStorage.removeItem(CHAVE_TOKEN);
  } catch {
    // nada a fazer
  }
}
