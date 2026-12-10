import { getIntegrationsStatus, type IntegrationEnv } from '../../server/integrationsCore.js';
import { fromProxyResponse } from '../../server/vercelAdapter.js';

export async function GET(request: Request): Promise<Response> {
  const res = await getIntegrationsStatus(
    process.env as IntegrationEnv,
    request.headers.get('authorization') ?? undefined
  );
  return fromProxyResponse(res);
}
