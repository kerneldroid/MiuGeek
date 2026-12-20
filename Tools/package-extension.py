#!/usr/bin/env python3
"""Build the installable extension ZIP, not a source/repository snapshot."""

import argparse
import json
from pathlib import Path
import re
import stat
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parent.parent
ROOT_FILES = {"manifest.json", "newtab.html", "style.css", "NOTICE.md"}
TREE_FILES = {
    "_locales": {".json"},
    "app": {".js"},
    "assets": {".js", ".png", ".svg", ".txt", ".woff2"},
    "mini-material3": {".js", ".css"},
    "styles": {".css"},
    "widget-api": {".js"},
}
VERSION = re.compile(r"(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)")


def package_version(root):
    def read(path):
        return json.loads((root / path).read_text(encoding="utf-8"))

    manifest = read("MiuGeek/manifest.json")
    version = manifest["version"]
    lock = read("Tools/package-lock.json")
    if not isinstance(version, str) or not VERSION.fullmatch(version) or any(
        int(part) > 65535 for part in version.split(".")
    ) or manifest.get("manifest_version") != 3:
        raise ValueError("Expected a valid three-part version in the MV3 manifest")
    if not (read("Tools/package.json")["version"] == lock["version"] == lock["packages"][""]["version"] == version):
        raise ValueError("Manifest, npm package and lockfile versions must match")
    return version


def source_files(source, root_files):
    roots = [(source / name, {Path(name).suffix}) for name in sorted(root_files)]
    roots.extend((source / dirname, suffixes) for dirname, suffixes in sorted(TREE_FILES.items()))
    for root, suffixes in roots:
        if root.is_symlink() or not root.exists():
            raise ValueError(f"Missing or unsafe extension entry: {root.relative_to(source)}")
        for file in [root] if root.is_file() else sorted(root.rglob("*")):
            relative = file.relative_to(source)
            if file.is_symlink():
                raise ValueError(f"Symbolic link not permitted in extension: {relative}")
            if not file.is_file() or file.suffix not in suffixes or any(part.startswith(".") for part in relative.parts):
                continue
            if not all(re.fullmatch(r"[a-zA-Z0-9_][a-zA-Z0-9_.-]*", part) for part in relative.parts):
                raise ValueError(f"Unsafe extension file name: {relative}")
            yield relative.as_posix(), file


def make_archive(root, destination):
    source = root / "MiuGeek"
    if (source / "manifest.json").is_symlink():
        raise ValueError("Symbolic manifest is not permitted")
    manifest = json.loads((source / "manifest.json").read_text(encoding="utf-8"))
    # These entries disappeared in 0.2.0. Include them only for manifests that use them.
    optional = {value for value in (
        manifest.get("options_ui", {}).get("page"),
        manifest.get("background", {}).get("service_worker"),
    ) if value}
    if not optional <= {"options.html", "worker.js"}:
        raise ValueError("Unexpected optional extension entry")
    entries = dict(source_files(source, ROOT_FILES | optional))
    expected = {
        manifest["chrome_url_overrides"]["newtab"], *optional, *manifest["icons"].values(),
        f'_locales/{manifest["default_locale"]}/messages.json',
    }
    if not expected <= entries.keys():
        raise ValueError("One or more manifest assets are missing")
    if destination.exists() or destination.is_symlink():
        raise ValueError(f"Refusing to overwrite an existing output: {destination}")
    if destination.resolve().is_relative_to(source.resolve()):
        raise ValueError("Output must be outside the extension directory")
    with ZipFile(destination, "x") as archive:
        for name, file in sorted(entries.items()):
            info = ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            info.create_system = 3  # Fixed Unix mode across platforms.
            info.external_attr = (stat.S_IFREG | 0o644) << 16
            archive.writestr(info, file.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=9)
    with ZipFile(destination) as archive:
        if archive.testzip() is not None:
            raise ValueError("Built ZIP did not pass CRC checking")


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--output-dir", type=Path, required=True)
    args.add_argument("--tag", help="Make sure vX.Y.Z names the exact manifest version")
    options = args.parse_args()
    version = package_version(ROOT)
    if options.tag is not None and options.tag != f"v{version}":
        args.error(f"Release tag must be exactly v{version}")
    options.output_dir.mkdir(parents=True, exist_ok=True)
    archive = options.output_dir / f"MiuGeek-{version}-Extension.zip"
    make_archive(ROOT, archive)
    print(archive)


if __name__ == "__main__":
    main()
