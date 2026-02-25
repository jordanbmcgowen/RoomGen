// This service worker immediately unregisters itself and claims no clients,
// preventing any interception of network requests (including Gemini API calls).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', async () => {
    await self.registration.unregister();
});
