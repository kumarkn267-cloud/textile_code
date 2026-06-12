import React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

import { Colors, Radius, Fonts } from "@/src/theme";

interface PinPadProps {
  pin: string;
  onChange: (pin: string) => void;
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"];

export const PinDots: React.FC<{ pin: string }> = ({ pin }) => (
  <View style={styles.dotsRow} testID="pin-dots-row">
    {Array.from({ length: 6 }).map((_, i) => (
      <View
        key={i}
        testID={`pin-box-${i}`}
        style={[
          styles.dotBox,
          i < pin.length && styles.dotBoxFilled,
          i === pin.length && styles.dotBoxActive,
        ]}
      >
        {i < pin.length ? <View style={styles.dotInner} /> : null}
      </View>
    ))}
  </View>
);

export const PinPad: React.FC<PinPadProps> = ({ pin, onChange }) => {
  const press = (key: string) => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    if (key === "del") {
      onChange(pin.slice(0, -1));
    } else if (key && pin.length < 6) {
      onChange(pin + key);
    }
  };

  return (
    <View style={styles.pad} testID="pin-keypad">
      {KEYS.map((key, idx) =>
        key === "" ? (
          <View key={idx} style={styles.key} />
        ) : (
          <Pressable
            key={idx}
            testID={key === "del" ? "pin-key-del" : `pin-key-${key}`}
            style={({ pressed }) => [styles.key, pressed && styles.keyPressed]}
            onPress={() => press(key)}
          >
            {key === "del" ? (
              <Ionicons name="backspace-outline" size={26} color={Colors.onSurface} />
            ) : (
              <Text style={styles.keyText}>{key}</Text>
            )}
          </Pressable>
        ),
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  dotsRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 10,
  },
  dotBox: {
    width: 44,
    height: 52,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  dotBoxFilled: {
    borderColor: Colors.brandPrimary,
    backgroundColor: Colors.brandTertiary,
  },
  dotBoxActive: {
    borderColor: Colors.brandPrimary,
  },
  dotInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: Colors.brandPrimary,
  },
  pad: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
  },
  key: {
    width: "30%",
    marginHorizontal: "1.5%",
    marginVertical: 6,
    height: 60,
    borderRadius: Radius.lg,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.surfaceSecondary,
  },
  keyPressed: {
    backgroundColor: Colors.brandTertiary,
  },
  keyText: {
    fontSize: 24,
    fontFamily: Fonts.displayMedium,
    color: Colors.onSurface,
  },
});
