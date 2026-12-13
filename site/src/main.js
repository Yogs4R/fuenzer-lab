(function () {
  'use strict';
  var html = document.documentElement;
  var dict = window.FZ_I18N || { en: {}, id: {} };
  var lang = 'en';

  function store(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* private mode */
    }
  }
  function read(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  function t(key) {
    return (dict[lang] && dict[lang][key]) || dict.en[key] || '';
  }

  // Theme (the class is already set before paint by the inline script in <head>)
  var themeIcon = document.getElementById('theme-icon');
  function syncThemeIcon() {
    themeIcon.textContent = html.classList.contains('dark') ? 'light_mode' : 'dark_mode';
  }
  syncThemeIcon();
  document.getElementById('theme-toggle').addEventListener('click', function () {
    var dark = html.classList.toggle('dark');
    store('fz-theme', dark ? 'dark' : 'light');
    syncThemeIcon();
  });

  // Reveal sections the first time they scroll into view
  var reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        });
      },
      { rootMargin: '0px 0px -10% 0px' },
    );
    reveals.forEach(function (el) {
      io.observe(el);
    });
  } else {
    reveals.forEach(function (el) {
      el.classList.add('is-visible');
    });
  }

  // Mobile menu
  var menuBtn = document.getElementById('menu-toggle');
  var menu = document.getElementById('mobile-menu');
  function setMenu(open) {
    if (!menuBtn || !menu) return;
    menu.hidden = !open;
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    document.getElementById('menu-icon').textContent = open ? 'close' : 'menu';
  }
  if (menuBtn && menu) {
    menuBtn.addEventListener('click', function () {
      setMenu(menu.hidden);
    });
    menu.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () {
        setMenu(false);
      });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !menu.hidden) {
        setMenu(false);
        menuBtn.focus();
      }
    });
    matchMedia('(min-width: 768px)').addEventListener('change', function (e) {
      if (e.matches) setMenu(false);
    });
  }

  // Copy helper
  function copy(text, icon) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(function () {});
    }
    if (icon) {
      icon.textContent = 'check';
      setTimeout(function () {
        icon.textContent = 'content_copy';
      }, 1500);
    }
  }

  // Demo Lab join line: set data-join-code on #demo-join (e.g. FZ-AB12) to show it
  var join = document.getElementById('demo-join');
  var joinCode = join && join.getAttribute('data-join-code');
  if (joinCode && /^FZ-[A-Z0-9]{4}$/.test(joinCode)) {
    var joinCmd = '/lab join ' + joinCode;
    document.getElementById('demo-join-cmd').textContent = joinCmd;
    var joinBtn = document.getElementById('demo-join-copy');
    joinBtn.addEventListener('click', function () {
      copy(joinCmd, joinBtn.querySelector('.material-symbols-outlined'));
    });
    join.hidden = false;
  }

  // Install tabs
  var tabs = document.querySelectorAll('.install-tab');
  var panels = document.querySelectorAll('.install-panel');
  var activeTab = 'npx';
  function selectTab(target, focus) {
    activeTab = target;
    tabs.forEach(function (tab) {
      var selected = tab.getAttribute('data-install-tab') === target;
      tab.setAttribute('aria-selected', selected ? 'true' : 'false');
      tab.setAttribute('tabindex', selected ? '0' : '-1');
      tab.classList.toggle('border-mint-glow', selected);
      tab.classList.toggle('text-mint-glow', selected);
      tab.classList.toggle('bg-light-inverse-surface', selected);
      tab.classList.toggle('dark:bg-dark-surface-container-lowest', selected);
      tab.classList.toggle('border-transparent', !selected);
      tab.classList.toggle('text-dark-on-surface-variant', !selected);
      if (selected && focus) tab.focus();
    });
    panels.forEach(function (panel) {
      panel.hidden = panel.id !== 'install-panel-' + target;
    });
  }
  tabs.forEach(function (tab, i) {
    tab.addEventListener('click', function () {
      selectTab(tab.getAttribute('data-install-tab'), false);
    });
    tab.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      var next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      selectTab(next.getAttribute('data-install-tab'), true);
    });
  });
  var copyInstall = document.getElementById('copy-install-btn');
  if (copyInstall) {
    copyInstall.addEventListener('click', function () {
      var code = document.querySelector('#install-panel-' + activeTab + ' code');
      copy(code.textContent.trim(), document.getElementById('copy-install-icon'));
    });
  }
  document.querySelectorAll('.qs-copy-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      copy(btn.getAttribute('data-copy-cmd'), btn.querySelector('.material-symbols-outlined'));
    });
  });

  // Language
  var langButtons = document.querySelectorAll('[data-lang]');
  function setLang(next, save) {
    lang = dict[next] ? next : 'en';
    html.lang = lang;
    // Pages other than the home page carry their own titles as data-title-<lang> on <html>.
    var pageTitle = html.getAttribute('data-title-' + lang);
    document.title = pageTitle || t('meta.title');
    var desc = document.querySelector('meta[name="description"]');
    if (desc && !pageTitle) desc.setAttribute('content', t('meta.description'));
    document.querySelectorAll('[data-lang-block]').forEach(function (el) {
      el.hidden = el.getAttribute('data-lang-block') !== lang;
    });
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      var v = t(el.getAttribute('data-i18n'));
      if (v) el.textContent = v;
    });
    document.querySelectorAll('[data-i18n-html]').forEach(function (el) {
      var v = t(el.getAttribute('data-i18n-html'));
      if (v) el.innerHTML = v;
    });
    document.querySelectorAll('[data-i18n-aria]').forEach(function (el) {
      var v = t(el.getAttribute('data-i18n-aria'));
      if (v) el.setAttribute('aria-label', v);
    });
    langButtons.forEach(function (btn) {
      var active = btn.getAttribute('data-lang') === lang;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      btn.classList.toggle('bg-light-primary', active);
      btn.classList.toggle('dark:bg-dark-primary', active);
      btn.classList.toggle('text-light-on-primary', active);
      btn.classList.toggle('dark:text-dark-on-primary', active);
      btn.classList.toggle('text-light-on-surface-variant', !active);
      btn.classList.toggle('dark:text-dark-on-surface-variant', !active);
    });
    if (save) store('fz-lang', lang);
  }
  langButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      setLang(btn.getAttribute('data-lang'), true);
    });
  });
  var fromUrl = new URLSearchParams(location.search).get('lang');
  // English unless the visitor picked a language (saved) or the link asks for one (?lang=id).
  var initial = fromUrl || read('fz-lang') || 'en';
  if (initial !== 'en') setLang(initial, Boolean(fromUrl));

  // Analytics. Cloudflare Web Analytics is cookieless and enabled in the Pages dashboard.
  // Google Analytics 4 loads only after the visitor accepts cookies. Set the GA4
  // Measurement ID here (it is public, not a secret); empty turns GA and the banner off.
  var GA_ID = 'G-TJVB5ZV8BZ';
  function loadGa() {
    if (window.gtag) return;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () {
      window.dataLayer.push(arguments);
    };
    window.gtag('js', new Date());
    window.gtag('config', GA_ID);
    var tag = document.createElement('script');
    tag.async = true;
    tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA_ID);
    document.head.appendChild(tag);
  }
  function consentBanner() {
    var old = document.getElementById('consent');
    if (old) old.remove();
    var box = document.createElement('div');
    box.id = 'consent';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-live', 'polite');
    box.setAttribute('aria-label', t('consent.title'));
    box.className =
      'fixed z-40 inset-x-0 bottom-0 border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest/95 dark:bg-dark-surface-container-high/95 backdrop-blur text-light-on-surface dark:text-dark-on-surface shadow-[0_-4px_16px_rgba(0,0,0,0.08)]';
    var inner = document.createElement('div');
    inner.className =
      'max-w-6xl mx-auto px-page-margin py-3 flex flex-col sm:flex-row sm:items-center gap-gutter-sm sm:gap-gutter-lg';
    var text = document.createElement('p');
    text.className =
      'flex-1 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant';
    text.innerHTML = t('consent.text');
    var row = document.createElement('div');
    row.className = 'flex shrink-0 gap-gutter-sm justify-end';
    function button(label, primary, value) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.className =
        'h-9 px-4 rounded font-label text-label-lg ' +
        (primary
          ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
          : 'border border-light-outline-variant dark:border-dark-outline-variant');
      b.addEventListener('click', function () {
        store('fz-consent', value);
        box.remove();
        if (value === 'granted') loadGa();
        else if (window.gtag) location.reload();
      });
      return b;
    }
    row.appendChild(button(t('consent.decline'), false, 'denied'));
    row.appendChild(button(t('consent.accept'), true, 'granted'));
    inner.appendChild(text);
    inner.appendChild(row);
    box.appendChild(inner);
    document.body.appendChild(box);
  }
  var cookieLink = document.getElementById('cookie-settings');
  if (GA_ID) {
    var consent = read('fz-consent');
    if (consent === 'granted') loadGa();
    else if (!consent) consentBanner();
    if (cookieLink) {
      cookieLink.hidden = false;
      cookieLink.addEventListener('click', consentBanner);
    }
  }

  // Demo video: set data-youtube-id on #demo-video once the video is public
  var video = document.getElementById('demo-video');
  var videoId = video && video.getAttribute('data-youtube-id');
  if (videoId && /^[\w-]{6,20}$/.test(videoId)) {
    var frame = document.createElement('iframe');
    frame.src = 'https://www.youtube-nocookie.com/embed/' + videoId;
    frame.title = 'Fuenzer Lab demo';
    frame.loading = 'lazy';
    frame.allow =
      'accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    frame.allowFullscreen = true;
    frame.className = 'w-full h-full';
    video.className =
      'aspect-video w-full rounded-md overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant bg-black';
    video.replaceChildren(frame);
  }

  // GitHub star count (cached per tab session; stays hidden if the API fails)
  var starEls = document.querySelectorAll('[data-star-count]');
  var starSeps = document.querySelectorAll('[data-star-sep]');
  function showStars(n) {
    if (!starEls.length || typeof n !== 'number' || n < 1) return;
    var text = new Intl.NumberFormat('en', { notation: 'compact' }).format(n);
    starEls.forEach(function (el) {
      el.textContent = text;
      el.hidden = false;
    });
    starSeps.forEach(function (el) {
      el.hidden = false;
    });
  }
  var cached;
  try {
    cached = JSON.parse(sessionStorage.getItem('fz-stars') || 'null');
  } catch {
    cached = null;
  }
  if (cached && Date.now() - cached.at < 10 * 60 * 1000) {
    showStars(cached.n);
  } else if (starEls.length && window.fetch) {
    fetch('https://api.github.com/repos/Yogs4R/fuenzer-lab', {
      headers: { Accept: 'application/vnd.github+json' },
    })
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .then(function (repo) {
        if (!repo) return;
        showStars(repo.stargazers_count);
        try {
          sessionStorage.setItem(
            'fz-stars',
            JSON.stringify({ n: repo.stargazers_count, at: Date.now() }),
          );
        } catch {
          /* ignore */
        }
      })
      .catch(function () {});
  }
})();
