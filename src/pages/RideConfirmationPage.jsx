import React, { useEffect, useState } from 'react';
import { useParams, Link as RouterLink } from 'react-router-dom';
import { Container, Typography, Button, Box, CircularProgress, Paper, Stepper, Step, StepLabel, Divider } from '@mui/material';
import { useTranslation } from 'react-i18next';
import LocalTaxiIcon from '@mui/icons-material/LocalTaxi';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import LocationOnIcon from '@mui/icons-material/LocationOn';

export default function RideConfirmationPage() {
    const { t } = useTranslation(); // ✅ HOOKED UP TRANSLATIONS
    const { rideId } = useParams();
    const [ride, setRide] = useState(null);
    const [isLoading, setIsLoading] = useState(true);

    const fetchRide = async () => {
        try {
            const res = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/rides/${rideId}`);
            if (res.ok) {
                const data = await res.json();
                setRide(data);
            }
        } catch (err) {
            console.error("Failed to fetch ride status", err);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchRide();
        const interval = setInterval(fetchRide, 5000);
        return () => clearInterval(interval);
    }, [rideId]);

    if (isLoading) return <Box sx={{ display: 'flex', justifyContent: 'center', mt: 10 }}><CircularProgress /></Box>;
    if (!ride) return <Typography align="center" mt={5}>Ride not found.</Typography>;

    const getStepIndex = (status) => {
        switch (status) {
            case 'PENDING_ASSIGNMENT': return 0;
            case 'CONFIRMED': 
            case 'ACCEPTED_BY_DRIVER':
            case 'EN_ROUTE_TO_PICKUP':
            case 'TRIP_IN_PROGRESS': return 1; // All active/confirmed states map to step 1
            case 'COMPLETED': return 2;
            default: return 0;
        }
    };

    // ✅ TRANSLATED STEP LABELS
    const steps = [
        t('stepReceived', 'Request Received'), 
        t('stepConfirmed', 'Booking Confirmed'), 
        t('completed', 'Completed')
    ];
    
    const activeStep = getStepIndex(ride.status);

    const backLink = ride.companySlug ? `/book/${ride.companySlug}` : '/';

    return (
        <Container maxWidth="sm" sx={{ textAlign: 'center', py: { xs: 4, md: 8 } }}>
            <Paper elevation={4} sx={{ p: { xs: 3, md: 5 }, borderRadius: 4 }}>
                <LocalTaxiIcon color="primary" sx={{ fontSize: 70, mb: 2 }} />
                <Typography variant="h4" fontWeight="bold" gutterBottom>{t('rideBooked')}</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 4 }}>
                    {t('bookingReference')}: <strong>#{ride.id}</strong>
                </Typography>

                <Box sx={{ width: '100%', mb: 4 }}>
                    <Stepper activeStep={activeStep} alternativeLabel>
                        {steps.map((label) => (
                            <Step key={label}>
                                <StepLabel>{label}</StepLabel>
                            </Step>
                        ))}
                    </Stepper>
                </Box>

                <Divider sx={{ my: 3 }} />

                <Box sx={{ textAlign: 'left', bgcolor: '#fafafa', p: 3, borderRadius: 2, mb: 4 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                        <LocationOnIcon color="action" />
                        <Typography variant="body2"><strong>{t('pickup')}:</strong> {ride.pickupAddress}</Typography>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                        <LocationOnIcon color="error" />
                        <Typography variant="body2"><strong>{t('dropoff')}:</strong> {ride.dropoffAddress}</Typography>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <AccessTimeIcon color="primary" />
                        <Typography variant="body2">
                            <strong>{t('time')}:</strong> {ride.scheduledPickupTime ? new Date(ride.scheduledPickupTime).toLocaleString() : t('asap')}
                        </Typography>
                    </Box>
                </Box>

                <Typography variant="h5" fontWeight="bold" color="primary.main" sx={{ mb: 4 }}>
                    {t('total')}: €{ride.totalPrice?.toFixed(2)}
                </Typography>

                <Button component={RouterLink} to={backLink} variant="outlined" size="large" fullWidth sx={{ borderRadius: 50, py: 1.5, fontWeight: 'bold' }}>
                    {t('bookAnotherRide')}
                </Button>
            </Paper>
        </Container>
    );
}