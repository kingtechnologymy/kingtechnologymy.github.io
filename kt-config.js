/* King Technology community settings.
   Paste the two values from Supabase -> Project Settings -> API.
   The anon key is meant to be public; the database rules protect the data.
   NEVER put the service_role key here. */
window.KT_CONFIG = {
  url: '',          // e.g. 'https://abcdxyz.supabase.co'
  anonKey: '',      // the long 'eyJ...' anon public key
  providers: ['github', 'google']   // sign-in buttons to show; email link always works
};
