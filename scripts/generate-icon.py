import struct
import zlib
from pathlib import Path

size = 32
rows = []
for y in range(size):
    row = bytearray()
    for x in range(size):
        accent = (49, 91, 75, 255)
        in_mark = 7 <= x <= 24 and 7 <= y <= 24
        border = in_mark and (x in (7, 8, 23, 24) or y in (7, 8, 23, 24))
        stroke = in_mark and (y in (12, 13, 18, 19) and 12 <= x <= 19)
        red, green, blue, alpha = (255, 255, 255, 255) if border or stroke else accent
        row.extend((red, green, blue, alpha))
    rows.append(row)

pixels = b"".join(
    bytes(
        channel
        for x in range(size)
        for channel in (
            row[x * 4 + 2],
            row[x * 4 + 1],
            row[x * 4],
            row[x * 4 + 3],
        )
    )
    for row in reversed(rows)
)
mask = bytes(4 * size)
dib = struct.pack(
    "<IIIHHIIIIII",
    40,
    size,
    size * 2,
    1,
    32,
    0,
    len(pixels),
    0,
    0,
    0,
    0,
)
image = dib + pixels + mask
directory = struct.pack("<HHH", 0, 1, 1)
entry = struct.pack("<BBBBHHII", size, size, 0, 0, 1, 32, len(image), 22)
icons = Path(__file__).resolve().parents[1] / "src-tauri" / "icons"
icons.mkdir(parents=True, exist_ok=True)
(icons / "icon.ico").write_bytes(directory + entry + image)

def png_chunk(kind, data):
    chunk = kind + data
    return struct.pack(">I", len(data)) + chunk + struct.pack(">I", zlib.crc32(chunk) & 0xFFFFFFFF)

png = b"\x89PNG\r\n\x1a\n"
png += png_chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
png += png_chunk(b"IDAT", zlib.compress(b"".join(b"\0" + bytes(row) for row in rows)))
png += png_chunk(b"IEND", b"")
(icons / "icon.png").write_bytes(png)
