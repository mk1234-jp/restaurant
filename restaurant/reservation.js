/* ============================================================
   Restaurant Reservation System — Reservation flow logic
   ============================================================ */

let resState = { step: 1, partySize: null, date: "", time: "", tableCandidate: null, name: "", email: "", phone: "", notes: "" };
let SETTINGS_CACHE = null;
let HOURS_CACHE = [];
let TABLES_CACHE = [];

function goToStep(n){
  resState.step = n;
  document.querySelectorAll(".step-dot").forEach((d,i)=> d.classList.toggle("active", i < n));
  document.querySelectorAll(".res-step").forEach(s => s.style.display = "none");
  document.getElementById("step" + n).style.display = "block";
}

function renderPartyGrid(){
  const max = (SETTINGS_CACHE && SETTINGS_CACHE.max_party_size) || 10;
  const grid = document.getElementById("partyGrid");
  let html = "";
  for(let i=1;i<=Math.min(max,10);i++){
    html += `<button type="button" class="party-btn" id="party-${i}" onclick="selectParty(${i})">${i}</button>`;
  }
  grid.innerHTML = html;
}
function selectParty(n){
  resState.partySize = n;
  document.querySelectorAll(".party-btn").forEach(b => b.classList.remove("selected"));
  document.getElementById("party-" + n).classList.add("selected");
  document.getElementById("nextFromStep1").disabled = false;
}

async function generateSlotsForDate(dateStr){
  const client = getSupabaseClient();
  const weekday = new Date(dateStr + "T00:00:00").getDay();
  const hours = HOURS_CACHE.find(h => h.weekday === weekday);
  if(!hours || !hours.is_open) return [];

  // Check blocked dates
  if(client){
    const { data: blocked } = await client.from("blocked_dates").select("id").eq("blocked_date", dateStr).maybeSingle();
    if(blocked) return [];
  }

  const interval = (SETTINGS_CACHE && SETTINGS_CACHE.slot_interval_minutes) || 30;
  const noticeHours = (SETTINGS_CACHE && SETTINGS_CACHE.booking_notice_hours) || 2;

  const [openH, openM] = hours.start_time.split(":").map(Number);
  const [closeH, closeM] = hours.end_time.split(":").map(Number);

  let slots = [];
  let cursor = new Date(dateStr + "T00:00:00");
  cursor.setHours(openH, openM, 0, 0);
  const closeTime = new Date(dateStr + "T00:00:00");
  closeTime.setHours(closeH, closeM, 0, 0);

  const earliestAllowed = new Date(Date.now() + noticeHours * 3600 * 1000);

  while(cursor < closeTime){
    if(cursor >= earliestAllowed){
      slots.push(new Date(cursor));
    }
    cursor = new Date(cursor.getTime() + interval * 60000);
  }
  return slots;
}

function renderSlots(slots){
  const grid = document.getElementById("slotGrid");
  if(slots.length === 0){
    grid.innerHTML = `<p style="color:var(--muted);grid-column:1/-1;">No available times for this date — try another date.</p>`;
    return;
  }
  grid.innerHTML = slots.map(s => {
    const label = s.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const iso = s.toISOString();
    return `<button type="button" class="slot-btn" data-iso="${iso}" onclick="selectSlot('${iso}','${label}')">${label}</button>`;
  }).join("");
}

async function onDateChange(){
  const date = document.getElementById("resDate").value;
  if(!date) return;
  resState.date = date;
  resState.time = "";
  document.getElementById("nextFromStep2").disabled = true;
  const slots = await generateSlotsForDate(date);
  renderSlots(slots);
}

function selectSlot(iso, label){
  resState.time = label;
  resState.timeIso = iso;
  document.querySelectorAll(".slot-btn").forEach(b => b.classList.remove("selected"));
  document.querySelector(`.slot-btn[data-iso="${iso}"]`).classList.add("selected");
  document.getElementById("nextFromStep2").disabled = false;
}

function updateSummary(){
  const s = document.getElementById("resSummary");
  const deposit = (SETTINGS_CACHE && SETTINGS_CACHE.deposit_amount) || 50;
  s.innerHTML = `
    <div class="drawer-row-like"><span>Party size</span><b>${resState.partySize} guests</b></div>
    <div class="drawer-row-like"><span>Date</span><b>${resState.date}</b></div>
    <div class="drawer-row-like"><span>Time</span><b>${resState.time}</b></div>
    <div class="drawer-row-like" style="border-top:1px solid var(--line);padding-top:10px;margin-top:6px;"><span>Deposit due now</span><b>K${deposit}</b></div>
  `;
}

function proceedFromStep2(){
  updateSummary();
  goToStep(3);
}

function proceedFromStep3(e){
  e.preventDefault();
  resState.name = document.getElementById("guestName").value.trim();
  resState.email = document.getElementById("guestEmail").value.trim();
  resState.phone = document.getElementById("guestPhone").value.trim();
  resState.notes = document.getElementById("guestNotes").value.trim();
  updateSummary();
  goToStep(4);
  launchPayment();
}

function launchPayment(){
  const deposit = (SETTINGS_CACHE && SETTINGS_CACHE.deposit_amount) || 50;
  if(!CONFIG.FLUTTERWAVE_PUBLIC_KEY || CONFIG.FLUTTERWAVE_PUBLIC_KEY.includes("PASTE_YOUR")){
    document.getElementById("paymentArea").innerHTML = `
      <div class="setup-warning">Flutterwave key not set yet — edit config.js with your real public key to enable live payments. Showing a simulated payment button for now.</div>
      <button class="btn btn-gold" style="width:100%;justify-content:center;" onclick="simulatePaymentSuccess()">Simulate deposit payment (K${deposit})</button>
    `;
    return;
  }
  document.getElementById("paymentArea").innerHTML = `<button class="btn btn-gold" style="width:100%;justify-content:center;" onclick="startFlutterwaveCheckout()">Pay deposit — K${deposit}</button>`;
}

function startFlutterwaveCheckout(){
  const deposit = (SETTINGS_CACHE && SETTINGS_CACHE.deposit_amount) || 50;
  FlutterwaveCheckout({
    public_key: CONFIG.FLUTTERWAVE_PUBLIC_KEY,
    tx_ref: "reservation_" + Date.now(),
    amount: deposit,
    currency: "ZMW",
    customer: { email: resState.email, phone_number: resState.phone, name: resState.name },
    customizations: { title: "Table Reservation Deposit", description: `${resState.partySize} guests, ${resState.date} ${resState.time}` },
    callback: function(response){
      if(response.status === "successful" || response.status === "completed"){
        saveReservationToSupabase(response.transaction_id);
      }
    },
    onclose: function(){},
  });
}
function simulatePaymentSuccess(){
  saveReservationToSupabase("SIMULATED-" + Date.now());
}

async function saveReservationToSupabase(txRef){
  const client = getSupabaseClient();
  const deposit = (SETTINGS_CACHE && SETTINGS_CACHE.deposit_amount) || 50;
  const durationMin = (SETTINGS_CACHE && SETTINGS_CACHE.default_reservation_duration_minutes) || 90;

  if(client){
    try{
      // Generate the ID ourselves — public visitors can only INSERT
      // reservations, not read them back, so we can't rely on .select().
      const reservationId = (crypto && crypto.randomUUID) ? crypto.randomUUID() : ("res_" + Date.now());

      const startTime = resState.time; // "HH:MM"
      const [h, m] = startTime.split(":").map(Number);
      const endMinutes = h * 60 + m + durationMin;
      const endTime = `${String(Math.floor(endMinutes/60)%24).padStart(2,"0")}:${String(endMinutes%60).padStart(2,"0")}`;

      await client.from("reservations").insert({
        id: reservationId,
        full_name: resState.name,
        email: resState.email,
        phone: resState.phone,
        party_size: resState.partySize,
        reservation_date: resState.date,
        start_time: startTime + ":00",
        end_time: endTime + ":00",
        status: "confirmed",
        special_requests: resState.notes || null,
        deposit_paid: deposit,
        payment_ref: txRef,
      });

      // Find a table big enough that's currently free on the floor board,
      // and mark it Reserved — keeps the admin Table Status board in sync.
      // NOTE: this is a simplified same-day floor link, not a full
      // date/time overlap engine — for guaranteed no-double-booking across
      // exact future time slots, that logic should live in a Supabase Edge
      // Function (server-side, since guests can't read other reservations).
      const { data: freeTable } = await client
        .from("restaurant_tables")
        .select("id")
        .eq("is_active", true)
        .eq("status", "Available")
        .gte("capacity", resState.partySize)
        .order("capacity", { ascending: true })
        .limit(1)
        .maybeSingle();

      if(freeTable){
        await client.from("restaurant_tables").update({
          status: "Reserved",
          guest_note: `${resState.name} — ${resState.partySize} guests, ${resState.date} ${resState.time}`,
          reservation_id: reservationId,
        }).eq("id", freeTable.id);
      }
    }catch(e){
      console.warn("Could not save reservation to Supabase:", e);
    }
  }
  showReservationSuccess();
}

function showReservationSuccess(){
  document.getElementById("step4").innerHTML = `
    <div style="text-align:center; padding:20px 0;">
      <div style="font-size:40px; margin-bottom:14px;">✅</div>
      <h3 style="font-family:var(--font-display); font-size:26px; font-weight:600; margin-bottom:8px;">Reservation confirmed</h3>
      <p style="color:var(--muted); font-size:14px; margin-bottom:20px;">A confirmation will be sent to your WhatsApp shortly.</p>
      <div class="card" style="text-align:left; max-width:360px; margin:0 auto;">
        <div class="drawer-row-like"><span>Guest</span><b>${resState.name}</b></div>
        <div class="drawer-row-like"><span>Party</span><b>${resState.partySize} guests</b></div>
        <div class="drawer-row-like"><span>Date</span><b>${resState.date}</b></div>
        <div class="drawer-row-like"><span>Time</span><b>${resState.time}</b></div>
      </div>
      <a href="index.html" class="btn btn-primary" style="margin-top:24px;">Back to home</a>
    </div>`;
}

document.addEventListener("DOMContentLoaded", async ()=>{
  const client = getSupabaseClient();
  SETTINGS_CACHE = await loadSettings();

  if(client){
    const { data: hours } = await client.from("business_hours").select("*");
    HOURS_CACHE = hours || [];
  }
  if(HOURS_CACHE.length === 0){
    // fallback hours: open every day 12:00-22:00
    HOURS_CACHE = [0,1,2,3,4,5,6].map(w => ({ weekday: w, is_open: true, start_time: "12:00", end_time: "22:00" }));
  }

  renderPartyGrid();
  const today = new Date().toISOString().split("T")[0];
  document.getElementById("resDate").min = today;
});
