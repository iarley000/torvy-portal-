// Torvy: recebe as notificações push (lembretes, agenda e contas) e abre o app ao tocar.
// Não guarda páginas em cache, para o app sempre abrir na versão mais nova.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { texto: e.data ? e.data.text() : "" }; }
  // Lembrete fica na tela até a pessoa tocar (Android/computador), vibra e toca o som do aparelho
  e.waitUntil(self.registration.showNotification(d.titulo || "Torvy", {
    body: d.texto || "Você tem um lembrete.", icon: "icon-192.png", badge: "icon-192.png", tag: d.tag || "torvy", renotify: true, silent: false,
    requireInteraction: !!d.urgente, vibrate: d.urgente ? [400, 150, 400, 150, 800] : [200], timestamp: Date.now(), data: { url: d.url || "./" },
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const lista = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of lista) if ("focus" in c) return c.focus();
    return self.clients.openWindow(e.notification.data?.url || "./");
  })());
});
