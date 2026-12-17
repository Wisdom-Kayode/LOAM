"""Add the LOAM permissions and callbacks to freshly generated Flutter runners."""
from pathlib import Path
import plistlib
import xml.etree.ElementTree as ET

android = Path("android/app/src/main/AndroidManifest.xml")
if android.exists():
    namespace = "http://schemas.android.com/apk/res/android"
    ET.register_namespace("android", namespace)

    def attr(name):
        return f"{{{namespace}}}{name}"

    tree = ET.parse(android)
    manifest = tree.getroot()
    for name in ("android.permission.INTERNET", "android.permission.RECORD_AUDIO"):
        if not any(item.get(attr("name")) == name for item in manifest.findall("uses-permission")):
            manifest.insert(0, ET.Element("uses-permission", {attr("name"): name}))
    application = manifest.find("application")
    if application is None:
        raise RuntimeError("Flutter Android application is missing")
    application.set(attr("label"), "LOAM Preview")
    application.set(attr("allowBackup"), "false")
    activity = application.find("activity")
    if activity is None:
        raise RuntimeError("Flutter Android activity is missing")
    if not any(item.get(attr("name")) == "flutter_deeplinking_enabled" for item in activity.findall("meta-data")):
        ET.SubElement(activity, "meta-data", {attr("name"): "flutter_deeplinking_enabled", attr("value"): "false"})
    if not any(item.get(attr("scheme")) == "app.loamstudio" for item in activity.findall("intent-filter/data")):
        callback = ET.SubElement(activity, "intent-filter")
        ET.SubElement(callback, "action", {attr("name"): "android.intent.action.VIEW"})
        for category in ("DEFAULT", "BROWSABLE"):
            ET.SubElement(callback, "category", {attr("name"): f"android.intent.category.{category}"})
        ET.SubElement(callback, "data", {attr("scheme"): "app.loamstudio", attr("host"): "auth-callback"})
    tree.write(android, encoding="utf-8", xml_declaration=True)

ios = Path("ios/Runner/Info.plist")
if ios.exists():
    data = plistlib.loads(ios.read_bytes())
    data["CFBundleDisplayName"] = "LOAM Preview"
    data["NSMicrophoneUsageDescription"] = "Record voice ideas in your LOAM workspace."
    data["FlutterDeepLinkingEnabled"] = False
    url_types = data.setdefault("CFBundleURLTypes", [])
    if not any("app.loamstudio" in item.get("CFBundleURLSchemes", []) for item in url_types):
        url_types.append({"CFBundleURLName": "LOAM sign in", "CFBundleURLSchemes": ["app.loamstudio"]})
    ios.write_bytes(plistlib.dumps(data, sort_keys=False))
