import React, { useState } from 'react';
import { Box, ButtonBase, Typography } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';

const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1519501025264-65ba15a82390?w=600&q=80';
const INK = '#111827';

// One destination card. The photo is absolutely positioned inside a box with a
// fixed size, so it can never be stretched (the percentage-height <img> inside a
// flex item is what distorted the pictures on iOS Safari).
function DestinationCard({ dest, selected, onSelect }) {
    const [src, setSrc] = useState(dest.imageUrl || FALLBACK_IMAGE);

    return (
        <ButtonBase
            onClick={() => onSelect(dest)}
            aria-pressed={selected}
            aria-label={dest.name}
            sx={{
                position: 'relative',
                display: 'block',
                flex: '0 0 auto',
                width: { xs: 148, sm: 172 },
                height: { xs: 104, sm: 120 },
                borderRadius: '16px',
                overflow: 'hidden',
                textAlign: 'left',
                scrollSnapAlign: 'start',
                bgcolor: '#e5e7eb',
                boxShadow: selected ? `0 0 0 2.5px ${INK}` : '0 2px 8px rgba(0,0,0,0.12)',
                transform: 'translateZ(0)', // keeps rounded clipping correct on iOS
                transition: 'transform .15s ease, box-shadow .15s ease',
                '&:hover img': { transform: 'scale(1.06)' },
                '&:active': { transform: 'scale(0.97)' },
                '&.Mui-focusVisible': { boxShadow: `0 0 0 3px ${INK}` },
            }}
        >
            <Box
                component="img"
                src={src}
                alt=""
                loading="lazy"
                draggable={false}
                onError={() => src !== FALLBACK_IMAGE && setSrc(FALLBACK_IMAGE)}
                sx={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    objectPosition: 'center',
                    display: 'block',
                    transition: 'transform .35s ease',
                }}
            />
            <Box
                sx={{
                    position: 'absolute',
                    inset: 0,
                    background: 'linear-gradient(to top, rgba(0,0,0,0.78) 0%, rgba(0,0,0,0.25) 45%, rgba(0,0,0,0) 70%)',
                }}
            />
            {selected ? (
                <CheckCircleIcon sx={{ position: 'absolute', top: 8, right: 8, color: '#fff', fontSize: 22, filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.5))' }} />
            ) : null}
            <Box sx={{ position: 'absolute', left: 0, right: 0, bottom: 0, p: 1.25 }}>
                <Typography
                    component="div"
                    sx={{
                        color: '#fff',
                        fontWeight: 700,
                        fontSize: '0.9rem',
                        lineHeight: 1.2,
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                        textShadow: '0 1px 3px rgba(0,0,0,0.5)',
                    }}
                >
                    <span aria-hidden="true">{dest.iconEmoji || '📍'}</span> {dest.name}
                </Typography>
            </Box>
        </ButtonBase>
    );
}

export default function PopularDestinations({ title, destinations, selectedAddress, onSelect }) {
    if (!destinations || destinations.length === 0) return null;

    return (
        <Box sx={{ my: 3 }}>
            <Typography sx={{ fontWeight: 700, fontSize: '1rem', mb: 1.25 }}>⚡ {title}</Typography>
            <Box
                sx={{
                    display: 'flex',
                    gap: 1.5,
                    overflowX: 'auto',
                    py: 0.75,
                    scrollSnapType: 'x proximity',
                    WebkitOverflowScrolling: 'touch',
                    scrollbarWidth: 'none',
                    '&::-webkit-scrollbar': { display: 'none' },
                }}
            >
                {destinations.map((dest) => (
                    <DestinationCard
                        key={dest.id}
                        dest={dest}
                        selected={Boolean(selectedAddress) && selectedAddress === dest.address}
                        onSelect={onSelect}
                    />
                ))}
            </Box>
        </Box>
    );
}