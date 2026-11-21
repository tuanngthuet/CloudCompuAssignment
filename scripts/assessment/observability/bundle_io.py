"""Pack and extract private runner artifacts without shell-quoted Python snippets."""

import hashlib
import io
import json
from pathlib import Path
import sys
import tarfile


def pack(bindings_path: Path, archive_path: Path) -> None:
    bindings = json.loads(bindings_path.read_text(encoding="utf-8-sig"))
    hashes = {}
    with tarfile.open(archive_path, "w:gz") as archive:
        for name, source in bindings.items():
            if Path(name).name != name or name == "hashes.json":
                raise ValueError(f"Invalid bundle entry: {name}")
            path = Path(source)
            hashes[name] = hashlib.sha256(path.read_bytes()).hexdigest()
            archive.add(path, arcname=name)
        data = json.dumps(hashes).encode("utf-8")
        info = tarfile.TarInfo("hashes.json")
        info.size = len(data)
        archive.addfile(info, io.BytesIO(data))


def extract(archive_path: Path, output_path: Path) -> None:
    with tarfile.open(archive_path) as archive:
        archive.extractall(output_path, filter="data")


if __name__ == "__main__":
    if len(sys.argv) != 4 or sys.argv[1] not in {"pack", "extract"}:
        raise SystemExit("Usage: bundle_io.py pack|extract <source> <destination>")
    action, source, destination = sys.argv[1:]
    (pack if action == "pack" else extract)(Path(source), Path(destination))
