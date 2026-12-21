export const API_BASE = "https://platelog.drewzz.com";
export const SOVRN_KEY = "edf32cb97ab6cfbc0af64f5773332fb8";
// Flip to true once platelog.drewzz.com moves from Pending to Approved in Sovrn Commerce
export const SOVRN_REDIRECT_ENABLED = false;

export const CATEGORIES = [
  {
    id: "auto",
    label: "Auto (AI)",
    icon: "sparkles-outline",
    locLabel: "Equipment / Ride / Area",
    locPh: "Optional — AI reads plate & context",
    subLabel: "Unit / Car / Symptom Area",
    subPh: "Optional — e.g., Pump #2, Blinking LED",
    copyBtn: "Copy Diagnostic Brief",
  },
  {
    id: "industrial",
    label: "Industrial",
    icon: "construct-outline",
    locLabel: "Ride / Area / Zone",
    locPh: "e.g., Wave Pool Mechanical, Coaster A",
    subLabel: "Train / Car / Position",
    subPh: "e.g., Train 2, Car 3, Pump #2",
    copyBtn: "Copy for Mobaro",
  },
  {
    id: "appliance",
    label: "Appliance",
    icon: "home-outline",
    locLabel: "Room / Appliance",
    locPh: "e.g., Kitchen Fridge, Laundry Washer",
    subLabel: "Age / Symptom Area",
    subPh: "e.g., Freezer compartment, Drain pump",
    copyBtn: "Copy Repair Brief",
  },
  {
    id: "electronics",
    label: "TV / Tech",
    icon: "tv-outline",
    locLabel: "Room / Device",
    locPh: 'e.g., Living Room 65" TV, Receiver',
    subLabel: "Power / LED Behavior",
    subPh: "e.g., Standby light blinks 4 times",
    copyBtn: "Copy Repair Brief",
  },
  {
    id: "vehicle",
    label: "Vehicle",
    icon: "car-outline",
    locLabel: "Vehicle (Year / Make / Model)",
    locPh: "e.g., 2026 Ram 2500",
    subLabel: "System / OBD Code",
    subPh: "e.g., Engine Bay, P0300, Front Brakes",
    copyBtn: "Copy Repair Brief",
  },
  {
    id: "home_hvac",
    label: "Home / HVAC",
    icon: "thermometer-outline",
    locLabel: "Home System / Area",
    locPh: "e.g., Upstairs AC Condenser, Water Heater",
    subLabel: "Circuit / Shutoff Zone",
    subPh: "e.g., Attic Air Handler, Breaker #14",
    copyBtn: "Copy Repair Brief",
  },
];

export const PUBLIC_GUIDES = [
  {
    id: "samsung-22e",
    cat: "appliance",
    badge: "Appliance",
    title: "Samsung Fridge Error 22E / 22C (Evaporator Fan)",
    meta: "Beginner • 35–50 min • Parts: $25–$65",
    steps: [
      "Unplug the fridge and check behind the rear evaporator cover for heavy frost locking the fan blades.",
      "Thaw ice completely, spin the blade by hand for binding, and clear any clogged defrost drain.",
      "Check the defrost thermistor (~5 kΩ at 77°F) and fan continuity before ordering DA31-00146E / DA31-00287B.",
    ],
    links: [
      { label: "RepairClinic", url: "https://www.repairclinic.com/Shop-For-Parts?query=Samsung+refrigerator+evaporator+fan+motor" },
      { label: "AppliancePartsPros", url: "https://www.appliancepartspros.com/search.aspx?q=Samsung+evaporator+fan+motor" },
      { label: "Amazon Parts", url: "https://www.amazon.com/s?k=Samsung+refrigerator+evaporator+fan+motor+DA31-00146E&tag=platelog-20" },
    ],
  },
  {
    id: "lg-oe",
    cat: "appliance",
    badge: "Appliance",
    title: "LG Front-Load Washer OE Code (Not Draining)",
    meta: "Beginner • 30–45 min • Parts: $28–$55",
    steps: [
      "Unplug washer, drain water via the lower front hose, and clear coins/debris from the coin trap.",
      "Inspect the rear corrugated drain hose for kinks or a blocked standpipe.",
      "Test drain pump motor (4681EA2001T) resistance (~10–20 Ω); replace if open or impeller is seized.",
    ],
    links: [
      { label: "AppliancePartsPros", url: "https://www.appliancepartspros.com/search.aspx?q=4681EA2001T+LG+drain+pump" },
      { label: "RepairClinic", url: "https://www.repairclinic.com/Shop-For-Parts?query=4681EA2001T" },
      { label: "Amazon Parts", url: "https://www.amazon.com/s?k=LG+washer+drain+pump+4681EA2001T&tag=platelog-20" },
    ],
  },
  {
    id: "tv-blink",
    cat: "electronics",
    badge: "TV / Tech",
    title: "Smart TV Blinking Red Standby LED (Dark Screen)",
    meta: "Intermediate • 40 min • Parts: $30–$85",
    steps: [
      "Run the flashlight test: shine a bright light close to the screen with audio on—a faint image confirms bad LED backlights.",
      "Count the exact red blink pattern (2x, 4x, 6x) and cross-check your rear-label model number.",
      "Unplug and discharge power supply capacitors before checking for bulging caps or missing standby rails.",
    ],
    links: [
      { label: "ShopJimmy", url: "https://www.shopjimmy.com/search.php?search_query=TV+power+supply+board+LED+backlight+strips" },
      { label: "iFixit Guides", url: "https://www.ifixit.com/Search?query=TV+backlight+power+board+repair" },
      { label: "Amazon Parts", url: "https://www.amazon.com/s?k=LED+TV+backlight+tester+and+replacement+strips&tag=platelog-20" },
    ],
  },
  {
    id: "obd-misfire",
    cat: "vehicle",
    badge: "Vehicle",
    title: "OBD-II Code P0300–P0308 (Engine Misfire)",
    meta: "Beginner–Int • 30–60 min • Parts: $15–$90",
    steps: [
      "Check freeze-frame data to see if the misfire is on one cylinder (P0303) or random across cylinders (P0300).",
      "For single-cylinder codes, swap the ignition coil to an adjacent cylinder and see if the code follows it.",
      "Inspect plug gap, oil fouling, and vacuum hoses before replacing fuel injectors; verify cylinder head torque specs.",
    ],
    links: [
      { label: "Advance Auto", url: "https://shop.advanceautoparts.com/web/PartSearchCmd?searchTerm=ignition+coil+pack+spark+plugs" },
      { label: "AutoZone", url: "https://www.autozone.com/searchresult?searchText=ignition+coil+spark+plug" },
      { label: "RockAuto", url: "https://www.rockauto.com/" },
      { label: "Amazon OBD2", url: "https://www.amazon.com/s?k=OBD2+code+reader+scanner+and+spark+plug+socket+set&tag=platelog-20" },
    ],
  },
  {
    id: "ac-cap",
    cat: "home_hvac",
    badge: "Home / HVAC",
    title: "Central AC Condenser Humming (Dual Run Capacitor)",
    meta: "Intermediate • 20–30 min • Parts: $15–$35",
    steps: [
      "Turn off thermostat, pull outdoor disconnect, confirm 0 VAC at contactor lugs, and safely discharge capacitor terminals.",
      "Check for a swollen top or oil leak, and snap a photo of HERM, FAN, and C wire colors before disconnecting.",
      "Test µF capacitance; if outside ±6% of label rating (e.g., 45/5 µF 440V), replace with an exact µF match.",
    ],
    links: [
      { label: "SupplyHouse", url: "https://www.supplyhouse.com/sh/control/search/~SEARCH_STRING=dual+run+capacitor+440v" },
      { label: "Home Depot", url: "https://www.homedepot.com/s/ac%20dual%20run%20capacitor" },
      { label: "Amazon HVAC", url: "https://www.amazon.com/s?k=HVAC+dual+run+capacitor+45%2F5+uF+440V+multimeter&tag=platelog-20" },
    ],
  },
  {
    id: "vfd-trip",
    cat: "industrial",
    badge: "Industrial",
    title: "3-Phase Motor / VFD Overcurrent Trip",
    meta: "Pro / Qualified Tech • 30–60 min",
    steps: [
      "Apply LOTO, wait for VFD DC bus capacitors to bleed down per OEM manual, and verify 0 VAC phase-to-phase and phase-to-ground.",
      "Rotate mechanical load by hand to rule out seized bearings, jammed impellers, or brake drag.",
      "Inspect contactor contacts for pitting, verify balanced phase windings, and Megger windings to ground before re-energizing.",
    ],
    links: [
      { label: "Grainger", url: "https://www.grainger.com/search?searchQuery=3+phase+motor+contactor+overload+relay" },
      { label: "AutomationDirect", url: "https://www.automationdirect.com/adc/search/search?searchquery=motor+contactor+VFD" },
      { label: "Amazon Test Gear", url: "https://www.amazon.com/s?k=True+RMS+clamp+multimeter+industrial+LOTO+kit&tag=platelog-20" },
    ],
  },
];

export function prepareOutboundUrl(rawUrl) {
  if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) return rawUrl;
  if (!SOVRN_REDIRECT_ENABLED || !SOVRN_KEY) return rawUrl;
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    // Never cloak Amazon, Google, YouTube, or gov links
    if (
      host.includes("amazon.com") ||
      host.includes("google.com") ||
      host.includes("youtube.com") ||
      host.includes("youtu.be") ||
      host.endsWith(".gov")
    ) {
      return rawUrl;
    }
    return `https://redirect.viglink.com?key=${encodeURIComponent(SOVRN_KEY)}&u=${encodeURIComponent(rawUrl)}`;
  } catch {
    return rawUrl;
  }
}

async function apiRequest(path, { method = "GET", pin = "", body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (pin) headers["X-Pilot-Pin"] = pin;

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  health: () => apiRequest("/api/health"),
  scan: (pin, payload) => apiRequest("/api/scan", { method: "POST", pin, body: payload }),
  lookup: (pin, payload) => apiRequest("/api/lookup", { method: "POST", pin, body: payload }),
  saveScan: (pin, payload) => apiRequest("/api/scans/save", { method: "POST", pin, body: payload }),
  verifyCache: (pin, payload) => apiRequest("/api/cache/verify", { method: "POST", pin, body: payload }),
  listScans: (pin, vaultOnly = false) =>
    apiRequest(`/api/scans${vaultOnly ? "?vault=1" : ""}`, { pin }),
  photoUrl: (photoKey, pin) =>
    `${API_BASE}/api/photos/${encodeURIComponent(photoKey)}${pin ? `?pin=${encodeURIComponent(pin)}` : ""}`,
  logClick: (pin, payload) => {
    apiRequest("/api/click", { method: "POST", pin, body: payload }).catch(() => {});
  },
};