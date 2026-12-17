/* King Technology community settings.
   Public values from Supabase -> API Keys (publishable key) and the project URL.
   The publishable key is meant to be public; the database rules protect the data.
   NEVER put the secret (sb_secret_...) key or the database password here. */
window.KT_CONFIG = {
  url: 'https://csrsylwcvnuyodiwlkul.supabase.co',
  anonKey: 'sb_publishable_cOxeVNFHJ0XIz-Nxm8F2XQ_0KT_Mi3P',
  providers: ['github']   // add 'github' and 'google' after they are switched on in Supabase; email link works now
};
