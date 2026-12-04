const TRANSLATIONS = {
  en: {
    open: "Open",
    closed: "Closed",
    persienne: "Tilt",
    opening: "Opening...",
    closing: "Closing...",
    mode: "Mode",
    day: "Day",
    night: "Night",
    manual: "Manual",
    demo_name: "Living Room",
    default_name: "Shutter",
    err_entity: "Please select a cover entity.",
    cfg_persienne: "Tilt / Ventilation position",
    cfg_travel_time: "Full travel time",
    cfg_next_auto: "Next automation entity (optional)",
  },
  fr: {
    open: "Ouvert",
    closed: "Fermé",
    persienne: "Persienne",
    opening: "Ouverture...",
    closing: "Fermeture...",
    mode: "Mode",
    day: "Jour",
    night: "Nuit",
    manual: "Manuel",
    demo_name: "Salon",
    default_name: "Volet",
    err_entity: "Veuillez sélectionner une entité volet (cover).",
    cfg_persienne: "Position Persienne",
    cfg_travel_time: "Temps de course complet",
    cfg_next_auto: "Entité prochaine automatisation (optionnel)",
  },
  de: {
    open: "Geöffnet",
    closed: "Geschlossen",
    persienne: "Lüftung",
    opening: "Öffnet...",
    closing: "Schließt...",
    mode: "Modus",
    day: "Tag",
    night: "Nacht",
    manual: "Manuell",
    demo_name: "Wohnzimmer",
    default_name: "Rollladen",
    err_entity: "Bitte wählen Sie eine Rollladen-Entität aus.",
    cfg_persienne: "Lüftungsposition",
    cfg_travel_time: "Gesamtfahrzeit",
    cfg_next_auto: "Nächste Automatisierung Entität (optional)",
  },
  nl: {
    open: "Open",
    closed: "Gesloten",
    persienne: "Kierstand",
    opening: "Openen...",
    closing: "Sluiten...",
    mode: "Modus",
    day: "Dag",
    night: "Nacht",
    manual: "Handmatig",
    demo_name: "Woonkamer",
    default_name: "Rolluik",
    err_entity: "Selecteer een rolluik-entiteit (cover).",
    cfg_persienne: "Kierstand positie",
    cfg_travel_time: "Volledige looptijd",
    cfg_next_auto: "Volgende automatisering entiteit (optioneel)",
  },
  es: {
    open: "Abierto",
    closed: "Cerrado",
    persienne: "Persiana",
    opening: "Abriendo...",
    closing: "Cerrando...",
    mode: "Modo",
    day: "Día",
    night: "Noche",
    manual: "Manual",
    demo_name: "Salón",
    default_name: "Persiana",
    err_entity: "Por favor, seleccione una entidad de persiana (cover).",
    cfg_persienne: "Posición persiana (ventilación)",
    cfg_travel_time: "Tiempo de recorrido completo",
    cfg_next_auto: "Entidad próxima automatización (opcional)",
  },
  it: {
    open: "Aperto",
    closed: "Chiuso",
    persienne: "Ventilazione",
    opening: "Apertura...",
    closing: "Chiusura...",
    mode: "Modalità",
    day: "Giorno",
    night: "Notte",
    manual: "Manuale",
    demo_name: "Soggiorno",
    default_name: "Tapparella",
    err_entity: "Seleziona un'entità tapparella (cover).",
    cfg_persienne: "Posizione ventilazione",
    cfg_travel_time: "Tempo di corsa completo",
    cfg_next_auto: "Entità prossima automazione (opzionale)",
  },
};
class SmartShutterCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._dragging = false;
    this._dragPercent = 0;
    this._localMoving = null;
    this._localTarget = null;
    this._moveTimer = null;
  }

  _t(key) {
    const rawLang = (this._hass?.language || document.querySelector("home-assistant")?.hass?.language || navigator.language || "en").toLowerCase();
    const lang = rawLang.split("-")[0];
    const dict = TRANSLATIONS[lang] || TRANSLATIONS.en;
    return dict[key] || TRANSLATIONS.en[key] || key;
  }

  getGridOptions() {
    return { columns: 6, min_columns: 4, rows: 3, min_rows: 3 };
  }

  static getConfigForm() {
    const rawLang = (document.querySelector("home-assistant")?.hass?.language || navigator.language || "en").toLowerCase();
    const lang = rawLang.split("-")[0];
    const dict = TRANSLATIONS[lang] || TRANSLATIONS.en;

    return {
      schema: [
        { name: "entity", required: true, selector: { entity: { domain: "cover" } } },
        { name: "name", selector: { text: {} } },
        { name: "icon", selector: { icon: {} } },
        { name: "persienne_position", default: 15, selector: { number: { min: 1, max: 50, step: 1, unit_of_measurement: "%", mode: "slider" } } },
        { name: "travel_time", default: 18, selector: { number: { min: 5, max: 120, step: 1, unit_of_measurement: "s", mode: "box" } } },
        { name: "next_auto_entity", selector: { entity: {} } },
      ],
      computeLabel: (schema) => {
        if (schema.name === "persienne_position") return dict.cfg_persienne || TRANSLATIONS.en.cfg_persienne;
        if (schema.name === "travel_time") return dict.cfg_travel_time || TRANSLATIONS.en.cfg_travel_time;
        if (schema.name === "next_auto_entity") return dict.cfg_next_auto || TRANSLATIONS.en.cfg_next_auto;
        return undefined;
      },
    };
  }

  static getStubConfig() {
    const rawLang = (document.querySelector("home-assistant")?.hass?.language || navigator.language || "en").toLowerCase();
    const lang = rawLang.split("-")[0];
    const dict = TRANSLATIONS[lang] || TRANSLATIONS.en;
    return {
      entity: "cover.demo_shutter",
      name: dict.demo_name || "Living Room",
      icon: "mdi:sofa",
      persienne_position: 15,
      travel_time: 18,
    };
  }

  setConfig(config) {
    if (!config.entity) throw new Error(this._t("err_entity"));
    this._config = { persienne_position: 15, travel_time: 18, icon: "mdi:window-shutter", ...config };
    this._ensuring = false;
    this._render();
  }

  _baseSlug() {
    return this._config.entity.replace("cover.", "");
  }

  _lockEntityId() {
    return `input_boolean.smart_shutter_lock_${this._baseSlug()}`;
  }

  _modeEntityId() {
    return `input_select.smart_shutter_mode_${this._baseSlug()}`;
  }

  async _ensureServerEntities() {
    if (this._ensuring || !this._hass || this._config.entity === "cover.demo_shutter") return;
    this._ensuring = true;

    const slug = this._baseSlug();
    const lockId = this._lockEntityId();
    const modeId = this._modeEntityId();

    try {
      if (!this._hass.states[lockId]) {
        await this._hass.callWS({
          type: "input_boolean/create",
          name: `smart_shutter_lock_${slug}`,
          icon: "mdi:lock",
        });
      }
      if (!this._hass.states[modeId]) {
        await this._hass.callWS({
          type: "input_select/create",
          name: `smart_shutter_mode_${slug}`,
          options: ["day", "night", "manual"],
          initial: "day",
          icon: "mdi:window-shutter-cog",
        });
      }
    } catch (_e) {
      // Ignoré si non-administrateur ou entité déjà créée
    }
  }

  _isCoverLocked() {
    const st = this._hass?.states?.[this._lockEntityId()];
    return st ? st.state === "on" : Boolean(this._memLocked);
  }

  _toggleCoverLock() {
    const lockId = this._lockEntityId();
    if (this._hass?.states?.[lockId]) {
      this._hass.callService("input_boolean", "toggle", { entity_id: lockId });
    } else {
      this._memLocked = !this._memLocked;
      this._updateView();
    }
  }

  _getModeKey(pos) {
    const st = this._hass?.states?.[this._modeEntityId()];
    if (st) {
      const raw = st.state.toLowerCase();
      if (raw === "jour" || raw === "day") return "day";
      if (raw === "nuit" || raw === "night") return "night";
      return "manual";
    }
    if (this._memMode) return this._memMode;
    return pos === 0 ? "night" : pos === 100 ? "day" : "manual";
  }

  _setModeKey(modeKey) {
    this._memMode = modeKey;
    const modeId = this._modeEntityId();
    const st = this._hass?.states?.[modeId];
    if (st && st.state !== modeKey) {
      const options = st.attributes?.options || [];
      const targetOpt = options.find((o) => {
        const low = o.toLowerCase();
        if (modeKey === "day") return low === "day" || low === "jour";
        if (modeKey === "night") return low === "night" || low === "nuit";
        return low === "manual" || low === "manuel";
      });
      if (targetOpt) {
        this._hass.callService("input_select", "select_option", {
          entity_id: modeId,
          option: targetOpt,
        });
      }
    }
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._config || !hass) return;
    this._ensureServerEntities();

    if (!this._subscribed && hass.connection) {
      this._subscribed = true;
      hass.connection.subscribeEvents((ev) => {
        const d = ev?.data;
        if (!d || d.domain !== "cover") return;
        const sd = d.service_data || {};
        const tgt = d.target || {};
        const rawEnts = sd.entity_id || tgt.entity_id || [];
        const ents = Array.isArray(rawEnts) ? rawEnts : [rawEnts];
        if (!ents.includes(this._config.entity)) return;

        if (d.service === "open_cover") {
          this._setModeKey("day");
          this._startLocalMovement("opening", 100);
        } else if (d.service === "close_cover") {
          this._setModeKey("night");
          this._startLocalMovement("closing", 0);
        } else if (d.service === "set_cover_position" && sd.position !== undefined) {
          const pos = Number(sd.position);
          const cur = Number(this._hass.states[this._config.entity]?.attributes?.current_position ?? 0);
          this._setModeKey(pos === 0 ? "night" : pos === 100 ? "day" : "manual");
          if (pos !== cur) {
            this._startLocalMovement(Math.max(pos, cur) === pos ? "opening" : "closing", pos);
          }
        }
      }, "call_service").catch(() => {});
    }
    this._updateView();
  }
  _render() {
    const root = this.shadowRoot;
    root.textContent = "";
    const style = document.createElement("style");
    style.textContent = `
      :host { display: block; height: 100%; }
      :host(:has(ha-card.demo)) { min-height: 220px; }
      ha-card {
        position: relative; height: 100%; min-height: 0; box-sizing: border-box;
        border: var(--ha-card-border-width, 1px) solid var(--ha-card-border-color, transparent);
        border-radius: var(--ha-card-border-radius, 12px);
        box-shadow: var(--ha-card-box-shadow, none);
        background: var(--ha-card-background, var(--card-background-color, rgba(0, 0, 0, 0.20)));
        overflow: hidden; user-select: none; -webkit-user-select: none;
      }
      ha-card.demo { min-height: 220px; }
      .header { position: absolute; top: 2px; left: 8px; right: 6px; height: 34px; display: flex; align-items: center; z-index: 6; }
      .icon-btn { width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; cursor: pointer; color: var(--paper-item-icon-color, var(--primary-text-color)); --mdc-icon-size: 20px; }
      .titles { flex: 1; padding: 0 6px; overflow: hidden; pointer-events: none; }
      .name { font-size: 12px; font-weight: 700; line-height: 1.15; color: var(--primary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .state { font-size: 9.5px; font-weight: 600; line-height: 1.15; margin-top: 2px; color: var(--primary-text-color); white-space: nowrap; }
      .action-btn { width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; cursor: pointer; --mdc-icon-size: 16px; color: var(--secondary-text-color); }
      .window {
        position: absolute; inset: 38px 10px 24px 10px; border-radius: 10px;
        border: var(--ha-card-border-width, 1px) solid var(--ha-card-border-color, var(--divider-color, rgba(255, 255, 255, 0.12)));
        background-color: color-mix(in srgb, var(--secondary-background-color, #1c1c1c) 55%, transparent);
        background-image: repeating-linear-gradient(
          to right,
          transparent 0px,
          transparent 4px,
          color-mix(in srgb, var(--secondary-text-color) 15%, transparent) 6px,
          color-mix(in srgb, var(--secondary-text-color) 15%, transparent) 12px
        );
        background-size: 100% 1px; background-repeat: no-repeat; overflow: hidden; touch-action: none; cursor: ns-resize;
      }
      .slats { position: absolute; inset: 0; background-image: repeating-linear-gradient(to bottom, var(--primary-text-color) 0px, var(--primary-text-color) 6px, transparent 6px, transparent 8px); opacity: 0.85; pointer-events: none; }
      .slats.closed { background-image: repeating-linear-gradient(to bottom, var(--primary-text-color) 0px, var(--primary-text-color) 6px, transparent 6px, transparent 7px); opacity: 0.90; }
      .handle { position: absolute; left: 50%; width: 44px; height: 5px; border-radius: 99px; background-color: var(--primary-text-color); box-shadow: 0 2px 5px rgba(0, 0, 0, 0.35); pointer-events: none; }
      .footer { position: absolute; bottom: 5px; left: 12px; right: 12px; display: flex; justify-content: space-between; align-items: center; font-size: 10.5px; font-style: italic; font-weight: 500; color: var(--secondary-text-color); opacity: 0.65; pointer-events: none; }
      .next-auto { display: inline-flex; align-items: center; gap: 2px; }
      .next-auto ha-icon { --mdc-icon-size: 13px; width: 13px; height: 13px; }
    `;

    const card = document.createElement("ha-card");
    const header = document.createElement("div"); header.className = "header";
    const iconBtn = document.createElement("div"); iconBtn.className = "icon-btn"; iconBtn.id = "iconBtn";
    const mainIcon = document.createElement("ha-icon"); mainIcon.id = "mainIcon"; iconBtn.appendChild(mainIcon);

    const titles = document.createElement("div"); titles.className = "titles";
    const nameTxt = document.createElement("div"); nameTxt.className = "name"; nameTxt.id = "nameTxt";
    const stateTxt = document.createElement("div"); stateTxt.className = "state"; stateTxt.id = "stateTxt";
    titles.append(nameTxt, stateTxt);

    const actionBtn = document.createElement("div"); actionBtn.className = "action-btn"; actionBtn.id = "actionBtn";
    const actionIcon = document.createElement("ha-icon"); actionIcon.id = "actionIcon"; actionBtn.appendChild(actionIcon);
    header.append(iconBtn, titles, actionBtn);

    const winBox = document.createElement("div"); winBox.className = "window"; winBox.id = "winBox";
    const slatsBox = document.createElement("div"); slatsBox.className = "slats"; slatsBox.id = "slatsBox";
    const handleBox = document.createElement("div"); handleBox.className = "handle"; handleBox.id = "handleBox";
    winBox.append(slatsBox, handleBox);

    const footer = document.createElement("div"); footer.className = "footer";
    const modeTxt = document.createElement("span"); modeTxt.id = "modeTxt";
    const nextAutoBox = document.createElement("span"); nextAutoBox.className = "next-auto"; nextAutoBox.id = "nextAutoBox";
    footer.append(modeTxt, nextAutoBox);

    card.append(header, winBox, footer);
    root.append(style, card);
    this._bindEvents();
  }
  _bindEvents() {
    const win = this.shadowRoot.getElementById("winBox");
    const iconBtn = this.shadowRoot.getElementById("iconBtn");
    const actionBtn = this.shadowRoot.getElementById("actionBtn");

    iconBtn.addEventListener("click", () => {
      if (this._isLocked) return;
      this._setModeKey("night");
      this._startLocalMovement("closing", 0);
      this._hass.callService("cover", "close_cover", { entity_id: this._config.entity });
    });

    actionBtn.addEventListener("click", () => {
      const cover = this._hass.states[this._config.entity];
      const coverState = cover?.state;
      const mvt = coverState === "opening" || coverState === "closing" ? coverState : this._localMoving;
      if (mvt === "opening" || mvt === "closing") {
        this._localMoving = null;
        this._localTarget = null;
        if (this._moveTimer) clearTimeout(this._moveTimer);
        if (this._rafId) {
          cancelAnimationFrame(this._rafId);
          this._rafId = null;
        }
        this._animTarget = null;
        this._settledTarget = Math.round(this._currentAnimPos ?? 0);
        this._setModeKey("manual");
        this._hass.callService("cover", "stop_cover", { entity_id: this._config.entity });
        this._updateView();
      } else {
        this._toggleCoverLock();
      }
    });

    const updateDragFromEvent = (e) => {
      const rect = win.getBoundingClientRect();
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      const ratio = Math.min(Math.max((clientY - rect.top) / rect.height, 0), 1);
      const rawPercent = Math.round((1 - ratio) * 100);
      this._dragPercent = rawPercent;
      this._applyVisualPosition(rawPercent, true, rawPercent === 0);
    };

    const onStart = (e) => { if (!this._isLocked) { this._dragging = true; updateDragFromEvent(e); } };
    const onMove = (e) => { if (this._dragging) { e.preventDefault(); updateDragFromEvent(e); } };
    const onEnd = () => {
      if (!this._dragging) return;
      this._dragging = false;
      this._justReleased = true;
      const p = this._dragPercent;
      const persienne = Number(this._config.persienne_position ?? 15);
      const cover = this._hass.states[this._config.entity];
      const curPos = Number(cover?.attributes?.current_position ?? 0);

      if (Math.max(p, 98) === p) {
        this._setModeKey("day");
        if (curPos !== 100) this._startLocalMovement("opening", 100);
        this._hass.callService("cover", "open_cover", { entity_id: this._config.entity });
      } else if (p === 0) {
        this._setModeKey("night");
        if (curPos !== 0) this._startLocalMovement("closing", 0);
        this._hass.callService("cover", "close_cover", { entity_id: this._config.entity });
      } else {
        const finalPos = Math.max(p, persienne);
        this._setModeKey("manual");
        if (finalPos !== curPos) {
          this._startLocalMovement(Math.max(finalPos, curPos) === finalPos ? "opening" : "closing", finalPos);
        }
        this._hass.callService("cover", "set_cover_position", { entity_id: this._config.entity, position: finalPos });
      }
    };

    win.addEventListener("pointerdown", onStart);
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onEnd);
  }

  _startLocalMovement(dir, targetPos) {
    this._localMoving = dir;
    this._localTarget = targetPos;
    this._settledTarget = targetPos;
    if (this._moveTimer) clearTimeout(this._moveTimer);
    const cover = this._hass?.states?.[this._config.entity];
    const curPos = Number(cover?.attributes?.current_position ?? 0);
    const travel = Number(this._config.travel_time ?? 18);
    const durationMs = Math.max(Math.round((Math.abs(targetPos - curPos) / 100) * travel * 1000), 500);
    this._moveTimer = setTimeout(() => { this._localMoving = null; this._localTarget = null; this._updateView(); }, durationMs);
    this._updateView();
  }

  _applyVisualPosition(openPercent, isDragging, isClosedZero) {
    const persienne = Number(this._config.persienne_position ?? 15);
    const span = Math.max(100 - persienne, 1);
    const closedVisual = isDragging
      ? Math.min(Math.max(100 - openPercent, 0), 100)
      : Math.min(Math.max(((100 - openPercent) / span) * 100, 0), 100);

    const slats = this.shadowRoot.getElementById("slatsBox");
    const handle = this.shadowRoot.getElementById("handleBox");

    slats.classList.toggle("closed", isClosedZero && !isDragging);
    slats.style.opacity = isDragging ? "0.35" : isClosedZero ? "0.90" : "0.85";
    slats.style.transition = "none";
    slats.style.clipPath = `inset(0 0 ${100 - closedVisual}% 0)`;

    handle.style.opacity = isDragging ? "0.5" : "1";
    handle.style.transition = "none";
    handle.style.top = `${closedVisual}%`;
    handle.style.transform = `translate(-50%, -${closedVisual}%)`;
  }

  _animateTo(fromPos, toPos, durationSec, isClosedZeroAtEnd) {
    if (this._rafId) cancelAnimationFrame(this._rafId);
    this._animTarget = toPos;

    if (durationSec === 0 || fromPos === toPos) {
      this._currentAnimPos = toPos;
      this._applyVisualPosition(toPos, false, isClosedZeroAtEnd);
      return;
    }

    const startTime = performance.now();
    const durationMs = durationSec * 1000;

    const step = (now) => {
      if (this._dragging) {
        this._rafId = null;
        this._animTarget = null;
        return;
      }
      const elapsed = Math.max(now - startTime, 0);
      const progress = Math.min(elapsed / durationMs, 1);
      this._currentAnimPos = fromPos + (toPos - fromPos) * progress;
      const done = progress === 1;
      this._applyVisualPosition(this._currentAnimPos, false, done && isClosedZeroAtEnd);

      if (!done) {
        this._rafId = requestAnimationFrame(step);
      } else {
        this._rafId = null;
        this._currentAnimPos = toPos;
        this._localMoving = null;
        this._localTarget = null;
        if (this._moveTimer) clearTimeout(this._moveTimer);
        this._updateView();
      }
    };

    this._rafId = requestAnimationFrame(step);
  }
  _computeLocalNextAuto(locked, modeKey, targetPos) {
    if (locked) return { time: "", dir: "" };
    if (this._config.next_auto_entity && this._hass?.states?.[this._config.next_auto_entity]) {
      const st = this._hass.states[this._config.next_auto_entity];
      const val = String(st.state || "").trim();
      if (!val || val === "unknown" || val === "unavailable" || val === "none") {
        return { time: "", dir: "" };
      }
      const dir = st.attributes?.direction || (targetPos === 0 ? "up" : "down");
      return { time: val.slice(0, 5), dir };
    }
    const sun = this._hass.states["sun.sun"];
    if (!sun) return { time: "", dir: "" };
    const nextSetting = sun.attributes?.next_setting, nextRising = sun.attributes?.next_rising;
    if (!nextSetting || !nextRising) return { time: "", dir: "" };

    const dtSoir = new Date(new Date(nextSetting).getTime() + 15 * 60000);
    const dtLever = new Date(new Date(nextRising).getTime() - 10 * 60000);
    const fmt = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

    if (Math.max(dtSoir.getTime(), dtLever.getTime()) === dtSoir.getTime()) {
      return targetPos !== 100 ? { time: fmt(dtLever), dir: "up" } : { time: "", dir: "" };
    }
    return targetPos !== 0 ? { time: fmt(dtSoir), dir: "down" } : { time: "", dir: "" };
  }

  _updateView() {
    if (!this._hass || !this._config) return;
    const isDemo = this._config.entity === "cover.demo_shutter";
    const cardEl = this.shadowRoot.querySelector("ha-card");
    if (cardEl) cardEl.classList.toggle("demo", isDemo);

    const cover = (!isDemo && this._hass.states[this._config.entity]) || {
      state: "open",
      attributes: { current_position: 45, friendly_name: this._t("demo_name"), icon: "mdi:sofa" },
    };

    const locked = this._isCoverLocked();
    this._isLocked = locked;
    const coverState = cover.state;
    const realPos = Number(cover.attributes.current_position ?? (coverState === "open" ? 100 : 0));

    if (this._currentAnimPos === undefined) {
      this._currentAnimPos = realPos;
    }

    if (this._settledTarget === undefined) {
      this._settledTarget = realPos;
      this._lastRealPos = realPos;
    } else if (realPos !== this._lastRealPos) {
      this._lastRealPos = realPos;
      if (!this._localMoving && this._localTarget === null) {
        const startVis = Math.round(this._currentAnimPos ?? this._settledTarget);
        this._settledTarget = realPos;
        const newPhysicalMode = realPos === 0 ? "night" : realPos === 100 ? "day" : "manual";
        this._setModeKey(newPhysicalMode);
        if (Math.abs(realPos - startVis) !== 0) {
          this._syncingText = Math.max(realPos, startVis) === realPos ? "opening" : "closing";
          if (this._syncTimer) clearTimeout(this._syncTimer);
          this._syncTimer = setTimeout(() => {
            this._syncingText = null;
            this._updateView();
          }, 1200);
          this._animateTo(startVis, realPos, 1.2, realPos === 0);
        }
      }
    }

    if (this._localMoving && this._localTarget !== null && realPos === this._localTarget) {
      this._localMoving = null;
      this._localTarget = null;
      if (this._moveTimer) clearTimeout(this._moveTimer);
    }

    const mvt = coverState === "opening" || coverState === "closing" ? coverState : (this._localMoving || "arret");
    const moving = (mvt === "opening" || mvt === "closing") && !locked;
    const inferredTarget = this._settledTarget;

    const targetPos = locked ? realPos : Number(this._localTarget !== null ? this._localTarget : inferredTarget);
    const persienne = Number(this._config.persienne_position ?? 15);
    const travel = Number(this._config.travel_time ?? 18);

    this.shadowRoot.getElementById("winBox").style.backgroundPosition = `0 ${100 - persienne}%`;
    const mainIconEl = this.shadowRoot.getElementById("mainIcon");
    const iconName = this._config.icon || cover.attributes.icon || "mdi:window-shutter";
    mainIconEl.icon = iconName;
    mainIconEl.setAttribute("icon", iconName);
    this.shadowRoot.getElementById("nameTxt").textContent = this._config.name || cover.attributes.friendly_name || this._config.entity;

    const stateEl = this.shadowRoot.getElementById("stateTxt");
    const textMvt = moving ? mvt : this._syncingText;
    if (textMvt) {
      stateEl.textContent = textMvt === "opening" ? this._t("opening") : this._t("closing");
      stateEl.style.color = textMvt === "opening" ? "var(--success-color, #4cd964)" : "var(--warning-color, #ff9500)";
    } else {
      stateEl.style.color = "var(--primary-text-color)";
      if (targetPos === 100) stateEl.textContent = this._t("open");
      else if (targetPos === 0) stateEl.textContent = this._t("closed");
      else if (Math.max(targetPos, persienne + 3) === persienne + 3) stateEl.textContent = this._t("persienne");
      else stateEl.textContent = `${targetPos} %`;
    }

    const actionIcon = this.shadowRoot.getElementById("actionIcon");
    const actionBtn = this.shadowRoot.getElementById("actionBtn");
    if (moving) {
      actionIcon.icon = "mdi:stop";
      actionIcon.setAttribute("icon", "mdi:stop");
      actionBtn.style.color = "var(--error-color, #ff453a)";
    } else if (locked) {
      actionIcon.icon = "mdi:lock";
      actionIcon.setAttribute("icon", "mdi:lock");
      actionBtn.style.color = "var(--warning-color, #ff9500)";
    } else {
      actionIcon.icon = "mdi:lock-open-variant";
      actionIcon.setAttribute("icon", "mdi:lock-open-variant");
      actionBtn.style.color = "var(--secondary-text-color)";
    }

    this.shadowRoot.getElementById("handleBox").style.backgroundColor = locked
      ? "var(--disabled-text-color, rgba(160,160,160,0.45))"
      : "var(--primary-text-color)";
    const modeKey = this._getModeKey(targetPos);
    this.shadowRoot.getElementById("modeTxt").textContent = modeKey ? `${this._t("mode")} : ${this._t(modeKey)}` : "";

    const nextBox = this.shadowRoot.getElementById("nextAutoBox");
    const auto = this._computeLocalNextAuto(locked, modeKey, targetPos);
    nextBox.textContent = "";
    if (auto.time) {
      const ico = document.createElement("ha-icon");
      ico.icon = auto.dir === "up" ? "mdi:arrow-up" : "mdi:arrow-down";
      ico.setAttribute("icon", ico.icon);
      const sp = document.createElement("span");
      sp.textContent = auto.time;
      nextBox.append(ico, sp);
    }

    if (!this._dragging) {
      if (this._justReleased) {
        this._justReleased = false;
        const diff = Math.abs(targetPos - realPos);
        const durSec = diff === 0 ? 0.3 : (diff / 100) * travel;
        this._animateTo(realPos, targetPos, durSec, targetPos === 0);
      } else if (moving && this._animTarget !== targetPos) {
        const startFrom = this._currentAnimPos;
        const diff = Math.abs(targetPos - startFrom);
        const durSec = (diff / 100) * travel;
        this._animateTo(startFrom, targetPos, durSec, targetPos === 0);
      } else if (!moving && !this._syncingText) {
        if (this._rafId) {
          cancelAnimationFrame(this._rafId);
          this._rafId = null;
        }
        this._animTarget = null;
        this._currentAnimPos = targetPos;
        this._applyVisualPosition(targetPos, false, targetPos === 0);
      }
    }
  }
}

if (!customElements.get("smart-shutter-card")) {
  customElements.define("smart-shutter-card", SmartShutterCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "smart-shutter-card", name: "Smart Shutter Card", description: "Animated roller shutter card with tilt preset, lock, and modes.", preview: true });
}
