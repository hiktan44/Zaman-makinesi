/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';
import { ApiKullanici, OTURUM_OLAYI, benKimim, cikisYap, googleDonusunuIsle, tokenAl } from '../services/apiClient';
import { checkIsAdmin } from '../lib/adminStore';

interface AuthContextType {
    user: ApiKullanici | null;
    loading: boolean;
    isAuthenticated: boolean;
    isAdmin: boolean;
    /** Sunucudaki kullanıcı ve kredi bilgisini yeniden okur. */
    refreshUser: () => Promise<ApiKullanici | null>;
    signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<ApiKullanici | null>(null);
    const [loading, setLoading] = useState<boolean>(() => !!tokenAl() || window.location.pathname === '/auth/google/callback');

    const refreshUser = useCallback(async () => {
        try {
            const u = await benKimim();
            setUser(u);
            return u;
        } catch {
            // Ağ hatası: mevcut durumu koru, oturumu düşürme.
            return null;
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        googleDonusunuIsle();
        // Eski sürümün yerel sahte oturumunu temizle.
        try { localStorage.removeItem('zm_local_user'); } catch { /* yok say */ }
        refreshUser();

        const oturumDegisti = () => {
            if (!tokenAl()) {
                setUser(null);
                setLoading(false);
            } else {
                refreshUser();
            }
        };
        window.addEventListener(OTURUM_OLAYI, oturumDegisti);
        return () => window.removeEventListener(OTURUM_OLAYI, oturumDegisti);
    }, [refreshUser]);

    const signOut = async () => {
        cikisYap();
        setUser(null);
    };

    const isAdmin = !!user && (user.is_admin || checkIsAdmin(user.email));

    const value: AuthContextType = {
        user,
        loading,
        isAuthenticated: !!user,
        isAdmin,
        refreshUser,
        signOut,
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}
