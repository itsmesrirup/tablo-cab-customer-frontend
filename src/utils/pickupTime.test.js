// Run with:  node --test src/pickupTime.test.js     (adjust the path to where you put the file)
// Needs Node 18+ and a project with "type": "module" (the Vite default).
process.env.TZ = 'Europe/Paris'; // make the tests independent of the machine's time zone

import test from 'node:test';
import assert from 'node:assert/strict';
import {
    addDays, buildSlot, createInitialPickup, firstSlotOn, hoursFor, isDaySelectable, minutesFor,
    resolvePickupDate, selectAsap, selectDate, selectHour, selectMinute, startOfDay,
    toInstantIso, toLocalWallClockIso, validatePickup,
} from './pickupTime.js';

// Sunday 20 Dec 2026, 18:47 in Paris
const now = new Date(2026, 11, 20, 18, 47, 0);
const today = startOfDay(now);
const tomorrow = addDays(now, 1);
const at = (y, mo, d, h, mi) => new Date(y, mo, d, h, mi, 0, 0);
const scheduled = (day, hour, minute) => ({ date: startOfDay(day), asap: false, hour, minute });

test('today: hours that already passed are not offered', () => {
    const hours = hoursFor(today, now);
    assert.equal(hours[0], 18);   // 18:50 and 18:55 are still ahead
    assert.equal(hours.at(-1), 23);
    assert.ok(!hours.includes(17));
});

test('today: the current hour disappears once its last slot has passed', () => {
    const late = at(2026, 11, 20, 18, 57);
    assert.equal(hoursFor(today, late)[0], 19);
});

test('today: minutes in the current hour are only the future ones', () => {
    assert.deepEqual(minutesFor(today, 18, now), [50, 55]);
    assert.equal(minutesFor(today, 19, now).length, 12);
    assert.deepEqual(minutesFor(today, 17, now), []);
});

test('future days offer every hour and minute', () => {
    assert.equal(hoursFor(tomorrow, now).length, 24);
    assert.equal(minutesFor(tomorrow, 0, now).length, 12);
});

test('minute step of 15 gives 0/15/30/45', () => {
    assert.deepEqual(minutesFor(tomorrow, 9, now, { minuteStep: 15 }), [0, 15, 30, 45]);
});

test('minimum lead time pushes the first slot back', () => {
    const first = firstSlotOn(today, now, { minLeadMinutes: 60 });
    assert.equal(first.getHours(), 19);
    assert.equal(first.getMinutes(), 50); // now + 60 = 19:47, first slot strictly after is 19:50
});

test('a day with no slot left (because of the lead time) cannot be selected, but today always can', () => {
    const lateNow = at(2026, 11, 20, 23, 30);
    assert.equal(isDaySelectable(startOfDay(lateNow), lateNow, { minLeadMinutes: 120 }), true);
    assert.equal(hoursFor(startOfDay(lateNow), lateNow, { minLeadMinutes: 120 }).length, 0);
});

test('calendar: past days are disabled, today and future days are enabled', () => {
    assert.equal(isDaySelectable(addDays(now, -1), now), false);
    assert.equal(isDaySelectable(today, now), true);
    assert.equal(isDaySelectable(tomorrow, now), true);
});

test('calendar: days beyond the booking horizon are disabled', () => {
    assert.equal(isDaySelectable(at(2027, 11, 20, 0, 0), now), true);  // 365 days ahead, 00:00 is inside
    assert.equal(isDaySelectable(at(2027, 11, 21, 0, 0), now), false);
});

test('validate: a past time today is rejected', () => {
    assert.deepEqual(validatePickup(scheduled(today, 18, 30), now), { valid: false, code: 'PAST' });
    assert.deepEqual(validatePickup(scheduled(today, 17, 0), now), { valid: false, code: 'PAST' });
});

test('validate: the exact current minute is rejected, the next slot is accepted', () => {
    assert.equal(validatePickup(scheduled(today, 18, 45), now).valid, false);
    assert.equal(validatePickup(scheduled(today, 18, 50), now).valid, true);
});

test('validate: a time that was fine 1 hour ago is rejected after the page sat idle', () => {
    const pick = scheduled(today, 19, 20);              // 30+ minutes ahead of 18:47
    assert.equal(validatePickup(pick, now).valid, true);
    const oneHourLater = new Date(now.getTime() + 60 * 60000); // 19:47
    assert.deepEqual(validatePickup(pick, oneHourLater), { valid: false, code: 'PAST' });
});

test('validate: lead time gives TOO_SOON for a slot in the future that is still too close', () => {
    const result = validatePickup(scheduled(today, 19, 0), now, { minLeadMinutes: 60 });
    assert.deepEqual(result, { valid: false, code: 'TOO_SOON' });
});

test('validate: too far ahead', () => {
    assert.deepEqual(validatePickup(scheduled(at(2028, 0, 5, 10, 0), 10, 0), now), { valid: false, code: 'TOO_FAR' });
});

test('validate: "Au plus tôt" is always valid and resolves to null', () => {
    const p = createInitialPickup(now);
    assert.equal(p.asap, true);
    assert.deepEqual(validatePickup(p, now), { valid: true, code: null });
    assert.equal(resolvePickupDate(p), null);
});

test('initial value: today, "Au plus tôt", with a valid hour/minute ready for later', () => {
    const p = createInitialPickup(now);
    assert.equal(p.hour, 18);
    assert.equal(p.minute, 50);
});

test('choosing an hour from "Au plus tôt" splits into hour + minute with a valid minute (never blank)', () => {
    const p = selectHour(createInitialPickup(now), 18, now);
    assert.equal(p.asap, false);
    assert.equal(p.hour, 18);
    assert.deepEqual([p.minute], [50]);
    assert.equal(validatePickup(p, now).valid, true);
});

test('changing the hour keeps the minute when it is valid there, and fixes it when it is not', () => {
    let p = selectHour(createInitialPickup(now), 19, now);       // minute starts at 50 (initial)
    p = selectMinute(p, 20);                                      // 19:20
    p = selectHour(p, 20, now);
    assert.equal(p.minute, 20);                                   // kept
    p = selectHour(scheduled(tomorrow, 9, 30), 18, now);          // tomorrow: any minute works
    assert.equal(p.minute, 30);
    const back = selectHour({ ...p, date: today, asap: false, minute: 15 }, 18, now); // 18:15 is past today
    assert.equal(back.minute, 50);                                // moved to the first valid minute
});

test('"Au plus tôt" can be re-selected', () => {
    const p = selectAsap(scheduled(today, 20, 0), now);
    assert.equal(p.asap, true);
    assert.equal(p.date.getTime(), today.getTime());
});

test('picking a future day from "Au plus tôt" gives a scheduled time at the same time of day', () => {
    const p = selectDate(createInitialPickup(now), addDays(now, 3), now);
    assert.equal(p.asap, false);
    assert.equal(p.date.getTime(), addDays(now, 3).getTime());
    assert.equal(p.hour, 18);
    assert.equal(p.minute, 50);
    assert.equal(validatePickup(p, now).valid, true);
});

test('picking a future day keeps the chosen time of day', () => {
    const p = selectDate(scheduled(today, 21, 15), addDays(now, 2), now);
    assert.equal(p.hour, 21);
    assert.equal(p.minute, 15);
});

test('going back to today with a time that has passed falls back to "Au plus tôt"', () => {
    const p = selectDate(scheduled(tomorrow, 9, 0), today, now);
    assert.equal(p.asap, true);
});

test('going back to today with a time still ahead keeps it', () => {
    const p = selectDate(scheduled(tomorrow, 21, 0), today, now);
    assert.equal(p.asap, false);
    assert.equal(p.hour, 21);
});

test('picking a past day does nothing', () => {
    const before = createInitialPickup(now);
    assert.equal(selectDate(before, addDays(now, -2), now), before);
});

test('resolvePickupDate returns the chosen local time', () => {
    const d = resolvePickupDate(scheduled(tomorrow, 9, 30));
    assert.equal(d.getDate(), 21);
    assert.equal(d.getHours(), 9);
    assert.equal(d.getMinutes(), 30);
});

test('DST: a time that does not exist is not offered (clocks go forward 28 Mar 2027)', () => {
    const springForward = new Date(2027, 2, 28);
    assert.equal(buildSlot(springForward, 2, 30), null);
    assert.ok(!hoursFor(springForward, now).includes(2));
});

test('payload helpers: wall-clock vs real instant', () => {
    const d = at(2026, 11, 20, 18, 50);              // 18:50 Paris = 17:50 UTC
    assert.equal(toLocalWallClockIso(d), '2026-12-20T18:50:00.000Z');
    assert.equal(toInstantIso(d), '2026-12-20T17:50:00.000Z');
});

import { formatPickupSummary } from './pickupTime.js';

test('formatPickupSummary: asap uses the asap string', () => {
    const t = (k, d) => d;
    assert.equal(formatPickupSummary({ asap: true }, 'fr', t), "Aujourd'hui, au plus tôt");
});

test('formatPickupSummary: scheduled contains day, month and time', () => {
    const t = (k, d, o) => d.replace('{{date}}', o.date).replace('{{time}}', o.time);
    const out = formatPickupSummary({ date: new Date(2027, 0, 5), asap: false, hour: 14, minute: 30 }, 'fr', t);
    assert.match(out, /^Mardi 5 janvier 2027 à 14:30$/);
});