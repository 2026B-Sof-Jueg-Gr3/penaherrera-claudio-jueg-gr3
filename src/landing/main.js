import './landing.css';

import inti from '../assets/personajes/inti/espera/01_neutral.png';
import killa from '../assets/personajes/killa/espera/01.png';
import yana from '../assets/personajes/yana/espera/03_atenta.png';
import wayra from '../assets/personajes/wayra/espera/01_neutral.png';

const characters = {
  inti: {
    image: inti,
    name: 'Inti',
    role: 'El protagonista',
    description: 'Un niño de diez años que convierte los cuentos de su abuelita en una forma de comprender el mundo. Corre, salta, trepa y usa su azadón para abrirse paso.',
  },
  killa: {
    image: killa,
    name: 'Killa',
    role: 'La hermana menor',
    description: 'El centro emocional del viaje. Su enfermedad obliga a Inti a dejar el hogar y su desaparición convierte la montaña en una búsqueda urgente.',
  },
  yana: {
    image: yana,
    name: 'Yana',
    role: 'La guía',
    description: 'Una perra de páramo atenta y leal. Sigue rastros, revela peligros, cava y espera a Inti cuando el camino obliga a trepar.',
  },
  wayra: {
    image: wayra,
    name: 'Wayra',
    role: 'La compañera de carga',
    description: 'La llama de la familia. Permite cruzar distancias largas, cargar recursos y soportar mejor el frío de los caminos altos.',
  },
};

const header = document.querySelector('[data-header]');
const menuButton = document.querySelector('.menu-toggle');
const navigation = document.querySelector('.site-nav');
const castImage = document.querySelector('[data-cast-image]');
const castName = document.querySelector('[data-cast-name]');
const castRole = document.querySelector('[data-cast-role]');
const castDescription = document.querySelector('[data-cast-description]');
const castTabs = [...document.querySelectorAll('.cast-tab')];
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const narrativeCarousel = document.querySelector('[data-narrative-carousel]');
const narrativeSlides = [...document.querySelectorAll('.narrative-slide')];
const narrativeSteps = [...document.querySelectorAll('.narrative-timeline > span')];
const narrativeIndexLabel = document.querySelector('[data-narrative-index]');
const NARRATIVE_DURATION = 5600;

const closeMenu = () => {
  menuButton?.setAttribute('aria-expanded', 'false');
  navigation?.classList.remove('is-open');
};

menuButton?.addEventListener('click', () => {
  const open = menuButton.getAttribute('aria-expanded') !== 'true';
  menuButton.setAttribute('aria-expanded', String(open));
  navigation?.classList.toggle('is-open', open);
});

navigation?.querySelectorAll('a').forEach((link) => link.addEventListener('click', closeMenu));

window.addEventListener('scroll', () => {
  header?.classList.toggle('is-scrolled', window.scrollY > 24);
  if (!prefersReducedMotion.matches) {
    const drift = Math.min(window.scrollY * 0.08, 58);
    document.documentElement.style.setProperty('--hero-drift', `${drift}px`);
  }
}, { passive: true });

const chooseCharacter = (key, focus = false) => {
  const character = characters[key];
  if (!character || !castImage) return;

  castTabs.forEach((tab) => {
    const active = tab.dataset.character === key;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    if (active && focus) tab.focus();
  });

  castImage.classList.add('is-changing');
  window.setTimeout(() => {
    castImage.src = character.image;
    castImage.alt = character.name;
    castName.textContent = character.name;
    castRole.textContent = character.role;
    castDescription.textContent = character.description;
    castImage.classList.remove('is-changing');
  }, prefersReducedMotion.matches ? 0 : 150);
};

castTabs.forEach((tab, index) => {
  tab.addEventListener('click', () => chooseCharacter(tab.dataset.character));
  tab.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const direction = event.key === 'ArrowRight' ? 1 : -1;
    const next = (index + direction + castTabs.length) % castTabs.length;
    chooseCharacter(castTabs[next].dataset.character, true);
  });
});

let narrativeIndex = 0;
let narrativeTimer = null;
let narrativeVisible = false;

const showNarrativeSlide = (nextIndex) => {
  narrativeIndex = (nextIndex + narrativeSlides.length) % narrativeSlides.length;
  narrativeSlides.forEach((slide, index) => {
    const active = index === narrativeIndex;
    slide.classList.toggle('is-active', active);
    slide.setAttribute('aria-hidden', String(!active));
  });
  narrativeSteps.forEach((step, index) => {
    step.classList.toggle('is-complete', index < narrativeIndex);
    step.classList.toggle('is-active', index === narrativeIndex);
  });
  if (narrativeIndexLabel) narrativeIndexLabel.textContent = String(narrativeIndex + 1).padStart(2, '0');

  const nextImage = narrativeSlides[(narrativeIndex + 1) % narrativeSlides.length]?.querySelector('img');
  if (nextImage) nextImage.loading = 'eager';
};

const stopNarrative = () => {
  window.clearTimeout(narrativeTimer);
  narrativeTimer = null;
};

const scheduleNarrative = () => {
  stopNarrative();
  if (!narrativeVisible || document.hidden || prefersReducedMotion.matches || narrativeSlides.length < 2) return;
  narrativeTimer = window.setTimeout(() => {
    showNarrativeSlide(narrativeIndex + 1);
    scheduleNarrative();
  }, NARRATIVE_DURATION);
};

const restartNarrativeProgress = () => {
  const activeStep = narrativeSteps[narrativeIndex];
  if (!activeStep) return;
  activeStep.classList.remove('is-active');
  // La lectura de ancho reinicia la línea de tiempo cuando la sección vuelve a la pantalla.
  void activeStep.offsetWidth;
  activeStep.classList.add('is-active');
};

const updateNarrativePlayback = () => {
  const playing = narrativeVisible && !document.hidden && !prefersReducedMotion.matches;
  narrativeCarousel?.classList.toggle('is-paused', !playing);
  if (playing) {
    restartNarrativeProgress();
    scheduleNarrative();
  } else {
    stopNarrative();
  }
};

if (narrativeCarousel && narrativeSlides.length > 1) {
  showNarrativeSlide(0);
  if ('IntersectionObserver' in window) {
    const narrativeObserver = new IntersectionObserver(([entry]) => {
      narrativeVisible = entry.isIntersecting;
      updateNarrativePlayback();
    }, { threshold: .35 });
    narrativeObserver.observe(narrativeCarousel);
  } else {
    narrativeVisible = true;
    updateNarrativePlayback();
  }
  document.addEventListener('visibilitychange', updateNarrativePlayback);
  prefersReducedMotion.addEventListener?.('change', updateNarrativePlayback);
}

if (!prefersReducedMotion.matches && 'IntersectionObserver' in window) {
  const reveals = document.querySelectorAll('.reveal');
  reveals.forEach((section) => section.classList.add('is-pending'));
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    });
  }, { rootMargin: '0px 0px -10% 0px', threshold: .12 });
  reveals.forEach((section) => observer.observe(section));
}

// ---- Un páramo construido por capas: pestañas de capítulo y visor de capturas.
const chapterTabs = [...document.querySelectorAll('.chapter-tab')];
const selectChapter = (tab, focus = false) => {
  chapterTabs.forEach((t) => {
    const on = t === tab;
    t.classList.toggle('is-active', on);
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
  });
  if (focus) tab.focus();
};
chapterTabs.forEach((tab, i) => {
  tab.addEventListener('click', () => selectChapter(tab));
  // Flechas izquierda/derecha entre pestañas (patrón de pestañas accesible).
  tab.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = chapterTabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + chapterTabs.length) % chapterTabs.length];
    selectChapter(next, true);
  });
});

document.querySelectorAll('.chapter-panel').forEach((panel) => {
  const stage = panel.querySelector('[data-stage]');
  const title = panel.querySelector('[data-stage-title]');
  const text = panel.querySelector('[data-stage-text]');
  const shots = [...panel.querySelectorAll('.shot')];
  shots.forEach((shot) => {
    shot.addEventListener('click', () => {
      if (shot.classList.contains('is-active')) return;
      shots.forEach((s) => {
        s.classList.toggle('is-active', s === shot);
        s.setAttribute('aria-pressed', String(s === shot));
      });
      shot.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: prefersReducedMotion.matches ? 'auto' : 'smooth' });
      const img = shot.querySelector('img');
      const swap = () => {
        // (La miniatura ya trae la imagen: el visor usa la misma, sin otra descarga.)
        stage.src = img.currentSrc || img.src;
        stage.alt = img.alt;
        title.textContent = shot.dataset.title;
        text.textContent = shot.dataset.text;
        stage.classList.remove('is-changing');
      };
      if (prefersReducedMotion.matches) swap();
      else {
        stage.classList.add('is-changing');
        setTimeout(swap, 220);
      }
    });
  });
});
