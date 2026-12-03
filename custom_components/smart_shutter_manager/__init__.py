import asyncio
import logging
from datetime import datetime, timezone
from pathlib import Path
import voluptuous as vol

from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, Event, ServiceCall, callback
from homeassistant.const import EVENT_CALL_SERVICE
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
    """Gère la logique d'un volet (verrou, modes, sync physique)."""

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
        if self.locked or self.mode == "Manuel":
            return
        if mode == "Jour":
            await self.hass.services.async_call("cover", "open_cover", {"entity_id": self.cover_entity})
        elif mode == "Nuit":
            await self.hass.services.async_call("cover", "close_cover", {"entity_id": self.cover_entity})

    async def async_toggle_stop_or_lock(self) -> None:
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

        if self.locked and service != "stop_cover":
            self.hass.async_create_task(
                self.hass.services.async_call("cover", "stop_cover", {"entity_id": self.cover_entity})
            )
            return

        current = self.target_position

        if service == "open_cover":
            new_target = 100
        elif service == "close_cover":
            new_target = 0
        elif service == "set_cover_position":
            new_target = int(sd.get("position", current))
        elif service == "stop_cover":
            self.last_stop_time = datetime.now(timezone.utc).timestamp()
            if self._movement_task and not self._movement_task.done():
                self._movement_task.cancel()
            self.movement = "arret"
            self.notify_listeners()
            return
        else:
            return

        self.target_position = new_target
        self.mode = "Nuit" if new_target == 0 else ("Jour" if new_target == 100 else "Manuel")

        diff = abs(new_target - current)
        if diff != 0:
            direction = "opening" if new_target in range(current + 1, 101) else "closing"
            self._start_movement_timer(direction, diff * self.factor)
        else:
            self.notify_listeners()

    @callback
    def _handle_cover_state_change(self, event: Event) -> None:
        old_state = event.data.get("old_state")
        new_state = event.data.get("new_state")
        if not new_state:
            return

        old_pos = old_state.attributes.get("current_position") if old_state else None
        new_pos = new_state.attributes.get("current_position")
        if new_pos is None or new_pos == old_pos:
            return

        if self.movement != "arret" and int(new_pos) == self.target_position:
            if self._movement_task and not self._movement_task.done():
                self._movement_task.cancel()
            self.movement = "arret"
            self.notify_listeners()
            return

        now_ts = datetime.now(timezone.utc).timestamp()
        elapsed = int(now_ts - self.last_stop_time)
        if self.movement == "arret" and elapsed not in range(0, 11) and int(new_pos) != self.target_position:
            prev = int(old_pos) if old_pos is not None else self.target_position
            self.target_position = int(new_pos)
            self.mode = "Nuit" if self.target_position == 0 else ("Jour" if self.target_position == 100 else "Manuel")
            if self.target_position not in (0, 100):
                direction = "opening" if self.target_position in range(prev + 1, 101) else "closing"
                self._start_movement_timer(direction, self.travel_time)
            else:
                self.notify_listeners()


async def async_setup(hass: HomeAssistant, config: dict) -> bool:
    hass.data.setdefault(DOMAIN, {})
    hass.data[DOMAIN].setdefault("locked_covers", set())

    if not hass.data[DOMAIN].get("_frontend_registered"):
        hass.data[DOMAIN]["_frontend_registered"] = True
        frontend_path = Path(__file__).parent / "frontend"
        await hass.http.async_register_static_paths(
            [StaticPathConfig("/smart_shutter_manager", str(frontend_path), cache_headers=False)]
        )
        lovelace = hass.data.get("lovelace")
        if lovelace and getattr(lovelace, "resources", None):
            url = "/smart_shutter_manager/smart-shutter-card.js"
            if not any(r["url"] == url for r in lovelace.resources.async_items()):
                await lovelace.resources.async_create_item({"res_type": "module", "url": url})

    @callback
    def _global_cover_guard(event: Event) -> None:
        if event.data.get("domain") != "cover":
            return
        service = event.data.get("service")
        if service == "stop_cover":
            return
        sd = event.data.get("service_data", {})
        target = event.data.get("target", {})
        entities = sd.get("entity_id") or target.get("entity_id") or []
        if isinstance(entities, str):
            entities = [entities]

        locked_set: set[str] = hass.data[DOMAIN]["locked_covers"]
        blocked = [e for e in entities if e in locked_set]
        if blocked:
            _LOGGER.info("Smart Shutter Manager : commande %s bloquée sur %s (verrouillé)", service, blocked)
            hass.async_create_task(
                hass.services.async_call("cover", "stop_cover", {"entity_id": blocked})
            )

    if not hass.data[DOMAIN].get("_guard_registered"):
        hass.data[DOMAIN]["_guard_registered"] = True
        hass.bus.async_listen(EVENT_CALL_SERVICE, _global_cover_guard)

    async def handle_set_lock(call: ServiceCall) -> None:
        entities = call.data.get("entity_id", [])
        if isinstance(entities, str):
            entities = [entities]
        locked = bool(call.data["locked"])
        locked_set: set[str] = hass.data[DOMAIN]["locked_covers"]
        for ent in entities:
            if locked:
                locked_set.add(ent)
            else:
                locked_set.discard(ent)
        for ctrl in hass.data[DOMAIN].values():
            if isinstance(ctrl, ShutterController) and ctrl.cover_entity in entities:
                ctrl.set_locked(locked)
        if locked and entities:
            await hass.services.async_call("cover", "stop_cover", {"entity_id": entities})
        hass.bus.async_fire(f"{DOMAIN}_lock_changed", {"entity_id": entities, "locked": locked})

    async def handle_apply_mode(call: ServiceCall) -> None:
        entities = call.data.get("entity_id", [])
        if isinstance(entities, str):
            entities = [entities]
        locked_set: set[str] = hass.data[DOMAIN]["locked_covers"]
        allowed = [e for e in entities if e not in locked_set]
        mode = call.data["mode"]
        for ctrl in hass.data[DOMAIN].values():
            if isinstance(ctrl, ShutterController) and ctrl.cover_entity in allowed:
                await ctrl.async_apply_mode(mode)

    async def handle_stop_or_lock(call: ServiceCall) -> None:
        entities = call.data.get("entity_id", [])
        if isinstance(entities, str):
            entities = [entities]
        locked_set: set[str] = hass.data[DOMAIN]["locked_covers"]
        for ent in entities:
            is_locked = ent in locked_set
            await handle_set_lock(ServiceCall(hass, DOMAIN, "set_lock", {"entity_id": [ent], "locked": not is_locked}))

    async def handle_update_settings(call: ServiceCall) -> None:
        entities = call.data.get("entity_id", [])
        if isinstance(entities, str):
            entities = [entities]
        for ctrl in hass.data[DOMAIN].values():
            if isinstance(ctrl, ShutterController) and ctrl.cover_entity in entities:
                if "persienne_position" in call.data:
                    ctrl.persienne_pos = int(call.data["persienne_position"])
                if "travel_time" in call.data:
                    ctrl.travel_time = float(call.data["travel_time"])
                    ctrl.factor = ctrl.travel_time / 100.0
                ctrl.notify_listeners()

    hass.services.async_register(
        DOMAIN,
        "set_lock",
        handle_set_lock,
        schema=vol.Schema({vol.Required("entity_id"): cv.entity_ids, vol.Required("locked"): cv.boolean}),
    )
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
    hass.services.async_register(
        DOMAIN,
        "update_settings",
        handle_update_settings,
        schema=vol.Schema({
            vol.Required("entity_id"): cv.entity_ids,
            vol.Optional("persienne_position"): vol.All(vol.Coerce(int), vol.Range(min=1, max=50)),
            vol.Optional("travel_time"): vol.All(vol.Coerce(float), vol.Range(min=5, max=120)),
        }),
    )
    return True

async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    hass.data.setdefault(DOMAIN, {})
    controller = ShutterController(hass, entry)
    await controller.async_setup()
    hass.data[DOMAIN][entry.entry_id] = controller
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    controller: ShutterController = hass.data[DOMAIN].pop(entry.entry_id)
    await controller.async_unload()
    return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
