"""盖天说 dome: tile output and sky model for the dome controller Rev B (WT32-ETH01)."""
import esphome.codegen as cg
import esphome.config_validation as cv
from esphome import pins
from esphome.components import sensor, time
from esphome.const import CONF_ID

CODEOWNERS = ["@philihp"]
DEPENDENCIES = ["esp32"]

gaitian_ns = cg.esphome_ns.namespace("gaitian_dome")
GaitianDome = gaitian_ns.class_("GaitianDome", cg.Component)

CONF_SR_DATA_PIN = "sr_data_pin"
CONF_SR_CLK_PIN = "sr_clk_pin"
CONF_SR_LATCH_PIN = "sr_latch_pin"
CONF_DCLK_PIN = "dclk_pin"
CONF_LE_PIN = "le_pin"
CONF_TIME_ID = "time_id"
CONF_HEAT_PEAK_SENSOR = "heat_peak_sensor"
CONF_LATITUDE = "latitude"
CONF_FULL_POWER_ELEVATION = "full_power_elevation"
CONF_BUDGET = "current_budget"
CONF_FRAME_INTERVAL = "frame_interval"


def _below_32(value):
    if value[pins.CONF_NUMBER] >= 32:
        raise cv.Invalid("tile-control pins must be GPIO0..GPIO31 (they are driven through GPIO.out_w1ts)")
    return value


OUTPUT_PIN = cv.All(pins.internal_gpio_output_pin_schema, _below_32)

CONFIG_SCHEMA = cv.Schema(
    {
        cv.GenerateID(): cv.declare_id(GaitianDome),
        # Defaults are the Rev B board (routed 2026-12-04).
        cv.Optional(CONF_SR_DATA_PIN, default="GPIO15"): OUTPUT_PIN,
        cv.Optional(CONF_SR_CLK_PIN, default="GPIO14"): OUTPUT_PIN,
        cv.Optional(CONF_SR_LATCH_PIN, default="GPIO1"): OUTPUT_PIN,
        cv.Optional(CONF_DCLK_PIN, default="GPIO2"): OUTPUT_PIN,
        cv.Optional(CONF_LE_PIN, default="GPIO12"): OUTPUT_PIN,
        cv.Required(CONF_TIME_ID): cv.use_id(time.RealTimeClock),
        cv.Optional(CONF_HEAT_PEAK_SENSOR): cv.use_id(sensor.Sensor),
        cv.Optional(CONF_LATITUDE, default=29.1): cv.float_range(min=-66, max=66),
        # Full power whenever the sun is at least this high (degrees). 0 = only at the summer-solstice noon.
        cv.Optional(CONF_FULL_POWER_ELEVATION, default=30.0): cv.float_range(min=0, max=90),
        cv.Optional(CONF_BUDGET, default="20A"): cv.All(cv.current, cv.float_range(min=0.1)),
        cv.Optional(CONF_FRAME_INTERVAL, default="33ms"): cv.positive_time_period_milliseconds,
    }
).extend(cv.COMPONENT_SCHEMA)


async def to_code(config):
    var = cg.new_Pvariable(config[CONF_ID])
    await cg.register_component(var, config)
    numbers = [config[k][pins.CONF_NUMBER] for k in
               (CONF_SR_DATA_PIN, CONF_SR_CLK_PIN, CONF_SR_LATCH_PIN, CONF_DCLK_PIN, CONF_LE_PIN)]
    cg.add(var.set_pins(*numbers))
    cg.add(var.set_time(await cg.get_variable(config[CONF_TIME_ID])))
    if CONF_HEAT_PEAK_SENSOR in config:
        cg.add(var.set_heat_peak_sensor(await cg.get_variable(config[CONF_HEAT_PEAK_SENSOR])))
    cg.add(var.set_latitude(config[CONF_LATITUDE]))
    cg.add(var.set_full_power_elevation(config[CONF_FULL_POWER_ELEVATION]))
    cg.add(var.set_budget_ma(config[CONF_BUDGET] * 1000))
    cg.add(var.set_frame_interval_ms(config[CONF_FRAME_INTERVAL].total_milliseconds))
