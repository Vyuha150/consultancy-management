/**
 * Proxy to the AI agent (WhatsApp / LinkedIn bot) server.
 * That server only speaks HTTP, which browsers block from an HTTPS page,
 * so the console calls it through this route.
 */

import { withAuth } from '../../../lib/auth';

export const config = { api: { bodyParser: false } };

const UPSTREAM = process.env.AI_AGENT_API_URL || 'http://62.72.13.40:3000';

export default withAuth(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const path = ([] as string[]).concat(req.query.path || []);
  if (path.some(part => part === '.' || part === '..')) {
    return res.status(400).json({ error: 'Invalid path' });
  }

  try {
    const chunks: Buffer[] = [];
    if (req.method === 'POST') for await (const chunk of req) chunks.push(chunk as Buffer);

    const upstream = await fetch(`${UPSTREAM}/${path.map(encodeURIComponent).join('/')}`, {
      method: req.method,
      headers: { 'Content-Type': req.headers['content-type'] || 'application/json' },
      body: req.method === 'POST' ? Buffer.concat(chunks).toString('utf8') : undefined,
      signal: AbortSignal.timeout(9000)
    });
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/json');
    return res.status(upstream.status).send(await upstream.text());
  } catch (error) {
    console.error('AI agent proxy error:', error);
    return res.status(502).json({ error: 'The AI agent server is not responding' });
  }
}, ['SUPER_ADMIN', 'AI_OPERATOR']);
