/**
 * Admin Events Module
 * School event creation, editing, deletion, and list rendering.
 */

// ─── Open / Close Modal ───────────────────────────────────────────────────────

window.renderEventLocationOptions = function () {
  const list = document.getElementById("eventLocationCheckboxList");
  if (!list) return;
  list.querySelectorAll('input[name="eventLocation"]:not([value="all"])').forEach(
    (checkbox) => checkbox.closest("label")?.remove(),
  );
  _getAdminFacilities().forEach((facility) => {
    const label = document.createElement("label");
    label.className = "facility-checkbox-item";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.name = "eventLocation";
    checkbox.value = facility.name;
    checkbox.setAttribute("onchange", "handleEventLocationChange()");
    label.appendChild(checkbox);
    label.append(facility.name);
    list.appendChild(label);
  });
};

window.toggleAllEventLocations = function (allCheckbox) {
  document
    .querySelectorAll('input[name="eventLocation"]:not([value="all"])')
    .forEach((checkbox) => {
      checkbox.checked = allCheckbox.checked;
    });
  refreshEventConflicts();
};

window.handleEventLocationChange = function () {
  const allCheckbox = document.querySelector(
    'input[name="eventLocation"][value="all"]',
  );
  const facilityCheckboxes = Array.from(
    document.querySelectorAll(
      'input[name="eventLocation"]:not([value="all"])',
    ),
  );
  if (allCheckbox) {
    allCheckbox.checked =
      facilityCheckboxes.length > 0 &&
      facilityCheckboxes.every((checkbox) => checkbox.checked);
  }
  refreshEventConflicts();
};

function getSelectedEventLocations() {
  const allCheckbox = document.querySelector(
    'input[name="eventLocation"][value="all"]',
  );
  if (allCheckbox?.checked) {
    return _getAdminFacilities().map((facility) => facility.name);
  }
  return Array.from(
    document.querySelectorAll(
      'input[name="eventLocation"]:checked:not([value="all"])',
    ),
  ).map((checkbox) => checkbox.value);
}

function clearEventLocationSelections() {
  document
    .querySelectorAll('input[name="eventLocation"]')
    .forEach((checkbox) => {
      checkbox.checked = false;
    });
}

function openAddEventModal(date) {
  if (!facilities.length) {
    showToast("Facilities could not be loaded. Please try again later.", "error");
    return;
  }
  const modal = document.getElementById("addEventModal");
  const timeOptions = buildTimeOptions();
  const startDate = date || new Date().toISOString().split("T")[0];
  document.getElementById("eventStartDate").value = startDate;
  document.getElementById("eventEndDate").value = startDate;
  document.getElementById("eventEndDate").min = startDate;
  document.getElementById("eventStartTime").innerHTML = timeOptions;
  document.getElementById("eventEndTime").innerHTML = timeOptions;
  document.getElementById("eventStartTime").value = "08:00";
  document.getElementById("eventEndTime").value = "10:00";
  clearEventLocationSelections();
  renderEventLocationOptions();
  modal.classList.add("active");
  ["eventStartTime", "eventEndTime"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.removeEventListener("change", refreshEventConflicts);
      el.addEventListener("change", refreshEventConflicts);
    }
  });
  refreshEventConflicts();
}

window.closeAddEventModal = () => {
  const modal = document.getElementById("addEventModal");
  const saveBtn = document.getElementById("saveEventBtn");
  modal.querySelector(".modal-header h2").textContent = "Post New School Event";
  saveBtn.textContent = "Post Event";
  saveBtn.onclick = saveNewEvent;
  delete saveBtn._editingId;
  clearEventLocationSelections();
  modal.classList.remove("active");
};

// ─── Save (Create / Update) ───────────────────────────────────────────────────

async function saveNewEvent() {
  const title = document.getElementById("eventTitle").value.trim();
  const startDate = document.getElementById("eventStartDate").value;
  const endDate = document.getElementById("eventEndDate").value;
  const startVal = document.getElementById("eventStartTime").value;
  const endVal = document.getElementById("eventEndTime").value;
  const locations = getSelectedEventLocations();
  const description = document.getElementById("eventDescription").value.trim();
  const imageUrl = document.getElementById("eventImageUrl").value.trim();

  if (!title || !startDate || !endDate || !startVal || !endVal || !locations.length || !description) {
    alert(
      "Please fill in all required fields (Title, Start Date, End Date, Time, Location, Description).",
    );
    return;
  }
  if (endDate < startDate) {
    alert("End date cannot be before start date.");
    return;
  }
  if (startVal >= endVal) {
    alert("Start time must be earlier than end time.");
    return;
  }

  // Hard conflict check — block save if time overlaps any existing reservation
  const saveBtn = document.getElementById("saveEventBtn");
  const excludeId = saveBtn._editingId ? "evt_" + saveBtn._editingId : null;
  const existingConflict = locations
    .map((location) => ({
      location,
      conflict: adminCheckConflict(
        location.toLowerCase(),
        startDate,
        startVal,
        endVal,
        excludeId,
      ),
    }))
    .find((item) => item.conflict);
  if (existingConflict) {
    const isBlock = existingConflict.conflict.status === "blocked";
    showToast(
      isBlock
        ? `Cannot save: ${existingConflict.location} is blocked for this time slot.`
        : `Cannot save: ${existingConflict.location} conflicts with "${existingConflict.conflict.name}" (${existingConflict.conflict.startTime}–${existingConflict.conflict.endTime}).`,
      "error",
    );
    return;
  }

  const time = `${convertTo12Hour(startVal)} - ${convertTo12Hour(endVal)}`;

  const editingId = saveBtn._editingId;

  if (editingId) {
    const saved = await _updateEvent(editingId, {
      title,
      startDate,
      endDate,
      time,
      location: locations[0],
      description,
      imageUrl,
    });
    if (!saved) return;
    for (const location of locations.slice(1)) {
      const created = await _createEvent({
        title,
        startDate,
        endDate,
        time,
        location,
        description,
        imageUrl,
      });
      if (!created) return;
    }
  } else {
    for (const location of locations) {
      const saved = await _createEvent({
        title,
        startDate,
        endDate,
        time,
        location,
        description,
        imageUrl,
      });
      if (!saved) return;
    }
  }

  saveBtn.textContent = "Post Event";
  delete saveBtn._editingId;

  closeAddEventModal();
  document.getElementById("eventTitle").value = "";
  document.getElementById("eventDescription").value = "";
  document.getElementById("eventImageUrl").value = "";

  await loadData();
}

async function _updateEvent(
  editingId,
  { title, startDate, endDate, time, location, description, imageUrl },
) {
  const updatedEvent = {
    title,
    date: startDate,
    endDate,
    time,
    location,
    description,
    image: imageUrl || randomGradient(),
  };
  try {
    const res = await window.adminFetch(`/api/events/${editingId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updatedEvent),
    });
    if (!res.ok) {
      const result = await res.json().catch(() => ({}));
      throw new Error(result.message || `PUT failed: ${res.status}`);
    }
  } catch (e) {
    showToast("Failed to update event: " + e.message, "error");
    return false;
  }

  // Update in-memory
  const idx = adminEvents.findIndex(
    (e) => e.id === editingId || e.id === String(editingId),
  );
  if (idx !== -1)
    adminEvents[idx] = {
      ...adminEvents[idx],
      title,
      date: startDate,
      startDate,
      endDate,
      time,
      location,
      description,
      image: imageUrl || adminEvents[idx].image,
    };

  showToast("Event updated successfully!", "success");
  return true;
}

async function _createEvent({
  title,
  startDate,
  endDate,
  time,
  location,
  description,
  imageUrl,
}) {
  const newEvent = {
    id: Date.now().toString(),
    title,
    date: startDate,
    endDate,
    time,
    location,
    description,
    image: imageUrl || randomGradient(),
  };

  try {
    const res = await window.adminFetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newEvent),
    });
    if (!res.ok) {
      const result = await res.json().catch(() => ({}));
      throw new Error(result.message || `POST failed: ${res.status}`);
    }
  } catch (e) {
    showToast("Failed to save event: " + e.message, "error");
    return false;
  }

  showToast("New school event posted successfully!", "success");
  return true;
}

// ─── Delete ───────────────────────────────────────────────────────────────────

window.deleteEvent = async function (id) {
  if (!confirm("Delete this event? This cannot be undone.")) return;
  try {
    const res = await window.adminFetch(`/api/events/${id}`, {
      method: "DELETE",
    });
    if (!res.ok) throw new Error("Server returned " + res.status);
    requests = requests.filter(
      (r) => r.id !== "evt_" + id && r.id !== "event_" + id,
    );
    adminEvents = adminEvents.filter((e) => e.id !== id && e.id !== String(id));
  } catch (e) {
    showToast("Failed to delete event. Is the server running?", "error");
    return;
  }
  showToast("Event deleted successfully", "success");
  renderCalendar();
  renderAdminEvents();
  renderUpcoming();
};

window.deleteEventFromSchedule = async (id) => {
  if (!confirm("Delete this event? This cannot be undone.")) return;
  try {
    const res = await window.adminFetch(`/api/events/${id}`, {
      method: "DELETE",
    });
    if (!res.ok) throw new Error("Server returned " + res.status);
  } catch (e) {
    showToast("Failed to delete event: " + e.message, "error");
    return;
  }
  requests = requests.filter(
    (r) => r.id !== "evt_" + id && r.id !== "event_" + id && r.id !== id,
  );
  adminEvents = adminEvents.filter((e) => e.id !== id && e.id !== String(id));
  renderCalendar();
  renderAdminEvents();
  renderUpcoming();
  showToast("Event deleted successfully", "success");
};

// ─── Edit Modal ───────────────────────────────────────────────────────────────

window.openEditEventModal = (id) => {
  const rawId = DateUtils.normalizeEventId(id);
  const ev = adminEvents.find((e) => e.id === rawId || e.id === String(rawId));
  if (!ev) return;

  const timeOptions = buildTimeOptions();
  document.getElementById("eventStartTime").innerHTML = timeOptions;
  document.getElementById("eventEndTime").innerHTML = timeOptions;
  document.getElementById("eventTitle").value = ev.title || "";
  const startDate = ev.startDate || ev.date || "";
  const endDate = ev.endDate || startDate;
  document.getElementById("eventStartDate").value = startDate;
  document.getElementById("eventEndDate").value = endDate;
  document.getElementById("eventEndDate").min = startDate;
  document.getElementById("eventDescription").value = ev.description || "";
  document.getElementById("eventImageUrl").value = ev.image || "";
  clearEventLocationSelections();
  renderEventLocationOptions();
  const selectedLocation = String(ev.location || "");
  const locationCheckbox = Array.from(
    document.querySelectorAll('input[name="eventLocation"]:not([value="all"])'),
  ).find((checkbox) => checkbox.value === selectedLocation);
  if (locationCheckbox) locationCheckbox.checked = true;

  const [start, end] = parseEventTime(ev.time);
  document.getElementById("eventStartTime").value = start;
  document.getElementById("eventEndTime").value = end;

  const saveBtn = document.getElementById("saveEventBtn");
  saveBtn.textContent = "Update Event";
  saveBtn._editingId = rawId;
  saveBtn.onclick = saveNewEvent;

  document
    .getElementById("addEventModal")
    .querySelector(".modal-header h2").textContent = "Edit School Event";
  document.getElementById("addEventModal").classList.add("active");
  ["eventStartTime", "eventEndTime"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.removeEventListener("change", refreshEventConflicts);
      el.addEventListener("change", refreshEventConflicts);
    }
  });
  refreshEventConflicts();
};

// ─── List Render ──────────────────────────────────────────────────────────────

function renderAdminEvents() {
  const container = document.getElementById("admin-events-list");
  const countEl = document.getElementById("events-count");
  if (!container) return;

  if (countEl)
    countEl.textContent = `${adminEvents.length} event${adminEvents.length !== 1 ? "s" : ""}`;

  if (adminEvents.length === 0) {
    container.innerHTML =
      '<p style="color:#94a3b8;font-size:13px;text-align:center;padding:16px 0;">No events posted yet.</p>';
    return;
  }

  const sorted = [...adminEvents].sort((a, b) =>
    (a.startDate || a.date).localeCompare(b.startDate || b.date),
  );
  container.innerHTML = sorted
    .map((ev) => {
      const eventStartDate = ev.startDate || ev.date;
      const eventEndDate = ev.endDate || eventStartDate;
      const isPast = new Date(eventEndDate) < new Date(new Date().toDateString());
      return `
        <div class="event-list-card" onclick="openEditEventModal('${ev.id}')"
             style="display:flex;justify-content:space-between;align-items:center;background:${isPast ? "#f8fafc" : "#fff"};border:1px solid #e2e8f0;border-radius:8px;padding:10px 14px;gap:12px;cursor:pointer;transition:background 0.15s;">
            <div style="flex:1;min-width:0;">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                    <span style="font-weight:700;font-size:14px;color:#1e293b;">${ev.title}</span>
                    ${
                      isPast
                        ? '<span style="font-size:11px;background:#f1f5f9;color:#64748b;padding:2px 8px;border-radius:999px;">Past</span>'
                        : '<span style="font-size:11px;background:#dcfce7;color:#166534;padding:2px 8px;border-radius:999px;">Upcoming</span>'
                    }
                </div>
                <div style="font-size:12px;color:#64748b;margin-top:3px;">${formatDateSimple(eventStartDate)}${eventEndDate !== eventStartDate ? ` – ${formatDateSimple(eventEndDate)}` : ""} &bull; ${ev.time} &bull; ${ev.location}</div>
                <div style="font-size:12px;color:#94a3b8;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${ev.description}</div>
            </div>
            <button class="event-delete-btn" data-id="${ev.id}"
                style="background:#fee2e2;color:#991b1b;border:1px solid #fecaca;padding:5px 12px;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap;flex-shrink:0;">
                Delete
            </button>
        </div>`;
    })
    .join("");

  container.querySelectorAll(".event-delete-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      deleteEvent(btn.dataset.id);
    });
  });
}
