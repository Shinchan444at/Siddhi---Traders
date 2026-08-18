/**
 * ==========================================================================
 * SIDDHI TRADERS — app.js
 * Central application bootstrap. Coordinates reusable, page-agnostic
 * modules and global behaviors (navbar, scroll reveal, back-to-top, hero
 * animation trigger, lazy loading). No page-specific business logic here —
 * that belongs in search.js / ui.js or future feature-specific scripts.
 *
 * Vanilla ES6+. No dependencies. Bootstrap 5 compatible.
 * ==========================================================================
 */
'use strict';

(() => {
  /**
   * ==========================================================================
   * CONFIG
   * Single source of truth for tunable values used across the app.
   * ==========================================================================
   */
  const CONFIG = Object.freeze({
    selectors: Object.freeze({
      navbar: '.main-navbar',
      navLinks: '.main-nav-list .nav-link',
      backToTopBtn: '.back-to-top-btn',
      revealItems: '.reveal, .reveal-left, .reveal-right, .reveal-scale',
      heroSection: '.hero-section',
      lazyImages: 'img[loading="lazy"]',
      loadingScreen: '#loading-screen, .page-loader',
      navbarCollapse: '.navbar-collapse',
    }),
    classes: Object.freeze({
      navbarScrolled: 'navbar-scrolled',
      active: 'active',
      backToTopVisible: 'is-visible',
      heroReady: 'hero-loaded',
      bodyLoaded: 'app-loaded',
      lazyLoaded: 'is-loaded',
    }),
    thresholds: Object.freeze({
      /** Pixels scrolled before the navbar switches to its compact state */
      navbarScroll: 40,
      /** Pixels scrolled before the back-to-top button appears */
      backToTop: 400,
      /** Offset (px) applied when highlighting the active section on scroll */
      activeSectionOffset: 120,
    }),
    timing: Object.freeze({
      scrollThrottle: 100,
      resizeDebounce: 200,
      heroAnimationDelay: 150,
    }),
    observer: Object.freeze({
      reveal: { root: null, rootMargin: '0px 0px -10% 0px', threshold: 0.15 },
      lazy: { root: null, rootMargin: '200px 0px', threshold: 0.01 },
    }),
  });

  /**
   * ==========================================================================
   * UTILITIES
   * Small, reusable, dependency-free helpers.
   * ==========================================================================
   */
  const Utils = {
    /**
     * Select a single element.
     * @param {string} selector
     * @param {ParentNode} [context=document]
     * @returns {Element|null}
     */
    qs(selector, context = document) {
      return context.querySelector(selector);
    },

    /**
     * Select multiple elements as a real array.
     * @param {string} selector
     * @param {ParentNode} [context=document]
     * @returns {Element[]}
     */
    qsa(selector, context = document) {
      return Array.from(context.querySelectorAll(selector));
    },

    /**
     * Bind an event listener with sane defaults (passive by default).
     * @param {EventTarget} target
     * @param {string} type
     * @param {EventListener} handler
     * @param {AddEventListenerOptions} [options]
     */
    on(target, type, handler, options = {}) {
      if (!target) return;
      target.addEventListener(type, handler, { passive: true, ...options });
    },

    /**
     * Debounce a function: fires once after `wait` ms of silence.
     * @param {Function} fn
     * @param {number} wait
     * @returns {Function}
     */
    debounce(fn, wait) {
      let timerId;
      return function debounced(...args) {
        window.clearTimeout(timerId);
        timerId = window.setTimeout(() => fn.apply(this, args), wait);
      };
    },

    /**
     * Throttle a function: fires at most once every `limit` ms.
     * @param {Function} fn
     * @param {number} limit
     * @returns {Function}
     */
    throttle(fn, limit) {
      let waiting = false;
      return function throttled(...args) {
        if (waiting) return;
        fn.apply(this, args);
        waiting = true;
        window.setTimeout(() => {
          waiting = false;
        }, limit);
      };
    },

    /**
     * Smoothly scroll to a target element or the page top.
     * Falls back gracefully if the browser lacks smooth-scroll support.
     * @param {Element|null} target
     * @param {number} [offset=0]
     */
    smoothScrollTo(target, offset = 0) {
      const top = target
        ? target.getBoundingClientRect().top + window.pageYOffset - offset
        : 0;
      try {
        window.scrollTo({ top, behavior: 'smooth' });
      } catch (err) {
        window.scrollTo(0, top);
      }
    },

    /** @returns {boolean} whether the user prefers reduced motion */
    prefersReducedMotion() {
      return (
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      );
    },
  };

  /**
   * ==========================================================================
   * APP
   * Orchestrates all global, reusable behaviors. Each concern lives in its
   * own small, focused method so the class stays easy to extend.
   * ==========================================================================
   */
  class App {
    constructor() {
      /** @type {Element|null} */
      this.navbar = Utils.qs(CONFIG.selectors.navbar);
      /** @type {Element[]} */
      this.navLinks = Utils.qsa(CONFIG.selectors.navLinks);
      /** @type {Element|null} */
      this.backToTopBtn = Utils.qs(CONFIG.selectors.backToTopBtn);
      /** @type {Element[]} */
      this.revealItems = Utils.qsa(CONFIG.selectors.revealItems);
      /** @type {Element|null} */
      this.heroSection = Utils.qs(CONFIG.selectors.heroSection);
      /** @type {Element[]} */
      this.lazyImages = Utils.qsa(CONFIG.selectors.lazyImages);

      this.reducedMotion = Utils.prefersReducedMotion();
    }

    /**
     * Public entry point. Safe to call once, after DOMContentLoaded.
     */
    init() {
      try {
        this.initNavbarScroll();
        this.initActiveNavHighlight();
        this.initBackToTop();
        this.initScrollReveal();
        this.initHeroAnimation();
        this.initLazyLoading();
        this.removeLoadingScreen();
        document.body.classList.add(CONFIG.classes.bodyLoaded);
      } catch (err) {
        this.logError('App.init failed', err);
      }
    }

    /**
     * Toggle a compact/elevated navbar state once the page scrolls past
     * a threshold. Uses a throttled, passive scroll listener.
     */
    initNavbarScroll() {
      if (!this.navbar) return;

      const applyState = () => {
        const scrolled = window.scrollY > CONFIG.thresholds.navbarScroll;
        this.navbar.classList.toggle(CONFIG.classes.navbarScrolled, scrolled);
      };

      applyState();
      Utils.on(
        window,
        'scroll',
        Utils.throttle(applyState, CONFIG.timing.scrollThrottle)
      );
    }

    /**
     * Highlight the nav link matching the section currently in view, and
     * keep it in sync as the user scrolls. Falls back to no-op if there
     * are no in-page section links to track.
     */
    initActiveNavHighlight() {
      if (!this.navLinks.length) return;

      const sectionLinks = this.navLinks
        .map((link) => {
          const href = link.getAttribute('href') || '';
          if (!href.startsWith('#') || href.length < 2) return null;
          const section = Utils.qs(href);
          return section ? { link, section } : null;
        })
        .filter(Boolean);

      if (!sectionLinks.length) return;

      const setActiveLink = () => {
        const scrollPos = window.scrollY + CONFIG.thresholds.activeSectionOffset;
        let currentLink = sectionLinks[0].link;

        sectionLinks.forEach(({ link, section }) => {
          if (section.offsetTop <= scrollPos) {
            currentLink = link;
          }
        });

        this.navLinks.forEach((link) =>
          link.classList.remove(CONFIG.classes.active)
        );
        currentLink.classList.add(CONFIG.classes.active);
        currentLink.setAttribute('aria-current', 'page');

        this.navLinks
          .filter((link) => link !== currentLink)
          .forEach((link) => link.removeAttribute('aria-current'));
      };

      setActiveLink();
      Utils.on(
        window,
        'scroll',
        Utils.throttle(setActiveLink, CONFIG.timing.scrollThrottle)
      );

      // Close the mobile menu (if open) after choosing a section link.
      const collapseEl = Utils.qs(CONFIG.selectors.navbarCollapse);
      if (collapseEl && window.bootstrap && window.bootstrap.Collapse) {
        sectionLinks.forEach(({ link }) => {
          Utils.on(link, 'click', () => {
            const instance = window.bootstrap.Collapse.getInstance(collapseEl);
            if (instance && collapseEl.classList.contains('show')) {
              instance.hide();
            }
          });
        });
      }
    }

    /**
     * Show/hide a "back to top" button based on scroll position and wire
     * up a smooth, keyboard-accessible scroll-to-top action.
     */
    initBackToTop() {
      const btn = this.backToTopBtn;
      if (!btn) return;

      const toggleVisibility = () => {
        const visible = window.scrollY > CONFIG.thresholds.backToTop;
        btn.classList.toggle(CONFIG.classes.backToTopVisible, visible);
        btn.setAttribute('aria-hidden', String(!visible));
        btn.tabIndex = visible ? 0 : -1;
      };

      const scrollToTop = (event) => {
        event.preventDefault();
        Utils.smoothScrollTo(null);
        // Return focus to the top of the page for keyboard users.
        const skipTarget = Utils.qs('#home') || document.body;
        if (skipTarget && typeof skipTarget.focus === 'function') {
          skipTarget.setAttribute('tabindex', '-1');
          skipTarget.focus({ preventScroll: true });
        }
      };

      toggleVisibility();
      Utils.on(
        window,
        'scroll',
        Utils.throttle(toggleVisibility, CONFIG.timing.scrollThrottle)
      );
      Utils.on(btn, 'click', scrollToTop, { passive: false });
      Utils.on(btn, 'keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          scrollToTop(event);
        }
      }, { passive: false });
    }

    /**
     * Reveal elements (.reveal / .reveal-left / .reveal-right / .reveal-scale)
     * as they enter the viewport, using IntersectionObserver. Falls back to
     * revealing everything immediately if IntersectionObserver is
     * unavailable or the user prefers reduced motion.
     */
    initScrollReveal() {
      if (!this.revealItems.length) return;

      if (this.reducedMotion || !('IntersectionObserver' in window)) {
        this.revealItems.forEach((el) => el.classList.add(CONFIG.classes.active));
        return;
      }

      const observer = new IntersectionObserver((entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add(CONFIG.classes.active);
            obs.unobserve(entry.target);
          }
        });
      }, CONFIG.observer.reveal);

      this.revealItems.forEach((el) => observer.observe(el));
    }

    /**
     * Add a class to the hero section once the page has settled, so
     * animations (defined in animations.css) begin on load rather than
     * before layout has stabilized.
     */
    initHeroAnimation() {
      if (!this.heroSection) return;

      const trigger = () => this.heroSection.classList.add(CONFIG.classes.heroReady);

      if (this.reducedMotion) {
        trigger();
        return;
      }

      window.setTimeout(trigger, CONFIG.timing.heroAnimationDelay);
    }

    /**
     * Initialize lazy loading. Modern browsers already lazy-load images
     * marked `loading="lazy"` natively; this adds an IntersectionObserver
     * fallback so a `.is-loaded` class is available for fade-in styling
     * once each image is actually decoded and in view.
     */
    initLazyLoading() {
      if (!this.lazyImages.length) return;

      const markLoaded = (img) => {
        if (img.complete) {
          img.classList.add(CONFIG.classes.lazyLoaded);
        } else {
          Utils.on(img, 'load', () => img.classList.add(CONFIG.classes.lazyLoaded), { once: true });
        }
      };

      const supportsNativeLazy = 'loading' in HTMLImageElement.prototype;

      if (supportsNativeLazy && 'IntersectionObserver' in window) {
        // Native lazy-loading handles the network request; the observer
        // here only drives the fade-in class at the right moment.
        const observer = new IntersectionObserver((entries, obs) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              markLoaded(entry.target);
              obs.unobserve(entry.target);
            }
          });
        }, CONFIG.observer.lazy);

        this.lazyImages.forEach((img) => observer.observe(img));
        return;
      }

      // Fallback: no IntersectionObserver support — just mark as loaded.
      this.lazyImages.forEach(markLoaded);
    }

    /**
     * Remove a loading screen / preloader if present, once the app has
     * finished its initial setup. Safe no-op if no such element exists.
     */
    removeLoadingScreen() {
      const loader = Utils.qs(CONFIG.selectors.loadingScreen);
      if (!loader) return;

      loader.setAttribute('aria-hidden', 'true');
      loader.classList.add('is-hidden');

      window.setTimeout(() => {
        loader.remove();
      }, 400);
    }

    /**
     * Central error logger. Keeps failures from surfacing to the user
     * while still leaving a clear trail for developers.
     * @param {string} context
     * @param {unknown} error
     */
    logError(context, error) {
      // eslint-disable-next-line no-console
      console.error(`[Siddhi Traders] ${context}:`, error);
    }
  }

  /**
   * ==========================================================================
   * INITIALIZATION
   * ==========================================================================
   */
  const bootstrap = () => {
    try {
      const app = new App();
      app.init();
      // Expose read-only reference for other same-origin scripts / debugging,
      // without leaking a mutable global.
      window.SiddhiTraders = Object.freeze({ ...(window.SiddhiTraders || {}), app });
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('[Siddhi Traders] Failed to bootstrap application:', err);
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
  } else {
    bootstrap();
  }
})();
