from homeassistant.components.select import SelectEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from .const import DOMAIN, MODES
from . import ShutterController


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback) -> None:
    controller: ShutterController = hass.data[DOMAIN][entry.entry_id]
    async_add_entities([ShutterModeSelect(controller)])


class ShutterModeSelect(SelectEntity):
    _attr_has_entity_name = True
    _attr_name = "Mode"
    _attr_icon = "mdi:auto-fix"
    _attr_options = MODES

    def __init__(self, controller: ShutterController) -> None:
        self._controller = controller
        self._attr_unique_id = f"{controller.entry.entry_id}_mode"
        self._attr_device_info = {
            "identifiers": {(DOMAIN, controller.entry.entry_id)},
            "name": controller.entry.title,
            "manufacturer": "Smart Shutter Manager",
        }

    async def async_added_to_hass(self) -> None:
        self._controller.register_listener(self.async_write_ha_state)

    @property
    def current_option(self) -> str:
        return self._controller.mode

    async def async_select_option(self, option: str) -> None:
        self._controller.set_mode(option)
