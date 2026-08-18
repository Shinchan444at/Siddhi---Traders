/**
 * ==========================================================================
 * SIDDHI TRADERS — space-bg.js
 * Injects a fixed, full-viewport canvas star field behind all page content,
 * plus a handful of CSS-animated drifting planets. The number of visible
 * (twinkling) stars grows as the user scrolls further down the page.
 *
 * Fully self-contained: creates its own <canvas id="star-canvas"> and
 * .planet elements at runtime, so no HTML markup changes are needed on
 * any page — just add <link rel="stylesheet" href="css/space-theme.css">
 * and <script src="js/space-bg.js"></script>.
 *
 * Vanilla ES6+. No dependencies.
 * ==========================================================================
 */
'use strict';

(() => {
  const CONFIG = Object.freeze({
    baseStarCount: 90,
    extraStarCountOnFullScroll: 260,
    starColors: Object.freeze(['#ffffff', '#ffffff', '#ffffff', '#22e5ff', '#ff2ea6', '#ffd166']),
    twinkleSpeedRange: [0.4, 1.4],
    starRadiusRange: [0.5, 1.8],
    planets: Object.freeze([
      { className: 'planet--mars', size: 46, top: '10%', duration: 42, delay: 0, driftY: 40 },
      { className: 'planet--neptune', size: 64, top: '55%', duration: 60, delay: 8, driftY: -30 },
      { className: 'planet--jupiter', size: 84, top: '30%', duration: 70, delay: 3, driftY: 20 },
      { className: 'planet--saturn', size: 70, top: '75%', duration: 55, delay: 15, driftY: -15 },
      { className: 'planet--pink-dwarf', size: 34, top: '18%', duration: 34, delay: 6, driftY: 15 },
    ]),
    scrollThrottleMs: 50,
  });

  const Utils = {
    prefersReducedMotion() {
      return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    },
    throttle(fn, limit) {
      let waiting = false;
      return function throttled(...args) {
        if (waiting) return;
        fn.apply(this, args);
        waiting = true;
        window.setTimeout(() => { waiting = false; }, limit);
      };
    },
    randomBetween(min, max) {
      return min + Math.random() * (max - min);
    },
  };

  class SpaceBackground {
    constructor() {
      this.canvas = null;
      this.ctx = null;
      this.stars = [];
      this.activeStarCount = CONFIG.baseStarCount;
      this.dpr = Math.max(1, window.devicePixelRatio || 1);
      this.reducedMotion = Utils.prefersReducedMotion();

      this.handleScroll = Utils.throttle(this.updateActiveStarCount.bind(this), CONFIG.scrollThrottleMs);
      this.handleResize = Utils.throttle(this.handleResizeEvent.bind(this), 150);
      this.animate = this.animate.bind(this);
    }

    init() {
      try {
        this.createCanvas();
        this.generateStars();
        this.updateActiveStarCount();
        this.createPlanets();

        window.addEventListener('scroll', this.handleScroll, { passive: true });
        window.addEventListener('resize', this.handleResize, { passive: true });

        if (this.reducedMotion) {
          // Draw a single static frame instead of a continuous animation loop.
          this.drawFrame(0);
        } else {
          window.requestAnimationFrame(this.animate);
        }
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error('[Siddhi Traders] SpaceBackground.init failed:', err);
      }
    }

    createCanvas() {
      const canvas = document.createElement('canvas');
      canvas.id = 'star-canvas';
      canvas.setAttribute('aria-hidden', 'true');
      document.body.insertBefore(canvas, document.body.firstChild);

      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.resizeCanvas();
    }

    resizeCanvas() {
      const { innerWidth, innerHeight } = window;
      this.canvas.width = innerWidth * this.dpr;
      this.canvas.height = innerHeight * this.dpr;
      this.canvas.style.width = `${innerWidth}px`;
      this.canvas.style.height = `${innerHeight}px`;
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    /**
     * Pre-generate the full star pool (base + all possible "extra" stars).
     * Only the first `activeStarCount` are drawn each frame, so growing
     * the count on scroll never needs to regenerate anything.
     */
    generateStars() {
      const total = CONFIG.baseStarCount + CONFIG.extraStarCountOnFullScroll;
      const { innerWidth, innerHeight } = window;

      this.stars = Array.from({ length: total }, () => ({
        x: Math.random() * innerWidth,
        y: Math.random() * innerHeight,
        radius: Utils.randomBetween(...CONFIG.starRadiusRange),
        baseAlpha: Utils.randomBetween(0.35, 0.9),
        twinkleSpeed: Utils.randomBetween(...CONFIG.twinkleSpeedRange),
        phase: Math.random() * Math.PI * 2,
        color: CONFIG.starColors[Math.floor(Math.random() * CONFIG.starColors.length)],
      }));
    }

    /**
     * Grows (or shrinks) the number of active/visible stars based on how
     * far down the page the user has scrolled.
     */
    updateActiveStarCount() {
      const doc = document.documentElement;
      const scrollable = Math.max(1, doc.scrollHeight - window.innerHeight);
      const fraction = Math.min(1, Math.max(0, window.scrollY / scrollable));

      this.activeStarCount = Math.round(
        CONFIG.baseStarCount + fraction * CONFIG.extraStarCountOnFullScroll
      );

      if (this.reducedMotion) this.drawFrame(0);
    }

    handleResizeEvent() {
      this.resizeCanvas();
      this.generateStars();
      this.updateActiveStarCount();
    }

    animate(timestamp) {
      this.drawFrame(timestamp / 1000);
      window.requestAnimationFrame(this.animate);
    }

    drawFrame(timeSeconds) {
      const { ctx, canvas } = this;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (let i = 0; i < this.activeStarCount; i += 1) {
        const star = this.stars[i];
        if (!star) break;

        const twinkle = this.reducedMotion
          ? 0
          : Math.sin(timeSeconds * star.twinkleSpeed + star.phase) * 0.3;
        const alpha = Math.min(1, Math.max(0.15, star.baseAlpha + twinkle));

        ctx.beginPath();
        ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
        ctx.fillStyle = star.color;
        ctx.globalAlpha = alpha;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    /**
     * Append the drifting planet elements (styled entirely via
     * space-theme.css / CSS keyframes — this just sets per-planet
     * randomized-ish custom properties so they don't all move in lockstep).
     */
    createPlanets() {
      if (this.reducedMotion) return; // CSS also hides them; skip creating extra DOM.

      CONFIG.planets.forEach((planet) => {
        const el = document.createElement('div');
        el.className = `planet ${planet.className}`;
        el.setAttribute('aria-hidden', 'true');
        el.style.setProperty('--planet-size', `${planet.size}px`);
        el.style.setProperty('--planet-top', planet.top);
        el.style.setProperty('--planet-duration', `${planet.duration}s`);
        el.style.setProperty('--planet-delay', `${planet.delay}s`);
        el.style.setProperty('--planet-drift-y', `${planet.driftY}px`);
        document.body.appendChild(el);
      });
    }
  }

  const bootstrap = () => {
    const spaceBackground = new SpaceBackground();
    spaceBackground.init();
    window.SiddhiTraders = Object.freeze({
      ...(window.SiddhiTraders || {}),
      spaceBackground,
    });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
  } else {
    bootstrap();
  }
})();
