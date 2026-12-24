import { requireStaff } from "../_shared/internal-auth.ts";
import { applePushes, type AppleRequest } from "./apple.ts";
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

// FCM HTTP v1 push for incoming group calls.
// Required secret: FCM_SERVICE_ACCOUNT_JSON (Google service account JSON, full file contents)

interface Body {
  callId: string;
  conversationId?: string;
  callerName?: string;
  callerId?: string;
  kind?: 'audio' | 'video';
  calleeUserIds: string[];
}

const SA_RAW = Deno.env.get('FCM_SERVICE_ACCOUNT_JSON') ?? '';

async function getAccessToken(): Promise<{ token: string; projectId: string }> {
  if (!SA_RAW) throw new Error('FCM_SERVICE_ACCOUNT_JSON not configured');
  const sa = JSON.parse(SA_RAW);
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'RS256', typ: 'JWT' };
  const claim = {
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  };
  const enc = (o: unknown) =>
    btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const unsigned = `${enc(header)}.${enc(claim)}`;

  // Import PEM private key
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    'pkcs8',
    der,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = new Uint8Array(
    await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned)),
  );
  const sigB64 = btoa(String.fromCharCode(...sig))
    .replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const jwt = `${unsigned}.${sigB64}`;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`,
  });
  const json = await res.json();
  if (!res.ok) throw new Error('FCM token exchange failed: ' + JSON.stringify(json));
  return { token: json.access_token, projectId: sa.project_id };
}

// The service key most recently proven, so a ring is not held up by proving it again.
let provenKey: { key: string; at: number } | null = null;

/** Whether this is the project's service key: the one here, or one the sign-in service accepts for its admin list. */
async function isServiceKey(bearer: string): Promise<boolean> {
  if (!bearer) return false;
  if (bearer === Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')) return true;
  if (provenKey && provenKey.key === bearer && Date.now() - provenKey.at < 10 * 60_000) return true;
  try {
    const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/admin/users?page=1&per_page=1`, {
      headers: { Authorization: `Bearer ${bearer}`, apikey: bearer },
      signal: AbortSignal.timeout(4000),
    });
    await res.body?.cancel();
    if (!res.ok) return false;
    provenKey = { key: bearer, at: Date.now() };
    return true;
  } catch {
    return false;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const raw = (await req.json().catch(() => null)) as (Body & { apple?: AppleRequest }) | null;
  // iPhone alerts for the phone app's server. Only the service key may ask: this path sends the alert it is
  // handed to the phone address it is handed, so no signed-in person may use it.
  if (raw?.apple) {
    const bearer = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
    const allowed = await isServiceKey(bearer);
    return new Response(
      JSON.stringify(allowed ? await applePushes(raw.apple) : { ok: false, error: 'Unauthorized' }),
      { status: allowed ? 200 : 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
  const __caller = await requireStaff(req, corsHeaders);
  if (__caller instanceof Response) return __caller;
  try {
    const body = raw as Body;
    if (!body?.callId || !Array.isArray(body?.calleeUserIds) || body.calleeUserIds.length === 0 || body.calleeUserIds.length > 50) {
      return new Response(
        JSON.stringify({ ok: false, error: 'callId and calleeUserIds[] required' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    // Derive ringing recipients and caller metadata from the saved call, never the request.
    const { data: group, error: groupError } = await supabase.from('group_calls').select('host_id,call_type,status,conversation_id').eq('id', body.callId).maybeSingle();
    if (groupError) throw groupError;
    let allowedIds: string[] = [];
    let savedCaller: string;
    let savedKind: string;
    if (group) {
      if ((!__caller.internal && group.host_id !== __caller.userId) || !['ringing','active'].includes(group.status)) throw new Error('Call unavailable');
      const { data: participants, error: pError } = await supabase.from('group_call_participants').select('user_id,status').eq('call_id', body.callId);
      if (pError) throw pError;
      allowedIds = (participants || []).filter(p => p.user_id !== group.host_id && ['invited','ringing'].includes(p.status)).map(p => p.user_id);
      savedCaller = group.host_id; savedKind = group.call_type; body.conversationId = group.conversation_id || '';
    } else {
      const { data: direct, error: dError } = await supabase.from('call_sessions').select('caller_id,callee_id,call_type,status').eq('id', body.callId).maybeSingle();
      if (dError) throw dError;
      if (!direct || (!__caller.internal && direct.caller_id !== __caller.userId) || direct.status !== 'ringing') throw new Error('Call unavailable');
      allowedIds = [direct.callee_id]; savedCaller = direct.caller_id; savedKind = direct.call_type; body.conversationId = '';
    }
    if (body.calleeUserIds.some(id => !allowedIds.includes(id))) throw new Error('Recipient is not invited to this call');
    body.calleeUserIds = [...new Set(body.calleeUserIds)];
    const { data: callerEmployee } = await supabase.from('employees').select('name').eq('auth_user_id', savedCaller).maybeSingle();
    body.callerName = callerEmployee?.name || 'Caller'; body.callerId = savedCaller; body.kind = savedKind === 'video' ? 'video' : 'audio';

    const { data: tokens, error } = await supabase
      .from('device_tokens')
      .select('token, platform, user_id')
      .in('user_id', body.calleeUserIds)
      // The new phone app's addresses belong to its own sender; this one must never ring or remove them.
      .or('app.is.null,app.neq.expo');
    if (error) throw error;

    if (!tokens || tokens.length === 0) {
      return new Response(
        JSON.stringify({ ok: true, sent: 0, note: 'no device tokens registered' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const { token: accessToken, projectId } = await getAccessToken();
    const url = `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`;

    const dataPayload = {
      type: 'incoming_call',
      callId: body.callId,
      conversationId: body.conversationId ?? '',
      callerName: body.callerName ?? 'Caller',
      callerId: body.callerId ?? '',
      kind: body.kind ?? 'audio',
    };

    let sent = 0;
    const failures: Array<{ token: string; error: string }> = [];
    await Promise.all(
      tokens.map(async (t: any) => {
        const message: any = {
          message: {
            token: t.token,
            data: dataPayload,
            android: {
              priority: 'HIGH',
              ttl: '45s',
            },
            apns: {
              headers: { 'apns-priority': '10', 'apns-push-type': 'voip' },
              payload: { aps: { 'content-available': 1 } },
            },
          },
        };
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(message),
        });
        if (res.ok) {
          sent++;
        } else {
          const txt = await res.text();
          failures.push({ token: t.token.slice(0, 16) + '…', error: txt });
          // Clean up dead tokens
          // Only an address Firebase no longer knows; a refused message must not make its owner look offline.
          if (res.status === 404 || /UNREGISTERED/.test(txt)) {
            await supabase.from('device_tokens').delete().eq('token', t.token);
          }
        }
      }),
    );

    return new Response(
      JSON.stringify({ ok: true, sent, failures: failures.length, details: failures }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (e) {
    return new Response(
      JSON.stringify({ ok: false, error: (e as Error).message }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});