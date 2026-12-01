function parseDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

export function isVisitDateAtLeastFourDaysBeforeEvent(visitDate, eventDate) {
  const visit = parseDate(visitDate);
  const event = parseDate(eventDate);
  if (!visit || !event) return false;

  event.setUTCDate(event.getUTCDate() - 4);
  return visit <= event;
}
