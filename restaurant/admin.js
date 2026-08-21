/* ============================================================
   Restaurant Reservation System — Admin dashboard logic
   ============================================================ */

let currentUser = null;

async function guardAdminAccess(){
  const client = getSupabaseClient();
  if(!client){
    document.body.innerHTML = `<div style="padding:60px;text-align:center;font-family:sans-serif;">
      <h2>Supabase not configured</h2>
      <p>Edit <b>config.js</b> with your real Supabase URL and anon key, then reload.</p>
    </div>`;
    return false;
  }
  const { data: { session } } = await client.auth.getSession();
  if(!session){ location.href = "admin-login.html"; return false; }
  const { data: { user } } = await client.auth.getUser();
  const { data: adminRow } = await client.from("admin_users").select("id").eq("user_id", user.id).maybeSingle();
  if(!adminRow){ location.href = "admin-login.html"; return false; }
  currentUser = user;
  return true;
}

function switchTab(tabName){
  document.querySelectorAll(".admin-tab").forEach(t => t.classList.toggle("active", t.dataset.tab === tabName));
  document.querySelectorAll(".admin-panel").forEach(p => p.classList.toggle("active", p.id === "panel-" + tabName));
  const loaders = {
    overview: loadOverview, reservations: loadReservations, tablestatus: loadTableBoard,
    tables: loadTablesAdmin, menu: loadMenuAdmin, gallery: loadGalleryAdmin,
    images: loadSiteImagesAdmin, content: loadSiteContentAdmin,
    hours: loadBusinessHours, blocked: loadBlockedDates, settings: loadSettingsAdmin,
  };
  if(loaders[tabName]) loaders[tabName]();
}

/* ---------- Overview ---------- */
async function loadOverview(){
  const client = getSupabaseClient();
  const panel = document.getElementById("panel-overview");
  const { data: res } = await client.from("reservations").select("*");
  const { data: tables } = await client.from("restaurant_tables").select("*").eq("is_active", true);
  const all = res || [];
  const today = new Date().toISOString().split("T")[0];
  const todayCount = all.filter(r => r.reservation_date === today).length;
  const pending = all.filter(r => r.status === "pending").length;
  const confirmed = all.filter(r => r.status === "confirmed").length;

  panel.innerHTML = `
    <div class="admin-head"><h1>Overview</h1></div>
    <div class="stat-row">
      <div class="stat-card"><b>${todayCount}</b><span>Reservations today</span></div>
      <div class="stat-card"><b>${pending}</b><span>Pending</span></div>
      <div class="stat-card"><b>${confirmed}</b><span>Confirmed</span></div>
      <div class="stat-card"><b>${(tables||[]).length}</b><span>Active tables</span></div>
    </div>
    <p style="color:var(--muted); font-size:13.5px;">Use the sidebar to manage reservations, the live table floor, menu, gallery, images, and website text.</p>
  `;
}

/* ---------- Reservations ---------- */
async function loadReservations(){
  const client = getSupabaseClient();
  const panel = document.getElementById("panel-reservations");
  const { data } = await client.from("reservations").select("*").order("reservation_date", { ascending: false });
  const rows = (data || []).map(r => `
    <tr>
      <td>${r.full_name}</td>
      <td>${r.party_size}</td>
      <td>${r.reservation_date} ${r.start_time?.slice(0,5)||""}</td>
      <td>${r.phone || ""}</td>
      <td><span class="badge badge-${r.status==='confirmed'?'available':r.status==='cancelled'?'occupied':'reserved'}">${r.status}</span></td>
      <td>
        <select onchange="updateReservationStatus('${r.id}', this.value)" class="small-btn">
          <option value="pending" ${r.status==='pending'?'selected':''}>Pending</option>
          <option value="confirmed" ${r.status==='confirmed'?'selected':''}>Confirmed</option>
          <option value="completed" ${r.status==='completed'?'selected':''}>Completed</option>
          <option value="cancelled" ${r.status==='cancelled'?'selected':''}>Cancelled</option>
        </select>
      </td>
    </tr>`).join("");

  panel.innerHTML = `
    <div class="admin-head"><h1>Reservations</h1></div>
    <table class="data-table">
      <thead><tr><th>Guest</th><th>Party</th><th>Date / Time</th><th>Phone</th><th>Status</th><th>Update</th></tr></thead>
      <tbody>${rows || `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:24px;">No reservations yet.</td></tr>`}</tbody>
    </table>`;
}
async function updateReservationStatus(id, status){
  const client = getSupabaseClient();
  await client.from("reservations").update({ status }).eq("id", id);
  if(status === "completed" || status === "cancelled"){
    await client.from("restaurant_tables").update({
      status: "Available", guest_note: null, reservation_id: null,
    }).eq("reservation_id", id);
  }
  loadReservations();
}

/* ---------- Live Table Status board ---------- */
async function loadTableBoard(){
  const client = getSupabaseClient();
  const panel = document.getElementById("panel-tablestatus");
  const { data: tables } = await client.from("restaurant_tables").select("*").eq("is_active", true).order("table_name");

  const tiles = (tables || []).map(t => {
    const statusClass = t.status.toLowerCase();
    let actions = "";
    if(t.status === "Available") actions = `<button onclick="seatWalkIn('${t.id}')">Seat Walk-in</button><button onclick="markReserved('${t.id}')">Mark Reserved</button>`;
    else if(t.status === "Reserved") actions = `<button onclick="seatReserved('${t.id}')">Seat Now</button><button onclick="releaseTable('${t.id}')">Release</button>`;
    else if(t.status === "Occupied") actions = `<button onclick="releaseTable('${t.id}')">Clear Table</button>`;

    return `
      <div class="table-tile">
        <div class="table-tile-num">${t.table_name} <span style="font-weight:400;color:var(--muted);font-size:12px;">· seats ${t.capacity}</span></div>
        <span class="badge badge-${statusClass}">${t.status}</span>
        ${t.guest_note ? `<div style="font-size:12px;color:var(--muted);margin-top:8px;">${t.guest_note}</div>` : ""}
        <div class="table-tile-actions">${actions}</div>
      </div>`;
  }).join("");

  panel.innerHTML = `
    <div class="admin-head"><h1>Live Table Status</h1></div>
    <p style="color:var(--muted); font-size:13px; margin-bottom:18px;">Seat walk-ins directly, or mark a table Reserved ahead of a phone booking. Online reservations link here automatically when a table is free.</p>
    <div class="table-board">${tiles || `<p style="color:var(--muted);">No active tables yet — add some in the Restaurant Tables tab.</p>`}</div>`;
}
async function seatWalkIn(id){
  const note = prompt("Guest name (optional):", "") || "Walk-in guest";
  const client = getSupabaseClient();
  await client.from("restaurant_tables").update({ status: "Occupied", guest_note: note }).eq("id", id);
  loadTableBoard();
}
async function markReserved(id){
  const note = prompt("Guest name / time (optional):", "");
  const client = getSupabaseClient();
  await client.from("restaurant_tables").update({ status: "Reserved", guest_note: note || null }).eq("id", id);
  loadTableBoard();
}
async function seatReserved(id){
  const client = getSupabaseClient();
  await client.from("restaurant_tables").update({ status: "Occupied" }).eq("id", id);
  loadTableBoard();
}
async function releaseTable(id){
  const client = getSupabaseClient();
  await client.from("restaurant_tables").update({ status: "Available", guest_note: null, reservation_id: null }).eq("id", id);
  loadTableBoard();
}

/* ---------- Restaurant Tables (CRUD) ---------- */
async function loadTablesAdmin(){
  const client = getSupabaseClient();
  const panel = document.getElementById("panel-tables");
  const { data } = await client.from("restaurant_tables").select("*").order("table_name");
  const rows = (data || []).map(t => `
    <tr>
      <td>${t.table_name}</td><td>${t.capacity}</td><td>${t.area || ""}</td>
      <td>${t.is_active ? "Active" : "Hidden"}</td>
      <td>
        <button class="small-btn" onclick='editTable(${JSON.stringify(t)})'>Edit</button>
        <button class="small-btn danger" onclick="deleteTable('${t.id}')">Delete</button>
      </td>
    </tr>`).join("");

  panel.innerHTML = `
    <div class="admin-head"><h1>Restaurant Tables</h1><button class="small-btn primary" onclick="editTable(null)">+ Add table</button></div>
    <table class="data-table">
      <thead><tr><th>Name</th><th>Capacity</th><th>Area</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>${rows || `<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:24px;">No tables yet.</td></tr>`}</tbody>
    </table>
    <div id="tableEditForm"></div>`;
}
function editTable(t){
  const box = document.getElementById("tableEditForm");
  box.innerHTML = `
    <div class="card" style="margin-top:18px; max-width:440px;">
      <b style="font-family:var(--font-display); font-size:17px; font-weight:600;">${t ? "Edit" : "Add"} table</b>
      <div class="field"><label>Table name</label><input id="tName" value="${t?.table_name||''}" placeholder="e.g. Table 7"></div>
      <div class="field"><label>Capacity (seats)</label><input id="tCap" type="number" value="${t?.capacity||''}"></div>
      <div class="field"><label>Area</label><input id="tArea" value="${t?.area||''}" placeholder="e.g. Main Dining Room"></div>
      <div class="field"><label><input type="checkbox" id="tActive" ${t?.is_active!==false?'checked':''}> Active (usable for reservations)</label></div>
      <button class="small-btn primary" onclick="saveTable(${t?`'${t.id}'`:'null'})">Save</button>
    </div>`;
}
async function saveTable(id){
  const client = getSupabaseClient();
  const payload = {
    table_name: document.getElementById("tName").value,
    capacity: Number(document.getElementById("tCap").value),
    area: document.getElementById("tArea").value,
    is_active: document.getElementById("tActive").checked,
  };
  if(id) await client.from("restaurant_tables").update(payload).eq("id", id);
  else await client.from("restaurant_tables").insert(payload);
  loadTablesAdmin();
}
async function deleteTable(id){
  if(!confirm("Delete this table?")) return;
  const client = getSupabaseClient();
  await client.from("restaurant_tables").delete().eq("id", id);
  loadTablesAdmin();
}

/* ---------- Menu items ---------- */
async function loadMenuAdmin(){
  const client = getSupabaseClient();
  const panel = document.getElementById("panel-menu");
  const { data } = await client.from("menu_items").select("*").order("category");
  const rows = (data || []).map(m => `
    <tr>
      <td>${m.name}</td><td>${m.category||""}</td><td>K${m.price}</td>
      <td>${m.is_featured ? "★ Featured" : ""}</td>
      <td>${m.is_active ? "Active" : "Hidden"}</td>
      <td>
        <button class="small-btn" onclick='editMenuItem(${JSON.stringify(m)})'>Edit</button>
        <button class="small-btn danger" onclick="deleteMenuItem('${m.id}')">Delete</button>
      </td>
    </tr>`).join("");

  panel.innerHTML = `
    <div class="admin-head"><h1>Menu Items</h1><button class="small-btn primary" onclick="editMenuItem(null)">+ Add item</button></div>
    <table class="data-table">
      <thead><tr><th>Name</th><th>Category</th><th>Price</th><th>Featured</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>${rows || `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:24px;">No menu items yet.</td></tr>`}</tbody>
    </table>
    <div id="menuEditForm"></div>`;
}
function editMenuItem(m){
  const box = document.getElementById("menuEditForm");
  box.innerHTML = `
    <div class="card" style="margin-top:18px; max-width:460px;">
      <b style="font-family:var(--font-display); font-size:17px; font-weight:600;">${m ? "Edit" : "Add"} menu item</b>
      <div class="field"><label>Name</label><input id="mName" value="${m?.name||''}"></div>
      <div class="field"><label>Description</label><textarea id="mDesc" rows="2">${m?.description||''}</textarea></div>
      <div class="field"><label>Category</label><input id="mCat" value="${m?.category||''}" placeholder="Starters / Mains / Desserts / Drinks"></div>
      <div class="field"><label>Price (K)</label><input id="mPrice" type="number" value="${m?.price||''}"></div>
      <div class="field"><label>Image URL</label><input id="mImg" value="${m?.image_url||''}"></div>
      <div class="field"><label><input type="checkbox" id="mFeatured" ${m?.is_featured?'checked':''}> Featured on homepage</label></div>
      <div class="field"><label><input type="checkbox" id="mActive" ${m?.is_active!==false?'checked':''}> Active (visible on menu)</label></div>
      <button class="small-btn primary" onclick="saveMenuItem(${m?`'${m.id}'`:'null'})">Save</button>
    </div>`;
}
async function saveMenuItem(id){
  const client = getSupabaseClient();
  const payload = {
    name: document.getElementById("mName").value,
    description: document.getElementById("mDesc").value,
    category: document.getElementById("mCat").value,
    price: Number(document.getElementById("mPrice").value),
    image_url: document.getElementById("mImg").value,
    is_featured: document.getElementById("mFeatured").checked,
    is_active: document.getElementById("mActive").checked,
  };
  if(id) await client.from("menu_items").update(payload).eq("id", id);
  else await client.from("menu_items").insert(payload);
  loadMenuAdmin();
}
async function deleteMenuItem(id){
  if(!confirm("Delete this menu item?")) return;
  const client = getSupabaseClient();
  await client.from("menu_items").delete().eq("id", id);
  loadMenuAdmin();
}

/* ---------- Gallery admin ---------- */
async function loadGalleryAdmin(){
  const client = getSupabaseClient();
  const panel = document.getElementById("panel-gallery");
  const { data } = await client.from("gallery_images").select("*").order("sort_order");
  const items = (data || []).map(g => `
    <div class="gallery-item" style="position:relative;">
      <img src="${g.image_url}">
      <button class="small-btn danger" style="position:absolute;top:8px;right:8px;" onclick="deleteGalleryImage('${g.id}')">Delete</button>
    </div>`).join("");

  panel.innerHTML = `
    <div class="admin-head"><h1>Gallery</h1></div>
    <div class="card" style="margin-bottom:20px;">
      <b style="font-family:var(--font-display); font-size:17px; font-weight:600;">Add photo</b>
      <div class="field" style="margin-top:12px;"><label>Image URL (upload via Supabase Storage, then paste the link)</label><input id="newGalleryUrl" placeholder="https://..."></div>
      <div class="field"><label>Caption (optional)</label><input id="newGalleryCaption"></div>
      <button class="small-btn primary" onclick="addGalleryImage()">Add to gallery</button>
    </div>
    <div class="gallery-grid">${items || `<p style="color:var(--muted);">No photos yet.</p>`}</div>`;
}
async function addGalleryImage(){
  const url = document.getElementById("newGalleryUrl").value.trim();
  if(!url) return;
  const caption = document.getElementById("newGalleryCaption").value.trim();
  const client = getSupabaseClient();
  await client.from("gallery_images").insert({ image_url: url, caption, sort_order: Date.now() });
  loadGalleryAdmin();
}
async function deleteGalleryImage(id){
  const client = getSupabaseClient();
  await client.from("gallery_images").delete().eq("id", id);
  loadGalleryAdmin();
}

/* ---------- Website images ---------- */
async function loadSiteImagesAdmin(){
  const client = getSupabaseClient();
  const panel = document.getElementById("panel-images");
  const keys = [
    { key: "hero", label: "Hero (homepage top)" },
    { key: "about_main", label: "About — main photo" },
    { key: "about_float", label: "About — floating photo" },
  ];
  const { data } = await client.from("site_images").select("*");
  const map = {}; (data||[]).forEach(r => map[r.image_key] = r.image_url);

  panel.innerHTML = `
    <div class="admin-head"><h1>Website Images</h1></div>
    <p style="color:var(--muted); font-size:13px; margin-bottom:18px;">Update the main images shown on the public website.</p>
    <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:16px;">
      ${keys.map(k => `
        <div class="card">
          <b style="text-transform:capitalize;">${k.label}</b>
          <img src="${map[k.key] || 'https://loremflickr.com/300/180/restaurant?lock='+k.key}" style="width:100%; border-radius:8px; margin:10px 0; height:120px; object-fit:cover;">
          <input id="img-${k.key}" placeholder="New image URL" value="${map[k.key]||''}" style="width:100%; border:1px solid var(--line); border-radius:8px; padding:8px; font-size:12.5px; margin-bottom:8px;">
          <button class="small-btn primary" onclick="saveSiteImage('${k.key}')" style="width:100%;">Save</button>
        </div>`).join("")}
    </div>`;
}
async function saveSiteImage(key){
  const url = document.getElementById("img-" + key).value.trim();
  if(!url) return;
  const client = getSupabaseClient();
  await client.from("site_images").upsert({ image_key: key, image_url: url }, { onConflict: "image_key" });
  loadSiteImagesAdmin();
}

/* ---------- Website text ---------- */
const EDITABLE_TEXT_FIELDS = [
  { key: "hero_headline", label: "Hero headline" },
  { key: "hero_subtext", label: "Hero subtext" },
  { key: "about_text", label: "About paragraph" },
  { key: "footer_note", label: "Footer note" },
];
async function loadSiteContentAdmin(){
  const client = getSupabaseClient();
  const panel = document.getElementById("panel-content");
  const { data } = await client.from("site_content").select("*");
  const map = {}; (data||[]).forEach(r => map[r.content_key] = r.content_value);

  panel.innerHTML = `
    <div class="admin-head"><h1>Website Text</h1></div>
    <p style="color:var(--muted); font-size:13px; margin-bottom:18px;">Edit any text shown on the public website — no code changes needed.</p>
    <div class="card">
      ${EDITABLE_TEXT_FIELDS.map(f => `
        <div class="field">
          <label>${f.label}</label>
          <textarea id="txt-${f.key}" rows="2">${map[f.key] || ""}</textarea>
        </div>`).join("")}
      <button class="small-btn primary" onclick="saveAllSiteContent()">Save all text</button>
    </div>`;
}
async function saveAllSiteContent(){
  const client = getSupabaseClient();
  const rows = EDITABLE_TEXT_FIELDS.map(f => ({
    content_key: f.key,
    content_value: document.getElementById("txt-" + f.key).value,
  }));
  await client.from("site_content").upsert(rows, { onConflict: "content_key" });
  alert("Website text updated.");
}

/* ---------- Business hours ---------- */
const WEEKDAYS = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
async function loadBusinessHours(){
  const client = getSupabaseClient();
  const panel = document.getElementById("panel-hours");
  const { data } = await client.from("business_hours").select("*").order("weekday");
  const map = {}; (data||[]).forEach(r => map[r.weekday] = r);

  panel.innerHTML = `
    <div class="admin-head"><h1>Business Hours</h1></div>
    <table class="data-table">
      <thead><tr><th>Day</th><th>Open</th><th>Start</th><th>End</th></tr></thead>
      <tbody>
        ${WEEKDAYS.map((d,i)=>{
          const row = map[i] || {};
          return `<tr>
            <td>${d}</td>
            <td><input type="checkbox" id="open-${i}" ${row.is_open!==false?'checked':''}></td>
            <td><input type="time" id="start-${i}" value="${row.start_time||'12:00'}"></td>
            <td><input type="time" id="end-${i}" value="${row.end_time||'22:00'}"></td>
          </tr>`;
        }).join("")}
      </tbody>
    </table>
    <button class="small-btn primary" style="margin-top:14px;" onclick="saveBusinessHours()">Save hours</button>`;
}
async function saveBusinessHours(){
  const client = getSupabaseClient();
  const rows = WEEKDAYS.map((d,i)=>({
    weekday: i,
    is_open: document.getElementById("open-"+i).checked,
    start_time: document.getElementById("start-"+i).value,
    end_time: document.getElementById("end-"+i).value,
  }));
  await client.from("business_hours").upsert(rows, { onConflict: "weekday" });
  alert("Hours updated.");
}

/* ---------- Blocked dates ---------- */
async function loadBlockedDates(){
  const client = getSupabaseClient();
  const panel = document.getElementById("panel-blocked");
  const { data } = await client.from("blocked_dates").select("*").order("blocked_date");
  const rows = (data||[]).map(b => `<tr><td>${b.blocked_date}</td><td>${b.reason||''}</td><td><button class="small-btn danger" onclick="removeBlockedDate('${b.id}')">Remove</button></td></tr>`).join("");

  panel.innerHTML = `
    <div class="admin-head"><h1>Blocked Dates</h1></div>
    <div class="card" style="margin-bottom:20px; max-width:420px;">
      <div class="field"><label>Date</label><input type="date" id="newBlockDate"></div>
      <div class="field"><label>Reason (optional)</label><input id="newBlockReason"></div>
      <button class="small-btn primary" onclick="addBlockedDate()">Block date</button>
    </div>
    <table class="data-table">
      <thead><tr><th>Date</th><th>Reason</th><th></th></tr></thead>
      <tbody>${rows || `<tr><td colspan="3" style="text-align:center;color:var(--muted);padding:20px;">No blocked dates.</td></tr>`}</tbody>
    </table>`;
}
async function addBlockedDate(){
  const date = document.getElementById("newBlockDate").value;
  if(!date) return;
  const reason = document.getElementById("newBlockReason").value;
  const client = getSupabaseClient();
  await client.from("blocked_dates").insert({ blocked_date: date, reason });
  loadBlockedDates();
}
async function removeBlockedDate(id){
  const client = getSupabaseClient();
  await client.from("blocked_dates").delete().eq("id", id);
  loadBlockedDates();
}

/* ---------- Restaurant settings ---------- */
async function loadSettingsAdmin(){
  const client = getSupabaseClient();
  const panel = document.getElementById("panel-settings");
  const { data } = await client.from("restaurant_settings").select("*").limit(1).maybeSingle();

  panel.innerHTML = `
    <div class="admin-head"><h1>Restaurant Settings</h1></div>
    <div class="card" style="max-width:480px;">
      <div class="field"><label>Restaurant name</label><input id="setName" value="${data?.restaurant_name||''}"></div>
      <div class="field"><label>Email</label><input id="setEmail" value="${data?.restaurant_email||''}"></div>
      <div class="field"><label>Phone</label><input id="setPhone" value="${data?.restaurant_phone||''}"></div>
      <div class="field"><label>Address</label><input id="setAddress" value="${data?.restaurant_address||''}"></div>
      <div class="field"><label>Max party size</label><input id="setMaxParty" type="number" value="${data?.max_party_size||10}"></div>
      <div class="field"><label>Deposit amount (K)</label><input id="setDeposit" type="number" value="${data?.deposit_amount||50}"></div>
      <div class="field"><label>Slot interval (minutes)</label><input id="setInterval" type="number" value="${data?.slot_interval_minutes||30}"></div>
      <div class="field"><label>Booking notice (hours)</label><input id="setNotice" type="number" value="${data?.booking_notice_hours||2}"></div>
      <button class="small-btn primary" onclick="saveSettings('${data?.id||''}')">Save settings</button>
    </div>
    <div style="margin-top:24px;"><button class="small-btn" onclick="handleLogout()">Sign out</button></div>`;
}
async function saveSettings(id){
  const client = getSupabaseClient();
  const payload = {
    restaurant_name: document.getElementById("setName").value,
    restaurant_email: document.getElementById("setEmail").value,
    restaurant_phone: document.getElementById("setPhone").value,
    restaurant_address: document.getElementById("setAddress").value,
    max_party_size: Number(document.getElementById("setMaxParty").value),
    deposit_amount: Number(document.getElementById("setDeposit").value),
    slot_interval_minutes: Number(document.getElementById("setInterval").value),
    booking_notice_hours: Number(document.getElementById("setNotice").value),
  };
  if(id) await client.from("restaurant_settings").update(payload).eq("id", id);
  else await client.from("restaurant_settings").insert(payload);
  alert("Settings saved.");
}
async function handleLogout(){
  const client = getSupabaseClient();
  await client.auth.signOut();
  location.href = "admin-login.html";
}

/* ---------- Init ---------- */
document.addEventListener("DOMContentLoaded", async ()=>{
  const ok = await guardAdminAccess();
  if(!ok) return;
  document.querySelectorAll(".admin-tab").forEach(tab => {
    tab.addEventListener("click", () => switchTab(tab.dataset.tab));
  });
  switchTab("overview");
});
