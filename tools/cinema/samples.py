"""Optional production-only fetch of CC0 instrument samples. Verify against Git IDs."""

import hashlib
import json
from pathlib import Path
from urllib.parse import quote
from urllib.request import urlopen

data = json.loads(Path(__file__).with_suffix(".json").read_text())
root = Path("samples")
root.mkdir(exist_ok=True)
for path, digest in data["samples"]:
    file = root / Path(path).name
    url = "https://raw.githubusercontent.com/{}/{}/{}".format(data["repo"], data["rev"], quote(path))
    payload = file.read_bytes() if file.exists() else urlopen(url, timeout=60).read()
    if hashlib.sha1(f"blob {len(payload)}\0".encode() + payload).hexdigest() != digest:
        raise ValueError(path)
    file.write_bytes(payload)
    print(file.name, len(payload))
