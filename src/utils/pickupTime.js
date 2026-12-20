// Pure rules for the pickup date/time picker. No React, no MUI: everything takes `now` as an
// argument, so the rules can be unit-tested and re-checked at any moment with a fresh clock.
//
// A "pickup" value looks like:
//   { date: Date (start of the chosen day), asap: boolean, hour: 0-23, minute: 0-59 }
// When `asap` is true the hour/minute are ignored (the customer wants the earliest ride today).

export const DEFAULT_OPTS = Object.freeze({
    minLeadMinutes: 0,   // earliest bookable time = now + this many minutes
    maxAdvanceDays: 365, // how far ahead a ride can be booked
    minuteStep: 5,       // minute choices: 0, 5, 10 ... (use 15 for 0/15/30/45)
});

const withDefaults = (opts) => ({ ...DEFAULT_OPTS, ...(opts || {}) });

// ---------- date helpers (all local time) ----------

export function startOfDay(d) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function startOfMonth(d) {
    return new Date(d.getFullYear(), d.getMonth(), 1);
}

/** Midnight of the day n days after d (safe across daylight-saving changes). */
export function addDays(d, n) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

export function isSameDay(a, b) {
    return a.getFullYear() === b.getFullYear()
        && a.getMonth() === b.getMonth()
        && a.getDate() === b.getDate();
}

/**
 * The Date for `hour:minute` on `day`, or null when that wall-clock time does not exist
 * (e.g. 02:30 on the night the clocks go forward).
 */
export function buildSlot(day, hour, minute) {
    const slot = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute, 0, 0);
    return slot.getHours() === hour && slot.getMinutes() === minute ? slot : null;
}

// ---------- allowed slots ----------

export function earliestAllowed(now, opts) {
    const o = withDefaults(opts);
    return new Date(now.getTime() + o.minLeadMinutes * 60000);
}

export function latestAllowed(now, opts) {
    const o = withDefaults(opts);
    return new Date(now.getTime() + o.maxAdvanceDays * 86400000);
}

/** A slot is allowed when it is strictly after now + lead time, and not beyond the booking horizon. */
export function isSlotAllowed(slot, now, opts) {
    if (!slot) return false;
    const t = slot.getTime();
    return t > earliestAllowed(now, opts).getTime() && t <= latestAllowed(now, opts).getTime();
}

export function minuteValues(step) {
    const values = [];
    for (let m = 0; m < 60; m += step) values.push(m);
    return values;
}

/** Minutes that can still be chosen for `hour` on `day`. */
export function minutesFor(day, hour, now, opts) {
    const o = withDefaults(opts);
    return minuteValues(o.minuteStep).filter((m) => isSlotAllowed(buildSlot(day, hour, m), now, o));
}

/** Hours of `day` that still have at least one bookable minute. */
export function hoursFor(day, now, opts) {
    const o = withDefaults(opts);
    const hours = [];
    for (let h = 0; h < 24; h += 1) {
        if (minutesFor(day, h, now, o).length > 0) hours.push(h);
    }
    return hours;
}

/** Earliest bookable slot on `day`, or null if the whole day is unavailable. */
export function firstSlotOn(day, now, opts) {
    const o = withDefaults(opts);
    const hours = hoursFor(day, now, o);
    if (hours.length === 0) return null;
    const minutes = minutesFor(day, hours[0], now, o);
    return buildSlot(day, hours[0], minutes[0]);
}

/**
 * Can this day be picked in the calendar? Today always can ("Au plus tôt" is possible until midnight);
 * past days cannot; future days need at least one bookable slot and must be inside the horizon.
 */
export function isDaySelectable(day, now, opts) {
    const o = withDefaults(opts);
    const d = startOfDay(day);
    if (isSameDay(d, now)) return true;
    if (d.getTime() < startOfDay(now).getTime()) return false;
    // Fast path: a day that lies completely inside the booking window always has slots.
    const dayStart = d.getTime();
    const dayEnd = addDays(d, 1).getTime();
    if (dayStart > earliestAllowed(now, o).getTime() && dayEnd <= latestAllowed(now, o).getTime()) return true;
    return hoursFor(d, now, o).length > 0;
}

// ---------- the pickup value ----------

export function createInitialPickup(now, opts) {
    const o = withDefaults(opts);
    const today = startOfDay(now);
    const first = firstSlotOn(today, now, o);
    return {
        date: today,
        asap: true,
        hour: first ? first.getHours() : now.getHours(),
        minute: first ? first.getMinutes() : 0,
    };
}

export function selectAsap(pickup, now) {
    return { ...pickup, date: startOfDay(now), asap: true };
}

export function selectHour(pickup, hour, now, opts) {
    const o = withDefaults(opts);
    const day = pickup.asap ? startOfDay(now) : pickup.date;
    const minutes = minutesFor(day, hour, now, o);
    // Keep the minute if it is still valid for the new hour, otherwise jump to the first valid one.
    // This is what prevents the "blank minute box" problem.
    const minute = minutes.includes(pickup.minute) ? pickup.minute : (minutes.length ? minutes[0] : 0);
    return { ...pickup, date: day, asap: false, hour, minute };
}

export function selectMinute(pickup, minute) {
    return { ...pickup, minute };
}

export function selectDate(pickup, newDay, now, opts) {
    const o = withDefaults(opts);
    const day = startOfDay(newDay);
    if (!isDaySelectable(day, now, o)) return pickup;

    if (isSameDay(day, now)) {
        // Back to today: keep a scheduled time only if it is still in the future, otherwise "Au plus tôt".
        if (!pickup.asap && isSlotAllowed(buildSlot(day, pickup.hour, pickup.minute), now, o)) {
            return { ...pickup, date: day };
        }
        return { ...pickup, date: day, asap: true };
    }

    // A future day: keep the chosen time of day if it is valid there.
    if (!pickup.asap && isSlotAllowed(buildSlot(day, pickup.hour, pickup.minute), now, o)) {
        return { ...pickup, date: day, asap: false };
    }
    // Otherwise (coming from "Au plus tôt", or the time does not fit) start from the time of day the
    // earliest ride today would have, or the first slot of that day.
    const earliestToday = firstSlotOn(startOfDay(now), now, o);
    const preferred = earliestToday ? buildSlot(day, earliestToday.getHours(), earliestToday.getMinutes()) : null;
    const pick = isSlotAllowed(preferred, now, o) ? preferred : firstSlotOn(day, now, o);
    if (!pick) return pickup;
    return { date: day, asap: false, hour: pick.getHours(), minute: pick.getMinutes() };
}

/** The exact Date of the chosen ride, or null for "Au plus tôt". */
export function resolvePickupDate(pickup) {
    if (pickup.asap) return null;
    return buildSlot(pickup.date, pickup.hour, pickup.minute);
}

/**
 * Re-check a pickup against the clock. Call it with a FRESH `new Date()` right before moving on or
 * submitting, so a time that was valid when selected but has since passed is rejected.
 * Codes: PAST, TOO_SOON, TOO_FAR, INVALID (or null when valid).
 */
export function validatePickup(pickup, now, opts) {
    const o = withDefaults(opts);
    if (pickup.asap) return { valid: true, code: null };
    if (!(pickup.date instanceof Date)) return { valid: false, code: 'INVALID' };
    const slot = buildSlot(pickup.date, pickup.hour, pickup.minute);
    if (!slot) return { valid: false, code: 'INVALID' };
    if (slot.getTime() <= earliestAllowed(now, o).getTime()) {
        const inFuture = slot.getTime() > now.getTime();
        return { valid: false, code: o.minLeadMinutes > 0 && inFuture ? 'TOO_SOON' : 'PAST' };
    }
    if (slot.getTime() > latestAllowed(now, o).getTime()) return { valid: false, code: 'TOO_FAR' };
    return { valid: true, code: null };
}

export function pickupErrorMessage(t, code, opts) {
    const o = withDefaults(opts);
    switch (code) {
        case 'PAST':
            return t('pickupPicker.errors.past', 'Cet horaire est déjà passé. Veuillez choisir une heure ultérieure.');
        case 'TOO_SOON':
            return t('pickupPicker.errors.tooSoon', 'Veuillez choisir un horaire dans au moins {{minutes}} minutes.', { minutes: o.minLeadMinutes });
        case 'TOO_FAR':
            return t('pickupPicker.errors.tooFar', 'Cette date est trop éloignée. Veuillez choisir une date plus proche.');
        default:
            return t('pickupPicker.errors.invalid', 'Horaire invalide. Veuillez en choisir un autre.');
    }
}

/**
 * One readable line for the booking summary, in the customer's language:
 *   "Aujourd'hui, au plus tôt"   or   "Samedi 26 décembre 2026 à 09:30"
 * `t` is the i18next translate function, `locale` e.g. i18n.language ('fr', 'en', 'de').
 */
export function formatPickupSummary(pickup, locale, t) {
    if (pickup.asap) return t('bookingSummary.asap', "Aujourd'hui, au plus tôt");
    const date = resolvePickupDate(pickup);
    if (!date) return '';
    const dayText = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date);
    const timeText = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
    return t('bookingSummary.dateAtTime', '{{date}} à {{time}}', {
        date: dayText.charAt(0).toUpperCase() + dayText.slice(1),
        time: timeText,
    });
}

// ---------- what to send to the backend ----------

/**
 * Keeps the format your existing /api/rides endpoint already receives: the customer's wall-clock
 * time (e.g. 18:50) written with a trailing "Z". Use this if the backend reads it as a LocalDateTime.
 */
export function toLocalWallClockIso(date) {
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString();
}

/** A true instant in UTC. Use this if the backend field is an Instant / OffsetDateTime. */
export function toInstantIso(date) {
    return date.toISOString();
}