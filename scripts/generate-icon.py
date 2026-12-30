import struct
from pathlib import Path

size = 32
pixels = bytearray()
for y in range(size - 1, -1, -1):
    for x in range(size):
        accent = (49, 91, 75, 255)
        in_mark = 7 <= x <= 24 and 7 <= y <= 24
        border = in_mark and (x in (7, 8, 23, 24) or y in (7, 8, 23, 24))
        stroke = in_mark and (y in (12, 13, 18, 19) and 12 <= x <= 19)
        red, green, blue, alpha = (255, 255, 255, 255) if border or stroke else accent
        pixels.extend((blue, green, red, alpha))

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
output = Path(__file__).resolve().parents[1] / "src-tauri" / "icons" / "icon.ico"
output.parent.mkdir(parents=True, exist_ok=True)
output.write_bytes(directory + entry + image)
