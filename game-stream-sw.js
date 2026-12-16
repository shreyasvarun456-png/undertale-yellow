const PART_COUNT = 12;
self.addEventListener("install", event => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", event => {
  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin || !requestUrl.pathname.endsWith("/game.unx")) return;
  event.respondWith((async () => {
    let partNumber = 1;
    let reader = null;
    let cancelled = false;
    const base = requestUrl.href.slice(0, requestUrl.href.lastIndexOf("/") + 1);
    const body = new ReadableStream({
      async pull(controller) {
        try {
          while (!cancelled) {
            if (!reader) {
              if (partNumber > PART_COUNT) { controller.close(); return; }
              const response = await fetch(base + "game.unx.part" + partNumber, {cache:"force-cache"});
              if (!response.ok || !response.body) throw new Error("Could not load game part " + partNumber + " (HTTP " + response.status + ")");
              reader = response.body.getReader();
            }
            const item = await reader.read();
            if (item.done) {
              reader.releaseLock();
              reader = null;
              partNumber++;
              continue;
            }
            controller.enqueue(item.value);
            return;
          }
        } catch (error) { controller.error(error); }
      },
      async cancel() {
        cancelled = true;
        if (reader) { try { await reader.cancel(); } catch (_) {} }
      }
    });
    return new Response(body, {status:200, headers:{"Content-Type":"application/octet-stream","Cache-Control":"no-store"}});
  })());
});
