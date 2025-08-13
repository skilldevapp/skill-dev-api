// app/screens/signup.tsx
import DateTimePicker from "@react-native-community/datetimepicker";
import { Picker } from "@react-native-picker/picker";
import { useRouter } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

/** Choose the right base URL depending on where you run the app */
function getBaseUrl() {
  // 👇 Change this to your actual LAN IP when running on a real device
  const LAN_IP = "192.168.0.12";

  if (Platform.OS === "android") {
    // Android emulator cannot access host's 127.0.0.1
    return "http://10.0.2.2:5000";
  }
  if (Platform.OS === "ios") {
    // iOS simulator can use localhost
    return "http://localhost:5000";
  }
  // For Expo Go on a real device, use your LAN IP
  return `http://${LAN_IP}:5000`;
}

const API_URL = getBaseUrl();

/** fetch with timeout + safe JSON parse */
async function fetchJson(url: string, options: RequestInit = {}, timeoutMs = 7000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const text = await res.text();
    let json: any = {};
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      // ignore parse error; treat as non‑JSON response
    }
    return { ok: res.ok, status: res.status, data: json };
  } finally {
    clearTimeout(id);
  }
}

export default function SignupScreen() {
  const router = useRouter();

  const [institutions, setInstitutions] = useState<any[]>([]);
  const [courses, setCourses] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadingError, setLoadingError] = useState<string | null>(null);

  const [form, setForm] = useState({
    institution_id: "",
    course_id: "",
    batch_id: "",
    student_name: "",
    dob: "",
    gender: "",
    address: "",
    email: "",
    phone: "",
    username: "",
    password: "",
  });

  const [showDatePicker, setShowDatePicker] = useState(false);

  const canSubmit = useMemo(() => {
    return (
      form.institution_id &&
      form.course_id &&
      form.batch_id &&
      form.student_name.trim() &&
      form.username.trim() &&
      form.password.trim()
    );
  }, [form]);

  const loadDropdowns = async () => {
    setLoading(true);
    setLoadingError(null);

    const [instRes, courseRes, batchRes] = await Promise.allSettled([
      fetchJson(`${API_URL}/institutions`),
      fetchJson(`${API_URL}/courses`),
      fetchJson(`${API_URL}/batches`),
    ]);

    let hadAnySuccess = false;
    let errors: string[] = [];

    if (instRes.status === "fulfilled" && instRes.value.ok && instRes.value.data?.success) {
      // Ensure IDs are strings for Picker selectedValue
      setInstitutions(
        (instRes.value.data.data || []).map((x: any) => ({
          ...x,
          institution_id: String(x.institution_id),
        }))
      );
      hadAnySuccess = true;
    } else {
      errors.push("institutions");
    }

    if (courseRes.status === "fulfilled" && courseRes.value.ok && courseRes.value.data?.success) {
      setCourses(
        (courseRes.value.data.data || []).map((x: any) => ({
          ...x,
          course_id: String(x.course_id),
        }))
      );
      hadAnySuccess = true;
    } else {
      errors.push("courses");
    }

    if (batchRes.status === "fulfilled" && batchRes.value.ok && batchRes.value.data?.success) {
      setBatches(
        (batchRes.value.data.data || []).map((x: any) => ({
          ...x,
          batch_id: String(x.batch_id),
        }))
      );
      hadAnySuccess = true;
    } else {
      errors.push("batches");
    }

    setLoading(false);
    if (!hadAnySuccess) {
      setLoadingError(
        `Unable to load dropdowns (${errors.join(", ")}). Check server ${API_URL} and network.`
      );
    } else if (errors.length) {
      // Partial failure: show a gentle notice, but render with whatever loaded
      setLoadingError(
        `Some lists failed to load (${errors.join(
          ", "
        )}). You can retry or continue with available options.`
      );
    }
  };

  useEffect(() => {
    loadDropdowns();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSignup = async () => {
    if (!canSubmit) {
      Alert.alert("Validation", "Please fill all required fields");
      return;
    }

    try {
      const res = await fetchJson(`${API_URL}/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      if (res.ok && res.data?.success) {
        Alert.alert("Success", "Signup successful", [
          { text: "OK", onPress: () => router.push("./signin") },
        ]);
      } else {
        const msg =
          res.data?.message ||
          (res.status ? `Signup failed (HTTP ${res.status})` : "Signup failed");
        Alert.alert("Error", msg);
      }
    } catch (err: any) {
      Alert.alert("Error", err?.message || "Server error");
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={{ marginTop: 10 }}>Loading…</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Student Signup</Text>

      {loadingError ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{loadingError}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={loadDropdowns}>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <Text style={styles.label}>Institution</Text>
      <Picker
        selectedValue={form.institution_id}
        onValueChange={(value) => setForm({ ...form, institution_id: String(value) })}
      >
        <Picker.Item label="Select Institution" value="" />
        {institutions.map((inst) => (
          <Picker.Item
            key={inst.institution_id}
            label={inst.institution_name}
            value={inst.institution_id}
          />
        ))}
      </Picker>

      <Text style={styles.label}>Course</Text>
      <Picker
        selectedValue={form.course_id}
        onValueChange={(value) => setForm({ ...form, course_id: String(value) })}
      >
        <Picker.Item label="Select Course" value="" />
        {courses.map((course) => (
          <Picker.Item
            key={course.course_id}
            label={course.course_name}
            value={course.course_id}
          />
        ))}
      </Picker>

      <Text style={styles.label}>Batch</Text>
      <Picker
        selectedValue={form.batch_id}
        onValueChange={(value) => setForm({ ...form, batch_id: String(value) })}
      >
        <Picker.Item label="Select Batch" value="" />
        {batches.map((batch) => (
          <Picker.Item
            key={batch.batch_id}
            label={batch.batch_name}
            value={batch.batch_id}
          />
        ))}
      </Picker>

      <Text style={styles.label}>Student Name</Text>
      <TextInput
        style={styles.input}
        value={form.student_name}
        onChangeText={(text) => setForm({ ...form, student_name: text })}
      />

      <Text style={styles.label}>Date of Birth</Text>
      <TouchableOpacity style={styles.dateButton} onPress={() => setShowDatePicker(true)}>
        <Text>{form.dob || "Select Date"}</Text>
      </TouchableOpacity>
      {showDatePicker && (
        <DateTimePicker
          value={form.dob ? new Date(form.dob) : new Date()}
          mode="date"
          display="default"
          onChange={(event: any, selectedDate?: Date) => {
            // Android fires event.type === 'dismissed' when closed without selection
            if (Platform.OS === "android") setShowDatePicker(false);
            if (selectedDate) {
              setForm({
                ...form,
                dob: selectedDate.toISOString().split("T")[0],
              });
            }
          }}
          onTouchCancel={() => setShowDatePicker(false)}
        />
      )}

      <Text style={styles.label}>Gender</Text>
      <Picker
        selectedValue={form.gender}
        onValueChange={(value) => setForm({ ...form, gender: String(value) })}
      >
        <Picker.Item label="Select Gender" value="" />
        <Picker.Item label="Male" value="Male" />
        <Picker.Item label="Female" value="Female" />
        <Picker.Item label="Other" value="Other" />
      </Picker>

      <Text style={styles.label}>Address</Text>
      <TextInput
        style={[styles.input, { height: 80 }]}
        value={form.address}
        multiline
        onChangeText={(text) => setForm({ ...form, address: text })}
      />

      <Text style={styles.label}>Email</Text>
      <TextInput
        style={styles.input}
        value={form.email}
        keyboardType="email-address"
        autoCapitalize="none"
        onChangeText={(text) => setForm({ ...form, email: text })}
      />

      <Text style={styles.label}>Phone</Text>
      <TextInput
        style={styles.input}
        value={form.phone}
        keyboardType="phone-pad"
        onChangeText={(text) => setForm({ ...form, phone: text })}
      />

      <Text style={styles.label}>Username *</Text>
      <TextInput
        style={styles.input}
        value={form.username}
        autoCapitalize="none"
        onChangeText={(text) => setForm({ ...form, username: text })}
      />

      <Text style={styles.label}>Password *</Text>
      <TextInput
        style={styles.input}
        secureTextEntry
        value={form.password}
        onChangeText={(text) => setForm({ ...form, password: text })}
      />

      <TouchableOpacity style={[styles.button, !canSubmit && { opacity: 0.6 }]} onPress={handleSignup} disabled={!canSubmit}>
        <Text style={styles.buttonText}>Sign Up</Text>
      </TouchableOpacity>

      <TouchableOpacity onPress={() => router.push("./signin")}>
        <Text style={styles.link}>Already have an account? Sign In</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20 },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  title: { fontSize: 22, fontWeight: "bold", marginBottom: 20 },
  label: { fontWeight: "600", marginTop: 12 },
  input: {
    borderWidth: 1,
    borderColor: "#ccc",
    padding: 10,
    borderRadius: 6,
    marginTop: 4,
  },
  dateButton: {
    borderWidth: 1,
    borderColor: "#ccc",
    padding: 12,
    borderRadius: 6,
    marginTop: 4,
    backgroundColor: "#f9f9f9",
  },
  button: {
    backgroundColor: "#007bff",
    padding: 14,
    borderRadius: 6,
    alignItems: "center",
    marginTop: 20,
  },
  buttonText: { color: "#fff", fontWeight: "bold" },
  link: { color: "#007bff", marginTop: 14, textAlign: "center" },
  errorBox: {
    backgroundColor: "#fff3cd",
    borderColor: "#ffeeba",
    borderWidth: 1,
    padding: 10,
    borderRadius: 6,
    marginBottom: 12,
  },
  errorText: { color: "#856404" },
  retryBtn: {
    marginTop: 8,
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "#856404",
  },
  retryText: { color: "#856404" },
});
