from datetime import datetime, timedelta
from homeassistant.components.sensor import SensorEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.util import dt as dt_util
from .const import DOMAIN
from . import ShutterController


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback) -> None:
    controller: ShutterController = hass.data[DOMAIN][entry.entry_id]
    async_add_entities([ShutterStateSensor(controller)])


class ShutterStateSensor(SensorEntity):
    _attr_has_entity_name = True
    _attr_name = "État mouvement"
    _attr_icon = "mdi:window-shutter-cog"

    def __init__(self, controller: ShutterController) -> None:
        self._controller = controller
        self._attr_unique_id = f"{controller.entry.entry_id}_movement"
        self._attr_device_info = {
            "identifiers": {(DOMAIN, controller.entry.entry_id)},
            "name": controller.entry.title,
            "manufacturer": "Smart Shutter Manager",
        }

    async def async_added_to_hass(self) -> None:
        self._controller.register_listener(self.async_write_ha_state)

    def _compute_next_automation(self) -> tuple[str, str]:
        """Retourne (heure_HH_MM, direction_up_ou_down) ou ('', '') si rien n'est prévu."""
        if self._controller.locked or self._controller.mode == "Manuel":
            return ("", "")

        sun = self.hass.states.get("sun.sun")
        if not sun:
            return ("", "")

        next_setting_str = sun.attributes.get("next_setting")
        next_rising_str = sun.attributes.get("next_rising")
        if not next_setting_str or not next_rising_str:
            return ("", "")

        dt_setting = dt_util.parse_datetime(next_setting_str)
        dt_rising = dt_util.parse_datetime(next_rising_str)
        if not dt_setting or not dt_rising:
            return ("", "")

        dt_soir = dt_util.as_local(dt_setting) + timedelta(minutes=15)
        dt_lever = dt_util.as_local(dt_rising) - timedelta(minutes=10)
        pos = self._controller.target_position

        if (dt_lever + timedelta(minutes=10)) > dt_soir or pos == 100:
            if pos in range(1, 101):
                return (dt_soir.strftime("%H:%M"), "down")
            return ("", "")

        if pos in range(0, 100):
            return (dt_lever.strftime("%H:%M"), "up")
        return ("", "")

    @property
    def native_value(self) -> str:
        return self._controller.movement

    @property
    def extra_state_attributes(self) -> dict:
        next_time, next_dir = self._compute_next_automation()
        return {
            "cover_entity": self._controller.cover_entity,
            "target_position": self._controller.target_position,
            "travel_time": self._controller.travel_time,
            "persienne_position": self._controller.persienne_pos,
            "mode": self._controller.mode,
            "locked": self._controller.locked,
            "next_automation_time": next_time,
            "next_automation_direction": next_dir,
        }
