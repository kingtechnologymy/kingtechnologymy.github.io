/* King Technology community: forum + King Lounge live chat, on Supabase.
   Loaded on community.html, forum.html and topic.html. */
(function () {
  'use strict';
  const CFG = window.KT_CONFIG || {};
  const ON = !!(CFG.url && CFG.anonKey && window.supabase);
  const sb = ON ? window.supabase.createClient(CFG.url, CFG.anonKey) : null;
  const PAGE = document.body.getAttribute('data-kt-page') || 'community';
  const $ = (s, r) => (r || document).querySelector(s);

  // ---------- helpers ----------
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function md(src) {                       // safe text formatting: escape first, then add a few marks
    const blocks = String(src || '').split(/```/);
    return blocks.map((b, i) => {
      if (i % 2) return '<pre class="ktf-pre"><code>' + esc(b.replace(/^[a-z0-9+-]*\n/i, '')) + '</code></pre>';
      let h = esc(b);
      h = h.replace(/`([^`\n]+)`/g, '<code class="ktf-code">$1</code>');
      h = h.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
      h = h.replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g, '<a href="$1" target="_blank" rel="nofollow ugc noopener">$1</a>');
      return h.split(/\n{2,}/).map(p => p.trim() ? '<p>' + p.replace(/\n/g, '<br>') + '</p>' : '').join('');
    }).join('');
  }
  function ago(t) {
    const s = Math.max(1, (Date.now() - new Date(t).getTime()) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + 'm ago';
    if (s < 86400) return Math.floor(s / 3600) + 'h ago';
    if (s < 604800) return Math.floor(s / 86400) + 'd ago';
    return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }
  const initial = p => esc(((p && (p.display_name || p.username)) || '?').trim().charAt(0).toUpperCase());
  function who(p) {
    if (!p) return '<span class="ktf-name">Member</span>';
    return '<span class="ktf-name' + (p.role === 'team' ? ' team' : '') + '">' + esc(p.display_name) + '</span>' +
      (p.role === 'team' ? '<span class="ktf-badge" title="King Technology team">♛ King Team</span>' : '') +
      '<span class="ktf-user">@' + esc(p.username) + '</span>';
  }
  function avatar(p) { return '<span class="ktf-av' + (p && p.role === 'team' ? ' team' : '') + '" aria-hidden="true">' + initial(p) + '</span>'; }
  function toast(msg, bad) {
    let t = $('#ktf-toast'); if (!t) { t = document.createElement('div'); t.id = 'ktf-toast'; document.body.appendChild(t); }
    t.textContent = msg; t.className = bad ? 'bad show' : 'show'; clearTimeout(t._h); t._h = setTimeout(() => t.className = '', 3800);
  }
  const niceErr = e => (e && (e.message || e.error_description)) ? String(e.message || e.error_description).replace(/^.*?ERROR:\s*/, '') : 'Something went wrong. Try again.';
  const qs = new URLSearchParams(location.search);
  // in-page dialogs (browser confirm/prompt are blocked in some frames)
  function ask(title, opts) {
    opts = opts || {};
    return new Promise(done => {
      const m = document.createElement('div'); m.className = 'ktf-modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
      m.innerHTML = '<form class="ktf-card"><h3 class="ktf-h3" style="font-size:24px">' + esc(title) + '</h3>' +
        (opts.input != null ? '<input class="ktf-in" maxlength="' + (opts.max || 500) + '" value="' + esc(opts.input) + '" placeholder="' + esc(opts.placeholder || '') + '">' : '') +
        '<div class="ktf-row" style="margin-top:18px"><button class="ktf-btn">' + esc(opts.ok || 'OK') + '</button><button type="button" class="ktf-btn ghost">Cancel</button></div></form>';
      document.body.appendChild(m);
      const f = m.querySelector('form'), inp = m.querySelector('input');
      const end = v => { m.remove(); done(v); };
      f.querySelector('button[type=button]').onclick = () => end(null);
      m.addEventListener('click', e => { if (e.target === m) end(null); });
      f.onsubmit = e => { e.preventDefault(); end(inp ? inp.value.trim() : true); };
      setTimeout(() => (inp || f.querySelector('button')).focus(), 30);
    });
  }


  // ---------- auth ----------
  let me = null, profile = null;
  const isTeam = () => !!(profile && profile.role === 'team');
  const canPost = () => !!(profile && profile.role !== 'banned');
  async function loadMe() {
    const { data } = await sb.auth.getSession();
    me = data && data.session ? data.session.user : null;
    profile = null;
    if (me) { const r = await sb.from('profiles').select('*').eq('id', me.id).maybeSingle(); profile = r.data; }
  }
  function signInModal(why) {
    const prov = (CFG.providers || []).filter(p => p === 'github' || p === 'google');
    const m = document.createElement('div'); m.className = 'ktf-modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
    m.innerHTML = '<div class="ktf-card"><button class="ktf-x" aria-label="Close">×</button>' +
      '<p class="ktf-eyebrow">Join the kingdom</p><h3 class="ktf-h3">Sign in to ' + esc(why || 'take part') + '</h3>' +
      prov.map(p => '<button class="ktf-btn ghost wide" data-p="' + p + '">Continue with ' + (p === 'github' ? 'GitHub' : 'Google') + '</button>').join('') +
      (prov.length ? '<div class="ktf-or"><span>or get a sign-in link by email</span></div>' : '') +
      '<form class="ktf-row"><input type="email" required placeholder="you@email.com" autocomplete="email" class="ktf-in"><button class="ktf-btn">Send link</button></form>' +
      '<p class="ktf-fine">We only use your email to sign you in. Your name and posts are public; your email is never shown.</p></div>';
    document.body.appendChild(m);
    const close = () => m.remove();
    m.addEventListener('click', e => { if (e.target === m) close(); });
    $('.ktf-x', m).onclick = close;
    m.querySelectorAll('[data-p]').forEach(b => b.onclick = async () => {
      const { error } = await sb.auth.signInWithOAuth({ provider: b.dataset.p, options: { redirectTo: location.href } });
      if (error) toast(niceErr(error), true);
    });
    $('form', m).onsubmit = async e => {
      e.preventDefault();
      const email = $('input', m).value.trim();
      const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.href } });
      if (error) return toast(niceErr(error), true);
      $('.ktf-card', m).innerHTML = '<p class="ktf-eyebrow">Check your inbox</p><h3 class="ktf-h3">Link sent to ' + esc(email) + '</h3><p class="ktf-muted">Open it on this device to sign in. You can close this window.</p><button class="ktf-btn" style="margin-top:18px">Done</button>';
      $('.ktf-btn', m).onclick = close;
    };
    setTimeout(() => { const i = $('input', m); if (i && !prov.length) i.focus(); }, 30);
  }
  function needSignIn(why) { if (!me) { signInModal(why); return true; } if (!canPost()) { toast('Your account cannot post right now.', true); return true; } return false; }
  function accountChip() {
    if (!me) return '<button class="ktf-btn ghost" data-act="signin">Sign in</button>';
    return '<span class="ktf-me">' + avatar(profile) + '<span>' + esc(profile ? profile.display_name : 'Signed in') + (isTeam() ? ' <span class="ktf-badge">♛ King Team</span>' : '') +
      '</span><button class="ktf-link" data-act="rename">Edit name</button><button class="ktf-link" data-act="signout">Sign out</button></span>';
  }
  async function onAccountClick(e) {
    const a = e.target.closest('[data-act]'); if (!a) return;
    if (a.dataset.act === 'signin') signInModal();
    if (a.dataset.act === 'signout') { await sb.auth.signOut(); location.reload(); }
    if (a.dataset.act === 'rename') {
      const n = (await ask('Your display name', { input: profile ? profile.display_name : '', max: 40, ok: 'Save' }) || '').trim();
      if (!n) return;
      const { error } = await sb.from('profiles').update({ display_name: n.slice(0, 40) }).eq('id', me.id);
      if (error) toast(niceErr(error), true); else { profile.display_name = n.slice(0, 40); renderAccount(); toast('Name updated'); }
    }
  }
  function renderAccount() { document.querySelectorAll('.ktf-account').forEach(el => el.innerHTML = accountChip()); }

  // ---------- data ----------
  const AUTH = 'author:profiles!author_id(id,username,display_name,role)';
  let cats = [];
  async function loadCats() {
    const { data, error } = await sb.from('category_stats').select('*').order('position');
    if (error) throw error; cats = data || []; return cats;
  }
  const catById = id => cats.find(c => c.id === id) || {};
  function topicRow(t) {
    const c = catById(t.category_id);
    return '<li class="ktf-topic"><a href="topic.html?id=' + t.id + '">' +
      '<span class="ktf-ttl">' + (t.pinned ? '<span class="ktf-tag pin">Pinned</span>' : '') + (t.solved ? '<span class="ktf-tag ok">Solved</span>' : '') +
      (t.locked ? '<span class="ktf-tag">Locked</span>' : '') + esc(t.title) + '</span>' +
      '<span class="ktf-meta">' + (c.name ? '<span class="ktf-cat">' + esc(c.name) + '</span>' : '') +
      (t.author ? esc(t.author.display_name) + (t.author.role === 'team' ? ' ♛' : '') + ' · ' : '') + ago(t.last_post_at) + '</span></a>' +
      '<span class="ktf-count" title="Replies">' + (t.reply_count || 0) + '<small>replies</small></span></li>';
  }

  // ---------- forum panel (community page) ----------
  async function forumPanel(host) {
    host.innerHTML =
      '<div class="ktf-head"><div><p class="ktf-eyebrow">The King Forum</p><h2 class="ktf-h2">Ask, answer, build together.</h2></div>' +
      '<div class="ktf-tools"><input id="ktf-search" class="ktf-in round" type="search" placeholder="Search topics" aria-label="Search the forum">' +
      '<a class="ktf-btn" href="forum.html?new=1">New topic</a></div></div>' +
      '<div class="ktf-bar ktf-account"></div><div id="ktf-results"></div>' +
      '<div class="ktf-cols"><div><div class="ktf-label"><span>Categories</span><span>Topics</span></div><ul class="ktf-cats" id="ktf-cats"><li class="ktf-empty">Loading…</li></ul></div>' +
      '<div><div class="ktf-label"><span>Latest topics</span><a href="forum.html">All topics →</a></div><ul class="ktf-topics" id="ktf-latest"><li class="ktf-empty">Loading…</li></ul></div></div>';
    host.addEventListener('click', onAccountClick);
    renderAccount();
    await loadCats();
    $('#ktf-cats', host).innerHTML = cats.map(c => '<li><a class="ktf-catrow" href="forum.html?c=' + esc(c.slug) + '"><span><span class="ktf-catname">' + esc(c.name) + '</span><span class="ktf-muted">' + esc(c.description) + '</span></span>' +
      '<span class="ktf-num">' + c.topic_count + '</span></a></li>').join('');
    const { data } = await sb.from('topics').select('id,title,category_id,reply_count,last_post_at,pinned,solved,locked,' + AUTH).order('last_post_at', { ascending: false }).limit(8);
    $('#ktf-latest', host).innerHTML = (data && data.length) ? data.map(topicRow).join('') : '<li class="ktf-empty">No topics yet. Be the first to ask something.</li>';
    let h; $('#ktf-search', host).addEventListener('input', e => { clearTimeout(h); h = setTimeout(() => search(e.target.value, $('#ktf-results', host)), 250); });
  }
  async function search(q, out) {
    q = q.trim(); if (!q) { out.innerHTML = ''; return; }
    const { data, error } = await sb.rpc('search_topics', { q });
    if (error) { out.innerHTML = ''; return; }
    out.innerHTML = '<div class="ktf-results"><div class="ktf-label"><span>Results for "' + esc(q) + '"</span></div>' +
      (data.length ? '<ul class="ktf-topics">' + data.map(topicRow).join('') + '</ul>' :
        '<p class="ktf-muted" style="padding:6px 28px 20px">No topics match yet. Try the <a href="docs.html">docs</a>, or <a href="forum.html?new=1">ask it as a new topic</a>.</p>') + '</div>';
  }

  // ---------- King Lounge live chat ----------
  const people = new Map();
  async function person(id) {
    if (people.has(id)) return people.get(id);
    const { data } = await sb.from('profiles').select('id,username,display_name,role').eq('id', id).maybeSingle();
    people.set(id, data); return data;
  }
  async function lounge(host) {
    host.innerHTML =
      '<div class="ktf-head"><div><p class="ktf-eyebrow">The King Lounge · live</p><h2 class="ktf-h2">Talk with the community and the King team.</h2></div>' +
      '<div class="ktf-tools"><span class="ktf-live"><i></i><b id="ktf-online">1</b> online</span></div></div>' +
      '<div id="ktf-pins"></div><div class="ktf-chat" id="ktf-chat" aria-live="polite"><p class="ktf-empty">Loading the conversation…</p></div>' +
      '<div class="ktf-compose" id="ktf-compose"></div>';
    const box = $('#ktf-chat', host), pins = $('#ktf-pins', host);
    const msgs = new Map();
    const line = m => {
      const p = people.get(m.author_id); const mine = me && m.author_id === me.id;
      return '<div class="ktf-msg' + (p && p.role === 'team' ? ' team' : '') + (mine ? ' mine' : '') + '" data-id="' + m.id + '">' + avatar(p) +
        '<div class="ktf-bubble"><div class="ktf-mhead">' + who(p) + '<time datetime="' + esc(m.created_at) + '">' + ago(m.created_at) + '</time>' +
        '<span class="ktf-acts">' + (isTeam() ? '<button data-a="pin">' + (m.pinned ? 'Unpin' : 'Pin') + '</button>' : '') +
        ((mine || isTeam()) ? '<button data-a="del">Delete</button>' : '') + ((me && !mine) ? '<button data-a="report">Report</button>' : '') + '</span></div>' +
        '<div class="ktf-mbody">' + md(m.body) + '</div></div></div>';
    };
    const nearBottom = () => box.scrollHeight - box.scrollTop - box.clientHeight < 120;
    function paint(stick) {
      const all = [...msgs.values()].sort((a, b) => a.id - b.id);
      box.innerHTML = all.length ? all.map(line).join('') : '<p class="ktf-empty">No messages yet. Say hello to the kingdom.</p>';
      const pinned = all.filter(m => m.pinned);
      pins.innerHTML = pinned.length ? '<div class="ktf-pinbar">' + pinned.map(m => '<div><span class="ktf-tag pin">Pinned</span>' + md(m.body.slice(0, 220)) + '</div>').join('') + '</div>' : '';
      if (stick) box.scrollTop = box.scrollHeight;
    }
    const { data } = await sb.from('chat_messages').select('*').order('created_at', { ascending: false }).limit(150);
    for (const m of (data || []).reverse()) { msgs.set(m.id, m); }
    await Promise.all([...new Set([...msgs.values()].map(m => m.author_id))].map(person));
    paint(true);

    const ch = sb.channel('king-lounge', { config: { presence: { key: me ? me.id : 'guest-' + Math.random().toString(36).slice(2) } } });
    ch.on('postgres_changes', { event: '*', schema: 'public', table: 'chat_messages' }, async ev => {
      const stick = nearBottom();
      if (ev.eventType === 'DELETE') msgs.delete(ev.old.id);
      else { await person(ev.new.author_id); msgs.set(ev.new.id, ev.new); }
      paint(stick || (ev.new && me && ev.new.author_id === me.id));
    });
    ch.on('presence', { event: 'sync' }, () => { $('#ktf-online', host).textContent = Math.max(1, Object.keys(ch.presenceState()).length); });
    ch.subscribe(st => { if (st === 'SUBSCRIBED') ch.track({ at: Date.now() }); });
    setInterval(() => box.querySelectorAll('time').forEach(t => t.textContent = ago(t.getAttribute('datetime'))), 60000);

    box.addEventListener('click', async e => {
      const b = e.target.closest('button[data-a]'); if (!b) return;
      const id = Number(b.closest('.ktf-msg').dataset.id), m = msgs.get(id);
      if (b.dataset.a === 'del') {
        if (!await ask('Delete this message for everyone?', { ok: 'Delete' })) return;
        const { error } = await sb.from('chat_messages').delete().eq('id', id);
        if (error) toast(niceErr(error), true); else { msgs.delete(id); paint(false); }
      }
      if (b.dataset.a === 'pin') {
        const { error } = await sb.from('chat_messages').update({ pinned: !m.pinned }).eq('id', id);
        if (error) toast(niceErr(error), true); else { m.pinned = !m.pinned; paint(false); }
      }
      if (b.dataset.a === 'report') report('chat', id);
    });

    const compose = $('#ktf-compose', host);
    if (!me) {
      compose.innerHTML = '<p class="ktf-muted">Read along freely. <button class="ktf-btn small" data-act="signin">Sign in to chat</button></p>';
      compose.addEventListener('click', onAccountClick);
      return;
    }
    if (!canPost()) { compose.innerHTML = '<p class="ktf-muted">Your account cannot post right now.</p>'; return; }
    compose.innerHTML = '<form class="ktf-row"><textarea class="ktf-in" rows="1" maxlength="1000" placeholder="Message the kingdom… (Enter to send, Shift+Enter for a new line)" aria-label="Message"></textarea><button class="ktf-btn">Send</button></form>';
    const f = $('form', compose), ta = $('textarea', compose);
    ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = Math.min(160, ta.scrollHeight) + 'px'; });
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); f.requestSubmit(); } });
    f.onsubmit = async e => {
      e.preventDefault();
      const body = ta.value.trim(); if (!body) return;
      ta.disabled = true;
      const { data: row, error } = await sb.from('chat_messages').insert({ author_id: me.id, body }).select().single();
      ta.disabled = false;
      if (error) return toast(niceErr(error), true);
      ta.value = ''; ta.style.height = 'auto'; ta.focus();
      people.set(me.id, profile); msgs.set(row.id, row); paint(true);
    };
  }

  async function report(type, id) {
    if (needSignIn('report')) return;
    const reason = (await ask('What is wrong with this?', { input: '', placeholder: 'Spam, abuse, off-topic…', ok: 'Send report' }) || '').trim();
    if (reason.length < 3) return;
    const { error } = await sb.from('reports').insert({ reporter_id: me.id, target_type: type, target_id: id, reason: reason.slice(0, 500) });
    if (error) toast(niceErr(error), true); else toast('Thanks. The King team will take a look.');
  }

  // ---------- forum.html: category list, new topic, team reports ----------
  async function forumPage(app) {
    await loadCats();
    const slug = qs.get('c'); const cat = cats.find(c => c.slug === slug);
    if (qs.get('view') === 'reports') return reportsView(app);
    app.innerHTML = '<div class="ktf-wrap"><nav class="ktf-crumbs"><a href="community.html#join">Community</a> / ' + (cat ? '<a href="forum.html">Forum</a> / ' + esc(cat.name) : 'Forum') + '</nav>' +
      '<div class="ktf-panel"><div class="ktf-head"><div><p class="ktf-eyebrow">' + (cat ? 'Category' : 'The King Forum') + '</p><h1 class="ktf-h2">' + esc(cat ? cat.name : 'All topics') + '</h1>' +
      (cat ? '<p class="ktf-muted">' + esc(cat.description) + '</p>' : '') + '</div><div class="ktf-tools">' +
      (isTeam() ? '<a class="ktf-btn ghost" href="forum.html?view=reports">Reports</a>' : '') +
      ((cat && cat.team_only && !isTeam()) ? '' : '<button class="ktf-btn" id="ktf-new">New topic</button>') + '</div></div>' +
      '<div class="ktf-bar ktf-account"></div><div id="ktf-form"></div>' +
      '<div class="ktf-chips">' + '<a href="forum.html" class="' + (!cat ? 'on' : '') + '">All</a>' + cats.map(c => '<a href="forum.html?c=' + esc(c.slug) + '" class="' + (cat && cat.id === c.id ? 'on' : '') + '">' + esc(c.name) + '</a>').join('') + '</div>' +
      '<ul class="ktf-topics" id="ktf-list"><li class="ktf-empty">Loading…</li></ul><div id="ktf-more"></div></div></div>';
    app.addEventListener('click', onAccountClick); renderAccount();
    let page = 0; const per = 30;
    async function more() {
      let q = sb.from('topics').select('id,title,category_id,reply_count,last_post_at,pinned,solved,locked,' + AUTH)
        .order('pinned', { ascending: false }).order('last_post_at', { ascending: false }).range(page * per, page * per + per - 1);
      if (cat) q = q.eq('category_id', cat.id);
      const { data } = await q; const list = $('#ktf-list', app);
      if (page === 0) list.innerHTML = '';
      list.insertAdjacentHTML('beforeend', (data || []).map(topicRow).join(''));
      if (page === 0 && !(data || []).length) list.innerHTML = '<li class="ktf-empty">No topics here yet. Start the first one.</li>';
      $('#ktf-more', app).innerHTML = (data || []).length === per ? '<button class="ktf-btn ghost" style="margin:18px 28px">Show more</button>' : '';
      const b = $('#ktf-more button', app); if (b) b.onclick = () => { page++; more(); };
    }
    more();
    const newBtn = $('#ktf-new', app);
    const openForm = () => {
      if (needSignIn('start a topic')) return;
      const usable = cats.filter(c => !c.team_only || isTeam());
      const pick = (cat && usable.includes(cat)) ? cat.id : (usable.find(c => c.slug === 'getting-started') || usable[0] || {}).id;
      $('#ktf-form', app).innerHTML = '<form class="ktf-newform"><label>Category<select class="ktf-in">' + usable.map(c => '<option value="' + c.id + '"' + (c.id === pick ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select></label>' +
        '<label>Title<input class="ktf-in" required minlength="6" maxlength="140" placeholder="One line that says what you need"></label>' +
        '<label>Details<textarea class="ktf-in" required minlength="10" rows="8" maxlength="20000" placeholder="What did you try? What happened? Paste errors between ``` marks."></textarea></label>' +
        '<div class="ktf-row"><button class="ktf-btn">Post topic</button><button type="button" class="ktf-btn ghost" data-cancel>Cancel</button></div></form>';
      const f = $('form', app.querySelector('#ktf-form'));
      $('[data-cancel]', f).onclick = () => $('#ktf-form', app).innerHTML = '';
      $('input', f).focus();
      f.onsubmit = async e => {
        e.preventDefault();
        const row = { category_id: Number($('select', f).value), author_id: me.id, title: $('input', f).value.trim(), body: $('textarea', f).value.trim() };
        const { data, error } = await sb.from('topics').insert(row).select('id').single();
        if (error) return toast(niceErr(error), true);
        location.href = 'topic.html?id=' + data.id;
      };
    };
    if (newBtn) newBtn.onclick = openForm;
    if (qs.get('new')) openForm();
  }

  async function reportsView(app) {
    if (!isTeam()) { app.innerHTML = '<div class="ktf-wrap"><div class="ktf-panel"><p class="ktf-empty">Only the King team can see reports.</p></div></div>'; return; }
    const { data } = await sb.from('reports').select('*, reporter:profiles!reporter_id(username,display_name)').eq('resolved', false).order('created_at', { ascending: false });
    app.innerHTML = '<div class="ktf-wrap"><nav class="ktf-crumbs"><a href="forum.html">Forum</a> / Reports</nav><div class="ktf-panel"><div class="ktf-head"><div><p class="ktf-eyebrow">King Team</p><h1 class="ktf-h2">Open reports</h1></div></div>' +
      '<ul class="ktf-topics">' + ((data || []).length ? data.map(r => '<li class="ktf-topic"><span style="padding:18px 28px;flex:1"><span class="ktf-ttl"><span class="ktf-tag">' + esc(r.target_type) + ' #' + r.target_id + '</span>' + esc(r.reason) + '</span>' +
        '<span class="ktf-meta">by @' + esc(r.reporter ? r.reporter.username : '?') + ' · ' + ago(r.created_at) + (r.target_type !== 'chat' ? ' · <a href="topic.html?id=' + r.target_id + '">open</a>' : '') + '</span></span>' +
        '<button class="ktf-btn ghost small" data-r="' + r.id + '" style="margin-right:24px">Resolved</button></li>').join('') : '<li class="ktf-empty">Nothing to review. The kingdom is calm.</li>') + '</ul></div></div>';
    app.querySelectorAll('[data-r]').forEach(b => b.onclick = async () => {
      const { error } = await sb.from('reports').update({ resolved: true }).eq('id', Number(b.dataset.r));
      if (error) toast(niceErr(error), true); else b.closest('li').remove();
    });
  }

  // ---------- topic.html: thread ----------
  async function topicPage(app) {
    const id = Number(qs.get('id'));
    await loadCats();
    const { data: t } = await sb.from('topics').select('*,' + AUTH).eq('id', id).maybeSingle();
    if (!t) { app.innerHTML = '<div class="ktf-wrap"><div class="ktf-panel"><p class="ktf-empty">This topic does not exist or was removed. <a href="forum.html">Back to the forum</a></p></div></div>'; return; }
    document.title = t.title + ' · King Forum';
    const c = catById(t.category_id);
    const posts = new Map();
    const mineT = me && t.author_id === me.id;
    app.innerHTML = '<div class="ktf-wrap"><nav class="ktf-crumbs"><a href="community.html#join">Community</a> / <a href="forum.html">Forum</a> / <a href="forum.html?c=' + esc(c.slug) + '">' + esc(c.name) + '</a></nav>' +
      '<div class="ktf-panel"><div class="ktf-bar ktf-account"></div><article class="ktf-op" id="ktf-op"></article><div class="ktf-label"><span id="ktf-rc"></span></div><div id="ktf-posts"></div><div class="ktf-compose" id="ktf-reply"></div></div></div>';
    app.addEventListener('click', onAccountClick); renderAccount();
    const op = $('#ktf-op', app);
    function paintOp() {
      op.innerHTML = '<h1 class="ktf-h2">' + (t.pinned ? '<span class="ktf-tag pin">Pinned</span>' : '') + (t.solved ? '<span class="ktf-tag ok">Solved</span>' : '') + (t.locked ? '<span class="ktf-tag">Locked</span>' : '') + esc(t.title) + '</h1>' +
        '<div class="ktf-post' + (t.author && t.author.role === 'team' ? ' team' : '') + '">' + avatar(t.author) + '<div class="ktf-bubble"><div class="ktf-mhead">' + who(t.author) + '<time>' + ago(t.created_at) + (t.edited_at ? ' · edited' : '') + '</time></div>' +
        '<div class="ktf-mbody" id="ktf-opbody">' + md(t.body) + '</div><div class="ktf-acts open">' +
        (mineT ? '<button data-t="edit">Edit</button><button data-t="solved">' + (t.solved ? 'Mark unsolved' : 'Mark solved') + '</button>' : '') +
        (isTeam() ? '<button data-t="pin">' + (t.pinned ? 'Unpin' : 'Pin') + '</button><button data-t="lock">' + (t.locked ? 'Unlock' : 'Lock') + '</button>' + (mineT ? '' : '<button data-t="solved">' + (t.solved ? 'Mark unsolved' : 'Mark solved') + '</button>') : '') +
        ((mineT || isTeam()) ? '<button data-t="del">Delete topic</button>' : '') + ((me && !mineT) ? '<button data-t="report">Report</button>' : '') + '</div></div></div>';
    }
    paintOp();
    op.addEventListener('click', async e => {
      const b = e.target.closest('button[data-t]'); if (!b) return; const a = b.dataset.t;
      if (a === 'report') return report('topic', t.id);
      if (a === 'del') { if (!await ask('Delete this topic and all its replies?', { ok: 'Delete' })) return; const { error } = await sb.from('topics').delete().eq('id', t.id); if (error) return toast(niceErr(error), true); location.href = 'forum.html?c=' + c.slug; return; }
      if (a === 'edit') return editBox($('#ktf-opbody', op), t.body, async body => { const { error } = await sb.from('topics').update({ body }).eq('id', t.id); if (error) throw error; t.body = body; t.edited_at = new Date().toISOString(); paintOp(); });
      const patch = a === 'pin' ? { pinned: !t.pinned } : a === 'lock' ? { locked: !t.locked } : { solved: !t.solved };
      const { error } = await sb.from('topics').update(patch).eq('id', t.id);
      if (error) toast(niceErr(error), true); else { Object.assign(t, patch); paintOp(); paintReplyBox(); }
    });
    const list = $('#ktf-posts', app);
    const row = p => {
      const mine = me && p.author_id === me.id, au = people.get(p.author_id);
      return '<div class="ktf-post' + (au && au.role === 'team' ? ' team' : '') + (p.is_answer ? ' answer' : '') + '" data-id="' + p.id + '">' + avatar(au) + '<div class="ktf-bubble"><div class="ktf-mhead">' + who(au) +
        '<time>' + ago(p.created_at) + (p.edited_at ? ' · edited' : '') + '</time>' + (p.is_answer ? '<span class="ktf-tag ok">Answer</span>' : '') + '</div><div class="ktf-mbody">' + md(p.body) + '</div><div class="ktf-acts open">' +
        ((mineT || isTeam()) ? '<button data-p="answer">' + (p.is_answer ? 'Not the answer' : 'Mark as answer') + '</button>' : '') +
        (mine ? '<button data-p="edit">Edit</button>' : '') + ((mine || isTeam()) ? '<button data-p="del">Delete</button>' : '') + ((me && !mine) ? '<button data-p="report">Report</button>' : '') + '</div></div></div>';
    };
    function paintPosts(stick) {
      const all = [...posts.values()].sort((a, b) => a.id - b.id);
      list.innerHTML = all.map(row).join('');
      $('#ktf-rc', app).textContent = all.length === 1 ? '1 reply' : all.length + ' replies';
      if (stick) list.lastElementChild && list.lastElementChild.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    const { data: ps } = await sb.from('posts').select('*').eq('topic_id', id).order('created_at');
    for (const p of ps || []) posts.set(p.id, p);
    await Promise.all([...new Set([...posts.values()].map(p => p.author_id))].map(person));
    paintPosts(false);
    sb.channel('topic-' + id).on('postgres_changes', { event: '*', schema: 'public', table: 'posts', filter: 'topic_id=eq.' + id }, async ev => {
      if (ev.eventType === 'DELETE') posts.delete(ev.old.id); else { await person(ev.new.author_id); posts.set(ev.new.id, ev.new); }
      paintPosts(ev.eventType === 'INSERT');
    }).subscribe();
    list.addEventListener('click', async e => {
      const b = e.target.closest('button[data-p]'); if (!b) return;
      const pid = Number(b.closest('.ktf-post').dataset.id), p = posts.get(pid), a = b.dataset.p;
      if (a === 'report') return report('post', pid);
      if (a === 'del') { if (!await ask('Delete this reply?', { ok: 'Delete' })) return; const { error } = await sb.from('posts').delete().eq('id', pid); if (error) return toast(niceErr(error), true); posts.delete(pid); return paintPosts(false); }
      if (a === 'edit') return editBox(b.closest('.ktf-bubble').querySelector('.ktf-mbody'), p.body, async body => { const { error } = await sb.from('posts').update({ body }).eq('id', pid); if (error) throw error; p.body = body; p.edited_at = new Date().toISOString(); paintPosts(false); });
      if (a === 'answer') {
        const { error } = await sb.from('posts').update({ is_answer: !p.is_answer }).eq('id', pid);
        if (error) return toast(niceErr(error), true);
        p.is_answer = !p.is_answer;
        if (p.is_answer && !t.solved) { const r = await sb.from('topics').update({ solved: true }).eq('id', t.id); if (!r.error) { t.solved = true; paintOp(); } }
        paintPosts(false);
      }
    });
    const reply = $('#ktf-reply', app);
    function paintReplyBox() {
      if (t.locked && !isTeam()) { reply.innerHTML = '<p class="ktf-muted">This topic is locked. Start a new topic if you need more help.</p>'; return; }
      if (!me) { reply.innerHTML = '<p class="ktf-muted"><button class="ktf-btn small" data-act="signin">Sign in to reply</button></p>'; reply.onclick = onAccountClick; return; }
      if (!canPost()) { reply.innerHTML = '<p class="ktf-muted">Your account cannot post right now.</p>'; return; }
      reply.innerHTML = '<form><textarea class="ktf-in" rows="5" minlength="2" maxlength="20000" required placeholder="Write a reply. Put code and errors between ``` marks."></textarea><div class="ktf-row"><button class="ktf-btn">Post reply</button></div></form>';
      const f = $('form', reply);
      f.onsubmit = async e => {
        e.preventDefault();
        const body = $('textarea', f).value.trim(); if (body.length < 2) return;
        const { data, error } = await sb.from('posts').insert({ topic_id: id, author_id: me.id, body }).select().single();
        if (error) return toast(niceErr(error), true);
        $('textarea', f).value = ''; people.set(me.id, profile); posts.set(data.id, data); paintPosts(true);
      };
    }
    paintReplyBox();
  }

  function editBox(target, text, save) {
    const old = target.innerHTML;
    target.innerHTML = '<form><textarea class="ktf-in" rows="6" maxlength="20000">' + esc(text) + '</textarea><div class="ktf-row"><button class="ktf-btn small">Save</button><button type="button" class="ktf-btn ghost small">Cancel</button></div></form>';
    const f = $('form', target);
    $('button[type=button]', f).onclick = () => target.innerHTML = old;
    f.onsubmit = async e => { e.preventDefault(); try { await save($('textarea', f).value.trim()); toast('Saved'); } catch (err) { toast(niceErr(err), true); } };
  }

  // ---------- start ----------
  async function start() {
    if (!ON) {                                 // not configured yet: keep the "opening soon" design
      const app = $('#kt-app');
      if (app) app.innerHTML = '<div class="ktf-wrap"><div class="ktf-panel"><div class="ktf-head"><div><p class="ktf-eyebrow">The King Forum</p><h1 class="ktf-h2">Opening soon.</h1><p class="ktf-muted">The forum opens with the King OS beta. <a href="index.html#waitlist">Get notified</a>.</p></div></div></div></div>';
      return;
    }
    try {
      await loadMe();
      sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_IN' || ev === 'SIGNED_OUT') { const was = !!me; loadMe().then(() => { if (was !== !!me) location.reload(); }); } });
      if (PAGE === 'community') {
        const sec = $('#join');
        if (sec) {
          sec.innerHTML = '<div class="ktf-panel rv" id="ktf-forum"></div><div class="ktf-panel" id="ktf-lounge" style="margin-top:28px"></div>';
          await Promise.all([forumPanel($('#ktf-forum')), lounge($('#ktf-lounge'))]);
        }
      } else if (PAGE === 'forum') await forumPage($('#kt-app'));
      else if (PAGE === 'topic') await topicPage($('#kt-app'));
    } catch (e) {
      console.error(e);
      toast('The forum is having trouble connecting. Try again in a moment.', true);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
