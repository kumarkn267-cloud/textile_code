import React, { useState, useCallback, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  Pressable,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { api, Sale } from "@/src/api/client";
import { formatCurrency, formatDate } from "@/src/utils/format";
import { Colors, Spacing, Radius, Fonts } from "@/src/theme";

export default function Sales() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [sales, setSales] = useState<Sale[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setError("");
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : "";
      const data = await api.get<Sale[]>(`/sales${qs}`);
      setSales(data);
    } catch (e: any) {
      setError(e?.message || "Failed to load sales.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [search]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useEffect(() => {
    const t = setTimeout(load, 350);
    return () => clearTimeout(t);
  }, [search, load]);

  const renderItem = ({ item }: { item: Sale }) => {
    const total = item.sold_price * item.quantity;
    const profit = (item.sold_price - item.actual_price) * item.quantity;
    return (
      <Pressable
        style={styles.card}
        onPress={() => router.push(`/sale-form?id=${item.id}`)}
        testID={`sale-card-${item.sale_number}`}
      >
        <View style={styles.cardTop}>
          <Text style={styles.saleNumber}>
            {item.sale_number} · {item.po_number}
          </Text>
          <Text
            style={[
              styles.profitTag,
              { color: profit >= 0 ? Colors.success : Colors.error },
            ]}
          >
            {profit >= 0 ? "+" : ""}
            {formatCurrency(profit)}
          </Text>
        </View>
        <Text style={styles.productName} numberOfLines={1}>
          {item.product_name}
        </Text>
        <Text style={styles.customer} numberOfLines={1}>
          <Ionicons name="person-outline" size={12} color={Colors.muted} />{" "}
          {item.customer_name || "Walk-in customer"}
        </Text>
        <View style={styles.cardBottom}>
          <View>
            <Text style={styles.metaLabel}>Qty</Text>
            <Text style={styles.metaValue}>{item.quantity}</Text>
          </View>
          <View>
            <Text style={styles.metaLabel}>Sold @</Text>
            <Text style={styles.metaValue}>{formatCurrency(item.sold_price)}</Text>
          </View>
          <View>
            <Text style={styles.metaLabel}>Total</Text>
            <Text style={styles.metaValue}>{formatCurrency(total)}</Text>
          </View>
          <View style={{ alignItems: "flex-end", flex: 1 }}>
            <Text style={styles.metaLabel}>Sold On</Text>
            <Text style={styles.metaValue}>{formatDate(item.sale_date)}</Text>
          </View>
        </View>
      </Pressable>
    );
  };

  return (
    <View style={styles.container}>
      <View style={[styles.stickyHeader, { paddingTop: insets.top + Spacing.md }]}>
        <Text style={styles.title}>Items Sold</Text>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={18} color={Colors.muted} />
          <TextInput
            testID="sales-search-input"
            style={styles.searchInput}
            placeholder="Search product, customer..."
            placeholderTextColor={Colors.muted}
            value={search}
            onChangeText={setSearch}
          />
          {search ? (
            <Pressable onPress={() => setSearch("")} testID="sales-search-clear">
              <Ionicons name="close-circle" size={18} color={Colors.muted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {loading ? (
        <View style={styles.center} testID="sales-loading">
          <ActivityIndicator size="large" color={Colors.brandPrimary} />
        </View>
      ) : error ? (
        <View style={styles.center} testID="sales-error">
          <Text style={styles.errorText}>{error}</Text>
          <Pressable style={styles.retryBtn} onPress={load} testID="sales-retry-button">
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={sales}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={{
            paddingHorizontal: Spacing.xl,
            paddingBottom: 160,
            paddingTop: Spacing.md,
            flexGrow: 1,
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
              tintColor={Colors.brandPrimary}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyBox} testID="sales-empty">
              <Ionicons name="pricetags-outline" size={48} color={Colors.borderStrong} />
              <Text style={styles.emptyTitle}>No sales recorded yet</Text>
              <Text style={styles.emptySub}>
                {search
                  ? "Try adjusting your search"
                  : "Tap + to record your first sale"}
              </Text>
            </View>
          }
        />
      )}

      <Pressable
        testID="add-sale-fab"
        style={[styles.fab, { bottom: insets.bottom + 96 }]}
        onPress={() => router.push("/sale-form")}
      >
        <Ionicons name="add" size={28} color={Colors.onBrandPrimary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.surface },
  stickyHeader: {
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.md,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  title: {
    fontSize: 24,
    fontFamily: Fonts.display,
    color: Colors.onSurface,
    marginBottom: Spacing.md,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.lg,
    height: 46,
    gap: Spacing.sm,
  },
  searchInput: { flex: 1, fontSize: 14, color: Colors.onSurface },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  errorText: { color: Colors.error, marginBottom: Spacing.md },
  retryBtn: {
    backgroundColor: Colors.brandPrimary,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.pill,
  },
  retryText: { color: Colors.onBrandPrimary, fontFamily: Fonts.displayMedium },
  card: {
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
  },
  cardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.xs,
  },
  saleNumber: {
    fontSize: 12,
    fontFamily: Fonts.displayMedium,
    color: Colors.brandPrimary,
    letterSpacing: 0.5,
  },
  profitTag: { fontSize: 13, fontFamily: Fonts.display },
  productName: {
    fontSize: 16,
    fontFamily: Fonts.display,
    color: Colors.onSurface,
  },
  customer: { fontSize: 12, color: Colors.muted, marginTop: 2, marginBottom: Spacing.md },
  cardBottom: {
    flexDirection: "row",
    gap: Spacing.xl,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: Spacing.md,
  },
  metaLabel: { fontSize: 10, color: Colors.muted, textTransform: "uppercase", letterSpacing: 0.5 },
  metaValue: { fontSize: 13, fontFamily: Fonts.displayMedium, color: Colors.onSurface, marginTop: 2 },
  emptyBox: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.xxxl,
  },
  emptyTitle: { fontSize: 16, fontFamily: Fonts.display, color: Colors.onSurface },
  emptySub: { fontSize: 13, color: Colors.muted, textAlign: "center" },
  fab: {
    position: "absolute",
    right: Spacing.xl,
    width: 58,
    height: 58,
    borderRadius: Radius.pill,
    backgroundColor: Colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: Colors.brandSecondary,
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
});
