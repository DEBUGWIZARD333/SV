const config = require('../config');

/**
 * Return YYYY-MM-DD for a Date in the configured timezone (default Asia/Kolkata).
 */
function getWorkDateIST(date = new Date(), tz = config.timezone) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

/**
 * Return { hour, minute } in 24-hour format for a Date in Asia/Kolkata.
 */
function getLocalTimePartsIST(date = new Date(), tz = config.timezone) {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value || 0);
  const minute = Number(parts.find((p) => p.type === 'minute')?.value || 0);
  return { hour: hour === 24 ? 0 : hour, minute };
}

/**
 * Check whether a punch falls outside configured shop hours (default 07:00 - 23:00 IST).
 */
function isOutsideShopHours(date, openHour = config.shopOpenHour, closeHour = config.shopCloseHour) {
  const { hour, minute } = getLocalTimePartsIST(date);
  const totalMinutes = hour * 60 + minute;
  const openMinutes = openHour * 60;
  const closeMinutes = closeHour * 60;
  return totalMinutes < openMinutes || totalMinutes > closeMinutes;
}

/**
 * Format a Date as readable IST time string (e.g. "10:15 AM").
 */
function formatTimeIST(date, tz = config.timezone) {
  if (!date) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(date));
}

/**
 * Format seconds as "Xh Ym" string.
 */
function formatDuration(seconds) {
  if (seconds == null || Number.isNaN(seconds)) return '0m';
  const safe = Math.max(0, Math.floor(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

module.exports = {
  getWorkDateIST,
  getLocalTimePartsIST,
  isOutsideShopHours,
  formatTimeIST,
  formatDuration,
};
