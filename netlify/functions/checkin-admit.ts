import crypto from 'node:crypto';

export async function handler(event: {
  httpMethod: string;
  headers: Record<string, string | undefined>;
  body: string | null;
}) {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const signingSecret = process.env.TOKEN_ENCRYPTION_SECRET || '';

  if (!supabaseUrl || !serviceKey || !signingSecret) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: 'Server environment is not configured.' }),
    };
  }

  const sessionHeader = event.headers['x-staff-session'] || '';
  const [payloadB64, sig] = sessionHeader.split('.');
  if (!payloadB64 || !sig) {
    return { statusCode: 401, body: JSON.stringify({ error: 'Missing staff session.' }) };
  }
  const expectedSig = crypto
    .createHmac('sha256', signingSecret)
    .update(payloadB64)
    .digest('base64url');
  if (sig !== expectedSig) {
    return { statusCode: 401, body: JSON.stringify({ error: 'Invalid staff session.' }) };
  }

  const session = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  if (!session?.exp || Date.now() > session.exp) {
    return { statusCode: 401, body: JSON.stringify({ error: 'Staff session expired.' }) };
  }

  const body = JSON.parse(event.body || '{}');
  const uniqueCode = String(body.uniqueCode || '').trim();
  const token = String(body.token || '').trim();
  const peopleEntered = Number(body.peopleEntered);
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

  const rpcRes = await fetch(`${supabaseUrl}/rest/v1/rpc/admit_guest_atomic`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
    },
    body: JSON.stringify({
      p_unique_code: uniqueCode,
      p_qr_token_hash: tokenHash,
      p_people_entered: peopleEntered,
      p_staff_id: session.staffId || 'DESK_STAFF',
    }),
  });

  const rpcData = await rpcRes.json();
  if (!rpcRes.ok) {
    return {
      statusCode: 409,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: rpcData?.message || 'Admission failed.' }),
    };
  }

  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ success: true, result: rpcData }),
  };
}
