(function () {
  var CACHE_KEY = "sbl_geo_verified_until";
  var CACHE_TTL_MS = 60 * 1000;
  var TIMEOUT_MS = 3500;

  var PROVIDERS = [
    {
      url: "https://get.geojs.io/v1/ip/geo.json",
      parse: function (d) {
        return {
          countryCode: d && d.country_code,
          region: d && d.region,
          regionCode: ""
        };
      }
    },
    {
      url: "https://ipwho.is/",
      parse: function (d) {
        if (!d || d.success === false) return null;
        return {
          countryCode: d.country_code,
          region: d.region,
          regionCode: d.region_code
        };
      }
    },
    {
      url: "https://freeipapi.com/api/json",
      parse: function (d) {
        return {
          countryCode: d && d.countryCode,
          region: d && d.regionName,
          regionCode: d && d.regionCode
        };
      }
    },
    {
      url: "https://ipinfo.io/json",
      parse: function (d) {
        return {
          countryCode: d && d.country,
          region: d && d.region,
          regionCode: ""
        };
      }
    }
  ];

  function removePreHide() {
    var hideStyle = document.getElementById("sbl-geo-hide");
    if (hideStyle && hideStyle.parentNode) {
      hideStyle.parentNode.removeChild(hideStyle);
    }
  }

  function allowAccess() {
    removePreHide();
  }

  function renderBlocked(titleText, detailText) {
    function applyBlockScreen() {
      try {
        document.title = "Access Unavailable";
        var links = document.querySelectorAll('link[rel="stylesheet"], style:not(#sbl-geo-hide)');
        for (var i = 0; i < links.length; i++) {
          if (links[i].parentNode) links[i].parentNode.removeChild(links[i]);
        }

        if (document.body) {
          document.body.innerHTML = "";
          document.body.style.cssText =
            "margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;" +
            "background:#0f172a;color:#e2e8f0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;padding:24px;";

          var card = document.createElement("main");
          card.setAttribute("role", "alert");
          card.style.cssText =
            "max-width:460px;width:100%;background:#1e293b;border:1px solid #334155;" +
            "border-radius:16px;padding:32px 28px;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,.35);";

          var h1 = document.createElement("h1");
          h1.textContent = titleText;
          h1.style.cssText = "margin:0 0 12px;font-size:22px;font-weight:700;color:#ffffff;";

          var p = document.createElement("p");
          p.textContent = detailText;
          p.style.cssText = "margin:0;font-size:14px;line-height:1.6;color:#cbd5e1;";

          card.appendChild(h1);
          card.appendChild(p);
          document.body.appendChild(card);
        }
      } finally {
        removePreHide();
      }
    }

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", applyBlockScreen, { once: true });
    } else {
      applyBlockScreen();
    }
  }

  function isOdishaLocation(loc) {
    var country = String(loc.countryCode || "").trim();
    var region = String(loc.region || "").trim();
    var regionCode = String(loc.regionCode || "").trim();

    if (/odisha|orissa/i.test(region)) {
      return true;
    }

    if (/^(in|ind)$/i.test(country) && /^(or|od|in-or|in-od)$/i.test(regionCode)) {
      return true;
    }

    return false;
  }

  function fetchWithTimeout(url, timeoutMs) {
    if (typeof AbortController !== "undefined") {
      var controller = new AbortController();
      var timer = setTimeout(function () {
        controller.abort();
      }, timeoutMs);
      return fetch(url, { signal: controller.signal, cache: "no-store" })
        .finally(function () {
          clearTimeout(timer);
        });
    }
    return fetch(url, { cache: "no-store" });
  }

  async function detectLocation() {
    for (var i = 0; i < PROVIDERS.length; i++) {
      var provider = PROVIDERS[i];
      try {
        var res = await fetchWithTimeout(provider.url, TIMEOUT_MS);
        if (!res.ok) continue;
        var data = await res.json();
        var parsed = provider.parse(data);
        if (!parsed) continue;

        var hasCountry = String(parsed.countryCode || "").trim().length > 0;
        var hasRegion =
          String(parsed.region || "").trim().length > 0 ||
          String(parsed.regionCode || "").trim().length > 0;

        if (hasCountry && hasRegion) {
          return parsed;
        }
      } catch (err) {
        // Try next GeoIP provider
      }
    }
    return null;
  }

  function checkSessionCache() {
    try {
      var until = Number(sessionStorage.getItem(CACHE_KEY) || "0");
      return until > Date.now();
    } catch (e) {
      return false;
    }
  }

  function setSessionCache() {
    try {
      sessionStorage.setItem(CACHE_KEY, String(Date.now() + CACHE_TTL_MS));
    } catch (e) {
      // Ignore storage failures
    }
  }

  function clearSessionCache() {
    try {
      sessionStorage.removeItem(CACHE_KEY);
    } catch (e) {
      // Ignore storage failures
    }
  }

  if (checkSessionCache()) {
    allowAccess();
    return;
  }

  detectLocation()
    .then(function (loc) {
      if (!loc) {
        clearSessionCache();
        renderBlocked(
          "Region Verification Required",
          "Unable to verify your location. Please disable content blockers or check your connection and reload."
        );
        return;
      }

      if (isOdishaLocation(loc)) {
        clearSessionCache();
        renderBlocked(
          "Access Unavailable",
          "This website is not available in Odisha."
        );
        return;
      }

      setSessionCache();
      allowAccess();
    })
    .catch(function () {
      clearSessionCache();
      renderBlocked(
        "Region Verification Required",
        "Unable to verify your location. Please disable content blockers or check your connection and reload."
      );
    });
})();
