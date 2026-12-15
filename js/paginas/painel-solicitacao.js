// Página do painel: só abre com login válido (sem login, vai para o login).
// O conteúdo da página entra na etapa correspondente (ver contexto/planejamento.md).

import { exigirLogin } from '../utils/sessao.js';

exigirLogin();
