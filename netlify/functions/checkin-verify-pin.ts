import crypto from 'node:crypto';

export async function handler(event: {
  httpMethod: string;
  body: string | null;
}) {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const configuredPin = (process.env.CHECKIN_PIN || '').trim();
  const signingSecret = process.env.TOKEN_ENCRYPTION_SECRET || '';

  if (!supabaseUrl || !serviceKey || !configuredPin || !signingSecret) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: 'Server environment is not configured.' }),
    };
  }

  const body = JSON.parse(event.body || '{}');
  const uniqueCode = String(body.uniqueCode || '').trim();
  const token = String(body.token || '').trim();
  const pin = String(body.pin || '').trim();

  const pinHashA = crypto.createHash('sha256').update(pin).digest();
  const pinHashB = crypto.createHash('sha256').update(configuredPin).digest();
  if (!crypto.timingSafeEqual(pinHashA, pinHashB)) {
    return { statusCode: 401, body: JSON.stringify({ error: 'Incorrect security code.' }) };
  }

  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const res = await fetch(
    `${supabaseUrl}/rest/v1/invitations?unique_code=eq.${encodeURIComponent(uniqueCode)}&select=unique_code,first_name,last_name,maximum_people,admitted_count,status,qr_token_hash`,
    {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
    }
  );
  const rows = (await res.json()) as Array<Record<string, unknown>>;
  const inv = rows[0];
  if (!inv || inv.qr_token_hash !== tokenHash) {
    return { statusCode: 404, body: JSON.stringify({ error: 'Invalid invitation QR link.' }) };
  }

  const payload = Buffer.from(
    JSON.stringify({
      staffId: 'DESK_STAFF',
      uniqueCode,
      exp: Date.now() + 4 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', signingSecret).update(payload).digest('base64url');

  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      staffSessionToken: `${payload}.${sig}`,
      invitation: {
        uniqueCode: inv.unique_code,
        firstName: inv.first_name,
        lastName: inv.last_name,
        maximumPeople: inv.maximum_people,
        admittedCount: inv.admitted_count,
        status: inv.status,
      },
    }),
  };
}
