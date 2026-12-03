/**
 * Admin Edit Modal
 * Context-aware reservation editor (VIEW_ONLY, QUEUE_REVIEW, CONFIRMED_EDIT, FULL_EDIT, PAYMENT_ONLY).
 */

let pendingRejectionId = null;

// ─── Multi-slot visit option builder (QUEUE_REVIEW) ───────────────────────────

let pendingVisitOptions = [];
let selectedVisitDates = [];
let selectedVisitTimes = [];
let visitCalendarMonth = new Date(
  new Date().getFullYear(),
  new Date().getMonth(),
  1,
);

async function sendAdminReservationNotification(path, payload) {
  const response = await window.adminFetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      result.message || `Notification failed with status ${response.status}.`,
    );
  }
}

const VISIT_TIME_OPTIONS = [
  "7:00 AM – 8:00 AM",
  "8:00 AM – 9:00 AM",
  "9:00 AM – 10:00 AM",
  "10:00 AM – 11:00 AM",
  "11:00 AM – 12:00 PM",
  "1:00 PM – 2:00 PM",
  "2:00 PM – 3:00 PM",
  "3:00 PM – 4:00 PM",
  "4:00 PM – 5:00 PM",
];
const MAX_VISIT_TIME_SELECTION = 9;
const MIN_REQUIRED_ALTERNATE_OPTIONS = 5;
const RESCHEDULE_SLOT_DURATION_MINUTES = 60;

function getRescheduleDurationMinutes() {
  const durationHours = Number(
    document.getElementById("rescheduleDuration")?.value || 1,
  );
  return Number.isInteger(durationHours) &&
    durationHours >= 1 &&
    durationHours <= 5
    ? durationHours * 60
    : RESCHEDULE_SLOT_DURATION_MINUTES;
}

document
  .getElementById("rescheduleDuration")
  ?.addEventListener("change", () => {
    selectedVisitTimes = [];
    selectedVisitDates = selectedVisitDates.filter(
      (date) => getRescheduleDateAvailability(date).available > 0,
    );
    renderVisitCalendar();
    updateVisitDateSelectionCount();
    renderVisitTimeOptions();
  });

/** Returns the ISO date string (YYYY-MM-DD) for today in local time. */
function _getEarliestVisitDate() {
  return _toISODate(new Date());
}

/** Format a Date as YYYY-MM-DD without UTC conversion */
function _toISODate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function _isAllowedVisitDate(date) {
  return !date || date >= _getEarliestVisitDate();
}

function _isVisitDateAllowedForEvent(date) {
  if (currentModalMode === "RESCHEDULE_OR_REJECT") return true;

  const request = requests.find((item) => item.id === selectedRequestToEdit);
  if (!request || !_isAllowedVisitDate(date) || !request.date) return false;

  const match = String(request.date).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const [, year, month, day] = match.map(Number);
  const lastAllowedDate = new Date(Date.UTC(year, month - 1, day));
  if (
    lastAllowedDate.getUTCFullYear() !== year ||
    lastAllowedDate.getUTCMonth() !== month - 1 ||
    lastAllowedDate.getUTCDate() !== day
  ) {
    return false;
  }
  lastAllowedDate.setUTCDate(lastAllowedDate.getUTCDate() - 4);
  const cutoff = `${lastAllowedDate.getUTCFullYear()}-${String(lastAllowedDate.getUTCMonth() + 1).padStart(2, "0")}-${String(lastAllowedDate.getUTCDate()).padStart(2, "0")}`;
  return date <= cutoff;
}

function getVisitDateAvailability(date) {
  if (!date || !_isAllowedVisitDate(date)) {
    return { available: 0, total: 0 };
  }
  const choices = getVisitTimeChoices();
  const available = choices.filter((choice) =>
    _isVisitDateAllowedForEvent(date),
  ).length;
  return { available, total: choices.length };
}

function getRescheduleDateAvailability(date) {
  const request = requests.find((item) => item.id === selectedRequestToEdit);
  if (!request || !_isAllowedVisitDate(date)) {
    return { available: 0, total: 0 };
  }

  const choices = getVisitTimeChoices();
  const available = choices.filter((choice) => {
    const startMinutes = parseTimeToMinutes(choice.value);
    if (startMinutes === null) return false;
    const formatTime = (minutes) =>
      `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
    return !adminCheckConflict(
      request.facilityId,
      date,
      choice.value,
      formatTime(startMinutes + getRescheduleDurationMinutes()),
      request.id,
    );
  }).length;

  return { available, total: choices.length };
}

function renderVisitCalendar() {
  const calendar = document.getElementById("visitCalendar");
  if (!calendar) return;
  const isRescheduleMode = currentModalMode === "RESCHEDULE_OR_REJECT";

  const year = visitCalendarMonth.getFullYear();
  const month = visitCalendarMonth.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const currentMonth = new Date(
    new Date().getFullYear(),
    new Date().getMonth(),
    1,
  );
  const canGoBack = visitCalendarMonth > currentMonth;
  const monthLabel = visitCalendarMonth.toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });
  const cells = [];

  for (let blank = 0; blank < firstWeekday; blank++) {
    cells.push('<span class="visit-calendar-empty" aria-hidden="true"></span>');
  }
  for (let day = 1; day <= daysInMonth; day++) {
    const date = _toISODate(new Date(year, month, day));
    const selected = selectedVisitDates.includes(date);
    const availability = isRescheduleMode
      ? getRescheduleDateAvailability(date)
      : getVisitDateAvailability(date);
    const hasAvailabilityData = availability.total > 0;
    const full =
      hasAvailabilityData &&
      availability.available === 0 &&
      _isAllowedVisitDate(date);
    const partial =
      hasAvailabilityData &&
      availability.available > 0 &&
      availability.available < availability.total;
    const unavailable =
      !_isAllowedVisitDate(date) || full || availability.available === 0;
    const classes = [
      "visit-calendar-day",
      selected ? "selected" : "",
      full ? "full" : "",
      partial ? "partial" : "",
      unavailable ? "unavailable" : "",
    ]
      .filter(Boolean)
      .join(" ");
    cells.push(
      `<button type="button" class="${classes}" onclick="toggleVisitDate('${date}')" aria-label="${date}${full ? ", fully booked" : partial ? `, partially available: ${availability.available} of ${availability.total} times` : ""}" title="${full ? "No available times for this duration" : partial ? `${availability.available} of ${availability.total} times available` : ""}" aria-pressed="${selected}" ${unavailable ? "disabled" : ""}>${day}</button>`,
    );
  }

  calendar.innerHTML = `
        <div class="visit-calendar-toolbar">
            <button type="button" class="visit-calendar-nav" onclick="changeVisitCalendarMonth(-1)" aria-label="Previous month" ${canGoBack ? "" : "disabled"}>‹</button>
            <strong>${monthLabel}</strong>
            <button type="button" class="visit-calendar-nav" onclick="changeVisitCalendarMonth(1)" aria-label="Next month">›</button>
        </div>
        <div class="visit-calendar-grid" role="group" aria-label="${isRescheduleMode ? "Choose alternate event dates" : "Choose visit dates"}">
            ${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => `<span class="visit-calendar-weekday">${day}</span>`).join("")}
            ${cells.join("")}
        </div>
        ${isRescheduleMode ? `<div class="visit-calendar-legend"><span><i class="partial"></i>Some times unavailable</span><span><i class="full"></i>Fully booked</span></div>` : ""}`;
}

function setFinancialsExpanded(expanded) {
  const toggle = document.getElementById("financialsToggle");
  const content = document.getElementById("financialsContent");
  const icon = document.getElementById("financialsToggleIcon");
  if (!toggle || !content) return;

  toggle.setAttribute("aria-expanded", String(expanded));
  content.hidden = !expanded;
  content.style.display = expanded ? "" : "none";
  if (icon) icon.textContent = expanded ? "⌃" : "⌄";
}

document.getElementById("financialsToggle")?.addEventListener("click", () => {
  const toggle = document.getElementById("financialsToggle");
  setFinancialsExpanded(toggle?.getAttribute("aria-expanded") !== "true");
});

function renderVisitTimeOptions() {
  const container = document.getElementById("visitTimeOptions");
  if (!container) return;
  let choices = getVisitTimeChoices();
  if (currentModalMode === "QUEUE_REVIEW" && selectedVisitDates.length) {
    choices = choices.filter((choice) =>
      selectedVisitDates.some((date) =>
        _isVisitDateAllowedForEvent(date),
      ),
    );
  } else if (currentModalMode === "RESCHEDULE_OR_REJECT" && selectedVisitDates.length) {
    const request = requests.find((item) => item.id === selectedRequestToEdit);
    if (!request) {
      choices = [];
    } else {
      const formatTime = (minutes) =>
        `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
      choices = choices.filter((choice) => {
        const startMinutes = parseTimeToMinutes(choice.value);
        return (
          startMinutes !== null &&
          selectedVisitDates.every(
            (date) =>
              !adminCheckConflict(
                request.facilityId,
                date,
                choice.value,
                formatTime(startMinutes + getRescheduleDurationMinutes()),
                request.id,
              ),
          )
        );
      });
      selectedVisitTimes = selectedVisitTimes.filter((time) =>
        choices.some((choice) => choice.value === time),
      );
    }
  }
  container.innerHTML = choices
    .map((choice, index) => {
      const selected = selectedVisitTimes.includes(choice.value);
      return `<button type="button" class="visit-time-option${selected ? " selected" : ""}" onclick="toggleVisitTime(${index})" aria-pressed="${selected}">${choice.label}</button>`;
    })
    .join("");

  const count = document.getElementById("visitTimeSelectionCount");
  if (count)
    count.textContent = `${selectedVisitTimes.length} / ${getSelectableVisitTimeLimit()} selected`;
}

function parseTimeToMinutes(value) {
  if (!value || typeof value !== "string") return null;
  const rangeStart = value.split(/\s*[–-]\s*/)[0].trim();
  const twelveHourMatch = rangeStart.match(
    /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i,
  );
  if (twelveHourMatch) {
    let hours = Number(twelveHourMatch[1]);
    const minutes = Number(twelveHourMatch[2]);
    if (hours < 1 || hours > 12 || minutes > 59) return null;
    const period = twelveHourMatch[3].toUpperCase();
    if (period === "PM" && hours !== 12) hours += 12;
    if (period === "AM" && hours === 12) hours = 0;
    return hours * 60 + minutes;
  }
  const match = value.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    !Number.isFinite(hours) ||
    !Number.isFinite(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }
  return hours * 60 + minutes;
}

function setScheduleTimeSelect(select, value) {
  const rawTime = String(value || "").trim();
  const match = rawTime.match(
    /^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i,
  );
  if (!select || !match) {
    if (select) select.value = rawTime;
    return;
  }

  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const meridiem = match[3]?.toUpperCase();
  if (minutes > 59 || hours > (meridiem ? 12 : 23) || (meridiem && hours < 1)) {
    select.value = rawTime;
    return;
  }
  if (meridiem) {
    if (meridiem === "PM" && hours !== 12) hours += 12;
    if (meridiem === "AM" && hours === 12) hours = 0;
  }

  const time = `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
  if (![...select.options].some((option) => option.value === time)) {
    select.add(new Option(convertTo12Hour(time), time));
  }
  select.value = time;
}

function getVisitTimeChoices() {
  if (currentModalMode !== "RESCHEDULE_OR_REJECT") {
    return VISIT_TIME_OPTIONS.map((time) => ({ value: time, label: time }));
  }

  const request = requests.find((item) => item.id === selectedRequestToEdit);
  if (!request) return [];

  const formatTime = (minutes) =>
    `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  const durationMinutes = getRescheduleDurationMinutes();
  const operatingPeriods = [
    { start: 7 * 60, end: 12 * 60 },
    { start: 13 * 60, end: 18 * 60 },
  ];
  const choices = [];
  operatingPeriods.forEach(({ start, end }) => {
    for (
      let startMinutesValue = start;
      startMinutesValue + durationMinutes <= end;
      startMinutesValue += 60
    ) {
      const startTime = formatTime(startMinutesValue);
      const endTime = formatTime(startMinutesValue + durationMinutes);
      choices.push({
        value: startTime,
        label: `${convertTo12Hour(startTime)}–${convertTo12Hour(endTime)}`,
      });
    }
  });
  return choices;
}

function getSelectableVisitTimeLimit() {
  const choices = getVisitTimeChoices();
  return currentModalMode === "RESCHEDULE_OR_REJECT"
    ? choices.length
    : Math.min(choices.length, MAX_VISIT_TIME_SELECTION);
}

function updateVisitDateSelectionCount() {
  const count = document.getElementById("visitDateSelectionCount");
  if (count) count.textContent = `${selectedVisitDates.length} / 5 selected`;
}

window.changeVisitCalendarMonth = function (offset) {
  const nextMonth = new Date(
    visitCalendarMonth.getFullYear(),
    visitCalendarMonth.getMonth() + offset,
    1,
  );
  const currentMonth = new Date(
    new Date().getFullYear(),
    new Date().getMonth(),
    1,
  );
  if (nextMonth < currentMonth) return;
  visitCalendarMonth = nextMonth;
  renderVisitCalendar();
};

window.toggleVisitDate = function (date) {
  if (!_isAllowedVisitDate(date)) return;
  const noAvailableTime =
    currentModalMode === "RESCHEDULE_OR_REJECT"
      ? getRescheduleDateAvailability(date).available === 0
      : getVisitDateAvailability(date).available === 0;
  if (noAvailableTime) {
    return;
  }
  if (selectedVisitDates.includes(date)) {
    selectedVisitDates = selectedVisitDates.filter(
      (selected) => selected !== date,
    );
  } else {
    if (selectedVisitDates.length >= 5) {
      showToast("You can select up to 5 dates.", "error");
      return;
    }
    selectedVisitDates.push(date);
  }
  updateVisitDateSelectionCount();
  renderVisitCalendar();
  renderVisitTimeOptions();
};

window.toggleVisitTime = function (index) {
  const choices = getVisitTimeChoices();
  const choice = choices[index];
  if (!choice) return;
  const time = choice.value;
  if (selectedVisitTimes.includes(time)) {
    selectedVisitTimes = selectedVisitTimes.filter(
      (selected) => selected !== time,
    );
  } else {
    const maximum = getSelectableVisitTimeLimit();
    if (selectedVisitTimes.length >= maximum) {
      showToast(`You can select up to ${maximum} time slots.`, "error");
      return;
    }
    selectedVisitTimes.push(time);
  }
  renderVisitTimeOptions();
};

/** Add every selected date/time combination as a separate visit option. */
window.addVisitSlot = function () {
  const isReschedule = currentModalMode === "RESCHEDULE_OR_REJECT";
  if (selectedVisitDates.length === 0) {
    showToast(
      `Please select at least one ${isReschedule ? "alternate schedule date" : "visit date"}.`,
      "error",
    );
    return;
  }
  if (selectedVisitTimes.length === 0) {
    showToast(
      `Please select at least one ${isReschedule ? "available start time" : "time slot"}.`,
      "error",
    );
    return;
  }
  if (selectedVisitDates.some((date) => !_isAllowedVisitDate(date))) {
    showToast("Visit dates must be today or later.", "error");
    return;
  }

  let addedCount = 0;
  let conflictCount = 0;
  let beforeEventCount = 0;
  const request = isReschedule
    ? requests.find((item) => item.id === selectedRequestToEdit)
    : null;
  const formatTime = (minutes) =>
    `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

  selectedVisitDates.forEach((date) =>
    selectedVisitTimes.forEach((time) => {
      if (isReschedule) {
        if (!request) return;
        const timeMinutes = parseTimeToMinutes(time);
        if (timeMinutes === null) return;
        const endTime = formatTime(
          timeMinutes + getRescheduleDurationMinutes(),
        );
        if (
          adminCheckConflict(
            request.facilityId,
            date,
            time,
            endTime,
            request.id,
          )
        ) {
          conflictCount++;
          return;
        }
        const newKey = `${date}::${time}::${endTime}`;
        const exists = pendingVisitOptions.some((slot) => {
          const sDate = String(slot.date || "").trim();
          const sStart = String(slot.startTime || slot.time || "").trim();
          const sEnd = String(slot.endTime || "").trim();
          return `${sDate}::${sStart}::${sEnd}` === newKey;
        });
        if (!exists) {
          pendingVisitOptions.push({ date, startTime: time, endTime });
          addedCount++;
        }
      } else {
        if (!_isVisitDateAllowedForEvent(date)) {
          beforeEventCount++;
          return;
        }
        const newKey = `${date}::${time}`;
        const exists = pendingVisitOptions.some((slot) => {
          const sDate = String(slot.date || "").trim();
          const sTime = String(slot.time || slot.startTime || "").trim();
          return `${sDate}::${sTime}` === newKey;
        });
        if (!exists) {
          pendingVisitOptions.push({ date, time });
          addedCount++;
        }
      }
    }),
  );

  if (addedCount === 0) {
    if (beforeEventCount > 0) {
      showToast(
        "Visit options must be scheduled at least 4 days before the event.",
        "error",
      );
      return;
    }
    if (conflictCount > 0) {
      showToast(
        "Those alternate schedules conflict with another reservation or facility block.",
        "error",
      );
      return;
    }
    showToast(
      "Those date and time combinations have already been added.",
      "error",
    );
    return;
  }

  selectedVisitDates = [];
  selectedVisitTimes = [];
  renderVisitCalendar();
  updateVisitDateSelectionCount();
  renderVisitTimeOptions();
  renderVisitSlotList();
  if (conflictCount > 0) {
    showToast(
      `${addedCount} alternate schedule${addedCount === 1 ? "" : "s"} added; ${conflictCount} conflicting option${conflictCount === 1 ? "" : "s"} skipped.`,
      "error",
    );
  } else if (beforeEventCount > 0) {
    showToast(
      `${addedCount} visit option${addedCount === 1 ? "" : "s"} added; ${beforeEventCount} option${beforeEventCount === 1 ? "" : "s"} skipped because it is not before the event.`,
      "error",
    );
  } else {
    showToast(
      `${addedCount} ${isReschedule ? "alternate schedule" : "visit option"}${addedCount === 1 ? "" : "s"} added.`,
      "success",
    );
  }
};

/** Remove a slot by index */
window.removeVisitSlot = function (idx) {
  pendingVisitOptions.splice(idx, 1);
  renderVisitSlotList();
};

window.clearVisitSlots = function () {
  pendingVisitOptions = [];
  selectedVisitDates = [];
  selectedVisitTimes = [];
  renderVisitCalendar();
  updateVisitDateSelectionCount();
  renderVisitTimeOptions();
  renderVisitSlotList();
};

/** Render the current pendingVisitOptions into #visitSlotList */
function renderVisitSlotList() {
  const list = document.getElementById("visitSlotList");
  if (!list) return;
  if (pendingVisitOptions.length === 0) {
    list.innerHTML = `<p class="visit-slot-empty">${currentModalMode === "RESCHEDULE_OR_REJECT" ? "No alternate schedules added yet." : "No visit slots added yet."}</p>`;
    const saveBtn = document.getElementById("saveEdit");
    if (
      saveBtn &&
      (currentModalMode === "QUEUE_REVIEW" ||
        currentModalMode === "RESCHEDULE_OR_REJECT")
    ) {
      saveBtn.disabled = true;
      saveBtn.style.opacity = "0.55";
      saveBtn.style.cursor = "not-allowed";
      saveBtn.textContent =
        currentModalMode === "RESCHEDULE_OR_REJECT"
          ? "Add 5 Alternate Schedules (Minimum)"
          : "Add 5 Visit Options (Minimum)";
    }
    return;
  }
  const renderOptions = (options, startIndex) =>
    options
      .map(
        (slot, index) => `
          <div style="display:flex;align-items:center;justify-content:space-between;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:7px 10px;font-size:13px;">
              <span style="font-weight:600;color:#1e293b;">${formatDateSimple(slot.date)} · ${slot.startTime && slot.endTime ? `${convertTo12Hour(slot.startTime)}–${convertTo12Hour(slot.endTime)}` : slot.time}</span>
              <button type="button" onclick="removeVisitSlot(${startIndex + index})" style="background:none;border:none;color:#94a3b8;cursor:pointer;font-size:16px;line-height:1;padding:0 2px;" title="Remove">×</button>
          </div>
      `,
      )
      .join("");
  list.innerHTML = `
    <div class="visit-slot-column">${renderOptions(pendingVisitOptions.slice(0, 7), 0)}</div>
    ${
      pendingVisitOptions.length > 7
        ? `<div class="visit-slot-column">${renderOptions(pendingVisitOptions.slice(7), 7)}</div>`
        : ""
    }`;
  // Update save button label
  const saveBtn = document.getElementById("saveEdit");
  if (
    saveBtn &&
    (currentModalMode === "QUEUE_REVIEW" ||
      currentModalMode === "RESCHEDULE_OR_REJECT")
  ) {
    const hasMinimumOptions =
      pendingVisitOptions.length >= MIN_REQUIRED_ALTERNATE_OPTIONS;
    saveBtn.disabled = !hasMinimumOptions;
    saveBtn.style.opacity = hasMinimumOptions ? "" : "0.55";
    saveBtn.style.cursor = hasMinimumOptions ? "" : "not-allowed";
    saveBtn.textContent =
      hasMinimumOptions
        ? currentModalMode === "RESCHEDULE_OR_REJECT"
          ? "Offer Alternate Schedules"
          : "Send Visit Options"
        : `Add ${MIN_REQUIRED_ALTERNATE_OPTIONS - pendingVisitOptions.length} More Option${MIN_REQUIRED_ALTERNATE_OPTIONS - pendingVisitOptions.length === 1 ? "" : "s"} (Minimum 5)`;
  }
}

// ─── Open ─────────────────────────────────────────────────────────────────────

function hasAdminRevisionScheduleChanges(request) {
  return [
    ["editFacilityId", "facilityId"],
    ["editDate", "date"],
    ["editStartTime", "startTime"],
    ["editEndTime", "endTime"],
    ["editAppointmentDate", "appointmentDate"],
    ["editAppointmentTime", "appointmentTime"],
  ].some(([elementId, field]) => {
    const element = document.getElementById(elementId);
    return (
      element &&
      String(element.value ?? "") !== String(request[field] ?? "")
    );
  });
}

function updateAdminRevisionReasonVisibility() {
  const section = document.getElementById("adminRevisionReasonSection");
  if (!section) return;

  const request = requests.find((item) => item.id === selectedRequestToEdit);
  const modeAllowsRevisionReason = [
    "FULL_EDIT",
    "CONFIRMED_EDIT",
    "CONFIRMED_MANAGE",
  ].includes(currentModalMode);
  section.style.display =
    modeAllowsRevisionReason &&
    request &&
    hasAdminRevisionScheduleChanges(request)
      ? ""
      : "none";
}

window.openEditModal = (id, mode = "FULL_EDIT") => {
  const r = requests.find((x) => x.id === id);
  if (!r) {
    showToast("Record not found. Try refreshing the page.", "error");
    return;
  }

  selectedRequestToEdit = id;
  const isStaff = isStaffRequest(r);

  // Approved records: allow payment management, not full field editing
  if (r.status === "approved" && mode === "FULL_EDIT") mode = "PAYMENT_ONLY";
  if (isStaff && mode === "FULL_EDIT") mode = "VIEW_ONLY";
  currentModalMode = mode;

  // Title
  const titles = {
    VIEW_ONLY: "View Reservation Record",
    PAYMENT_ONLY: "Request Details",
    CONFIRMED_EDIT: "Edit Reservation Details",
    CONFIRMED_MANAGE: "Manage Confirmed Appointment",
    RESCHEDULE_OR_REJECT: "Review Event Rescheduling",
    QUEUE_REVIEW: "Review Reservation Request",
  };
  document.getElementById("editModalTitle").textContent =
    titles[mode] || "Manage Reservation Entry";

  // Reject button (header)
  const rejectBtn = document.getElementById("modal-reject-btn");
  if (rejectBtn)
    rejectBtn.style.display = mode === "FULL_EDIT" ? "block" : "none";

  // Footer: context-aware buttons based on mode
  const isQueueMode = mode === "QUEUE_REVIEW";
  const showPaymentDetails = [
    "VIEW_ONLY",
    "CONFIRMED_EDIT",
    "QUEUE_REVIEW",
  ].includes(mode);
  const readOnlyAll = mode === "VIEW_ONLY";
  setFinancialsExpanded(showPaymentDetails);
  const financialsToggle = document.getElementById("financialsToggle");
  if (financialsToggle)
    financialsToggle.style.display = showPaymentDetails ? "" : "none";
  const financialsContent = document.getElementById("financialsContent");
  if (financialsContent)
    financialsContent.style.display = showPaymentDetails ? "" : "none";
  const isConfirmedEditMode = mode === "CONFIRMED_EDIT";
  const isRescheduleMode = mode === "RESCHEDULE_OR_REJECT";
  const statusSection = document.getElementById("reservationStatusSection");
  const rejectEditBtn = document.getElementById("rejectEditBtn");
  const saveEditBtn = document.getElementById("saveEdit");
  const hideStatus =
    isQueueMode ||
    isConfirmedEditMode ||
    isRescheduleMode ||
    mode === "VIEW_ONLY" ||
    mode === "PAYMENT_ONLY";
  if (statusSection) statusSection.style.display = hideStatus ? "none" : "";
  if (rejectEditBtn)
    rejectEditBtn.style.display =
      isQueueMode || isConfirmedEditMode || isRescheduleMode
        ? "inline-flex"
        : "none";
  if (saveEditBtn)
  {
    saveEditBtn.disabled = readOnlyAll;
    saveEditBtn.style.opacity = readOnlyAll ? "0.55" : "";
    saveEditBtn.style.cursor = readOnlyAll ? "not-allowed" : "";
    saveEditBtn.textContent = isQueueMode
      ? "Add 5 Visit Options (Minimum)"
      : isConfirmedEditMode
        ? "Update & Approve"
        : isRescheduleMode
          ? "Add 5 Alternate Schedules (Minimum)"
          : "Update & Save";
  }
  const userEditSnapshot = r.userEditSnapshot;
  const userEditChanges =
    userEditSnapshot?.changes && typeof userEditSnapshot.changes === "object"
      ? userEditSnapshot.changes
      : {};
  const originalValue = (field, currentValue) =>
    Object.hasOwn(userEditChanges, field)
      ? userEditChanges[field]?.before
      : currentValue;
  const userEditFieldLabels = {
    facilityName: "Facility",
    date: "Requested Date",
    startTime: "Start Time",
    endTime: "End Time",
    attendees: "Attendees",
    purpose: "Purpose",
    additionalNotes: "Equipment / Additional Details",
    totalAmount: "Amount",
  };
  const formatUserEditValue = (field, value) => {
    if (value === null || value === undefined || value === "") return "—";
    if (field === "date") return escapeAdminText(formatDateSimple(value));
    if (field === "startTime" || field === "endTime")
      return escapeAdminText(convertTo12Hour(value));
    if (field === "totalAmount") {
      const amount = Number(value);
      return Number.isFinite(amount)
        ? `₱${amount.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        : escapeAdminText(value);
    }
    return escapeAdminText(value);
  };
  const userEditChangeRows = Object.entries(userEditChanges)
    .filter(
      ([field, change]) =>
        Object.hasOwn(userEditFieldLabels, field) &&
        change &&
        typeof change === "object",
    )
    .map(
      ([field, change]) => `
        <div style="display:grid;grid-template-columns:minmax(120px,0.8fr) minmax(0,1fr) minmax(0,1fr);gap:8px;padding:7px 0;border-top:1px solid #bfdbfe;font-size:12px;">
            <strong style="color:#1e40af;">${userEditFieldLabels[field]}</strong>
            <span style="color:#991b1b;text-decoration:line-through;">${formatUserEditValue(field, change.before)}</span>
            <span style="color:#166534;font-weight:700;">${formatUserEditValue(field, change.after)}</span>
        </div>`,
    )
    .join("");
  const hideEditedScheduleFields =
    mode === "QUEUE_REVIEW" && Boolean(userEditChangeRows);
  ["scheduleDetailsTitle", "scheduleDetailsFields"].forEach((id) => {
    const element = document.getElementById(id);
    if (element) element.style.display = hideEditedScheduleFields ? "none" : "";
  });
  const originalFacility = originalValue(
    "facilityName",
    getFacilityName(r.facilityId),
  );
  const originalDate = originalValue("date", r.date);
  const originalStartTime = originalValue("startTime", r.startTime);
  const originalEndTime = originalValue("endTime", r.endTime);
  const originalAttendees = originalValue("attendees", r.attendees);

  // Summary
  const staffSummaryId = isStaffRequest(r) ? getStaffDisplayId(r) : "";
  document.getElementById("edit-summary").innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:flex-start;">
            <div>
                <div style="font-weight:800;font-size:18px;color:#1e293b;">${escapeAdminText(r.name)}</div>
                <div style="color:#64748b;font-size:13px;margin-top:2px;">${isStaffRequest(r) ? `Staff ID: ${escapeAdminText(staffSummaryId || "N/A")}` : `Contact: ${escapeAdminText(r.contact || "N/A")}`} | Email: ${escapeAdminText(r.email || "N/A")}</div>
            </div>
            <span class="badge badge-secondary">${escapeAdminText(r.status.toUpperCase())}</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px 16px;margin-top:12px;font-size:13px;">
            <div><span style="color:#64748b;">Submitted:</span> <strong>${escapeAdminText(formatDateTimeSimple(r.submittedAt))}</strong></div>
            <div><span style="color:#64748b;">Facility:</span> <strong>${escapeAdminText(originalFacility ?? "N/A")}</strong></div>
            <div><span style="color:#64748b;">Requested Date:</span> <strong>${escapeAdminText(formatDateSimple(originalDate))}</strong></div>
            <div><span style="color:#64748b;">Requested Time:</span> <strong>${escapeAdminText(originalStartTime && originalEndTime ? `${convertTo12Hour(originalStartTime)} – ${convertTo12Hour(originalEndTime)}` : "N/A")}</strong></div>
            <div><span style="color:#64748b;">Attendees:</span> <strong>${escapeAdminText(originalAttendees ?? "N/A")}</strong></div>
            <div><span style="color:#64748b;">Payment:</span> <strong>${isStaffRequest(r) ? "FREE" : "—"}</strong></div>
        </div>
        ${
          userEditChangeRows
            ? `
        <div style="margin-top:12px;padding:10px 12px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:6px;">
            <strong style="display:block;margin-bottom:4px;font-size:12px;color:#1d4ed8;">User Changes</strong>
            <div style="display:grid;grid-template-columns:minmax(120px,0.8fr) minmax(0,1fr) minmax(0,1fr);gap:8px;padding-bottom:5px;font-size:10px;font-weight:700;color:#64748b;">
                <span>FIELD</span><span>ORIGINAL</span><span>NEW</span>
            </div>
            ${userEditChangeRows}
        </div>`
            : ""
        }
        ${
          r.userEditReason
            ? `
        <div style="margin-top:10px;font-size:13px;padding:10px 12px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:6px;">
            <strong style="display:block;margin-bottom:4px;font-size:11px;color:#1d4ed8;">User's Reason for Editing</strong>
            <span style="color:#1e40af;">${escapeAdminText(r.userEditReason)}</span>
        </div>`
            : ""
        }
        ${
          r.adminRevisionReason && mode !== "RESCHEDULE_OR_REJECT"
            ? `
        <div style="margin-top:10px;font-size:13px;padding:10px 12px;background:#f5f3ff;border:1px solid #ddd6fe;border-radius:6px;">
            <strong style="display:block;margin-bottom:4px;font-size:11px;color:#6d28d9;">Admin Revision Reason</strong>
            <span style="color:#4c1d95;">${escapeAdminText(r.adminRevisionReason)}</span>
        </div>`
            : ""
        }
        ${
          r.rescheduleReason || r.rescheduleRequestedAt
            ? `
        <div style="margin-top:10px;font-size:13px;padding:10px 12px;background:#fffbeb;border:1px solid #fef3c7;border-radius:6px;">
            <strong style="display:block;margin-bottom:4px;font-size:11px;color:#92400e;">User Requested Reschedule</strong>
            <div style="color:#92400e;font-weight:700;margin-bottom:6px;">${escapeAdminText(r.rescheduledDate ? formatDateSimple(r.rescheduledDate) : "Date not specified")} ${r.rescheduledStartTime ? escapeAdminText(" · " + convertTo12Hour(r.rescheduledStartTime) + "–" + convertTo12Hour(r.rescheduledEndTime)) : ""}</div>
            <div style="color:#7c2d12;">Reason: ${escapeAdminText(r.rescheduleReason || "No reason provided")}</div>
        </div>`
            : ""
        }
        ${
          r.adminRescheduleNote
            ? `
        <div style="margin-top:10px;font-size:13px;padding:10px 12px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;">
            <strong style="display:block;margin-bottom:4px;font-size:11px;color:#475569;">Admin Note (shared with requester)</strong>
            <span style="color:#334155;">${escapeAdminText(r.adminRescheduleNote)}</span>
        </div>`
            : ""
        }`;

  const isConfirmedManage =
    mode === "CONFIRMED_MANAGE" || mode === "RESCHEDULE_OR_REJECT";
  const isConfirmedEdit = mode === "CONFIRMED_EDIT";
  const lockFields = mode === "PAYMENT_ONLY" || mode === "VIEW_ONLY";
  const isQueueReview = mode === "QUEUE_REVIEW";

  document.querySelectorAll(".edit-field-locked").forEach((el) => {
    el.disabled =
      lockFields || isQueueReview || (isConfirmedManage && !isConfirmedEdit);
  });
  document.querySelectorAll(".edit-field-appointment").forEach((el) => {
    el.disabled = lockFields;
  });
  document.getElementById("saveEdit").style.display =
    readOnlyAll || mode === "PAYMENT_ONLY"
    ? "none"
    : "block";

  // Populate booking fields
  populateFacilitySelects();
  const editFacilitySelect = document.getElementById("editFacilityId");
  if (editFacilitySelect) {
    const facilityIdKey = String(r.facilityId ?? "").trim().toLowerCase();
    const facilityNameKey = String(r.facilityName ?? "").trim().toLowerCase();
    const resolvedFacility =
      facilities.find(
        (facility) =>
          String(facility.id ?? "").trim().toLowerCase() === facilityIdKey,
      ) ||
      facilities.find(
        (facility) =>
          String(facility.name ?? "").trim().toLowerCase() === facilityNameKey,
      ) ||
      facilities.find(
        (facility) =>
          String(facility.name ?? "").trim().toLowerCase() === facilityIdKey,
      );

    if (resolvedFacility) {
      editFacilitySelect.value = resolvedFacility.id;
    } else {
      const fallbackName =
        r.facilityName || getFacilityName(r.facilityId) || r.facilityId;
      if (fallbackName && fallbackName !== "global") {
        editFacilitySelect.add(
          new Option(
            String(fallbackName),
            String(r.facilityId ?? ""),
            true,
            true,
          ),
        );
      } else if (fallbackName === "global") {
        editFacilitySelect.add(
          new Option("ALL FACILITIES", "global", true, true),
        );
      }
    }
    const facilityDisplay = document.getElementById("editFacilityDisplay");
    const selectedFacility = facilities.find(
      (facility) => facility.id === editFacilitySelect.value,
    );
    if (facilityDisplay) {
      facilityDisplay.textContent = selectedFacility
        ? `${selectedFacility.name} (${selectedFacility.capacity} pax)`
        : r.facilityName ||
          getFacilityName(r.facilityId) ||
          r.facilityId ||
          "N/A";
      facilityDisplay.style.display = isQueueReview ? "" : "none";
    }
    editFacilitySelect.style.display = isQueueReview ? "none" : "";
  }
  document.getElementById("editDate").value = r.date;
  setScheduleTimeSelect(
    document.getElementById("editStartTime"),
    r.startTime,
  );
  setScheduleTimeSelect(document.getElementById("editEndTime"), r.endTime);
  [
    ["editStartTime", "editStartTimeDisplay"],
    ["editEndTime", "editEndTimeDisplay"],
  ].forEach(([selectId, displayId]) => {
    const select = document.getElementById(selectId);
    const display = document.getElementById(displayId);
    if (!select || !display) return;
    display.textContent =
      select.selectedOptions[0]?.textContent ||
      (select.value ? convertTo12Hour(select.value) : "N/A");
    display.style.display = isQueueReview ? "" : "none";
    select.style.display = isQueueReview ? "none" : "";
  });
  document.getElementById("editAppointmentDate").value =
    r.appointmentDate || "";

  const apptTime = r.appointmentTime || "";
  const apptSelect = document.getElementById("editAppointmentTime");
  apptSelect.value = apptTime;

  // ── QUEUE_REVIEW / RESCHEDULE_OR_REJECT: show multi-slot builder, hide single-slot fields ──
  const slotBuilder = document.getElementById("visitSlotBuilder");
  const singleSlot = document.getElementById("visitSingleSlot");
  const visitSectionTitle = document.getElementById("visitSectionTitle");
  const visitSlotInstructions = document.getElementById(
    "visitSlotInstructions",
  );
  const visitTimingNote = document.getElementById("visitTimingNote");
  const visitCalendarTitle = document.getElementById("visitCalendarTitle");
  const visitTimesTitle = document.getElementById("visitTimesTitle");
  const addVisitSlotButton = document.getElementById("addVisitSlotButton");
  const adminRescheduleNoteSection = document.getElementById(
    "adminRescheduleNoteSection",
  );
  const rescheduleDurationGroup = document.getElementById(
    "rescheduleDurationGroup",
  );
  const rescheduleDuration = document.getElementById("rescheduleDuration");
  const adminRescheduleNote = document.getElementById("adminRescheduleNote");
  const adminRevisionReason = document.getElementById("adminRevisionReason");
  if (visitSectionTitle) {
    visitSectionTitle.style.display = isConfirmedEdit ? "none" : "";
    visitSectionTitle.textContent = isRescheduleMode
      ? "Alternate Schedule Available"
      : "Confirmation Visit";
  }
  if (visitSlotInstructions) {
    visitSlotInstructions.textContent = isRescheduleMode
      ? "Choose an event duration, then select alternate dates and start times. Available schedules will match the selected duration."
      : "Select up to 5 dates and up to 9 time slots that are before the event date and start time. Adding them creates a separate option for each date and time combination.";
  }
  if (visitTimingNote) {
    visitTimingNote.style.display = isRescheduleMode ? "none" : "";
    if (!isRescheduleMode) {
      const eventDate = formatDateSimple(r.date);
      const eventTime = r.startTime
        ? convertTo12Hour(r.startTime)
        : "the scheduled start time";
      visitTimingNote.innerHTML =
        `<strong>Why this rule applies:</strong> Visitation must be before the event ` +
        `(currently <strong>${escapeAdminText(eventDate)}</strong> at ` +
        `<strong>${escapeAdminText(eventTime)}</strong>). ` +
        `Dates on or after the event and later times on the event date cannot be selected.`;
    }
  }
  if (rescheduleDurationGroup)
    rescheduleDurationGroup.style.display = isRescheduleMode ? "" : "none";
  if (rescheduleDuration && isRescheduleMode)
    rescheduleDuration.value = "1";
  if (visitCalendarTitle)
    visitCalendarTitle.textContent = isRescheduleMode
      ? "Alternate dates"
      : "Dates";
  if (visitTimesTitle)
    visitTimesTitle.textContent = isRescheduleMode
      ? "Available event schedules"
      : "Time slots";
  if (addVisitSlotButton)
    addVisitSlotButton.textContent = isRescheduleMode
      ? "+ Add Alternate Schedules"
      : "+ Add Selected Date & Time";
  if (adminRescheduleNoteSection)
    adminRescheduleNoteSection.style.display = isRescheduleMode ? "" : "none";
  if (adminRescheduleNote)
    adminRescheduleNote.value = isRescheduleMode
      ? r.adminRescheduleNote || ""
      : "";
  if (adminRevisionReason)
    adminRevisionReason.value = r.adminRevisionReason || "";
  updateAdminRevisionReasonVisibility();
  if (slotBuilder && singleSlot) {
    if (isQueueReview || mode === "RESCHEDULE_OR_REJECT") {
      slotBuilder.style.display = "block";
      singleSlot.style.display = "none";
      // Keep alternate event schedules separate from confirmation visit options.
      // Normalize and deduplicate any pre-existing visit/reschedule options to avoid duplicated entries
      function _normalizeOptions(arr) {
        const list = Array.isArray(arr) ? arr.map((s) => ({ ...s })) : [];
        const seen = new Set();
        return list.filter((opt) => {
          const date = String(opt.date || "").trim();
          const start = String(opt.startTime || opt.time || "").trim();
          const end = String(opt.endTime || "").trim();
          const key = `${date}::${start}::${end}`;
          if (!date || !start) return false;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      }

      pendingVisitOptions = isRescheduleMode
        ? _normalizeOptions(
            Array.isArray(r.rescheduleOptions) ? r.rescheduleOptions : [],
          )
        : _normalizeOptions(
            Array.isArray(r.visitOptions) ? r.visitOptions : [],
          ).filter((option) =>
            _isVisitDateAllowedForEvent(option.date),
          );
      renderVisitSlotList();
      selectedVisitDates = [];
      selectedVisitTimes = [];
      visitCalendarMonth = new Date(
        new Date().getFullYear(),
        new Date().getMonth(),
        1,
      );
      renderVisitCalendar();
      updateVisitDateSelectionCount();
      renderVisitTimeOptions();
    } else {
      slotBuilder.style.display = "none";
      singleSlot.style.display = isConfirmedEdit ? "none" : "";
    }
  }
  const apptDateEl = document.getElementById("editAppointmentDate");
  if (apptDateEl) apptDateEl.min = _getEarliestVisitDate();

  const downPaymentPaid = r.downPaymentPaid || false;
  const remainingBalancePaid = r.remainingBalancePaid || false;
  document.getElementById("editAmount").value = r.totalAmount || 0;
  document.getElementById("downPaymentPaid").checked = downPaymentPaid;
  document.getElementById("remainingBalancePaid").checked =
    remainingBalancePaid;

  updatePaymentBreakdown();

  const lockPayment =
    readOnlyAll || isQueueReview || isStaff || mode === "RESCHEDULE_OR_REJECT";
  const lockAmount = isStaff || (lockPayment && !isConfirmedEdit);
  const canEditPaymentBreakdown = isConfirmedEdit && !isStaff;
  document.getElementById("editAmount").disabled = lockAmount;
  document.getElementById("downPaymentPaid").disabled =
    !canEditPaymentBreakdown;
  document.getElementById("remainingBalancePaid").disabled =
    !canEditPaymentBreakdown;
  document.getElementById("downPaymentPaid").onchange =
    canEditPaymentBreakdown ? updatePaymentBreakdown : null;
  document.getElementById("remainingBalancePaid").onchange =
    canEditPaymentBreakdown ? updatePaymentBreakdown : null;
  document.getElementById("editAmount").oninput = lockAmount
    ? null
    : updatePaymentBreakdown;

  const canRecalc =
    (mode === "CONFIRMED_EDIT" || mode === "FULL_EDIT") && !isStaff;
  document.getElementById("editFacilityId").onchange = canRecalc
    ? recalcEditPrice
    : null;
  document.getElementById("editStartTime").onchange = canRecalc
    ? recalcEditPrice
    : null;
  document.getElementById("editEndTime").onchange = canRecalc
    ? recalcEditPrice
    : null;

  // Hide the entire Payment Breakdown section for staff — they are always free
  const downPaymentSection = document.getElementById("downPaymentSection");
  if (downPaymentSection)
    downPaymentSection.style.display = isStaff ? "none" : "";

  // Reservation status buttons
  const reservationStatus = r.status;
  const isApproved = reservationStatus === "approved";
  document.getElementById("editStatus").value = reservationStatus;

  document
    .querySelectorAll("#reservationStatusGroup .status-btn")
    .forEach((btn) => {
      btn.classList.remove("active", "disabled");
      btn.style.display = "";

      if (isQueueReview) {
        if (btn.dataset.value === "approved") {
          btn.style.display = "none";
          return;
        }
        btn.disabled = false;
        btn.classList.remove("disabled");
      } else if (isConfirmedManage) {
        if (btn.dataset.value === "pending") {
          btn.style.display = "none";
          return;
        }
        if (btn.dataset.value === "approved") btn.textContent = "Accept";
        btn.disabled = false;
        btn.classList.remove("disabled");
      } else if (isConfirmedEdit) {
        if (
          btn.dataset.value === "pending" ||
          btn.classList.contains("queue-only-btn")
        ) {
          btn.style.display = "none";
          return;
        }
        if (btn.dataset.value === "approved") btn.textContent = "Accept";
        btn.disabled = false;
        btn.classList.remove("disabled");
      } else {
        if (btn.classList.contains("queue-only-btn")) {
          btn.style.display = "none";
          return;
        }
        if (btn.dataset.value === "approved") btn.textContent = "Approved";
        btn.disabled = lockFields || isApproved;
        if (btn.disabled) btn.classList.add("disabled");
      }
    });

  if (isQueueReview) {
    document
      .querySelectorAll("#reservationStatusGroup .status-btn")
      .forEach((btn) => {
        if (btn.style.display !== "none") {
          btn.disabled = false;
          btn.classList.remove("disabled");
        }
      });
  }

  document
    .querySelector(
      `#reservationStatusGroup [data-value="${reservationStatus}"]`,
    )
    ?.classList.add("active");

  document.getElementById("approved-status-notice")?.remove();
  if (isApproved) {
    const notice = document.createElement("p");
    notice.id = "approved-status-notice";
    notice.style.cssText =
      "font-size:0.75rem;color:#800020;font-weight:600;margin-top:6px;";
    notice.textContent =
      "This request has been approved and its status can no longer be changed.";
    document.getElementById("reservationStatusGroup").after(notice);
  }

  document.getElementById("editModal").classList.add("active");
};

const editModal = document.getElementById("editModal");
editModal?.addEventListener("input", updateAdminRevisionReasonVisibility);
editModal?.addEventListener("change", updateAdminRevisionReasonVisibility);

// ─── Payment Breakdown ────────────────────────────────────────────────────────

function updatePaymentBreakdown() {
  const totalAmount =
    parseFloat(document.getElementById("editAmount").value) || 0;
  const downPaymentPaid = document.getElementById("downPaymentPaid").checked;
  const remainingPaid = document.getElementById("remainingBalancePaid").checked;
  const downPaymentAmount = computeDownPayment(totalAmount);
  const remainingBalance = Math.max(0, totalAmount - downPaymentAmount);
  let totalPaid = 0;
  if (downPaymentPaid) totalPaid += downPaymentAmount;
  if (remainingPaid) totalPaid += remainingBalance;

  // Update down payment section header label
  const dpAmountLabel = document.getElementById("downPaymentAmountLabel");
  if (dpAmountLabel) {
    dpAmountLabel.textContent = `Down Payment (₱${downPaymentAmount.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`;
  }

  document.getElementById("downPaymentLabel").textContent = downPaymentPaid
    ? "Paid"
    : "Not Paid";
  document.getElementById("downPaymentLabel").style.color = downPaymentPaid
    ? "#166534"
    : "#64748b";
  document.getElementById("remainingBalanceLabel").textContent = remainingPaid
    ? "Paid"
    : "Not Paid";
  document.getElementById("remainingBalanceLabel").style.color = remainingPaid
    ? "#166534"
    : "#64748b";

  const fmt = (v) =>
    `₱${v.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  document.getElementById("summaryTotal").textContent = fmt(totalAmount);
  document.getElementById("summaryDown").textContent = fmt(downPaymentAmount);
  document.getElementById("summaryRemaining").textContent =
    fmt(remainingBalance);
  document.getElementById("summaryPaid").textContent = fmt(totalPaid);

}

function recalcEditPrice() {
  const facilityId = document.getElementById("editFacilityId").value;
  const start = document.getElementById("editStartTime").value;
  const end = document.getElementById("editEndTime").value;
  if (!facilityId || !start || !end || start >= end) return;
  const req = requests.find((x) => x.id === selectedRequestToEdit);
  const isStaff = req ? isStaffRequest(req) : false;
  const facility = facilities.find((r) => r.id === facilityId);
  const pricePerHour =
    facility?.pricePerHour ?? _getFacilityPriceFallback(facilityId);
  const { total } = computeBookingTotal(pricePerHour, start, end, isStaff);
  document.getElementById("editAmount").value = total;
  updatePaymentBreakdown();
}

window.selectReservationStatus = (status) => {
  if (currentModalMode === "PAYMENT_ONLY" || currentModalMode === "VIEW_ONLY")
    return;
  if (document.getElementById("editStatus").value === "approved") return;

  if (status === "rejected") {
    const r = requests.find((x) => x.id === selectedRequestToEdit);
    if (!r) return;
    pendingRejectionId = selectedRequestToEdit;
    document.getElementById("rejectionContactInfo").textContent =
      `Email: ${r.email || "N/A"} | Phone: ${r.contact || "N/A"}`;
    document.getElementById("rejectionReasonText").value = "";
    document.getElementById("rejectionReasonModal").classList.add("active");
    return;
  }

  document.getElementById("editStatus").value = status;
  document
    .querySelectorAll("#reservationStatusGroup .status-btn")
    .forEach((btn) => btn.classList.remove("active"));
  document
    .querySelector(`#reservationStatusGroup [data-value="${status}"]`)
    ?.classList.add("active");
};

// ─── Rejection Modal ──────────────────────────────────────────────────────────

window.closeRejectionModal = () => {
  document.getElementById("rejectionReasonModal").classList.remove("active");
  pendingRejectionId = null;
};

window.confirmRejection = async () => {
  const reason = document.getElementById("rejectionReasonText").value.trim();
  if (!reason) {
    alert("Please provide a reason for rejection.");
    return;
  }

  const r = requests.find((x) => x.id === pendingRejectionId);
  if (!r) return;

  const saved = await patchRequest(pendingRejectionId, {
    status: "rejected",
    rejectionReason: reason,
  });
  if (!saved) {
    showToast("Could not reject the reservation. Please try again.", "error");
    return;
  }

  closeRejectionModal();
  document.getElementById("editModal").classList.remove("active");
  await loadData();

  if (r.email) {
    try {
      const response = await window.adminFetch("/api/notify-rejection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: r.email,
          name: r.name,
          facilityName: r.facilityName || getFacilityName(r.facilityId),
          date: r.date,
          reason,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          result.message || `Notification failed with status ${response.status}.`,
        );
      }
      showToast("Reservation rejected and saved.", "success");
    } catch (error) {
      console.error("Reservation was rejected but notification failed:", error);
      showToast(
        "Reservation rejected and saved, but the notification could not be sent.",
        "error",
      );
    }
  } else {
    showToast("Reservation rejected and saved.", "success");
  }
}

window.acceptRescheduleSchedule = async (id, optionIndex = null) => {
  const request = requests.find((item) => item.id === id);
  let date = request?.rescheduledDate;
  let startTime = request?.rescheduledStartTime;
  let endTime = request?.rescheduledEndTime;

  if (optionIndex !== null && optionIndex !== "") {
    const parsedIndex = Number(optionIndex);
    const option = request?.rescheduleOptions?.[parsedIndex];
    if (!Number.isInteger(parsedIndex) || !option) {
      showToast("Choose a valid alternate schedule.", "error");
      return;
    }

    date = option.date;
    startTime = option.startTime || option.time;
    endTime = option.endTime;
    if (!endTime && startTime) {
      const [hours, minutes] = startTime.split(":").map(Number);
      if (Number.isInteger(hours) && Number.isInteger(minutes)) {
        const endMinutes = hours * 60 + minutes + RESCHEDULE_SLOT_DURATION_MINUTES;
        endTime = `${String(Math.floor(endMinutes / 60)).padStart(2, "0")}:${String(endMinutes % 60).padStart(2, "0")}`;
      }
    }
  }

  if (!request || !date || !startTime || !endTime) {
    showToast("The reschedule details are incomplete.", "error");
    return;
  }
  if (!_isAllowedVisitDate(date)) {
    showToast("The reschedule date has already passed.", "error");
    return;
  }

  const update = {
    date,
    startTime,
    endTime,
    rescheduleOptions: [],
    rescheduleReason: null,
    rescheduleRequestedAt: null,
    rescheduledDate: null,
    rescheduledStartTime: null,
    rescheduledEndTime: null,
    adminRescheduleNote: null,
    blockReschedulePending: false,
    blockRescheduleReason: null,
  };
  if (request.facilityId) {
    update.facilityId = request.facilityId;
    update.facilityName =
      request.facilityName || getFacilityName(request.facilityId);
  }

  const saved = await patchRequest(id, update);
  if (!saved) {
    showToast("Could not accept the reschedule. Check availability and try again.", "error");
    return;
  }

  showToast("Reschedule accepted.", "success");
  document.getElementById("editModal")?.classList.remove("active");
  await loadData();
  window.activateTab("rescheduling");
};

// ─── Save Changes ─────────────────────────────────────────────────────────────

async function savereservationChanges() {
  if (currentModalMode === "VIEW_ONLY") return;
  const idx = requests.findIndex((x) => x.id === selectedRequestToEdit);
  if (idx === -1) return;
  const adminRevisionReason =
    document.getElementById("adminRevisionReason")?.value.trim() || "";

  // In CONFIRMED_EDIT mode, "Update & Approve" always approves
  if (currentModalMode === "CONFIRMED_EDIT") {
    document.getElementById("editStatus").value = "approved";
  }

  const selectedStatus = document.getElementById("editStatus").value;
  if (selectedStatus === "rejected") {
    const r = requests[idx];
    pendingRejectionId = selectedRequestToEdit;
    document.getElementById("rejectionContactInfo").textContent =
      `Email: ${r.email || "N/A"} | Phone: ${r.contact || "N/A"}`;
    document.getElementById("rejectionReasonText").value = "";
    document.getElementById("rejectionReasonModal").classList.add("active");
    return;
  }

  let update = {};

  if (currentModalMode === "PAYMENT_ONLY") {
    const isStaff = isStaffRequest(requests[idx]);
    update = {
      totalAmount: isStaff
        ? requests[idx].totalAmount || 0
        : parseFloat(document.getElementById("editAmount").value) || 0,
    };
  } else if (currentModalMode === "QUEUE_REVIEW") {
    // ── Multi-slot path ──
    if (pendingVisitOptions.length >= MIN_REQUIRED_ALTERNATE_OPTIONS) {
      update = {
        visitOptions: pendingVisitOptions,
        appointmentDate: "",
        appointmentTime: "",
        status: document.getElementById("editStatus").value,
        blockReschedulePending: false,
        blockRescheduleReason: null,
        adminRevisionReason,
      };
    } else {
      showToast(
        `Please add at least ${MIN_REQUIRED_ALTERNATE_OPTIONS} visit time options before submitting.`,
        "error",
      );
      return;
    }
  } else if (
    ["CONFIRMED_MANAGE", "RESCHEDULE_OR_REJECT"].includes(currentModalMode)
  ) {
    if (currentModalMode === "RESCHEDULE_OR_REJECT") {
      if (pendingVisitOptions.length < MIN_REQUIRED_ALTERNATE_OPTIONS) {
        showToast(
          `Please add at least ${MIN_REQUIRED_ALTERNATE_OPTIONS} alternate event schedules.`,
          "error",
        );
        return;
      }
      // The requester will choose one offered schedule to update the main reservation.
      update = {
        rescheduleOptions: pendingVisitOptions,
        blockReschedulePending: request?.blockReschedulePending === true,
        adminRescheduleNote:
          document.getElementById("adminRescheduleNote")?.value.trim() || "",
        // Clear any pending user reschedule metadata since admin responded
        rescheduleReason: null,
        rescheduleRequestedAt: null,
        rescheduledDate: null,
        rescheduledStartTime: null,
        rescheduledEndTime: null,
      };
    } else {
      update = {
        appointmentDate: document.getElementById("editAppointmentDate").value,
        appointmentTime: document.getElementById("editAppointmentTime").value,
        status: document.getElementById("editStatus").value,
        blockReschedulePending: false,
        blockRescheduleReason: null,
        adminRevisionReason,
      };
    }
  } else {
    const isStaff = isStaffRequest(requests[idx]);
    update = {
      facilityId: document.getElementById("editFacilityId").value,
      facilityName: getFacilityName(document.getElementById("editFacilityId").value),
      date: document.getElementById("editDate").value,
      startTime: document.getElementById("editStartTime").value,
      endTime: document.getElementById("editEndTime").value,
      appointmentDate: document.getElementById("editAppointmentDate").value,
      appointmentTime: document.getElementById("editAppointmentTime").value,
      totalAmount: isStaff
        ? requests[idx].totalAmount || 0
        : parseFloat(document.getElementById("editAmount").value) || 0,
      ...(currentModalMode === "CONFIRMED_EDIT" && !isStaff
        ? {
            downPaymentPaid:
              document.getElementById("downPaymentPaid").checked,
            remainingBalancePaid: document.getElementById(
              "remainingBalancePaid",
            ).checked,
          }
        : {}),
      status: document.getElementById("editStatus").value,
      adminRevisionReason,
    };
  }

  if (
    update.appointmentDate &&
    update.appointmentDate !== requests[idx].appointmentDate &&
    !_isAllowedVisitDate(update.appointmentDate)
  ) {
    showToast("Visit dates must be today or later.", "error");
    return;
  }
  if (
    Array.isArray(update.visitOptions) &&
    update.visitOptions.some((option) => !_isAllowedVisitDate(option.date))
  ) {
    showToast(
      "All visit options must be scheduled for today or later.",
      "error",
    );
    return;
  }
  if (
    Array.isArray(update.visitOptions) &&
    update.visitOptions.some(
      (option) =>
        !_isVisitDateAllowedForEvent(option.date),
    )
  ) {
    showToast(
      "All visit options must be scheduled at least 4 days before the event.",
      "error",
    );
    return;
  }

  const saved = await patchRequest(selectedRequestToEdit, update);
  if (!saved) {
    showToast("Failed to save reservation changes. Please try again.", "error");
    return;
  }

  const appointmentWasSet =
    update.appointmentDate?.trim() && update.appointmentTime?.trim();
  const visitOptionsWereSent =
    Array.isArray(update.visitOptions) && update.visitOptions.length > 0;
  const wasApproved = update.status === "approved";

  if (wasApproved) {
    // Accepted during confirmation visit — switch to Approved tab
    showToast("Reservation approved successfully!", "success");
    document.getElementById("editModal").classList.remove("active");
    await loadData();
    window.activateTab("approved");
  } else if (visitOptionsWereSent) {
    // Admin sent multiple visit options — notify user
    const r = requests.find((x) => x.id === selectedRequestToEdit);
    let notificationFailed = false;
    if (r?.email) {
      try {
        await sendAdminReservationNotification("/api/notify-visit-options", {
          email: r.email,
          name: r.name,
          facilityName: r.facilityName || getFacilityName(r.facilityId),
          date: r.date,
          startTime: r.startTime,
          endTime: r.endTime,
          visitOptions: update.visitOptions,
        });
      } catch (error) {
        console.error("Visit options were saved but notification failed:", error);
        notificationFailed = true;
      }
    }

    showToast(
      notificationFailed
        ? "Visit options saved, but the notification could not be sent."
        : `${update.visitOptions.length} visit option${update.visitOptions.length > 1 ? "s" : ""} sent! Request moved to Confirmed tab.`,
      notificationFailed ? "error" : "success",
    );
    document.getElementById("editModal").classList.remove("active");
    await loadData();
    window.activateTab("confirmed");
  } else if (appointmentWasSet) {
    const r = requests.find((x) => x.id === selectedRequestToEdit);
    let notificationFailed = false;
    if (r?.email) {
      try {
        await sendAdminReservationNotification("/api/notify-appointment", {
          email: r.email,
          name: r.name,
          facilityName: r.facilityName || getFacilityName(r.facilityId),
          date: r.date,
          startTime: r.startTime,
          endTime: r.endTime,
          appointmentDate: update.appointmentDate,
          appointmentTime: update.appointmentTime,
        });
      } catch (error) {
        console.error("Appointment was saved but notification failed:", error);
        notificationFailed = true;
      }
    }

    showToast(
      notificationFailed
        ? "Confirmation visit saved, but the notification could not be sent."
        : "Confirmation appointment set! Request moved to Confirmed tab.",
      notificationFailed ? "error" : "success",
    );
    document.getElementById("editModal").classList.remove("active");
    await loadData();
    window.activateTab("confirmed");
  } else {
    showToast("Changes saved successfully", "success");
    document.getElementById("editModal").classList.remove("active");
    await loadData();
  }
}
