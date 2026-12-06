/* engage.js: sign-up and "keep reading" helpers for articles, category pages and the quiz.
   - sign-up cards inside the page (middle and end of an article, quiz result)
   - a small, dismissible slide-in that never covers the page and never blocks leaving
   - "Keep reading" suggestions and the 60-second quiz, so there is always a next step
   - a one-tap "What should we write next?" survey (a count per fixed topic, nothing personal)
     followed by a polite "share this" ask. Sharing is never required to vote or to read.
   - a reading-progress line
   - GA4 events: newsletter_view/submit/success/error per placement, and engaged_30s/60s/120s
     (time the page was really in use). The daily Funnel Check reads this file's markers.
   Does nothing harmful if Analytics is blocked. Subscribers see no sign-up boxes. */
(function () {
  'use strict';
  var EP = 'https://admin-auth.info-myaitoolbox.workers.dev/subscribe';
  var path = location.pathname;
  var isArticle = /\/articles\/[^\/]+\.html$/.test(path);
  var isCategory = /\/categories\/[^\/]+\.html$/.test(path);
  var isQuiz = /\/quiz\.html$/.test(path);
  var API = EP.replace(/\/subscribe$/, '');
  var up = (isArticle || isCategory) ? '../' : '';
  var kind = isArticle ? 'article' : isCategory ? 'category' : 'quiz';

  function trk(n, p) { try { if (window.trk) window.trk(n, p); else if (typeof gtag === 'function') gtag('event', n, p || {}); } catch (e) {} }
  function isMember() { try { return parseInt(localStorage.getItem('pf_sub') || '0') > Date.now(); } catch (e) { return false; } }
  function el(tag, attrs, html) { var n = document.createElement(tag); for (var k in attrs || {}) n.setAttribute(k, attrs[k]); if (html != null) n.innerHTML = html; return n; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  var css = '' +
    '.eg-bar{position:fixed;left:0;top:0;height:3px;width:0;background:var(--primary,#1a56db);z-index:60;transition:width .15s linear}' +
    '.eg-card{max-width:640px;margin:34px auto;padding:26px 26px 22px;border-radius:18px;background:linear-gradient(135deg,#eaf1ff,#f6f0ff);border:1px solid #c9d9f5;font-family:inherit;color:#0d1f3c;box-shadow:0 14px 34px -22px rgba(26,86,219,.6)}' +
    '.eg-card h3,.eg-slide h3{margin:0 0 6px;font-size:20px;line-height:1.25;font-weight:700;color:#0d1f3c;text-wrap:balance}' +
    '.eg-card p,.eg-slide p{margin:0 0 14px;font-size:14px;line-height:1.55;color:#33466b;text-wrap:pretty}' +
    '.eg-form{display:grid;grid-template-columns:1fr 1.4fr auto;gap:8px}' +
    '.eg-form input{min-height:46px;padding:0 14px;border:1px solid #b9c9ea;border-radius:12px;font:inherit;font-size:14px;background:#fff;color:#0d1f3c;min-width:0}' +
    '.eg-form input:focus-visible{outline:2px solid #1a56db;outline-offset:1px}' +
    '.eg-form button,.eg-btn{min-height:46px;padding:0 20px;border:0;border-radius:12px;background:#1a56db;color:#fff;font:inherit;font-size:14px;font-weight:600;cursor:pointer;white-space:nowrap}' +
    '.eg-form button:hover,.eg-btn:hover{background:#1646b8}.eg-form button[disabled]{opacity:.7;cursor:wait}' +
    '.eg-msg{min-height:20px;margin-top:8px;font-size:13px;color:#33466b}.eg-msg.bad{color:#b91c1c}.eg-small{font-size:12px;color:#5c7799;margin:8px 0 0}' +
    '.eg-hp{position:absolute;left:-9999px;width:1px;height:1px;opacity:0}' +
    '.eg-next{max-width:900px;margin:34px auto;font-family:inherit}.eg-next h3{font-size:18px;margin:0 0 12px;color:#0d1f3c}' +
    '.eg-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px}' +
    '.eg-tile{display:flex;flex-direction:column;border:1px solid #c9d9f5;border-radius:14px;background:#fff;overflow:hidden;text-decoration:none;color:#0d1f3c;transition:transform .15s,box-shadow .15s}' +
    '.eg-tile:hover{transform:translateY(-2px);box-shadow:0 12px 26px -16px rgba(26,86,219,.6)}' +
    '.eg-tile img{width:100%;height:120px;object-fit:cover;background:#dbeafe}.eg-tile div{padding:12px 14px 14px;font-size:14px;line-height:1.4;font-weight:600}.eg-tile small{display:block;margin-top:4px;font-weight:400;color:#5c7799;font-size:12px}' +
    '.eg-quiz{background:linear-gradient(135deg,#2e1065,#6d28d9);color:#fff;justify-content:center}.eg-quiz div{font-size:16px}.eg-quiz small{color:#e9ddff}' +
    '.eg-slide{position:fixed;right:18px;bottom:18px;width:min(380px,calc(100vw - 24px));padding:18px 18px 14px;border-radius:18px;background:#fff;border:1px solid #c9d9f5;box-shadow:0 22px 50px -18px rgba(13,31,60,.55);z-index:70;font-family:inherit;transform:translateY(130%);transition:transform .35s cubic-bezier(.2,.8,.2,1)}' +
    '.eg-slide.on{transform:none}.eg-slide h3{font-size:16px;padding-right:26px}.eg-slide p{font-size:13px;margin-bottom:10px}' +
    '.eg-slide .eg-form{grid-template-columns:1fr auto}.eg-slide .eg-form input[name=FIRSTNAME]{display:none}' +
    '.eg-x{position:absolute;right:8px;top:8px;width:34px;height:34px;border:0;border-radius:50%;background:transparent;font-size:20px;line-height:1;color:#5c7799;cursor:pointer}.eg-x:hover{background:#eef3fc}' +
    '.eg-ask{max-width:640px;margin:34px auto;padding:24px 26px;border-radius:18px;background:#fff;border:1px solid #c9d9f5;font-family:inherit;color:#0d1f3c;box-shadow:0 14px 34px -26px rgba(26,86,219,.6)}' +
    '.eg-ask h3{margin:0 0 4px;font-size:19px;line-height:1.3;font-weight:700;text-wrap:balance}.eg-ask p{margin:0 0 14px;font-size:13.5px;color:#33466b;line-height:1.55}' +
    '.eg-chips{display:flex;flex-wrap:wrap;gap:8px}.eg-chip{min-height:44px;padding:0 16px;border-radius:999px;border:1px solid #b9c9ea;background:#f4f8ff;color:#0d1f3c;font:inherit;font-size:13.5px;font-weight:600;cursor:pointer}' +
    '.eg-chip:hover{background:#dbeafe;border-color:#1a56db}.eg-chip:focus-visible,.eg-share a:focus-visible,.eg-share button:focus-visible{outline:2px solid #1a56db;outline-offset:2px}.eg-chip[disabled]{opacity:.6;cursor:wait}' +
    '.eg-thanks{font-size:14px;font-weight:600;color:#14532d;margin:0 0 14px}' +
    '.eg-share{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.eg-share a,.eg-share button{min-height:42px;display:inline-flex;align-items:center;padding:0 16px;border-radius:999px;border:1px solid #b9c9ea;background:#fff;color:#0d1f3c;font:inherit;font-size:13.5px;font-weight:600;text-decoration:none;cursor:pointer}' +
    '.eg-share a:hover,.eg-share button:hover{background:#eaf1ff;border-color:#1a56db}.eg-share .eg-primary{background:#1a56db;border-color:#1a56db;color:#fff}.eg-share .eg-primary:hover{background:#1646b8}' +
    '@media (max-width:640px){.eg-ask{margin:26px 12px;padding:20px 18px}.eg-form{grid-template-columns:1fr}.eg-slide{right:8px;left:8px;bottom:68px;width:auto}.eg-slide .eg-form{grid-template-columns:1fr auto}.eg-card{margin:26px 12px;padding:22px 18px}.eg-next{margin:26px 12px}}' +
    '@media (prefers-reduced-motion:reduce){.eg-slide,.eg-tile,.eg-bar{transition:none}}';

  function style() { document.head.appendChild(el('style', { 'data-engage': '1' }, css)); }

  /* ---------- sign-up ---------- */
  function signup(placement, heading, sub, compact) {
    var id = 'eg' + Math.random().toString(36).slice(2, 7);
    var box = el('div', { class: compact ? 'eg-slide' : 'eg-card', 'data-placement': placement });
    box.innerHTML = (compact ? '<button type="button" class="eg-x" aria-label="Close">&times;</button>' : '') +
      '<h3>' + esc(heading) + '</h3><p>' + esc(sub) + '</p>' +
      '<form class="eg-form" novalidate>' +
      '<input type="text" name="FIRSTNAME" placeholder="First name" autocomplete="given-name" aria-label="First name">' +
      '<input type="email" name="EMAIL" placeholder="your@email.com" autocomplete="email" required aria-label="Email address">' +
      '<input class="eg-hp" type="text" name="email_address_check" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<button type="submit">Send me the picks</button></form>' +
      '<div class="eg-msg" role="status" aria-live="polite"></div>' +
      '<p class="eg-small">Free. No spam. Unsubscribe any time. Your email stays private.</p>';
    var form = box.querySelector('form'), msg = box.querySelector('.eg-msg'), btn = form.querySelector('button');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = form.EMAIL.value.trim();
      msg.className = 'eg-msg';
      if (!/^\S+@\S+\.\S{2,}$/.test(email)) { msg.className = 'eg-msg bad'; msg.textContent = 'Please check the email address.'; form.EMAIL.focus(); return; }
      btn.disabled = true; btn.textContent = 'Sending...';
      trk('newsletter_submit', { placement: placement });
      var fd = new FormData();
      fd.append('EMAIL', email);
      if (form.FIRSTNAME.value.trim()) fd.append('FIRSTNAME', form.FIRSTNAME.value.trim());
      fd.append('email_address_check', form.email_address_check.value);
      fd.append('src', placement);
      fetch(EP, { method: 'POST', body: fd, mode: 'cors' }).then(function (r) { return r.json(); }).then(function (d) {
        if (!d || !d.success) throw new Error('no');
        try {
          localStorage.setItem('pf_sub', String(Date.now() + 365 * 864e5)); localStorage.setItem('pf_email', email); localStorage.setItem('tut_subscribed', '1');
        } catch (x) {}
        trk('newsletter_success', { placement: placement }); trk('generate_lead', { placement: placement });
        document.querySelectorAll('.eg-card,.eg-slide').forEach(function (c) { if (c !== box) c.remove(); });
        box.innerHTML = '<h3>You are in. Welcome!</h3><p>Your first picks arrive this Friday. While you wait, here is something worth a minute:</p>' +
          '<a class="eg-btn" style="display:inline-flex;align-items:center;text-decoration:none" href="' + up + 'quiz.html">Take the 60-second AI personality quiz</a>';
        box.classList.add('on');
      }).catch(function () {
        trk('newsletter_error', { placement: placement });
        btn.disabled = false; btn.textContent = 'Send me the picks';
        msg.className = 'eg-msg bad'; msg.textContent = 'That did not go through. Please check your connection and try again.';
      });
    });
    if (compact) box.querySelector('.eg-x').addEventListener('click', function () {
      try { localStorage.setItem('eg_bar_off', String(Date.now() + 7 * 864e5)); } catch (x) {}
      box.classList.remove('on'); setTimeout(function () { box.remove(); }, 400); trk('newsletter_dismiss', { placement: placement });
    });
    box.addEventListener('keydown', function (e) { if (e.key === 'Escape' && compact) box.querySelector('.eg-x').click(); });
    var seen = false;
    if (!compact && 'IntersectionObserver' in window) new IntersectionObserver(function (es, o) { es.forEach(function (x) { if (x.isIntersecting && !seen) { seen = true; trk('newsletter_view', { placement: placement }); o.disconnect(); } }); }, { threshold: 0.6 }).observe(box);
    return box;
  }

  /* ---------- "what next?" survey and share ask ---------- */
  var THEMES = [['writing', 'Writing & content'], ['video', 'Video, audio & podcasts'], ['seo', 'SEO & marketing'], ['automation', 'Automation & productivity'],
    ['design', 'Design & images'], ['money', 'Making money with AI'], ['study', 'Research & study'], ['business', 'Small business & freelancing']];

  function shareRow(placement) {
    var url = location.origin + path, title = (document.querySelector('.post-title') || {}).textContent || document.title;
    var link = function (src) { return url + '?utm_source=' + src + '&utm_medium=share&utm_campaign=reader_share'; };
    var wrap = el('div', { class: 'eg-share' });
    var add = function (node, method) { node.addEventListener('click', function () { trk('share_click', { method: method, placement: placement }); }); wrap.appendChild(node); };
    if (navigator.share) {
      var n = el('button', { type: 'button', class: 'eg-primary' }, 'Share');
      n.addEventListener('click', function () { navigator.share({ title: title, url: link('native') }).catch(function () {}); }); add(n, 'native');
    }
    [['whatsapp', 'WhatsApp', 'https://wa.me/?text=' + encodeURIComponent(title + ' ' + link('whatsapp'))],
     ['x', 'X', 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(title) + '&url=' + encodeURIComponent(link('x'))],
     ['linkedin', 'LinkedIn', 'https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(link('linkedin'))],
     ['facebook', 'Facebook', 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(link('facebook'))]
    ].forEach(function (x) { add(el('a', { href: x[2], target: '_blank', rel: 'noopener noreferrer' }, x[1]), x[0]); });
    var cp = el('button', { type: 'button' }, 'Copy link');
    cp.addEventListener('click', function () {
      var done = function () { cp.textContent = 'Copied'; setTimeout(function () { cp.textContent = 'Copy link'; }, 2000); };
      if (navigator.clipboard) navigator.clipboard.writeText(link('copy_link')).then(done, function () {}); else { var t = el('textarea', {}); t.value = link('copy_link'); document.body.appendChild(t); t.select(); try { document.execCommand('copy'); done(); } catch (e) {} t.remove(); }
    }); add(cp, 'copy_link');
    return wrap;
  }

  function askBlock(anchor) {
    var voted = 0; try { voted = parseInt(localStorage.getItem('eg_voted') || '0'); } catch (e) {}
    var box = el('section', { class: 'eg-ask', 'aria-label': 'Tell us what to write next' });
    /* sits just above the sign-up card, so the order is: survey, share, sign-up */
    var place = function () { var t = document.querySelector('.eg-card[data-placement$="_end"]') || anchor; t.parentNode.insertBefore(box, t); };
    var shareAsk = function (lead) {
      box.innerHTML = (lead ? '<p class="eg-thanks">' + lead + '</p>' : '') + '<h3>Know someone who would like this?</h3><p>If this article helped, send it to one person. Sharing is how this site grows, with no ads.</p>';
      box.appendChild(shareRow('reader_ask'));
    };
    if (voted > Date.now()) { shareAsk(''); place(); return; }
    /* only offer the survey if the counting service is switched on, so a vote is never lost */
    fetch(API + '/survey/top').then(function (r) { return r.json(); }).then(function (d) {
      if (!d || !d.ok) throw new Error('off');
      box.innerHTML = '<h3>What should we write next?</h3><p>Tap one topic. It takes one second, and the most-picked topics get written first.</p><div class="eg-chips" role="group" aria-label="Topics"></div><div class="eg-msg" role="status" aria-live="polite"></div>';
      var chips = box.querySelector('.eg-chips');
      THEMES.forEach(function (t) {
        var b = el('button', { type: 'button', class: 'eg-chip', 'data-theme': t[0] }, esc(t[1]));
        b.addEventListener('click', function () {
          chips.querySelectorAll('button').forEach(function (x) { x.disabled = true; });
          var fd = new FormData(); fd.append('theme', t[0]);
          fetch(API + '/survey', { method: 'POST', body: fd, mode: 'cors' }).then(function (r) { return r.json(); }).then(function (res) {
            if (!res || !res.ok) throw new Error('no');
            try { localStorage.setItem('eg_voted', String(Date.now() + 30 * 864e5)); } catch (x) {}
            trk('survey_vote', { theme: t[0], page_type: kind });
            shareAsk('Thank you! We will write more about ' + esc(t[1].toLowerCase()) + '.');
          }).catch(function () {
            chips.querySelectorAll('button').forEach(function (x) { x.disabled = false; });
            var m = box.querySelector('.eg-msg'); m.className = 'eg-msg bad'; m.textContent = 'That did not go through. Please try again.';
          });
        });
        chips.appendChild(b);
      });
      place(); trk('survey_view', { page_type: kind });
    }).catch(function () { shareAsk(''); place(); });
  }

  /* ---------- keep reading ---------- */
  function keepReading(anchor) {
    var wrap = el('section', { class: 'eg-next', 'aria-label': 'Keep reading' }, '<h3>Keep reading</h3><div class="eg-grid"></div>');
    var grid = wrap.firstChild.nextSibling;
    grid.appendChild(el('a', { class: 'eg-tile eg-quiz', href: up + 'quiz.html' }, '<div>Which AI personality are you?<small>8 quick questions. Under 60 seconds. Get your tool stack.</small></div>'));
    anchor.parentNode.insertBefore(wrap, anchor.nextSibling);
    fetch(up + 'data/articles-latest.json').then(function (r) { return r.json(); }).then(function (d) {
      var here = path.split('/').pop(), list = (d.articles || []).filter(function (a) { return a.href.split('/').pop() !== here; }).slice(0, 3);
      list.forEach(function (a) {
        grid.insertBefore(el('a', { class: 'eg-tile', href: up + a.href }, (a.img ? '<img loading="lazy" alt="" src="' + esc(a.img) + '">' : '') + '<div>' + esc(a.title) + '<small>' + esc(a.cat || '') + (a.date ? ' &middot; ' + esc(a.date) : '') + '</small></div>'), grid.lastChild);
      });
    }).catch(function () {});
  }

  /* ---------- time on page (visible and in use) ---------- */
  function engagedTime() {
    var secs = 0, last = Date.now(), marks = { 30: 0, 60: 0, 120: 0 };
    ['scroll', 'mousemove', 'keydown', 'touchstart', 'click'].forEach(function (ev) { addEventListener(ev, function () { last = Date.now(); }, { passive: true }); });
    setInterval(function () {
      if (document.hidden || Date.now() - last > 20000) return;
      secs++;
      for (var m in marks) if (!marks[m] && secs >= +m) { marks[m] = 1; trk('engaged_' + m + 's', { page_type: kind }); }
    }, 1000);
    return function () { return secs; };
  }

  function init() {
    if (document.getElementById('eg-off')) return;
    style();
    var spent = engagedTime();
    var member = isMember();

    if (isArticle || isCategory) {
      var bar = el('div', { class: 'eg-bar', 'aria-hidden': 'true' }); document.body.appendChild(bar);
      addEventListener('scroll', function () { var h = document.documentElement; bar.style.width = Math.min(100, (h.scrollTop / Math.max(1, h.scrollHeight - innerHeight)) * 100) + '%'; }, { passive: true });
    }

    var body = document.querySelector('.post-body');
    var end = body ? (body.parentNode.querySelector('.share-row') || body) : document.querySelector('footer');
    if (body && !member) {
      var heads = body.querySelectorAll('h2,h3');
      var mid = heads.length >= 3 ? heads[Math.floor(heads.length / 2)] : (body.querySelectorAll('p')[3] || null);
      if (mid) mid.parentNode.insertBefore(signup(kind + '_mid', 'Want picks like these in your inbox?', 'Every Friday: 5 hand-picked AI tools, 1 honest comparison and 1 time-saving tip. Free forever.'), mid);
    }
    if (isArticle && end) askBlock(end);
    if (end && !member) end.parentNode.insertBefore(signup(kind + '_end', 'Get the best new AI tools every Friday', 'Five hand-picked tools, one honest comparison and one tip that saves real time. Free, and easy to leave any time.'), end);
    if (body && end) keepReading(end);

    if ((isArticle || isCategory) && !member) {
      var off = 0; try { off = parseInt(localStorage.getItem('eg_bar_off') || '0'); } catch (e) {}
      if (off < Date.now()) {
        var shown = false;
        var tryShow = function () {
          if (shown || isMember() || document.hidden) return;
          var inline = document.querySelector('.eg-card[data-placement$="_end"]');
          if (inline) { var r = inline.getBoundingClientRect(); if (r.top < innerHeight && r.bottom > 0) return; }
          shown = true;
          var s = signup(kind + '_slide', 'Enjoying this? Get the Friday picks', 'Five hand-picked AI tools, free.', true);
          s.setAttribute('role', 'complementary'); s.setAttribute('aria-label', 'Newsletter sign-up');
          document.body.appendChild(s); requestAnimationFrame(function () { s.classList.add('on'); }); trk('newsletter_view', { placement: kind + '_slide' });
        };
        var t = setInterval(function () {
          var h = document.documentElement, p = (h.scrollTop + innerHeight) / Math.max(1, h.scrollHeight);
          if (spent() >= 20 && p > 0.4) { clearInterval(t); tryShow(); }
        }, 1500);
      }
    }

    if (isQuiz && !member) {
      var wrap = document.getElementById('r-wrap');
      if (wrap) new MutationObserver(function (_, o) {
        var first = wrap.querySelector('.r-section');
        if (first && !wrap.querySelector('.eg-card')) { o.disconnect(); first.parentNode.insertBefore(signup('quiz_result', 'Send me my AI tool stack', 'Get your matching tools and five new hand-picked ones every Friday. Free.'), first); }
      }).observe(wrap, { childList: true });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
