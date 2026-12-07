(() => {
  const body = document.body;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isTouch = window.matchMedia('(hover: none)').matches;

  /* ---------- Always open at the top ----------
     Браузер запоминает, где ты был, и после обновления возвращает туда же,
     а ссылки меню добавляли в адрес #process и т.п. — поэтому сайт мог открыться посередине. */
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  const toTopNow = () => window.scrollTo({ top: 0, behavior: 'instant' });
  toTopNow();
  window.addEventListener('pageshow', toTopNow);

  /* Плавная прокрутка к разделам: медленный разгон и мягкое торможение.
     Длительность зависит от расстояния: от 0,9 до 2 секунд. */
  const SCROLL_OFFSET = 80; // высота шапки
  let scrollAnim = null;
  const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const stopScroll = () => { if (scrollAnim) { cancelAnimationFrame(scrollAnim); scrollAnim = null; } };

  const smoothScrollTo = (targetY) => {
    stopScroll();
    const maxY = document.documentElement.scrollHeight - window.innerHeight;
    const to = Math.max(0, Math.min(targetY, maxY));
    const from = window.scrollY;
    const dist = to - from;
    if (reduceMotion || Math.abs(dist) < 2) { window.scrollTo({ top: to, behavior: 'instant' }); return; }
    const duration = Math.min(2000, Math.max(900, Math.abs(dist) * 0.35));
    const start = performance.now();
    const step = (now) => {
      const t = Math.min((now - start) / duration, 1);
      window.scrollTo({ top: from + dist * easeInOutCubic(t), behavior: 'instant' });
      scrollAnim = t < 1 ? requestAnimationFrame(step) : null;
    };
    scrollAnim = requestAnimationFrame(step);
  };
  // если человек сам крутит колесо или касается экрана — отдаём управление ему
  ['wheel', 'touchstart', 'keydown'].forEach((ev) => window.addEventListener(ev, stopScroll, { passive: true }));

  // ссылки на разделы прокручивают плавно, но не меняют адрес страницы
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute('href').slice(1);
    const target = id === 'top' ? null : document.getElementById(id);
    if (id !== 'top' && !target) return;
    e.preventDefault();
    const y = target ? target.getBoundingClientRect().top + window.scrollY - SCROLL_OFFSET : 0;
    // меню на телефоне закрывается ~0,5 с — начинаем прокрутку чуть позже, чтобы не дёргалось
    const delay = a.closest('.nav') && window.innerWidth <= 920 ? 350 : 0;
    setTimeout(() => smoothScrollTo(y), delay);
  });

  /* ---------- Preloader ---------- */
  const finishLoading = () => {
    if (body.classList.contains('is-loaded')) return;
    body.classList.add('is-loaded');
    body.classList.remove('is-loading');
    startCounters();
  };
  window.addEventListener('load', () => setTimeout(finishLoading, reduceMotion ? 0 : 1100));
  setTimeout(finishLoading, 2500); // fallback, если шрифты долго грузятся

  /* ---------- Language (KZ / RU) ---------- */
  const i18nEls = [...document.querySelectorAll('[data-i18n]')];
  const ruText = new Map(i18nEls.map((el) => [el, el.innerHTML]));
  const langBtns = [...document.querySelectorAll('.lang__btn')];
  const langPill = document.querySelector('.lang__pill');
  // Язык при первом визите — по настройкам телефона/браузера посетителя:
  // смотрим его языки по порядку, первый из казахского/русского и побеждает.
  // Если ни того, ни другого нет — русский.
  const detectLang = () => {
    const prefs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''];
    for (const l of prefs) {
      const code = String(l).toLowerCase();
      if (code.startsWith('kk')) return 'kk';
      if (code.startsWith('ru')) return 'ru';
    }
    return 'ru';
  };
  let lang = detectLang();
  // Если человек уже сам выбирал язык кнопкой — его выбор важнее
  try {
    const saved = localStorage.getItem('lang');
    if (saved === 'kk' || saved === 'ru') lang = saved;
  } catch (e) {}

  const t = (key) => (lang === 'kk' ? window.I18N_KK[key] : window.I18N_RU_ARIA[key]) || key;

  const movePill = () => {
    const active = langBtns.find((b) => b.dataset.lang === lang);
    if (!active || !langPill) return;
    langPill.style.width = active.offsetWidth + 'px';
    langPill.style.transform = `translateX(${active.offsetLeft}px)`;
  };

  const ariaEls = [...document.querySelectorAll('[data-i18n-aria]')];
  const ruAria = new Map(ariaEls.map((el) => [el, el.getAttribute('aria-label')]));

  const applyLang = () => {
    i18nEls.forEach((el) => {
      const kk = window.I18N_KK[el.dataset.i18n];
      el.innerHTML = lang === 'kk' && kk ? kk : ruText.get(el);
    });
    ariaEls.forEach((el) => {
      const kk = window.I18N_KK[el.dataset.i18nAria];
      el.setAttribute('aria-label', lang === 'kk' && kk ? kk : ruAria.get(el));
    });
    document.documentElement.lang = lang === 'kk' ? 'kk' : 'ru';
    langBtns.forEach((b) => {
      const on = b.dataset.lang === lang;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    movePill();
    document.dispatchEvent(new CustomEvent('langchange'));
  };

  langBtns.forEach((btn) => btn.addEventListener('click', () => {
    if (btn.dataset.lang === lang) return;
    lang = btn.dataset.lang;
    try { localStorage.setItem('lang', lang); } catch (e) {}
    movePill();
    if (reduceMotion) { applyLang(); return; }
    body.classList.add('lang-switching');
    setTimeout(() => {
      applyLang();
      requestAnimationFrame(() => body.classList.remove('lang-switching'));
    }, 280);
  }));
  window.addEventListener('resize', movePill);
  document.fonts && document.fonts.ready.then(movePill);
  applyLang();

  /* ---------- WhatsApp links with a ready message ---------- */
  const WA_NUMBER = '77719078622';
  const waText = {
    ru: 'Здравствуйте! Я с сайта, хочу записаться на консультацию.',
    kk: 'Сәлеметсіз бе! Сайттан жазып отырмын, кеңеске жазылғым келеді.'
  };
  const updateWaLinks = () => {
    document.querySelectorAll('[data-wa]').forEach((a) => {
      a.href = `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(waText[lang])}`;
    });
  };
  updateWaLinks();
  document.addEventListener('langchange', updateWaLinks);

  /* ---------- Logo circle: tap toggles dark/light on touch screens ---------- */
  if (isTouch) {
    document.querySelectorAll('.logo').forEach((logo) => {
      logo.addEventListener('click', () => logo.classList.toggle('is-dark'));
    });
  }

  /* ---------- Year ---------- */
  document.getElementById('year').textContent = new Date().getFullYear();

  /* ---------- Header: scroll state + hide on scroll down ---------- */
  const header = document.getElementById('header');
  const toTop = document.getElementById('toTop');
  let lastY = 0;
  const onScroll = () => {
    const y = window.scrollY;
    header.classList.toggle('is-scrolled', y > 30);
    if (!body.classList.contains('menu-open')) {
      header.classList.toggle('is-hidden', y > lastY && y > 500);
    }
    toTop.classList.toggle('is-visible', y > 800);
    lastY = y;
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- Mobile menu ---------- */
  const burger = document.getElementById('burger');
  const nav = document.getElementById('nav');
  const setMenu = (open) => {
    nav.classList.toggle('is-open', open);
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', t(open ? 'aria.menuClose' : 'aria.menuOpen'));
    body.classList.toggle('menu-open', open);
    if (open) header.classList.remove('is-hidden');
  };
  burger.addEventListener('click', () => setMenu(!nav.classList.contains('is-open')));
  nav.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setMenu(false)));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
  window.addEventListener('resize', () => { if (window.innerWidth > 920) setMenu(false); });

  /* ---------- Active nav link ---------- */
  const links = [...document.querySelectorAll('.nav__link')];
  const sections = links.map((l) => document.querySelector(l.getAttribute('href'))).filter(Boolean);
  const navObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        links.forEach((l) => l.classList.toggle('is-active', l.getAttribute('href') === '#' + entry.target.id));
      }
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  sections.forEach((s) => navObserver.observe(s));

  /* ---------- Scroll reveal with stagger ---------- */
  const revealObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const el = entry.target;
      el.classList.add('is-visible');
      // после появления снимаем классы, чтобы вернуть элементу его собственные ховер-переходы
      const delay = parseFloat(el.style.getPropertyValue('--rd')) || 0;
      setTimeout(() => el.classList.remove('reveal', 'is-visible'), 1200 + delay * 1000);
      revealObserver.unobserve(entry.target);
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

  document.querySelectorAll('.reveal').forEach((el) => {
    const siblings = [...el.parentElement.children].filter((c) => c.classList.contains('reveal'));
    const i = siblings.indexOf(el);
    el.style.setProperty('--rd', `${Math.min(i, 6) * 0.09}s`);
    revealObserver.observe(el);
  });

  /* ---------- Counters ---------- */
  function startCounters() {
    document.querySelectorAll('[data-count]').forEach((el) => {
      const target = +el.dataset.count;
      if (reduceMotion) { el.textContent = target; return; }
      const duration = 2000;
      const start = performance.now() + 1200;
      const tick = (now) => {
        const t = Math.min(Math.max((now - start) / duration, 0), 1);
        const eased = 1 - Math.pow(1 - t, 4);
        el.textContent = Math.round(target * eased);
        if (t < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  /* ---------- Parallax photo + process progress ---------- */
  const parallaxEls = document.querySelectorAll('.parallax');
  const process = document.querySelector('.process');
  const progress = document.querySelector('.process__progress');
  let ticking = false;
  const onFrame = () => {
    const y = window.scrollY;
    if (!reduceMotion) {
      parallaxEls.forEach((el) => {
        el.style.translate = `0 ${-y * parseFloat(el.dataset.speed || 0.1)}px`;
      });
    }
    if (process && progress) {
      const r = process.getBoundingClientRect();
      const p = Math.min(Math.max((window.innerHeight * 0.8 - r.top) / (r.height * 0.7), 0), 1);
      progress.style.setProperty('--p', p.toFixed(3));
    }
    ticking = false;
  };
  window.addEventListener('scroll', () => {
    if (!ticking) { requestAnimationFrame(onFrame); ticking = true; }
  }, { passive: true });
  onFrame();

  /* ---------- Service cards: fill from cursor ---------- */
  document.querySelectorAll('.service').forEach((card) => {
    card.addEventListener('mouseenter', (e) => {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - r.left}px`);
      card.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
    card.addEventListener('mouseleave', (e) => {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - r.left}px`);
      card.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
  });

  /* ---------- Prefill topic from service/price buttons ---------- */
  const topic = document.getElementById('topic');
  const syncTopic = () => topic.classList.toggle('has-value', !!topic.value);
  topic.addEventListener('change', syncTopic);
  document.querySelectorAll('[data-service]').forEach((el) => {
    el.addEventListener('click', () => {
      topic.value = el.dataset.service;
      syncTopic();
    });
  });

  /* ---------- Reviews slider ---------- */
  const track = document.getElementById('revTrack');
  const slider = track.parentElement;
  const slides = [...track.children];
  const prev = document.getElementById('revPrev');
  const next = document.getElementById('revNext');
  const dotsWrap = document.getElementById('revDots');
  let index = 0;

  const perView = () => (window.innerWidth > 920 ? 2 : 1);
  const maxIndex = () => Math.max(slides.length - perView(), 0);

  const buildDots = () => {
    dotsWrap.innerHTML = '';
    for (let i = 0; i <= maxIndex(); i++) {
      const d = document.createElement('button');
      d.setAttribute('aria-label', `${t('aria.review')} ${i + 1}`);
      d.addEventListener('click', () => go(i));
      dotsWrap.appendChild(d);
    }
  };
  const go = (i) => {
    index = Math.min(Math.max(i, 0), maxIndex());
    const gap = parseFloat(getComputedStyle(track).gap) || 0;
    const offset = index * (slides[0].offsetWidth + gap);
    track.style.transform = `translateX(${-offset}px)`;
    prev.disabled = index === 0;
    next.disabled = index === maxIndex();
    [...dotsWrap.children].forEach((d, k) => d.classList.toggle('is-active', k === index));
  };
  prev.addEventListener('click', () => go(index - 1));
  next.addEventListener('click', () => go(index + 1));
  window.addEventListener('resize', () => { buildDots(); go(index); });
  document.addEventListener('langchange', () => {
    buildDots(); go(index);
    burger.setAttribute('aria-label', t(nav.classList.contains('is-open') ? 'aria.menuClose' : 'aria.menuOpen'));
  });
  buildDots();
  go(0);

  // drag / swipe
  let startX = 0, dx = 0, dragging = false;
  slider.addEventListener('pointerdown', (e) => {
    dragging = true; startX = e.clientX; dx = 0;
    slider.classList.add('is-dragging');
  });
  window.addEventListener('pointermove', (e) => { if (dragging) dx = e.clientX - startX; });
  window.addEventListener('pointerup', () => {
    if (!dragging) return;
    dragging = false;
    slider.classList.remove('is-dragging');
    if (Math.abs(dx) > 50) go(index + (dx < 0 ? 1 : -1));
  });

  /* ---------- Accordion ---------- */
  document.querySelectorAll('.acc').forEach((acc) => {
    const head = acc.querySelector('.acc__head');
    head.addEventListener('click', () => {
      const open = !acc.classList.contains('is-open');
      document.querySelectorAll('.acc.is-open').forEach((o) => {
        o.classList.remove('is-open');
        o.querySelector('.acc__head').setAttribute('aria-expanded', 'false');
      });
      acc.classList.toggle('is-open', open);
      head.setAttribute('aria-expanded', String(open));
    });
  });

  /* ---------- Phone mask (+7) ---------- */
  const phone = document.getElementById('phone');
  phone.addEventListener('input', () => {
    let d = phone.value.replace(/\D/g, '');
    if (d.startsWith('8')) d = '7' + d.slice(1);
    if (d && !d.startsWith('7')) d = '7' + d;
    d = d.slice(0, 11);
    let out = d ? '+7' : '';
    if (d.length > 1) out += ' (' + d.slice(1, 4);
    if (d.length >= 4) out += ')';
    if (d.length > 4) out += ' ' + d.slice(4, 7);
    if (d.length > 7) out += '-' + d.slice(7, 9);
    if (d.length > 9) out += '-' + d.slice(9, 11);
    phone.value = out;
  });

  /* ---------- Form ---------- */
  const form = document.getElementById('form');
  const nameInput = document.getElementById('name');
  const agree = document.getElementById('agree');
  const submitBtn = form.querySelector('button[type="submit"]');

  const setInvalid = (el, bad) => {
    const wrap = el.closest('.field') || el.closest('.check');
    wrap.classList.remove('is-invalid');
    if (bad) { void wrap.offsetWidth; wrap.classList.add('is-invalid'); }
  };
  [nameInput, phone].forEach((el) => el.addEventListener('input', () => setInvalid(el, false)));
  agree.addEventListener('change', () => setInvalid(agree, false));

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const badName = nameInput.value.trim().length < 2;
    const badPhone = phone.value.replace(/\D/g, '').length !== 11;
    const badAgree = !agree.checked;
    setInvalid(nameInput, badName);
    setInvalid(phone, badPhone);
    setInvalid(agree, badAgree);
    if (badName || badPhone || badAgree) return;

    // Заявка уходит в WhatsApp юриста: открываем чат с готовым текстом
    const kk = lang === 'kk';
    const topicText = topic.value ? topic.options[topic.selectedIndex].text.trim() : '';
    const msg = document.getElementById('message').value.trim();
    const lines = [
      kk ? 'Сәлеметсіз бе! Сайттан өтінім.' : 'Здравствуйте! Заявка с сайта.',
      '',
      `${kk ? 'Аты' : 'Имя'}: ${nameInput.value.trim()}`,
      `${kk ? 'Телефон' : 'Телефон'}: ${phone.value}`,
    ];
    if (topicText) lines.push(`${kk ? 'Бағыты' : 'Направление'}: ${topicText}`);
    if (msg) lines.push(`${kk ? 'Жағдай' : 'Ситуация'}: ${msg}`);
    const url = `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(lines.join('\n'))}`;

    const win = window.open(url, '_blank', 'noopener');
    if (!win) window.location.href = url; // если браузер заблокировал новое окно

    submitBtn.classList.add('is-loading');
    setTimeout(() => {
      submitBtn.classList.remove('is-loading');
      form.classList.add('is-sent');
    }, 600);
  });

  document.getElementById('formReset').addEventListener('click', () => {
    form.reset();
    syncTopic();
    form.classList.remove('is-sent');
  });
})();
