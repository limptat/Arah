/* ──────────────────────────────────────────────────────────────────────────
   Which map ARAH uses

   With a Google Maps key the page runs on Google Maps: real streets, places, traffic and routes.
   Without one it runs on the built-in example map of Cyberjaya, so the prototype always opens.

   Two ways to give the key:
     1. In the page: your account (top right of the route card) → Connect Google Maps. It is kept in that
        browser only, and is the way to use while designing: the key never gets into Git.
     2. Here, for a site you publish. Anyone who opens the page can read it, so restrict it to your own web
        address in Google Cloud first (Credentials → the key → Websites).

   The Google Cloud project needs billing on, and these four: Maps JavaScript API, Places API (New), Routes API
   and Geocoding API.
   ────────────────────────────────────────────────────────────────────────── */
window.ARAH_CONFIG = {
  googleKey: '',
  // A map ID of your own (Google Cloud → Map management) lets you style Google's map in ARAH's colours.
  // Left empty, Google's test ID is used with Google's own night and day colours.
  googleMapId: '',
  // Where the map opens, until the driver shares a location
  start: { lat: 2.9254, lng: 101.6613, name: 'Cyberjaya' },
};
