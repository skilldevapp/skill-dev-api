// app/(auth)/signin.tsx  (or wherever your SignInScreen lives)

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Stack, router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Image,
} from 'react-native';

// 🚀 Faster image component + asset preloading
import { Image as ExpoImage } from 'expo-image';
import { Asset } from 'expo-asset';

// Background Images (static requires so bundler includes them)
const images = [
  require('../assets/images/bg11.png'),
  require('../assets/images/bg22.png'),
  require('../assets/images/bg33.png'),
];

const logo = require('../assets/images/Logo.png');
const BASE_URL = 'http://192.168.0.12:5000'; // Replace with your local IP

export default function SignInScreen() {
  const [imageIndex, setImageIndex] = useState(0);
  const [ready, setReady] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Preload backgrounds + auto-login check
  useEffect(() => {
    let isMounted = true;

    const init = async () => {
      try {
        // 1) Preload background images so they never appear blank
        await Asset.loadAsync(images);

        // 2) Check login state
        const isLoggedIn = await AsyncStorage.getItem('isLoggedIn');
        if (isMounted && isLoggedIn === 'true') {
          router.replace('./screens/dashboard');
          return; // no need to render sign-in
        }
      } catch (e) {
        console.warn('Init error:', e);
      } finally {
        if (isMounted) setReady(true);
      }
    };

    init();
    return () => {
      isMounted = false;
    };
  }, []);

  // Rotate the background every 3s (only after assets are ready)
  useEffect(() => {
    if (!ready) return;
    const interval = setInterval(() => {
      setImageIndex((prev) => (prev + 1) % images.length);
    }, 3000);
    return () => clearInterval(interval);
  }, [ready]);

  const handleSignIn = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Missing Fields', 'Please enter both email and password.');
      return;
    }

    try {
      const response = await fetch(`${BASE_URL}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (response.ok && data.success) {
        await AsyncStorage.multiSet([
          ['user_email', email],
          ['isLoggedIn', 'true'],
        ]);
        router.replace('./screens/dashboard');
      } else {
        Alert.alert('Login Failed', data.message || 'Invalid credentials');
      }
    } catch (err) {
      console.error('❌ Server error:', err);
      Alert.alert('Login Failed', 'Could not connect to server.');
    }
  };

  if (!ready) {
    // Simple splash while assets load
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Fullscreen, cached background with smooth transition */}
      <ExpoImage
        source={images[imageIndex]}
        style={StyleSheet.absoluteFillObject}
        contentFit="cover"
        transition={300}
        // memory-disk is aggressive and great for rotating backgrounds
        cachePolicy="memory-disk"
      />

      {/* Logo on top */}
      <Image source={logo} style={styles.logo} resizeMode="contain" />

      {/* Dim overlay + content */}
      <View style={styles.overlay}>
        <View style={styles.container}>
          <Text style={styles.title}>Sign In</Text>

          <Text style={styles.label}>Email</Text>
          <TextInput
            placeholder="example@gmail.com"
            placeholderTextColor="#aaa"
            style={styles.inputBox}
            keyboardType="email-address"
            autoCapitalize="none"
            value={email}
            onChangeText={setEmail}
          />

          <Text style={styles.label}>Password</Text>
          <TextInput
            placeholder="password"
            placeholderTextColor="#aaa"
            secureTextEntry
            style={styles.inputBox}
            value={password}
            onChangeText={setPassword}
          />

          <TouchableOpacity style={styles.button} onPress={handleSignIn}>
            <Text style={styles.buttonText}>Sign In</Text>
          </TouchableOpacity>

          {/* 🔹 Signup Link */}
          <View style={{ marginTop: 15, alignItems: 'center' }}>
            <Text style={{ color: '#fff' }}>
              Don’t have an account?{' '}
              <Text
                style={{ color: '#00f', fontWeight: 'bold' }}
                onPress={() => router.push('/screens/signup')}
              >
                Sign Up
              </Text>
            </Text>
          </View>
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    position: 'absolute',
    top: Platform.OS === 'web' ? 20 : 50,
    left: 20,
    width: 140,
    height: 90,
    zIndex: 20,
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    padding: 24,
    borderRadius: 16,
    width: '85%',
    maxWidth: 450,
  },
  title: {
    color: '#fff',
    fontSize: 28,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 20,
  },
  label: { color: '#ddd', fontSize: 14, marginBottom: 6, marginTop: 10 },
  inputBox: {
    width: '100%',
    backgroundColor: 'rgba(255,255,255,0.15)',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
    marginBottom: 10,
    color: '#fff',
    borderWidth: 1,
    borderColor: '#999',
  },
  button: {
    backgroundColor: 'rgba(224, 208, 208, 0.75)',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  buttonText: { color: 'black', fontSize: 16, fontWeight: 'bold' },
});
