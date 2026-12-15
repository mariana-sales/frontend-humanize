// Autenticação do painel.
// POST /api/auth/login { email, senha } → { access_token, token_type: "bearer" }
// Senha errada: 401 CREDENCIAIS_INVALIDAS. Dados fora do formato: 422 (e-mail inválido, senha fora de 8–128).

import { requisitar, ErroApi } from './cliente.js';
import { ROTAS_API } from '../config.js';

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
