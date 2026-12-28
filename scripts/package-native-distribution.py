"""Package the generated native CSS and static assets as a deterministic ZIP."""

import argparse
from hashlib import sha256
from pathlib import Path
import re
from subprocess import check_output
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parent.parent
COMMON_DOCS = ("ACCESSIBILITY.md", "NATIVE_CSS.md")
CANDIDATE_DOCS = {
    "1.0.0-rc.2": ("LIVE_PSI_RELEASE_CANDIDATE.md", "PERFORMANCE.md", "RC2_STATIC_ASSETS.md", "REAL_LIBRARY_TRIAL.md"),
    "1.0.0-rc.3": ("LIVE_OMEGA_RELEASE_CANDIDATE.md", "RC3_STATIC_ASSETS.md"),
    "1.0.0-rc.4": ("RC4_CORRECTIVE_CANDIDATE.md", "RC3_STATIC_ASSETS.md"),
}
STATIC_ASSET = re.compile(r"assets/[a-z-]+\.(?:svg|webp)")
IMAGE_DATA = re.compile(r"data:image/(?:svg\+xml|webp);base64,[a-z0-9+/=]+", re.I)


def check_css(contents, version, packaged_assets=None):
    css = contents.decode()
    if f"RetroFin CSS v{version}" not in css or re.search(
        r"@import\b|/_retrofin/|/Items/|https?://", css, re.I
    ):
        raise ValueError("A stylesheet contains an invalid release marker or runtime reference")
    for value in re.findall(r"url\(([^)]+)\)", css):
        url = value.strip("\"'")
        if IMAGE_DATA.fullmatch(url):
            continue
        if packaged_assets is None or not url.startswith("./") or url[2:] not in packaged_assets:
            raise ValueError("The archive would contain a stylesheet with an unresolved asset")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("version", choices=CANDIDATE_DOCS)
    args = parser.parse_args()
    version = args.version
    build = ROOT / "dist" / "retrofin-css" / f"v{version}"
    static = ROOT / "distribution" / f"v{version}"
    asset_paths = {
        str(asset.relative_to(static))
        for asset in (static / "assets").iterdir()
        if asset.is_file() and STATIC_ASSET.fullmatch(str(asset.relative_to(static)))
    }
    files = {f"static/{asset}": (static / asset).read_bytes() for asset in asset_paths}
    sheets = sorted(static.glob("*.css"))
    for stylesheet in sheets:
        hosted = stylesheet.read_bytes()
        check_css(hosted, version, asset_paths)
        files[f"static/{stylesheet.name}"] = hosted
        for filename in (stylesheet.name, f"{stylesheet.stem}.min.css"):
            contents = (build / filename).read_bytes()
            check_css(contents, version)
            files[filename] = contents
    shared_docs = ("ACCESSIBILITY.md",) if version == "1.0.0-rc.4" else COMMON_DOCS
    for name in (*shared_docs, *CANDIDATE_DOCS[version]):
        path = f"docs/{name}"
        if version == "1.0.0-rc.2" and name == "NATIVE_CSS.md":
            # Keep the RC2 install guide pinned to its own stylesheet.
            files[path] = check_output(["git", "show", f"42c2d194a28520111af6142eca6e03b17eb2fe37:{path}"], cwd=ROOT)
        else:
            files[path] = (ROOT / path).read_bytes()
    if version == "1.0.0-rc.2":
        handoff = "native-css/assets/CE-24-STATIC-HANDOFF.md"
        files[handoff] = (ROOT / handoff).read_bytes()
    files["SHA256SUMS"] = "".join(
        f"{sha256(contents).hexdigest()}  {path}\n" for path, contents in sorted(files.items())
    ).encode()
    prefix = f"retrofin-native-css-v{version}"
    archive = build.parent / f"{prefix}.zip"
    with ZipFile(archive, "w", compression=ZIP_DEFLATED, compresslevel=6) as result:
        for path, contents in sorted(files.items()):
            entry = ZipInfo(f"{prefix}/{path}")
            entry.external_attr = 0o100644 << 16
            result.writestr(entry, contents, compress_type=ZIP_DEFLATED, compresslevel=6)
    with ZipFile(archive) as result:
        if result.testzip() or any(result.read(f"{prefix}/{path}") != data for path, data in files.items()):
            raise ValueError("The packaged bytes did not match the verified source files")
    print(f"{archive.relative_to(ROOT)} ({len(files)} verified files)")


if __name__ == "__main__":
    main()
