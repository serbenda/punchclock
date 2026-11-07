// Supabase Edge Function: login accounts for staff records.
//
// Called from the admin panel by a signed-in manager. It is the only code
// that uses the service role key, which Supabase provides to the function as
// an environment variable and which never reaches the browser.
//
// Actions:
//   invite  creates the login account for a staff record and returns a one-time
//           sign-up link (no email is sent: the manager hands it over, e.g. by
//           WhatsApp or as a QR code). The person opens it and sets their own
//           password, so the manager never knows it.
//   reset   returns a one-time link for the person to set a new password.
//
// The caller's own session decides whether they are a manager of that
// company, through current_worker() and the same rules as the rest of the app
// (including two-factor for managers who enrolled it).

import { createClient } from 'npm:@supabase/supabase-js@2.118.0';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  try {
    const url = Deno.env.get('SUPABASE_URL')!;

    // Who is asking, with their own permissions.
    const asCaller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
      auth: { persistSession: false },
    });
    const { data: me } = await asCaller.rpc('current_worker');
    if (!me?.id || me.role !== 'manager') return json({ error: 'forbidden' }, 403);

    const { action, workerId, email, redirectTo } = await req.json();
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

    const { data: worker } = await admin.from('workers')
      .select('id, company_id, auth_user_id, active, name')
      .eq('id', workerId)
      .maybeSingle();
    if (!worker || worker.company_id !== me.company_id) return json({ error: 'unknown_worker' }, 404);
    if (!worker.active) return json({ error: 'inactive' }, 409);

    const log = (what: string) => admin.from('access_log').insert({
      company_id: me.company_id, worker_id: me.id, action: what, detail: { worker: worker.id },
    });

    if (action === 'invite') {
      if (worker.auth_user_id) return json({ error: 'already_linked' }, 409);
      if (!EMAIL.test(email ?? '')) return json({ error: 'bad_email' }, 400);
      const { data, error } = await admin.auth.admin.generateLink({
        type: 'invite', email: email.trim().toLowerCase(), options: { redirectTo },
      });
      if (error) return json({ error: /already/i.test(error.message) ? 'email_taken' : 'auth' }, 400);
      const { error: linkError } = await admin.from('workers').update({ auth_user_id: data.user.id }).eq('id', worker.id);
      if (linkError) return json({ error: 'link_failed' }, 500);
      await log('account_invited');
      return json({ link: data.properties.action_link });
    }

    if (action === 'reset') {
      if (!worker.auth_user_id) return json({ error: 'no_account' }, 409);
      const { data: found } = await admin.auth.admin.getUserById(worker.auth_user_id);
      if (!found?.user?.email) return json({ error: 'no_account' }, 409);
      const { data, error } = await admin.auth.admin.generateLink({
        type: 'recovery', email: found.user.email, options: { redirectTo },
      });
      if (error) return json({ error: 'auth' }, 400);
      await log('password_reset_link');
      return json({ link: data.properties.action_link });
    }

    return json({ error: 'unknown_action' }, 400);
  } catch {
    return json({ error: 'server' }, 500);
  }
});
