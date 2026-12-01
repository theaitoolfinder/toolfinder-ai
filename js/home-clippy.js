/* ── Clippy Chatbot Logic ── */
(function(){
  'use strict';

  // ── Gemini AI integration ──
  const TEZA_WORKER_URL = 'https://teza-ai.info-myaitoolbox.workers.dev';
  const _cbHistory = []; // conversation memory

  async function cbAskGemini(userText) {
    if (!TEZA_WORKER_URL) return null;
    _cbHistory.push({ role: 'user', text: userText });
    const typingEl = cbTypingIndicator();
    try {
      const resp = await fetch(TEZA_WORKER_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: _cbHistory.slice(-10) }),
      });
      typingEl.remove();
      if (!resp.ok) throw new Error('Worker error');
      const data = await resp.json();
      if (data.text) {
        _cbHistory.push({ role: 'model', text: data.text });
        cbBotMsg(data.text);
        // ── Groq console proof ──
        if (data._meta) {
          console.log('%c[Teza] ⚡ Powered by Groq', 'color:#f55036;font-weight:bold',
            '\nModel:', data._meta.model,
            '\nTokens used:', data._meta.tokens,
            '\nFinish reason:', data._meta.finish);
        }
        return true;
      }
    } catch(e) {
      typingEl.remove();
    }
    return null;
  }

  const GREETINGS = [
    "Hey! I'm **Teza** ✨ — your AI tools guide. I know 500+ tools and can find, explain, or compare any of them. What are you working on?",
    "Hi there! 👋 I'm **Teza**, your go-to for AI tool recommendations. Ask me about a specific tool, compare two, or just tell me what you need help with.",
    "Hey! **Teza** here ✨ — I live and breathe AI tools. Tell me what you're trying to do and I'll point you to the right ones.",
  ];

  /* ── Toggle open/close ── */
  window.cbToggle = function() {
    const btn = document.getElementById('cb-btn');
    const win = document.getElementById('cb-win');
    const isOpen = win.classList.toggle('open');
    btn.classList.toggle('open', isOpen);
    if (isOpen) {
      if (!document.getElementById('cb-msgs').children.length) {
        const _loggedIn = getUser() || localStorage.getItem('myai_chat_gate') === '1';
        if (_loggedIn) {
          // Already a member — show personalized greeting
          const savedName = (getUser()?.name) || localStorage.getItem('myai_chat_name');
          const greet = savedName
            ? `Hey ${savedName}! 👋 Welcome back — 500+ AI tools at your fingertips. What are you working on today?`
            : GREETINGS[Math.floor(Math.random() * GREETINGS.length)];
          cbBotMsg(greet);
          setTimeout(() => document.getElementById('cb-input').focus(), 320);
        } else {
          // First-time visitor — show Brevo subscription gate
          cbShowGate();
        }
      } else {
        setTimeout(() => document.getElementById('cb-input').focus(), 320);
      }
    }
  };

  /* ── Quick chip clicked ── */
  window.cbQuick = function(q) {
    document.getElementById('cb-input').value = q;
    cbSend();
  };

  /* ── Send user message ── */
  window.cbSend = function() {
    if (window._cbGateActive) return;
    const inp = document.getElementById('cb-input');
    const q = inp.value.trim();
    if (!q) return;
    cbUserMsg(q);
    inp.value = '';
    // Hide chips after first message — frees up space
    const chipsEl = document.getElementById('cb-chips');
    if (chipsEl) chipsEl.style.display = 'none';
    const typing = cbTypingIndicator();
    setTimeout(() => { typing.remove(); cbProcess(q); }, 650 + Math.random() * 450);
  };

  /* ── Fuzzy tool lookup by name ── */
  function findTool(name) {
    const n = name.toLowerCase().trim();
    const pool = typeof TOOLS !== 'undefined' ? TOOLS : [];
    return pool.find(t => t.name.toLowerCase() === n)
      || pool.find(t => t.name.toLowerCase().startsWith(n) || n.startsWith(t.name.toLowerCase()))
      || pool.find(t => t.name.toLowerCase().includes(n) || n.includes(t.name.toLowerCase()))
      || null;
  }

  /* ── Live fetch from AI tool website ── */
  function isSpecificToolQ(ql) {
    return /pric|cost|plan|free trial|subscript|worth|how (to|does|do)\b|get started|api\b|integrat|feature|tutorial|review\b|alternative/.test(ql);
  }

  async function fetchToolPage(tool) {
    const key = 'bean_lv_' + tool.domain;
    try { const c = sessionStorage.getItem(key); if (c) return JSON.parse(c); } catch(e) {}
    try {
      const proxy = 'https://api.allorigins.win/get?url=' + encodeURIComponent('https://' + tool.domain);
      const resp = await fetch(proxy, { signal: AbortSignal.timeout(7000) });
      if (!resp.ok) return null;
      const data = await resp.json();
      const html = data.contents || '';
      const dm = html.match(/<meta[^>]+(?:name=["']description["']|property=["']og:description["'])[^>]+content=["']([^"']{20,400})["']/i)
              || html.match(/<meta[^>]+content=["']([^"']{20,400})["'][^>]+(?:name=["']description["']|property=["']og:description["'])/i);
      const desc = dm ? dm[1].trim() : '';
      const pm = (html.match(/(?:\$\s*\d+(?:\.\d+)?\s*(?:\/\s*(?:mo(?:nth)?|yr|year|user)|per\s+(?:month|year|user))|Free\s+(?:plan|tier|forever))/gi) || []);
      const pricingHint = [...new Set(pm)].slice(0, 4).join(' · ');
      const result = { desc, pricingHint, ok: !!desc };
      try { sessionStorage.setItem(key, JSON.stringify(result)); } catch(e) {}
      return result;
    } catch(e) { return null; }
  }

  function showToolInfo(t, ql) {
    cbToolDetail(t);
    if (isSpecificToolQ(ql)) {
      fetchToolPage(t).then(live => {
        if (!live || !live.ok || !live.desc || live.desc.length < 30) return;
        // Don't show if it's basically the same as what we already have
        const overlap = live.desc.toLowerCase().slice(0,60) === (t.tag||'').toLowerCase().slice(0,60);
        if (overlap) return;
        const priceNote = live.pricingHint ? `\n\n💵 **Pricing spotted:** ${live.pricingHint}` : '';
        cbBotMsg(`📡 **From ${t.name}'s website:**\n${live.desc}${priceNote}`);
      }).catch(() => {});
    }
  }

  /* ── Needs → feature bullet map ── */
  const NEED_FEAT = {
    'Write faster':            '✍️ **AI writing assistant** — drafts content, continues sentences, and speeds up your writing significantly',
    'Automate repetitive work':'⚡ **Smart automation** — removes tedious manual steps from your workflow completely',
    'Save time':               '⏱️ **Huge time-saver** — cuts hours off your day by handling routine tasks intelligently',
    'Code faster':             '💻 **AI coding assistant** — autocompletes code, spots bugs, and suggests fixes in real-time',
    'Summarize long docs':     '📄 **Document summarizer** — condenses lengthy reports and articles into crisp key points',
    'Transcribe audio':        '🎙️ **Audio-to-text** — accurately converts meetings, calls, and podcasts into searchable text',
    'Generate images':         '🖼️ **Text-to-image generation** — creates professional visuals just by describing them in plain words',
    'Translate content':       '🌍 **Multi-language translation** — accurately converts content into 50+ languages',
    'Research topics':         '🔍 **AI research assistant** — finds, reads, and synthesizes information from multiple sources for you',
    'Organize work':           '📋 **Smart organization** — keeps tasks, notes, and projects neatly managed with AI help',
    'Sell more':               '💰 **Sales acceleration** — helps write pitches, find leads, and close deals faster',
    'Run marketing':           '📢 **Marketing automation** — creates campaigns, writes ad copy, and tracks what works',
    'Create social content':   '📱 **Social media generation** — writes posts, captions, and hashtags tailored to each platform',
    'Make videos':             '🎬 **Video creation** — produces and edits professional videos with minimal effort',
    'Analyze data':            '📊 **Data analysis** — interprets complex datasets and surfaces actionable insights automatically',
    'Build AI chatbots':       '🤖 **Chatbot builder** — lets you create intelligent AI assistants without writing any code',
    'Search the web':          '🔎 **Real-time web search** — pulls up-to-date information from across the internet',
    'Brainstorm ideas':        '💡 **Idea generator** — helps you brainstorm, refine concepts, and beat creative blocks',
    'Improve writing quality': '✨ **Writing polish** — fixes grammar, style, clarity, and tone with one click',
    'Edit photos':             '🖼️ **AI photo editing** — enhances, retouches, and transforms images intelligently',
    'Manage social media':     '📲 **Social scheduling** — plans, schedules, and analyzes your social media automatically',
    'Learn new skills':        '📚 **Personalized learning** — adapts to your level and pace for maximum retention',
    'Provide customer service':'🎧 **Customer service AI** — handles queries 24/7, reduces ticket volume, and improves satisfaction',
    'Reduce errors':           '🛡️ **Error reduction** — catches mistakes before they become problems',
    'Collaborate better':      '🤝 **Team collaboration** — keeps everyone on the same page with shared AI workflows',
  };

  /* ── Natural tool detail ── */
  function cbToolDetail(t) {
    const jobs   = (t.jobs  || []).slice(0, 3).join(', ') || 'anyone';
    const needs  = (t.needs || []).slice(0, 3).join(', ').toLowerCase() || 'boosting productivity';
    const rating = t.rating ? ` Users rate it ${t.rating}/5.` : '';
    const price  = t.pill   ? ` Pricing: ${t.pill}.` : '';
    const feat1  = t.needs && t.needs[0] ? (NEED_FEAT[t.needs[0]] || '').replace(/\*\*/g,'').replace(/^[^ ]+ /,'') : '';
    let msg = `**${t.name}** is a ${t.cat || 'AI'} tool — ${t.tag}`;
    if (feat1) msg += ` Its standout feature: ${feat1}.`;
    msg += `\n\nGreat for ${jobs} who want to ${needs}.${price}${rating}`;
    cbBotMsg(msg);
    cbShowTools([t]);
  }

  /* ── Natural comparison ── */
  function cbCompareTools(t1, t2) {
    const r1 = t1.rating || 0, r2 = t2.rating || 0;
    const f1 = /free/i.test(t1.pill), f2 = /free/i.test(t2.pill);
    const sameSpace = t1.cat === t2.cat;

    let verdict;
    if (!sameSpace) {
      verdict = `They actually solve different problems — **${t1.name}** is for ${t1.cat}, **${t2.name}** covers ${t2.cat}. Depending on what you need, you might want both.`;
    } else {
      const ratingLine = Math.abs(r1 - r2) < 0.15
        ? `They're rated nearly the same, so it's close.`
        : `**${r1 > r2 ? t1.name : t2.name}** has a slight edge in user ratings.`;
      const priceLine = f1 && !f2 ? `**${t1.name}** has a free plan; ${t2.name} doesn't.`
        : !f1 && f2 ? `**${t2.name}** has a free plan; ${t1.name} doesn't.`
        : `Both have free options.`;
      verdict = `${ratingLine} ${priceLine} I'd try the free tier of both and see which one clicks.`;
    }

    cbBotMsg(
      `**${t1.name}** — ${t1.tag} (${t1.pill})\n` +
      `**${t2.name}** — ${t2.tag} (${t2.pill})\n\n` +
      `✨ **Teza's take:** ${verdict}`
    );
    cbShowTools([t1, t2]);
  }

  /* ── Tool card search (called when user explicitly wants tools listed) ── */
  function cbFindAndShowTools(ql, allTools) {
    let results = [...allTools];

    // Free filter
    if (/\bfree\b/.test(ql)) results = results.filter(t => /free/i.test(t.pill));

    // Job filter
    const jobMap = [
      [/design(er|ing)?|ui|ux|graphic/,'Designer'],
      [/develop(er|ing)?|coder?|programmer/,'Developer'],
      [/market(er|ing)?/,'Marketer'],
      [/writ(er|ing)|copywriter|blogger/,'Writer'],
      [/founder|startup|entrepreneur|solopreneur/,'Founder'],
      [/creator|youtuber|influencer/,'Creator'],
      [/freelancer?/,'Freelancer'],
    ];
    for (const [re, job] of jobMap) {
      if (re.test(ql)) {
        const jf = results.filter(t => t.jobs && t.jobs.some(j => j.toLowerCase().includes(job.toLowerCase())));
        if (jf.length) { results = jf; break; }
      }
    }

    // Category filter
    const catMap = [
      [/writ(e|ing)|blog|copywriting/,'Writing'],
      [/video|film/,'Video'],
      [/cod(e|ing)|developer/,'Coding'],
      [/design/,'Design'],
      [/seo|keyword/,'SEO'],
      [/social media|instagram|twitter|tiktok/,'Social Media'],
      [/image|art|photo/,'Image'],
      [/audio|voice|music|podcast/,'Audio'],
      [/automat|workflow/,'Automation'],
      [/productiv|task|project/,'Productivity'],
      [/research|data/,'Research'],
      [/market/,'Marketing'],
      [/financ|money|account/,'Finance'],
      [/educat|learn|teach/,'Education'],
      [/chatbot|customer/,'Chatbot'],
    ];
    for (const [re, cat] of catMap) {
      if (re.test(ql)) {
        const cf = results.filter(t => t.cat && t.cat.toLowerCase().includes(cat.toLowerCase()));
        if (cf.length) { results = cf; break; }
      }
    }

    results.sort((a, b) => ((b.trending||0)*2 + (b.rating||0)*10) - ((a.trending||0)*2 + (a.rating||0)*10));
    const top = results.slice(0, 5);
    cbShowTools(top);
    if (results.length > 5) {
      setTimeout(() => cbBotMsg(`Found **${results.length}** matching tools. [See all →](https://myaitoolsfinder.com/)`), 400);
    }
  }

  /* ── Core query processing ── */
  function cbProcess(q) {
    const ql = q.toLowerCase().replace(/[''`]/g, "'").trim();
    const allTools = typeof TOOLS !== 'undefined' ? TOOLS : [];

    /* ════════════════════════════════════════
       INSTANT RULES — greetings only (no latency)
       Everything else → Gemini AI
       ════════════════════════════════════════ */

    /* Greetings — instant, no need to wait for AI */
    if (/^(hi|hello|hey|howdy|yo|sup|good\s*(morning|afternoon|evening|night))[!,.\s]*$/i.test(ql)) {
      const tod = new Date().getHours();
      const t = tod < 12 ? 'morning' : tod < 17 ? 'afternoon' : 'evening';
      const picks = [
        `Hey! 👋 Good ${t}! I'm **Teza** — your AI tools guide. What are you working on?`,
        `Hi there! 😊 Good ${t}! Ask me anything about AI tools, or tell me what you're trying to do and I'll point you in the right direction.`,
        `Hey! Good ${t} ✨ I know 500+ AI tools inside out. What do you need?`,
      ];
      cbBotMsg(picks[Math.floor(Math.random() * picks.length)]);
      return;
    }

    /* Explicit tool card request — show visual cards + Gemini intro */
    const wantsCards = /\b(find|show|list|give me|what are|recommend|suggest)\b.{0,30}\b(tool|app|ai)\b|\btool(s)? for\b|\bbest (free |paid |ai )?(tool|app)/i.test(ql);
    if (wantsCards && allTools.length) {
      // Show tool cards from directory
      cbFindAndShowTools(ql, allTools);
      // Also ask Gemini for a natural intro above the cards
      cbAskGemini(q + ' (give a 1-sentence intro before the results, no list needed)').catch(() => {});
      return;
    }

    /* Everything else → Gemini handles it naturally */
    cbAskGemini(q).then(handled => {
      if (!handled) {
        cbBotMsg("Hmm, I hit a snag there. Try asking again, or [browse the tools directory](https://myaitoolsfinder.com/) directly. 😊");
      }
    });

    /* ════════════════════════════════════════
       LEGACY — kept below for cbFindAndShowTools
       ════════════════════════════════════════ */
    return; // everything above returns — code below only reached by cbFindAndShowTools

    /* ════════════════════════════════════════
       0. SITE CUSTOMER SERVICE & NAVIGATION
       ════════════════════════════════════════ */

    /* Prompts Library */
    if (/\bprompt(s)?\b/.test(ql) && !/\bcompare\b/.test(ql)) {
      const topicMatch = ql.match(/(?:prompts?|writing)\s+(?:for|about|on)\s+(.+)/i)
                       || ql.match(/^(seo|email|social|youtube|blog|copywriting|coding|marketing|business|productivity|sales|hr|finance|legal|design|video|audio|chatbot|e.?commerce|freelance|education|mindfulness)\s+prompts?/i)
                       || ql.match(/prompts?\s+(?:for\s+)?(.{3,})/i);
      const rawTopic = topicMatch ? (topicMatch[1]||topicMatch[0]).replace(/\b(get|find|show|best|good|free|ai|me|give|some|a|an|the)\b/gi,'').trim() : null;
      const topic = rawTopic && rawTopic.length > 2 ? rawTopic : null;
      if (topic) {
        cbBotMsg(`Here are prompts for **${topic}** ✍️\n\n👉 <a href="/prompts.html" target="_blank">Open Prompts Library</a> — search for "${topic}" there.\n\nWe have 700+ free prompts across 25 categories. Want me to also find AI **tools** for ${topic}?`);
      } else {
        cbBotMsg(`We have **700+ free prompts** across 25 categories! ✍️\n\n👉 <a href="/prompts.html" target="_blank">Open Prompts Library →</a>\n\nCategories include: Copywriting, SEO, Social Media, Email, YouTube, Coding, Marketing, Sales, HR, Finance, Legal, Design, and more.\n\nWhich topic are you looking for prompts on?`);
      }
      return;
    }

    /* Articles & Guides */
    if (/\barticle(s)?|blog post|latest.*(guide|post|content)|read about|guide(s)?\b/.test(ql) && !/tool/.test(ql)) {
      const topicMatch = ql.match(/(?:article|guide|read)\s+(?:about|on|for)\s+(.+)/i);
      const topic = topicMatch ? topicMatch[1].trim() : null;
      if (topic) {
        cbBotMsg(`Check out our <a href="/articles.html" target="_blank">Articles section</a> for **${topic}** content — in-depth reviews, comparisons, and tutorials.\n\nWe publish new AI content several times daily. Any specific tool or topic you want a guide on?`);
      } else {
        cbBotMsg(`Our <a href="/articles.html" target="_blank">Articles & Guides</a> section has:\n\n📝 In-depth AI tool reviews\n⚖️ Honest head-to-head comparisons\n🔧 Practical how-to tutorials\n📰 Weekly AI news digests\n\nNew content goes live multiple times daily. What topic are you interested in?`);
      }
      return;
    }

    /* Newsletter */
    if (/\bnewsletter|friday.*(email|digest|drop|tips)|subscribe.*weekly|weekly.*email\b/.test(ql)) {
      cbBotMsg(`Our free **AI Toolbox Newsletter** drops every Friday 📬\n\n✅ 5 hand-picked AI tools\n✅ 1 honest tool comparison\n✅ 1 practical time-saving tip\n✅ an exclusive Friday deep-dive for members\n\nBuilt for solopreneurs & creators — free forever, no credit card.\n\n<a href="/#newsletter" target="_blank">📩 Subscribe free →</a>\n\nOr just drop your email here and I'll add you right now!`);
      return;
    }

    /* Contact / Support */
    if (/\b(contact|reach.*team|email.*team|talk.*human|live.*chat|get.*help|customer.?service|support ticket)\b/.test(ql)) {
      cbBotMsg(`For anything I can't sort out, reach the team directly:\n\n📧 **hello@myaitoolsfinder.com**\n\nWe typically respond within 24 hours. What's going on? There's a good chance I can help right now! 😊`);
      return;
    }

    /* About the site */
    if (/\b(about this site|about myai|who (built|made|runs)|what is this (site|website)|site.*mission|myai.*toolsfinder)\b/.test(ql)) {
      cbBotMsg(`**My AI Tools Finder** is a free, curated directory of 500+ AI tools — built for solopreneurs, freelancers, and creators.\n\n🔍 **Tools Directory** — 500+ tools, filterable by job/need/category\n✍️ **Prompts Library** — 700+ free ready-to-use prompts\n📰 **Articles** — honest reviews, comparisons & tutorials\n📬 **Newsletter** — free Friday digest for solopreneurs & creators\n\nAll free. What can I help you find today?`);
      return;
    }

    /* Compare feature how-to */
    if (/\bhow (to|do i) (use|access) (the )?compare|compare.*feature|side.?by.?side (feature|tool)\b/.test(ql)) {
      cbBotMsg(`Our **Compare** feature lets you pit two AI tools head-to-head!\n\n1. Browse the directory below\n2. Click **⚖️** on any tool card\n3. Pick a second tool\n4. Hit **Compare** — full side-by-side breakdown\n\nYou'll need a free subscriber account to unlock it. Not subscribed? Drop your email and I'll get you in! 👇`);
      return;
    }

    /* Is the site free */
    if (/\b(is this|the site|this website|myai|it)\b.*(free|paid|cost|charge|subscription|pricing)\b/.test(ql)
     || /\bhow much.*use|do.*pay.*to (use|access)\b/.test(ql)) {
      cbBotMsg(`**Totally free!** 🎉\n\nThe Tools Directory, Prompts Library, and Articles are all 100% free.\n\nThe Compare feature and the Friday exclusive require a **free newsletter subscription** — no credit card, just your email. That's it.\n\nAny other questions?`);
      return;
    }

    /* ════════════════════════════════════════
       1. SMALL TALK
       ════════════════════════════════════════ */

    /* Greetings */
    if (/^(hi|hello|hey|howdy|yo|sup|hiya|greetings)\b/.test(ql)) {
      const picks = [
        "Hey! 👋 What are you working on today?",
        "Hello! 😄 I'm Teza — 500+ AI tools at your fingertips. What do you need?",
        "Hey there! Got a task, a problem, or just curious about an AI tool? I'm all yours. ✨",
      ];
      cbBotMsg(picks[Math.floor(Math.random()*picks.length)]); return;
    }

    /* Good morning/afternoon/evening */
    if (/good (morning|afternoon|evening|night|day)/.test(ql)) {
      const tod = /morning/.test(ql)?'morning':/afternoon/.test(ql)?'afternoon':/evening|night/.test(ql)?'evening':'day';
      const vibes = {morning:"Hope the coffee's hitting ☕", afternoon:"Hope the day's treating you well 😊", evening:"Winding down or burning the midnight oil? 🌙", day:"Hope it's a good one!"};
      cbBotMsg(`Good ${tod}! ${vibes[tod]} What are you working on? I might know just the right tool for it.`); return;
    }

    /* How are you */
    if (/how are you|how.re you|how.s it going|how you doing|you okay|you alright|you good/.test(ql)) {
      const r = [
        "Doing well, thanks for asking! 😄 What are you up to today?",
        "Pretty good! I've been helping people find some solid AI tools — what about you, what are you working on?",
        "Good! Ready to help. What do you need? 🔧",
      ];
      cbBotMsg(r[Math.floor(Math.random()*r.length)]); return;
    }

    /* Who / what are you */
    if (/who are you|what are you|what.s your name|are you (ai|a bot|teza|an assistant|human|real)|your name/.test(ql)) {
      cbBotMsg("I'm **Teza** ✨ — a tesseract-shaped AI tool guide. I exist in four dimensions so I can see every angle of the AI landscape. 500+ tools catalogued — what they do, how they're priced, and who they're for. What do you want to know?"); return;
    }

    /* Are you better than ChatGPT / vs other bots */
    if (/better than|compare (you|yourself)|vs (chatgpt|gpt|claude|gemini)/.test(ql)) {
      cbBotMsg("Different tools, different jobs. ChatGPT and Claude are generalist assistants — I'm a specialist focused entirely on helping you find and understand AI tools. So for that? Yeah, I'm your guy. 😄 What do you need?"); return;
    }

    /* Compliments / thanks */
    if (/thank(s| you)|you.re (awesome|amazing|great|the best|helpful|cool|smart)|nice one|good job|well done|love (this|you)|you rock|brilliant|perfect/.test(ql)) {
      const r = [
        "Happy to help! 😊 What else can I find for you?",
        "Of course! That's what I'm here for. Any other tools you're curious about?",
        "Glad that helped! 🙌 Let me know if you need anything else.",
        "You're welcome! Now what are we tackling next? 🔧",
      ];
      cbBotMsg(r[Math.floor(Math.random()*r.length)]); return;
    }

    /* Jokes */
    if (/joke|make me laugh|something funny|humor|funny/.test(ql)) {
      const jokes = [
        "Why do AI models make terrible comedians?\n\nBecause they always finish your jokes before you do. 😂\n\nAlright, what AI tool can I find for you?",
        "Why do programmers prefer dark mode? Because light attracts bugs! 🐛😄\n\nWant me to find you a tool that actually squashes them?",
        "An AI walked into a bar. Bartender says \"What'll you have?\" AI replies: \"I'll have whatever maximizes user retention.\" 😂\n\nOkay, back to tools — what do you need?",
      ];
      cbBotMsg(jokes[Math.floor(Math.random()*jokes.length)]); return;
    }

    /* Farewell */
    if (/^(bye|goodbye|see you|later|cya|ttyl|good night|gotta go|take care|farewell|adios)\b/.test(ql)) {
      const r = [
        "See ya! 👋 Come back anytime you need a tool recommendation.",
        "Take care! I'll be here when you need me. 🔧",
        "Bye! Good luck with whatever you're building. 😄",
      ];
      cbBotMsg(r[Math.floor(Math.random()*r.length)]); return;
    }

    /* Bored */
    if (/i.?m bored|feeling bored|so bored|nothing to do/.test(ql)) {
      cbBotMsg("Here's something fun — AI can now generate music from a text description, clone your voice, turn a blog post into a video, or build you a chatbot without any code. Which of those sounds interesting? I'll show you the best tools for it. 😄"); return;
    }

    /* Stressed / overwhelmed */
    if (/i.?m (stressed|overwhelmed|tired|exhausted|swamped|buried|drowning|struggling|stuck|frustrated)/.test(ql)) {
      cbBotMsg("The right tools can cut a lot of that overhead — seriously. Tell me what's eating your time the most (writing, meetings, admin, social media?) and I'll find something that helps. 💪"); return;
    }

    /* Positive vibes check */
    if (/^(good|great|amazing|fantastic|awesome|excellent|doing well|not bad|pretty good)\.?$/.test(ql)) {
      cbBotMsg("Nice! 😊 What are you working on today?"); return;
    }

    /* Negative / rough day */
    if (/^(bad|terrible|not good|not great|rough|awful|horrible|meh|so-so|okay i guess)\.?$/.test(ql)) {
      cbBotMsg("Sorry to hear that. 😔 Sometimes finding a tool that cuts hours off your workload turns things around. What's been the biggest headache today?"); return;
    }

    /* Help / what can you do */
    if (/what can you|what do you do|how (does|do) (this|it) work|what are you (for|able)|your (capabilities|features)|commands/.test(ql)) {
      cbBotMsg("Here's what I can do:\n\n🔍 **Find tools** — \"tools for marketers\"\n📖 **Explain any tool** — \"What is Midjourney?\"\n⚖️ **Compare tools** — \"ChatGPT vs Claude\"\n🔄 **Alternatives** — \"alternatives to Notion\"\n💰 **Filter by price** — \"free writing tools\"\n🔥 **Trending** — \"what's hot in AI right now?\"\n\nWhat do you need?"); return;
    }

    /* Show all */
    if (/show all|list all|all tools|every tool/.test(ql)) {
      cbBotMsg("There are 500+ tools in here — too many to list at once! Narrow it down a bit:\n\n• \"Tools for designers\"\n• \"Free writing tools\"\n• \"Best video editing tools\"\n• \"Tools to grow my business\"\n\nI'll show you the top picks."); return;
    }

    /* ════════════════════════════════════════
       1b. CONVERSATIONAL / GENERAL AI QUESTIONS → Gemini
       ════════════════════════════════════════ */
    // These are open-ended questions that deserve a real AI answer,
    // not just a list of tool cards.
    if (/\b(how (do|can|should|would) (i|we|you)|how to\b|what (is|are|does|should|makes?)|why (is|are|should|do)|explain|tell me (about|how|why|what)|is (it|ai|this) (good|worth|better|safe|useful)|should i (use|try|pay|get|buy)|pros? (and|&) cons?|difference between|when (should|is|do)|can (ai|it|you) (help|do|make|create|write|generate)|what.s the best way|tips? (for|on|to)|guide (to|for|on)|how does .+ work|what.s (new|happening|trending) (in|with) ai|is .+ (worth|good|better|free|safe)|how (much|many)|what (kind|type) of)\b/.test(ql) && !/\b(tool|find|recommend|suggest|show|list|search|browse|directory)\b/.test(ql)) {
      cbAskGemini(q);
      return;
    }

    /* ════════════════════════════════════════
       2. TOOL INFO — "what is X", "tell me about X", "X features"
       ════════════════════════════════════════ */

    /* "X vs Y" / "compare X and Y" / "X or Y" */
    const vsPatterns = [
      /^(.+?)\s+vs\.?\s+(.+)$/,
      /^compare\s+(.+?)\s+(?:and|vs\.?|with)\s+(.+)$/,
      /^(.+?)\s+or\s+(.+?)\s+(?:which|what).+(?:better|best|recommend|use|choose)/,
      /^which (?:is better|should i use),?\s+(.+?)\s+or\s+(.+)$/,
    ];
    for (const pat of vsPatterns) {
      const m = ql.match(pat);
      if (m) {
        const t1 = findTool(m[1].trim()), t2 = findTool(m[2].trim());
        if (t1 && t2) { cbCompareTools(t1, t2); return; }
        if (t1 && !t2) { cbBotMsg(`I found **${t1.name}** but couldn't identify the second tool. Could you rephrase? e.g. "ChatGPT vs Claude"`); return; }
        if (!t1 && t2) { cbBotMsg(`I found **${t2.name}** but couldn't identify the first tool. Could you rephrase?`); return; }
      }
    }

    /* "what is X" / "tell me about X" / "how does X work" / "features of X" / "X review" */
    const infoPatterns = [
      /^(?:what(?:'s| is)|whats)\s+(.+?)(?:\?|$)/,
      /^(?:tell me about|info (?:on|about)|explain|describe|overview of)\s+(.+?)(?:\?|$)/,
      /^(?:how does|how do i use|how to use|how to get started with)\s+(.+?)(?:\?|$)/,
      /^(?:features? of|what (?:are the )?features? (?:of|does)|best features? of)\s+(.+?)(?:\?|$)/,
      /^(?:is|are)\s+(.+?)\s+(?:good|worth it|any good|worth using|recommended|free)(?:\?|$)/,
      /^(?:review(?: of)?|pros and cons of|should i use)\s+(.+?)(?:\?|$)/,
      /^(.+?)\s+(?:features?|review|overview|explained?|tutorial|guide|pricing|worth it|good or bad)(?:\?|$)/,
    ];
    for (const pat of infoPatterns) {
      const m = ql.match(pat);
      if (m) {
        const candidate = m[1].trim().replace(/^(the|a|an)\s+/,'');
        // Skip if it's clearly not a tool name (too generic)
        if (/^(best|free|cheap|top|good|great|ai|tool|tools)$/.test(candidate)) break;
        const t = findTool(candidate);
        if (t) { showToolInfo(t, ql); return; }
      }
    }

    /* Direct name lookup — just a tool name typed alone or with short words */
    const cleanedForName = ql.replace(/\b(best|top|find|show|list|give|me|my|a|an|the|some|good|great|about|for|is|what|how|does|can|do|use|tell|which|review)\b/g,' ').replace(/\s+/g,' ').trim();
    if (cleanedForName.length >= 2 && cleanedForName.split(/\s+/).length <= 4) {
      const directTool = findTool(cleanedForName);
      if (directTool) { showToolInfo(directTool, ql); return; }
    }

    /* ════════════════════════════════════════
       3. TOOL SEARCH (filter + rank)
       ════════════════════════════════════════ */

    let results = [...allTools];
    if (!results.length) { cbBotMsg("Hmm, I can't reach the tool database right now. Please refresh and try again!"); return; }
    let filtersUsed = [];

    /* Price */
    if (/\bfree\b/.test(ql)) {
      results = results.filter(t => /free/i.test(t.pill)); filtersUsed.push('free');
    } else if (/cheap|affordable|budget|low.?cost/.test(ql)) {
      results = results.filter(t => /free|\$[0-9]|\bfrom \$/i.test(t.pill) && !/enterprise/i.test(t.pill)); filtersUsed.push('affordable');
    } else if (/enterprise|business plan|corporate/.test(ql)) {
      results = results.filter(t => /enterprise/i.test(t.pill)); filtersUsed.push('enterprise');
    }

    /* Job/role */
    const jobKeywords = [
      [/design(er|ing)?|ui|ux|graphic/,'Designer'],
      [/develop(er|ing)?|coder?|programmer|coding|software engineer|devops/,'Developer'],
      [/market(er|ing)?/,'Marketer'],
      [/writ(er|ing)|copywriter|blogger|journalist/,'Writer'],
      [/founder|startup|entrepreneur|ceo|solopreneur/,'Founder'],
      [/manager|management|team lead|executive/,'Manager'],
      [/researcher?|scientist|academic/,'Researcher'],
      [/student|learner|education|teacher|instructor/,'Student'],
      [/freelancer|consultant|contractor/,'Freelancer'],
      [/creator|youtuber|influencer|content creator/,'Creator'],
      [/photographer|photo editor/,'Photographer'],
      [/video.?(maker|editor|creator)|filmmaker|videographer/,'Video Creator'],
      [/data analyst?|analytics|statistician/,'Data Analyst'],
      [/hr|human resources|recruiter|hiring/,'HR'],
      [/sales(person)?|account executive|bdr|sdr/,'Sales'],
      [/customer.?support|support agent|helpdesk/,'Support'],
      [/legal|lawyer|attorney|paralegal/,'Legal'],
      [/finance|accountant|cfo|bookkeeper/,'Finance'],
    ];
    let matchedJob = null;
    for (const [re, job] of jobKeywords) {
      if (re.test(ql)) { matchedJob = job; break; }
    }
    if (matchedJob) {
      const jf = results.filter(t => t.jobs && t.jobs.some(j => j.toLowerCase().includes(matchedJob.toLowerCase())));
      if (jf.length) { results = jf; filtersUsed.push(matchedJob); }
    }

    /* Category */
    const catKeywords = [
      [/writ(e|ing)|blog|copywriting|content writing/,'Writing'],
      [/design|figma|sketch|canva/,'Design'],
      [/cod(e|ing)|program|developer tool|ide|debug/,'Coding'],
      [/video(s)?|edit video|film/,'Video'],
      [/audio|voice|speech|podcast|music/,'Audio'],
      [/image|photo|art|illustration|generat.+image|dall/,'Image'],
      [/seo|search engine|rank|keyword/,'SEO'],
      [/automat|workflow|zapier|no.?code|low.?code/,'Automation'],
      [/research|literature|paper|citations/,'Research'],
      [/social media|instagram|twitter|linkedin|tiktok|facebook/,'Social Media'],
      [/email|newsletter|inbox/,'Email'],
      [/present|slides?|deck|powerpoint/,'Presentation'],
      [/translat|language|multilingual/,'Translation'],
      [/customer.?support|helpdesk|ticket|support/,'Customer Support'],
      [/sales|crm|lead.?gen/,'Sales'],
      [/legal|contract|compliance/,'Legal'],
      [/financ|account|invoic|budget/,'Finance'],
      [/hr|hiring|recruit|onboard/,'HR'],
      [/data|analytic|dashboard|bi |business intel/,'Analytics'],
      [/productiv|task|project|to.?do/,'Productivity'],
      [/meeting|transcript|note.?tak/,'Meetings'],
      [/chat|chatbot|conversational/,'Chat'],
      [/summariz|summarise|summary/,'Summarization'],
      [/image.?generat|text.?to.?image/,'Image Generation'],
    ];
    let matchedCat = null;
    for (const [re, cat] of catKeywords) {
      if (re.test(ql)) { matchedCat = cat; break; }
    }
    if (matchedCat) {
      const cf = results.filter(t => t.cat && t.cat.toLowerCase().includes(matchedCat.toLowerCase()));
      if (cf.length) { results = cf; filtersUsed.push(matchedCat); }
    }

    const wantTrending = /trend|popular|hot\b|top\b|best\b|top.?rated|highest.?rated|most.?used/.test(ql);

    /* Alternatives */
    const altMatch = ql.match(/alternative(?:s)? (?:to|for) ([a-z0-9 ._-]+)|([a-z0-9 ._-]+?) alternative/);
    if (altMatch) {
      const tName = (altMatch[1] || altMatch[2] || '').trim();
      const target = findTool(tName);
      if (target) {
        let alts = allTools.filter(t => t.name !== target.name && (t.cat === target.cat || (t.jobs && target.jobs && t.jobs.some(j => target.jobs.includes(j)))));
        if (!alts.length) alts = allTools.filter(t => t.cat === target.cat && t.name !== target.name);
        alts.sort((a,b) => ((b.trending||0)+(b.rating||0)*10) - ((a.trending||0)+(a.rating||0)*10));
        cbBotMsg(`Great alternatives to **${target.name}** in the **${target.cat||'same'}** space:`);
        cbShowTools(alts.slice(0, 5));
        if (alts.length > 5) setTimeout(() => cbBotMsg(`Found **${alts.length}** alternatives total! Want me to filter by price, category, or job role?`), 500);
        return;
      } else {
        cbBotMsg(`I couldn't find "${tName}" in my database. Try: "alternatives to ChatGPT" or "alternatives to Canva" 🙂`); return;
      }
    }

    /* Keyword fallback */
    if (!filtersUsed.length) {
      const clean = ql.replace(/\b(best|top|find|show|list|give|me|my|a|an|the|some|good|great|ai|tool|tools|for|what|are|is|about|recommend|suggest|need|want|use|using|help|with|that|can|to|how)\b/g,' ').replace(/\s+/g,' ').trim();
      if (clean.length > 2) {
        for (const word of clean.split(/\s+/).filter(w => w.length > 2)) {
          const hits = allTools.filter(t =>
            t.name.toLowerCase().includes(word) || t.tag.toLowerCase().includes(word) ||
            (t.cat && t.cat.toLowerCase().includes(word)) ||
            (t.needs && t.needs.some(n => n.toLowerCase().includes(word)))
          );
          if (hits.length) { results = hits; filtersUsed.push('keyword:'+word); break; }
        }
      }
    }

    if (!filtersUsed.length) {
      cbAskGemini(q).then(handled => {
        if (!handled) cbBotMsg("Hmm, not sure I caught that. You can try:\n\n• \"What is Notion AI?\"\n• \"Free tools for writers\"\n• \"ChatGPT vs Claude\"\n• \"Alternatives to Midjourney\"\n• \"Trending video tools\"\n\nOr just tell me what you're trying to get done and I'll figure it out.");
      });
      return;
    }

    /* Sort & show */
    if (wantTrending || !matchedJob) {
      results.sort((a,b) => ((b.trending||0)*2+(b.rating||0)*10) - ((a.trending||0)*2+(a.rating||0)*10));
    }
    const top = results.slice(0, 5);
    const jobLabel  = matchedJob ? ` for **${matchedJob}s**` : '';
    const catLabel  = matchedCat ? ` in **${matchedCat}**` : '';
    const priceLabel= filtersUsed.includes('free') ? ' (free)' : filtersUsed.includes('affordable') ? ' (affordable)' : '';

    const countNote = results.length === 1 ? `Found one tool${jobLabel}${catLabel}${priceLabel} — here it is:` : `Here are the top ${top.length}${jobLabel}${catLabel}${priceLabel} (${results.length} total):`;
    cbBotMsg(countNote);
    cbShowTools(top);
    if (results.length > 5) setTimeout(() => cbBotMsg(`There are **${results.length - 5} more** matching tools. Want to filter by price, role, or specific feature?`), 600);
  }

  /* ── Render tool chips ── */
  function cbShowTools(tools) {
    const msgs = document.getElementById('cb-msgs');
    const wrap = document.createElement('div');
    wrap.className = 'cb-msg bot';
    const inner = document.createElement('div');
    inner.style.cssText = 'display:flex;flex-direction:column;gap:5px';
    tools.forEach(t => {
      const a = document.createElement('a');
      a.className = 'cb-tool-chip';
      const slug = t.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
      a.href = `tools/${slug}.html`;
      const stars = t.rating ? ` ⭐ ${t.rating}` : '';
      a.innerHTML = `<img src="https://www.google.com/s2/favicons?domain=${t.domain}&sz=32" width="16" height="16" alt="" loading="lazy" style="border-radius:3px;flex-shrink:0"><span><b>${t.name}</b> — ${t.pill}${stars}</span>`;
      inner.appendChild(a);
    });
    wrap.appendChild(inner);
    msgs.appendChild(wrap);
    msgs.scrollTop = msgs.scrollHeight;
  }

  /* ── Add bot message ── */
  function cbBotMsg(text) {
    const msgs = document.getElementById('cb-msgs');
    const wrap = document.createElement('div');
    wrap.className = 'cb-msg bot';
    const bubble = document.createElement('div');
    bubble.className = 'cb-bubble';
    bubble.innerHTML = text
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener" style="color:#1a56db;text-decoration:underline">$1</a>')
      .replace(/\[([^\]]+)\]\((\/[^)]*)\)/g, '<a href="$2" style="color:#1a56db;text-decoration:underline">$1</a>')
      .replace(/(^|\n)[*-] /g, '$1• ')
      .replace(/\n/g, '<br>');
    wrap.appendChild(bubble);
    msgs.appendChild(wrap);
    msgs.scrollTop = msgs.scrollHeight;
  }

  /* ── Add user message ── */
  function cbUserMsg(text) {
    const msgs = document.getElementById('cb-msgs');
    const wrap = document.createElement('div');
    wrap.className = 'cb-msg user';
    const bubble = document.createElement('div');
    bubble.className = 'cb-bubble';
    bubble.textContent = text;
    wrap.appendChild(bubble);
    msgs.appendChild(wrap);
    msgs.scrollTop = msgs.scrollHeight;
  }

  /* ── Typing indicator ── */
  function cbTypingIndicator() {
    const msgs = document.getElementById('cb-msgs');
    const wrap = document.createElement('div');
    wrap.className = 'cb-msg bot';
    const bubble = document.createElement('div');
    bubble.className = 'cb-bubble cb-typing';
    bubble.innerHTML = '<span></span><span></span><span></span>';
    wrap.appendChild(bubble);
    msgs.appendChild(wrap);
    msgs.scrollTop = msgs.scrollHeight;
    return wrap;
  }

  /* ══════════════════════════════════════════
     SUBSCRIPTION GATE (Brevo)
     ══════════════════════════════════════════ */

  const _BREVO_EP = _BREVO_EP_GLOBAL; /* v2 endpoint — see brevoSubmit() */

  function cbShowGate() {
    window._cbGateActive = true;
    const inp     = document.getElementById('cb-input');
    const sendBtn = document.getElementById('cb-send');
    const chips   = document.getElementById('cb-chips');
    if (inp)     { inp.disabled = true; inp.placeholder = 'Subscribe to start chatting…'; }
    if (sendBtn) { sendBtn.disabled = true; }
    if (chips)   { chips.style.display = 'none'; }

    cbBotMsg("👋 Hey! I'm **Teza** — your AI tools guide for My AI Tools Finder. Quick thing first: join our **free Friday newsletter** and get instant access to everything I know! 🔑");

    const msgs = document.getElementById('cb-msgs');
    const wrap  = document.createElement('div');
    wrap.className = 'cb-msg bot';
    wrap.id = 'cb-gate-wrap';
    wrap.innerHTML = `<div class="cb-gate-card">

      <!-- ── VIEW 1: Subscribe ── -->
      <div id="cb-gate-sub-view">
        <p style="font-size:12px;color:#64748b;margin-bottom:10px;line-height:1.5">Every Friday: 5 hand-picked AI tools, 1 comparison, 1 tip. Free forever.</p>
        <div class="cb-gate-fields">
          <input id="cb-gate-fname" class="cb-gate-input" type="text" placeholder="First name (optional)" autocomplete="given-name">
          <input id="cb-gate-email" class="cb-gate-input" type="email" placeholder="your@email.com" autocomplete="email"
            onkeydown="if(event.key==='Enter')cbGateSubmit()">
        </div>
        <button class="cb-gate-btn" id="cb-gate-btn" onclick="cbGateSubmit()">Subscribe Free 🎉</button>
        <div id="cb-gate-msg" class="cb-gate-msg"></div>
        <button class="cb-gate-skip" onclick="cbGateShowVerify()">Already a subscriber? Verify access →</button>
      </div>

      <!-- ── VIEW 2: Verify existing subscriber ── -->
      <div id="cb-gate-verify-view" style="display:none">
        <p style="font-size:12px;color:#64748b;margin-bottom:10px;line-height:1.5">Enter your subscriber email and we'll verify your access instantly.</p>
        <input id="cb-verify-email" class="cb-gate-input" type="email" placeholder="your@email.com" autocomplete="email"
          onkeydown="if(event.key==='Enter')cbGateVerify()" style="margin-bottom:10px">
        <button class="cb-gate-btn" id="cb-verify-btn" onclick="cbGateVerify()">Verify Access →</button>
        <div id="cb-verify-msg" class="cb-gate-msg"></div>
        <button class="cb-gate-skip" onclick="cbGateShowSub()">← Back to subscribe</button>
      </div>

    </div>`;
    msgs.appendChild(wrap);
    msgs.scrollTop = msgs.scrollHeight;
    setTimeout(() => document.getElementById('cb-gate-email')?.focus(), 350);
  }

  /* Switch to verify view */
  window.cbGateShowVerify = function() {
    document.getElementById('cb-gate-sub-view').style.display  = 'none';
    document.getElementById('cb-gate-verify-view').style.display = '';
    setTimeout(() => document.getElementById('cb-verify-email')?.focus(), 80);
  };

  /* Switch back to subscribe view */
  window.cbGateShowSub = function() {
    document.getElementById('cb-gate-verify-view').style.display = 'none';
    document.getElementById('cb-gate-sub-view').style.display  = '';
    setTimeout(() => document.getElementById('cb-gate-email')?.focus(), 80);
  };

  /* Verify an existing subscriber email with the private subscriber service */
  window.cbGateVerify = async function() {
    const email = (document.getElementById('cb-verify-email')?.value || '').trim();
    const msgEl = document.getElementById('cb-verify-msg');
    const btn   = document.getElementById('cb-verify-btn');
    if (!email || !/\S+@\S+\.\S+/.test(email)) {
      if (msgEl) { msgEl.style.color = '#ef4444'; msgEl.textContent = '⚠ Enter your subscriber email.'; }
      return;
    }
    if (btn) { btn.disabled = true; btn.textContent = 'Checking…'; }
    if (msgEl) { msgEl.style.color = '#64748b'; msgEl.textContent = ''; }

    let result = null;
    try { result = await isSubscriberCmp(email); } catch(e) {}

    if (result === true) {
      // Verified ✅ — unlock ALL member features
      const savedName = localStorage.getItem('myai_chat_name');
      memberLogin(email, savedName || null);
      cbGateComplete(savedName || null, true);
    } else if (result === false) {
      // Not found ❌
      if (btn) { btn.disabled = false; btn.textContent = 'Verify Access →'; }
      if (msgEl) {
        msgEl.style.color = '#ef4444';
        msgEl.innerHTML = 'Just subscribed? Not found for that address — check the spelling. Otherwise <a href="/#newsletter" target="_blank" style="color:#1a56db">subscribe free here</a>.';
      }
    } else {
      // Network error — let them through but not as verified subscriber
      if (btn) { btn.disabled = false; btn.textContent = 'Verify Access →'; }
      if (msgEl) { msgEl.style.color = '#ef4444'; msgEl.textContent = '⚠ Could not connect — please try again.'; }
    }
  };

  window.cbGateSubmit = async function() {
    const fname = (document.getElementById('cb-gate-fname')?.value || '').trim();
    const email = (document.getElementById('cb-gate-email')?.value || '').trim();
    const msgEl = document.getElementById('cb-gate-msg');
    const btn   = document.getElementById('cb-gate-btn');
    if (!email || !/\S+@\S+\.\S+/.test(email)) {
      if (msgEl) { msgEl.style.color = '#ef4444'; msgEl.textContent = '⚠ Enter a valid email address.'; }
      return;
    }
    if (btn) { btn.disabled = true; btn.textContent = 'Subscribing…'; }
    if (msgEl) { msgEl.style.color = 'var(--text-dim)'; msgEl.textContent = ''; }
    const ok = await brevoSubmit(email, fname);
    if (!ok) {
      if (btn) { btn.disabled = false; btn.textContent = 'Subscribe Free 🎉'; }
      if (msgEl) { msgEl.style.color = '#ef4444'; msgEl.textContent = '⚠ Subscription failed — please try again.'; }
      return;
    }
    if (fname) localStorage.setItem('myai_chat_name', fname);
    localStorage.setItem('pf_email', email); // needed by cbGateComplete → memberLogin
    memberLogin(email, fname || null);
    cbGateComplete(fname || null, true);
  };

  function cbGateComplete(fname, subscribed) {
    window._cbGateActive = false;
    // memberLogin sets myai_chat_gate, pf_sub, setUser etc. if we have an email
    const email = localStorage.getItem('pf_email');
    if (subscribed && email) memberLogin(email, fname || null);
    else localStorage.setItem('myai_chat_gate','1'); // fallback for subscribe path
    document.getElementById('cb-gate-wrap')?.remove();
    const inp     = document.getElementById('cb-input');
    const sendBtn = document.getElementById('cb-send');
    const chips   = document.getElementById('cb-chips');
    if (inp)     { inp.disabled = false; inp.placeholder = 'Ask me anything about AI tools…'; }
    if (sendBtn) { sendBtn.disabled = false; }
    if (chips)   { chips.style.display = ''; }
    if (subscribed && fname) {
      cbBotMsg(`🎉 You're in, **${fname}**! First email lands this Friday — watch your inbox.\n\nNow let's find you some great AI tools! What are you working on? I know 500+ tools across every category. 🚀`);
    } else if (subscribed) {
      cbBotMsg(`🎉 Subscribed! First email lands this Friday.\n\nNow — what can I help you find? 500+ AI tools, honest comparisons, 700+ prompts. Just tell me what you need. 🚀`);
    } else {
      cbBotMsg(`No worries! I'm still here to help 😊\n\nI know **500+ AI tools**, can compare any two, suggest prompts, and answer any question about this site. What are you working on?`);
    }
    setTimeout(() => document.getElementById('cb-input')?.focus(), 150);
  }

  /* ══════════════════════════════════════════
     CLIPPY ANIMATION STATE MACHINE
     ══════════════════════════════════════════ */

  const ANIM_STATES = ['idle','idle','wave','lookAround','bounce','tap','wave','idle','lookAround'];
  let animIdx = 0;
  let animTimer = null;
  let isWinOpen = false;
  // On touch/mobile devices reduce animation frequency to save CPU
  const IS_LOW_POWER = window.matchMedia('(pointer:coarse)').matches
    || window.matchMedia('(prefers-reduced-motion:reduce)').matches;

  function bodyG()  { return document.getElementById('clippy-body-g'); }
  function arm()    { return document.getElementById('clippy-arm'); }
  function eyeL()   { return document.getElementById('clippy-eye-l'); }
  function eyeR()   { return document.getElementById('clippy-eye-r'); }
  function irisL()  { return document.getElementById('clippy-iris-l'); }
  function irisR()  { return document.getElementById('clippy-iris-r'); }
  function browL()  { return document.getElementById('clippy-brow-l'); }
  function browR()  { return document.getElementById('clippy-brow-r'); }
  function mouth()  { return document.getElementById('clippy-mouth'); }

  function setBodyAnim(css) {
    const g = bodyG(); if (g) g.style.animation = css;
  }
  function setArmAnim(css) {
    const a = arm(); if (a) a.style.animation = css;
  }
  function resetAnims() {
    setBodyAnim(''); setArmAnim('');
    [irisL(), irisR()].forEach(el => { if (el) { el.style.transition=''; el.style.transform=''; } });
    [browL(), browR()].forEach(el => { if (el) { el.style.transition=''; el.style.transform=''; } });
    [eyeL(), eyeR()].forEach(el => { if (el) { el.style.transition='transform 0.3s ease'; el.style.transform=''; } });
    const m = mouth(); if (m) m.setAttribute('d', 'M27,66 Q40,76 53,66'); // neutral smile
  }

  /* ── Facial expressions ── */
  function setExpression(name) {
    const ml = mouth(), el = eyeL(), er = eyeR(), tl = browL(), tr = browR();
    const te = (e, s) => { if (e) { e.style.transition='transform 0.22s ease'; e.style.transform=s; } };
    switch (name) {
      case 'happy':
        if (ml) ml.setAttribute('d', 'M25,64 Q40,78 55,64');
        te(el,'scaleY(0.52)'); te(er,'scaleY(0.52)');
        if (tl) tl.style.transform='translateY(-3px)';
        if (tr) tr.style.transform='translateY(-3px)';
        break;
      case 'excited':
        if (ml) ml.setAttribute('d', 'M23,62 Q40,80 57,62');
        te(el,'scaleY(1.2)'); te(er,'scaleY(1.2)');
        if (tl) tl.style.transform='translateY(-5px)';
        if (tr) tr.style.transform='translateY(-5px)';
        break;
      case 'surprised':
        if (ml) ml.setAttribute('d', 'M33,70 A8,7 0 1 0 47,70 A8,7 0 1 0 33,70');
        te(el,'scaleY(1.22)'); te(er,'scaleY(1.22)');
        if (tl) tl.style.transform='translateY(-6px)';
        if (tr) tr.style.transform='translateY(-6px)';
        break;
      case 'thinking':
        if (ml) ml.setAttribute('d', 'M30,68 Q40,72 50,68');
        break;
      case 'wink':
        if (ml) ml.setAttribute('d', 'M25,64 Q40,78 55,64');
        te(el,'scaleY(0.08)');
        break;
      default: /* neutral */
        if (ml) ml.setAttribute('d', 'M27,66 Q40,76 53,66');
        te(el,'scaleY(1)'); te(er,'scaleY(1)');
        if (tl) { tl.style.transition='transform 0.3s'; tl.style.transform=''; }
        if (tr) { tr.style.transition='transform 0.3s'; tr.style.transform=''; }
    }
  }

  /* ── Blink ── */
  function clippyBlink(cb) {
    const el = eyeL(), er = eyeR();
    if (!el || !er) { if (cb) cb(); return; }
    el.style.transition = er.style.transition = 'transform 0.07s';
    el.style.transform  = er.style.transform  = 'scaleY(0.08)';
    setTimeout(() => {
      el.style.transform = er.style.transform = 'scaleY(1)';
      setTimeout(() => { if (cb) cb(); }, 80);
    }, 100);
  }

  /* ── Look around (pupils translate) ── */
  function clippyLookAt(dx, dy, then) {
    [irisL(), irisR()].forEach(el => {
      if (!el) return;
      el.style.transition = 'transform 0.35s ease';
      el.style.transform = `translate(${dx}px, ${dy}px)`;
    });
    setTimeout(() => { if (then) then(); }, 500);
  }
  function clippyLookReset(cb) {
    [irisL(), irisR()].forEach(el => {
      if (!el) return;
      el.style.transition = 'transform 0.3s ease';
      el.style.transform = '';
    });
    setTimeout(() => { if (cb) cb(); }, 400);
  }

  /* ── Raise eyebrows (surprised/excited) ── */
  function clippyRaiseBrows(raise) {
    const tl = browL(), tr = browR();
    if (tl) tl.style.transform = raise ? 'translateY(-4px)' : '';
    if (tr) tr.style.transform = raise ? 'translateY(-4px)' : '';
  }

  /* ── Next state ── */
  function nextAnimState() {
    animIdx = (animIdx + 1) % ANIM_STATES.length;
    if (animTimer) clearTimeout(animTimer);
    // On mobile/low-power: delay transitions longer to reduce CPU usage
    animTimer = setTimeout(runAnimState, IS_LOW_POWER ? 1200 : 500);
  }

  /* ── Run a state ── */
  function runAnimState() {
    if (isWinOpen) {
      // When chat is open, just do a gentle idle bob
      resetAnims();
      setBodyAnim('clippyBob 2.6s ease-in-out infinite');
      animTimer = setTimeout(nextAnimState, IS_LOW_POWER ? 10000 : 5000 + Math.random() * 3000);
      return;
    }
    const state = ANIM_STATES[animIdx];
    resetAnims();

    switch (state) {
      case 'idle':
        setBodyAnim('clippyBob 2.4s ease-in-out infinite');
        // On mobile, skip the blink/wink to save repaints
        if (!IS_LOW_POWER) {
          const blinkDelay = 1200 + Math.random() * 2000;
          setTimeout(() => {
            if (Math.random() > 0.65) {
              setExpression('wink');
              setTimeout(() => setExpression('neutral'), 520);
            } else {
              clippyBlink();
              if (Math.random() > .55) setTimeout(clippyBlink, 420);
            }
          }, blinkDelay);
        }
        animTimer = setTimeout(nextAnimState, IS_LOW_POWER ? 9000 : 4500 + Math.random() * 3500);
        break;

      case 'wave':
        setBodyAnim('clippyBob 2.4s ease-in-out infinite');
        setExpression('happy');
        setArmAnim('clippyWave 1.05s ease-in-out 4');
        setTimeout(() => {
          resetAnims(); setExpression('neutral'); nextAnimState();
        }, 4500);
        break;

      case 'lookAround':
        setBodyAnim('clippyBob 2.8s ease-in-out infinite');
        setExpression('thinking');
        clippyLookAt(-4.5, 0, () =>
          setTimeout(() => clippyLookReset(() =>
            setTimeout(() => clippyLookAt(4.5, 0, () =>
              setTimeout(() => clippyLookReset(() =>
                setTimeout(() => clippyLookAt(0, -4, () =>
                  setTimeout(() => clippyLookReset(() => {
                    clippyBlink();
                    setExpression('neutral');
                    setTimeout(nextAnimState, 600);
                  }), 700)
                ), 400)
              ), 600)
            ), 400)
          ), 700)
        );
        break;

      case 'bounce':
        setExpression('excited');
        clippyBlink();
        setBodyAnim('clippyBounce 0.62s ease-in-out 3 forwards');
        setTimeout(() => setExpression('happy'), 900);
        setTimeout(() => { setExpression('neutral'); resetAnims(); nextAnimState(); }, 2200);
        break;

      case 'tap':
        setExpression('surprised');
        setBodyAnim('clippyTap 0.48s ease-in-out 5');
        setTimeout(() => { setExpression('neutral'); resetAnims(); nextAnimState(); }, 2600);
        break;

      default:
        setBodyAnim('clippyBob 2.4s ease-in-out infinite');
        animTimer = setTimeout(nextAnimState, 5000);
    }
  }

  /* ── Speech bubble rotation ── */
  const SPEECH_MSGS = [
    "Hey! I'm <b>Teza</b> ✨ — need an AI tool recommendation?",
    "500+ AI tools — ask me anything! 💡",
    "Psst… I can find the perfect AI tool for you! 👋",
    "Looking for free AI tools? I've got you. 🆓",
    "Which AI should you use today? Just ask! 🤖",
  ];
  let speechIdx = 0;
  let speechTimer = null;

  function showSpeech() {
    if (isWinOpen) { scheduleSpeech(); return; }
    const el = document.getElementById('clippy-speech');
    const txt = document.getElementById('clippy-speech-txt');
    if (!el || !txt) return;
    txt.innerHTML = SPEECH_MSGS[speechIdx % SPEECH_MSGS.length];
    speechIdx++;
    el.classList.add('show');
    // Hide after 6 seconds
    setTimeout(() => el.classList.remove('show'), 6000);
    scheduleSpeech();
  }
  function scheduleSpeech() {
    if (speechTimer) clearTimeout(speechTimer);
    // On mobile/low-power, much less frequent to reduce CPU wake-ups
    const delay = IS_LOW_POWER
      ? 45000 + Math.random() * 30000   // 45–75s on mobile
      : 18000 + Math.random() * 14000;  // 18–32s on desktop
    speechTimer = setTimeout(showSpeech, delay);
  }

  /* ── Patch cbToggle to track open state ── */
  const _origToggle = window.cbToggle;
  window.cbToggle = function() {
    _origToggle();
    isWinOpen = document.getElementById('cb-win').classList.contains('open');
    const speech = document.getElementById('clippy-speech');
    if (isWinOpen && speech) speech.classList.remove('show');
    // Trigger excited bounce when opening
    if (isWinOpen) {
      resetAnims();
      setBodyAnim('clippyExcite 0.5s ease-in-out 2');
      setTimeout(() => setBodyAnim('clippyBob 2.4s ease-in-out infinite'), 1200);
    }
  };

  /* ── Start everything ── */
  runAnimState();
  // First speech bubble after 8 seconds
  speechTimer = setTimeout(showSpeech, 8000);

})();

/* ══════════════════════════════════════════════════════
   TEZA — Square Tesseract + Animated Face
   96×96 canvas · 4D rotation · supernova glow · eyes+mouth
   ══════════════════════════════════════════════════════ */
(function(){
  const canvas = document.getElementById('teza-canvas');
  if (!canvas) return;
  // On mobile: keep Teza but use lightweight rendering (no nebula, no shadow, 10fps)
  const isMobile = window.matchMedia('(max-width:767px)').matches;
  const ctx = canvas.getContext('2d');

  // HiDPI scaling — square
  const dpr = window.devicePixelRatio || 1;
  const S = 96;
  canvas.width  = S * dpr;
  canvas.height = S * dpr;
  ctx.scale(dpr, dpr);

  // ── 16 tesseract vertices ──
  const VERTS = [];
  for (let i = 0; i < 16; i++)
    VERTS.push([(i&1)?1:-1,(i&2)?1:-1,(i&4)?1:-1,(i&8)?1:-1]);

  // ── 32 edges ──
  const EDGES = [];
  for (let a = 0; a < 16; a++)
    for (let b = a+1; b < 16; b++) {
      const x = a^b;
      if (x && (x&(x-1))===0) EDGES.push([a,b]);
    }
  const NE = EDGES.length;

  function rot4(v, a, b, ang) {
    const r=v.slice(), c=Math.cos(ang), s=Math.sin(ang);
    r[a]=v[a]*c-v[b]*s; r[b]=v[a]*s+v[b]*c; return r;
  }

  // ── Supernova palette ──
  const PAL=[
    [255,20,80],[255,100,0],[255,220,0],[180,0,255],
    [0,180,255],[0,255,200],[255,0,180],[255,255,255]
  ];
  function lerpColor(ph, al) {
    const f=((ph%1)+1)%1, n=PAL.length, i=Math.floor(f*n)%n, t=f*n-Math.floor(f*n);
    const a=PAL[i],b=PAL[(i+1)%n];
    return `rgba(${Math.round(a[0]+(b[0]-a[0])*t)},${Math.round(a[1]+(b[1]-a[1])*t)},${Math.round(a[2]+(b[2]-a[2])*t)},${al})`;
  }

  // ── Face state ──
  const cx=S/2, cy=S/2;
  let blinkStart=-10, nextBlink=3.2+Math.random()*3;
  let lookStart=-10, nextLook=2+Math.random()*3;
  let targetLX=0, targetLY=0;
  let mood='smile', moodNext=6+Math.random()*6;

  function drawEye(ex, ey, idx, iris_dx, iris_dy, scY) {
    ctx.save();
    ctx.translate(ex, ey);
    ctx.scale(1, scY);
    ctx.beginPath(); ctx.arc(0,0,6.5,0,Math.PI*2);
    ctx.fillStyle='rgba(255,255,255,0.95)';
    ctx.shadowColor='rgba(255,255,255,0.55)'; ctx.shadowBlur=5;
    ctx.fill(); ctx.shadowBlur=0;
    ctx.beginPath(); ctx.arc(iris_dx,iris_dy,3.8,0,Math.PI*2);
    ctx.fillStyle='#0e1635'; ctx.fill();
    ctx.beginPath(); ctx.arc(iris_dx,iris_dy,2.1,0,Math.PI*2);
    ctx.fillStyle='#000014'; ctx.fill();
    ctx.beginPath(); ctx.arc(iris_dx+1.4,-0.8,1.1,0,Math.PI*2);
    ctx.fillStyle='rgba(255,255,255,0.92)'; ctx.fill();
    ctx.restore();
  }

  function drawMouth() {
    const mx=cx, my=cy+18;
    ctx.save();
    ctx.lineCap='round'; ctx.lineWidth=2.2;
    ctx.strokeStyle='rgba(255,255,255,0.88)';
    ctx.shadowColor='rgba(255,255,255,0.45)'; ctx.shadowBlur=4;
    ctx.beginPath();
    if (mood==='excited') {
      ctx.moveTo(mx-12,my-3); ctx.quadraticCurveTo(mx,my+10,mx+12,my-3);
    } else {
      ctx.moveTo(mx-9,my); ctx.quadraticCurveTo(mx,my+8,mx+9,my);
    }
    ctx.stroke(); ctx.shadowBlur=0;
    ctx.restore();
  }

  function drawFace(t) {
    // Blink
    const bd = t - blinkStart;
    let scY = 1;
    if (bd < 0.18) scY = 1 - Math.sin(bd/0.18*Math.PI)*0.88;
    if (t - blinkStart > nextBlink) { blinkStart=t; nextBlink=3+Math.random()*4; }

    // Look around
    const ld = t - lookStart;
    const decay = Math.max(0, 1 - ld*1.3);
    const idx=0, iris_dx=targetLX*decay, iris_dy=targetLY*decay;
    if (ld > nextLook) {
      lookStart=t; nextLook=2.5+Math.random()*3.5;
      targetLX=(Math.random()-0.5)*5; targetLY=(Math.random()-0.5)*2.5;
    }

    // Mood
    if (t > moodNext) {
      const m=['smile','smile','excited','smile'];
      mood=m[Math.floor(Math.random()*m.length)];
      moodNext=t+5+Math.random()*8;
    }

    // Wink: right eye squint
    const scY_r = (mood==='wink') ? 0.08 : scY;
    drawEye(cx-13, cy-2, 0, iris_dx, iris_dy, scY);
    drawEye(cx+13, cy-2, 1, iris_dx, iris_dy, scY_r);
    drawMouth();
  }

  function drawFrame(ts) {
    const t = ts*0.001;
    ctx.clearRect(0, 0, S, S);

    // ── Nebula smoke background — skip on mobile (expensive radial gradients) ──
    if(!isMobile){
      const nt=t*0.28;
      const clouds=[
        {x:cx+Math.sin(nt*0.9)*11,  y:cy+Math.cos(nt*0.6)*9,  r:38, c:[110,60,255]},
        {x:cx+Math.cos(nt*0.5)*13,  y:cy+Math.sin(nt*0.8)*10, r:32, c:[0,120,255]},
        {x:cx+Math.sin(nt*1.1)*8,   y:cy+Math.cos(nt*1.3)*12, r:28, c:[220,40,180]},
        {x:cx+Math.cos(nt*0.7)*10,  y:cy+Math.sin(nt*0.4)*8,  r:24, c:[255,80,40]},
      ];
      clouds.forEach(({x,y,r,c})=>{
        const g=ctx.createRadialGradient(x,y,0,x,y,r);
        g.addColorStop(0,`rgba(${c[0]},${c[1]},${c[2]},0.18)`);
        g.addColorStop(0.5,`rgba(${c[0]},${c[1]},${c[2]},0.07)`);
        g.addColorStop(1,`rgba(${c[0]},${c[1]},${c[2]},0)`);
        ctx.fillStyle=g;
        ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill();
      });
    }

    // Project tesseract — fixed distances, no zoom
    const W4=2.2, Z3=2.5, SCALE=40;
    const proj2d = VERTS.map(v => {
      let r=v.slice();
      r=rot4(r,0,3,t*0.70); r=rot4(r,1,3,t*0.53);
      r=rot4(r,0,1,t*0.34); r=rot4(r,2,3,t*0.41); r=rot4(r,1,2,t*0.22);
      const w4=1/(W4-r[3]);
      const z3=1/(Z3-r[2]*w4);
      return [cx+r[0]*w4*z3*SCALE, cy+r[1]*w4*z3*SCALE];
    });

    ctx.lineCap='round';

    // Pass 1 — bloom
    EDGES.forEach(([a,b],i)=>{
      const ph=((i/NE)*0.75+t*0.07)%1;
      ctx.beginPath(); ctx.moveTo(proj2d[a][0],proj2d[a][1]); ctx.lineTo(proj2d[b][0],proj2d[b][1]);
      ctx.strokeStyle=lerpColor(ph,0.07); ctx.lineWidth=13; ctx.shadowBlur=0; ctx.stroke();
    });
    // Pass 2 — mid glow
    EDGES.forEach(([a,b],i)=>{
      const ph=((i/NE)*0.75+t*0.07)%1;
      ctx.beginPath(); ctx.moveTo(proj2d[a][0],proj2d[a][1]); ctx.lineTo(proj2d[b][0],proj2d[b][1]);
      ctx.strokeStyle=lerpColor(ph,0.48); ctx.lineWidth=3.2;
      ctx.shadowColor=lerpColor(ph,1); ctx.shadowBlur=12; ctx.stroke();
    });
    ctx.shadowBlur=0;
    // Pass 3 — bright core
    EDGES.forEach(([a,b],i)=>{
      const ph=((i/NE)*0.75+t*0.07)%1;
      ctx.beginPath(); ctx.moveTo(proj2d[a][0],proj2d[a][1]); ctx.lineTo(proj2d[b][0],proj2d[b][1]);
      ctx.strokeStyle=lerpColor(ph,1); ctx.lineWidth=1.3;
      ctx.shadowColor='#fff'; ctx.shadowBlur=3; ctx.stroke();
    });
    ctx.shadowBlur=0;
    // Vertex sparkles
    proj2d.forEach((p,i)=>{
      const ph=((i/16)*0.6+t*0.05)%1;
      ctx.beginPath(); ctx.arc(p[0],p[1],2.2,0,Math.PI*2);
      ctx.fillStyle='rgba(255,255,255,0.90)';
      ctx.shadowColor=lerpColor(ph,1); ctx.shadowBlur=8; ctx.fill();
    });
    ctx.shadowBlur=0;

    // Animated face — drawn on top of the tesseract
    drawFace(t);

    // Mobile: 10fps — Desktop: 20fps
    if(!document.hidden) requestAnimationFrame(drawFrame);
  }

  // Pause when tab is hidden, resume on return
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden) requestAnimationFrame(drawFrame);
  });
  requestAnimationFrame(drawFrame);
})();
