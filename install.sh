#!/usr/bin/env bash
set -euo pipefail

# Refined Jellyfin — Fresh Installer
# Pulls refined.css via jsDelivr (@import) and installs the 5 companion scripts
# directly from GitHub into Jellyfin's JavaScript Injector plugin config.
#
# Usage:
#   ./install.sh /path/to/jellyfin/config [--ref main] [--override-css /path/to/custom.css] [--login-disclaimer "text"]

CONFIG_DIR="${1:-}"
if [[ -z "$CONFIG_DIR" ]]; then
  echo "Usage: $0 <jellyfin-config-dir> [--ref main] [--override-css FILE] [--login-disclaimer TEXT]" >&2
  exit 1
fi
shift

REF="main"
OVERRIDE_CSS=""
LOGIN_DISCLAIMER=""
REPO="koltensaccount/refined-jellyfin"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --ref) REF="$2"; shift 2 ;;
    --override-css) OVERRIDE_CSS="$2"; shift 2 ;;
    --login-disclaimer) LOGIN_DISCLAIMER="$2"; shift 2 ;;
    *) echo "Unknown argument: $1" >&2; exit 1 ;;
  esac
done

BRANDING_XML="$CONFIG_DIR/config/branding.xml"
JS_INJECTOR_XML="$CONFIG_DIR/plugins/configurations/Jellyfin.Plugin.JavaScriptInjector.xml"

RAW_BASE="https://raw.githubusercontent.com/$REPO/$REF"
CSS_IMPORT="@import url('https://cdn.jsdelivr.net/gh/$REPO@$REF/refined.css');"

mkdir -p "$(dirname "$BRANDING_XML")" "$(dirname "$JS_INJECTOR_XML")"

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

echo "Fetching script manifest from $RAW_BASE/scripts/manifest.json ..."
curl -fsSL "$RAW_BASE/scripts/manifest.json" -o "$TMP_DIR/manifest.json"

python3 - "$BRANDING_XML" "$JS_INJECTOR_XML" "$TMP_DIR/manifest.json" "$RAW_BASE" "$CSS_IMPORT" "$OVERRIDE_CSS" "$LOGIN_DISCLAIMER" <<'PY'
import json, sys, urllib.request, xml.etree.ElementTree as ET
from pathlib import Path

branding_path, js_path, manifest_path, raw_base, css_import, override_css_path, disclaimer = sys.argv[1:8]

# 1. Write fresh branding.xml
custom_css = css_import + "\n"
if override_css_path:
    custom_css += "\n" + Path(override_css_path).read_text().strip() + "\n"

b_root = ET.Element("BrandingOptions")
ET.SubElement(b_root, "LoginDisclaimer").text = disclaimer
ET.SubElement(b_root, "CustomCss").text = custom_css
ET.SubElement(b_root, "SplashscreenEnabled").text = "false"
ET.indent(b_root, space="  ")
ET.ElementTree(b_root).write(branding_path, encoding="utf-8", xml_declaration=True)
print(f"Wrote fresh {branding_path}")

# 2. Fetch scripts from GitHub and write fresh Jellyfin.Plugin.JavaScriptInjector.xml
manifest = json.loads(Path(manifest_path).read_text())

j_root = ET.Element(
    "PluginConfiguration",
    {
        "xmlns:xsi": "http://www.w3.org/2001/XMLSchema-instance",
        "xmlns:xsd": "http://www.w3.org/2001/XMLSchema",
    },
)
scripts_el = ET.SubElement(j_root, "CustomJavaScripts")
for item in manifest:
    url = f"{raw_base}/{item['file']}"
    print(f"Fetching {url} ...")
    with urllib.request.urlopen(url, timeout=20) as resp:
        code = resp.read().decode("utf-8")
    entry = ET.SubElement(scripts_el, "CustomJavaScriptEntry")
    ET.SubElement(entry, "Name").text = item["name"]
    ET.SubElement(entry, "Script").text = code
    ET.SubElement(entry, "Src").text = ""
    ET.SubElement(entry, "Module").text = "true" if item.get("module") else "false"
    ET.SubElement(entry, "Enabled").text = "true" if item.get("enabled", True) else "false"
    ET.SubElement(entry, "RequiresAuthentication").text = "true" if item.get("requiresAuth") else "false"

ET.SubElement(j_root, "PluginJavaScripts")
ET.SubElement(j_root, "DisableScriptInjectionMiddleware").text = "false"
ET.SubElement(j_root, "AllowExternalScriptUrls").text = "false"
ET.indent(j_root, space="  ")
ET.ElementTree(j_root).write(js_path, encoding="utf-8", xml_declaration=True)
print(f"Wrote fresh {js_path} with {len(manifest)} scripts")
PY

echo "Done! Restart Jellyfin and hard-refresh your browser (Cmd+Shift+R / Ctrl+Shift+R)."
