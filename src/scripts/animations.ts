// Animations du site : défilement doux (Lenis) + GSAP (ScrollTrigger, SplitText).
//
// Attributs utilisés dans les composants :
//   data-enter          entrée de bannière (CSS seul, voir styles/motion.css ; --d = retard)
//   data-enter-title    grand titre de bannière, lignes qui montent derrière un masque
//   data-enter-chars    petite ligne en capitales, lettre après lettre
//   data-reveal         apparition au défilement : fondu + montée (« side » : depuis la droite,
//                       dans une zone à débord masqué uniquement ; « left » :
//                       depuis la gauche ; « fil » : le long du fil des étapes)
//   data-reveal-title   titre de section, lignes qui montent derrière un masque
//   data-unveil         photo qui se découvre (« up » ou « left ») avec un léger dézoom
//   data-curtain        carte qui s'ouvre comme un rideau (« left » / « right » : sa place)
//   data-pop            médaillon qui se pose après l'ouverture des cartes
//   data-row            rangée : son filet se trace, puis son contenu apparaît
//   data-steps          étapes : le fil qui les relie se trace
//   data-draw           icône au trait qui se dessine (dans un bloc data-reveal)
//   data-wipe           détail révélé de gauche à droite (dans un bloc data-reveal)
//   data-parallax       photo qui se déplace dans son cadre (« hero » : photo de bannière)
//   data-drift          bloc qui défile à une autre vitesse (en px, ordinateur)
//   data-hero-exit      contenu de bannière qui s'efface en quittant l'écran (ordinateur)
//   data-open           bandeau photo dont le cadre s'ouvre au défilement
//   data-light          photo monochrome dont la lumière monte au défilement
//   data-count          chiffre qui défile jusqu'à sa valeur
//   data-footer         pied de page : colonnes, grand nom, puis mentions
//
// Règles :
// - seul ce qui se trouve encore SOUS l'écran au lancement est masqué, et par ce script
//   uniquement. Ce qui est déjà visible (ou au-dessus) n'est jamais touché : pas de
//   clignotement, et une section atteinte par une ancre est lisible immédiatement ;
// - une fois jouée, une apparition retire ses styles : la page retrouve son rendu d'origine ;
// - tout est créé à chaque page et annulé avant de la quitter (astro:before-swap) ;
// - « réduire les animations » : rien n'est lancé, le contenu s'affiche tel quel.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

gsap.registerPlugin(ScrollTrigger, SplitText);

const MOTION = '(prefers-reduced-motion: no-preference)';
/** Souris et grand écran : effets de profondeur liés au défilement. */
const DESKTOP = `${MOTION} and (hover: hover) and (pointer: fine) and (min-width: 1024px)`;
const EASE = 'power3.out';
/** clamp() : un élément tout en bas de page se déclenche au plus tard en fin de défilement. */
const START = 'clamp(top 88%)';
/** Agrandissement des photos en parallaxe (même valeur dans styles/motion.css). */
const PARALLAX_SCALE = 1.06;
/** Déplacement de ces photos, en % : toujours inférieur à la marge créée par l'agrandissement (3 %). */
const PARALLAX_SHIFT = 2.75;

let mm: gsap.MatchMedia | null = null;
let lenis: Lenis | null = null;

const all = (selector: string) => gsap.utils.toArray<HTMLElement>(selector);
const isBelow = (el: Element) => el.getBoundingClientRect().top >= window.innerHeight;
/** Éléments encore sous l'écran (mesurés avant toute écriture de style). */
const below = (selector: string) => all(selector).filter(isBelow);
/** Au doigt, le défilement est géré par le système : un léger lissage évite les à-coups (Safari iOS). */
const scrub = () => (matchMedia('(pointer: coarse)').matches ? 0.5 : true);

// ---------------------------------------------------------------------------------------------
// Défilement doux et ancres
// ---------------------------------------------------------------------------------------------

/** Position d'une ancre sans tenir compte des transformations en cours (apparition, parallaxe). */
function anchorTop(el: HTMLElement) {
  let top = 0;
  for (let node: HTMLElement | null = el; node; node = node.offsetParent as HTMLElement | null) top += node.offsetTop;
  return Math.max(0, top - (parseFloat(getComputedStyle(el).scrollMarginTop) || 0));
}

/**
 * Ancres de la page en cours. Astro ClientRouter reste seul responsable de la navigation
 * (adresse, historique, focus) : il place la page sur la cible dès le clic. On note donc la
 * position de départ AVANT lui, puis on rejoue le trajet en douceur APRÈS lui, dans la même image.
 * (L'option « anchors » de Lenis calculait la cible après le saut d'Astro, mais à partir de la
 * position d'avant : elle ramenait la page à son point de départ.)
 */
function setupAnchors(scroll: Lenis, signal: AbortSignal) {
  let from: number | null = null;

  window.addEventListener(
    'click',
    (e) => {
      const link = (e.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href]');
      const samePage = link?.hash && link.pathname + link.search === location.pathname + location.search && link.origin === location.origin;
      from = samePage ? window.scrollY : null;
    },
    { capture: true, signal },
  );

  window.addEventListener(
    'click',
    (e) => {
      const start = from;
      from = null;
      // Clic non géré par Astro (nouvel onglet, ctrl + clic…) : rien à rejouer.
      if (start === null || !e.defaultPrevented) return;
      const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (!target || target instanceof HTMLDialogElement) return;
      window.scrollTo({ top: start, behavior: 'instant' });
      scroll.resize(); // Lenis repart de la position réelle
      scroll.scrollTo(anchorTop(target), { duration: 1.3, easing: gsap.parseEase('power3.inOut') });
    },
    { signal },
  );
}

function setupLenis() {
  const controller = new AbortController();
  const scroll = new Lenis({
    // Les zones qui défilent seules (pop-up, menu mobile) gardent le défilement natif.
    prevent: (node) => !!node.closest('dialog, #site-menu, [data-lenis-prevent]'),
  });
  lenis = scroll;
  const raf = (time: number) => scroll.raf(time * 1000);
  scroll.on('scroll', ScrollTrigger.update);
  gsap.ticker.add(raf);
  gsap.ticker.lagSmoothing(0);
  setupAnchors(scroll, controller.signal);
  // Pop-up déjà ouvert (lien direct) : la page derrière ne défile pas.
  if (document.querySelector('dialog[open]')) scroll.stop();

  return () => {
    controller.abort();
    gsap.ticker.remove(raf);
    scroll.destroy();
    lenis = null;
  };
}

// ---------------------------------------------------------------------------------------------
// Titres
// ---------------------------------------------------------------------------------------------

/** Lignes qui montent derrière un masque ; le texte d'origine est rétabli à la fin. */
function splitLines(el: HTMLElement, vars: gsap.TweenVars) {
  SplitText.create(el, {
    type: 'lines',
    mask: 'lines',
    linesClass: 'fx-ligne',
    aria: 'none',
    autoSplit: true,
    onSplit: (self) =>
      gsap.from(self.lines, {
        y: '1.4em',
        duration: 1.25,
        ease: 'power4.out',
        stagger: 0.11,
        onComplete: () => {
          self.revert();
        },
        ...vars,
      }),
  });
}

function enterTitles() {
  all('[data-enter-title]').forEach((el) => {
    splitLines(el, { delay: 0.2, duration: 1.4, stagger: 0.13 });
    el.classList.add('is-ready');
  });
  all('[data-enter-chars]').forEach((el) => {
    const split = SplitText.create(el, { type: 'words,chars' });
    gsap.from(split.chars, {
      opacity: 0,
      y: '0.7em',
      duration: 0.9,
      ease: EASE,
      delay: 0.1,
      stagger: 0.035,
      onComplete: () => {
        split.revert();
      },
    });
    el.classList.add('is-ready');
  });
}

function revealTitles(titles: HTMLElement[]) {
  titles.forEach((el) => splitLines(el, { scrollTrigger: { trigger: el, start: START, once: true } }));
}

// ---------------------------------------------------------------------------------------------
// Blocs
// ---------------------------------------------------------------------------------------------

/**
 * Joue une apparition à l'entrée dans l'écran. Les éléments déjà dépassés (ancre, défilement
 * rapide) s'affichent tout de suite et ne comptent pas dans le décalage : sans cela, ceux qui
 * sont à l'écran attendraient que tous les précédents soient passés.
 */
function onEnter(
  items: HTMLElement[],
  each: number,
  play: (el: HTMLElement, delay: number) => void,
  skip: (el: HTMLElement) => void,
) {
  if (!items.length) return;
  ScrollTrigger.batch(items, {
    start: START,
    once: true,
    interval: 0.06,
    onEnter: (batch) => {
      const entered = (batch as HTMLElement[]).map((el) => ({ el, passed: el.getBoundingClientRect().bottom < 0 }));
      let index = 0;
      entered.forEach(({ el, passed }) => {
        if (passed) skip(el);
        else play(el, Math.min(index++ * each, 0.6));
      });
    },
  });
}

/** Détails animés à l'intérieur d'un bloc : icônes au trait et éléments révélés de gauche à droite. */
const strokesOf = (el: HTMLElement) =>
  Array.from(el.querySelectorAll<SVGGeometryElement>('[data-draw] :is(path, circle, rect)'));
const wipesOf = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLElement>('[data-wipe]'));

function revealBlocks(items: HTMLElement[]) {
  const wide = window.innerWidth > 640;
  const offset = (kind?: string) => {
    if (kind === 'side') return { x: 44, y: 0 };
    // Depuis la gauche : un décalage vers la droite élargirait la page sur mobile.
    if (kind === 'left') return { x: -28, y: 0 };
    // Étapes : chaque point glisse le long du fil (horizontal, ou vertical sur mobile).
    if (kind === 'fil') return wide ? { x: -26, y: 0 } : { x: 0, y: -18 };
    return { x: 0, y: 28 };
  };

  items.forEach((el) => {
    gsap.set(el, { opacity: 0, ...offset(el.dataset.reveal) });
    strokesOf(el).forEach((s) => {
      const length = s.getTotalLength();
      gsap.set(s, { strokeDasharray: length, strokeDashoffset: length });
    });
    const wipes = wipesOf(el);
    if (wipes.length) gsap.set(wipes, { clipPath: 'inset(0% 100% 0% 0%)' });
  });

  onEnter(
    items,
    0.1,
    (el, delay) => {
      gsap.to(el, { opacity: 1, x: 0, y: 0, duration: 1, ease: EASE, delay, clearProps: 'opacity,transform' });
      const strokes = strokesOf(el);
      if (strokes.length) {
        gsap.to(strokes, {
          strokeDashoffset: 0,
          duration: 1.4,
          ease: 'power2.inOut',
          delay: delay + 0.2,
          stagger: 0.15,
          clearProps: 'strokeDasharray,strokeDashoffset',
        });
      }
      const wipes = wipesOf(el);
      if (wipes.length) {
        gsap.to(wipes, {
          clipPath: 'inset(0% 0% 0% 0%)',
          duration: 0.9,
          ease: 'power2.inOut',
          delay: delay + 0.45,
          clearProps: 'clipPath',
        });
      }
    },
    (el) => {
      gsap.set(el, { clearProps: 'opacity,transform' });
      const strokes = strokesOf(el);
      if (strokes.length) gsap.set(strokes, { clearProps: 'strokeDasharray,strokeDashoffset' });
      const wipes = wipesOf(el);
      if (wipes.length) gsap.set(wipes, { clearProps: 'clipPath' });
    },
  );
}

/** Remplace le filet (bordure) par un trait animé, le temps de l'effet : même place, même couleur. */
function prepareRule(el: HTMLElement, vertical = false) {
  const style = getComputedStyle(el);
  el.style.setProperty('--fx-couleur', vertical ? style.borderLeftColor : style.borderTopColor);
  el.style.setProperty('--fx-trait', '0');
  el.classList.add('fx-filet');
  el.classList.toggle('fx-filet--v', vertical);
}
function clearRule(el: HTMLElement) {
  el.classList.remove('fx-filet', 'fx-filet--v');
  el.style.removeProperty('--fx-couleur');
  el.style.removeProperty('--fx-trait');
}

function revealRows(rows: HTMLElement[]) {
  rows.forEach((el) => {
    prepareRule(el);
    gsap.set(el.children, { opacity: 0, y: 16 });
  });
  onEnter(
    rows,
    0.12,
    (el, delay) => {
      gsap.to(el, { '--fx-trait': 1, duration: 1.2, ease: 'power3.inOut', delay, onComplete: () => clearRule(el) });
      gsap.to(el.children, {
        opacity: 1,
        y: 0,
        duration: 0.9,
        ease: EASE,
        delay: delay + 0.3,
        stagger: 0.08,
        clearProps: 'opacity,transform',
      });
    },
    (el) => {
      clearRule(el);
      gsap.set(el.children, { clearProps: 'opacity,transform' });
    },
  );
  return () => rows.forEach(clearRule);
}

/** Étapes : fil horizontal tracé d'un trait (ordinateur), fil vertical qui suit la lecture (mobile). */
function traceSteps(list: HTMLElement, vertical: boolean) {
  prepareRule(list, vertical);
  gsap.to(list, {
    '--fx-trait': 1,
    duration: 1.8,
    ease: vertical ? 'none' : 'power2.inOut',
    onComplete: vertical ? undefined : () => clearRule(list),
    scrollTrigger: vertical
      ? { trigger: list, start: 'top 80%', end: 'bottom 70%', scrub: scrub() }
      : { trigger: list, start: START, once: true },
  });
}

// ---------------------------------------------------------------------------------------------
// Photos et cartes
// ---------------------------------------------------------------------------------------------

const OPEN = 'inset(0% 0% 0% 0%)';
const CLOSED: Record<string, string> = {
  up: 'inset(100% 0% 0% 0%)',
  left: 'inset(0% 100% 0% 0%)',
};

/** Une photo entièrement masquée n'est pas toujours chargée à temps par le navigateur : on l'anticipe. */
function preloadBefore(frame: HTMLElement) {
  const images = frame.querySelectorAll<HTMLImageElement>('img[loading="lazy"]');
  if (!images.length) return;
  ScrollTrigger.create({
    trigger: frame,
    start: 'top bottom+=700',
    once: true,
    onEnter: () => images.forEach((img) => (img.loading = 'eager')),
  });
}

function unveilPhotos(frames: HTMLElement[]) {
  const image = (frame: HTMLElement) => frame.querySelector('img');
  // La photo en parallaxe garde son agrandissement ; les autres retrouvent leurs styles.
  const settled = (frame: HTMLElement): gsap.TweenVars =>
    frame.hasAttribute('data-parallax') ? { scale: PARALLAX_SCALE } : { scale: 1, clearProps: 'transform,transition' };

  frames.forEach((frame) => {
    preloadBefore(frame);
    gsap.set(frame, { clipPath: CLOSED[frame.dataset.unveil ?? ''] ?? CLOSED.up });
    const img = image(frame);
    if (img) gsap.set(img, { scale: 1.28, transition: 'none' });
  });
  onEnter(
    frames,
    0.12,
    (frame, delay) => {
      gsap.to(frame, { clipPath: OPEN, duration: 1.25, ease: 'power3.inOut', delay, clearProps: 'clipPath' });
      const img = image(frame);
      if (img) gsap.to(img, { duration: 1.9, ease: EASE, delay, ...settled(frame) });
    },
    (frame) => {
      gsap.set(frame, { clearProps: 'clipPath' });
      const img = image(frame);
      if (img) gsap.set(img, settled(frame));
    },
  );
}

/** Les deux grandes cartes s'ouvrent depuis le médaillon central (de haut en bas si elles sont empilées :
 * leur bas est encore hors de l'écran). */
function openCurtains(cards: HTMLElement[]) {
  if (!cards.length) return;
  const stacked = cards.length > 1 && cards[0].offsetTop !== cards[1].offsetTop;
  const inner = (card: HTMLElement) => card.querySelectorAll<HTMLElement>('[data-curtain-item]');

  cards.forEach((card) => {
    preloadBefore(card);
    const { offsetWidth: w, offsetHeight: h } = card;
    const side = card.dataset.curtain === 'left' ? `0px 0px 0px ${w}px` : `0px ${w}px 0px 0px`;
    gsap.set(card, { clipPath: `inset(${stacked ? `0px 0px ${h}px 0px` : side})` });
    gsap.set(inner(card), { opacity: 0, y: 26 });
  });
  onEnter(
    cards,
    0,
    (card) => {
      // Ouverture au-delà des bords : l'ombre portée de la carte n'est pas coupée.
      gsap.to(card, {
        clipPath: 'inset(-100px -100px -100px -100px)',
        duration: 1.5,
        ease: 'power3.inOut',
        clearProps: 'clipPath',
      });
      gsap.to(inner(card), {
        opacity: 1,
        y: 0,
        duration: 1,
        ease: EASE,
        delay: 0.7,
        stagger: 0.09,
        clearProps: 'opacity,transform',
      });
    },
    (card) => {
      gsap.set(card, { clearProps: 'clipPath' });
      gsap.set(inner(card), { clearProps: 'opacity,transform' });
    },
  );

  const medal = document.querySelector<HTMLElement>('[data-pop]');
  if (!medal || !isBelow(medal)) return;
  gsap.fromTo(
    medal,
    { xPercent: -50, yPercent: -50, x: 0, y: 0, scale: 0, rotation: -120 },
    {
      scale: 1,
      rotation: 0,
      duration: 1.2,
      ease: EASE,
      delay: stacked ? 0 : 0.9,
      clearProps: 'transform',
      scrollTrigger: { trigger: stacked ? medal : cards[0], start: START, once: true },
    },
  );
}

/** Bandeau photo : un cadre central qui s'ouvre jusqu'aux bords de l'écran. */
function openBands() {
  all('[data-open]').forEach((band) => {
    const phone = window.innerWidth < 768;
    gsap.fromTo(
      band,
      { clipPath: phone ? 'inset(10% 12% 10% 12%)' : 'inset(16% 24% 16% 24%)' },
      {
        clipPath: OPEN,
        ease: 'none',
        scrollTrigger: { trigger: band, start: 'top 95%', end: phone ? 'top 50%' : 'top 30%', scrub: scrub() },
      },
    );
  });
}

// ---------------------------------------------------------------------------------------------
// Profondeur et lumière
// ---------------------------------------------------------------------------------------------

function parallax() {
  all('[data-parallax]').forEach((frame) => {
    const img = frame.querySelector('img');
    if (!img) return;
    if (frame.dataset.parallax === 'hero') {
      // Bannière : rien ne bouge en haut de page. L'agrandissement compense exactement le
      // déplacement (14 % / 2 = 7 %) : le bord de la photo n'apparaît jamais.
      gsap.fromTo(
        img,
        { yPercent: 0, scale: 1 },
        {
          yPercent: 7,
          scale: 1.14,
          ease: 'none',
          scrollTrigger: { trigger: frame, start: 0, end: 'bottom top', scrub: scrub() },
        },
      );
      return;
    }
    // L'échelle n'est pas animée ici : elle appartient à la révélation (data-unveil).
    gsap.set(img, { scale: PARALLAX_SCALE });
    gsap.fromTo(
      img,
      { yPercent: -PARALLAX_SHIFT },
      {
        yPercent: PARALLAX_SHIFT,
        ease: 'none',
        scrollTrigger: { trigger: frame, start: 'top bottom', end: 'bottom top', scrub: scrub() },
      },
    );
  });
}

function depth() {
  all('[data-drift]').forEach((el) => {
    const distance = Number(el.dataset.drift) || 24;
    gsap.fromTo(
      el,
      { y: distance },
      {
        y: -distance,
        ease: 'none',
        scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true },
      },
    );
  });
  all('[data-hero-exit]').forEach((el) => {
    gsap.to(el, {
      y: 56,
      opacity: 0.4,
      ease: 'power2.in',
      scrollTrigger: { trigger: el, start: 0, end: 'bottom top', scrub: true },
    });
  });
}

/** Photo monochrome : la couleur et la lumière reviennent pendant le défilement. */
function lights() {
  all('[data-light]').forEach((el) => {
    const pinned = getComputedStyle(el).position === 'sticky';
    gsap.fromTo(
      el,
      { '--nuit': 1 },
      {
        '--nuit': 0,
        ease: 'none',
        scrollTrigger: pinned
          ? { trigger: el.parentElement, start: 'top 35%', end: 'bottom bottom', scrub: true }
          : { trigger: el, start: 'top 75%', end: 'center 45%', scrub: scrub() },
      },
    );
  });
}

// ---------------------------------------------------------------------------------------------
// Chiffres et pied de page
// ---------------------------------------------------------------------------------------------

function counters(items: HTMLElement[]) {
  items.forEach((el) => {
    const end = Number(el.dataset.count);
    const state = { value: 0 };
    el.textContent = '0';
    gsap.to(state, {
      value: end,
      duration: 1.8,
      ease: 'power2.out',
      onUpdate: () => {
        el.textContent = String(Math.round(state.value));
      },
      scrollTrigger: { trigger: el, start: START, once: true },
    });
  });
  return () =>
    items.forEach((el) => {
      el.textContent = el.dataset.count ?? '';
    });
}

function revealFooter() {
  const root = document.querySelector<HTMLElement>('[data-footer]');
  if (!root || !isBelow(root)) return;
  const cols = root.querySelectorAll('[data-footer-col]');
  const name = root.querySelector('[data-footer-name]');
  const end = root.querySelector('[data-footer-end]');
  // Un seul déclencheur pour tout le pied de page : sa dernière ligne ne remonte jamais assez
  // haut dans l'écran pour avoir le sien.
  const tl = gsap.timeline({ scrollTrigger: { trigger: root, start: 'clamp(top 82%)', once: true } });
  tl.from(cols, { opacity: 0, y: 26, duration: 1, ease: EASE, stagger: 0.12, clearProps: 'opacity,transform' });
  if (name) {
    const split = SplitText.create(name, { type: 'words', mask: 'words', wordsClass: 'fx-mot', aria: 'none' });
    tl.from(split.words, { y: '1.5em', duration: 1.5, ease: 'power4.out', stagger: 0.14 }, 0.25);
    tl.call(() => void split.revert());
  }
  if (end) tl.from(end, { opacity: 0, duration: 1, ease: 'power1.out', clearProps: 'opacity' }, 0.9);
}

// ---------------------------------------------------------------------------------------------
// Cycle de vie
// ---------------------------------------------------------------------------------------------

function init() {
  if (mm) return;
  mm = gsap.matchMedia();

  mm.add(MOTION, () => {
    const stopLenis = setupLenis();
    const listeners = new AbortController();

    // 1. Mesures, avant toute modification de la page.
    const titles = below('[data-reveal-title]');
    const blocks = below('[data-reveal]');
    const rows = below('[data-row]');
    const photos = below('[data-unveil]');
    const cards = below('[data-curtain]');
    const counts = below('[data-count]');

    // 2. Mise en place. La parallaxe passe avant data-unveil, qui reprend la main sur l'échelle.
    enterTitles();
    parallax();
    openBands();
    lights();
    unveilPhotos(photos);
    openCurtains(cards);
    revealTitles(titles);
    revealBlocks(blocks);
    const restoreRows = revealRows(rows);
    const restoreCounts = counters(counts);
    revealFooter();

    // Une question de la FAQ ouverte ou fermée change la hauteur de la page.
    document.addEventListener(
      'toggle',
      (e) => {
        if (e.target instanceof HTMLDetailsElement) ScrollTrigger.refresh();
      },
      { capture: true, signal: listeners.signal },
    );

    return () => {
      listeners.abort();
      restoreRows();
      restoreCounts();
      stopLenis();
    };
  });

  // Blocs séparés : changer de largeur d'écran ne rejoue pas les apparitions ci-dessus.
  mm.add(DESKTOP, depth);
  mm.add({ motion: MOTION, vertical: `${MOTION} and (max-width: 640px)` }, (context) => {
    const { motion, vertical } = context.conditions as { motion: boolean; vertical: boolean };
    if (!motion) return;
    const lists = below('[data-steps]');
    lists.forEach((list) => traceSteps(list, vertical));
    return () => lists.forEach(clearRule);
  });
}

function cleanup() {
  mm?.revert();
  mm = null;
}

// Menu mobile et pop-up : on bloque le défilement de la page derrière.
document.addEventListener('decasti:lock', () => lenis?.stop());
document.addEventListener('decasti:unlock', () => lenis?.start());

// Retour en haut (BackToTop.astro). Sans Lenis (animations réduites) : retour immédiat.
document.addEventListener('decasti:top', () => {
  if (!lenis) {
    window.scrollTo({ top: 0, behavior: 'instant' });
    return;
  }
  lenis.resize(); // repart de la position réelle, même après un défilement au doigt
  lenis.scrollTo(0, { duration: 1.6, easing: gsap.parseEase('power3.inOut') });
});

// Première page : dès que le script est prêt (astro:page-load attend le chargement de toutes les
// photos). Pages suivantes : astro:page-load. init() ne fait rien si tout est déjà en place.
init();
document.addEventListener('astro:page-load', init);
document.addEventListener('astro:before-swap', cleanup);
