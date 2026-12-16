// Entrada das páginas do painel (todas, menos o login).
// Confere o login, confirma com o back quem é a pessoa e qual o perfil dela, e monta o menu lateral.
//
// Uso:
//   const acesso = await abrirPainel({ area: document.querySelector('[data-lista]') });
//   if (acesso) { const { usuario, menu } = acesso; … }
//
//   - sem login, ou com o token vencido: vai para o login;
//   - usuário desativado: o back responde 401 e o painel volta ao login;
//   - página só de admin aberta por funcionário: vai para a lista de solicitações;
//   - back fora do ar: mostra o erro na área da página, com "Tentar de novo".
// Isto só decide o que a tela mostra. Quem autoriza de verdade é a API, em cada chamada.

import { PAGINAS } from '../config.js';
import { exigirLogin } from '../utils/sessao.js';
import { obterUsuarioAtual } from '../api/auth.js';
import { montarMenuPainel } from './menu-painel.js';
import { mostrarCarregando, mostrarErro, limparEstado } from './alerta.js';

/**
 * @param {object} opcoes
 * @param {Element} opcoes.area         onde a página mostra "carregando" e erro
 * @param {'admin'} [opcoes.perfil]     página só para admin
 * @returns {Promise<{
 *   usuario: { id: number, nome: string, email: string, perfil: 'admin'|'funcionario' },
 *   menu: { atualizarNovas: (quantidade: number|null) => void }
 * }|null>} null quando a página está sendo trocada
 */
export async function abrirPainel({ area, perfil }) {
  if (!exigirLogin()) return null;

  // Enquanto o back não confirma o perfil, o menu aparece sem a parte de admin.
  montarMenuPainel({ perfil: null });

  const usuario = await confirmarUsuario(area);
  if (!usuario) return null;

  if (perfil === 'admin' && usuario.perfil !== 'admin') {
    window.location.replace(PAGINAS.painelSolicitacoes);
    return null;
  }

  limparEstado(area);
  return { usuario, menu: montarMenuPainel(usuario) };
}

async function confirmarUsuario(area) {
  for (;;) {
    mostrarCarregando(area, { formato: 'linhas', quantidade: 4, mensagem: 'Conferindo seu acesso…' });
    try {
      return await obterUsuarioAtual();
    } catch (erro) {
      // 401: o cliente da API já levou ao login.
      if (erro?.status === 401) return null;
      await new Promise((tentarDeNovo) => {
        mostrarErro(area, {
          titulo: 'Não foi possível confirmar seu acesso',
          mensagem: erro?.mensagem || 'Verifique a sua conexão e tente de novo.',
          aoTentarDeNovo: tentarDeNovo,
        });
      });
    }
  }
}
