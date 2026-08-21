/* ============================================================
   Restaurant Reservation System — Shared public-site logic
   ============================================================ */

const FALLBACK_CONTENT = {
  hero_headline: "A table, held for you",
  hero_subtext: "Seasonal dishes, warm hospitality, and a room made for slow evenings.",
  about_text: "For years we've welcomed guests with honest cooking and genuine care — a kitchen that treats every table like it's the only one that matters tonight.",
  footer_note: "Website and reservation system by Zola Innovations.",
};

const FALLBACK_MENU = [
  { id: "m1", name: "Truffle Burrata", description: "Creamy burrata, truffle oil, toasted sourdough", price: 85, category: "Starters", is_featured: true, image_url: "https://loremflickr.com/600/450/burrata?lock=701" },
  { id: "m2", name: "Seared Salmon", description: "Pan-seared salmon, seasonal vegetables, lemon butter", price: 145, category: "Mains", is_featured: true, image_url: "https://loremflickr.com/600/450/searedsalmon?lock=702" },
  { id: "m3", name: "Ribeye Steak", description: "Grilled ribeye, roasted potatoes, peppercorn sauce", price: 185, category: "Mains", is_featured: true, image_url: "https://loremflickr.com/600/450/ribeyesteak?lock=703" },
  { id: "m4", name: "Chocolate Fondant", description: "Warm chocolate fondant, vanilla cream", price: 65, category: "Desserts", is_featured: true, image_url: "https://loremflickr.com/600/450/chocolatefondant?lock=704" },
];

const FALLBACK_GALLERY = [
  { image_url: "https://loremflickr.com/500/650/restaurantinterior?lock=801", caption: "The dining room" },
  { image_url: "https://loremflickr.com/500/400/plateddish?lock=802", caption: "Signature dish" },
  { image_url: "https://loremflickr.com/500/600/chefplating?lock=803", caption: "In the kitchen" },
  { image_url: "https://loremflickr.com/500/450/tablesetting?lock=804", caption: "Table setting" },
  { image_url: "https://loremflickr.com/500/550/winebar?lock=805", caption: "The bar" },
  { image_url: "https://loremflickr.com/500/420/dessertcloseup?lock=806", caption: "Dessert" },
];

async function loadSiteContent() {
  const client = getSupabaseClient();
  if (!client) return FALLBACK_CONTENT;
  try {
    const { data, error } = await client.from("site_content").select("content_key, content_value");
    if (error || !data || data.length === 0) return FALLBACK_CONTENT;
    const map = {};
    data.forEach(row => map[row.content_key] = row.content_value);
    return { ...FALLBACK_CONTENT, ...map };
  } catch (e) { return FALLBACK_CONTENT; }
}

async function loadFeaturedMenu() {
  const client = getSupabaseClient();
  if (!client) return FALLBACK_MENU.filter(m => m.is_featured);
  try {
    const { data, error } = await client.from("menu_items").select("*").eq("is_active", true).eq("is_featured", true);
    if (error || !data || data.length === 0) return FALLBACK_MENU.filter(m => m.is_featured);
    return data;
  } catch (e) { return FALLBACK_MENU.filter(m => m.is_featured); }
}

async function loadFullMenu() {
  const client = getSupabaseClient();
  if (!client) return FALLBACK_MENU;
  try {
    const { data, error } = await client.from("menu_items").select("*").eq("is_active", true).order("category");
    if (error || !data || data.length === 0) return FALLBACK_MENU;
    return data;
  } catch (e) { return FALLBACK_MENU; }
}

async function loadGallery() {
  const client = getSupabaseClient();
  if (!client) return FALLBACK_GALLERY;
  try {
    const { data, error } = await client.from("gallery_images").select("*").order("sort_order", { ascending: true });
    if (error || !data || data.length === 0) return FALLBACK_GALLERY;
    return data;
  } catch (e) { return FALLBACK_GALLERY; }
}

async function loadHeroImage() {
  const client = getSupabaseClient();
  const fallback = "https://loremflickr.com/1800/1100/restaurantinterior?lock=901";
  if (!client) return fallback;
  try {
    const { data, error } = await client.from("site_images").select("image_url").eq("image_key", "hero").maybeSingle();
    if (error || !data) return fallback;
    return data.image_url;
  } catch (e) { return fallback; }
}

async function loadAboutImages() {
  const client = getSupabaseClient();
  const fallback = {
    main: "https://loremflickr.com/700/900/restaurantatmosphere?lock=902",
    float: "https://loremflickr.com/500/400/plateddish?lock=903",
  };
  if (!client) return fallback;
  try {
    const { data } = await client.from("site_images").select("image_key, image_url").in("image_key", ["about_main", "about_float"]);
    const map = {}; (data || []).forEach(r => map[r.image_key] = r.image_url);
    return { main: map.about_main || fallback.main, float: map.about_float || fallback.float };
  } catch (e) { return fallback; }
}

async function loadSettings() {
  const client = getSupabaseClient();
  const fallback = { restaurant_name: "Your Restaurant", max_party_size: 10, deposit_amount: 50 };
  if (!client) return fallback;
  try {
    const { data } = await client.from("restaurant_settings").select("*").limit(1).maybeSingle();
    return data || fallback;
  } catch (e) { return fallback; }
}

function renderMenuRow(item, index, currency = "K") {
  const reverse = index % 2 === 1;
  return `
    <div class="menu-row ${reverse ? 'reverse' : ''}">
      <div class="menu-row-img"><img src="${item.image_url}" alt="${item.name}" loading="lazy"></div>
      <div class="menu-row-text">
        <span class="menu-cat">${item.category || ""}</span>
        <h3>${item.name}</h3>
        <p>${item.description || ""}</p>
        <div class="menu-price">${currency}${item.price}</div>
      </div>
    </div>`;
}

function renderMenuItemCard(item, currency = "K") {
  const img = item.image_url || "https://loremflickr.com/200/200/food";
  return `
    <div class="menu-item-card">
      <div class="menu-item-thumb"><img src="${img}" alt="${item.name}" loading="lazy"></div>
      <div>
        <div class="menu-item-name">${item.name}</div>
        <div class="menu-item-desc">${item.description || ""}</div>
        <div class="menu-item-price">${currency}${item.price}</div>
      </div>
    </div>`;
}

function renderGalleryItem(item) {
  return `<div class="gallery-item"><img src="${item.image_url}" alt="${item.caption || ''}" loading="lazy"></div>`;
}

/* ---------- Mobile nav drawer (shared) ---------- */
function openMobileDrawer(){
  document.getElementById("mobileDrawerOverlay").classList.add("show");
  document.getElementById("mobileDrawer").classList.add("show");
}
function closeMobileDrawer(){
  document.getElementById("mobileDrawerOverlay").classList.remove("show");
  document.getElementById("mobileDrawer").classList.remove("show");
}
