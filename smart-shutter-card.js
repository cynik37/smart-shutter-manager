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

  getGridOptions() {
    return { columns: 6, min_columns: 4, rows: 3, min_rows: 3 };
  }

  static getConfigForm() {
    return {
      schema: [
        { name: "entity", required: true, selector: { entity: { domain: "cover" } } },
        { name: "name", selector: { text: {} } },
        { name: "icon", selector: { icon: {} } },
        { name: "persienne_position", default: 15, selector: { number: { min: 1, max: 50, step: 1, unit_of_measurement: "%", mode: "slider" } } },
        { name: "travel_time", default: 18, selector: { number: { min: 5, max: 120, step: 1, unit_of_measurement: "s", mode: "box" } } },
      ],
    };
  }

  static getStubConfig(hass) {
    const covers = hass ? Object.keys(hass.states).filter((id) => id.startsWith("cover.")) : [];
    return {
      entity: covers[0] || "cover.demo_shutter",
      name: "Salon",
      icon: "mdi:sofa",
      persienne_position: 15,
      travel_time: 18,
    };
  }


  setConfig(config) {
    if (!config.entity) throw new Error("Veuillez sélectionner une entité volet (cover).");
    this._config = { persienne_position: 15, travel_time: 18, icon: "mdi:window-shutter", ...config };
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._config || !hass) return;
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
          this._setLocalMode("Jour");
          this._startLocalMovement("opening", 100);
        } else if (d.service === "close_cover") {
          this._setLocalMode("Nuit");
          this._startLocalMovement("closing", 0);
        } else if (d.service === "set_cover_position" && sd.position !== undefined) {
          const pos = Number(sd.position);
          const cur = Number(this._hass.states[this._config.entity]?.attributes?.current_position ?? 0);
          this._setLocalMode(pos === 0 ? "Nuit" : pos === 100 ? "Jour" : "Manuel");
          if (pos !== cur) {
            this._startLocalMovement(Math.max(pos, cur) === pos ? "opening" : "closing", pos);
          }
        }
      }, "call_service").catch(() => {});
    }
    this._updateView();
  }


  _storageKey(suffix) { return `ssm_${this._config.entity}_${suffix}`; }
  _getLocalLocked() { return localStorage.getItem(this._storageKey("locked")) === "true"; }
  _setLocalLocked(val) { localStorage.setItem(this._storageKey("locked"), val ? "true" : "false"); }
  _getLocalMode(pos) { return localStorage.getItem(this._storageKey("mode")) || (pos === 0 ? "Nuit" : pos === 100 ? "Jour" : "Manuel"); }
  _setLocalMode(mode) { localStorage.setItem(this._storageKey("mode"), mode); }

  _getRelatedEntities() {
    const coverId = this._config.entity;
    const states = this._hass.states;
    const registry = this._hass.entities || {};
    const cover = states[coverId];
    let sensor = null, lockEntity = null, modeEntity = null;

    for (const [entId, meta] of Object.entries(registry)) {
      if (meta.platform === "smart_shutter_manager") {
        const st = states[entId];
        if (st && st.attributes?.cover_entity === coverId) {
          sensor = st;
          const devId = meta.device_id;
          for (const [eId, m] of Object.entries(registry)) {
            if (m.device_id === devId) {
              if (eId.startsWith("switch.")) lockEntity = states[eId];
              if (eId.startsWith("select.")) modeEntity = states[eId];
            }
          }
          break;
        }
      }
    }
    return { cover, sensor, lockEntity, modeEntity };
  }
    _render() {
    const root = this.shadowRoot;
    root.textContent = "";
    const style = document.createElement("style");
    style.textContent = `
      :host { display: block; height: 100%; }
      ha-card {
        position: relative; height: 100%; min-height: 0; box-sizing: border-box;
        border: var(--ha-card-border-width, 1px) solid var(--ha-card-border-color, transparent);
        border-radius: var(--ha-card-border-radius, 12px);
        box-shadow: var(--ha-card-box-shadow, none);
        background: var(--ha-card-background, var(--card-background-color, rgba(0, 0, 0, 0.20)));
        overflow: hidden; user-select: none; -webkit-user-select: none;
      }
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
      this._setLocalMode("Nuit");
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
        this._setLocalMode("Manuel");
        this._hass.callService("cover", "stop_cover", { entity_id: this._config.entity });
        this._updateView();
      } else {
        this._setLocalLocked(!this._getLocalLocked());
        this._updateView();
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
        this._setLocalMode("Jour");
        if (curPos !== 100) this._startLocalMovement("opening", 100);
        this._hass.callService("cover", "open_cover", { entity_id: this._config.entity });
      } else if (p === 0) {
        this._setLocalMode("Nuit");
        if (curPos !== 0) this._startLocalMovement("closing", 0);
        this._hass.callService("cover", "close_cover", { entity_id: this._config.entity });
      } else {
        const finalPos = Math.max(p, persienne);
        this._setLocalMode("Manuel");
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
    const durationMs = Math.max(Math.round((Math.abs(targetPos - curPos) / 100) * travel * 1500) + 1000, 2000);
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
    const startDelayMs = 500;
    const durationMs = durationSec * 1000;

    const step = (now) => {
      if (this._dragging) {
        this._rafId = null;
        this._animTarget = null;
        return;
      }
      const elapsed = Math.max(now - startTime - startDelayMs, 0);
      const progress = Math.min(elapsed / durationMs, 1);
      this._currentAnimPos = fromPos + (toPos - fromPos) * progress;
      const done = progress === 1;
      this._applyVisualPosition(this._currentAnimPos, false, done && isClosedZeroAtEnd);

      if (!done) {
        this._rafId = requestAnimationFrame(step);
      } else {
        this._rafId = null;
        this._currentAnimPos = toPos;
      }
    };


    this._rafId = requestAnimationFrame(step);
  }


  _computeLocalNextAuto(locked, modeVal, targetPos) {
    if (locked) return { time: "", dir: "" };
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
    const cover = this._hass.states[this._config.entity] || {
      state: "open",
      attributes: { current_position: 15, friendly_name: "Salon", icon: "mdi:sofa" },
    };


    const locked = lockEntity ? lockEntity.state === "on" : this._getLocalLocked();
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
      if (!this._localMoving && Math.abs(realPos - this._settledTarget) !== 0) {
        const prevSettled = this._settledTarget;
        this._settledTarget = realPos;
        const newPhysicalMode = realPos === 0 ? "Nuit" : realPos === 100 ? "Jour" : "Manuel";
        this._setLocalMode(newPhysicalMode);
        this._animateTo(prevSettled, realPos, 0.4, realPos === 0);
      }
    }


    if (this._localMoving && this._localTarget !== null && realPos === this._localTarget) {
      this._localMoving = null;
      this._localTarget = null;
      if (this._moveTimer) clearTimeout(this._moveTimer);
    }

    const mvt = coverState === "opening" || coverState === "closing" ? coverState : (this._localMoving || "arret");
    const moving = (mvt === "opening" || mvt === "closing") && !locked;

    let inferredTarget = this._settledTarget;
    if (moving && this._localTarget === null) {
      inferredTarget = mvt === "opening" ? 100 : 0;
      this._settledTarget = inferredTarget;
      this._setLocalMode(mvt === "opening" ? "Jour" : "Nuit");
    }

    const targetPos = locked ? realPos : Number(this._localTarget !== null ? this._localTarget : inferredTarget);
    const persienne = Number(this._config.persienne_position ?? 15);
    const sensorTravel = sensor?.attributes?.travel_time;
    const travel = Number(
      this._config.travel_time && this._config.travel_time !== 18
        ? this._config.travel_time
        : sensorTravel ?? this._config.travel_time ?? 18
    );

    this.shadowRoot.getElementById("winBox").style.backgroundPosition = `0 ${100 - persienne}%`;
    const mainIconEl = this.shadowRoot.getElementById("mainIcon");
    const iconName = this._config.icon || cover.attributes.icon || "mdi:window-shutter";
    mainIconEl.icon = iconName; mainIconEl.setAttribute("icon", iconName);
    this.shadowRoot.getElementById("nameTxt").textContent = this._config.name || cover.attributes.friendly_name || this._config.entity;

    const stateEl = this.shadowRoot.getElementById("stateTxt");
    if (moving) {
      stateEl.textContent = mvt === "opening" ? "Ouverture..." : "Fermeture...";
      stateEl.style.color = mvt === "opening" ? "var(--success-color, #4cd964)" : "var(--warning-color, #ff9500)";
    } else {
      stateEl.style.color = "var(--primary-text-color)";
      if (targetPos === 100) stateEl.textContent = "Ouvert";
      else if (targetPos === 0) stateEl.textContent = "Fermé";
      else if (Math.max(targetPos, persienne + 3) === persienne + 3) stateEl.textContent = "Persienne";
      else stateEl.textContent = `${targetPos} %`;
    }

    const actionIcon = this.shadowRoot.getElementById("actionIcon"), actionBtn = this.shadowRoot.getElementById("actionBtn");
    if (moving) { actionIcon.icon = "mdi:stop"; actionIcon.setAttribute("icon", "mdi:stop"); actionBtn.style.color = "var(--error-color, #ff453a)"; }
    else if (locked) { actionIcon.icon = "mdi:lock"; actionIcon.setAttribute("icon", "mdi:lock"); actionBtn.style.color = "var(--warning-color, #ff9500)"; }
    else { actionIcon.icon = "mdi:lock-open-variant"; actionIcon.setAttribute("icon", "mdi:lock-open-variant"); actionBtn.style.color = "var(--secondary-text-color)"; }

    this.shadowRoot.getElementById("handleBox").style.backgroundColor = locked ? "var(--disabled-text-color, rgba(160,160,160,0.45))" : "var(--primary-text-color)";
    const modeVal = modeEntity ? modeEntity.state : this._getLocalMode(targetPos);
    this.shadowRoot.getElementById("modeTxt").textContent = modeVal ? `Mode : ${modeVal}` : "";

    const nextBox = this.shadowRoot.getElementById("nextAutoBox");
    const auto = this._computeLocalNextAuto(locked, modeVal, targetPos);
    nextBox.textContent = "";
    if (auto.time) {
      const ico = document.createElement("ha-icon"); ico.icon = auto.dir === "up" ? "mdi:arrow-up" : "mdi:arrow-down"; ico.setAttribute("icon", ico.icon);
      const sp = document.createElement("span"); sp.textContent = auto.time; nextBox.append(ico, sp);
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
      } else if (!moving) {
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
  window.customCards.push({ type: "smart-shutter-card", name: "Smart Shutter Card", description: "Carte volet animée avec cran persienne, verrouillage et modes.", preview: true });
}
