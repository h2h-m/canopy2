/* Canopy PWA — 오프라인 셸 + 동일 출처 자산 캐시 (CDN은 온라인 최초 로드 후 런타임 캐시) */
const SHELL_CACHE = "canopy-shell-v20250327c";
const RUNTIME_CACHE = "canopy-runtime-v20250327c";

const PRECACHE_REL = [
  "index.html",
  "data/default-canopy-pack.json",
  "canopy_home_clean_icons_only/code.html",
  "canopy_edit_unified/code.html",
  "canopy_card_unified/code.html",
  "canopy_mindmap_unified/code.html",
  "reference.html",
  "canopy-db.js",
  "app-common.js",
  "clinical-demo-seed.js",
  "manifest.json",
  "canopy-pwa.css",
  "icons/icon.svg",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "sw.js",
];

function scopeBase() {
  return self.registration.scope;
}

function absUrl(rel) {
  return new URL(rel, scopeBase()).href;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        Promise.all(
          PRECACHE_REL.map((rel) => {
            const u = absUrl(rel);
            return fetch(u, { cache: "reload" })
              .then((res) => {
                if (res.ok) return cache.put(u, res);
              })
              .catch(() => {});
          })
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((k) => {
            if (k !== SHELL_CACHE && k !== RUNTIME_CACHE) return caches.delete(k);
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

function isSameOriginJsNoQuery(request) {
  try {
    const u = new URL(request.url);
    if (u.origin !== self.location.origin) return null;
    const path = u.pathname;
    if (
      path.endsWith("/app-common.js") ||
      path.endsWith("/clinical-demo-seed.js") ||
      path.endsWith("/canopy-db.js")
    ) {
      return u.origin + path;
    }
  } catch (e) {
    /* ignore */
  }
  return null;
}

function isCdnAsset(url) {
  const h = url.hostname;
  return (
    h.includes("tailwindcss.com") ||
    h.includes("fonts.googleapis.com") ||
    h.includes("fonts.gstatic.com") ||
    h.includes("unpkg.com")
  );
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  const shellKey = isSameOriginJsNoQuery(req);
  if (shellKey) {
    /* 동일 출처 JS는 캐시 우선이면 병합/저장 로직이 오래된 채로 고착될 수 있어 네트워크 우선 + 성공 시 캐시 갱신 */
    event.respondWith(
      fetch(req, { cache: "reload" })
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((c) => c.put(shellKey, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(shellKey))
    );
    return;
  }

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(SHELL_CACHE).then((c) => c.put(req, copy)).catch(() => {});
          return res;
        })
        .catch(() =>
          caches.match(req).then((hit) => {
            if (hit) return hit;
            return caches.match(absUrl("index.html"));
          })
        )
    );
    return;
  }

  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req).then((hit) => {
        if (hit) return hit;
        return fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        });
      })
    );
    return;
  }

  if (isCdnAsset(url)) {
    event.respondWith(
      caches.open(RUNTIME_CACHE).then((cache) =>
        fetch(req)
          .then((res) => {
            if (res.ok) cache.put(req, res.clone());
            return res;
          })
          .catch(() => cache.match(req))
      )
    );
  }
});
