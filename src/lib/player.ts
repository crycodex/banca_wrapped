import { gsap } from 'gsap';
import { int, money, pct } from './format';
import type { Story } from './stories';

export interface TimelineHooks {
  pop?: () => void;
  ching?: () => void;
}

export interface PlayerOptions {
  /** Sound hooks; skipped while `quiet` is true */
  sounds?: TimelineHooks & { transition?: () => void };
  /** Seconds per story */
  duration?: number;
  loop?: boolean;
  /** Landing preview: no tap zones, no keyboard */
  interactive?: boolean;
  onChange?: (index: number, story: Story) => void;
  onEnd?: () => void;
}

const reduceMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function splitWords(el: HTMLElement) {
  if (el.dataset.split) return;
  el.dataset.split = '1';
  // Keep inline tags simple: split only text nodes into words.
  const walk = (node: Node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.TEXT_NODE) {
        const frag = document.createDocumentFragment();
        const parts = (child.textContent ?? '').split(/(\s+)/);
        for (const p of parts) {
          if (!p) continue;
          if (/^\s+$/.test(p)) frag.append(p);
          else {
            const outer = document.createElement('span');
            outer.className = 'w';
            const inner = document.createElement('span');
            inner.className = 'wi';
            inner.textContent = p;
            outer.append(inner);
            frag.append(outer);
          }
        }
        child.replaceWith(frag);
      } else walk(child);
    }
  };
  walk(el);
}

/** Builds the entry timeline of one story from its `a-*` classes. */
export function buildTimeline(root: HTMLElement, hooks: TimelineHooks = {}): gsap.core.Timeline {
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'power3.out' } });
  const nodes = root.querySelectorAll<HTMLElement>('.a-up, .a-pop, .a-split, .a-count, .a-bar, .a-barv');
  let t = 0.15;
  nodes.forEach((el) => {
    const c = el.classList;
    if (c.contains('a-up')) {
      tl.from(el, { y: 40, autoAlpha: 0, duration: 0.6 }, t);
      t += 0.12;
    } else if (c.contains('a-pop')) {
      tl.from(el, { scale: 0, rotation: -12, autoAlpha: 0, duration: 0.7, ease: 'back.out(2.2)' }, t);
      if (hooks.pop) tl.call(hooks.pop, [], t + 0.05);
      t += 0.15;
    } else if (c.contains('a-split')) {
      splitWords(el);
      tl.from(el.querySelectorAll('.wi'), { yPercent: 115, rotation: 6, duration: 0.7, stagger: 0.07 }, t);
      t += 0.25;
    } else if (c.contains('a-bar')) {
      tl.from(el, { scaleX: 0, transformOrigin: 'left center', duration: 0.9, ease: 'expo.out' }, t - 0.05);
      t += 0.05;
    } else if (c.contains('a-barv')) {
      tl.from(el, { scaleY: 0, transformOrigin: 'center bottom', duration: 0.6, ease: 'expo.out' }, t);
      t += 0.025;
    }
    if (c.contains('a-count')) {
      const to = Number(el.dataset.to ?? 0);
      const fmt = el.dataset.fmt;
      const obj = { v: 0 };
      const render = () => {
        el.textContent = fmt === 'int' ? int(obj.v) : fmt === 'pct' ? pct(obj.v) : money(obj.v);
      };
      const at = Math.max(0.2, t - 0.3);
      tl.to(obj, { v: to, duration: 1.6, ease: 'power2.out', onUpdate: render }, at);
      if (hooks.ching && fmt === 'money') tl.call(hooks.ching, [], at + 1.25);
    }
  });
  return tl;
}

function floatDecos(root: HTMLElement): gsap.core.Tween[] {
  return [...root.querySelectorAll<HTMLElement>('.deco')].map((d, i) =>
    gsap.to(d, {
      y: i % 2 ? 18 : -18,
      rotation: i % 2 ? -14 : 14,
      duration: 3 + i,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut',
    }),
  );
}

export function renderStory(story: Story): HTMLElement {
  const el = document.createElement('section');
  el.className = 'story';
  el.dataset.id = story.id;
  el.style.setProperty('--bg', story.theme.bg);
  el.style.setProperty('--fg', story.theme.fg);
  el.style.setProperty('--accent', story.theme.accent);
  el.style.setProperty('--deco', story.theme.deco);
  el.innerHTML = story.html;
  return el;
}

export class StoryPlayer {
  index = -1;
  paused = false;
  /** Mute sound hooks (used while exporting) */
  quiet = false;
  readonly els: HTMLElement[];
  private tls: gsap.core.Timeline[];
  private decoTweens: gsap.core.Tween[] = [];
  private progressTween?: gsap.core.Tween;
  private fills: HTMLElement[] = [];
  private opts: Required<Omit<PlayerOptions, 'onChange' | 'onEnd' | 'sounds'>> & Pick<PlayerOptions, 'onChange' | 'onEnd' | 'sounds'>;
  private cleanup: (() => void)[] = [];

  constructor(
    private stage: HTMLElement,
    private bars: HTMLElement,
    readonly stories: Story[],
    opts: PlayerOptions = {},
  ) {
    this.opts = { duration: 7, loop: false, interactive: true, ...opts };
    stage.innerHTML = '';
    bars.innerHTML = '';
    this.els = stories.map((s) => {
      const el = renderStory(s);
      gsap.set(el, { autoAlpha: 0 });
      stage.append(el);
      const bar = document.createElement('div');
      bar.className = 'bar';
      const fill = document.createElement('div');
      fill.className = 'bar-fill';
      bar.append(fill);
      bars.append(bar);
      this.fills.push(fill);
      return el;
    });
    const snd = this.opts.sounds;
    const guard = (fn?: () => void) => (fn ? () => !this.quiet && fn() : undefined);
    this.tls = this.els.map((el) => buildTimeline(el, { pop: guard(snd?.pop), ching: guard(snd?.ching) }));
    if (this.opts.interactive) this.bindInput();
  }

  private bindInput() {
    const frame = this.stage.parentElement!;
    let downAt = 0;
    let downX = 0;
    let wasPaused = false;
    const onDown = (ev: PointerEvent) => {
      if ((ev.target as HTMLElement).closest('button, a, .coach') || document.querySelector('dialog[open]')) return;
      downAt = performance.now();
      downX = ev.clientX;
      wasPaused = this.paused;
      this.pause();
    };
    const onUp = (ev: PointerEvent) => {
      if (!downAt) return;
      const held = performance.now() - downAt;
      downAt = 0;
      const dx = ev.clientX - downX;
      if (Math.abs(dx) > 50) return dx < 0 ? this.next() : this.prev();
      if (held < 250) {
        const r = frame.getBoundingClientRect();
        if (ev.clientX - r.left < r.width * 0.33) this.prev();
        else this.next();
      } else if (!wasPaused) this.resume();
    };
    const onKey = (ev: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      if (ev.key === 'ArrowRight') this.next();
      else if (ev.key === 'ArrowLeft') this.prev();
      else if (ev.key === ' ') {
        ev.preventDefault();
        this.toggle();
      }
    };
    frame.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('keydown', onKey);
    this.cleanup.push(() => {
      frame.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('keydown', onKey);
    });
  }

  go(i: number, { instant = false } = {}) {
    if (i < 0) i = 0;
    if (i >= this.els.length) {
      if (this.opts.loop) i = 0;
      else {
        this.progressTween?.kill();
        this.opts.onEnd?.();
        return;
      }
    }
    const prev = this.index;
    this.index = i;
    if (!this.quiet && prev !== i) this.opts.sounds?.transition?.();
    const reduce = reduceMotion();

    this.fills.forEach((f, k) => gsap.set(f, { scaleX: k < i ? 1 : 0 }));
    this.decoTweens.forEach((t) => t.kill());

    if (prev >= 0 && prev !== i) {
      const out = this.els[prev];
      this.tls[prev].pause();
      if (instant || reduce) gsap.set(out, { autoAlpha: 0 });
      else gsap.to(out, { autoAlpha: 0, scale: 0.94, duration: 0.35, ease: 'power2.in', onComplete: () => gsap.set(out, { scale: 1 }) });
    }

    const el = this.els[i];
    gsap.killTweensOf(el);
    if (instant || reduce) gsap.set(el, { autoAlpha: 1, scale: 1 });
    else gsap.fromTo(el, { autoAlpha: 0, scale: 1.06 }, { autoAlpha: 1, scale: 1, duration: 0.45, ease: 'power3.out', delay: prev >= 0 ? 0.12 : 0 });

    const tl = this.tls[i];
    if (reduce) {
      const q = this.quiet;
      this.quiet = true;
      tl.progress(1).pause();
      this.quiet = q;
    }
    else tl.restart(true);
    if (!reduce) this.decoTweens = floatDecos(el);

    this.progressTween?.kill();
    this.progressTween = gsap.fromTo(
      this.fills[i],
      { scaleX: 0 },
      { scaleX: 1, duration: this.opts.duration, ease: 'none', transformOrigin: 'left center', onComplete: () => this.next() },
    );
    if (this.paused) this.progressTween.pause();
    this.opts.onChange?.(i, this.stories[i]);
  }

  next() {
    this.go(this.index + 1);
  }

  prev() {
    // Restart current story if it has been running for a while.
    if (this.progressTween && this.progressTween.progress() > 0.25) this.go(this.index);
    else this.go(this.index - 1);
  }

  pause() {
    this.paused = true;
    this.progressTween?.pause();
    this.tls[this.index]?.pause();
  }

  resume() {
    this.paused = false;
    this.progressTween?.resume();
    const tl = this.tls[this.index];
    if (tl && tl.progress() < 1) tl.resume();
  }

  toggle() {
    if (this.paused) this.resume();
    else this.pause();
    return this.paused;
  }

  /** Jump current story to its final frame (for screenshots). */
  settle() {
    const q = this.quiet;
    this.quiet = true;
    this.tls[this.index]?.progress(1).pause();
    this.quiet = q;
    gsap.set(this.els[this.index], { autoAlpha: 1, scale: 1 });
    this.decoTweens.forEach((t) => t.pause());
  }

  current(): HTMLElement {
    return this.els[this.index];
  }

  destroy() {
    this.progressTween?.kill();
    this.decoTweens.forEach((t) => t.kill());
    this.tls.forEach((t) => t.kill());
    this.cleanup.forEach((fn) => fn());
  }
}
