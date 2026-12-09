const CACHE_NAME = "caa-es-pwa-v2";
const APP_ROOT_URL = new URL("./", self.location.href).href;
const APP_SHELL_URL = new URL("./index.html", self.location.href).href;
const UPDATE_CHECK_PARAM = "__caa_update_check";
const STATIC_ASSETS = [
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
];

function getAppAssets(html) {
  const assets = new Set();
  const references = html.matchAll(/(?:src|href)=["']([^"']+)["']/g);

  for (const [, reference] of references) {
    const url = new URL(reference, APP_SHELL_URL);
    if (
      url.origin === self.location.origin &&
      /\.(?:js|css)$/.test(url.pathname)
    ) {
      assets.add(url.href);
    }
  }

  return [...assets];
}

async function cacheResponse(cache, request, response) {
  if (response.ok && response.type === "basic") {
    try {
      await cache.put(request, response.clone());
    } catch (error) {
      console.warn("No se pudo guardar un recurso en caché:", error);
    }
  }
}

async function getOfflineDocument(request) {
  try {
    return (
      (await caches.match(request)) ??
      (await caches.match(APP_SHELL_URL)) ??
      (await caches.match(APP_ROOT_URL)) ??
      new Response("Sin conexión y aplicación no disponible en caché", {
        status: 503,
        statusText: "Service Unavailable",
      })
    );
  } catch (error) {
    console.warn("No se pudo leer la caché de la aplicación:", error);
    return new Response("Sin conexión y aplicación no disponible en caché", {
      status: 503,
      statusText: "Service Unavailable",
    });
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const response = await fetch(APP_SHELL_URL, { cache: "no-cache" });
      if (!response.ok) {
        throw new Error(`No se pudo precargar index.html: ${response.status}`);
      }

      const html = await response.clone().text();
      const cache = await caches.open(CACHE_NAME);
      await cache.put(APP_SHELL_URL, response.clone());
      await cache.put(APP_ROOT_URL, response.clone());
      await cache.addAll([...STATIC_ASSETS, ...getAppAssets(html)]);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter(
            (key) => key.startsWith("caa-es-pwa-") && key !== CACHE_NAME,
          )
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  if (url.searchParams.has(UPDATE_CHECK_PARAM)) {
    event.respondWith(fetch(event.request, { cache: "no-store" }));
    return;
  }

  const isDocument =
    event.request.mode === "navigate" ||
    url.pathname === new URL(APP_SHELL_URL).pathname;

  if (isDocument) {
    event.respondWith(
      (async () => {
        let response;
        try {
          response = await fetch(event.request);
        } catch {
          return getOfflineDocument(event.request);
        }
        if (!response.ok) {
          return getOfflineDocument(event.request);
        }

        try {
          const cache = await caches.open(CACHE_NAME);
          await cacheResponse(cache, event.request, response);
          if (response.ok && response.type === "basic") {
            await cache.put(APP_SHELL_URL, response.clone());
            await cache.put(APP_ROOT_URL, response.clone());
          }
        } catch (error) {
          console.warn("No se pudo actualizar la caché de la app shell:", error);
        }
        return response;
      })(),
    );
    return;
  }

  event.respondWith(
    (async () => {
      let cache;
      try {
        cache = await caches.open(CACHE_NAME);
        const cachedResponse = await cache.match(event.request);
        if (cachedResponse) return cachedResponse;
      } catch (error) {
        console.warn("No se pudo consultar la caché de recursos:", error);
      }

      try {
        const response = await fetch(event.request);
        if (cache) await cacheResponse(cache, event.request, response);
        return response;
      } catch {
        return new Response("Sin conexión y recurso no disponible en caché", {
          status: 503,
          statusText: "Service Unavailable",
        });
      }
    })(),
  );
});
