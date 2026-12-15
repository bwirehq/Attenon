// Session management service for persistent authentication
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { supabase, Profile } from '../lib/supabase';

/**
 * Persisted across refresh because Supabase recovery OTP creates a normal
 * authenticated session. On reload the auth event is INITIAL_SESSION, not
 * PASSWORD_RECOVERY — so we keep an explicit flag (Supabase KB: recovery
 * sessions must not be treated as a completed login).
 */
const PASSWORD_RECOVERY_KEY = '@attenon_password_recovery';
let authEventSequence = 0;

export interface SessionState {
    isAuthenticated: boolean;
    isPasswordRecovery: boolean;
    user: Profile | null;
    loading: boolean;
}

export type SessionChangeCallback = (
    isAuthenticated: boolean,
    user: Profile | null,
    meta: { event: AuthChangeEvent; isPasswordRecovery: boolean; sequence: number }
) => void;

export async function markPasswordRecoveryPending(): Promise<void> {
    await AsyncStorage.setItem(PASSWORD_RECOVERY_KEY, '1');
}

export async function clearPasswordRecoveryPending(): Promise<void> {
    await AsyncStorage.removeItem(PASSWORD_RECOVERY_KEY);
}

export async function isPasswordRecoveryPending(): Promise<boolean> {
    const value = await AsyncStorage.getItem(PASSWORD_RECOVERY_KEY);
    return value === '1';
}

function resetRouteForRole(role?: string | null): 'StudentResetPassword' | 'InstructorResetPassword' {
    return role === 'instructor' ? 'InstructorResetPassword' : 'StudentResetPassword';
}

export function getPasswordResetRouteName(role?: string | null) {
    return resetRouteForRole(role);
}

async function fetchProfile(userId: string): Promise<Profile | null> {
    const { data: profile, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

    if (error || !profile) return null;
    return profile as Profile;
}

/**
 * Initialize and check current session.
 * This should be called on app startup to restore the user's session.
 */
export async function initializeSession(): Promise<SessionState> {
    try {
        const {
            data: { session },
            error: sessionError,
        } = await supabase.auth.getSession();

        if (sessionError || !session) {
            await clearPasswordRecoveryPending();
            return {
                isAuthenticated: false,
                isPasswordRecovery: false,
                user: null,
                loading: false,
            };
        }

        const profile = await fetchProfile(session.user.id);
        if (!profile) {
            return {
                isAuthenticated: false,
                isPasswordRecovery: false,
                user: null,
                loading: false,
            };
        }

        const isPasswordRecovery = await isPasswordRecoveryPending();

        return {
            isAuthenticated: true,
            isPasswordRecovery,
            user: profile,
            loading: false,
        };
    } catch (err) {
        console.error('Session initialization error:', err);
        return {
            isAuthenticated: false,
            isPasswordRecovery: false,
            user: null,
            loading: false,
        };
    }
}

/**
 * Get the current user's profile
 */
export async function getCurrentUser(): Promise<Profile | null> {
    try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return null;
        return fetchProfile(session.user.id);
    } catch (err) {
        return null;
    }
}

/**
 * Get the current access token for API requests
 */
export async function getAccessToken(): Promise<string | null> {
    try {
        const { data: { session } } = await supabase.auth.getSession();
        return session?.access_token ?? null;
    } catch (err) {
        return null;
    }
}

/**
 * Check if the current session is valid
 */
export async function isSessionValid(): Promise<boolean> {
    try {
        const { data: { session } } = await supabase.auth.getSession();
        return session !== null;
    } catch (err) {
        return false;
    }
}

/**
 * Refresh the current session
 */
export async function refreshSession(): Promise<{ success: boolean; error?: string }> {
    try {
        const { data, error } = await supabase.auth.refreshSession();
        if (error || !data.session) return { success: false, error: 'Refresh failed' };
        return { success: true };
    } catch (err) {
        return { success: false, error: 'An unexpected error occurred' };
    }
}

/**
 * Clear the current session (logout)
 */
export async function clearSession(): Promise<{ success: boolean; error?: string }> {
    try {
        await clearPasswordRecoveryPending();
        const { error } = await supabase.auth.signOut();
        if (error) return { success: false, error: error.message };
        return { success: true };
    } catch (err) {
        return { success: false, error: 'An unexpected error occurred' };
    }
}

/**
 * Listen to auth state changes.
 * Handles PASSWORD_RECOVERY per Supabase docs so recovery never becomes a silent login.
 *
 * Important: do not return a Promise from this callback. Supabase waits on async
 * listeners, which deadlocks later auth calls like updateUser → signOut.
 */
export function onSessionChange(callback: SessionChangeCallback) {
    let latestSequence = 0;
    let recoveryMarkerQueue = Promise.resolve();
    const result = supabase.auth.onAuthStateChange((event: AuthChangeEvent, session: Session | null) => {
        const sequence = ++authEventSequence;
        latestSequence = sequence;
        void (async () => {
            if (!session || event === 'PASSWORD_RECOVERY') {
                recoveryMarkerQueue = recoveryMarkerQueue.then(async () => {
                    if (sequence !== latestSequence) return;
                    if (!session) {
                        await clearPasswordRecoveryPending();
                    } else {
                        await markPasswordRecoveryPending();
                    }
                });
                await recoveryMarkerQueue;
            }

            if (!session) {
                if (sequence !== latestSequence) return;
                callback(false, null, { event, isPasswordRecovery: false, sequence });
                return;
            }

            if (sequence !== latestSequence) return;

            const isPasswordRecovery =
                event === 'PASSWORD_RECOVERY' || (await isPasswordRecoveryPending());
            if (sequence !== latestSequence) return;

            const profile = await fetchProfile(session.user.id);
            if (sequence !== latestSequence) return;
            callback(true, profile, { event, isPasswordRecovery, sequence });
        })();
    });

    return {
        ...result,
        data: {
            ...result.data,
            subscription: {
                unsubscribe: () => {
                    latestSequence += 1;
                authEventSequence += 1;
                    result.data.subscription.unsubscribe();
                },
            },
        },
    };
}
