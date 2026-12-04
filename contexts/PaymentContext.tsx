/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';
import { useAuth } from './AuthContext';

export interface CreditCosts {
    SINGLE_PHOTO: number;
    NEWSPAPER_EXPORT: number;
    PASSPORT_EXPORT: number;
    VIDEO_MORPH: number;
}

// Gösterim amaçlı: asıl düşüm sunucuda yapılır (AI_KREDI_GORSEL / AI_KREDI_VIDEO).
export const CREDIT_COSTS: CreditCosts = {
    SINGLE_PHOTO: 1,
    NEWSPAPER_EXPORT: 1,
    PASSPORT_EXPORT: 1,
    VIDEO_MORPH: 5,
};

interface PaymentContextType {
    /** Sunucudaki kredi bakiyesi (oturum yoksa 0). */
    credits: number;
    isPremium: boolean;
    /** Yalnız ekrandaki sayıyı düşürür; gerçek düşüm sunucuda yapılır. */
    useCredit: (amount?: number) => boolean;
    /** Yalnız ekrandaki sayıyı artırır; sunucu bakiyesini değiştirmez. */
    addCredits: (amount: number) => void;
    /** Sunucunun döndürdüğü kalan krediyi ekrana yazar. */
    setCreditsExact: (amount: number) => void;
    /** Bakiyeyi sunucudan yeniden okur. */
    refreshCredits: () => Promise<void>;
    setPremium: (value: boolean) => void;
    costs: CreditCosts;
}

const PaymentContext = createContext<PaymentContextType | undefined>(undefined);

const PREMIUM_KEY = 'zaman_makinesi_premium';
const ESKI_KREDI_KEY = 'zaman_makinesi_credits';

export function PaymentProvider({ children }: { children: ReactNode }) {
    const { user, refreshUser } = useAuth();
    const [credits, setCredits] = useState<number>(0);

    const [isPremium, setIsPremium] = useState<boolean>(() => {
        try { return localStorage.getItem(PREMIUM_KEY) === 'true'; } catch { return false; }
    });

    useEffect(() => {
        // Eski sürümün tarayıcıda tuttuğu kredi artık kullanılmıyor.
        try { localStorage.removeItem(ESKI_KREDI_KEY); } catch { /* yok say */ }
    }, []);

    useEffect(() => {
        setCredits(user ? user.credits : 0);
    }, [user]);

    useEffect(() => {
        try { localStorage.setItem(PREMIUM_KEY, isPremium.toString()); } catch { /* yok say */ }
    }, [isPremium]);

    const useCredit = (amount: number = 1): boolean => {
        if (credits < amount) return false;
        setCredits(prev => Math.max(0, prev - amount));
        return true;
    };

    const addCredits = (amount: number) => {
        setCredits(prev => prev + amount);
    };

    const setCreditsExact = (amount: number) => {
        if (Number.isFinite(amount)) setCredits(Math.max(0, amount));
    };

    const refreshCredits = useCallback(async () => {
        const u = await refreshUser();
        if (u) setCredits(u.credits);
    }, [refreshUser]);

    const setPremium = (value: boolean) => {
        setIsPremium(value);
    };

    return (
        <PaymentContext.Provider value={{
            credits,
            isPremium,
            useCredit,
            addCredits,
            setCreditsExact,
            refreshCredits,
            setPremium,
            costs: CREDIT_COSTS
        }}>
            {children}
        </PaymentContext.Provider>
    );
}

export function usePayment() {
    const context = useContext(PaymentContext);
    if (context === undefined) {
        throw new Error('usePayment must be used within a PaymentProvider');
    }
    return context;
}
