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
    cfg_next_auto: "Entità prossima automatizzazione (opzionale)",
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
    this._rafId = null;
    this._currentAnimPos = null;
    this._animTarget = null;
    this._settledTarget = null;
    this._lastHapticStep = null;
    this._lastHapticPct = null;
  }

  _haptic(type = "light") {
    const event = new Event("haptic", {
      bubbles: true,
      composed: true,
    });
    event.detail = type;
    this.dispatchEvent(event);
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
    const oldHass = this._hass;
    this._hass = hass;
    if (!this._config || !hass) return;
    this._ensureServerEntities();

    const entityId = this._config.entity;
    const oldState = oldHass?.states?.[entityId];
    const newState = hass.states?.[entityId];

    // 1. Écoute des remontées d'état réelles (Overkiz, Zigbee, Shelly, bouton mural...)
    if (
      oldState &&
      newState &&
      oldState !== newState &&
      oldState.state !== "unavailable" &&
      oldState.state !== "unknown" &&
      newState.state !== "unavailable" &&
      newState.state !== "unknown"
    ) {
      const oldPos = oldState.attributes?.current_position;
      const newPos = newState.attributes?.current_position;
      const stateChanged = oldState.state !== newState.state;
      const posChanged = oldPos !== newPos && newPos !== undefined;

      if (stateChanged || posChanged) {
        const isPhysicalAction =
          newState.context?.user_id === null &&
          newState.context?.parent_id === null;

        const displayedPos = Math.round(
          this._settledTarget ??
          this._currentAnimPos ??
          oldPos ??
          (oldState.state === "closed" ? 0 : 100)
        );

        // A. Le moteur signale explicitement qu'il démarre un mouvement physique : durée normale
        if (isPhysicalAction && newState.state === "opening") {
          this._settledTarget = null;
          this._setModeKey("manual");
          if (displayedPos < 100) {
            this._startLocalMovement("opening", 100);
          }
        } else if (isPhysicalAction && newState.state === "closing") {
          this._settledTarget = null;
          this._setModeKey("manual");
          if (displayedPos > 0) {
            this._startLocalMovement("closing", 0);
          }
        } 
        // B. Le moteur remonte une nouvelle position ou la position réelle après un Stop
        else if (newState.state !== "opening" && newState.state !== "closing") {
          const realPos = newPos !== undefined
            ? Number(newPos)
            : (newState.state === "closed" ? 0 : 100);

          this._settledTarget = null;

          if (realPos === 0 || newState.state === "closed") {
            this._setModeKey("night");
          } else if (realPos === 100) {
            this._setModeKey("day");
          } else if (isPhysicalAction) {
            this._setModeKey("manual");
          }

          // Si la position réelle diffère de la position théorique affichée, rattrapage doux en 800 ms
          if (displayedPos !== realPos) {
            const dir = realPos > displayedPos ? "opening" : "closing";
            this._startLocalMovement(dir, realPos, 800);
          } else {
            this._localMoving = null;
            this._localTarget = null;
            if (this._moveTimer) clearTimeout(this._moveTimer);
            if (this._rafId) {
              cancelAnimationFrame(this._rafId);
              this._rafId = null;
            }
            this._currentAnimPos = realPos;
          }
        }
      }
    }

    // 2. Écoute des commandes lancées depuis Home Assistant (interface ou automatisations)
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

        const cover = this._hass?.states?.[this._config.entity];
        const cur = Math.round(
          this._settledTarget ??
          this._currentAnimPos ??
          cover?.attributes?.current_position ??
          (cover?.state === "closed" ? 0 : 100)
        );

        if (d.service === "open_cover") {
          this._settledTarget = null;
          this._setModeKey("day");
          if (cur < 100) {
            this._startLocalMovement("opening", 100);
          }
        } else if (d.service === "close_cover") {
          this._settledTarget = null;
          this._setModeKey("night");
          if (cur > 0) {
            this._startLocalMovement("closing", 0);
          }
        } else if (d.service === "set_cover_position" && sd.position !== undefined) {
          this._settledTarget = null;
          const pos = Number(sd.position);
          this._setModeKey(pos === 0 ? "night" : pos === 100 ? "day" : "manual");
          if (pos !== cur) {
            this._startLocalMovement(pos > cur ? "opening" : "closing", pos);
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
      .slats {
        position: absolute; inset: 0;
        background-image: repeating-linear-gradient(to bottom, var(--primary-text-color) 0px, var(--primary-text-color) 6px, transparent 6px, transparent 8px);
        opacity: 0.85; pointer-events: none;
        will-change: transform;
      }
      .slats.closed {
        background-image: repeating-linear-gradient(to bottom, var(--primary-text-color) 0px, var(--primary-text-color) 6px, transparent 6px, transparent 7px);
        opacity: 0.90;
      }
      .handle { position: absolute; left: 50%; transform: translateX(-50%); width: 44px; height: 5px; border-radius: 99px; background-color: var(--primary-text-color); box-shadow: 0 2px 5px rgba(0, 0, 0, 0.35); pointer-events: none; }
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
      if (this._isCoverLocked()) return;

      const cover = this._hass?.states?.[this._config.entity];
      const curPos = Math.round(
        this._currentAnimPos ??
        cover?.attributes?.current_position ??
        (cover?.state === "closed" ? 0 : 100)
      );

      this._haptic("medium");

      if (curPos === 0) {
        this._setModeKey("day");
        this._startLocalMovement("opening", 100);
        if (this._config.entity !== "cover.demo_shutter") {
          this._hass.callService("cover", "open_cover", { entity_id: this._config.entity });
        }
      } else {
        this._setModeKey("night");
        this._startLocalMovement("closing", 0);
        if (this._config.entity !== "cover.demo_shutter") {
          this._hass.callService("cover", "close_cover", { entity_id: this._config.entity });
        }
      }
    });

    actionBtn.addEventListener("click", () => {
      this._haptic("medium");
      const cover = this._hass?.states?.[this._config.entity];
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
        if (this._config.entity !== "cover.demo_shutter") {
          this._hass.callService("cover", "stop_cover", { entity_id: this._config.entity });
        }
        this._updateView();
      } else {
        this._toggleCoverLock();
      }
    });

    const updateDragFromEvent = (e) => {
      const rect = win.getBoundingClientRect();
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      const ratio = Math.min(Math.max((clientY - rect.top) / rect.height, 0), 1);
      let pct = Math.round((1 - ratio) * 100);

      const persiennePos = Number(this._config.persienne_position ?? 15);
      if (Math.abs(pct - persiennePos) <= 2) {
        pct = persiennePos;
      }

      const step = Math.floor(pct / 5);
      const isPersienne = pct === persiennePos;
      const isEnd = pct === 0 || pct === 100;

      if (isPersienne && this._lastHapticPct !== pct) {
        this._haptic("medium");
        this._lastHapticStep = step;
        this._lastHapticPct = pct;
      } else if (isEnd && this._lastHapticPct !== pct) {
        this._haptic("light");
        this._lastHapticStep = step;
        this._lastHapticPct = pct;
      } else if (!isPersienne && !isEnd && step !== this._lastHapticStep) {
        this._haptic("selection");
        this._lastHapticStep = step;
        this._lastHapticPct = pct;
      }

      this._dragPercent = pct;
      this._updateView();
    };

    const onStart = (e) => {
      if (this._isCoverLocked()) return;
      this._dragging = true;
      this._lastHapticStep = null;
      this._lastHapticPct = null;
      updateDragFromEvent(e);
    };

    const onMove = (e) => {
      if (!this._dragging) return;
      if (e.cancelable) e.preventDefault();
      updateDragFromEvent(e);
    };

    const onEnd = () => {
      if (!this._dragging) return;
      this._dragging = false;

      const cover = this._hass?.states?.[this._config.entity];
      const targetPos = this._dragPercent;
      const curPos = Math.round(
        this._currentAnimPos ??
        cover?.attributes?.current_position ??
        (cover?.state === "closed" ? 0 : 100)
      );

      if (targetPos === curPos) {
        this._updateView();
        return;
      }

      this._haptic("medium");
      this._setModeKey(targetPos === 0 ? "night" : targetPos === 100 ? "day" : "manual");
      this._startLocalMovement(targetPos > curPos ? "opening" : "closing", targetPos);

      if (this._config.entity !== "cover.demo_shutter") {
        if (targetPos === 100) {
          this._hass.callService("cover", "open_cover", { entity_id: this._config.entity });
        } else if (targetPos === 0) {
          this._hass.callService("cover", "close_cover", { entity_id: this._config.entity });
        } else {
          this._hass.callService("cover", "set_cover_position", {
            entity_id: this._config.entity,
            position: targetPos,
          });
        }
      }
    };

    win.addEventListener("mousedown", onStart);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onEnd);

    win.addEventListener("touchstart", onStart, { passive: true });
    win.addEventListener("touchmove", onMove, { passive: false });
    win.addEventListener("touchend", onEnd);
  }
  _startLocalMovement(direction, targetPos, customDurationMs = null) {
    this._localMoving = direction;
    this._localTarget = targetPos;
    this._settledTarget = null;

    if (this._moveTimer) clearTimeout(this._moveTimer);
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }

    const startPos = this._currentAnimPos ?? (direction === "opening" ? 0 : 100);
    const distance = Math.abs(targetPos - startPos);
    const fullTimeMs = (this._config.travel_time || 18) * 1000;
    const durationMs = customDurationMs !== null
      ? customDurationMs
      : Math.max(400, (distance / 100) * fullTimeMs);
    const startTime = performance.now();

    const step = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / durationMs, 1);
      const easedProgress = customDurationMs !== null
        ? 1 - Math.pow(1 - progress, 2)
        : progress;

      this._currentAnimPos = startPos + (targetPos - startPos) * easedProgress;
      this._updateView();

      if (progress < 1 && this._localMoving) {
        this._rafId = requestAnimationFrame(step);
      } else {
        this._rafId = null;
        this._localMoving = null;
        this._localTarget = null;
        this._settledTarget = targetPos;
        if (targetPos === 0) this._setModeKey("night");
        else if (targetPos === 100) this._setModeKey("day");
        this._updateView();
      }
    };

    this._rafId = requestAnimationFrame(step);
  }

  _updateView() {
    if (!this.shadowRoot || !this._config) return;

    const card = this.shadowRoot.querySelector("ha-card");
    const iconBtn = this.shadowRoot.getElementById("iconBtn");
    const mainIcon = this.shadowRoot.getElementById("mainIcon");
    const nameTxt = this.shadowRoot.getElementById("nameTxt");
    const stateTxt = this.shadowRoot.getElementById("stateTxt");
    const actionIcon = this.shadowRoot.getElementById("actionIcon");
    const winBox = this.shadowRoot.getElementById("winBox");
    const slatsBox = this.shadowRoot.getElementById("slatsBox");
    const handleBox = this.shadowRoot.getElementById("handleBox");
    const modeTxt = this.shadowRoot.getElementById("modeTxt");
    const nextAutoBox = this.shadowRoot.getElementById("nextAutoBox");

    const isDemo = this._config.entity === "cover.demo_shutter";
    if (card) card.classList.toggle("demo", isDemo);

    // Positionnement du trait pointillé Persienne
    const persiennePos = Number(this._config.persienne_position ?? 15);
    if (winBox) {
      winBox.style.backgroundPosition = `0 ${100 - persiennePos}%`;
    }

    const cover = this._hass?.states?.[this._config.entity];
    const locked = this._isCoverLocked();
    const coverState = cover?.state || "open";
    const mvt = coverState === "opening" || coverState === "closing" ? coverState : this._localMoving;

    // Aspect grisé et curseur par défaut lorsque le volet est verrouillé
    if (winBox) {
      winBox.style.cursor = locked ? "default" : "ns-resize";
    }
    if (iconBtn) {
      iconBtn.style.cursor = locked ? "default" : "pointer";
      iconBtn.style.opacity = locked ? "0.45" : "1";
    }
    if (handleBox) {
      handleBox.style.backgroundColor = locked
        ? "var(--disabled-text-color, var(--secondary-text-color))"
        : "var(--primary-text-color)";
      handleBox.style.opacity = locked ? "0.45" : "1";
    }

    let exactPos = 100;
    if (this._dragging) {
      exactPos = this._dragPercent;
    } else if (this._localMoving && this._currentAnimPos !== null) {
      exactPos = this._currentAnimPos;
    } else if (this._settledTarget !== null) {
      exactPos = this._settledTarget;
      this._currentAnimPos = exactPos;
    } else if (cover?.attributes?.current_position !== undefined) {
      exactPos = Number(cover.attributes.current_position);
      this._currentAnimPos = exactPos;
    } else if (coverState === "closed") {
      exactPos = 0;
      this._currentAnimPos = 0;
    } else {
      exactPos = 100;
      this._currentAnimPos = 100;
    }

    const pos = Math.round(exactPos);

    nameTxt.textContent = this._config.name || cover?.attributes?.friendly_name || this._t("default_name");
    mainIcon.setAttribute("icon", this._config.icon || "mdi:window-shutter");

    // Texte d'état : Ouverture en vert, Fermeture en orange
    if (mvt === "opening") {
      stateTxt.textContent = `${this._t("opening")} (${pos}%)`;
      stateTxt.style.color = "var(--success-color, #4caf50)";
    } else if (mvt === "closing") {
      stateTxt.textContent = `${this._t("closing")} (${pos}%)`;
      stateTxt.style.color = "var(--warning-color, #ff9800)";
    } else {
      stateTxt.style.color = "var(--primary-text-color)";
      if (pos === 0) {
        stateTxt.textContent = this._t("closed");
      } else if (pos <= persiennePos) {
        stateTxt.textContent = `${this._t("persienne")} (${pos}%)`;
      } else if (pos === 100) {
        stateTxt.textContent = this._t("open");
      } else {
        stateTxt.textContent = `${pos}%`;
      }
    }

    // Icône Stop (rouge) / Cadenas verrouillé (orange) / Cadenas déverrouillé
    if (mvt === "opening" || mvt === "closing") {
      actionIcon.setAttribute("icon", "mdi:stop");
      actionIcon.style.color = "var(--error-color, #f44336)";
    } else if (locked) {
      actionIcon.setAttribute("icon", "mdi:lock");
      actionIcon.style.color = "var(--warning-color, #ff9800)";
    } else {
      actionIcon.setAttribute("icon", "mdi:lock-open");
      actionIcon.style.color = "var(--secondary-text-color)";
    }

    const closedPct = 100 - exactPos;
    slatsBox.style.transform = `translate3d(0, ${-exactPos}%, 0)`;
    slatsBox.classList.toggle("closed", pos === 0);

    const handleTop = Math.min(Math.max(closedPct, 4), 100);
    handleBox.style.top = `calc(${handleTop}% - 3px)`;

    const modeKey = this._getModeKey(pos);
    modeTxt.textContent = `${this._t("mode")}: ${this._t(modeKey)}`;

    // Prochaine automatisation avec flèche (masqué si verrouillé, absent ou invalide)
    nextAutoBox.textContent = "";
    const nextEntId = this._config.next_auto_entity;
    const nextSt = nextEntId ? this._hass?.states?.[nextEntId] : null;
    const rawVal = nextSt?.state ? String(nextSt.state).trim() : "";

    if (
      !locked &&
      nextSt &&
      rawVal &&
      rawVal !== "unavailable" &&
      rawVal !== "unknown" &&
      rawVal.toLowerCase() !== "none" &&
      rawVal !== "-"
    ) {
      const attrs = nextSt.attributes || {};
      const dirHint = `${rawVal} ${attrs.action || ""} ${attrs.direction || ""} ${attrs.friendly_name || ""}`.toLowerCase();

      let arrowIcon = attrs.icon || "mdi:clock-outline";
      if (dirHint.includes("open") || dirHint.includes("ouvr") || dirHint.includes("up") || dirHint.includes("mont") || dirHint.includes("day") || dirHint.includes("jour") || dirHint.includes("↑")) {
        arrowIcon = "mdi:arrow-up";
      } else if (dirHint.includes("clos") || dirHint.includes("ferm") || dirHint.includes("down") || dirHint.includes("desc") || dirHint.includes("night") || dirHint.includes("nuit") || dirHint.includes("↓")) {
        arrowIcon = "mdi:arrow-down";
      }

      const ic = document.createElement("ha-icon");
      ic.setAttribute("icon", arrowIcon);
      const sp = document.createElement("span");
      sp.textContent = rawVal;
      nextAutoBox.append(ic, sp);
    }
  }
}

customElements.define("smart-shutter-card", SmartShutterCard);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "smart-shutter-card",
  name: "Smart Shutter Card",
  description: "Interactive roller shutter card with local movement tracking, lock, and haptic feedback.",
});
