// Carrousel des cartes d'expertise ([data-carousel], composant CardCarousel.astro) — Embla Carousel.
//
// - toutes les cartes défilent ensemble, une carte par clic sur les flèches ;
// - glissement à la souris et au doigt, avec l'inertie d'Embla (duration : 32, défaut 25) ;
// - pas de boucle ni de lecture automatique ; flèches estompées au début et à la fin ;
// - flèches gauche / droite du clavier quand le focus est dans le carrousel ; Tab vers une carte
//   hors champ : Embla l'amène dans la vue (option watchFocus, active par défaut) ;
// - compteur « 03 / 05 » : numéro de la dernière carte visible, mesuré sur la position réelle des
//   cartes (flèches, glissement, clavier, changement de taille d'écran) et non compté au clic ;
// - la ligne de progression suit la bande en continu (part des cartes déjà vues, comme le
//   compteur) ; la position est annoncée aux lecteurs d'écran ;
// - animations réduites : les flèches changent de position instantanément.
// Créé à chaque page (astro:page-load), détruit avant de la quitter (astro:before-swap).
import EmblaCarousel, { type EmblaCarouselType } from 'embla-carousel';

const REDUCED = '(prefers-reduced-motion: reduce)';
const pad = (n: number) => String(n).padStart(2, '0');

let instances: EmblaCarouselType[] = [];
let controller: AbortController | null = null;

function setupCarousel(root: HTMLElement, signal: AbortSignal) {
  const $ = <T extends Element>(sel: string) => root.querySelector<T>(sel)!;
  const viewport = $<HTMLElement>('[data-carousel-viewport]');
  const controls = $<HTMLElement>('[data-carousel-controls]');
  const prev = $<HTMLButtonElement>('[data-carousel-prev]');
  const next = $<HTMLButtonElement>('[data-carousel-next]');
  const now = $<HTMLElement>('[data-carousel-now]');
  const digits = Array.from(now.children) as HTMLElement[];
  const bar = $<HTMLElement>('[data-carousel-bar]');
  const status = $<HTMLElement>('[data-carousel-status]');

  const embla = EmblaCarousel(viewport, {
    align: 'start',
    containScroll: 'trimSnaps',
    slidesToScroll: 1,
    loop: false,
    dragFree: false,
    skipSnaps: false,
    duration: 32,
  });

  const reduced = () => window.matchMedia(REDUCED).matches;
  const snapCount = () => embla.scrollSnapList().length;

  function render() {
    const count = snapCount();
    controls.hidden = count < 2;
    prev.disabled = !embla.canScrollPrev();
    next.disabled = !embla.canScrollNext();
    progress();
    scheduleCounter();
  }

  /** Nombre de cartes affichées ensemble (3, 2 ou 1 selon la largeur de l'écran). */
  function perView() {
    const width = embla.slideNodes()[0]?.getBoundingClientRect().width || 1;
    return Math.max(1, Math.round(viewport.clientWidth / width));
  }

  // Ligne de progression : cartes visibles / total au départ, pleine à la fin, en continu.
  function progress() {
    const p = Math.min(1, Math.max(0, embla.scrollProgress()));
    const start = Math.min(1, perView() / Math.max(embla.slideNodes().length, 1));
    bar.style.transform = `scaleX(${snapCount() < 2 ? 1 : start + p * (1 - start)})`;
  }

  // --- Compteur ---
  let shown = 0;
  let frame = 0;

  /** Dernière carte visible : celle dont au moins la moitié est dans la fenêtre du carrousel. */
  function lastVisible() {
    const edge = viewport.getBoundingClientRect().right;
    let last = 1;
    embla.slideNodes().forEach((slide, i) => {
      const { left, width } = slide.getBoundingClientRect();
      if (left + width / 2 < edge) last = i + 1;
    });
    return last;
  }

  function updateCounter() {
    frame = 0;
    const value = lastVisible();
    if (value === shown) return;
    const forward = value > shown;
    // Pas d'effet au premier affichage, ni si les animations sont réduites.
    const animated = shown > 0 && !reduced();
    shown = value;
    [...pad(value)].forEach((digit, i) => roll(digits[i], digit, forward, animated));
  }

  /** Le nouveau chiffre pousse l'ancien, vers le haut en avançant, vers le bas en reculant. */
  function roll(cell: HTMLElement, digit: string, forward: boolean, animated: boolean) {
    const current = cell.lastElementChild as HTMLElement;
    if (current.textContent === digit) return;
    const incoming = document.createElement('span');
    incoming.textContent = digit;
    if (!animated) {
      cell.replaceChildren(incoming);
      return;
    }
    const from = forward ? '115%' : '-115%';
    const to = forward ? '-115%' : '115%';
    const timing = { duration: 620, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' };
    current.classList.add('is-out');
    cell.replaceChildren(current, incoming);
    incoming.animate([{ translate: `0 ${from}` }, { translate: '0 0' }], timing);
    current.animate([{ translate: '0 0' }, { translate: `0 ${to}` }], { ...timing, fill: 'forwards' }).onfinish = () =>
      current.remove();
  }

  // Embla signale le mouvement juste avant de déplacer les cartes : on mesure à l'image suivante.
  function scheduleCounter() {
    if (!frame) frame = requestAnimationFrame(updateCounter);
  }
  signal.addEventListener('abort', () => cancelAnimationFrame(frame));

  function announce() {
    const slides = embla.slideNodes();
    const first = embla.selectedScrollSnap() + 1;
    const last = Math.min(slides.length, first + perView() - 1);
    const range = first === last ? `Carte ${first}` : `Cartes ${first} ${last === first + 1 ? 'et' : 'à'} ${last}`;
    status.textContent = `${range} sur ${slides.length}`;
  }

  prev.addEventListener('click', () => embla.scrollPrev(reduced()), { signal });
  next.addEventListener('click', () => embla.scrollNext(reduced()), { signal });
  root.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      if (e.key === 'ArrowRight') embla.scrollNext(reduced());
      else embla.scrollPrev(reduced());
    },
    { signal },
  );

  embla
    .on('select', () => {
      render();
      announce();
    })
    .on('scroll', () => {
      progress();
      scheduleCounter();
    })
    .on('settle', scheduleCounter)
    .on('resize', scheduleCounter)
    .on('reInit', render)
    .on('pointerDown', () => viewport.classList.add('is-dragging'))
    .on('pointerUp', () => viewport.classList.remove('is-dragging'));

  render();
  return embla;
}

function setup() {
  const roots = document.querySelectorAll<HTMLElement>('[data-carousel]');
  if (!roots.length) return;
  controller = new AbortController();
  instances = Array.from(roots, (root) => setupCarousel(root, controller!.signal));
}

document.addEventListener('astro:page-load', setup);
document.addEventListener('astro:before-swap', () => {
  controller?.abort();
  controller = null;
  instances.forEach((embla) => embla.destroy());
  instances = [];
});
