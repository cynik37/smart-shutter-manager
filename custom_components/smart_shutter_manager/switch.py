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
