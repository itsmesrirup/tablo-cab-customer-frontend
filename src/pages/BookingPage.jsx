import React, { useState, useEffect } from 'react';
import { Container, Paper, Typography, TextField, Button, Box, CircularProgress, ToggleButton, ToggleButtonGroup, Card, CardContent, Autocomplete, Stepper, Step, StepLabel, Divider } from '@mui/material';
import Grid from '@mui/material/Grid';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-hot-toast';
import PickupTimePicker from './PickupTimePicker';
import {
    createInitialPickup,
    formatPickupSummary,
    validatePickup,
    resolvePickupDate,
    pickupErrorMessage,
    toLocalWallClockIso,
    // toInstantIso,   // use this one instead if your backend field is an Instant / OffsetDateTime
} from '../utils/pickupTime';
import LocalTaxiIcon from '@mui/icons-material/LocalTaxi';
import LocationOnIcon from '@mui/icons-material/LocationOn';
import PersonIcon from '@mui/icons-material/Person';
import DirectionsCarIcon from '@mui/icons-material/DirectionsCar';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';

// Pickup time rules. minLeadMinutes: earliest bookable time = now + this (0 = any future slot).
const PICKUP_OPTS = { minLeadMinutes: 0, maxAdvanceDays: 365, minuteStep: 5 };

export default function BookingPage() {
    const { t, i18n } = useTranslation();
    const { companySlug } = useParams();
    const formatEuro = (amount) => new Intl.NumberFormat(i18n.language, { style: 'currency', currency: 'EUR' }).format(amount);
    const navigate = useNavigate();

    const [activeStep, setActiveStep] = useState(0); // 0: Route, 1: Vehicle, 2: Passenger Details
    const [company, setCompany] = useState(null);
    const [services, setServices] = useState([]);
    const [popularDestinations, setPopularDestinations] = useState([]);
    const [selectedService, setSelectedService] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Form States
    const [pickupAddress, setPickupAddress] = useState('');
    const [pickupCoords, setPickupCoords] = useState({ lat: 48.5734, lon: 7.7521 });
    const [pickupOptions, setPickupOptions] = useState([]);
    const [isFetchingPickup, setIsFetchingPickup] = useState(false);

    const [dropoffAddress, setDropoffAddress] = useState('');
    const [dropoffCoords, setDropoffCoords] = useState({ lat: 48.5846, lon: 7.7507 });
    const [dropoffOptions, setDropoffOptions] = useState([]);
    const [isFetchingDropoff, setIsFetchingDropoff] = useState(false);

    const [bookingType, setBookingType] = useState('asap');
    const [scheduledTime, setScheduledTime] = useState(null);
    const [customerDetails, setCustomerDetails] = useState({ name: '', email: '', phone: '', notes: '' });

    const [calculatedDistanceKm, setCalculatedDistanceKm] = useState(5.2);

    // Pickup date/time: { date, asap, hour, minute } (see pickupTime.js). Starts as "Aujourd'hui / Au plus tôt".
    const [pickup, setPickup] = useState(() => createInitialPickup(new Date(), PICKUP_OPTS));

    // Always checks against a FRESH clock, so a time that was fine when chosen but has since passed
    // (e.g. the page sat idle for an hour) is rejected.
    const checkPickupTime = () => {
        const result = validatePickup(pickup, new Date(), PICKUP_OPTS);
        if (!result.valid) {
            toast.error(pickupErrorMessage(t, result.code, PICKUP_OPTS));
            return false;
        }
        return true;
    };

    // 1. Fetch Company, Services, and Popular Destinations on Load
    useEffect(() => {
        const fetchData = async () => {
            try {
                const compRes = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/public/companies/by-slug/${companySlug}`);
                if (!compRes.ok) throw new Error("Company not found");
                const compData = await compRes.json();
                setCompany(compData);

                const [servRes, destRes] = await Promise.all([
                    fetch(`${import.meta.env.VITE_API_BASE_URL}/api/services/company/${compData.id}`),
                    fetch(`${import.meta.env.VITE_API_BASE_URL}/api/public/companies/${compData.id}/destinations`)
                ]);

                const servData = await servRes.json();
                setServices(servData);
                if (servData.length > 0) setSelectedService(servData[0]);

                if (destRes.ok) setPopularDestinations(await destRes.json());

            } catch (err) {
                toast.error(t('failedToLoad'));
            } finally {
                setIsLoading(false);
            }
        };
        fetchData();
    }, [companySlug, t]);

    // 2. Google Maps Autocomplete Proxy (Pickup)
    useEffect(() => {
        const query = pickupAddress ? pickupAddress.trim() : '';
        if (query.length < 3 || !/[a-zA-ZÀ-ÿ]/.test(query)) { setPickupOptions([]); return; }
        const timer = setTimeout(async () => {
            setIsFetchingPickup(true);
            try {
                const res = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/maps/autocomplete?query=${encodeURIComponent(query)}`);
                const data = await res.json();
                if (data?.suggestions) {
                    setPickupOptions(data.suggestions.map(s => ({ label: s.placePrediction.text.text, placeId: s.placePrediction.placeId })));
                }
            } catch (e) { setPickupOptions([]); } finally { setIsFetchingPickup(false); }
        }, 350);
        return () => clearTimeout(timer);
    }, [pickupAddress]);

    // 3. Google Maps Autocomplete Proxy (Dropoff)
    useEffect(() => {
        const query = dropoffAddress ? dropoffAddress.trim() : '';
        if (query.length < 3 || !/[a-zA-ZÀ-ÿ]/.test(query)) { setDropoffOptions([]); return; }
        const timer = setTimeout(async () => {
            setIsFetchingDropoff(true);
            try {
                const res = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/maps/autocomplete?query=${encodeURIComponent(query)}`);
                const data = await res.json();
                if (data?.suggestions) {
                    setDropoffOptions(data.suggestions.map(s => ({ label: s.placePrediction.text.text, placeId: s.placePrediction.placeId })));
                }
            } catch (e) { setDropoffOptions([]); } finally { setIsFetchingDropoff(false); }
        }, 350);
        return () => clearTimeout(timer);
    }, [dropoffAddress]);

    const handleSelectPlace = async (placeId, setCoords) => {
        try {
            const res = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/maps/details?placeId=${placeId}`);
            const data = await res.json();
            if (data?.location) {
                setCoords({ lat: data.location.latitude, lon: data.location.longitude });
            }
        } catch (e) { console.error(e); }
    };

    const calculateFare = (service) => {
        if (!service) return 0;
        return service.baseFare + (calculatedDistanceKm * service.pricePerKm);
    };

    const handleBookRide = async (e) => {
        e.preventDefault();
        const phoneRegex = /^[0-9+\s()-]{8,20}$/;
        if (!phoneRegex.test(customerDetails.phone)) {
            return toast.error(t('bookingPage.invalidPhone', 'Veuillez saisir un numéro de téléphone valide.'));
        }

        // Re-check the ride time right now; if it has gone stale, send the customer back to the first step.
        if (!checkPickupTime()) {
            setActiveStep(0);
            return;
        }

        setIsSubmitting(true);
        try {
            // null = "Au plus tôt". Otherwise the same format your backend already receives
            // (the customer's local time written with a trailing Z).
            const pickupDate = resolvePickupDate(pickup);
            const finalScheduledTime = pickupDate ? toLocalWallClockIso(pickupDate) : null;

            const payload = {
                companyId: company.id,
                vehicleServiceId: selectedService.id,
                customerName: customerDetails.name,
                customerEmail: customerDetails.email,
                customerPhone: customerDetails.phone,
                pickupAddress: pickupAddress,
                pickupLat: pickupCoords.lat,
                pickupLon: pickupCoords.lon,
                dropoffAddress: dropoffAddress,
                dropoffLat: dropoffCoords.lat,
                dropoffLon: dropoffCoords.lon,
                estimatedDistanceKm: calculatedDistanceKm,
                scheduledPickupTime: finalScheduledTime
            };

            const res = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/rides`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (!res.ok) throw new Error(`Booking request failed (HTTP ${res.status})`);
            const booking = await res.json();

            toast.success(t('rideBookedSuccess'));
            navigate(`/track-ride/${booking.id}`);
        } catch (err) {
            console.error(err);
            toast.error(t('bookingPage.bookFailed', 'La réservation a échoué. Veuillez réessayer.'));
        } finally {
            setIsSubmitting(false);
        }
    };

    if (isLoading) return <Box sx={{ display: 'flex', justifyContent: 'center', mt: 10 }}><CircularProgress /></Box>;

    const steps = [t('stepRoute'), t('stepVehicle'), t('stepDetails')];

    return (
        <Container maxWidth="sm" sx={{ mt: 4, mb: 10 }}>
            <Paper elevation={4} sx={{ p: { xs: 3, md: 5 }, borderRadius: 4 }}>
                
                {/* Header & Stepper */}
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 3 }}>
                    <LocalTaxiIcon color="primary" fontSize="large" />
                    <Typography variant="h5" fontWeight="bold">{company?.name || t('bookATaxi')}</Typography>
                </Box>

                <Stepper activeStep={activeStep} alternativeLabel sx={{ mb: 4 }}>
                    {steps.map((label) => (
                        <Step key={label}><StepLabel>{label}</StepLabel></Step>
                    ))}
                </Stepper>

                {/* --- STEP 0: ROUTE & TIME --- */}
                {activeStep === 0 && (
                    <Box>
                        <Typography variant="h6" gutterBottom>{t('route')}</Typography>
                        
                        {/* Pickup */}
                        <Autocomplete
                            freeSolo
                            options={pickupOptions}
                            getOptionLabel={(option) => typeof option === 'string' ? option : option.label}
                            value={pickupAddress}
                            onChange={(event, newValue) => {
                                if (typeof newValue === 'object' && newValue !== null) {
                                    setPickupAddress(newValue.label);
                                    handleSelectPlace(newValue.placeId, setPickupCoords);
                                } else {
                                    setPickupAddress(newValue || '');
                                }
                            }}
                            onInputChange={(event, newInputValue, reason) => {
                                if (reason === 'input') {
                                    setPickupAddress(newInputValue);
                                }
                            }}
                            loading={isFetchingPickup}
                            loadingText={t('bookingPage.loading', 'Chargement…')}
                            renderInput={(params) => (
                                <TextField 
                                    {...params}
                                    label={t('pickupAddress')} 
                                    required 
                                    fullWidth 
                                    margin="normal"
                                    InputProps={{
                                        ...params.InputProps,
                                        endAdornment: (
                                            <React.Fragment>
                                                {isFetchingPickup ? <CircularProgress color="inherit" size={20} /> : null}
                                                {params.InputProps?.endAdornment}
                                            </React.Fragment>
                                        ),
                                    }}
                                />
                            )}
                        />

                        {/* Dropoff */}
                        <Autocomplete
                            freeSolo
                            options={dropoffOptions}
                            getOptionLabel={(option) => typeof option === 'string' ? option : option.label}
                            value={dropoffAddress}
                            onChange={(event, newValue) => {
                                if (typeof newValue === 'object' && newValue !== null) {
                                    setDropoffAddress(newValue.label);
                                    handleSelectPlace(newValue.placeId, setDropoffCoords);
                                } else {
                                    setDropoffAddress(newValue || '');
                                }
                            }}
                            onInputChange={(event, newInputValue, reason) => {
                                if (reason === 'input') {
                                    setDropoffAddress(newInputValue);
                                }
                            }}
                            loading={isFetchingDropoff}
                            loadingText={t('bookingPage.loading', 'Chargement…')}
                            renderInput={(params) => (
                                <TextField 
                                    {...params}
                                    label={t('dropoffAddress')} 
                                    required 
                                    fullWidth 
                                    margin="normal"
                                    InputProps={{
                                        ...params.InputProps,
                                        endAdornment: (
                                            <React.Fragment>
                                                {isFetchingDropoff ? <CircularProgress color="inherit" size={20} /> : null}
                                                {params.InputProps?.endAdornment}
                                            </React.Fragment>
                                        ),
                                    }}
                                />
                            )}
                        />

                        {/* Thumbnail Carousel for Popular Destinations */}
                        {popularDestinations.length > 0 && (
                            <Box sx={{ my: 3 }}>
                                <Typography variant="caption" color="text.secondary" fontWeight="bold">⚡ {t('popularDestinations')}</Typography>
                                <Box sx={{ display: 'flex', gap: 1.5, overflowX: 'auto', pb: 1, pt: 0.5, '&::-webkit-scrollbar': { height: '4px' } }}>
                                    {popularDestinations.map(dest => (
                                        <Box 
                                            key={dest.id}
                                            onClick={() => {
                                                setDropoffAddress(dest.address);
                                                setDropoffCoords({ lat: dest.lat, lon: dest.lon });
                                                toast.success(t('bookingPage.destinationSelected', 'Destination : {{name}}', { name: dest.name }));
                                            }}
                                            sx={{ minWidth: '110px', height: '90px', borderRadius: 2, overflow: 'hidden', position: 'relative', cursor: 'pointer', flexShrink: 0, boxShadow: 1 }}
                                        >
                                            <Box component="img" src={dest.imageUrl || "https://images.unsplash.com/photo-1519501025264-65ba15a82390?w=400&q=80"} alt={dest.name} sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                            <Box sx={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.8), transparent)', display: 'flex', alignItems: 'flex-end', p: 1 }}>
                                                <Typography variant="caption" sx={{ color: 'white', fontWeight: 'bold', lineHeight: 1.1 }}>{dest.iconEmoji || '📍'} {dest.name}</Typography>
                                            </Box>
                                        </Box>
                                    ))}
                                </Box>
                            </Box>
                        )}

                        <Typography variant="h6" sx={{ mt: 3, mb: 1.5 }}>{t('pickupTime')}</Typography>

                        <PickupTimePicker
                            value={pickup}
                            onChange={setPickup}
                            minLeadMinutes={PICKUP_OPTS.minLeadMinutes}
                            maxAdvanceDays={PICKUP_OPTS.maxAdvanceDays}
                            minuteStep={PICKUP_OPTS.minuteStep}
                        />

                        {/* Step 0 Button */}
                        <Button 
                            variant="contained" size="large" fullWidth 
                            disabled={!pickupAddress || !dropoffAddress}
                            onClick={() => { if (checkPickupTime()) setActiveStep(1); }}
                            endIcon={<ArrowForwardIcon />}
                            sx={{ mt: 3, py: 1.5, fontWeight: 'bold' }}
                        >
                            {t('nextVehicle')}
                        </Button>
                    </Box>
                )}

                {/* --- STEP 1: VEHICLE SELECTION --- */}
                {activeStep === 1 && (
                    <Box>
                        <Typography variant="h6" gutterBottom>{t('selectVehicle')}</Typography>
                        <Grid container spacing={2} sx={{ mb: 4 }}>
                            {services.map(service => {
                                const isSelected = selectedService?.id === service.id;
                                const fare = calculateFare(service);
                                return (
                                    <Grid item xs={12} key={service.id}>
                                        <Card 
                                            variant="outlined" onClick={() => setSelectedService(service)}
                                            sx={{ cursor: 'pointer', p: 2.5, borderColor: isSelected ? 'primary.main' : 'divider', borderWidth: isSelected ? 2 : 1, bgcolor: isSelected ? 'action.selected' : 'background.paper', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                                        >
                                            <Box>
                                                <Typography variant="subtitle1" fontWeight="bold"><DirectionsCarIcon sx={{ verticalAlign: 'middle', mr: 1 }} />{service.name}</Typography>
                                                <Typography variant="body2" color="text.secondary">{service.description}</Typography>
                                            </Box>
                                            {company?.showPricing && (
                                                <Typography variant="h5" color="primary.main" fontWeight="bold">{formatEuro(fare)}</Typography>
                                            )}
                                        </Card>
                                    </Grid>
                                );
                            })}
                        </Grid>

                        {/* Step 1 Buttons */}
                        <Box sx={{ display: 'flex', gap: 2 }}>
                            <Button variant="outlined" size="large" fullWidth onClick={() => setActiveStep(0)} startIcon={<ArrowBackIcon />} sx={{ py: 1.5 }}>{t('back')}</Button>
                            <Button variant="contained" size="large" fullWidth disabled={!selectedService} onClick={() => setActiveStep(2)} endIcon={<ArrowForwardIcon />} sx={{ py: 1.5, fontWeight: 'bold' }}>{t('nextDetails')}</Button>
                        </Box>
                    </Box>
                )}

                {/* --- STEP 2: PASSENGER DETAILS & SUBMIT --- */}
                {activeStep === 2 && (
                    <Box component="form" onSubmit={handleBookRide}>
                        <Typography variant="h6" gutterBottom>{t('passengerDetails')}</Typography>
                        <TextField label={t('fullName')} name="name" value={customerDetails.name} onChange={(e) => setCustomerDetails({...customerDetails, name: e.target.value})} required fullWidth margin="normal" />
                        <TextField label={t('email')} name="email" type="email" value={customerDetails.email} onChange={(e) => setCustomerDetails({...customerDetails, email: e.target.value})} required fullWidth margin="normal" />
                        <TextField label={t('phoneNumber')} name="phone" type="tel" value={customerDetails.phone} onChange={(e) => setCustomerDetails({...customerDetails, phone: e.target.value})} required fullWidth margin="normal" placeholder="06 12 34 56 78" />

                        <Box sx={{ my: 3, p: 2, bgcolor: '#fafafa', borderRadius: 2 }}>
                            <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>{t('bookingSummary.title', 'Récapitulatif')}</Typography>
                            {[
                                [t('bookingSummary.vehicle', 'Véhicule'), selectedService?.name],
                                [t('bookingSummary.pickup', 'Départ'), pickupAddress],
                                [t('bookingSummary.dropoff', 'Arrivée'), dropoffAddress],
                                [t('bookingSummary.dateTime', 'Date et heure'), formatPickupSummary(pickup, i18n.language, t)],
                                [t('bookingSummary.passenger', 'Passager'), [customerDetails.name, customerDetails.phone].filter(Boolean).join(' · ')],
                            ].map(([label, value]) => (
                                <Box key={label} sx={{ display: 'grid', gridTemplateColumns: '110px minmax(0, 1fr)', columnGap: 1.5, py: 0.5 }}>
                                    <Typography variant="body2" color="text.secondary">{label}</Typography>
                                    <Typography variant="body2" fontWeight={500} sx={{ overflowWrap: 'anywhere' }}>{value || '—'}</Typography>
                                </Box>
                            ))}
                            {company?.showPricing && (
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', mt: 1.5, pt: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
                                    <Typography variant="subtitle1" fontWeight="bold">{t('bookingSummary.total', 'Total')}</Typography>
                                    <Typography variant="h6" color="primary.main" fontWeight="bold">{formatEuro(calculateFare(selectedService))}</Typography>
                                </Box>
                            )}
                        </Box>

                        {/* Step 2 Buttons */}
                        <Box sx={{ display: 'flex', gap: 2 }}>
                            <Button variant="outlined" size="large" fullWidth onClick={() => setActiveStep(1)} startIcon={<ArrowBackIcon />} sx={{ py: 1.5 }}>{t('back')}</Button>
                            <Button type="submit" variant="contained" color="success" size="large" fullWidth disabled={isSubmitting} sx={{ py: 1.5, fontWeight: 'bold' }}>
                                {isSubmitting ? <CircularProgress size={24} color="inherit" /> : t('bookRide')}
                            </Button>
                        </Box>
                    </Box>
                )}

            </Paper>
        </Container>
    );
}