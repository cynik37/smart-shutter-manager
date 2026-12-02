import voluptuous as vol
from homeassistant import config_entries
from homeassistant.helpers import selector
from .const import (
    DOMAIN,
    CONF_COVER_ENTITY,
    CONF_TRAVEL_TIME,
    CONF_PERSIENNE_POS,
    DEFAULT_TRAVEL_TIME,
    DEFAULT_PERSIENNE_POS,
)

class SmartShutterConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_user(self, user_input=None):
        if user_input is not None:
            cover_id = user_input[CONF_COVER_ENTITY]
            await self.async_set_unique_id(cover_id)
            self._abort_if_unique_id_configured()
            state = self.hass.states.get(cover_id)
            title = state.attributes.get("friendly_name", cover_id) if state else cover_id
            return self.async_create_entry(title=title, data=user_input)

        schema = vol.Schema({
            vol.Required(CONF_COVER_ENTITY): selector.EntitySelector(
                selector.EntitySelectorConfig(domain="cover")
            ),
            vol.Required(CONF_TRAVEL_TIME, default=DEFAULT_TRAVEL_TIME): selector.NumberSelector(
                selector.NumberSelectorConfig(min=5, max=120, step=1, unit_of_measurement="s", mode="box")
            ),
            vol.Required(CONF_PERSIENNE_POS, default=DEFAULT_PERSIENNE_POS): selector.NumberSelector(
                selector.NumberSelectorConfig(min=1, max=50, step=1, unit_of_measurement="%", mode="slider")
            ),
        })
        return self.async_show_form(step_id="user", data_schema=schema)
