#!/usr/bin/env python3
"""Inspect local official vote ZIP archives without extracting or changing data."""
import argparse
import hashlib
import json
import struct
import zipfile
import zlib

def inspect(path):
    with open(path, "rb") as raw, zipfile.ZipFile(path) as archive:
        print(json.dumps({"archive": path, "entries": len(archive.infolist()),
                          "sha256": hashlib.file_digest(raw, "sha256").hexdigest()}))
        raw.seek(archive.start_dir)
        for info in archive.infolist():
            header = raw.read(46)
            if len(header) != 46 or header[:4] != b"PK\x01\x02":
                raise ValueError("Invalid central directory header")
            flags = struct.unpack_from("<H", header, 8)[0]
            n, e, c = struct.unpack_from("<HHH", header, 28)
            name = raw.read(n)
            extra = raw.read(e)
            raw.read(c)
            next_entry = raw.tell()
            if name.isascii() and all(32 <= byte < 127 for byte in name):
                continue
            raw.seek(info.header_offset)
            local = raw.read(30)
            if local[:4] != b"PK\x03\x04":
                raise ValueError("Invalid local header")
            local_flags = struct.unpack_from("<H", local, 6)[0]
            local_n = struct.unpack_from("<H", local, 26)[0]
            local_name = raw.read(local_n)
            raw.seek(next_entry)
            unicode_paths = []
            offset = 0
            while offset + 4 <= len(extra):
                kind, size = struct.unpack_from("<HH", extra, offset)
                field = extra[offset + 4:offset + 4 + size]
                if len(field) != size:
                    raise ValueError("Truncated extra field")
                if kind == 0x7075 and size >= 5:
                    unicode_paths.append({"version": field[0],
                        "crc_matches": struct.unpack_from("<I", field, 1)[0] == zlib.crc32(name),
                        "path": field[5:].decode("utf-8", errors="replace")})
                offset += 4 + size
            try:
                utf8 = name.decode("utf-8")
            except UnicodeDecodeError:
                utf8 = None
            print(json.dumps({"raw_hex": name.hex(), "flags": hex(flags),
                "utf8_flag": bool(flags & 0x800), "utf8": utf8,
                "cp437": name.decode("cp437"), "cp850": name.decode("cp850"),
                "latin1": name.decode("latin1"), "local_flags": hex(local_flags),
                "local_name_matches": local_name == name,
                "unicode_paths": unicode_paths}, ensure_ascii=True))

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archives", nargs="+")
    for path in parser.parse_args().archives:
        inspect(path)
