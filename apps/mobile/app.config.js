// Expo app configuration with environment variable support
// This file reads from .env file and makes variables available via Constants.expoConfig.extra

require('dotenv').config();

module.exports = {
    expo: {
        name: 'Attenon',
        slug: 'mobile',
        version: '1.0.0',
        orientation: 'portrait',
        icon: './assets/icon.png',
        userInterfaceStyle: 'automatic',
        splash: {
            image: './assets/splash.png',
            resizeMode: 'contain',
            backgroundColor: '#ffffff',
        },
        ios: {
            supportsTablet: true,
            bundleIdentifier: 'com.attenon.mobile',
            deploymentTarget: '16.0',
            // Required for expo-secure-store / Keychain on modern iOS simulators.
            entitlements: {
                'keychain-access-groups': [
                    '$(AppIdentifierPrefix)com.attenon.mobile',
                ],
            },
            infoPlist: {
                NSFaceIDUsageDescription:
                    'Allow Attenon to use Face ID to unlock the app.',
                NSPhotoLibraryUsageDescription:
                    'Allow Attenon to use a photo for attendance when the camera is unavailable.',
            },
        },
        android: {
            package: 'com.attenon.mobile',
            minSdkVersion: 26,
            adaptiveIcon: {
                foregroundImage: './assets/icon.png',
                backgroundColor: '#ffffff',
            },
            edgeToEdgeEnabled: true,
        },
        web: {
            favicon: './assets/icon.png',
        },
        plugins: [
            [
                'react-native-vision-camera',
                {
                    cameraPermissionText: '$(PRODUCT_NAME) needs access to your Camera.',
                    enableMicrophonePermission: false,
                },
            ],
            'expo-font',
            [
                'expo-image-picker',
                {
                    photosPermission:
                        'Allow Attenon to use a photo for attendance when the camera is unavailable.',
                },
            ],
            [
                'expo-secure-store',
                {
                    configureAndroidBackup: true,
                    faceIDPermission:
                        'Allow Attenon to use Face ID to unlock the app.',
                },
            ],
        ],
        extra: {
            eas: {
                projectId: '2c901cc4-c0e9-4ffd-96ef-cd6dd8d15b62',
            },
            // Environment variables accessible via Constants.expoConfig.extra
            supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL || '',
            supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '',
            faceApiUrl: process.env.EXPO_PUBLIC_FACE_API_URL || '',
        },
    },
};
