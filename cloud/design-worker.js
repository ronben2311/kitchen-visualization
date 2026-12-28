// Anonymous cloud save for the apartment designer. No login: the client
// generates a random device id and designs are stored under it in KV.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,PUT,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};
export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(request.url);
    const id = url.searchParams.get('id') || '';
    if (!/^[A-Za-z0-9-]{16,64}$/.test(id)) {
      return Response.json({ error: 'bad id' }, { status: 400, headers: CORS });
    }
    if (request.method === 'GET') {
      const value = await env.DESIGNS.get(id);
      if (!value) return Response.json({ error: 'not found' }, { status: 404, headers: CORS });
      return new Response(value, { headers: { ...CORS, 'Content-Type': 'application/json' } });
    }
    if (request.method === 'PUT') {
      const body = await request.text();
      if (body.length > 500000) return Response.json({ error: 'too large' }, { status: 413, headers: CORS });
      JSON.parse(body);
      await env.DESIGNS.put(id, body);
      return Response.json({ ok: true }, { headers: CORS });
    }
    return Response.json({ error: 'method' }, { status: 405, headers: CORS });
  },
};
