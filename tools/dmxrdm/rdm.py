"""RDM (ANSI E1.20) Pakete, PIDs und Decoder."""
from __future__ import annotations

import struct
from dataclasses import dataclass

SC_RDM = 0xCC
SC_SUB_MESSAGE = 0x01

CC_GET = 0x20
CC_GET_RESPONSE = 0x21
CC_SET = 0x30
CC_SET_RESPONSE = 0x31

RESP_ACK = 0x00
RESP_ACK_TIMER = 0x01
RESP_NACK = 0x02
RESP_ACK_OVERFLOW = 0x03

# --- PIDs
QUEUED_MESSAGE = 0x0020
STATUS_MESSAGES = 0x0030
SUPPORTED_PARAMETERS = 0x0050
PARAMETER_DESCRIPTION = 0x0051
DEVICE_INFO = 0x0060
PRODUCT_DETAIL_ID_LIST = 0x0070
DEVICE_MODEL_DESCRIPTION = 0x0080
MANUFACTURER_LABEL = 0x0081
DEVICE_LABEL = 0x0082
SOFTWARE_VERSION_LABEL = 0x00C0
DMX_PERSONALITY = 0x00E0
DMX_PERSONALITY_DESCRIPTION = 0x00E1
DMX_START_ADDRESS = 0x00F0
SLOT_INFO = 0x0120
SLOT_DESCRIPTION = 0x0121
SENSOR_DEFINITION = 0x0200
SENSOR_VALUE = 0x0201
DEVICE_HOURS = 0x0400
LAMP_HOURS = 0x0401
LAMP_STRIKES = 0x0402
LAMP_STATE = 0x0403
DEVICE_POWER_CYCLES = 0x0405
DISPLAY_INVERT = 0x0500
DISPLAY_LEVEL = 0x0501
PAN_INVERT = 0x0600
TILT_INVERT = 0x0601
PAN_TILT_SWAP = 0x0602
IDENTIFY_DEVICE = 0x1000
RESET_DEVICE = 0x1001

PID_NAMES = {
    QUEUED_MESSAGE: "QUEUED_MESSAGE", STATUS_MESSAGES: "STATUS_MESSAGES",
    SUPPORTED_PARAMETERS: "SUPPORTED_PARAMETERS", PARAMETER_DESCRIPTION: "PARAMETER_DESCRIPTION",
    DEVICE_INFO: "DEVICE_INFO", PRODUCT_DETAIL_ID_LIST: "PRODUCT_DETAIL_ID_LIST",
    DEVICE_MODEL_DESCRIPTION: "DEVICE_MODEL_DESCRIPTION", MANUFACTURER_LABEL: "MANUFACTURER_LABEL",
    DEVICE_LABEL: "DEVICE_LABEL", SOFTWARE_VERSION_LABEL: "SOFTWARE_VERSION_LABEL",
    DMX_PERSONALITY: "DMX_PERSONALITY", DMX_PERSONALITY_DESCRIPTION: "DMX_PERSONALITY_DESCRIPTION",
    DMX_START_ADDRESS: "DMX_START_ADDRESS", SLOT_INFO: "SLOT_INFO", SLOT_DESCRIPTION: "SLOT_DESCRIPTION",
    SENSOR_DEFINITION: "SENSOR_DEFINITION", SENSOR_VALUE: "SENSOR_VALUE",
    DEVICE_HOURS: "DEVICE_HOURS", LAMP_HOURS: "LAMP_HOURS", LAMP_STRIKES: "LAMP_STRIKES",
    LAMP_STATE: "LAMP_STATE", DEVICE_POWER_CYCLES: "DEVICE_POWER_CYCLES",
    DISPLAY_INVERT: "DISPLAY_INVERT", DISPLAY_LEVEL: "DISPLAY_LEVEL",
    PAN_INVERT: "PAN_INVERT", TILT_INVERT: "TILT_INVERT", PAN_TILT_SWAP: "PAN_TILT_SWAP",
    IDENTIFY_DEVICE: "IDENTIFY_DEVICE", RESET_DEVICE: "RESET_DEVICE",
    0x0010: "PROXIED_DEVICES", 0x0011: "PROXIED_DEVICE_COUNT", 0x0015: "COMMS_STATUS",
    0x0031: "STATUS_ID_DESCRIPTION", 0x0032: "CLEAR_STATUS_ID", 0x0033: "SUB_DEVICE_STATUS_REPORT_THRESHOLD",
    0x0090: "FACTORY_DEFAULTS", 0x00A0: "LANGUAGE_CAPABILITIES", 0x00B0: "LANGUAGE",
    0x00C1: "BOOT_SOFTWARE_VERSION_ID", 0x00C2: "BOOT_SOFTWARE_VERSION_LABEL",
    0x0122: "DEFAULT_SLOT_VALUE", 0x0202: "RESET_SENSOR", 0x0203: "RECORD_SENSORS",
    0x0404: "LAMP_ON_MODE", 0x0410: "LAMP_ON_MODE", 0x1010: "POWER_STATE", 0x1020: "PERFORM_SELFTEST",
    0x1021: "SELF_TEST_DESCRIPTION", 0x1030: "CAPTURE_PRESET", 0x1031: "PRESET_PLAYBACK",
    0x0603: "REAL_TIME_CLOCK",
}

NACK_REASONS = {
    0x0000: "Unbekannter Parameter (UNKNOWN_PID)",
    0x0001: "Formatfehler",
    0x0002: "Hardwarefehler",
    0x0003: "Proxy hat abgelehnt",
    0x0004: "Schreibgeschützt",
    0x0005: "Befehl nicht unterstützt (GET/SET)",
    0x0006: "Wert außerhalb des Bereichs",
    0x0007: "Puffer voll",
    0x0008: "Paketgröße nicht unterstützt",
    0x0009: "Sub-Device außerhalb des Bereichs",
    0x000A: "Proxy-Puffer voll",
}

PRODUCT_CATEGORIES = {
    0x0000: "Nicht deklariert", 0x0100: "Scheinwerfer", 0x0101: "Scheinwerfer (fest)",
    0x0102: "Moving Head", 0x0103: "Scanner (Spiegel)", 0x01FF: "Scheinwerfer (sonst.)",
    0x0200: "Zubehör", 0x0201: "Farbwechsler", 0x0202: "Yoke", 0x0203: "Spiegel",
    0x0204: "Effekt", 0x0205: "Beam", 0x0300: "Projektor", 0x0301: "Projektor (fest)",
    0x0302: "Projektor (Moving Yoke)", 0x0303: "Projektor (Spiegel)",
    0x0400: "Atmosphäre", 0x0401: "Nebel/Haze", 0x0402: "Pyro", 0x0500: "Dimmer",
    0x0501: "Dimmer AC Glühlampe", 0x0502: "Dimmer AC Leuchtstoff", 0x0503: "Dimmer AC Kaltkathode",
    0x0504: "Dimmer AC Phasenabschnitt", 0x0505: "Dimmer Niedervolt", 0x0506: "Dimmer DC LED",
    0x0600: "Power/Relais", 0x0601: "Power-Steuerung", 0x0602: "Power-Quelle",
    0x0700: "Bühnentechnik", 0x0701: "Vorhang", 0x0800: "Daten", 0x0801: "Datenverteilung (Splitter/Node)",
    0x0802: "Datenkonverter", 0x0900: "AV", 0x0A00: "Monitor", 0x7000: "Steuerung", 0x7100: "Testgerät",
    0x7FFF: "Sonstiges",
}

SENSOR_UNITS = {
    0x00: "", 0x01: "°C", 0x02: "V DC", 0x03: "V AC (Spitze)", 0x04: "V AC", 0x05: "A DC",
    0x06: "A AC (Spitze)", 0x07: "A AC", 0x08: "Hz", 0x09: "Ω", 0x0A: "W", 0x0B: "kg", 0x0C: "m",
    0x0D: "m²", 0x0E: "m³", 0x0F: "kg/m³", 0x10: "m/s", 0x11: "m/s²", 0x12: "N", 0x13: "J",
    0x14: "Pa", 0x15: "s", 0x16: "°", 0x17: "sr", 0x18: "cd", 0x19: "lm", 0x1A: "lx", 0x1B: "IRE",
    0x1C: "Byte",
}
SENSOR_PREFIX_EXP = {0x00: 0, 0x01: -1, 0x02: -2, 0x03: -3, 0x04: -6, 0x05: -9, 0x06: -12,
                     0x07: -15, 0x08: -18, 0x09: -21, 0x0A: -24, 0x11: 1, 0x12: 2, 0x13: 3,
                     0x14: 6, 0x15: 9, 0x16: 12, 0x17: 15, 0x18: 18, 0x19: 21, 0x1A: 24}

LAMP_STATES = {0x00: "Aus", 0x01: "An", 0x02: "Zündet", 0x03: "Standby", 0x04: "Nicht vorhanden",
               0x7F: "Fehler"}

SLOT_LABELS = {
    0x0001: "Intensity", 0x0002: "Intensity Master", 0x0101: "Pan", 0x0102: "Tilt",
    0x0201: "Farbrad", 0x0202: "Cyan", 0x0203: "Yellow", 0x0204: "Magenta", 0x0205: "Rot",
    0x0206: "Grün", 0x0207: "Blau", 0x0208: "Farbkorrektur", 0x0209: "Farbscroller",
    0x0210: "Farb-Semaphore", 0x0211: "Amber", 0x0212: "Weiß", 0x0213: "Warmweiß",
    0x0214: "Kaltweiß", 0x0215: "UV", 0x0216: "Hue", 0x0217: "Sättigung",
    0x0301: "Gobo (statisch)", 0x0302: "Gobo (rotierend)", 0x0303: "Prisma", 0x0304: "Effektrad",
    0x0401: "Iris", 0x0402: "Fokus/Edge", 0x0403: "Frost", 0x0404: "Strobe/Shutter", 0x0405: "Zoom",
    0x0406: "Blendenschieber", 0x0407: "Blenden-Rotation", 0x0408: "Douser", 0x0409: "Torblende",
    0x0501: "Lampensteuerung", 0x0502: "Gerätesteuerung", 0x0503: "Geschwindigkeit", 0x0504: "Makro",
    0x0505: "Power", 0x0506: "Lüfter", 0x0507: "Heizung", 0x0508: "Brunnen", 0xFFFF: "Undefiniert",
}
SLOT_TYPES = {0x00: "", 0x01: "Fine", 0x02: "Timing", 0x03: "Speed", 0x04: "Control",
              0x05: "Index", 0x06: "Rotation", 0x07: "Index-Rotation", 0xFF: "Undefiniert"}

# Slots, die beim automatischen Testpreset auf "voll" gehen
AUTO_FULL_SLOTS = {0x0001, 0x0002, 0x0205, 0x0206, 0x0207, 0x0211, 0x0212, 0x0213, 0x0214}
AUTO_HALF_SLOTS = {0x0101, 0x0102}


# ------------------------------------------------------------------ UID
def uid_str(uid: bytes) -> str:
    return f"{uid[0]:02X}{uid[1]:02X}:{uid[2]:02X}{uid[3]:02X}{uid[4]:02X}{uid[5]:02X}"


def uid_from_str(s: str) -> bytes:
    h = s.replace(":", "").replace(" ", "").strip()
    if len(h) != 12:
        raise ValueError(f"Ungültige UID: {s}")
    return bytes.fromhex(h)


BROADCAST_UID = b"\xff" * 6


# ------------------------------------------------------------------ Pakete
def checksum(data: bytes) -> int:
    return sum(data) & 0xFFFF


def build_request(dest: bytes, src: bytes, tn: int, cc: int, pid: int, pd: bytes = b"",
                  sub_device: int = 0, port_id: int = 1) -> bytes:
    """Liefert das komplette RDM-Paket inkl. Startcode 0xCC und Checksumme."""
    msg_len = 24 + len(pd)
    body = bytes([SC_RDM, SC_SUB_MESSAGE, msg_len]) + dest + src + bytes([tn & 0xFF, port_id, 0]) \
        + struct.pack(">HBHB", sub_device, cc, pid, len(pd)) + pd
    return body + struct.pack(">H", checksum(body))


@dataclass
class RdmResponse:
    dest: bytes
    src: bytes
    tn: int
    resp_type: int
    msg_count: int
    sub_device: int
    cc: int
    pid: int
    pd: bytes
    checksum_ok: bool

    @property
    def nack_reason(self) -> str:
        if len(self.pd) >= 2:
            code = struct.unpack(">H", self.pd[:2])[0]
            return NACK_REASONS.get(code, f"NACK 0x{code:04X}")
        return "NACK"


def parse_message(data: bytes) -> RdmResponse | None:
    """Akzeptiert RDM mit oder ohne Startcode 0xCC, mit oder ohne Checksumme."""
    if not data:
        return None
    if data[0] == SC_RDM:
        data = data[1:]
    if len(data) < 23 or data[0] != SC_SUB_MESSAGE:
        return None
    msg_len = data[1]  # zählt ab Startcode, ohne Checksumme
    body_len = msg_len - 1
    if body_len < 23 or len(data) < body_len:
        return None
    body = data[:body_len]
    pdl = body[22]
    pd = bytes(body[23:23 + pdl])
    ck_ok = True
    if len(data) >= body_len + 2:
        ck = struct.unpack_from(">H", data, body_len)[0]
        ck_ok = ck == checksum(bytes([SC_RDM]) + body)
    sub_device, cc, pid = struct.unpack_from(">HBH", body, 17)
    return RdmResponse(dest=bytes(body[2:8]), src=bytes(body[8:14]), tn=body[14],
                       resp_type=body[15], msg_count=body[16], sub_device=sub_device,
                       cc=cc, pid=pid, pd=pd, checksum_ok=ck_ok)


# ------------------------------------------------------------------ Decoder
def ascii_pd(pd: bytes) -> str:
    return pd.split(b"\x00", 1)[0].decode("latin-1", "replace").strip()


def decode_device_info(pd: bytes) -> dict:
    if len(pd) < 19:
        raise ValueError("DEVICE_INFO zu kurz")
    (proto, model, cat, sw, footprint, pers_cur, pers_cnt, start, subs, sensors) = \
        struct.unpack(">HHHIHBBHHB", pd[:19])
    return {
        "rdm_protocol": f"{proto >> 8}.{proto & 0xFF}",
        "model_id": model,
        "category": cat,
        "category_name": PRODUCT_CATEGORIES.get(cat, PRODUCT_CATEGORIES.get(cat & 0xFF00, f"0x{cat:04X}")),
        "software_version_id": sw,
        "footprint": footprint,
        "personality": pers_cur,
        "personality_count": pers_cnt,
        "start_address": start if start != 0xFFFF else None,
        "sub_devices": subs,
        "sensor_count": sensors,
    }


def decode_personality_description(pd: bytes) -> dict:
    return {"personality": pd[0], "footprint": struct.unpack(">H", pd[1:3])[0],
            "description": ascii_pd(pd[3:])}


def decode_slot_info(pd: bytes) -> list[dict]:
    out = []
    for i in range(0, len(pd) - 4, 5):
        off, typ, label = struct.unpack(">HBH", pd[i:i + 5])
        if typ == 0:
            name = SLOT_LABELS.get(label, f"0x{label:04X}")
        else:
            name = f"{SLOT_TYPES.get(typ, 'Sekundär')} zu Kanal {label + 1}"
        out.append({"offset": off, "type": typ, "label_id": label, "label": name})
    return out


def decode_sensor_definition(pd: bytes) -> dict:
    num, typ, unit, prefix, rmin, rmax, nmin, nmax, rec = struct.unpack(">BBBBhhhhB", pd[:13])
    return {"sensor": num, "type": typ, "unit": unit, "unit_name": SENSOR_UNITS.get(unit, ""),
            "prefix": prefix, "range": [rmin, rmax], "normal": [nmin, nmax],
            "recorded_support": rec, "description": ascii_pd(pd[13:])}


def decode_sensor_value(pd: bytes) -> dict:
    num, present, low, high, rec = struct.unpack(">Bhhhh", pd[:9])
    return {"sensor": num, "value": present, "lowest": low, "highest": high, "recorded": rec}


def scale_sensor(value: int, prefix: int) -> float:
    return value * (10 ** SENSOR_PREFIX_EXP.get(prefix, 0))


def decode_status_messages(pd: bytes) -> list[dict]:
    types = {0x00: "Keine", 0x01: "Letzte", 0x02: "Hinweis", 0x03: "Warnung", 0x04: "Fehler",
             0x12: "Hinweis (gelöscht)", 0x13: "Warnung (gelöscht)", 0x14: "Fehler (gelöscht)"}
    out = []
    for i in range(0, len(pd) - 8, 9):
        sub, typ, sid, d1, d2 = struct.unpack(">HBHhh", pd[i:i + 9])
        out.append({"sub_device": sub, "type": types.get(typ, hex(typ)), "status_id": sid,
                    "data": [d1, d2]})
    return out


def decode_pid_list(pd: bytes) -> list[int]:
    return [struct.unpack(">H", pd[i:i + 2])[0] for i in range(0, len(pd) - 1, 2)]


def auto_test_preset(slots: list[dict]) -> dict[int, int]:
    """Testwerte aus SLOT_INFO ableiten: Dimmer/Farben voll, Pan/Tilt Mitte."""
    preset: dict[int, int] = {}
    for s in slots:
        if s["type"] != 0:
            continue
        if s["label_id"] in AUTO_FULL_SLOTS:
            preset[s["offset"] + 1] = 255
        elif s["label_id"] in AUTO_HALF_SLOTS:
            preset[s["offset"] + 1] = 128
    return preset


SLOT_ROLE = {0x0001: "intensity", 0x0002: "intensity", 0x0101: "pan", 0x0102: "tilt",
             0x0205: "red", 0x0206: "green", 0x0207: "blue", 0x0212: "white", 0x0213: "white",
             0x0214: "white", 0x0211: "amber", 0x0215: "uv", 0x0202: "cyan", 0x0203: "yellow",
             0x0204: "magenta", 0x0404: "strobe"}


def slots_map(slots: list[dict]) -> dict[str, list[int]]:
    """SLOT_INFO -> {'intensity': [1], 'red': [2], ...} (Kanäle relativ, ab 1)."""
    out: dict[str, list[int]] = {}
    for s in slots:
        if s["type"] == 0 and s["label_id"] in SLOT_ROLE:
            out.setdefault(SLOT_ROLE[s["label_id"]], []).append(s["offset"] + 1)
    return out
