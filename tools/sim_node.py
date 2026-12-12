#!/usr/bin/env python3
"""Simulierter 4-Port-Art-Net-Node mit RDM-Geräten – zum Testen ohne echte Hardware.

Start (auf dem gleichen Rechner):
    python3 tools/sim_node.py --ip 127.0.0.2 --controller 127.0.0.1
    python3 -m dmxrdm --bind 127.0.0.1 --broadcast 127.0.0.2
"""
import argparse
import os
import socket
import struct
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dmxrdm import artnet, rdm  # noqa: E402

PERS = {  # Modell -> Liste (Footprint, Name, Slots)
    "Spot 300": [(16, "16ch Standard", [(0x0101, 0), (0x0101, 1), (0x0102, 0), (0x0102, 1), (0x0503, 0),
                                       (0x0201, 0), (0x0301, 0), (0x0302, 0), (0x0303, 0), (0x0405, 0),
                                       (0x0402, 0), (0x0404, 0), (0x0001, 0), (0x0001, 1), (0x0502, 0),
                                       (0xFFFF, 0)]),
                 (12, "12ch Basic", [(0x0101, 0), (0x0102, 0), (0x0503, 0), (0x0201, 0), (0x0301, 0),
                                     (0x0302, 0), (0x0303, 0), (0x0405, 0), (0x0402, 0), (0x0404, 0),
                                     (0x0001, 0), (0x0502, 0)])],
    "Par RGBW": [(4, "4ch RGBW", [(0x0205, 0), (0x0206, 0), (0x0207, 0), (0x0212, 0)]),
                 (8, "8ch RGBW+Dim", [(0x0001, 0), (0x0205, 0), (0x0206, 0), (0x0207, 0), (0x0212, 0),
                                      (0x0404, 0), (0x0502, 0), (0x0503, 0)])],
}


class Fixture:
    def __init__(self, uid, model, addr, pers=1, label=""):
        self.uid, self.model, self.addr, self.pers, self.label = uid, model, addr, pers, label
        self.identify = 0
        self.hours = 1234
        self.temp = 412  # 41.2 °C (Prefix deci)

    @property
    def footprint(self):
        return PERS[self.model][self.pers - 1][0]

    def handle(self, cc, pid, pd):
        """-> (resp_type, pd)"""
        G = cc == rdm.CC_GET
        ack = rdm.RESP_ACK
        if pid == rdm.SUPPORTED_PARAMETERS and G:
            pids = [rdm.DEVICE_MODEL_DESCRIPTION, rdm.MANUFACTURER_LABEL, rdm.DEVICE_LABEL,
                    rdm.DMX_PERSONALITY, rdm.DMX_PERSONALITY_DESCRIPTION, rdm.SLOT_INFO,
                    rdm.SENSOR_DEFINITION, rdm.SENSOR_VALUE, rdm.DEVICE_HOURS, rdm.LAMP_HOURS,
                    rdm.PAN_INVERT, 0x8001]
            return ack, b"".join(struct.pack(">H", p) for p in pids)
        if pid == rdm.DEVICE_INFO and G:
            return ack, struct.pack(">HHHIHBBHHB", 0x0100, 0x0042, 0x0102 if "Spot" in self.model else 0x0101,
                                    0x01020304, self.footprint, self.pers, len(PERS[self.model]),
                                    self.addr, 0, 1)
        if pid == rdm.MANUFACTURER_LABEL and G:
            return ack, b"SimLight"
        if pid == rdm.DEVICE_MODEL_DESCRIPTION and G:
            return ack, self.model.encode()
        if pid == rdm.SOFTWARE_VERSION_LABEL and G:
            return ack, b"v1.2.3-sim"
        if pid == rdm.DEVICE_LABEL:
            if G:
                return ack, self.label.encode()
            self.label = pd.decode("latin-1")
            return ack, b""
        if pid == rdm.DMX_START_ADDRESS:
            if G:
                return ack, struct.pack(">H", self.addr)
            a = struct.unpack(">H", pd)[0]
            if not 1 <= a <= 512:
                return rdm.RESP_NACK, struct.pack(">H", 6)
            self.addr = a
            return ack, b""
        if pid == rdm.DMX_PERSONALITY:
            if G:
                return ack, bytes([self.pers, len(PERS[self.model])])
            if not 1 <= pd[0] <= len(PERS[self.model]):
                return rdm.RESP_NACK, struct.pack(">H", 6)
            self.pers = pd[0]
            return ack, b""
        if pid == rdm.DMX_PERSONALITY_DESCRIPTION and G:
            fp, name, _ = PERS[self.model][pd[0] - 1]
            return ack, bytes([pd[0]]) + struct.pack(">H", fp) + name.encode()
        if pid == rdm.SLOT_INFO and G:
            slots = PERS[self.model][self.pers - 1][2]
            out = b""
            for i, (label, fine) in enumerate(slots):
                out += struct.pack(">HBH", i, 1 if fine else 0, (i - 1) if fine else label)
            return ack, out
        if pid == rdm.SENSOR_DEFINITION and G:
            return ack, struct.pack(">BBBBhhhhB", 0, 0, 1, 1, -400, 1500, 0, 600, 3) + b"LED Temp"
        if pid == rdm.SENSOR_VALUE and G:
            return ack, struct.pack(">Bhhhh", 0, self.temp, 300, 455, 0)
        if pid == rdm.DEVICE_HOURS and G:
            return ack, struct.pack(">I", self.hours)
        if pid == rdm.LAMP_HOURS and G:
            return rdm.RESP_ACK_TIMER, struct.pack(">H", 2)  # testet ACK_TIMER
        if pid == rdm.QUEUED_MESSAGE and G:
            return ack, struct.pack(">I", 777), rdm.LAMP_HOURS
        if pid == rdm.PAN_INVERT:
            return (ack, b"\x00") if G else (ack, b"")
        if pid == rdm.IDENTIFY_DEVICE:
            if G:
                return ack, bytes([self.identify])
            self.identify = pd[0]
            print(f"  [{rdm.uid_str(self.uid)}] IDENTIFY {'AN' if pd[0] else 'AUS'}")
            return ack, b""
        if pid == rdm.RESET_DEVICE and not G:
            return ack, b""
        return rdm.RESP_NACK, struct.pack(">H", 0)


def rig_from_csv(path, no_rdm, off_circuits, wrong, missing):
    """Rig aus einer Patch-CSV nachbauen (Universum 1 -> Port 0). Fehler gezielt einbauen."""
    import csv
    rows = list(csv.DictReader(open(path, encoding="utf-8-sig"), delimiter=";"))
    ports = {0: [], 1: [], 2: [], 3: []}
    for i, r in enumerate(rows):
        model, fid = r["Lampe"], int(r["FID"])
        if any(n.lower() in model.lower() for n in no_rdm) or r.get("Strom", "") in off_circuits or fid in missing:
            continue
        u, a = (int(x) for x in r["Adresse"].split("."))
        fp = int(r.get("Kanäle") or 1)
        if model not in PERS:
            base = [0x0001, 0x0205, 0x0206, 0x0207, 0x0212, 0x0404] if "RGB" in model else [0x0001, 0x0212, 0x0211, 0x0404]
            PERS[model] = [(fp, f"{fp}ch", [(x, 0) for x in (base + [0xFFFF] * fp)[:fp]]),
                           (fp + 4, f"{fp + 4}ch erweitert", [(x, 0) for x in (base + [0xFFFF] * (fp + 4))[:fp + 4]])]
        if fid in wrong:
            a = wrong[fid]
        ports.setdefault(u - 1, []).append(Fixture(bytes.fromhex("5347%08x" % (0x100000 + fid)), model, a, 1, ""))
    return ports


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ip", default="127.0.0.2")
    ap.add_argument("--controller", default="127.0.0.1")
    ap.add_argument("--rig", help="Patch-CSV (FID;Lampe;Mode;Adresse;Kanäle;Strom) als Rig nachbauen")
    ap.add_argument("--no-rdm", action="append", default=[], help="Lampentyp ohne RDM (Teil des Namens)")
    ap.add_argument("--off", action="append", default=[], help="Stromkreis ohne Strom, z. B. 'B2 Output-4'")
    ap.add_argument("--wrong", action="append", default=[], help="FID:Adresse falsch adressiert, z. B. 13:141")
    ap.add_argument("--missing", action="append", type=int, default=[], help="FID ohne Daten/Strom")
    a = ap.parse_args()

    ports = {0: [Fixture(bytes.fromhex("5349000000a1"), "Spot 300", 1, 1, "Spot SL"),
                 Fixture(bytes.fromhex("5349000000a2"), "Spot 300", 17, 1, "Spot SR"),
                 Fixture(bytes.fromhex("5349000000a3"), "Spot 300", 30, 1, "")],  # Konflikt mit a2!
             1: [Fixture(bytes.fromhex("5349000000b%d" % i), "Par RGBW", 1 + (i - 1) * 4, 1) for i in range(1, 7)],
             2: [], 3: []}
    if a.rig:
        ports = rig_from_csv(a.rig, a.no_rdm, a.off, {int(x.split(":")[0]): int(x.split(":")[1]) for x in a.wrong},
                             set(a.missing))
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    s.bind((a.ip, artnet.ARTNET_PORT))
    print(f"Sim-Node 'Netron EP4 (Sim)' auf {a.ip}, Ports 0–3")
    last_dmx = {}

    def reply_poll(to):
        b = bytearray(239)
        b[0:8] = artnet.HEADER
        struct.pack_into("<H", b, 8, artnet.OP_POLL_REPLY)
        b[10:14] = bytes(int(x) for x in a.ip.split("."))
        struct.pack_into("<H", b, 14, 6454)
        b[23] = 0x02  # RDM-fähig
        struct.pack_into("<H", b, 24, 0x4F42)
        b[26:26 + 15] = b"Netron EP4 Sim\x00"
        b[44:44 + 20] = b"Obsidian Netron EP4\x00"
        b[108:120] = b"#0001 [0000]"
        b[173] = 4
        b[174:178] = bytes([0x80] * 4)
        b[182:186] = bytes([0x80] * 4)
        b[190:194] = bytes([0, 1, 2, 3])
        b[200] = 0x00
        b[201:207] = bytes.fromhex("0050c2aabbcc")
        s.sendto(bytes(b), (to, 6454))

    def send_tod(pa, to):
        uids = [f.uid for f in ports.get(pa, [])]
        b = bytearray(artnet._hdr(artnet.OP_TOD_DATA))
        b += bytes([1, (pa % 4) + 1]) + bytes(6) + bytes([1, pa >> 8, 0, pa & 0xFF])
        b += struct.pack(">H", len(uids)) + bytes([0, len(uids)]) + b"".join(uids)
        s.sendto(bytes(b), (to, 6454))

    while True:
        data, addr = s.recvfrom(2048)
        op = artnet.parse_opcode(data)
        if op == artnet.OP_POLL:
            reply_poll(addr[0])
        elif op == artnet.OP_DMX:
            pa, seq, vals = artnet.parse_dmx(data)
            nz = sum(1 for v in vals if v)
            if last_dmx.get(pa) != nz:
                last_dmx[pa] = nz
                print(f"  DMX U{pa}: {nz} Kanäle > 0, Kanal1-8 = {list(vals[:8])}")
        elif op in (artnet.OP_TOD_REQUEST, artnet.OP_TOD_CONTROL):
            pa = (data[21] << 8) | (data[24] if op == artnet.OP_TOD_REQUEST else data[23])
            time.sleep(0.2)
            send_tod(pa, addr[0])
        elif op == artnet.OP_RDM:
            pa, payload = artnet.parse_rdm(data)
            req = rdm.parse_message(payload)
            if not req or not req.checksum_ok:
                print("  RDM: ungültiges Paket/Checksumme")
                continue
            for f in ports.get(pa, []):
                if req.dest in (f.uid, rdm.BROADCAST_UID):
                    res = f.handle(req.cc, req.pid, req.pd)
                    rtype, pd = res[0], res[1]
                    rpid = res[2] if len(res) > 2 else req.pid
                    if req.dest == rdm.BROADCAST_UID:
                        continue
                    msg_len = 24 + len(pd)
                    body = bytes([0xCC, 0x01, msg_len]) + req.src + f.uid + bytes([req.tn, rtype, 0]) \
                        + struct.pack(">HBHB", req.sub_device, req.cc + 1, rpid, len(pd)) + pd
                    full = body + struct.pack(">H", rdm.checksum(body))
                    s.sendto(artnet.build_rdm(pa, full[1:]), addr)


if __name__ == "__main__":
    main()
