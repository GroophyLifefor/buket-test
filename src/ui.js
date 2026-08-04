import { FLOWER_DEFS } from './app.js';
import { recolorWrapping } from './bouquet-material.js';

const WRAPPINGS = [
  { id: 'kraft', name: 'Kraft', color: '#b8a088', rim: '#cab8a1' },
  { id: 'ivory', name: 'Ivory', color: '#e6dfd1', rim: '#efe9dc' },
  { id: 'sage', name: 'Sage', color: '#8f9a84', rim: '#a3ad92' },
  { id: 'graphite', name: 'Graphite', color: '#6e6a62', rim: '#7d7971' },
];

const RIBBONS = [
  { id: 'cream', name: 'Cream', color: '#eee5d3' },
  { id: 'sage', name: 'Sage', color: '#93a08a' },
  { id: 'terracotta', name: 'Terracotta', color: '#b5734f' },
  { id: 'blush', name: 'Blush', color: '#d8a5a0' },
  { id: 'charcoal', name: 'Charcoal', color: '#4a473f' },
];

const COLOR_FILTERS = ['Crimson', 'Blush', 'Bordeaux', 'Ivory'];
const OCCASION_FILTERS = ['Wedding', 'Anniversary', 'Sympathy', 'Just Because'];
const SEASON_FILTERS = ['All season'];
const PRICE_FILTERS = ['Under €30', '€30–€60', '€60+'];

const defById = Object.fromEntries(FLOWER_DEFS.map((d) => [d.id, d]));

function fmt(n) {
  return '€ ' + n.toLocaleString('en-IE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export class BuilderUI {
  constructor(app) {
    this.app = app;
    this.state = {
      counts: Object.fromEntries(FLOWER_DEFS.map((d) => [d.id, 0])),
      wrapping: 'kraft',
      ribbon: 'sage',
      favorites: new Set(),
      recently: [],
      filter: { search: '', color: null, occasion: null, season: null, price: null },
    };
    this.els = {
      wrapGrid: document.getElementById('wrapGrid'),
      ribbonGrid: document.getElementById('ribbonGrid'),
      flowerGrid: document.getElementById('flowerGrid'),
      filterChips: document.getElementById('filterChips'),
      search: document.getElementById('search'),
      emptyState: document.getElementById('emptyState'),
      recentList: document.getElementById('recentList'),
      statStems: document.getElementById('statStems'),
      statSize: document.getElementById('statSize'),
      statDelivery: document.getElementById('statDelivery'),
      osFlowers: document.getElementById('osFlowers'),
      osWrap: document.getElementById('osWrap'),
      osRibbon: document.getElementById('osRibbon'),
      osTotal: document.getElementById('osTotal'),
      purchaseTotal: document.getElementById('purchaseTotal'),
      purchaseMeta: document.getElementById('purchaseMeta'),
      liveLabel: document.getElementById('liveLabel'),
      toast: document.getElementById('toast'),
    };
    this.thumbs = {};
    this._bind();
    this._buildSwatches();
    this._buildFilters();
  }

  _bind() {
    document.getElementById('btnCart').addEventListener('click', () => this._toast('Added to your cart — a florist will confirm by phone.'));
    document.getElementById('btnSave').addEventListener('click', () => this._toast('Bouquet saved to your studio.'));
    document.getElementById('btnShare').addEventListener('click', () => this._share());
    document.querySelectorAll('[data-tool]').forEach((b) => {
      b.addEventListener('click', () => {
        const tool = b.dataset.tool;
        if (tool === 'zoomIn') this.app.zoom(-24);
        else if (tool === 'zoomOut') this.app.zoom(24);
        else if (tool === 'reset') this.app.resetView();
      });
    });
    document.querySelectorAll('.cat-head').forEach((h) => {
      h.addEventListener('click', () => {
        const open = h.parentElement.classList.toggle('open');
        h.setAttribute('aria-expanded', String(open));
      });
    });
    this.els.search.addEventListener('input', () => {
      this.state.filter.search = this.els.search.value.trim().toLowerCase();
      this._renderFlowers();
    });
  }

  _buildSwatches() {
    this.els.wrapGrid.innerHTML = `<div class="swatches">${WRAPPINGS.map(
      (w) => `<button class="swatch${w.id === this.state.wrapping ? ' active' : ''}" data-wrap="${w.id}" role="radio" aria-checked="${w.id === this.state.wrapping}">
        <span class="sw" style="background:${w.color}"></span><span>${w.name}</span></button>`
    ).join('')}</div>`;
    this.els.wrapGrid.querySelectorAll('[data-wrap]').forEach((b) => {
      b.addEventListener('click', () => {
        this.state.wrapping = b.dataset.wrap;
        this.els.wrapGrid.querySelectorAll('[data-wrap]').forEach((x) => x.classList.toggle('active', x === b));
        const w = WRAPPINGS.find((x) => x.id === this.state.wrapping);
        if (this.app.bouquetModel) recolorWrapping(this.app.bouquetModel, w.color, w.rim);
        this.els.osWrap.textContent = w.name + ' paper';
      });
    });

    this.els.ribbonGrid.innerHTML = `<div class="swatches">${RIBBONS.map(
      (r) => `<button class="swatch${r.id === this.state.ribbon ? ' active' : ''}" data-ribbon="${r.id}" role="radio" aria-checked="${r.id === this.state.ribbon}">
        <span class="sw" style="background:${r.color}"></span><span>${r.name}</span></button>`
    ).join('')}</div>`;
    this.els.ribbonGrid.querySelectorAll('[data-ribbon]').forEach((b) => {
      b.addEventListener('click', () => {
        this.state.ribbon = b.dataset.ribbon;
        this.els.ribbonGrid.querySelectorAll('[data-ribbon]').forEach((x) => x.classList.toggle('active', x === b));
        const r = RIBBONS.find((x) => x.id === this.state.ribbon);
        this.els.osRibbon.textContent = r.name;
        this.app.setRibbon(r.color);
      });
    });
  }

  _buildFilters() {
    const groups = [
      ['Color', COLOR_FILTERS],
      ['Occasion', OCCASION_FILTERS],
      ['Season', SEASON_FILTERS],
      ['Price', PRICE_FILTERS],
    ];
    this.els.filterChips.innerHTML = groups.map(([label, opts], gi) =>
      `<span class="chip-group">${opts.map(
        (o) => `<button class="chip" data-group="${gi}" data-opt="${o}" aria-pressed="false">${o}</button>`
      ).join('')}</span>`
    ).join('');
    this.els.filterChips.querySelectorAll('.chip').forEach((c) => {
      c.addEventListener('click', () => {
        const group = c.dataset.group;
        const opt = c.dataset.opt;
        const key = ['color', 'occasion', 'season', 'price'][+group];
        const was = this.state.filter[key];
        this.state.filter[key] = was === opt ? null : opt;
        this.els.filterChips.querySelectorAll(`.chip[data-group="${group}"]`).forEach((x) => {
          x.classList.toggle('active', x.dataset.opt === this.state.filter[key]);
          x.setAttribute('aria-pressed', String(x.dataset.opt === this.state.filter[key]));
        });
        this._renderFlowers();
      });
    });
  }

  async buildFlowers() {
    for (const def of FLOWER_DEFS) {
      const url = await this.app.renderThumbnail(def.id, 320);
      this.thumbs[def.id] = url;
    }
    this._renderFlowers();
    const total = this._totalStems();
    this.app.setFlowerCounts(this.state.counts);
    this.els.liveLabel.textContent = total > 0 ? 'Studio composition' : 'Composing…';
  }

  _visibleDefs() {
    const f = this.state.filter;
    return FLOWER_DEFS.filter((d) => {
      if (f.search && !(d.name + ' ' + d.color + ' ' + d.kind).toLowerCase().includes(f.search)) return false;
      if (f.color && d.color !== f.color) return false;
      if (f.price) {
        const total = d.price * 6;
        if (f.price === 'Under €30' && total >= 30) return false;
        if (f.price === '€30–€60' && (total < 30 || total >= 60)) return false;
        if (f.price === '€60+' && total < 60) return false;
      }
      return true;
    });
  }

  _renderFlowers() {
    const defs = this._visibleDefs();
    this.els.emptyState.hidden = defs.length > 0;
    this.els.flowerGrid.innerHTML = defs.map((d, i) => {
      const qty = this.state.counts[d.id];
      return `<article class="card" style="animation-delay:${i * 45}ms" data-flower="${d.id}">
        <div class="card-img">
          ${this.thumbs[d.id] ? `<img src="${this.thumbs[d.id]}" alt="${d.name} rose" loading="lazy" />` : `<div class="shimmer" style="position:absolute;inset:0"></div>`}
          <div class="card-badges"><span class="tag">${d.kind}</span></div>
          <button class="badge-fav${this.state.favorites.has(d.id) ? ' faved' : ''}" data-fav="${d.id}" aria-label="Add ${d.name} to favourites" aria-pressed="${this.state.favorites.has(d.id)}">${this.state.favorites.has(d.id) ? '♥' : '♡'}</button>
        </div>
        <div class="card-meta">
          <h3>${d.name}</h3>
          <div class="kind">${d.color} · ${d.kind}</div>
          <div class="price-row">
            <span class="price">${fmt(d.price)} <small>/ stem</small></span>
            <div class="stepper">
              <button data-step="-1" data-id="${d.id}" aria-label="Decrease ${d.name}">−</button>
              <span class="qty">${qty}</span>
              <button data-step="1" data-id="${d.id}" aria-label="Increase ${d.name}">+</button>
            </div>
          </div>
          <button class="btn-add" data-add="${d.id}" ${qty === 0 ? '' : 'disabled'}>Add to bouquet</button>
        </div>
      </article>`;
    }).join('');

    this.els.flowerGrid.querySelectorAll('[data-add]').forEach((b) => {
      b.addEventListener('click', () => this._add(b.dataset.add, 1));
    });
    this.els.flowerGrid.querySelectorAll('[data-step]').forEach((b) => {
      b.addEventListener('click', () => this._add(b.dataset.id, Number(b.dataset.step)));
    });
    this.els.flowerGrid.querySelectorAll('[data-fav]').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = b.dataset.fav;
        if (this.state.favorites.has(id)) this.state.favorites.delete(id);
        else this.state.favorites.add(id);
        this._renderFlowers();
      });
    });

    // fade images in once loaded
    this.els.flowerGrid.querySelectorAll('img').forEach((img) => {
      if (img.complete && img.naturalWidth > 0) img.classList.add('loaded');
      else img.addEventListener('load', () => img.classList.add('loaded'), { once: true });
    });
  }

  _add(id, delta) {
    const next = this.state.counts[id] + delta;
    if (next < 0) return;
    const max = 24;
    if (next > max) {
      this._toast('A hand-tied bouquet rarely needs more than ' + max + ' stems of one variety.');
      return;
    }
    this.state.counts[id] = next;
    if (delta > 0 && next === 1) this._pushRecent(id);
    if (delta < 0 && next === 0 && this.state.counts[id] === 0) {
      // removed entirely
    }
    this.app.setFlowerCounts(this.state.counts);
    this._renderFlowers();
    this._renderRecent();
    this._updateSummary();
  }

  _pushRecent(id) {
    this.state.recently = [id, ...this.state.recently.filter((x) => x !== id)].slice(0, 6);
  }

  _renderRecent() {
    if (!this.state.recently.length) {
      this.els.recentList.innerHTML = '<p class="note" style="padding:0">Nothing yet — flowers you add will appear here.</p>';
      return;
    }
    this.els.recentList.innerHTML = this.state.recently.map((id) => {
      const d = defById[id];
      const qty = this.state.counts[id];
      return `<div class="recent-item">
        <div class="recent-thumb">${this.thumbs[id] ? `<img src="${this.thumbs[id]}" alt="${d.name}">` : ''}</div>
        <span class="r-name">${d.name}</span>
        <span class="r-qty">${qty} ${qty === 1 ? 'stem' : 'stems'}</span>
        <button class="r-remove" data-rid="${id}" aria-label="Remove ${d.name}">×</button>
      </div>`;
    }).join('');
    this.els.recentList.querySelectorAll('[data-rid]').forEach((b) => {
      b.addEventListener('click', () => {
        this.state.counts[b.dataset.rid] = 0;
        this.app.setFlowerCounts(this.state.counts);
        this._renderRecent();
        this._renderFlowers();
        this._updateSummary();
      });
    });
  }

  _totalStems() {
    return Object.values(this.state.counts).reduce((a, b) => a + b, 0);
  }

  _subtotal() {
    let s = 0;
    for (const d of FLOWER_DEFS) s += this.state.counts[d.id] * d.price;
    return s;
  }

  _updateSummary() {
    const total = this._totalStems();
    const sub = this._subtotal();
    this.els.statStems.textContent = String(total);
    this.els.osFlowers.textContent = total === 0 ? 'Empty bouquet' : `${total} stems`;
    this.els.osTotal.textContent = fmt(sub);
    this.els.purchaseTotal.textContent = fmt(sub);
    const wrap = WRAPPINGS.find((w) => w.id === this.state.wrapping);
    this.els.osWrap.textContent = wrap.name + ' paper';

    const size = total === 0 ? 'Empty' : total < 5 ? 'Petite' : total < 10 ? 'Classic' : total < 16 ? 'Grand' : 'Atelier';
    this.els.statSize.textContent = size;
    const delivery = total === 0 ? 'Today' : total <= 10 ? 'Tomorrow' : 'Today';
    this.els.statDelivery.textContent = delivery;
    const meta =
      total === 0
        ? '0 stems · empty bouquet'
        : `${total} stems · ${size.toLowerCase()} · ${delivery.toLowerCase()} delivery`;
    this.els.purchaseMeta.textContent = meta;
  }

  _toast(msg) {
    const t = this.els.toast;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }

  async _share() {
    const text = `I composed a ${this.els.statSize.textContent.toLowerCase()} bouquet at Fleur Atelier — ${fmt(this._subtotal())}.`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Fleur Atelier bouquet', text });
        return;
      } catch { /* cancelled */ }
    }
    this._toast('Share link copied to clipboard.');
  }
}
