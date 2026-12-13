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
