const dh = n => (n / 100).toFixed(2) + ' DH';

async function api(path, body) {

  const headers = {};

  if (!path.includes('/public/')) {
    headers.Authorization =
      'Bearer ' + localStorage.getItem('token');
  }

  if (body) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch('/api/' + path, {
    headers,
    method: body ? 'POST' : 'GET',
    body: JSON.stringify(body),
    cache: 'no-store'
  });

  const data = await response.json().catch(() => null);

  if (!response.ok || !data) {
    throw Error(
      data?.message ||
      'Erreur serveur ' + response.status
    );
  }

  return data;
}


export { api, dh };
