// Application configuration
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

const configuredFaceApiUrl =
    Constants.expoConfig?.extra?.faceApiUrl || process.env.EXPO_PUBLIC_FACE_API_URL || '';

// The host machine is addressed differently from each native emulator.
// Keep configured URLs for physical devices and production builds.
const faceApiUrl = __DEV__ && !Device.isDevice && Platform.OS !== 'web'
    ? Platform.OS === 'android'
        ? 'http://10.0.2.2:8000'
        : 'http://localhost:8000'
    : configuredFaceApiUrl;

// API URLs
export const API_CONFIG = {
    FACE_API_URL: faceApiUrl,
    SUPABASE_URL: Constants.expoConfig?.extra?.supabaseUrl || process.env.EXPO_PUBLIC_SUPABASE_URL || '',
};

// Debug: Log config on load
if (__DEV__) {
    console.log('[Config] FACE_API_URL:', API_CONFIG.FACE_API_URL);
    console.log('[Config] From Constants:', Constants.expoConfig?.extra?.faceApiUrl);
    console.log('[Config] From process.env:', process.env.EXPO_PUBLIC_FACE_API_URL);
}

// Face Recognition settings
export const FACE_CONFIG = {
    MATCH_THRESHOLD: 0.6,
    MIN_CONFIDENCE: 60, // Minimum confidence percentage to accept match
};

// App settings
export const APP_CONFIG = {
    APP_NAME: 'Attenon',
    VERSION: '1.0.0',
};
