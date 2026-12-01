"""Read only the safe startup marker from App Service container logs."""

import base64
import datetime
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise RuntimeError("Unexpected publishing endpoint redirect")


profiles = ET.fromstring(os.environ["AZURE_PUBLISH_PROFILE"])
profile = next(
    p for p in profiles.findall("publishProfile")
    if ".scm." in p.get("publishUrl", "")
    and p.get("userName") and p.get("userPWD")
)
publish_url = profile.get("publishUrl")
parsed = urllib.parse.urlsplit(
    publish_url if "://" in publish_url else "https://" + publish_url
)
hostname = "opal-rm-prototype-g4ctcfacdbascugd.scm.uksouth-01.azurewebsites.net"
if parsed.hostname != hostname or parsed.port not in (None, 443):
    raise RuntimeError("Unexpected App Service publishing host")

credentials = (profile.get("userName") + ":" + profile.get("userPWD")).encode()
headers = {"Authorization": "Basic " + base64.b64encode(credentials).decode()}
opener = urllib.request.build_opener(NoRedirect)
base_url = "https://" + hostname + "/api/vfs/LogFiles/"
started_at = datetime.datetime.fromisoformat(os.environ["DEPLOY_STARTED_AT"].replace("Z", "+00:00"))
deadline = time.monotonic() + 180
marker = "prototype-kit-security-startup "

while time.monotonic() < deadline:
    try:
        request = urllib.request.Request(base_url, headers=headers)
        with opener.open(request, timeout=20) as response:
            files = json.load(response)
        candidates = sorted(
            (f for f in files if f.get("name", "").endswith("_default_docker.log")),
            key=lambda f: f.get("mtime", ""), reverse=True
        )[:4]
        for entry in candidates:
            # Construct the same-host URL from the name; never follow log hrefs.
            filename = entry["name"]
            if "/" in filename or "\\" in filename:
                raise RuntimeError("Unexpected log filename")
            request = urllib.request.Request(
                base_url + urllib.parse.quote(filename, safe=""),
                headers={**headers, "Range": "bytes=-1048576"}
            )
            with opener.open(request, timeout=20) as response:
                content = response.read(4 * 1024 * 1024).decode("utf-8", errors="replace")
            for line in content.splitlines():
                if marker not in line:
                    continue
                result = json.loads(line.split(marker, 1)[1])
                checked_at = datetime.datetime.fromisoformat(result["checkedAt"].replace("Z", "+00:00"))
                if checked_at < started_at:
                    continue
                if result["kitVersion"] != "13.20.6" or result["sessionMigration"] not in (
                    "fresh", "archived", "already-current"
                ):
                    raise RuntimeError("Unexpected Kit startup result")
                # Do not copy any other application log contents to CI output.
                print("Verified running Kit 13.20.6; session migration: " + result["sessionMigration"])
                raise SystemExit(0)
    except urllib.error.HTTPError as error:
        if error.code not in (404, 408, 429, 500, 502, 503, 504):
            raise RuntimeError("App Service log access failed: HTTP " + str(error.code)) from None
    time.sleep(10)

raise RuntimeError("No current Kit startup marker found in App Service container logs")
