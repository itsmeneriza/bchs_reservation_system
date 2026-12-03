/**
 * Admin Utilities
 * Pure helpers shared across all admin modules.
 */

function escapeAdminText(value) {
  const escaped = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };
  return String(value ?? "").replace(
    /[&<>"']/g,
    (character) => escaped[character],
  );
}

function escapeAdminJsArgument(value) {
  const encoded = JSON.stringify(String(value))
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
  return escapeAdminText(encoded);
}

// ─── Facility Helpers ─────────────────────────────────────────────────────────────

function getFacilityName(id) {
  if (id === "global") return "ALL FACILITIES";
  const key = String(id ?? "").trim().toLowerCase();
  if (!key) return id;
  const facility = facilities.find(
    (item) =>
      String(item.id ?? "").trim().toLowerCase() === key ||
      String(item.name ?? "").trim().toLowerCase() === key,
  );
  return facility?.name || id;
}

function adminFacilitiesMatch(firstId, firstName, secondId, secondName) {
  if (firstId === "global" || secondId === "global") return true;

  const keysFor = (id, name) => {
    const keys = new Set(
      [id, name]
        .map((value) => String(value ?? "").trim().toLowerCase())
        .filter(Boolean),
    );
    const facility = facilities.find(
      (item) =>
        keys.has(String(item.id ?? "").trim().toLowerCase()) ||
        keys.has(String(item.name ?? "").trim().toLowerCase()),
    );
    if (facility) {
      keys.add(String(facility.id ?? "").trim().toLowerCase());
      keys.add(String(facility.name ?? "").trim().toLowerCase());
    }
    return keys;
  };
  const firstKeys = keysFor(firstId, firstName);
  return [...keysFor(secondId, secondName)].some((key) => firstKeys.has(key));
}

function isAdminWeekendDate(dateStr) {
  if (typeof dateStr !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }
  const [year, month, day] = dateStr.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const dayOfWeek = date.getUTCDay();
  return dayOfWeek === 0 || dayOfWeek === 6;
}

function isAdminGroundsFacility(facilityId) {
  return String(facilityId || "").trim().toLowerCase() === "grounds";
}

// ─── Time Formatters ─────────────────────────────────────────────────────────
// Delegates to shared DateUtils (loaded via <script src="/scripts/DateUtils.js"> in admin.html).

function convertTo12Hour(t) {
  return DateUtils.convertTo12Hour(t);
}

function formatApptTime(t) {
  return DateUtils.formatApptTime(t);
}

function formatDateSimple(d) {
  return d ? DateUtils.formatDateOnly(d) || "-" : "-";
}

function formatDateTimeSimple(d) {
  return d ? DateUtils.formatDateTime(d) || "-" : "-";
}

// ─── Time Option Builder ──────────────────────────────────────────────────────

function buildTimeOptions() {
  const options = [];
  for (let h = 7; h <= 18; h++) {
    for (let m of [0, 30]) {
      if (h === 18 && m === 30) continue;
      const hour12 = h % 12 || 12;
      const ampm = h < 12 ? "AM" : "PM";
      const label = `${hour12}:${m === 0 ? "00" : "30"} ${ampm}`;
      const value = `${String(h).padStart(2, "0")}:${m === 0 ? "00" : "30"}`;
      options.push(`<option value="${value}">${label}</option>`);
    }
  }
  return options.join("");
}

// ─── Staff Helpers ────────────────────────────────────────────────────────────

function isStaffMember(email) {
  if (!email) return false;
  return staff.some((s) => s.email.toLowerCase() === email.toLowerCase());
}

function isStaffRequest(req) {
  if (!req) return false;
  if (req.isStaff === true) return true;
  return isStaffMember(req.email);
}

function getStaffDisplayId(req) {
  if (!isStaffRequest(req)) return "";

  const directId =
    req.staffNumber ||
    req.request_data?.staffNumber ||
    req.staffs?.staff_id ||
    req.staffs?.staffId ||
    "";
  if (String(directId).trim()) return String(directId).trim();

  const matchedStaff = staff.find((item) => {
    const emailMatches =
      req.email &&
      item.email &&
      String(item.email).trim().toLowerCase() ===
        String(req.email).trim().toLowerCase();
    const idMatches =
      req.staffId &&
      (item.id === req.staffId ||
        item.staffId === req.staffId ||
        item.staff_id === req.staffId);
    return emailMatches || idMatches;
  });

  return String(
    matchedStaff?.staff_id ||
      matchedStaff?.staffId ||
      req.contact ||
      "",
  ).trim();
}

// ─── Gradient Helper ─────────────────────────────────────────────────────────

const GRADIENT_PALETTES = [
  "linear-gradient(135deg, #667eea, #764ba2)",
  "linear-gradient(135deg, #f093fb, #f5576c)",
  "linear-gradient(135deg, #4facfe, #00f2fe)",
  "linear-gradient(135deg, #43e97b, #38f9d7)",
  "linear-gradient(135deg, #fa709a, #fee140)",
  "linear-gradient(135deg, #a18cd1, #fbc2eb)",
  "linear-gradient(135deg, #fccb90, #d57eeb)",
  "linear-gradient(135deg, #e0c3fc, #8ec5fc)",
  "linear-gradient(135deg, #f6d365, #fda085)",
  "linear-gradient(135deg, #96fbc4, #f9f586)",
];

function randomGradient() {
  const g =
    GRADIENT_PALETTES[Math.floor(Math.random() * GRADIENT_PALETTES.length)];
  return `__gradient__${g}`;
}

// ─── Toast ────────────────────────────────────────────────────────────────────

function showToast(m, t) {
  const el = document.createElement("div");
  el.className = `toast ${t}`;
  el.textContent = m;
  const container = document.getElementById("toastContainer");
  if (container) {
    container.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }
}

// ─── API Helper ───────────────────────────────────────────────────────────────

async function patchRequest(id, update) {
  try {
    const response = await window.adminFetch(`/api/requests/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(update),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error(
        `Could not update reservation ${id}:`,
        {
          status: response.status,
          message: result.message || response.statusText,
          error: result.error,
        },
      );
      return false;
    }
    return true;
  } catch (error) {
    console.error(`Could not update reservation ${id}:`, error);
    return false;
  }
}

// ─── Conflict Detection ───────────────────────────────────────────────────────

/**
 * Returns the set of booked hour-slots (e.g. '08:00') for a given facility + date,
 * excluding an optional reservationId (so edits don't conflict with themselves).
 */
function getAdminBookedHours(facilityId, dateStr, excludeId = null) {
  const takenHours = new Set();
  requests.forEach((r) => {
    if (r.id === excludeId) return;
    if (["cancelled", "refused", "rejected"].includes(r.status)) return;
    if (!["approved", "pending", "blocked"].includes(r.status)) return;
    const matchesFacility = adminFacilitiesMatch(
      r.facilityId,
      r.facilityName,
      facilityId,
      getFacilityName(facilityId),
    );
    if (!matchesFacility || r.date !== dateStr) return;
    const [startH, startM] = r.startTime.split(":").map(Number);
    const [endH, endM] = r.endTime.split(":").map(Number);
    // Walk in 30-minute increments from the booking's actual start to its end (exclusive)
    let cur = startH * 60 + startM;
    const endMins = endH * 60 + endM;
    while (cur < endMins) {
      const hh = String(Math.floor(cur / 60)).padStart(2, "0");
      const mm = cur % 60 === 0 ? "00" : "30";
      takenHours.add(`${hh}:${mm}`);
      cur += 30;
    }
  });
  return takenHours;
}

/**
 * Applies red styling to taken time options in a <select> element.
 * Clears red styling from options that are now free.
 */
function applyConflictStyling(selectEl, takenHours) {
  if (!selectEl) return;
  selectEl.querySelectorAll("option").forEach((opt) => {
    if (!opt.value) return;
    // Match both HH:00 and HH:30 keys
    const hourKey = opt.value.substring(0, 5);
    const isTaken = takenHours.has(hourKey);
    if (isTaken) {
      opt.style.color = "#ef4444";
      opt.style.backgroundColor = "#fee2e2";
      opt.disabled = true;
      if (!opt.textContent.includes("(Unavailable)")) {
        opt.textContent += " (Unavailable)";
      }
    } else {
      opt.style.color = "";
      opt.style.backgroundColor = "";
      opt.disabled = false;
      opt.textContent = opt.textContent.replace(" (Unavailable)", "");
    }
  });
  // Clear selection if currently selected option is now disabled
  if (selectEl.selectedOptions[0]?.disabled) selectEl.value = "";
}

/**
 * Refreshes conflict highlighting for the manual reservation modal.
 * Call whenever facility or date changes.
 */
window.refreshManualConflicts = function () {
  const facilityId = document.getElementById("manualFacility")?.value;
  const dateStr = document.getElementById("manualDate")?.value;
  const startTime = document.getElementById("manualStartTime")?.value;
  const endTime = document.getElementById("manualEndTime")?.value;
  if (!facilityId || !dateStr) return;
  const weekendWarning = document.getElementById("manual-weekend-warning");
  const groundsUnavailable =
    isAdminGroundsFacility(facilityId) && isAdminWeekendDate(dateStr);
  if (weekendWarning) {
    weekendWarning.style.display = groundsUnavailable ? "block" : "none";
  }
  if (groundsUnavailable) {
    applyConflictStyling(document.getElementById("manualStartTime"), []);
    applyConflictStyling(document.getElementById("manualEndTime"), []);
  }
  const taken = getAdminBookedHours(facilityId, dateStr);
  applyConflictStyling(document.getElementById("manualStartTime"), taken);
  applyConflictStyling(document.getElementById("manualEndTime"), taken);

  // Show inline warning banner
  const banner = document.getElementById("manual-conflict-warning");
  if (!banner) return;
  const conflict = adminCheckConflict(facilityId, dateStr, startTime, endTime);
  if (conflict) {
    const isBlock = conflict.status === "blocked";
    banner.innerHTML = isBlock
      ? `<strong>Facility Unavailable</strong> — The facility is blocked for this time slot.`
      : `<strong>Time Conflict</strong> — This time overlaps with <em>${escapeAdminText(conflict.name)}</em> (${escapeAdminText(conflict.startTime)}–${escapeAdminText(conflict.endTime)}).`;
    banner.style.display = "block";
  } else {
    banner.style.display = "none";
  }
};

/**
 * Refreshes conflict highlighting for the add/edit event modal.
 * Call whenever location or date changes.
 */
window.refreshEventConflicts = function () {
  const locations =
    typeof getSelectedEventLocations === "function"
      ? getSelectedEventLocations()
      : [];
  const dateStr = document.getElementById("eventStartDate")?.value;
  const startTime = document.getElementById("eventStartTime")?.value;
  const endTime = document.getElementById("eventEndTime")?.value;
  if (!locations.length || !dateStr) {
    const banner = document.getElementById("event-conflict-warning");
    if (banner) banner.style.display = "none";
    return;
  }
  const saveBtn = document.getElementById("saveEventBtn");
  const excluded = saveBtn?._editingId ? "event_" + saveBtn._editingId : null;
  const taken = new Set(
    locations.flatMap((location) =>
      getAdminBookedHours(location.toLowerCase(), dateStr, excluded),
    ),
  );
  applyConflictStyling(document.getElementById("eventStartTime"), taken);
  applyConflictStyling(document.getElementById("eventEndTime"), taken);

  // Show inline warning banner
  const banner = document.getElementById("event-conflict-warning");
  if (!banner) return;
  const conflict = locations
    .map((location) =>
      adminCheckConflict(
        location.toLowerCase(),
        dateStr,
        startTime,
        endTime,
        excluded,
      ),
    )
    .find(Boolean);
  if (conflict) {
    const isBlock = conflict.status === "blocked";
    banner.innerHTML = isBlock
      ? `<strong>Facility Unavailable</strong> — The facility is blocked for this time slot.`
      : `<strong>Time Conflict</strong> — This time overlaps with <em>${escapeAdminText(conflict.name)}</em> (${escapeAdminText(conflict.startTime)}–${escapeAdminText(conflict.endTime)}).`;
    banner.style.display = "block";
  } else {
    banner.style.display = "none";
  }
};

/**
 * Returns the first conflicting reservation for the given facility/date/time range,
 * or null if the slot is free. Pass excludeId to skip a record (edit mode).
 */
function adminCheckConflict(
  facilityId,
  dateStr,
  startTime,
  endTime,
  excludeId = null,
) {
  if (!facilityId || !dateStr || !startTime || !endTime || startTime >= endTime)
    return null;
  return (
    requests.find((r) => {
      if (r.id === excludeId) return false;
      if (["cancelled", "refused", "rejected"].includes(r.status)) return false;
      if (!["approved", "accepted", "pending", "blocked"].includes(r.status))
        return false;
      const matchesFacility =
        adminFacilitiesMatch(
          r.facilityId,
          r.facilityName,
          facilityId,
          getFacilityName(facilityId),
        );
      const matchesDate = r.isSchoolEvent
        ? r.date <= dateStr && (r.endDate || r.date) >= dateStr
        : r.date === dateStr;
      if (!matchesFacility || !matchesDate) return false;
      if (r.status === "blocked" && r.isFullDayBlock) return true;
      // Overlap: existing starts before new ends AND existing ends after new starts
      return r.startTime < endTime && r.endTime > startTime;
    }) || null
  );
}

// ─── Payment Helpers ──────────────────────────────────────────────────────────

/**
 * Computes the down payment amount based on the booking total.
 * - totalAmount <= 2000 → 50% of total
 * - totalAmount >  2000 → flat ₱2,000
 */
function computeDownPayment(totalAmount) {
  return totalAmount <= 2000 ? totalAmount / 2 : 2000;
}

/**
 * Computes the booking total from facility price, duration, and utility fee.
 * Utility fee (₱800) is added for bookings of 8 hours or more.
 * Staff bookings are always free.
 *
 * @param {number} pricePerHour
 * @param {string} startTime  "HH:MM"
 * @param {string} endTime    "HH:MM"
 * @param {boolean} isStaff
 * @returns {{ duration: number, facilityTotal: number, utilityFee: number, total: number }}
 */
function computeBookingTotal(pricePerHour, startTime, endTime, isStaff) {
  const [sH, sM] = startTime.split(":").map(Number);
  const [eH, eM] = endTime.split(":").map(Number);
  const duration = (eH * 60 + eM - (sH * 60 + sM)) / 60;
  const facilityTotal = isStaff ? 0 : pricePerHour * duration;
  const utilityFee = !isStaff && duration >= 8 ? 800 : 0;
  return {
    duration,
    facilityTotal,
    utilityFee,
    total: facilityTotal + utilityFee,
  };
}
