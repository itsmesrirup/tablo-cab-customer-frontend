import React, { useEffect, useMemo, useState } from 'react';
import { Box, ButtonBase, Divider, IconButton, MenuItem, MenuList, Popover, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import CheckIcon from '@mui/icons-material/Check';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import {
    DEFAULT_OPTS,
    addDays,
    hoursFor,
    isDaySelectable,
    isSameDay,
    minuteValues,
    minutesFor,
    pickupErrorMessage,
    selectAsap,
    selectDate,
    selectHour,
    selectMinute,
    startOfDay,
    startOfMonth,
    validatePickup,
} from '../utils/pickupTime';

// ---- look & feel (change these to match your brand) ----
const INK = '#1f2528';          // text, selected day, focus border
const FIELD_BG = '#f4f6f5';     // grey filled boxes
const FIELD_BG_HOVER = '#eceff0';
const DISABLED = '#c3ccd1';     // past days
const POPUP_BORDER = '#9fb0b8';
const ERROR = '#d32f2f';

const pad = (n) => String(n).padStart(2, '0');
const capitalize = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

// ---------- one grey box ----------
function Field({ icon, children, onClick, open, error, ariaLabel, compact }) {
    return (
        <ButtonBase
            onClick={onClick}
            aria-haspopup="dialog"
            aria-expanded={open ? 'true' : 'false'}
            aria-label={ariaLabel}
            sx={{
                width: '100%',
                minWidth: 0,
                height: 56,
                px: compact ? { xs: 1, sm: 2 } : 2,
                gap: compact ? { xs: 0, sm: 1.5 } : 1.5,
                justifyContent: compact ? { xs: 'center', sm: 'flex-start' } : 'flex-start',
                textAlign: compact ? { xs: 'center', sm: 'left' } : 'left',
                borderRadius: '12px',
                bgcolor: FIELD_BG,
                color: INK,
                fontSize: '1rem',
                fontWeight: 500,
                border: '1.5px solid',
                borderColor: error ? ERROR : open ? INK : 'transparent',
                transition: 'background-color .15s, border-color .15s',
                '&:hover': { bgcolor: FIELD_BG_HOVER },
                '&.Mui-focusVisible': { borderColor: INK },
            }}
        >
            {icon ? <Box sx={{ display: compact ? { xs: 'none', sm: 'flex' } : 'flex', flexShrink: 0 }}>{icon}</Box> : null}
            <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {children}
            </Box>
        </ButtonBase>
    );
}

// ---------- hour / minute drop-down ----------
function ListPopover({ anchorEl, onClose, items, selectedValue, onSelect, minWidth = 160 }) {
    const open = Boolean(anchorEl);
    const width = anchorEl ? Math.max(anchorEl.offsetWidth, minWidth) : minWidth;
    return (
        <Popover
            open={open}
            anchorEl={anchorEl}
            onClose={onClose}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
            transformOrigin={{ vertical: 'top', horizontal: 'left' }}
            sx={{
                '& .MuiPopover-paper': {
                    mt: 0.5,
                    width,
                    overflow: 'hidden',
                    borderRadius: '14px',
                    border: `1px solid ${POPUP_BORDER}`,
                    boxShadow: '0 12px 32px rgba(15, 30, 40, 0.14)',
                },
            }}
        >
            <MenuList autoFocusItem={open} sx={{ position: 'relative', maxHeight: 320, overflowY: 'auto', py: 1 }}>
                {items.map((item) => {
                    if (item.divider) return <Divider key={item.key} sx={{ mx: 2, my: 0.5 }} />;
                    const selected = item.value === selectedValue;
                    return (
                        <MenuItem
                            key={String(item.value)}
                            role="option"
                            aria-selected={selected}
                            selected={selected}
                            disabled={item.disabled}
                            onClick={() => onSelect(item.value)}
                            sx={{
                                minHeight: 48,
                                px: 2.5,
                                justifyContent: 'space-between',
                                fontSize: '1rem',
                                fontWeight: selected ? 600 : 400,
                                color: INK,
                                '&.Mui-selected': { bgcolor: FIELD_BG },
                                '&.Mui-selected:hover, &:hover': { bgcolor: FIELD_BG_HOVER },
                            }}
                        >
                            <span>{item.label}</span>
                            {selected ? <CheckIcon fontSize="small" /> : null}
                        </MenuItem>
                    );
                })}
            </MenuList>
        </Popover>
    );
}

// ---------- calendar ----------
function CalendarBody({ selected, now, opts, locale, onPick }) {
    const { t } = useTranslation();
    // Lives inside the Popover, so it is re-created (and jumps to the selected month) every time it opens.
    const [view, setView] = useState(() => startOfMonth(selected));

    const monthTitle = capitalize(new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(view));
    const weekdays = useMemo(() => {
        const fmt = new Intl.DateTimeFormat(locale, { weekday: 'short' });
        // 1 Jan 2024 is a Monday: Lu Ma Me Je Ve Sa Di
        return Array.from({ length: 7 }, (_, i) => capitalize(fmt.format(new Date(2024, 0, 1 + i)).replace('.', '')).slice(0, 2));
    }, [locale]);
    const dayLabel = useMemo(() => new Intl.DateTimeFormat(locale, { dateStyle: 'full' }), [locale]);

    const leadingBlanks = (view.getDay() + 6) % 7; // week starts on Monday
    const daysInMonth = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
    const cells = [
        ...Array.from({ length: leadingBlanks }, () => null),
        ...Array.from({ length: daysInMonth }, (_, i) => new Date(view.getFullYear(), view.getMonth(), i + 1)),
    ];

    const canGoPrev = view.getTime() > startOfMonth(now).getTime();
    const lastBookableDay = addDays(now, opts.maxAdvanceDays);
    const canGoNext = new Date(view.getFullYear(), view.getMonth() + 1, 1).getTime() <= lastBookableDay.getTime();
    const goMonth = (delta) => setView(new Date(view.getFullYear(), view.getMonth() + delta, 1));

    return (
        <Box sx={{ width: 'min(360px, calc(100vw - 32px))', p: { xs: 2, sm: 3 }, color: INK }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
                <IconButton onClick={() => goMonth(-1)} disabled={!canGoPrev} aria-label={t('pickupPicker.previousMonth', 'Mois précédent')} size="small"
                    sx={{ color: INK, '&.Mui-disabled': { color: DISABLED } }}>
                    <ArrowBackIcon />
                </IconButton>
                <Typography component="div" sx={{ fontWeight: 700, fontSize: '1.05rem' }} aria-live="polite">
                    {monthTitle}
                </Typography>
                <IconButton onClick={() => goMonth(1)} disabled={!canGoNext} aria-label={t('pickupPicker.nextMonth', 'Mois suivant')} size="small"
                    sx={{ color: INK, '&.Mui-disabled': { color: DISABLED } }}>
                    <ArrowForwardIcon />
                </IconButton>
            </Box>

            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', rowGap: 0.5, textAlign: 'center' }}>
                {weekdays.map((w) => (
                    <Typography key={w} variant="body2" sx={{ color: '#6c7a82', fontWeight: 500, py: 1 }}>{w}</Typography>
                ))}
                {cells.map((day, i) => {
                    if (!day) return <Box key={`blank-${i}`} />;
                    const disabled = !isDaySelectable(day, now, opts);
                    const isSelected = isSameDay(day, selected);
                    const isToday = isSameDay(day, now);
                    return (
                        <ButtonBase
                            key={day.getTime()}
                            disabled={disabled}
                            onClick={() => onPick(day)}
                            aria-label={dayLabel.format(day)}
                            aria-pressed={isSelected}
                            aria-current={isToday ? 'date' : undefined}
                            sx={{
                                width: '100%',
                                maxWidth: 44,
                                aspectRatio: '1 / 1',
                                mx: 'auto',
                                borderRadius: '10px',
                                fontSize: '1rem',
                                fontWeight: isSelected ? 700 : 400,
                                color: isSelected ? '#fff' : disabled ? DISABLED : INK,
                                bgcolor: isSelected ? INK : 'transparent',
                                boxShadow: isToday && !isSelected ? `inset 0 0 0 1.5px ${DISABLED}` : 'none',
                                cursor: disabled ? 'not-allowed' : 'pointer',
                                '&:hover': { bgcolor: isSelected ? INK : disabled ? 'transparent' : FIELD_BG_HOVER },
                                '&.Mui-focusVisible': { outline: `2px solid ${INK}`, outlineOffset: 2 },
                            }}
                        >
                            {day.getDate()}
                        </ButtonBase>
                    );
                })}
            </Box>
        </Box>
    );
}

// ---------- the picker ----------
/**
 * Props
 *   value     { date, asap, hour, minute }  -> create with createInitialPickup() from ./pickupTime
 *   onChange  (nextValue) => void
 *   minLeadMinutes, maxAdvanceDays, minuteStep   (see DEFAULT_OPTS)
 */
export default function PickupTimePicker({
    value,
    onChange,
    minLeadMinutes = DEFAULT_OPTS.minLeadMinutes,
    maxAdvanceDays = DEFAULT_OPTS.maxAdvanceDays,
    minuteStep = DEFAULT_OPTS.minuteStep,
}) {
    const { t, i18n } = useTranslation();
    const locale = i18n.language || 'fr';
    const opts = useMemo(() => ({ minLeadMinutes, maxAdvanceDays, minuteStep }), [minLeadMinutes, maxAdvanceDays, minuteStep]);

    // A live clock: options that have become past disappear, and a stale selection is flagged,
    // even if the page sits open for an hour. It also refreshes when the tab comes back to the front.
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const refresh = () => setNow(new Date());
        const id = setInterval(refresh, 15000);
        document.addEventListener('visibilitychange', refresh);
        window.addEventListener('focus', refresh);
        return () => {
            clearInterval(id);
            document.removeEventListener('visibilitychange', refresh);
            window.removeEventListener('focus', refresh);
        };
    }, []);

    const [dateAnchor, setDateAnchor] = useState(null);
    const [hourAnchor, setHourAnchor] = useState(null);
    const [minuteAnchor, setMinuteAnchor] = useState(null);

    const openWith = (setter) => (event) => {
        setNow(new Date());
        setter(event.currentTarget);
    };

    // "Au plus tôt" always means today; its date is simply today's.
    const day = value.asap ? startOfDay(now) : value.date;
    const dayIsToday = isSameDay(day, now);

    const check = validatePickup(value, now, opts);
    const invalid = !check.valid;
    const errorText = invalid ? pickupErrorMessage(t, check.code, opts) : '';

    const dateLabel = useMemo(() => {
        if (isSameDay(day, now)) return t('pickupPicker.today', "Aujourd'hui");
        if (isSameDay(day, addDays(now, 1))) return t('pickupPicker.tomorrow', 'Demain');
        return new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(day);
    }, [day, now, locale, t]);

    const hourItems = useMemo(() => {
        const items = [];
        const hours = hoursFor(day, now, opts);
        if (dayIsToday) {
            items.push({ value: 'asap', label: t('pickupPicker.asap', 'Au plus tôt') });
            if (hours.length) items.push({ divider: true, key: 'divider' });
        }
        hours.forEach((h) => items.push({ value: h, label: pad(h) }));
        return items;
    }, [day, now, opts, dayIsToday, t]);

    const minuteItems = useMemo(() => {
        const allowed = minutesFor(day, value.hour, now, opts);
        // If the chosen hour has no valid minute left, show them all greyed out instead of an empty list.
        const source = allowed.length ? allowed : minuteValues(opts.minuteStep);
        return source.map((m) => ({ value: m, label: pad(m), disabled: allowed.length === 0 }));
    }, [day, value.hour, now, opts]);

    const handleDate = (picked) => {
        const fresh = new Date();
        setNow(fresh);
        setDateAnchor(null);
        onChange(selectDate(value, picked, fresh, opts));
    };
    const handleHour = (picked) => {
        const fresh = new Date();
        setNow(fresh);
        setHourAnchor(null);
        onChange(picked === 'asap' ? selectAsap(value, fresh) : selectHour(value, picked, fresh, opts));
    };
    const handleMinute = (picked) => {
        setMinuteAnchor(null);
        onChange(selectMinute(value, picked));
    };

    return (
        <Box>
            <Box
                sx={{
                    display: 'grid',
                    gap: 1.5,
                    alignItems: 'stretch',
                    gridTemplateColumns: value.asap
                        ? 'minmax(0, 1fr) minmax(0, 1fr)'
                        : 'minmax(0, 1.6fr) minmax(0, 1fr) minmax(0, 1fr)',
                }}
            >
                <Field
                    icon={<CalendarMonthOutlinedIcon fontSize="small" />}
                    onClick={openWith(setDateAnchor)}
                    open={Boolean(dateAnchor)}
                    error={invalid}
                    ariaLabel={t('pickupPicker.dateLabel', 'Date')}
                >
                    {dateLabel}
                </Field>

                {value.asap ? (
                    <Field
                        icon={<AccessTimeIcon fontSize="small" />}
                        onClick={openWith(setHourAnchor)}
                        open={Boolean(hourAnchor)}
                        ariaLabel={t('pickupPicker.hourLabel', 'Heure')}
                    >
                        {t('pickupPicker.asap', 'Au plus tôt')}
                    </Field>
                ) : (
                    <>
                        <Field
                            icon={<AccessTimeIcon fontSize="small" />}
                            compact
                            onClick={openWith(setHourAnchor)}
                            open={Boolean(hourAnchor)}
                            error={invalid}
                            ariaLabel={t('pickupPicker.hourLabel', 'Heure')}
                        >
                            {pad(value.hour)}
                        </Field>
                        <Field
                            compact
                            onClick={openWith(setMinuteAnchor)}
                            open={Boolean(minuteAnchor)}
                            error={invalid}
                            ariaLabel={t('pickupPicker.minuteLabel', 'Minute')}
                        >
                            {pad(value.minute)}
                        </Field>
                    </>
                )}
            </Box>

            {errorText ? (
                <Typography role="alert" variant="body2" sx={{ color: ERROR, mt: 1 }}>
                    {errorText}
                </Typography>
            ) : null}

            <Popover
                open={Boolean(dateAnchor)}
                anchorEl={dateAnchor}
                onClose={() => setDateAnchor(null)}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
                transformOrigin={{ vertical: 'top', horizontal: 'left' }}
                sx={{
                    '& .MuiPopover-paper': {
                        mt: 0.5,
                        borderRadius: '16px',
                        border: `1px solid ${POPUP_BORDER}`,
                        boxShadow: '0 16px 40px rgba(15, 30, 40, 0.16)',
                    },
                }}
            >
                <CalendarBody selected={day} now={now} opts={opts} locale={locale} onPick={handleDate} />
            </Popover>

            <ListPopover
                anchorEl={hourAnchor}
                onClose={() => setHourAnchor(null)}
                items={hourItems}
                selectedValue={value.asap ? 'asap' : value.hour}
                onSelect={handleHour}
            />
            <ListPopover
                anchorEl={minuteAnchor}
                onClose={() => setMinuteAnchor(null)}
                items={minuteItems}
                selectedValue={value.minute}
                onSelect={handleMinute}
                minWidth={120}
            />
        </Box>
    );
}