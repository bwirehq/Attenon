// Authentication service using Supabase
import { supabase, Profile } from '../lib/supabase';
import {
    clearPasswordRecoveryPending,
    getCurrentUser,
    markPasswordRecoveryPending,
} from './session';

export interface SignUpData {
    email: string;
    password: string;
}

export interface LoginData {
    email: string;
    password: string;
}

export interface AuthResponse {
    success: boolean;
    user?: Profile;
    error?: string;
}

// Sign up a new user.
export async function signUp({ email, password }: SignUpData): Promise<AuthResponse> {
    try {
        const { data, error } = await supabase.auth.signUp({
            email,
            password,
        });

        if (error || !data.user) {
            return { success: false, error: error?.message || 'Failed to create user' };
        }

        const profile = await getCurrentUser();
        return { success: true, user: profile || undefined };
    } catch (err) {
        return { success: false, error: 'An unexpected error occurred' };
    }
}

// Log in an existing user.
export async function login({ email, password }: LoginData): Promise<AuthResponse> {
    try {
        const { data, error } = await supabase.auth.signInWithPassword({
            email,
            password,
        });

        if (error || !data.user) {
            return { success: false, error: error?.message || 'Failed to log in' };
        }

        const profile = await getCurrentUser();
        return { success: true, user: profile || undefined };
    } catch (err: any) {
        return { success: false, error: err?.message || 'An unexpected error occurred' };
    }
}

// Log out the current user.
export async function logout(): Promise<{ success: boolean; error?: string }> {
    try {
        const { error } = await supabase.auth.signOut();
        if (error) return { success: false, error: error.message };
        return { success: true };
    } catch (err) {
        return { success: false, error: 'An unexpected error occurred' };
    }
}

// Get the current user's profile.
export async function getCurrentProfile(): Promise<Profile | null> {
    return getCurrentUser();
}

// Update the current user's profile.
export async function updateProfile(updates: Partial<Profile>): Promise<AuthResponse> {
    try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return { success: false, error: 'Not authenticated' };

        const { data, error } = await supabase
            .from('profiles')
            .update(updates)
            .eq('id', session.user.id)
            .select()
            .single();

        if (error) return { success: false, error: error.message };
        return { success: true, user: data as Profile };
    } catch (err) {
        return { success: false, error: 'Update failed' };
    }
}

// Reset password for a user (sends email).
export async function resetPassword(email: string): Promise<{ success: boolean; error?: string }> {
    try {
        const { error } = await supabase.auth.resetPasswordForEmail(email);
        if (error) {
            const message = error.message?.toLowerCase() ?? '';
            if (message.includes('rate limit') || message.includes('over_email_send_rate_limit')) {
                return {
                    success: false,
                    error: 'Too many reset emails sent. Wait a few minutes, then try again (check spam too).',
                };
            }
            return { success: false, error: error.message };
        }
        return { success: true };
    } catch (err) {
        return { success: false, error: 'Reset failed' };
    }
}

// Verify the OTP code sent to email (recovery). Creates an authenticated recovery session.
export async function verifyResetCode(email: string, code: string): Promise<{ success: boolean; error?: string }> {
    try {
        const { error } = await supabase.auth.verifyOtp({
            email,
            token: code,
            type: 'recovery',
        });

        if (error) return { success: false, error: error.message };

        // Persist recovery intent so refresh/cold start does not dump into the dashboard.
        await markPasswordRecoveryPending();
        return { success: true };
    } catch (err) {
        return { success: false, error: 'Verification failed' };
    }
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => {
            reject(new Error(`${label} timed out. Check your connection and try again.`));
        }, ms);
        promise.then(
            (value) => {
                clearTimeout(timer);
                resolve(value);
            },
            (err) => {
                clearTimeout(timer);
                reject(err);
            }
        );
    });
}

// Update the user's password (used after verifying OTP / PASSWORD_RECOVERY).
export async function updatePassword(password: string): Promise<{ success: boolean; error?: string }> {
    try {
        const {
            data: { session },
        } = await supabase.auth.getSession();

        if (!session) {
            await clearPasswordRecoveryPending();
            return {
                success: false,
                error: 'Your reset session expired. Request a new code and try again.',
            };
        }

        // Don't await signOut inside auth flows — Supabase can deadlock if signOut
        // waits on an in-flight onAuthStateChange listener from updateUser.
        const { error } = await withTimeout(
            supabase.auth.updateUser({ password }),
            20000,
            'Password update'
        );

        if (error) return { success: false, error: error.message };

        await clearPasswordRecoveryPending();

        // Defer sign-out so the UI can leave this screen first.
        setTimeout(() => {
            void supabase.auth.signOut();
        }, 0);

        return { success: true };
    } catch (err: any) {
        return {
            success: false,
            error: err?.message || 'Password update failed',
        };
    }
}
