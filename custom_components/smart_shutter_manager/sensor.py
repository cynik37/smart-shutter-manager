from homeassistant.components.sensor import SensorEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback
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

    @property
    def native_value(self) -> str:
        return self._controller.movement

    @property
    def extra_state_attributes(self) -> dict:
        return {
            "cover_entity": self._controller.cover_entity,
            "target_position": self._controller.target_position,
            "travel_time": self._controller.travel_time,
            "persienne_position": self._controller.persienne_pos,
            "mode": self._controller.mode,
            "locked": self._controller.locked,
        }
