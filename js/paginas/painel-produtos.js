// Gestão de produtos: só admin (sem login vai para o login; funcionário vai para a lista).
// O conteúdo da página entra na etapa 12 (ver contexto/planejamento.md).

import { exigirLogin } from '../utils/sessao.js';

exigirLogin({ perfil: 'admin' });
