import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  ImageBackground,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";

import { useAuth } from "@/src/context/AuthContext";
import { PinPad, PinDots } from "@/src/components/PinPad";
import { Colors, Spacing, Radius, Fonts } from "@/src/theme";

const HERO_IMAGE =
  "https://images.unsplash.com/photo-1619459074324-33d5f591c53e?crop=entropy&cs=srgb&fm=jpg&q=85&w=1200";

export default function AuthScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { login, register } = useAuth();

  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const mobileValid = /^\d{10,15}$/.test(mobile);
  const canSubmit =
    mobileValid && pin.length === 6 && (mode === "login" || name.trim().length > 0);

  const handleSubmit = async () => {
    if (!canSubmit || submitting) return;
    setError("");
    setSubmitting(true);
    try {
      if (mode === "login") {
        await login(mobile, pin);
      } else {
        await register(name.trim(), mobile, pin);
      }
      router.replace("/(tabs)/dashboard");
    } catch (e: any) {
      setError(e?.message || "Something went wrong. Please try again.");
      setPin("");
    } finally {
      setSubmitting(false);
    }
  };

  const switchMode = (m: "login" | "signup") => {
    setMode(m);
    setError("");
    setPin("");
  };

  return (
    <View style={styles.container}>
      <ImageBackground source={{ uri: HERO_IMAGE }} style={styles.hero}>
        <LinearGradient
          colors={["rgba(28,25,20,0.25)", "rgba(28,25,20,0.85)"]}
          style={[styles.heroOverlay, { paddingTop: insets.top + Spacing.lg }]}
        >
          <View style={styles.logoRow}>
            <View style={styles.logoBadge}>
              <Ionicons name="layers" size={20} color={Colors.onBrandPrimary} />
            </View>
            <Text style={styles.logoText}>TextileTrack</Text>
          </View>
          <Text style={styles.heroTitle}>
            {mode === "login" ? "Welcome back" : "Create your account"}
          </Text>
          <Text style={styles.heroSubtitle}>
            {mode === "login"
              ? "Sign in with your mobile number and PIN"
              : "Set up secure access with a 6-digit PIN"}
          </Text>
        </LinearGradient>
      </ImageBackground>

      <ScrollView
        style={styles.body}
        contentContainerStyle={{ paddingBottom: insets.bottom + Spacing.lg }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.tabRow}>
          <Pressable
            testID="auth-tab-login"
            style={[styles.tab, mode === "login" && styles.tabActive]}
            onPress={() => switchMode("login")}
          >
            <Text style={[styles.tabText, mode === "login" && styles.tabTextActive]}>
              Login
            </Text>
          </Pressable>
          <Pressable
            testID="auth-tab-signup"
            style={[styles.tab, mode === "signup" && styles.tabActive]}
            onPress={() => switchMode("signup")}
          >
            <Text style={[styles.tabText, mode === "signup" && styles.tabTextActive]}>
              Sign Up
            </Text>
          </Pressable>
        </View>

        {mode === "signup" && (
          <View style={styles.field}>
            <Text style={styles.label}>Your Name</Text>
            <TextInput
              testID="auth-name-input"
              style={styles.input}
              placeholder="e.g. Rajesh Kumar"
              placeholderTextColor={Colors.muted}
              value={name}
              onChangeText={setName}
              autoCapitalize="words"
            />
          </View>
        )}

        <View style={styles.field}>
          <Text style={styles.label}>Mobile Number</Text>
          <TextInput
            testID="auth-mobile-input"
            style={styles.input}
            placeholder="10-digit mobile number"
            placeholderTextColor={Colors.muted}
            value={mobile}
            onChangeText={(v) => setMobile(v.replace(/[^0-9]/g, ""))}
            keyboardType="number-pad"
            maxLength={15}
          />
        </View>

        <Text style={[styles.label, styles.pinLabel]}>
          {mode === "login" ? "Enter your 6-digit PIN" : "Choose a 6-digit PIN"}
        </Text>
        <PinDots pin={pin} />

        {error ? (
          <Text style={styles.error} testID="auth-error-text">
            {error}
          </Text>
        ) : null}

        <View style={styles.padWrap}>
          <PinPad pin={pin} onChange={setPin} />
        </View>

        <Pressable
          testID="auth-submit-button"
          style={[styles.submit, !canSubmit && styles.submitDisabled]}
          onPress={handleSubmit}
          disabled={!canSubmit || submitting}
        >
          {submitting ? (
            <ActivityIndicator color={Colors.onBrandPrimary} />
          ) : (
            <Text style={styles.submitText}>
              {mode === "login" ? "Unlock" : "Create Account"}
            </Text>
          )}
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.surface },
  hero: { height: 210 },
  heroOverlay: {
    flex: 1,
    paddingHorizontal: Spacing.xl,
    justifyContent: "flex-end",
    paddingBottom: Spacing.xl,
  },
  logoRow: {
    position: "absolute",
    top: 56,
    left: Spacing.xl,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  logoBadge: {
    width: 34,
    height: 34,
    borderRadius: Radius.md,
    backgroundColor: Colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
  },
  logoText: {
    fontFamily: Fonts.display,
    fontSize: 18,
    color: "#FFFFFF",
  },
  heroTitle: {
    fontFamily: Fonts.display,
    fontSize: 28,
    color: "#FFFFFF",
  },
  heroSubtitle: {
    fontSize: 14,
    color: "rgba(255,255,255,0.85)",
    marginTop: Spacing.xs,
  },
  body: { flex: 1, paddingHorizontal: Spacing.xl },
  tabRow: {
    flexDirection: "row",
    backgroundColor: Colors.surfaceTertiary,
    borderRadius: Radius.pill,
    padding: 4,
    marginTop: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  tab: {
    flex: 1,
    paddingVertical: Spacing.sm + 2,
    borderRadius: Radius.pill,
    alignItems: "center",
  },
  tabActive: { backgroundColor: Colors.brandPrimary },
  tabText: {
    fontSize: 14,
    fontFamily: Fonts.displayMedium,
    color: Colors.onSurfaceTertiary,
  },
  tabTextActive: { color: Colors.onBrandPrimary },
  field: { marginBottom: Spacing.md },
  label: {
    fontSize: 13,
    fontFamily: Fonts.displayMedium,
    color: Colors.onSurfaceTertiary,
    marginBottom: 6,
  },
  pinLabel: { textAlign: "center", marginTop: Spacing.sm, marginBottom: Spacing.md },
  input: {
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 14,
    fontSize: 16,
    color: Colors.onSurface,
  },
  error: {
    color: Colors.error,
    textAlign: "center",
    marginTop: Spacing.md,
    fontSize: 13,
  },
  padWrap: { marginTop: Spacing.lg },
  submit: {
    backgroundColor: Colors.brandPrimary,
    borderRadius: Radius.pill,
    paddingVertical: 16,
    alignItems: "center",
    marginTop: Spacing.lg,
  },
  submitDisabled: { opacity: 0.4 },
  submitText: {
    color: Colors.onBrandPrimary,
    fontSize: 16,
    fontFamily: Fonts.display,
  },
});
