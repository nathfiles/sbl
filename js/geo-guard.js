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

  function renderBlank() {
    function applyBlankScreen() {
      document.title = "";
      var links = document.querySelectorAll('link[rel="stylesheet"], style:not(#sbl-geo-hide)');
      for (var i = 0; i < links.length; i++) {
        if (links[i].parentNode) links[i].parentNode.removeChild(links[i]);
      }

      if (document.body) {
        document.body.innerHTML = "";
        document.body.style.cssText = "margin:0;padding:0;min-height:100vh;background:#ffffff;";
      }
    }

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", applyBlankScreen, { once: true });
    } else {
      applyBlankScreen();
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
      if (!loc || isOdishaLocation(loc)) {
        clearSessionCache();
        renderBlank();
        return;
      }

      setSessionCache();
      allowAccess();
    })
    .catch(function () {
      clearSessionCache();
      renderBlank();
    });
})();
