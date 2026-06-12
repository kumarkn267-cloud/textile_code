import { Redirect } from "expo-router";
import { View, ActivityIndicator, StyleSheet } from "react-native";

import { useAuth } from "@/src/context/AuthContext";
import { Colors } from "@/src/theme";

export default function Index() {
  const { user, initializing } = useAuth();

  if (initializing) {
    return (
      <View style={styles.container} testID="splash-loading">
        <ActivityIndicator size="large" color={Colors.brandPrimary} />
      </View>
    );
  }

  return user ? <Redirect href="/(tabs)/dashboard" /> : <Redirect href="/auth" />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
});
