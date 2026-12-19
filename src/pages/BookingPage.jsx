import React, { useState, useEffect, useRef } from 'react';
import { Container, Paper, Typography, TextField, Button, Box, CircularProgress, ToggleButton, ToggleButtonGroup, Card, Autocomplete, Grid, Chip } from '@mui/material';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-hot-toast';
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import LocalTaxiIcon from '@mui/icons-material/LocalTaxi';
import LocationOnIcon from '@mui/icons-material/LocationOn';

export default function BookingPage() {
    const { t } = useTranslation(); // ✅ HOOKED UP TRANSLATIONS
    const { companySlug } = useParams();
    const navigate = useNavigate();

    const [company, setCompany] = useState(null);
    const [services, setServices] = useState([]);
    const [selectedService, setSelectedService] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Form State
    const [customerDetails, setCustomerDetails] = useState({ name: '', email: '', phone: '' });
    const [pickupAddress, setPickupAddress] = useState('');
    const [pickupCoords, setPickupCoords] = useState({ lat: 48.5734, lon: 7.7521 });
    const [dropoffAddress, setDropoffAddress] = useState('');
    const [dropoffCoords, setDropoffCoords] = useState({ lat: 48.5846, lon: 7.7507 });
    
    // Address Autocomplete Options
    const [pickupOptions, setPickupOptions] = useState([]);
    const [dropoffOptions, setDropoffOptions] = useState([]);
    const [isFetchingPickup, setIsFetchingPickup] = useState(false);
    const [isFetchingDropoff, setIsFetchingDropoff] = useState(false);

    const [bookingType, setBookingType] = useState('asap');
    const [scheduledTime, setScheduledTime] = useState(null);

    const estimatedDistanceKm = 5.2; // Mock distance for MVP calculation

    const [calculatedDistance, setCalculatedDistance] = useState(5.2);
    const [popularDestinations, setPopularDestinations] = useState([]);

    const pickupInputRef = useRef(null);
    const dropoffInputRef = useRef(null);

    useEffect(() => {
        const fetchFleetData = async () => {
            try {
                const compRes = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/public/companies/by-slug/${companySlug}`);
                if (!compRes.ok) throw new Error("Company not found");
                const compData = await compRes.json();
                setCompany(compData);

                const servRes = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/services/company/${compData.id}`);
                const servData = await servRes.json();
                setServices(servData);
                if (servData.length > 0) setSelectedService(servData[0]);

            } catch (err) {
                toast.error(t('failedToLoad'));
            } finally {
                setIsLoading(false);
            }
        };
        fetchFleetData();
    }, [companySlug, t]);

    // --- PICKUP AUTOCOMPLETE & GEOCODING ---
    useEffect(() => {
        const query = pickupAddress ? pickupAddress.trim() : '';
        if (query.length < 3 || !/[a-zA-ZÀ-ÿ]/.test(query)) {
            setPickupOptions([]);
            return;
        }

        const timeout = setTimeout(async () => {
            setIsFetchingPickup(true);
            try {
                const res = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/maps/autocomplete?query=${encodeURIComponent(query)}`);
                const data = await res.json();
                console.log("Frontend parsed autocomplete data:", data);
                if (data?.suggestions) {
                    setPickupOptions(data.suggestions.map(s => ({
                        label: s.placePrediction.text.text,
                        placeId: s.placePrediction.placeId
                    })));
                } else {
                    setPickupOptions([]);
                }
            } catch (e) {
                setPickupOptions([]);
            } finally {
                setIsFetchingPickup(false);
            }
        }, 350);

        return () => clearTimeout(timeout);
    }, [pickupAddress]);

    const handleSelectPickup = async (selectedOption) => {
        if (!selectedOption || !selectedOption.placeId) return;
        setPickupAddress(selectedOption.label);
        
        try {
            const res = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/maps/details?placeId=${selectedOption.placeId}`);
            const data = await res.json();
            if (data?.location) {
                setPickupCoords({ lat: data.location.latitude, lon: data.location.longitude });
            }
        } catch (e) {
            console.error("Failed to fetch pickup coordinates", e);
        }
    };

    // --- DROPOFF AUTOCOMPLETE & GEOCODING ---
    useEffect(() => {
        const query = dropoffAddress ? dropoffAddress.trim() : '';
        if (query.length < 3 || !/[a-zA-ZÀ-ÿ]/.test(query)) {
            setDropoffOptions([]);
            return;
        }

        const timeout = setTimeout(async () => {
            setIsFetchingDropoff(true);
            try {
                const res = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/maps/autocomplete?query=${encodeURIComponent(query)}`);
                const data = await res.json();
                if (data?.suggestions) {
                    setDropoffOptions(data.suggestions.map(s => ({
                        label: s.placePrediction.text.text,
                        placeId: s.placePrediction.placeId
                    })));
                } else {
                    setDropoffOptions([]);
                }
            } catch (e) {
                setDropoffOptions([]);
            } finally {
                setIsFetchingDropoff(false);
            }
        }, 350);

        return () => clearTimeout(timeout);
    }, [dropoffAddress]);

    const handleSelectDropoff = async (selectedOption) => {
        if (!selectedOption || !selectedOption.placeId) return;
        setDropoffAddress(selectedOption.label);
        
        try {
            const res = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/maps/details?placeId=${selectedOption.placeId}`);
            const data = await res.json();
            if (data?.location) {
                setDropoffCoords({ lat: data.location.latitude, lon: data.location.longitude });
            }
        } catch (e) {
            console.error("Failed to fetch dropoff coordinates", e);
        }
    };

    // Fetch real driving distance whenever pickup or dropoff coordinates change
    useEffect(() => {
        const fetchDistance = async () => {
            if (!pickupCoords || !dropoffCoords) return;
            try {
                // Free public OSRM routing endpoint
                const url = `https://router.project-osrm.org/route/v1/driving/${pickupCoords.lon},${pickupCoords.lat};${dropoffCoords.lon},${dropoffCoords.lat}?overview=false`;
                const res = await fetch(url);
                const data = await res.json();
                if (data.routes && data.routes.length > 0) {
                    const distanceMeters = data.routes[0].distance; // distance in meters
                    const distanceKm = distanceMeters / 1000;
                    setCalculatedDistance(Math.round(distanceMeters / 1000));
                }
            } catch (e) {
                console.error("Routing calculation failed, using fallback", e);
            }
        };
        fetchDistance();
    }, [pickupCoords, dropoffCoords]);

    useEffect(() => {
        if (company && company.id) {
            fetch(`${import.meta.env.VITE_API_BASE_URL}/api/public/companies/${company.id}/destinations`)
                .then(res => res.json())
                .then(data => setPopularDestinations(data))
                .catch(console.error);
        }
    }, [company]);

    const handleInputChange = (e) => {
        setCustomerDetails({ ...customerDetails, [e.target.name]: e.target.value });
    };

    const calculateFare = (service) => {
        if (!service) return 0;
        return service.baseFare + (calculatedDistance * service.pricePerKm);
    };

    const getMinAllowedDate = () => new Date(new Date().getTime() + 15 * 60000);

    const handleBookRide = async (e) => {
        e.preventDefault();
        if (!pickupAddress || !dropoffAddress) return toast.error(t('fillAddresses'));
        if (!selectedService) return toast.error(t('selectVehicleError'));
        if (bookingType === 'scheduled' && !scheduledTime) return toast.error(t('pickupTimeRequired'));

        // Phone number validation check
        const phoneRegex = /^[0-9+\s()-]{8,20}$/;
        if (!phoneRegex.test(customerDetails.phone)) {
            return toast.error("Please enter a valid phone number.");
        }

        setIsSubmitting(true);
        try {
            let finalScheduledTime = null;
            if (bookingType === 'scheduled' && scheduledTime) {
                const offsetMs = scheduledTime.getTimezoneOffset() * 60 * 1000;
                finalScheduledTime = new Date(scheduledTime.getTime() - offsetMs).toISOString();
            }

            const payload = {
                companyId: company.id,
                vehicleServiceId: selectedService.id,
                customerName: customerDetails.name,
                customerEmail: customerDetails.email,
                customerPhone: customerDetails.phone,
                pickupAddress: typeof pickupAddress === 'string' ? pickupAddress : pickupAddress.label,
                pickupLat: pickupCoords.lat,
                pickupLon: pickupCoords.lon,
                dropoffAddress: typeof dropoffAddress === 'string' ? dropoffAddress : dropoffAddress.label,
                dropoffLat: dropoffCoords.lat,
                dropoffLon: dropoffCoords.lon,
                estimatedDistanceKm: calculatedDistance,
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

    return (
        <Container maxWidth="sm" sx={{ mt: 4, mb: 10 }}>
            <Paper elevation={4} sx={{ p: { xs: 3, md: 4 }, borderRadius: 3 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 3 }}>
                    <LocalTaxiIcon color="primary" fontSize="large" />
                    <Typography variant="h4" fontWeight="bold">{t('bookATaxi')}</Typography>
                </Box>

                <Box component="form" onSubmit={handleBookRide}>
                    <Typography variant="h6" gutterBottom>{t('passengerDetails')}</Typography>
                    <TextField label={t('fullName')} name="name" value={customerDetails.name} onChange={handleInputChange} required fullWidth margin="normal" />
                    <TextField label={t('email')} name="email" type="email" value={customerDetails.email} onChange={handleInputChange} required fullWidth margin="normal" />
                    <TextField 
                        label={t('phoneNumber')} name="phone" type="tel" value={customerDetails.phone} onChange={handleInputChange} 
                        required fullWidth margin="normal" placeholder="06 12 34 56 78" 
                    />

                    <Typography variant="h6" sx={{ mt: 3, mb: 1 }}>{t('route')}</Typography>
                    
                    {/* Pickup Autocomplete */}
                    <Autocomplete
                        options={pickupOptions}
                        getOptionLabel={(option) => typeof option === 'string' ? option : option.label}
                        value={pickupAddress}
                        onChange={(event, newValue) => {
                            if (typeof newValue === 'object' && newValue !== null) {
                                handleSelectPickup(newValue);
                            } else {
                                setPickupAddress(newValue || '');
                            }
                        }}
                        onInputChange={(event, newInputValue, reason) => {
                            if (reason === 'input') setPickupAddress(newInputValue);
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

                    {/* Dropoff Autocomplete */}
                    <Autocomplete
                        options={dropoffOptions}
                        getOptionLabel={(option) => typeof option === 'string' ? option : option.label}
                        value={dropoffAddress}
                        onChange={(event, newValue) => {
                            if (typeof newValue === 'object' && newValue !== null) {
                                handleSelectDropoff(newValue);
                            } else {
                                setDropoffAddress(newValue || '');
                            }
                        }}
                        onInputChange={(event, newInputValue, reason) => {
                            if (reason === 'input') setDropoffAddress(newInputValue);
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

                    {/* SCROLLABLE THUMBNAIL DESTINATIONS CAROUSEL */}
                    {popularDestinations.length > 0 && (
                        <Box sx={{ mb: 3 }}>
                            <Typography variant="subtitle2" gutterBottom color="text.secondary" fontWeight="bold">
                                ⚡ {t('popularDestinations')}
                            </Typography>
                            
                            <Box sx={{ 
                                display: 'flex', 
                                gap: 2, 
                                overflowX: 'auto', 
                                pb: 1.5, 
                                pt: 0.5,
                                '&::-webkit-scrollbar': { height: '6px' },
                                '&::-webkit-scrollbar-thumb': { backgroundColor: 'rgba(0,0,0,0.1)', borderRadius: '3px' } 
                            }}>
                                {popularDestinations.map((dest) => {
                                    const isSelected = dropoffAddress === dest.address;
                                    return (
                                        <Box 
                                            key={dest.id}
                                            onClick={() => {
                                                setDropoffAddress(dest.address);
                                                setDropoffCoords({ lat: dest.lat, lon: dest.lon });
                                                toast.success(`Destination: ${dest.name}`);
                                            }}
                                            sx={{ 
                                                minWidth: '130px',
                                                maxWidth: '130px',
                                                height: '110px',
                                                borderRadius: 3,
                                                overflow: 'hidden',
                                                position: 'relative',
                                                cursor: 'pointer',
                                                flexShrink: 0,
                                                boxShadow: isSelected ? '0 0 0 3px #1976d2' : '0 4px 12px rgba(0,0,0,0.08)',
                                                transition: 'all 0.2s ease-in-out',
                                                '&:hover': { transform: 'translateY(-3px)', boxShadow: '0 6px 16px rgba(0,0,0,0.15)' }
                                            }}
                                        >
                                            {/* Background Image with Fallback */}
                                            <Box 
                                                component="img" 
                                                src={dest.imageUrl || "https://images.unsplash.com/photo-1519501025264-65ba15a82390?w=400&q=80"} 
                                                alt={dest.name} 
                                                sx={{ width: '100%', height: '100%', objectFit: 'cover' }} 
                                            />
                                            
                                            {/* Dark Gradient Overlay for Text Readability */}
                                            <Box sx={{ 
                                                position: 'absolute', inset: 0, 
                                                background: 'linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.2) 60%, transparent 100%)',
                                                display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', p: 1.5
                                            }}>
                                                <Typography variant="caption" sx={{ color: 'white', fontWeight: 'bold', lineHeight: 1.2, display: '-webkit-box', overflow: 'hidden', WebkitBoxOrient: 'vertical', WebkitLineClamp: 2 }}>
                                                    {dest.iconEmoji || '📍'} {dest.name}
                                                </Typography>
                                            </Box>
                                        </Box>
                                    );
                                })}
                            </Box>
                        </Box>
                    )}

                    <Typography variant="h6" sx={{ mt: 3, mb: 2 }}>{t('selectVehicle')}</Typography>
                    <Grid container spacing={2}>
                        {services.map(service => {
                            const isSelected = selectedService?.id === service.id;
                            const fare = calculateFare(service);
                            return (
                                <Grid item="true" xs={12} sm={6} key={service.id}>
                                    <Card 
                                        variant="outlined" onClick={() => setSelectedService(service)}
                                        sx={{ cursor: 'pointer', p: 2, borderColor: isSelected ? 'primary.main' : 'divider', borderWidth: isSelected ? 2 : 1, bgcolor: isSelected ? 'action.selected' : 'background.paper' }}
                                    >
                                        <Typography variant="subtitle1" fontWeight="bold">{service.name}</Typography>
                                        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{service.description}</Typography>
                                        {company.showPricing && (
                                            <Typography variant="h6" color="primary.main">€{fare.toFixed(2)}</Typography>
                                        )}
                                    </Card>
                                </Grid>
                            );
                        })}
                    </Grid>

                    <Typography variant="h6" sx={{ mt: 3, mb: 1 }}>{t('pickupTime')}</Typography>
                    <ToggleButtonGroup
                        value={bookingType}
                        exclusive
                        onChange={(e, val) => { 
                            if (val) {
                                setBookingType(val);
                                if (val === 'scheduled' && !scheduledTime) {
                                    setScheduledTime(new Date(new Date().getTime() + 15 * 60000)); // ✅ Initialize immediately!
                                }
                            } 
                        }}
                        fullWidth
                        sx={{ mb: 2 }}
                    >
                        <ToggleButton value="asap">{t('asap')}</ToggleButton>
                        <ToggleButton value="scheduled">{t('scheduled')}</ToggleButton>
                    </ToggleButtonGroup>

                    {bookingType === 'scheduled' && (
                        <Box sx={{ mb: 3, '& .react-datepicker-wrapper': { width: '100%' } }}>
                            <DatePicker
                                selected={scheduledTime}
                                onChange={(date) => setScheduledTime(date)}
                                showTimeSelect
                                timeFormat="HH:mm"
                                timeIntervals={15}
                                dateFormat="MMMM d, yyyy h:mm aa"
                                placeholderText={t('scheduledPickupTime')}
                                minDate={new Date()}
                                minTime={
                                    (!scheduledTime || new Date(scheduledTime).toDateString() === new Date().toDateString())
                                        ? new Date(new Date().getTime() + 15 * 60000)
                                        : new Date(new Date().setHours(0, 0, 0, 0))
                                }
                                maxTime={new Date(new Date().setHours(23, 45, 0, 0))}
                                filterTime={(time) => {
                                    if (!scheduledTime || new Date(scheduledTime).toDateString() === new Date().toDateString()) {
                                        return new Date(time) > new Date();
                                    }
                                    return true;
                                }}
                                customInput={<TextField fullWidth label={t('scheduledPickupTime')} />}
                            />
                        </Box>
                    )}

                    <Button type="submit" variant="contained" color="primary" size="large" fullWidth disabled={isSubmitting} sx={{ mt: 3, py: 1.5, fontSize: '1.1rem', fontWeight: 'bold' }}>
                        {isSubmitting ? <CircularProgress size={24} color="inherit" /> : (company.showPricing ? `${t('bookRide')} (€${calculateFare(selectedService).toFixed(2)})` : t('bookRide'))}
                    </Button>
                </Box>
            </Paper>
        </Container>
    );
}