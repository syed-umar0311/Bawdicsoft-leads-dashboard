import { proxyEmailHunter } from '../../server/integrationsCore.js';
import { createWebProxyHandlers } from '../../server/vercelAdapter.js';

export const { GET, POST, PUT, PATCH, DELETE } = createWebProxyHandlers(
  '/api/hunter',
  proxyEmailHunter
);
