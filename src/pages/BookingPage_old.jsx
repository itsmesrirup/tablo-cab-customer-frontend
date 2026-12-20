import React, { useState, useEffect } from 'react';
import { Container, Paper, Typography, TextField, Button, Box, CircularProgress, ToggleButton, ToggleButtonGroup, Card, CardContent, Autocomplete, Stepper, Step, StepLabel, Divider, FormControl, InputLabel, Select, MenuItem } from '@mui/material';
import Grid from '@mui/material/Grid';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-hot-toast';
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import LocalTaxiIcon from '@mui/icons-material/LocalTaxi';
import LocationOnIcon from '@mui/icons-material/LocationOn';
import PersonIcon from '@mui/icons-material/Person';
import DirectionsCarIcon from '@mui/icons-material/DirectionsCar';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';

export default function BookingPage() {
    const { t } = useTranslation();
    const { companySlug } = useParams();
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

    const [scheduleDateOption, setScheduleDateOption] = useState('today'); // 'today', 'tomorrow', 'custom'
    const [selectedDate, setSelectedDate] = useState(new Date());
    const [isAsap, setIsAsap] = useState(true); // Default to ASAP if today
    const [scheduleHour, setScheduleHour] = useState(new Date().getHours());
    const [scheduleMinute, setScheduleMinute] = useState(0);
    const isToday = selectedDate && new Date(selectedDate).toDateString() === new Date().toDateString();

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
            return toast.error("Please enter a valid phone number.");
        }

        setIsSubmitting(true);
        try {
            let finalScheduledTime = null;
            // If it's NOT today, OR if it's today but they clicked "Choisir une heure"
            if (!isToday || !isAsap) {
                const targetDate = selectedDate ? new Date(selectedDate) : new Date();
                targetDate.setHours(scheduleHour, scheduleMinute, 0, 0);
                
                const offsetMs = targetDate.getTimezoneOffset() * 60 * 1000;
                finalScheduledTime = new Date(targetDate.getTime() - offsetMs).toISOString();
            }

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

            if (!res.ok) throw new Error("Failed to book ride.");
            const booking = await res.json();

            toast.success(t('rideBookedSuccess'));
            navigate(`/track-ride/${booking.id}`);
        } catch (err) {
            toast.error(err.message);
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
                                                toast.success(`Destination: ${dest.name}`);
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

                        <Typography variant="h6" sx={{ mt: 3, mb: 1 }}>{t('pickupTime')}</Typography>

                        <Grid container spacing={2} alignItems="center">
                            
                            {/* 1. Date Selector (Aujourd'hui / Future Dates) */}
                            <Grid item xs={12} sm={isToday && isAsap ? 12 : 6} sx={{ '& .react-datepicker-wrapper': { width: '100%' } }}>
                                <DatePicker
                                    selected={selectedDate}
                                    onChange={(date) => {
                                        setSelectedDate(date);
                                        // If they switch to a future date, automatically force scheduled mode
                                        const pickingToday = new Date(date).toDateString() === new Date().toDateString();
                                        if (!pickingToday) {
                                            setIsAsap(false);
                                        }
                                    }}
                                    dateFormat="dd/MM/yyyy"
                                    minDate={new Date()}
                                    customInput={
                                        <TextField 
                                            fullWidth 
                                            size="medium"
                                            label="Date" 
                                            value={isToday ? "Aujourd'hui" : undefined}
                                            InputLabelProps={{ shrink: true }}
                                            inputProps={{ readOnly: true }}
                                            sx={{ bgcolor: 'white', '& input': { cursor: 'pointer', fontWeight: 'bold' } }}
                                        />
                                    }
                                />
                            </Grid>

                            {/* 2. Time Selector / "Au plus tôt" (Only shows if Today is selected) */}
                            {isToday && (
                                <Grid item xs={12} sm={6}>
                                    <Button
                                        variant={isAsap ? "contained" : "outlined"}
                                        fullWidth
                                        onClick={() => setIsAsap(!isAsap)}
                                        sx={{ height: '56px', fontWeight: 'bold', textTransform: 'none', fontSize: '1rem' }}
                                    >
                                        {isAsap ? "⚡ Au plus tôt (ASAP)" : "🕒 Choisir une heure"}
                                    </Button>
                                </Grid>
                            )}

                            {/* 3. Hour & Minute Dropdowns (Shows if Tomorrow+ OR if Today + "Choisir une heure") */}
                            {(!isToday || !isAsap) && (
                                <>
                                    <Grid item xs={6}>
                                        <FormControl fullWidth size="medium" sx={{ bgcolor: 'white' }}>
                                            <InputLabel>Heure</InputLabel>
                                            <Select
                                                value={scheduleHour}
                                                label="Heure"
                                                onChange={(e) => setScheduleHour(Number(e.target.value))}
                                            >
                                                {Array.from({ length: 24 }, (_, i) => {
                                                    if (isToday && i < new Date().getHours()) return null;
                                                    return <MenuItem key={i} value={i}>{String(i).padStart(2, '0')} h</MenuItem>;
                                                })}
                                            </Select>
                                        </FormControl>
                                    </Grid>

                                    <Grid item xs={6}>
                                        <FormControl fullWidth size="medium" sx={{ bgcolor: 'white' }}>
                                            <InputLabel>Minute</InputLabel>
                                            <Select
                                                value={scheduleMinute}
                                                label="Minute"
                                                onChange={(e) => setScheduleMinute(Number(e.target.value))}
                                            >
                                                {[0, 15, 30, 45].map(min => {
                                                    const now = new Date();
                                                    if (isToday && scheduleHour === now.getHours() && min <= now.getMinutes()) {
                                                        return null;
                                                    }
                                                    return <MenuItem key={min} value={min}>{String(min).padStart(2, '0')} min</MenuItem>;
                                                })}
                                            </Select>
                                        </FormControl>
                                    </Grid>
                                </>
                            )}
                        </Grid>

                        {/* Step 0 Button */}
                        <Button 
                            variant="contained" size="large" fullWidth 
                            disabled={!pickupAddress || !dropoffAddress}
                            onClick={() => setActiveStep(1)}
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
                                                <Typography variant="h5" color="primary.main" fontWeight="bold">€{fare.toFixed(2)}</Typography>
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
                            <Typography variant="subtitle2" fontWeight="bold">Summary</Typography>
                            <Typography variant="body2"><strong>Vehicle:</strong> {selectedService?.name}</Typography>
                            <Typography variant="body2"><strong>Pickup:</strong> {pickupAddress}</Typography>
                            <Typography variant="body2"><strong>Dropoff:</strong> {dropoffAddress}</Typography>
                            {company?.showPricing && (
                                <Typography variant="h6" color="primary.main" sx={{ mt: 1 }}>Total: €{calculateFare(selectedService).toFixed(2)}</Typography>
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