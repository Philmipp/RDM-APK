"""Art-Net 4 Paket-Builder und -Parser (nur das, was ein DMX/RDM-Testtool braucht)."""
from __future__ import annotations

import struct
from dataclasses import dataclass, field

ARTNET_PORT = 6454
HEADER = b"Art-Net\x00"
PROT_VER = 14

OP_POLL = 0x2000
OP_POLL_REPLY = 0x2100
OP_DMX = 0x5000
OP_TOD_REQUEST = 0x8000
OP_TOD_DATA = 0x8100
OP_TOD_CONTROL = 0x8200
OP_RDM = 0x8300

TOD_CTRL_NONE = 0x00
TOD_CTRL_FLUSH = 0x01  # komplette RDM-Discovery am Port erzwingen


def split_port_address(pa: int) -> tuple[int, int]:
    """15-Bit Port-Address -> (Net, SubUni)."""
    return (pa >> 8) & 0x7F, pa & 0xFF


def join_port_address(net: int, subuni: int) -> int:
    return ((net & 0x7F) << 8) | (subuni & 0xFF)


def _hdr(opcode: int) -> bytes:
    return HEADER + struct.pack("<H", opcode) + bytes([0, PROT_VER])


def parse_opcode(data: bytes) -> int | None:
    if len(data) < 10 or data[:8] != HEADER:
        return None
    return struct.unpack_from("<H", data, 8)[0]


# ---------------------------------------------------------------- ArtPoll
def build_poll() -> bytes:
    # Flags: Bit1 = Node soll bei Änderungen selbst ArtPollReply senden
    return _hdr(OP_POLL) + bytes([0x02, 0x10])


def build_poll_reply(ip: str, short: str, long: str, mac: bytes = b"\x00" * 6) -> bytes:
    """Minimale ArtPollReply, damit uns andere Controller (z. B. DMX-Workshop) sehen."""
    b = bytearray(239)
    b[0:8] = HEADER
    struct.pack_into("<H", b, 8, OP_POLL_REPLY)
    b[10:14] = bytes(int(x) for x in ip.split("."))
    struct.pack_into("<H", b, 14, ARTNET_PORT)
    struct.pack_into(">H", b, 16, 0x0100)  # Firmware
    struct.pack_into("<H", b, 24, 0x7FF0)  # ESTA: Prototyp-/Testbereich
    sn = short.encode("ascii", "replace")[:17]
    ln = long.encode("ascii", "replace")[:63]
    b[26:26 + len(sn)] = sn
    b[44:44 + len(ln)] = ln
    b[173] = 0  # keine Ports
    b[200] = 0x01  # StyleController
    b[201:207] = mac[:6]
    b[212] = 0x08  # Status2: 15-Bit Port-Address
    return bytes(b)


@dataclass
class PollReply:
    ip: str
    short_name: str
    long_name: str
    node_report: str
    net: int
    subnet: int
    esta: int
    oem: int
    firmware: int
    num_ports: int
    port_types: list[int]
    sw_out: list[int]
    good_output: list[int]
    mac: str
    bind_index: int
    style: int
    status1: int
    output_port_addresses: list[int] = field(default_factory=list)

    @property
    def rdm_capable(self) -> bool:
        return bool(self.status1 & 0x02)


def _cstr(b: bytes) -> str:
    return b.split(b"\x00", 1)[0].decode("latin-1", "replace").strip()


def parse_poll_reply(data: bytes) -> PollReply | None:
    if len(data) < 207:
        return None
    ip = ".".join(str(x) for x in data[10:14])
    net = data[18] & 0x7F
    sub = data[19] & 0x0F
    num_ports = min(data[173], 4)
    port_types = list(data[174:178])
    sw_out = list(data[190:194])
    good_out = list(data[182:186])
    outs = []
    for i in range(num_ports):
        if port_types[i] & 0x80:  # Port kann DMX ausgeben
            outs.append((net << 8) | (sub << 4) | (sw_out[i] & 0x0F))
        else:
            outs.append(-1)
    return PollReply(
        ip=ip,
        short_name=_cstr(data[26:44]),
        long_name=_cstr(data[44:108]),
        node_report=_cstr(data[108:172]),
        net=net,
        subnet=sub,
        esta=struct.unpack_from("<H", data, 24)[0],
        oem=struct.unpack_from(">H", data, 20)[0],
        firmware=struct.unpack_from(">H", data, 16)[0],
        num_ports=num_ports,
        port_types=port_types,
        sw_out=sw_out,
        good_output=good_out,
        mac=":".join(f"{x:02x}" for x in data[201:207]),
        bind_index=data[211] if len(data) > 211 else 0,
        style=data[200],
        status1=data[23],
        output_port_addresses=outs,
    )


# ---------------------------------------------------------------- ArtDmx
def build_dmx(port_address: int, seq: int, data: bytes) -> bytes:
    net, subuni = split_port_address(port_address)
    n = len(data)
    if n % 2:
        data = data + b"\x00"
        n += 1
    return _hdr(OP_DMX) + bytes([seq & 0xFF, 0, subuni, net]) + struct.pack(">H", n) + data


def parse_dmx(data: bytes) -> tuple[int, int, bytes] | None:
    if len(data) < 18:
        return None
    seq = data[12]
    pa = join_port_address(data[15], data[14])
    length = struct.unpack_from(">H", data, 16)[0]
    return pa, seq, data[18:18 + length]


# ---------------------------------------------------------------- RDM-Transport
def build_tod_request(port_address: int) -> bytes:
    net, subuni = split_port_address(port_address)
    b = bytearray(_hdr(OP_TOD_REQUEST))
    b += bytes(2)          # Filler
    b += bytes(7)          # Spare
    b += bytes([net, 0x00, 1, subuni])  # Net, Command=TodFull, AdCount, Address[0]
    b += bytes(31)
    return bytes(b)


def build_tod_control(port_address: int, command: int = TOD_CTRL_FLUSH) -> bytes:
    net, subuni = split_port_address(port_address)
    b = bytearray(_hdr(OP_TOD_CONTROL))
    b += bytes(2) + bytes(7)
    b += bytes([net, command, subuni])
    return bytes(b)


@dataclass
class TodData:
    port: int
    bind_index: int
    port_address: int
    nak: bool
    uid_total: int
    block_count: int
    uids: list[bytes]


def parse_tod_data(data: bytes) -> TodData | None:
    if len(data) < 28:
        return None
    count = data[27]
    uids = [bytes(data[28 + i * 6: 34 + i * 6]) for i in range(count)
            if len(data) >= 34 + i * 6]
    return TodData(
        port=data[13],
        bind_index=data[20],
        port_address=join_port_address(data[21], data[23]),
        nak=data[22] == 0xFF,
        uid_total=(data[24] << 8) | data[25],
        block_count=data[26],
        uids=uids,
    )


def build_rdm(port_address: int, rdm_without_startcode: bytes) -> bytes:
    net, subuni = split_port_address(port_address)
    b = bytearray(_hdr(OP_RDM))
    b += bytes([0x01, 0x00])  # RdmVer 1.0, Filler
    b += bytes(7)
    b += bytes([net, 0x00, subuni])  # Net, Command=ArProcess, Address
    return bytes(b) + rdm_without_startcode


def parse_rdm(data: bytes) -> tuple[int, bytes] | None:
    if len(data) < 24 + 23:
        return None
    pa = join_port_address(data[21], data[23])
    return pa, data[24:]
