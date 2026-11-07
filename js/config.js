// Supabase connection for phase 2.
//
// Both values are public by design: they identify the project and only allow
// what the database's Row Level Security lets each signed-in user do.
// Never put the service_role / secret key here.
//
// Leave `url` empty to run the in-browser demo instead.

export const SUPABASE = Object.freeze({
  url: 'https://eotesipmlapjsramvxyw.supabase.co',
  publishableKey: 'sb_publishable_4m45GqDxamz7syZiwBAZOw_aEO7e8tH',
  // Cloudflare Turnstile site key (public) for the company sign-up form.
  // Set it together with the secret key in Supabase: Authentication → Attack Protection.
  captchaSiteKey: null,
});
