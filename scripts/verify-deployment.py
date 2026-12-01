"""Check anonymous HTTP readiness without prototype or publishing passwords."""

import time
import urllib.error
import urllib.parse
import urllib.request

hostname = "opal-rm-prototype-g4ctcfacdbascugd.uksouth-01.azurewebsites.net"
url = "https://" + hostname + "/search"
deadline = time.monotonic() + 180
last_status = "no response"

while time.monotonic() < deadline:
    try:
        with urllib.request.urlopen(url, timeout=15) as response:
            final_url = urllib.parse.urlsplit(response.geturl())
            body = response.read(1024 * 1024).decode("utf-8", errors="replace")
            last_status = str(response.status)
            if (
                response.status == 200
                and final_url.scheme == "https"
                and final_url.hostname == hostname
                and final_url.path == "/manage-prototype/password"
                and 'type="password"' in body
            ):
                print("Live RM password gate responds; authenticated journeys require a shared password")
                raise SystemExit(0)
    except (urllib.error.URLError, TimeoutError):
        last_status = "HTTP request failed"
    time.sleep(10)

raise RuntimeError("RM password gate readiness failed: " + last_status)
