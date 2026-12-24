# ARAH prototype

This is a clickable prototype of **ARAH**, ASH's road navigation platform. It is built with HTML and Tailwind CSS v4, the same way as Smart GeoRisk and AIROV, and is set up so the pages can be moved to Angular later.

The name ARAH is Malay for "direction". The platform is for planning routes and navigating them live: turn-by-turn directions with live traffic, every trip followed on one map, and arrivals on time. The prototype has the login page and **the map**, one page with every screen after sign-in.

The name is written in capitals, **ARAH**, as the wordmark is.

## Open it

Double-click `index.html` (or `login.html`, or `home.html` for the map). Everything works offline from the folder, on the built-in example map of Cyberjaya. You don't need a server, internet access or a build step. For live traffic and the rest of the country, connect Google Maps (see *Google Maps* below).

## Pages

| Page | What it covers |
| --- | --- |
| `login.html` | **Sign in** with a username and password from your administrator, or **Explore the demo**, which goes straight in with no seat to pick. Either way the map opens. The brand panel is **the city**. |
| `home.html` | **The map**: every screen after sign-in, over one live 3D map: Google Maps with a key, a built-in example map of Cyberjaya without. See *The map page* below. |

**Things to try**
- Switch between light and dark with the sun and moon buttons. The login page always opens in light, also when you come from the ASH website in dark mode. A switch made there holds in that tab.
- Watch the brand panel. The street map draws in, traffic lights glide along the main roads and the expressway, and one after another a route is drawn turn by turn from a *you are here* dot to a location pin with its time and distance. Then the navigation arrow drives it with a fading trail, and the destination pings.
- Sign in with any username and the password `wrong` to see the error. Leave a field empty to see its message. Turn on Caps Lock in the password field.
- Choose **Explore the demo** to go straight in.
- On the map: type *pantai* in **Where to?**, or tap anywhere on the map, then **Directions** and **Start navigation**. Press **×1** to drive faster. On the way to *Pantai Senja* a faster way is offered.
- Tap a category (Petrol, Food, EV …), move the map and press **Search this area**.
- Open **Map layers** for the look of the map: day, night or satellite, and turn on **3D view** under it. The look of the map and **Mode** are two separate settings: Mode changes the panels and controls, never the map.
- Narrow the window below 1024 px: the city becomes a slim banner above the form.
- On a short phone, or a phone on its side, the panel leaves the route card and the map's tools free, and the zoom buttons step aside (pinch to zoom).
- In a browser with its graphics acceleration (WebGL) turned off, the map page says so and what to do, instead of waiting for a map that can't come.

**Prototype-only behaviour** (remove or replace for production)
- Any username and password sign in, except the password `wrong`. Signing in, or entering the demo, opens `home.html` (`done()` in `login.js`).
- The session (`sessionStorage`, `arah.session`) holds the username, or that it is the demo. The colour mode chosen on the login page is kept in the same way, for that tab.
- Without a Google key, the map is **Cyberjaya and the Putrajaya side**, about 14 by 11 km, from OpenStreetMap (23 Dec 2026). Streets, names, one-way roads, buildings, lakes, the MRT and ERL, places, opening hours, phone numbers, speed limits and toll roads are real where OpenStreetMap has them; what it doesn't have stays empty, so there are no made-up ratings, reviews, prices or toll fares. **Sample data**, and marked so on the page: live traffic, drivers' reports and the number of free bays. The height of a building is an estimate where its floors aren't mapped. Routes are real shortest paths, but know no turn bans. *My location* (by DPulze), Home and Work are sample points, and the drive is a demo drive (no GPS). Saved and recent places are kept in this browser (`localStorage`, `arah.cyberjaya.saved`, `arah.cyberjaya.recent`; on Google Maps `arah.google.…`).
- "Satellite" is drawn from the same data, because the prototype works offline and carries no imagery.
- The login page's city is an original street network, not a real place: generated once and drawn as a still picture. Ring roads and radial roads divide it into districts, and each district has its own street pattern (city grid, long residential blocks, old town, suburbs with curving streets, industrial blocks). Every road connects: there are no dead ends, a road follows each bank of the river and circles the park, and the only ends are at the edge of the picture. The routes are real shortest paths along its streets; times assume 28 km/h in town, with 1 map unit ≈ 1.67 m.

**Assumptions to confirm**
- ARAH is a **road** navigation platform in the ASH family (it shares the ASH colours, and its logo is Sea Blue and Electric Cyan).
- The four demo seats (Driver, Dispatcher, Fleet manager, Viewer) are a starting point for the people ARAH is built for, to be replaced by the product's own role guide.
- The headline, *Every turn, made clear*, and the line under it are placeholders for the product's own words.

## Folder structure

```
platform/
├─ index.html            → redirects to login.html
├─ login.html
├─ home.html             the map: every screen after sign-in
├─ src/styles.css        ← the single source of styles (design tokens + shared components)
├─ assets/
│  ├─ css/arah.css       ← compiled from src/styles.css (don't edit by hand)
│  ├─ fonts/             Archivo (UI), JetBrains Mono (IDs, coordinates, distances, map labels)
│  ├─ img/               arah-logo.svg (light), arah-logo-reversed.svg (dark), arah-symbol.svg (light), arah-symbol-reversed.svg (dark), favicon.svg
│  ├─ data/city-data.js  the example map of Cyberjaya: streets, buildings, water, parks, rail, places (generated; don't edit by hand). © OpenStreetMap contributors, ODbL
│  ├─ vendor/maplibre/   MapLibre GL JS 5.24.2 (BSD-3-Clause), which draws the map
│  └─ js/
│     ├─ theme.js        colour mode (light / dark): loaded in <head>, remembers the choice and takes it along
│     ├─ app.js          the demo seats, the session and the look of the map (the app shell joins it with the first workspace page)
│     ├─ login.js        the city's traffic and routes, sign in, the demo seats
│     ├─ icons.js        Lucide icons and the turn arrows
│     ├─ map-config.js   the Google Maps key (empty) and where the map opens
│     ├─ google.js       ARAH on Google Maps: the map, places and routes
│     ├─ city.js         the map data and what it answers: places, search, what is here, routes and steps
│     ├─ map.js          the live map: night, day and satellite styles, layers, route, pins, the picture of a place
│     └─ home.js         the screens of the map page and the demo drive
└─ package.json          Tailwind build scripts
```

## Changing styles

The pages use the compiled `assets/css/arah.css`. If you add or change Tailwind classes in the HTML or JS, rebuild it:

```bash
npm install
npm run dev     # rebuilds on every save
npm run build   # one-off, minified
```

## Design tokens (`src/styles.css`)

ARAH uses the same token roles and component classes as Smart GeoRisk and AIROV, so the ASH products feel like one family. Sea Blue, Electric Cyan and Signature Blue are shared ASH colours; Sea Blue and Electric Cyan are also the two chevrons of the ARAH logo. ARAH has its own night-map surfaces.

| Token | Dark | Light | Use |
| --- | --- | --- | --- |
| `signature` | `#00338F` | `#00338F` | ASH Signature Blue: large brand moments (the light rising from the street on the login page); the map's line colour by day |
| `sea` | `#026BE3` | `#026BE3` | The ARAH wordmark and the first chevron; primary buttons; the river and the horizon haze on the login map |
| `electric` | `#00CCFF` | `#0079A8` | The second chevron; focus, selection, signal; the route and the arrow on a map |
| `aqua` | `#45D6C5` | `#00857A` | Aqua Teal, an ASH brand colour. Not for status (use `ok`) |
| `ice` | `#EDF3F8` | `#0A1A2C` | Text; hairlines and tints at low opacity (`border-ice/10`, `bg-ice/[0.06]`) |
| `abyss` | `#06101C` | `#EFF4F8` | Page background |
| `trench` | `#0B1726` | `#FFFFFF` | Panels |
| `hull` | `#122033` | `#FFFFFF` | Raised controls, menus |
| `ok` | `#4ADE80` | `#15803D` | System green: done, valid, approved, live |
| `warn` | `#FBBF24` | `#B45309` | System amber: needs attention, waiting |
| `alert` | `#F87171` | `#C8323F` | System red: blocked, missing, errors, destructive actions |
| `info` | `#A5B4FC` | `#4F46E5` | System indigo: information, in review |
| `ok-mark`, `warn-mark`, `alert-mark` | as above | `#16A34A`, `#F59E0B`, `#DC2626` | The fill of the solid state marks (brighter by day); the icon on them is `on-mark` (ink at night, white by day; always ink on amber) |
| `mist` | `#8E9DB2` | `#5A687B` | Neutral metadata |
| `shade` | `#000` | navy at 40% | Drop shadows (`shadow-shade/50`) |

The token names describe a role, so in light mode `ice` is the dark text colour and `abyss` is the light page.

**System colours are not brand colours**, as on Smart GeoRisk: a status is shown only in the system colours (`ok`, `warn`, `alert`, `info`, plus neutral grey); the brand colours are for identity, primary actions, selection, focus, links and the route on a map, and never show a status. Light-mode accents are deepened so text in them keeps at least 4.5:1 contrast on white.

## Light and dark mode

- `assets/js/theme.js` sets `data-color-mode="dark"` or `"light"` on `<html>` before the page paints. Light is the default. The platform keeps a mode of its own, apart from the ASH website: every page has `data-own-mode` on `<html>`. The login page (and `index.html`, which leads to it) has `data-own-mode="light"`: it always opens in light, whatever mode the website is in, and a switch made there holds in that tab (`sessionStorage`). On the pages after it, the choice is saved on the device (`localStorage`: `arah.colorMode.own`), and every link takes it along (`home.html#dark`), so it also stays where storage is blocked. A script that opens a page does the same with `ARAH.colorMode.carry(url)`.
- The tokens above are swapped under that attribute, so existing `bg-*`, `text-*` and `border-*` classes follow the mode on their own.
- `data-color-mode="dark"` on any element keeps it dark in light mode.
- For a one-off light-mode tweak, use the `light:` variant, e.g. `light:bg-sea/[0.07]`.
- Secondary text gets a little more opacity so even small text keeps at least 4.5:1 contrast (WCAG AA). The rules are near the end of `src/styles.css`, as on Smart GeoRisk and AIROV. The component classes with small text (`.panel-sub`, `.note`, `.stat-of` and so on) take the same steps with `light:`, and status words and the words in pills are a little deeper by day, so they keep it on tinted panels and selected rows too.
- Logos swap with `logo-for-dark` (`arah-logo-reversed.svg`) and `logo-for-light` (`arah-logo.svg`).

## Login page

- The layout is the same as Smart GeoRisk's and AIROV's: the brand panel on the left, the entry panel on the right from 1024px wide, and stacked below that.
- **The city** is ARAH's brand moment: an original city at night, its street map seen from above in a navigation tilt, reaching the top of the panel, quiet and exact, on one viewBox (0 0 1000 1000) sliced to fill the panel.
  - The map is drawn in map space (x across, z into the distance) and tilted with one projection, shared by the static map and `login.js`: `s = Z0 / (z + Z0)`, `X = 500 + x·s`, `Y = YH + (YN − YH)·s` (Z0 1875, YH −500, YN 1167, on the `svg.roads` element). The horizon sits well above the panel, so the map fills it; it dims toward the top (`#roads-fog`), under a Sea Blue haze (`.roads-glow`).
  - Back to front: the **river** and its banks (`.river`, `.bank`); a **park** with a pond and paths (`.park`, `.pond`, `.park-path`);  **minor streets** (`.minor`); the **main roads** with their real width, wide near and thin far (`.road`), with lane marks (`.lane`), roundabouts and **bridges** (`.deck`); the **railway** with a truss bridge (`.rail`, `.rail-ties`, `.truss`); **trees** along the river, the main roads and in the parks (`.tree`); **buildings** with height, tallest on both sides of the central bridge, with lit floors on the towers (`.wall`, `.roof`, `.lit`); a **stadium** and the **station** (`.roof-line`, `.pitch`, `.station`); and the **expressway** with slip roads (`.express`, `.median`) on a cable-stayed bridge (`.pylon`, `.cable`). The map draws in from the street on load.
  - The ground: a tint on some districts (`.land`), garden squares (`.green`), the light of the main roads (`.glow`), a wooded **hill** in raised contour lines (`.contour`), zebra crossings (`.zebra`), and a deeper channel and ripples on the river (`.channel`, `.ripple`).
  - The **harbour**, at the top right: a bay, a coast road, container stacks, quay cranes (`.crane`), a cargo pier and a ferry pier with its light. Two ships lie at the quay, others come in and go out, and two **ferries** shuttle from the pier, each with a wake (`.ship`, `.ferry`, `.wake`; built from boxes in map space by `login.js`).
  - A **train** (`.train`) of four cars runs back and forth on the railway.
  - On a wide screen the map is taller than the panel: its far edge is cut first (up to a tenth), so the river stays in the middle and the harbour in view, and the rest is cut at the bottom, behind the headline. `login.js` plays only routes that are whole on the current screen.
  - **Traffic** (`.traffic`): 110 small lights glide along 24 stretches of main road and the expressway, both ways, each keeping to the left of its road, as in Malaysia. They shrink and fade with distance.
  - **Routes**: `login.js` starts one every 3.6 to 4.8 s (23 routes, real shortest paths along the streets, with one to five turns; never the same one twice in a row, three at most at once). A *you are here* dot (`.here`) pulses at the start while the route (`.route`) draws in turn by turn. A **location pin** with the ARAH symbol inside it (`.pin`) drops at the destination, with the **time and distance** above it (`.eta`, at 28 km/h). Then the **navigation arrow** (`.arrow`, solid Electric Cyan with a white edge and the ARAH chevron's notch, in a soft halo, `.arrow-halo`; Sea Blue by day) drives it. It lies on the road, drawn in map space and projected, and turns through the corners, easing off the start and into the stop, with a fading **trail** (`.trail`, a line with a gradient, bright at the arrow and fading behind it, over a wider, fainter copy for its glow). The destination **pings** (`.ping`), and the route fades. The next route always starts before the last one fades, so there is always one on the map.
  - Everything moves in map space and is projected each frame (requestAnimationFrame), so far things move slower and look smaller. The moving parts are sized in screen pixels and live in their own layer (`svg.roads-live`), so the map itself is never redrawn. With reduced motion the map is still: the traffic in place and one route half driven.
  - The map, the haze behind it and the scrim behind the headline follow the colour mode. At night the brand panel is a little deeper than the page (`#040C17`), so the map and the entry panel part clearly.
- **The entry panel** shows one view: sign in. Two more, the demo seats and *You're signed in*, stay in the page but are not shown: *Explore the demo* and signing in both open the map.
- The entry panel fits the window, as on Smart GeoRisk and AIROV. One CSS variable, `--fit`, shrinks the spacing smoothly as the window gets shorter. Side by side, the page is never shorter than 720px; in a shorter window the whole page scrolls.

## The map page

A panel on the left (the deck: the route card on top, the sheet with the current screen under it) and the map beside it, with the map tools on its right. The panel does not float: it is fixed to the left edge at full height with one hairline to the map, as the sidebar of AIROV's Vision page (24 Dec 2026). The map starts where the panel ends (`--side`) and is never under it. Its header holds only the logo and the button that hides it, and the same button on the map brings it back (`setPanel` in `home.js`, `panel-show`); the streets keep their place on the screen meanwhile. It also comes back by itself when it is needed: a place pressed on the map, `/`, a new screen. It is not remembered, so the page always opens with the panel. **Your account** is a round button with your initials, no name beside it, in the top right corner of the map above the tools (`account-button`, `account-button-map`), so it is there with the panel hidden too; on a phone it is in the route card. The name is in the menu it opens. While driving, the panel leaves, the map takes the whole window and the drive display takes over. Below 768px the sheet comes up from the bottom (drag its grip) with Explore, Saved and Trips in a dock.

| Address | Screen |
| --- | --- |
| `home.html#explore` | The state of traffic, Home and Work with live times, ten kinds of places, recent places, what drivers report |
| `#search` | Suggestions as you type: places, districts and roads. Arrow keys and Enter work; `/` opens it from anywhere |
| `#results` | Places of one kind, on the map and in a list that light up together. Open now, Rated 4.3+, Space now (parking, EV), nearest or best rated, *Search this area* |
| `#place` | A place or a dropped pin: a picture of the buildings around it, whether it is open, Directions with the time to get there, Start here, Save, Share, address, coordinates, free bays, parking close by |
| `#route` | Up to three ways: the chosen one in full, with its time, when you arrive and the traffic along it, the others in two lines each; tolls, car, motorbike, bicycle and on foot; when to leave, avoid tolls, a petrol stop, turn by turn |
| `#drive` | The turn, lanes and the step after it, speed and limit, time left and arrival, traffic on the way, alerts, a faster way to accept or refuse, reports, voice, whole route, re-centre |
| `#arrived` | How the trip went, parking nearby, was it a good route |
| `#saved`, `#trips` | Lists of saved places; the week's trips, each ready to drive again |
| `#layers` | Night, day and satellite; traffic, names, places, rail, reports, one-way arrows, 3D buildings |

- **What stands out** follows one order on every screen (23 Dec 2026):
  1. *What you came for*: **Where to?**, the time of the chosen route, the next turn, and one solid blue button per screen. Figures use `amount`, where the number is large and its unit steps back.
  2. *What you compare*: names, distances and the other routes, 14 to 17px in full-strength text.
  3. *What explains it*: kinds, addresses and the label over a group (`section-title`), 13px at 65%.

  Status colours stay on their own words and dots. In a list the name leads, so the icon keeps its colour and its tile does not. With a route on the map, traffic on other roads and reports away from the route (`is-far`) step back.
- **The look of the map** is in `PALETTE` in `map.js`: one list of layers, three palettes. The night map is navy with slate-blue streets so the route is always the brightest line: Sea Blue at the start to Electric Cyan at the destination, the two chevrons of the logo. Day is the default, and the look is picked in **Map layers** only.
- **Mode and the map are separate** (24 Dec 2026). Mode (`theme.js`, `arah.colorMode.own`) is for the panel, the map tools, the windows and the drive display. The look of the map (`ARAH.mapBase` in `app.js`, `arah.mapBase`) is for the map and what is drawn on it: pins, the labels at its foot, the haze in a drive. Those elements have `data-map-tone`, which gives them the map's light or dark tokens whatever Mode is. Neither setting ever changes the other; both are remembered in the browser.
- **Place colours** (`CAT` in `map.js`) tell kinds of places apart and always come with an icon. They are not status colours.
- **Two maps, the same screens.** `home.js` talks to a map with one set of calls (`ARAH.createMap` in `map.js`, `ARAH.google.createMap` in `google.js`) and to one set of answers (`search`, `around`, `identify`, `plan`), from `city.js` or from Google. Another provider needs only those.
- **The example map** is made by `resources/map/cyberjaya.py` in the local folder, from the OpenStreetMap extract beside it: `python3 cyberjaya.py cyberjaya-osm.json.gz ../../platform/assets/data/city-data.js` (needs `pip install shapely`). `city.py` there made the invented city it replaced.
- **The credit "© OpenStreetMap" must stay in view** on every screen that shows this map (`map-credit`), linked to <https://www.openstreetmap.org/copyright>. `city-data.js` is a database made from OpenStreetMap, so it stays under the [Open Database License](https://opendatacommons.org/licenses/odbl/); the rest of ARAH is not affected.

### Google Maps

With a key, the page runs on Google Maps: real streets, places, traffic and routes, opening on Cyberjaya (`assets/js/map-config.js`) until you press **Use my location**. Connect it in the page: your account, then **Google Maps**.

- **The key.** Google gives a free *Maps Demo Key* for prototypes, with no billing: <https://developers.google.com/maps/demo-key>. It needs a personal Google account (company accounts can't get one), allows 100 requests a day for each service, and leaves out photos and reviews. For more, use a Google Cloud project with billing on and these four turned on: Maps JavaScript API, Places API (New), Routes API and Geocoding API.
- **Where it is kept.** Pasted in the page, the key stays in that browser (`localStorage`, `arah.googleKey`) and never reaches Git. For a site you publish, put it in `map-config.js`; anyone can read it there, so first restrict it to your own web address in Google Cloud.
- **Where it runs.** From the folder and on a website. Not inside the claude.ai artifact, which can't load anything from Google: there the example map stays.
- **What is asked, and when.** A search asks once you pause typing; a place, its time; a route, only the way of travel you choose; *Leave now*, only when you open it. Traffic along the line, tolls and motorbike routes are billed as Google's *Enterprise* requests, the rest lower. If a key may not have some detail, the page asks again without it and hides that part.
- **What is not made up.** On real roads there are no speed limits, speed cameras, school zones, free parking bays or other drivers' reports, because Google doesn't give them. Home, Work, saved places and trips start empty. The drive is still a demo drive along the real route.
- **Google's logo and terms** must stay in view: `--foot` in `src/styles.css` keeps everything above them, and on a phone the map ends where the sheet begins.
- **For production:** make a map ID of your own (`googleMapId`) and style it in ARAH's colours; Google's test ID is for prototypes. Google lets you keep only a place's ID for good, so save IDs and ask for names and positions again.
- `google.js` is checked against Google's own type definitions (`@types/google.maps`).

Component classes of the page (`src/styles.css`, "Workspace: the map"): `app`, `float`, `deck`, `panel-show`, `account-button`, `sheet`, `map-credit`, `trip-fields`, `app-tab`, `amount`, `section-title`, `link-quiet`, `place-row`, `cat-icon`, `cat-tile`, `quick`, `act`, `fact`, `modes`, `route-card`, `flow`, `tool`, `popup`, `base`, `turn`, `drive-bar`, `speed-now`, `speed-limit`, `map-toast`, `dock`, and the pins (`map-pin`, `cat-pin`, `report-pin`, `you-dot`, `nav-marker`).

Shared component classes (the same set as Smart GeoRisk and AIROV): `btn` (`btn-primary`, `btn-secondary`, `btn-ghost`, `btn-danger`, `btn-sm`, `btn-lg`, `btn-icon`),
`panel`, `field`, `field-label`, `value-box`, `pill` (`pill-live`, `pill-idle`, `pill-warn`, `pill-alert`), `live-dot`, `nav-link`, `tab`, `toggle`, `switch`, `group-label`, `progress`, `range`, `dialog`,
`mode-switch` (`mode-switch-compact`), `logo-for-dark`, `logo-for-light`, `user-chip`, `menu`, `menu-item`.
Ready for the workspace: `page-eyebrow`, `page-title`, `page-lede`, `state-mark`, `pill-sm`, `pill-info`, `pill-unknown`, `panel-head`, `tbl`, `callout` (`callout-info`, `callout-warn`, `callout-alert`, `callout-ok`), `chip`, `count`, `kv`, `stat-strip` (`stat`, `stat-value`, `stat-note`), `note` (`note-label`), `link`, `badge-dot`, `empty`, `drawer`, and tooltips on any element with `data-tip` (`data-tip-left`, `data-tip-up`, `data-tip-center`).

## Browsers and devices

Checked in the three browser engines, Chromium (Chrome, Edge, Samsung Internet), WebKit (Safari, and every browser on iPhone) and Gecko (Firefox), from a 320 px phone to a 2560 px screen, upright and on its side. The oldest versions that work are the ones Tailwind CSS v4 supports: Chrome and Edge 111, Safari 16.4 (iPhone and iPad on iOS 16.4) and Firefox 128.

- **Touch screens** (`@media (pointer: coarse)`, at the end of `src/styles.css`): text fields are 16 px, so Safari doesn't zoom the page in when one is tapped, and small text links, switches and anything with the class `tap` take a finger-sized tap without looking any bigger.
- Each page's `format-detection` meta tag stops phones turning IDs and coordinates into phone links.

## Moving to Angular

1. Create the app (`ng new`). Add Tailwind v4 (`npm i tailwindcss @tailwindcss/postcss`), then copy `src/styles.css` into the app's `src/styles.css`.
   Point `@source` at your templates and update the font URLs.
2. Copy `assets/fonts` and `assets/img` into `public/`.
3. Comments in the HTML mark the component boundaries: `<!-- ▼ app-brand-panel -->`, `<!-- ▼ app-role-picker -->` and so on. Each JS file starts with its Angular mapping.

| Prototype | Angular |
| --- | --- |
| `login.html` + `login.js` | `LoginPage` with two Reactive Forms (sign in, demo seat) and a view signal; `AuthService` |
| `login.html` → brand panel | `<app-brand-panel>` with `<app-city>` (static SVG + CSS, and a small directive for the traffic and the routes) |
| `login.html` → demo seats | `<app-role-picker [(role)]>` |
| `home.html` + `home.js` | `MapPage` with a view signal and one component per screen, `DriveService`, `PlacesStore`, `TripsStore` |
| `map.js` | `<app-map>` and a `MapService` for the camera |
| `google.js` | The same `<app-map>` and services on Google Maps, chosen by a provider in `app.config.ts` |
| `city.js` | `MapDataService` (search, around, identify), `RoutingService` (plan) |
| `app.js` → `session`, `ROLE_LABEL` | `SessionService` (auth guard + current user), a `Role` type |
| `app.js` → `mapBase` | `MapBaseService`: a signal of its own for day, night or satellite, never derived from `ThemeService` |
| `theme.js` | `ThemeService` (a mode signal; an effect sets `data-color-mode` and saves the choice) + `<app-mode-switch>`; keep the first-paint part as a short script in `index.html` |

## Keeping everything in step

Every change to the platform reaches four places, the same as Smart GeoRisk and AIROV:

1. **Local folder:** `~/Desktop/arah/platform/` and `designDocs/`, side by side (with `resources/` for the source files, such as the logos).
2. **Git:** this repo (`limptat/Arah`) and `limptat/Arah-DesignDocs` on GitHub, pushed.
3. **Design Docs:** rebuilt from this folder with `python3 designDocs/build/build.py`.
4. **Artifacts on claude.ai** (in the `arah` folder): `platform` and `designDocs`, republished.
