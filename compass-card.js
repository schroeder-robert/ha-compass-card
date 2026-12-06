/**
 * Compass strip card for Home Assistant (like the compass bar in 3D games).
 *
 * A horizontal scale with N, E, S, W and degrees moves left/right with the
 * heading and fades out at the edges.
 *
 * type: custom:compass-strip-card
 * entity: sensor.gps_heading          # or a device_tracker with attribute
 * attribute: heading                  # optional, default: the state
 */

const VERSION = '1.0.0'

const DEFAULTS = {
  fov: 180, // visible degrees
  transition: 800, // ms
  intercardinal: true, // NE, SE, SW, NW
  show_value: true,
  height: 56,
  fade: 22, // % of the width on each side
  invert: false,
  hide_background: false,
  hide_border: false
}

const CARDINALS = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }
const INTERCARDINALS = { 45: 'NE', 135: 'SE', 225: 'SW', 315: 'NW' }
const DIRECTIONS_16 = [
  'N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
  'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'
]

const TEXT = {
  en: {
    unavailable: 'unavailable',
    entity: 'Entity', attribute: 'Attribute (empty: state)', title: 'Title',
    fov: 'Visible range', transition: 'Animation', intercardinal: 'Show NE, SE, SW, NW',
    show_value: 'Show value', height: 'Height', fade: 'Fade at the edges', invert: 'Reverse direction',
    hide_background: 'Hide background', hide_border: 'Hide border'
  },
  de: {
    unavailable: 'nicht verfügbar',
    entity: 'Entität', attribute: 'Attribut (leer: Zustand)', title: 'Titel',
    fov: 'Sichtbarer Bereich', transition: 'Animation', intercardinal: 'NE, SE, SW, NW anzeigen',
    show_value: 'Wert anzeigen', height: 'Höhe', fade: 'Ausblenden an den Rändern', invert: 'Richtung umkehren',
    hide_background: 'Hintergrund ausblenden', hide_border: 'Rand ausblenden'
  }
}

// The tape covers -360..720 degrees, so it can move a full turn in both
// directions before it is re-centred without animation.
const TAPE_FROM = -360
const TAPE_SPAN = 1080

const mod360 = (value) => ((value % 360) + 360) % 360

class CompassStripCard extends HTMLElement {
  static getStubConfig (hass) {
    const states = hass?.states || {}
    const sensor = Object.keys(states).find((id) => id.startsWith('sensor.') && /(heading|kurs)/.test(id))
    if (sensor) return { entity: sensor }
    const tracker = Object.keys(states).find(
      (id) => id.startsWith('device_tracker.') && states[id].attributes?.heading !== undefined
    )
    return tracker ? { entity: tracker, attribute: 'heading' } : { entity: '' }
  }

  static getConfigForm () {
    const t = (key) => (TEXT[document.documentElement.lang?.slice(0, 2)] || TEXT.en)[key] || key
    const number = (min, max, step, unit) => ({ number: { min, max, step, mode: 'box', unit_of_measurement: unit } })
    return {
      schema: [
        { name: 'entity', required: true, selector: { entity: {} } },
        { name: 'attribute', selector: { attribute: {} }, context: { filter_entity: 'entity' } },
        { name: 'title', selector: { text: {} } },
        {
          type: 'grid',
          name: '',
          schema: [
            { name: 'fov', selector: number(30, 360, 5, '°') },
            { name: 'height', selector: number(32, 160, 4, 'px') },
            { name: 'fade', selector: number(0, 45, 1, '%') },
            { name: 'transition', selector: number(0, 5000, 100, 'ms') }
          ]
        },
        {
          type: 'grid',
          name: '',
          schema: [
            { name: 'intercardinal', selector: { boolean: {} } },
            { name: 'show_value', selector: { boolean: {} } },
            { name: 'invert', selector: { boolean: {} } },
            { name: 'hide_background', selector: { boolean: {} } },
            { name: 'hide_border', selector: { boolean: {} } }
          ]
        }
      ],
      computeLabel: (schema) => t(schema.name)
    }
  }

  setConfig (config) {
    if (!config.entity) throw new Error('entity is required')
    const fov = Number(config.fov ?? DEFAULTS.fov)
    if (!(fov >= 30 && fov <= 360)) throw new Error('fov must be between 30 and 360')
    this._config = { ...DEFAULTS, ...config, fov }
    this._angle = null // unwrapped angle shown on the tape
    this._render()
    if (this._hass) this._update()
  }

  set hass (hass) {
    this._hass = hass
    if (this._config) this._update()
  }

  getCardSize () {
    return this._config?.title ? 2 : 1
  }

  getGridOptions () {
    return { columns: 12, min_columns: 4, rows: this._config?.title ? 2 : 1, min_rows: 1 }
  }

  _t (key) {
    const lang = (this._hass?.locale?.language || this._hass?.language || 'en').slice(0, 2)
    return (TEXT[lang] || TEXT.en)[key] || TEXT.en[key] || key
  }

  _ticks () {
    const c = this._config
    // Fewer numbers when more of the circle is visible.
    const numberStep = c.fov <= 150 ? 15 : c.fov <= 270 ? 30 : 45
    const pos = (deg) => ((deg - TAPE_FROM) / TAPE_SPAN) * 100
    const parts = []
    for (let deg = TAPE_FROM; deg <= TAPE_FROM + TAPE_SPAN; deg += 5) {
      const d = mod360(deg)
      let cls = 'minor'
      let label = ''
      if (CARDINALS[d] !== undefined) {
        cls = 'cardinal'
        label = CARDINALS[d]
      } else if (c.intercardinal && INTERCARDINALS[d] !== undefined) {
        cls = 'inter'
        label = INTERCARDINALS[d]
      } else if (d % numberStep === 0) {
        cls = 'major'
        label = String(d)
      } else if (d % 15 === 0) {
        cls = 'major'
      }
      parts.push(`<div class="tick ${cls}" style="left:${pos(deg)}%"></div>`)
      if (label) parts.push(`<div class="label ${cls}" style="left:${pos(deg)}%">${label}</div>`)
    }
    return parts.join('')
  }

  _render () {
    const c = this._config
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' })
    const fade = Math.max(0, Math.min(45, Number(c.fade)))
    const mask = fade
      ? `linear-gradient(to right, transparent 0%, #000 ${fade}%, #000 ${100 - fade}%, transparent 100%)`
      : 'none'
    // Width of the tape relative to the visible window.
    const tapeWidth = (TAPE_SPAN / c.fov) * 100
    this.shadowRoot.innerHTML = `
      <style>
        ha-card { display: block; padding: ${c.title ? '12px 16px 10px' : '8px 0'}; overflow: hidden; }
        ${c.hide_background ? 'ha-card { background: none; --ha-card-background: transparent; box-shadow: none; backdrop-filter: none; }' : ''}
        ${c.hide_border ? 'ha-card { border: none; --ha-card-border-width: 0; box-shadow: none; }' : ''}
        .title { font-size: 1.1em; margin: 0 0 6px; }
        .wrap { position: relative; height: ${Number(c.height)}px; }
        .window {
          position: absolute; inset: 0; overflow: hidden;
          -webkit-mask-image: ${mask}; mask-image: ${mask};
        }
        .tape {
          position: absolute; top: 0; bottom: 0; left: 50%; width: ${tapeWidth}%;
          will-change: transform;
        }
        .tape.animate { transition: transform ${Number(c.transition)}ms ease-out; }
        .tick {
          position: absolute; bottom: 0; width: 2px; margin-left: -1px;
          background: var(--secondary-text-color); border-radius: 1px;
        }
        .tick.minor { height: 18%; opacity: .55; width: 1px; margin-left: -.5px; }
        .tick.major { height: 30%; }
        .tick.inter { height: 34%; }
        .tick.cardinal { height: 42%; background: var(--primary-text-color); }
        .label {
          position: absolute; top: 18%; transform: translateX(-50%);
          font-size: ${Math.round(Number(c.height) * 0.24)}px; line-height: 1.1;
          color: var(--secondary-text-color); white-space: nowrap;
          font-variant-numeric: tabular-nums;
        }
        .label.inter { color: var(--primary-text-color); }
        .label.cardinal {
          font-weight: 700; font-size: ${Math.round(Number(c.height) * 0.34)}px;
          top: 12%; color: var(--primary-text-color);
        }
        .label.north { color: var(--error-color, #db4437); }
        .marker {
          position: absolute; left: 50%; bottom: 0; height: 48%; width: 2px; margin-left: -1px;
          background: var(--primary-color); z-index: 2; border-radius: 1px;
        }
        .notch {
          position: absolute; left: 50%; top: -1px; margin-left: -7px; z-index: 2;
          border: 7px solid transparent; border-top-color: var(--primary-color);
        }
        .value {
          text-align: center; margin-top: 2px; color: var(--primary-color); font-weight: 600;
          font-size: ${Math.max(12, Math.round(Number(c.height) * 0.26))}px;
          font-variant-numeric: tabular-nums; display: ${c.show_value ? 'block' : 'none'};
        }
        .unavailable .tape { opacity: .3; }
        .unavailable + .value { color: var(--disabled-text-color); }
      </style>
      <ha-card>
        ${c.title ? `<div class="title">${c.title}</div>` : ''}
        <div class="wrap">
          <div class="window"><div class="tape">${this._ticks()}</div></div>
          <div class="notch"></div>
          <div class="marker"></div>
        </div>
        <div class="value"></div>
      </ha-card>`
    this._tape = this.shadowRoot.querySelector('.tape')
    this._wrap = this.shadowRoot.querySelector('.wrap')
    this._value = this.shadowRoot.querySelector('.value')
    // Colour the N labels.
    this.shadowRoot.querySelectorAll('.label.cardinal').forEach((el) => {
      if (el.textContent === 'N') el.classList.add('north')
    })
    this._last = undefined
  }

  _heading () {
    const c = this._config
    const state = this._hass.states[c.entity]
    if (!state || ['unavailable', 'unknown'].includes(state.state)) return null
    const raw = c.attribute ? state.attributes?.[c.attribute] : state.state
    const value = Number.parseFloat(raw)
    if (!Number.isFinite(value)) return null
    return mod360(c.invert ? -value : value)
  }

  _move (heading, animate) {
    clearTimeout(this._recentre)
    // Shortest way from the current position, the tape keeps an unwrapped
    // angle so 350 -> 10 turns 20 degrees to the right, not 340 left.
    if (this._angle === null) {
      this._angle = heading
      animate = false
    } else {
      const delta = ((heading - mod360(this._angle) + 540) % 360) - 180
      this._angle += delta
    }
    const place = (angle, withTransition) => {
      this._tape.classList.toggle('animate', withTransition && Number(this._config.transition) > 0)
      const shift = ((angle - TAPE_FROM) / TAPE_SPAN) * 100
      this._tape.style.transform = `translateX(${-shift}%)`
    }
    place(this._angle, animate)
    // Back into the middle copy of the tape once the animation is over.
    if (this._angle < 0 || this._angle >= 360) {
      this._recentre = setTimeout(() => {
        this._angle = mod360(this._angle)
        place(this._angle, false)
      }, animate ? Number(this._config.transition) + 50 : 0)
    }
  }

  _update () {
    const heading = this._heading()
    if (heading === this._last) return
    this._last = heading
    this._wrap.classList.toggle('unavailable', heading === null)
    if (heading === null) {
      this._value.textContent = this._t('unavailable')
      return
    }
    const rounded = Math.round(heading) % 360
    const direction = DIRECTIONS_16[Math.round(heading / 22.5) % 16]
    this._value.textContent = `${rounded}° ${direction}`
    this._move(heading, true)
  }
}

customElements.define('compass-strip-card', CompassStripCard)

window.customCards = window.customCards || []
window.customCards.push({
  type: 'compass-strip-card',
  name: 'Compass Strip Card',
  description: 'Compass bar like in 3D games: N, E, S, W and degrees, moves with the heading.',
  preview: true,
  documentationURL: 'https://github.com/schroeder-robert/ha-compass-card'
})

console.info(`%c COMPASS-STRIP-CARD %c ${VERSION} `, 'background:#3588eb;color:#fff', '')
