import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

function accessToken(subscription) {
  const args = ['account', 'get-access-token', '--subscription', subscription, '--resource',
    'https://management.azure.com/', '--query', 'accessToken', '-o', 'tsv'];
  return (process.platform === 'win32'
    ? execFileSync(process.env.ComSpec, ['/d', '/s', '/c', `az ${args.join(' ')}`], {encoding: 'utf8'})
    : execFileSync('az', args, {encoding: 'utf8'})).trim();
}

function publicOrigin(value) {
  let url;
  try { url = new URL(value); }
  catch { throw new Error('PUBLIC_ORIGIN override must be a valid HTTPS origin.'); }
  if (url.protocol !== 'https:' || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash)
    throw new Error('PUBLIC_ORIGIN override must be a valid HTTPS origin without a path, query, credentials, or fragment.');
  return url.origin;
}

export async function configure(args, {getToken = accessToken, fetcher = fetch} = {}) {
  const [subscription, resourceGroup, siteName, accountName, flag, override] = args;
  if (!/^[\da-f-]{36}$/i.test(subscription || '') ||
      ![resourceGroup, siteName, accountName].every(value => /^[\w.-]+$/.test(value || '')) ||
      (args.length !== 4 && !(args.length === 6 && flag === '--public-origin' && override))) {
    throw new Error('Usage: node infra/configure.mjs <subscription-id> <resource-group> <static-site> <cosmos-account> [--public-origin https://hostname]');
  }
  const requestedOrigin = override === undefined ? undefined : publicOrigin(override);
  const token = await getToken(subscription);
  if (!token) throw new Error('Azure CLI did not return an access token.');

  const base = `https://management.azure.com/subscriptions/${subscription}/resourceGroups/${encodeURIComponent(resourceGroup)}/providers`;
  const sitePath = `${base}/Microsoft.Web/staticSites/${encodeURIComponent(siteName)}`;
  const accountPath = `${base}/Microsoft.DocumentDB/databaseAccounts/${encodeURIComponent(accountName)}`;
  async function arm(path, version, method = 'GET', body) {
    const response = await fetcher(`${path}?api-version=${version}`, {
      method,
      headers: {authorization: `Bearer ${token}`, ...(body ? {'content-type': 'application/json'} : {})},
      ...(body ? {body: JSON.stringify(body)} : {})
    });
    if (!response.ok) throw new Error(`Azure configuration request failed: ${method} ${new URL(path).pathname} (${response.status}).`);
    return response.json();
  }

  const [site, account, keys, settings] = await Promise.all([
    arm(sitePath, '2025-03-01'),
    arm(accountPath, '2024-11-15'),
    arm(`${accountPath}/listKeys`, '2024-11-15', 'POST'),
    arm(`${sitePath}/listAppSettings`, '2025-03-01', 'POST')
  ]);
  if (!site.properties.defaultHostname || !account.properties.documentEndpoint || !keys.primaryMasterKey || !settings.properties)
    throw new Error('Azure did not return the required application configuration.');
  await arm(`${sitePath}/config/appsettings`, '2025-03-01', 'PUT', {
    properties: {
      ...settings.properties,
      COSMOS_ENDPOINT: account.properties.documentEndpoint,
      COSMOS_KEY: keys.primaryMasterKey,
      PUBLIC_ORIGIN: requestedOrigin ?? (settings.properties.PUBLIC_ORIGIN || `https://${site.properties.defaultHostname}`)
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await configure(process.argv.slice(2));
  console.log('Configured Static Web Apps settings without printing credentials.');
}
