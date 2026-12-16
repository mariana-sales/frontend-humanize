// Autenticação do painel.
// POST /api/auth/login { email, senha } → { access_token, token_type: "bearer" }
// Senha errada: 401 CREDENCIAIS_INVALIDAS. Dados fora do formato: 422 (e-mail inválido, senha fora de 8–128).
// GET /api/auth/eu (JWT) → { id, nome, email, perfil } do usuário ativo, lidos do banco.
// Usuário desativado ou token vencido: 401 (o cliente.js apaga a sessão e volta ao login).
// Não há rota de saída: sair é apagar o token deste navegador (utils/sessao.js).

import { requisitar, ErroApi } from './cliente.js';
import { obterSessao } from '../utils/sessao.js';
import { ROTAS_API, DADOS_DE_EXEMPLO } from '../config.js';

/**
 * Faz o login e devolve o token.
 * @param {string} email
 * @param {string} senha
 * @returns {Promise<string>} o token de acesso
 * @throws {ErroApi}
 */
export async function entrar(email, senha) {
  const dados = await requisitar(ROTAS_API.auth.login, {
    metodo: 'POST',
    corpo: { email, senha },
  });

  if (!dados || typeof dados.access_token !== 'string' || !dados.access_token) {
    throw new ErroApi({
      status: 500,
      codigo: 'RESPOSTA_INVALIDA',
      mensagem: 'Algo deu errado no servidor. Tente de novo em instantes.',
    });
  }

  return dados.access_token;
}

/**
 * Quem está usando o painel, segundo o back. O token diz só o perfil que a pessoa tinha ao entrar;
 * aqui vale o que está no banco agora.
 * @returns {Promise<{ id: number, nome: string, email: string, perfil: 'admin'|'funcionario' }>}
 * @throws {ErroApi}
 */
export async function obterUsuarioAtual() {
  if (DADOS_DE_EXEMPLO) {
    const sessao = obterSessao();
    return { id: Number(sessao?.id) || 0, nome: 'Usuário de exemplo', email: '', perfil: sessao?.perfil ?? 'funcionario' };
  }

  const dados = await requisitar(ROTAS_API.auth.eu, { autenticado: true });
  if (!Number.isInteger(dados?.id) || !['admin', 'funcionario'].includes(dados.perfil)) {
    throw new ErroApi({
      status: 502,
      codigo: 'RESPOSTA_INVALIDA',
      mensagem: 'Não foi possível confirmar seu acesso. Tente de novo em instantes.',
    });
  }
  return { id: dados.id, nome: String(dados.nome ?? ''), email: String(dados.email ?? ''), perfil: dados.perfil };
}
