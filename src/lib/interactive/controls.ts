/**
 * Control binding for interactive figures.
 *
 * Markup convention (rendered by the Astro widgets):
 *   <input type="range" data-param="pf" data-digits="2" data-unit="" …>
 *   <output data-out="pf"></output>          ← live value next to the control
 *   <select data-param="curve">…</select>
 *   <input type="checkbox" data-param="lead">
 *   <span data-readout="vr"></span>          ← computed result, set by the widget
 *
 * `bindControls` reads every [data-param] under a root into a plain object and
 * calls `render(params)` on load and on every change, throttled to one call
 * per animation frame so dragging a slider stays smooth.
 */

export type Params = Record<string, number | string | boolean>;

function read(input: HTMLInputElement | HTMLSelectElement): number | string | boolean {
  if (input instanceof HTMLInputElement) {
    if (input.type === 'checkbox') return input.checked;
    if (input.type === 'range' || input.type === 'number') return Number(input.value);
  }
  return input.value;
}

function formatOut(input: HTMLInputElement | HTMLSelectElement, value: number | string | boolean): string {
  if (typeof value === 'boolean') return value ? 'on' : 'off';
  if (typeof value === 'string') {
    const opt = input instanceof HTMLSelectElement ? input.selectedOptions[0] : null;
    return opt?.textContent ?? value;
  }
  const digits = Number(input.dataset.digits ?? 2);
  const unit = input.dataset.unit ?? '';
  return `${value.toFixed(digits)}${unit ? ` ${unit}` : ''}`;
}

export function bindControls(root: HTMLElement, render: (p: Params) => void): { refresh: () => void; params: () => Params } {
  const inputs = Array.from(root.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-param]'));
  const collect = (): Params => {
    const p: Params = {};
    for (const input of inputs) {
      const key = input.dataset.param!;
      const v = read(input);
      p[key] = v;
      root.querySelectorAll<HTMLElement>(`[data-out="${key}"]`).forEach((o) => {
        o.textContent = formatOut(input, v);
      });
    }
    return p;
  };
  let queued = false;
  const refresh = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      render(collect());
    });
  };
  for (const input of inputs) {
    input.addEventListener('input', refresh);
    input.addEventListener('change', refresh);
  }
  // Reset button, if the widget has one: restores every control's default.
  root.querySelector<HTMLButtonElement>('[data-reset]')?.addEventListener('click', () => {
    for (const input of inputs) {
      if (input instanceof HTMLInputElement && input.type === 'checkbox') input.checked = input.defaultChecked;
      else if (input instanceof HTMLInputElement) input.value = input.defaultValue;
      else if (input instanceof HTMLSelectElement) {
        const def = Array.from(input.options).findIndex((o) => o.defaultSelected);
        input.selectedIndex = def >= 0 ? def : 0;
      }
    }
    refresh();
  });
  render(collect());
  return { refresh, params: collect };
}

/** Set a computed readout. Text only — never HTML. */
export function setReadout(root: HTMLElement, key: string, text: string) {
  root.querySelectorAll<HTMLElement>(`[data-readout="${key}"]`).forEach((r) => {
    r.textContent = text;
  });
}

/** Set a status chip: tone is 'good' | 'bad' | 'neutral', label always shown. */
export function setStatus(root: HTMLElement, key: string, tone: 'good' | 'bad' | 'neutral', text: string) {
  root.querySelectorAll<HTMLElement>(`[data-status="${key}"]`).forEach((r) => {
    r.dataset.tone = tone;
    r.textContent = text;
  });
}

/**
 * Run `init` once for every element matching `selector`, now and after each
 * client-side navigation. Each widget calls this once from its <script>.
 */
export function mountAll(selector: string, init: (root: HTMLElement) => void) {
  const run = () => {
    document.querySelectorAll<HTMLElement>(selector).forEach((root) => {
      if (root.dataset.mounted) return;
      root.dataset.mounted = 'true';
      init(root);
    });
  };
  run();
  document.addEventListener('astro:page-load', run);
}

/** Get a required child element by data-role, typed. */
export function part<T extends Element>(root: HTMLElement, role: string): T {
  const node = root.querySelector<T>(`[data-role="${role}"]`);
  if (!node) throw new Error(`interactive: missing [data-role="${role}"]`);
  return node;
}

/**
 * Set a control's value from code (a preset). The caller then calls the
 * `refresh` returned by `bindControls`, or lets the triggering event do it.
 */
export function setParam(root: HTMLElement, key: string, value: number | string) {
  const input = root.querySelector<HTMLInputElement | HTMLSelectElement>(`[data-param="${key}"]`);
  if (input) input.value = String(value);
}
