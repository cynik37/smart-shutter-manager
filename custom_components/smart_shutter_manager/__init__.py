import asyncio
import logging
from datetime import datetime, timezone
import voluptuous as vol

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, Event, ServiceCall, callback
from homeassistant.const import EVENT_CALL_SERVICE, EVENT_STATE_CHANGED
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.event import async_track_state_change_event

from .const import (
    DOMAIN,
    CONF_COVER_ENTITY,
    CONF_TRAVEL_TIME,
    CONF_PERSIENNE_POS,
    DEFAULT_TRAVEL_TIME,
    DEFAULT_PERSIENNE_POS,
    MODES,
    PLATFORMS,
)

_LOGGER = logging.getLogger(__name__)


class ShutterController:
    """Gère toute la logique d'un volet (verrou, modes, cran persienne, sync physique)."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self.hass = hass
        self.entry = entry
        self.cover_entity: str = entry.data[CONF_COVER_ENTITY]
        self.travel_time: float = float(entry.data.get(CONF_TRAVEL_TIME, DEFAULT_TRAVEL_TIME))
        self.persienne_pos: int = int(entry.data.get(CONF_PERSIENNE_POS, DEFAULT_PERSIENNE_POS))
        self.factor: float = self.travel_time / 100.0

        self.locked: bool = False
        self.mode: str = "Jour"
        self.movement: str = "arret"
        self.target_position: int = 100
        self.last_stop_time: float = 0.0

        self._listeners = []
        self._movement_task: asyncio.Task | None = None
        self._unsub_call = None
        self._unsub_state = None

    def register_listener(self, cb) -> None:
        self._listeners.append(cb)

    def notify_listeners(self) -> None:
        for cb in self._listeners:
            cb()

    async def async_setup(self) -> None:
        state = self.hass.states.get(self.cover_entity)
        if state:
            pos = state.attributes.get("current_position")
            if pos is not None:
                self.target_position = int(pos)
                self.mode = "Nuit" if self.target_position == 0 else ("Jour" if self.target_position == 100 else "Manuel")

        self._unsub_call = self.hass.bus.async_listen(EVENT_CALL_SERVICE, self._handle_call_service)
        self._unsub_state = async_track_state_change_event(
            self.hass, [self.cover_entity], self._handle_cover_state_change
        )

    async def async_unload(self) -> None:
        if self._unsub_call:
            self._unsub_call()
        if self._unsub_state:
            self._unsub_state()
        if self._movement_task and not self._movement_task.done():
            self._movement_task.cancel()

    def set_locked(self, locked: bool) -> None:
        self.locked = locked
        if locked and self.movement != "arret":
            self.hass.async_create_task(
                self.hass.services.async_call("cover", "stop_cover", {"entity_id": self.cover_entity})
            )
        self.notify_listeners()

    def set_mode(self, mode: str) -> None:
        if mode in MODES:
            self.mode = mode
            self.notify_listeners()

    async def async_apply_mode(self, mode: str) -> None:
        """Équivalent de cover_extender.apply_mode : respecte le verrou et le mode Manuel."""
        if self.locked or self.mode == "Manuel":
            return
        if mode == "Jour":
            await self.hass.services.async_call("cover", "open_cover", {"entity_id": self.cover_entity})
        elif mode == "Nuit":
            await self.hass.services.async_call("cover", "close_cover", {"entity_id": self.cover_entity})

    async def async_toggle_stop_or_lock(self) -> None:
        """Bouton action unique : Stop si en mouvement, sinon bascule le verrou."""
        if self.movement in ("opening", "closing"):
            await self.hass.services.async_call("cover", "stop_cover", {"entity_id": self.cover_entity})
        else:
            self.set_locked(not self.locked)

    def _start_movement_timer(self, direction: str, duration: float) -> None:
        if self._movement_task and not self._movement_task.done():
            self._movement_task.cancel()
        self.movement = direction
        self.notify_listeners()

        async def _finish():
            try:
                await asyncio.sleep(max(duration, 1.5))
                self.movement = "arret"
                self.notify_listeners()
            except asyncio.CancelledError:
                pass

        self._movement_task = self.hass.async_create_task(_finish())

    @callback
    def _handle_call_service(self, event: Event) -> None:
        if event.data.get("domain") != "cover":
            return
        service = event.data.get("service")
        sd = event.data.get("service_data", {})
        target = event.data.get("target", {})
        entities = sd.get("entity_id") or target.get("entity_id") or []
        if isinstance(entities, str):
            entities = [entities]

        if self.cover_entity not in entities:
            return

        # Sécurité : bloquer tout mouvement si verrouillé (sauf stop_cover)
        if self.locked and service != "stop_cover":
            self.hass.async_create_task(
                self.hass.services.async_call("cover", "stop_cover", {"entity_id": self.cover_entity})
            )
            return

        is_ui_user = bool(event.context.user_id)
        current = self.target_position

        # Cran persienne sur glissement manuel entre 1% et (persienne - 1)%
        if is_ui_user and service == "set_cover_position":
            raw_pos = int(sd.get("position", current))
            if 0  0:
            direction = "opening" if new_target > current else "closing"
            self._start_movement_timer(direction, diff * self.factor)
        else:
            self.notify_listeners()

    @callback
    def _handle_cover_state_change(self, event: Event) -> None:
        """Synchronise les appuis physiques sur les boutons muraux."""
        old_state = event.data.get("old_state")
        new_state = event.data.get("new_state")
        if not new_state:
            return

        old_pos = old_state.attributes.get("current_position") if old_state else None
        new_pos = new_state.attributes.get("current_position")
        if new_pos is None or new_pos == old_pos:
            return

        now_ts = datetime.now(timezone.utc).timestamp()
        if self.movement == "arret" and (now_ts - self.last_stop_time) > 10 and int(new_pos) != self.target_position:
            prev = int(old_pos) if old_pos is not None else self.target_position
            self.target_position = int(new_pos)
            self.mode = "Nuit" if self.target_position == 0 else ("Jour" if self.target_position == 100 else "Manuel")
            if self.target_position not in (0, 100):
                direction = "opening" if self.target_position > prev else "closing"
                self._start_movement_timer(direction, self.travel_time)
            else:
                self.notify_listeners()


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    hass.data.setdefault(DOMAIN, {})
    controller = ShutterController(hass, entry)
    await controller.async_setup()
    hass.data[DOMAIN][entry.entry_id] = controller

    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)

    if not hass.services.has_service(DOMAIN, "apply_mode"):
        async def handle_apply_mode(call: ServiceCall) -> None:
            entities = call.data.get("entity_id", [])
            if isinstance(entities, str):
                entities = [entities]
            mode = call.data["mode"]
            for ctrl in hass.data[DOMAIN].values():
                if ctrl.cover_entity in entities:
                    await ctrl.async_apply_mode(mode)

        async def handle_stop_or_lock(call: ServiceCall) -> None:
            entities = call.data.get("entity_id", [])
            if isinstance(entities, str):
                entities = [entities]
            for ctrl in hass.data[DOMAIN].values():
                if ctrl.cover_entity in entities:
                    await ctrl.async_toggle_stop_or_lock()

        hass.services.async_register(
            DOMAIN,
            "apply_mode",
            handle_apply_mode,
            schema=vol.Schema({vol.Required("entity_id"): cv.entity_ids, vol.Required("mode"): vol.In(MODES)}),
        )
        hass.services.async_register(
            DOMAIN,
            "stop_or_lock",
            handle_stop_or_lock,
            schema=vol.Schema({vol.Required("entity_id"): cv.entity_ids}),
        )

    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    controller: ShutterController = hass.data[DOMAIN].pop(entry.entry_id)await controller.async_unload()
return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
---
### 2. `custom_components/smart_shutter_manager/switch.py`
```python
from homeassistant.components.switch import SwitchEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from .const import DOMAIN
from . import ShutterController


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback) -> None:
    controller: ShutterController = hass.data[DOMAIN][entry.entry_id]
    async_add_entities([ShutterLockSwitch(controller)])


class ShutterLockSwitch(SwitchEntity):
    _attr_has_entity_name = True
    _attr_name = "Verrouillage"
    _attr_icon = "mdi:lock"

    def __init__(self, controller: ShutterController) -> None:
        self._controller = controller
        self._attr_unique_id = f"{controller.entry.entry_id}_lock"
        self._attr_device_info = {
            "identifiers": {(DOMAIN, controller.entry.entry_id)},
            "name": controller.entry.title,
            "manufacturer": "Smart Shutter Manager",
        }

    async def async_added_to_hass(self) -> None:
        self._controller.register_listener(self.async_write_ha_state)

    @property
    def is_on(self) -> bool:
        return self._controller.locked

    async def async_turn_on(self, **kwargs) -> None:
        self._controller.set_locked(True)

    async def async_turn_off(self, **kwargs) -> None:
        self._controller.set_locked(False)
