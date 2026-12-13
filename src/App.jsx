import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Box, Container, Typography, Button } from '@mui/material';
import { Toaster } from 'react-hot-toast';
import BookingPage from './pages/BookingPage';
import RideConfirmationPage from './pages/RideConfirmationPage';
import LanguageSwitcher from './components/LanguageSwitcher';

function App() {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', backgroundColor: '#f4f6f8' }}>
      <Toaster position="top-center" />
      
      {/* Top Header */}
      <Box component="header" sx={{ py: 2, px: 3, backgroundColor: '#111', color: '#fff' }}>
        <Container maxWidth="lg" sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="h6" fontWeight="bold" letterSpacing={1}>
            TABLO CABS
          </Typography>
          {/* ✅ RENDERED LANGUAGE SWITCHER IN THE HEADER */}
          <Box sx={{ color: 'white' }}>
            <LanguageSwitcher />
          </Box>
        </Container>
      </Box>

      {/* Main Content Area */}
      <Box component="main" sx={{ flexGrow: 1, py: 4 }}>
        <Routes>
          {/* Default Route redirects or shows a placeholder */}
          <Route path="/" element={
            <Container sx={{ textAlign: 'center', mt: 8 }}>
              <Typography variant="h4" fontWeight="bold" gutterBottom>Welcome to Tablo Cabs</Typography>
              <Typography color="text.secondary" sx={{ mb: 4 }}>Please use your fleet booking link to order a taxi.</Typography>
            </Container>
          } />

          {/* Core Booking & Tracking Routes */}
          <Route path="/book/:companySlug" element={<BookingPage />} />
          <Route path="/track-ride/:rideId" element={<RideConfirmationPage />} />

          {/* Catch-all 404 */}
          <Route path="*" element={
            <Container sx={{ textAlign: 'center', mt: 8 }}>
              <Typography variant="h4" fontWeight="bold">Page Not Found</Typography>
              <Button href="/" variant="contained" sx={{ mt: 2 }}>Go Home</Button>
            </Container>
          } />
        </Routes>
      </Box>

      {/* Footer */}
      <Box component="footer" sx={{ py: 3, backgroundColor: '#eaeaea', textAlign: 'center', mt: 'auto' }}>
        <Typography variant="body2" color="text.secondary">
          Taxi dispatch powered by <strong>Tablo Cabs</strong>
        </Typography>
      </Box>
    </Box>
  );
}

export default App;