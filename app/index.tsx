import { router } from 'expo-router';
import { useEffect } from 'react';

export default function Index() {
  useEffect(() => {
    router.replace('/signin'); // Redirect to signin.tsx
  }, []);

  return null; // No UI, just redirect
}
