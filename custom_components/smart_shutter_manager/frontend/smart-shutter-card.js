class SmartShutterCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._dragging = false;
    this._dragPercent = 0;
  }

  getGridOptions() {
    return {
      columns: 6,
      min_columns: 4,
      rows: 2,
      min_rows: 2,
    };
  }

  static getConfigForm() {
    return {
      schema: [
        { name: "entity", required: true, selector: { entity: { domain: "cover" } } },
        { name: "name", selector: { text: {} } },
        { name: "icon", selector: { icon: {} } },
        {
          name: "persienne_position",
          default: 15,
          selector: { number: { min: 1, max: 50, step: 1, unit_of_measurement: "%", mode: "slider" } },
        },
        {
          name: "travel_time",
          default: 18,
          selector: { number: { min: 5, max: 120, step: 1, unit_of_measurement: "s", mode: "box" } },
        },
      ],
    };
  }

  static getStubConfig() {
    return {
      entity: "",
      name: "Volet",
      icon: "mdi:window-shutter",
      persienne_position: 15,
      travel_time: 18,
    };
  }

  setConfig(config) {
    if (!config.entity) throw new Error("Veuillez sélectionner une entité volet (cover).");
    this._config = {
      persienne_position: 15,
      travel_time: 18,
      icon: "mdi:window-shutter",
      ...config,
    };
    this._synced = false;
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._config || !hass) return;

    if (!this._synced) {
      this._synced = true;
      hass.callService("smart_shutter_manager", "update_settings", {
        entity_id: this._config.entity,
        persienne_position: Number(this._config.persienne_position ?? 15),
        travel_time: Number(this._config.travel_time ?? 18),
      }).catch(() => {});
    }
    this._updateView();
  }

  _getRelatedEntities() {
    const coverId = this._config.entity;
    const base = coverId.replace("cover.", "").replace(/^volet_/, "");
    const states = this._hass.states;
    const registry = this._hass.entities || {};
    const cover = states[coverId];

    let sensor = null;
    let lockEntity = null;
    let modeEntity = null;

    for (const st of Object.values(states)) {
      if (st.entity_id.startsWith("sensor.") && st.attributes?.cover_entity === coverId) {
        sensor = st;
        break;
      }
    }

    if (sensor && registry[sensor.entity_id]?.device_id) {
      const devId = registry[sensor.entity_id].device_id;
      for (const [entId, meta] of Object.entries(registry)) {
        if (meta.device_id === devId) {
          if (entId.startsWith("switch.")) lockEntity = states[entId];
          if (entId.startsWith("select.")) modeEntity = states[entId];
        }
      }
    }

    if (!lockEntity || !modeEntity) {
      for (const [entId, meta] of Object.entries(registry)) {
        if (meta.platform === "smart_shutter_manager" && entId.includes(base)) {
          const st = states[entId];
          if (!st) continue;
          if (!sensor && entId.startsWith("sensor.")) sensor = st;
          if (!lockEntity && entId.startsWith("switch.")) lockEntity = st;
          if (!modeEntity && entId.startsWith("select.")) modeEntity = st;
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
      :host {
        display: block;
        height: 100%;
      }
      ha-card {
        position: relative;
        height: 100%;
        min-height: 0;
        box-sizing: border-box;
        border-width: var(--ha-card-border-width, 1px);
        border-style: solid;
        border-color: var(--ha-card-border-color, transparent);
        border-radius: var(--ha-card-border-radius, 12px);
        box-shadow: var(--ha-card-box-shadow, none);
        background: var(--ha-card-background, var(--card-background-color, rgba(0, 0, 0, 0.20)));
        overflow: hidden;
        user-select: none;
        -webkit-user-select: none;
      }
      .header {
        position: absolute;
        top: 2px;
        left: 8px;
        right: 6px;
        height: 34px;
        display: flex;
        align-items: center;
        z-index: 6;
      }
      .icon-btn {
        width: 32px;
        height: 32px;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        color: var(--paper-item-icon-color, var(--primary-text-color));
        --mdc-icon-size: 20px;
      }
      .titles {
        flex: 1;
        padding: 0 6px;
        overflow: hidden;
        pointer-events: none;
      }
      .name {
        font-size: 12px;
        font-weight: 700;
        line-height: 1.15;
        color: var(--primary-text-color);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .state {
        font-size: 9.5px;
        font-weight: 600;
        line-height: 1.15;
        margin-top: 2px;
        color: var(--primary-text-color);
        white-space: nowrap;
      }
      .action-btn {
        width: 32px;
        height: 32px;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        --mdc-icon-size: 16px;
        color: var(--secondary-text-color);
      }
      .window {
        position: absolute;
        inset: 38px 10px 24px 10px;
        border-radius: 10px;
        background-color: var(--secondary-background-color, rgba(0, 0, 0, 0.35));
        background-image: repeating-linear-gradient(
          to right,
          transparent 0px,
          transparent 6px,
          color-mix(in srgb, var(--secondary-text-color) 28%, transparent) 6px,
          color-mix(in srgb, var(--secondary-text-color) 28%, transparent) 18px
        );
        background-size: 100% 1px;
        background-repeat: no-repeat;
        overflow: hidden;
        touch-action: none;
        cursor: ns-resize;
      }
      .slats {
        position: absolute;
        inset: 0;
        background-image: repeating-linear-gradient(
          to bottom,
          var(--primary-text-color) 0px,
          var(--primary-text-color) 6px,
          transparent 6px,
          transparent 8px
        );
        opacity: 0.85;
        pointer-events: none;
      }
      .slats.closed {
        background-image: repeating-linear-gradient(
          to bottom,
          var(--primary-text-color) 0px,
          var(--primary-text-color) 6px,
          transparent 6px,
          transparent 7px
        );
        opacity: 0.90;
      }
      .handle {
        position: absolute;
        left: 50%;
        width: 44px;
        height: 5px;
        border-radius: 99px;
        background-color: var(--primary-text-color);
        box-shadow: 0 2px 5px rgba(0, 0, 0, 0.35);
        pointer-events: none;
      }
      .footer {
        position: absolute;
        bottom: 5px;
        left: 12px;
        right: 12px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: 10.5px;
        font-style: italic;
        font-weight: 500;
        color: var(--secondary-text-color);
        opacity: 0.65;
        pointer-events: none;
      }
      .next-auto {
        display: inline-flex;
        align-items: center;
        gap: 2px;
      }
      .next-auto ha-icon {
        --mdc-icon-size: 13px;
        width: 13px;
        height: 13px;
      }
    `;

    const card = document.createElement("ha-card");
    const header = document.createElement("div");
    header.className = "header";

    const iconBtn = document.createElement("div");
    iconBtn.className = "icon-btn";
    iconBtn.id = "iconBtn";
    const mainIcon = document.createElement("ha-icon");
    mainIcon.id = "mainIcon";
    iconBtn.appendChild(mainIcon);

    const titles = document.createElement("div");
    titles.className = "titles";
    const nameTxt = document.createElement("div");
    nameTxt.className = "name";
    nameTxt.id = "nameTxt";
    const stateTxt = document.createElement("div");
    stateTxt.className = "state";
    stateTxt.id = "stateTxt";
    titles.append(nameTxt, stateTxt);

    const actionBtn = document.createElement("div");
    actionBtn.className = "action-btn";
    actionBtn.id = "actionBtn";
    const actionIcon = document.createElement("ha-icon");
    actionIcon.id = "actionIcon";
    actionBtn.appendChild(actionIcon);

    header.append(iconBtn, titles, actionBtn);

    const winBox = document.createElement("div");
    winBox.className = "window";
    winBox.id = "winBox";
    const slatsBox = document.createElement("div");
    slatsBox.className = "slats";
    slatsBox.id = "slatsBox";
    const handleBox = document.createElement("div");
    handleBox.className = "handle";
    handleBox.id = "handleBox";
    winBox.append(slatsBox, handleBox);

    const footer = document.createElement("div");
    footer.className = "footer";
    const modeTxt = document.createElement("span");
    modeTxt.id = "modeTxt";
    const nextAutoBox = document.createElement("span");
    nextAutoBox.className = "next-auto";
    nextAutoBox.id = "nextAutoBox";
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
      this._hass.callService("cover", "close_cover", { entity_id: this._config.entity });
    });

    actionBtn.addEventListener("click", () => {
      const { sensor, lockEntity } = this._getRelatedEntities();
      const mvt = sensor ? sensor.state : "arret";
      if (mvt === "opening" || mvt === "closing") {
        this._hass.callService("cover", "stop_cover", { entity_id: this._config.entity });
      } else if (lockEntity) {
        this._hass.callService("switch", "toggle", { entity_id: lockEntity.entity_id });
      } else {
        this._hass.callService("smart_shutter_manager", "stop_or_lock", { entity_id: this._config.entity });
      }
    });

    const updateDragFromEvent = (e) => {
      const rect = win.getBoundingClientRect();
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      const ratio = Math.min(Math.max((clientY - rect.top) / rect.height, 0), 1);
      const persienne = Number(this._config.persienne_position ?? 15);
      let rawPercent = Math.round((1 - ratio) * 100);
      if (rawPercent > 2) {
        rawPercent = Math.max(rawPercent, persienne);
      }
      this._dragPercent = rawPercent;
      this._applyVisualPosition(this._dragPercent, true, false);
    };

    const onStart = (e) => {
      if (this._isLocked) return;
      this._dragging = true;
      updateDragFromEvent(e);
    };

    const onMove = (e) => {
      if (!this._dragging) return;
      e.preventDefault();
      updateDragFromEvent(e);
    };

    const onEnd = () => {
      if (!this._dragging) return;
      this._dragging = false;
      const p = this._dragPercent;
      const persienne = Number(this._config.persienne_position ?? 15);
      if (p >= 98) {
        this._hass.callService("cover", "open_cover", { entity_id: this._config.entity });
      } else if (p <= 2) {
        this._hass.callService("cover", "close_cover", { entity_id: this._config.entity });
      } else {
        const finalPos = Math.max(p, persienne);
        this._hass.callService("cover", "set_cover_position", {
          entity_id: this._config.entity,
          position: finalPos,
        });
      }
    };

    win.addEventListener("pointerdown", onStart);
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onEnd);
  }

  _applyVisualPosition(openPercent, isDragging, isClosedZero) {
    const persienne = Number(this._config.persienne_position ?? 15);
    const span = Math.max(100 - persienne, 1);
    const closedVisual = Math.min(Math.max(((100 - openPercent) / span) * 100, 0), 100);

    const slats = this.shadowRoot.getElementById("slatsBox");
    const handle = this.shadowRoot.getElementById("handleBox");
    const travel = Number(this._config.travel_time ?? 18);

    slats.classList.toggle("closed", isClosedZero && !isDragging);
    slats.style.opacity = isDragging ? "0.35" : isClosedZero ? "0.90" : "0.85";
    slats.style.transition = isDragging ? "none" : `clip-path ${Math.max(travel * 0.25, 0.4)}s ease-out`;
    slats.style.clipPath = `inset(0 0 ${100 - closedVisual}% 0)`;

    handle.style.opacity = isDragging ? "0.5" : "1";
    handle.style.transition = isDragging ? "none" : `top ${Math.max(travel * 0.25, 0.4)}s ease-out, transform ${Math.max(travel * 0.25, 0.4)}s ease-out`;
    handle.style.top = `${closedVisual}%`;
    handle.style.transform = `translate(-50%, -${closedVisual}%)`;
  }

  _updateView() {
    if (!this._hass || !this._config) return;
    const { cover, sensor, lockEntity, modeEntity } = this._getRelatedEntities();
    if (!cover) return;

    const locked = lockEntity ? lockEntity.state === "on" : Boolean(sensor?.attributes?.locked);
    this._isLocked = locked;

    const mvt = sensor ? sensor.state : "arret";
    const moving = (mvt === "opening" || mvt === "closing") && !locked;
    const realPos = Number(cover.attributes.current_position ?? 0);
    const targetPos = locked ? realPos : Number(sensor?.attributes?.target_position ?? realPos);
    const persienne = Number(this._config.persienne_position ?? 15);

    const win = this.shadowRoot.getElementById("winBox");
    win.style.backgroundPosition = `0 ${100 - persienne}%`;

    const mainIconEl = this.shadowRoot.getElementById("mainIcon");
    const iconName = this._config.icon || cover.attributes.icon || "mdi:window-shutter";
    mainIconEl.icon = iconName;
    mainIconEl.setAttribute("icon", iconName);

    this.shadowRoot.getElementById("nameTxt").textContent = this._config.name || cover.attributes.friendly_name || this._config.entity;

    const stateEl = this.shadowRoot.getElementById("stateTxt");
    if (moving) {
      stateEl.textContent = mvt === "opening" ? "Ouverture..." : "Fermeture...";
      stateEl.style.color = mvt === "opening" ? "var(--success-color, #4cd964)" : "var(--warning-color, #ff9500)";
    } else {
      stateEl.style.color = "var(--primary-text-color)";
      if (targetPos === 100) stateEl.textContent = "Ouvert";
      else if (targetPos === 0) stateEl.textContent = "Fermé";
      else if (Math.max(targetPos, persienne + 1) === persienne + 1) stateEl.textContent = "Persienne";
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

    const handle = this.shadowRoot.getElementById("handleBox");
    handle.style.backgroundColor = locked ? "var(--disabled-text-color, rgba(160,160,160,0.45))" : "var(--primary-text-color)";

    const modeVal = modeEntity ? modeEntity.state : (sensor?.attributes?.mode || "");
    this.shadowRoot.getElementById("modeTxt").textContent = modeVal ? `Mode : ${modeVal}` : "";

    const nextBox = this.shadowRoot.getElementById("nextAutoBox");
    const nextTime = sensor?.attributes?.next_automation_time || "";
    const nextDir = sensor?.attributes?.next_automation_direction || "";
    nextBox.textContent = "";
    if (nextTime) {
      const ico = document.createElement("ha-icon");
      ico.icon = nextDir === "up" ? "mdi:arrow-up" : "mdi:arrow-down";
      ico.setAttribute("icon", ico.icon);
      const sp = document.createElement("span");
      sp.textContent = nextTime;
      nextBox.append(ico, sp);
    }

    if (!this._dragging) {
      this._applyVisualPosition(targetPos, false, targetPos === 0 && !moving);
    }
  }
}
if (!customElements.get("smart-shutter-card")) {
  customElements.define("smart-shutter-card", SmartShutterCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: "smart-shutter-card",
    name: "Smart Shutter Card",
    description: "Carte volet animée avec cran persienne, verrouillage et modes.",
    preview: true,
  });
}

