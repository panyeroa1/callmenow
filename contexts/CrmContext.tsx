import React, { createContext, useState, useContext, ReactNode, useCallback, useEffect } from 'react';
import { Booking } from '../types';
import * as dataService from '../services/dataService';

interface CrmContextType {
  bookings: Booking[];
  getBookingByPnr: (pnr: string) => Booking | undefined;
  addBooking: (bookingData: Omit<Booking, 'id'>) => Promise<Booking>;
  updateBooking: (pnr: string, updates: Partial<Omit<Booking, 'id' | 'pnr'>>) => Promise<Booking | null>;
  deleteBooking: (pnr: string) => Promise<boolean>;
  addNoteToBooking: (pnr: string, note: string) => Promise<Booking | null>;
  mergeBookings: (newBookings: Partial<Omit<Booking, 'id'>>[]) => Promise<void>;
}

const CrmContext = createContext<CrmContextType | undefined>(undefined);

export const useCrm = () => {
  const context = useContext(CrmContext);
  if (!context) {
    throw new Error('useCrm must be used within a CrmProvider');
  }
  return context;
};

// FIX: Add helper function to validate 'status' property from CSV data.
const isValidStatus = (status: any): status is Booking['status'] => {
  return ['Confirmed', 'Cancelled', 'Pending'].includes(status);
};

export const CrmProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [bookings, setBookings] = useState<Booking[]>([]);

  useEffect(() => {
    const loadBookings = async () => {
      const fetchedBookings = await dataService.getBookings();
      setBookings(fetchedBookings);
    };
    loadBookings();
  }, []);

  const getBookingByPnr = useCallback((pnr: string) => {
    return bookings.find(b => b.pnr.toLowerCase() === pnr.toLowerCase());
  }, [bookings]);

  const addBooking = async (bookingData: Omit<Booking, 'id'>): Promise<Booking> => {
    const newBooking: Booking = {
      ...bookingData,
      id: `booking-${Date.now()}`,
      notes: 'Booking created by user.'
    };
    const syncedBookings = await dataService.upsertBookings([newBooking]);
    setBookings(prev => [...prev.filter(b => b.id !== newBooking.id), ...syncedBookings]);
    return syncedBookings[0];
  };

  const updateBooking = async (pnr: string, updates: Partial<Omit<Booking, 'id' | 'pnr'>>) => {
    const bookingToUpdate = bookings.find(b => b.pnr.toLowerCase() === pnr.toLowerCase());
    if (!bookingToUpdate) return null;

    const updatedBooking = { ...bookingToUpdate, ...updates };
    const syncedBookings = await dataService.upsertBookings([updatedBooking]);
    setBookings(prev => prev.map(b => b.pnr.toLowerCase() === pnr.toLowerCase() ? syncedBookings[0] : b));
    return syncedBookings[0];
  };

  const deleteBooking = async (pnr: string) => {
    const bookingExists = bookings.some(b => b.pnr.toLowerCase() === pnr.toLowerCase());
    if (bookingExists) {
      await dataService.deleteBooking(pnr);
      setBookings(prev => prev.filter(b => b.pnr.toLowerCase() !== pnr.toLowerCase()));
    }
    return bookingExists;
  };

  const addNoteToBooking = async (pnr: string, note: string) => {
    const bookingToUpdate = bookings.find(b => b.pnr.toLowerCase() === pnr.toLowerCase());
    if (!bookingToUpdate) return null;

    const timestamp = new Date().toLocaleString();
    const formattedNote = `[${timestamp}] ${note}`;
    const updatedBooking = {
      ...bookingToUpdate,
      notes: bookingToUpdate.notes ? `${bookingToUpdate.notes}\n${formattedNote}` : formattedNote,
    };

    const syncedBookings = await dataService.upsertBookings([updatedBooking]);
    setBookings(prev => prev.map(b => b.pnr.toLowerCase() === pnr.toLowerCase() ? syncedBookings[0] : b));
    return syncedBookings[0];
  };

  const mergeBookings = useCallback(async (newBookings: Partial<Omit<Booking, 'id'>>[]) => {
    const bookingsMap = new Map(bookings.map(b => [b.pnr.toLowerCase(), b]));
    
    newBookings.forEach(newBooking => {
      if (!newBooking.pnr) return;

      const pnr = newBooking.pnr.toLowerCase();
      const existingBooking = bookingsMap.get(pnr);
      
      if (existingBooking) {
        const updates = { ...newBooking };
        if (updates.status && !isValidStatus(updates.status)) {
          delete updates.status;
        }
        const updatedRecord: Booking = { ...existingBooking, ...updates };
        bookingsMap.set(pnr, updatedRecord);
      } else {
        const newRecord: Booking = {
          id: `imported-${newBooking.pnr}`,
          passengerName: newBooking.passengerName || 'N/A',
          pnr: newBooking.pnr,
          email: newBooking.email || 'N/A',
          flightNumber: newBooking.flightNumber || 'N/A',
          origin: newBooking.origin || 'N/A',
          destination: newBooking.destination || 'N/A',
          flightDate: newBooking.flightDate || new Date().toISOString(),
          status: isValidStatus(newBooking.status) ? newBooking.status : 'Pending',
          notes: newBooking.notes || 'Imported via CSV.',
        };
        bookingsMap.set(pnr, newRecord);
      }
    });
    
    const bookingsToUpsert = Array.from(bookingsMap.values());
    const syncedBookings = await dataService.upsertBookings(bookingsToUpsert as Booking[]);
    setBookings(syncedBookings);
  }, [bookings]);

  const value = {
    bookings,
    getBookingByPnr,
    addBooking,
    updateBooking,
    deleteBooking,
    addNoteToBooking,
    mergeBookings,
  };

  return <CrmContext.Provider value={value}>{children}</CrmContext.Provider>;
};
