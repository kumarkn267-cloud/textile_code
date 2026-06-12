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

import { api, PurchaseOrder } from "@/src/api/client";
import { formatCurrency, formatDate, todayISO } from "@/src/utils/format";
import { Colors, Spacing, Radius, Fonts } from "@/src/theme";

type StatusFilter = "all" | "in_stock" | "sold";
type DateFilter = "all" | "month" | "30days";

const STATUS_FILTERS: { key: StatusFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "in_stock", label: "In Stock" },
  { key: "sold", label: "Sold" },
];

const DATE_FILTERS: { key: DateFilter; label: string }[] = [
  { key: "all", label: "All Time" },
  { key: "month", label: "This Month" },
  { key: "30days", label: "Last 30 Days" },
];

export default function Orders() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [dateFilter, setDateFilter] = useState<DateFilter>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setError("");
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (dateFilter === "month") {
        const today = todayISO();
        params.set("from_date", today.slice(0, 8) + "01");
      } else if (dateFilter === "30days") {
        const d = new Date();
        d.setDate(d.getDate() - 30);
        const m = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        params.set("from_date", `${d.getFullYear()}-${m}-${day}`);
      }
      const qs = params.toString();
      const data = await api.get<PurchaseOrder[]>(
        `/purchase-orders${qs ? `?${qs}` : ""}`,
      );
      setOrders(data);
    } catch (e: any) {
      setError(e?.message || "Failed to load purchase orders.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [search, statusFilter, dateFilter]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useEffect(() => {
    const t = setTimeout(load, 350);
    return () => clearTimeout(t);
  }, [search, statusFilter, dateFilter, load]);

  const renderItem = ({ item }: { item: PurchaseOrder }) => {
    const fullySold = item.sold_quantity >= item.quantity;
    const partial = item.sold_quantity > 0 && !fullySold;
    return (
      <Pressable
        style={styles.card}
        onPress={() => router.push(`/po/${item.id}`)}
        testID={`po-card-${item.po_number}`}
      >
        <View style={styles.cardTop}>
          <Text style={styles.poNumber}>{item.po_number}</Text>
          <View
            style={[
              styles.badge,
              fullySold ? styles.badgeSold : partial ? styles.badgePartial : styles.badgeStock,
            ]}
          >
            <Text
              style={[
                styles.badgeText,
                { color: fullySold ? Colors.success : Colors.onBrandTertiary },
              ]}
            >
              {fullySold
                ? "SOLD"
                : partial
                  ? `PARTIAL ${item.sold_quantity}/${item.quantity}`
                  : "IN STOCK"}
            </Text>
          </View>
        </View>
        <Text style={styles.productName} numberOfLines={1}>
          {item.product_name}
        </Text>
        <Text style={styles.supplier} numberOfLines={1}>
          <Ionicons name="business-outline" size={12} color={Colors.muted} />{" "}
          {item.supplier_name}
        </Text>
        <View style={styles.cardBottom}>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Qty</Text>
            <Text style={styles.metaValue}>{item.quantity}</Text>
          </View>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Cost</Text>
            <Text style={styles.metaValue}>{formatCurrency(item.actual_price)}</Text>
          </View>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Sell @</Text>
            <Text style={styles.metaValue}>
              {item.selling_price != null
                ? formatCurrency(item.selling_price)
                : formatCurrency(item.mrp_price)}
            </Text>
          </View>
          <View style={[styles.metaItem, { alignItems: "flex-end", flex: 1 }]}>
            <Text style={styles.metaLabel}>Purchased</Text>
            <Text style={styles.metaValue}>{formatDate(item.purchase_date)}</Text>
          </View>
        </View>
      </Pressable>
    );
  };

  return (
    <View style={styles.container}>
      <View style={[styles.stickyHeader, { paddingTop: insets.top + Spacing.md }]}>
        <Text style={styles.title}>Purchase Orders</Text>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={18} color={Colors.muted} />
          <TextInput
            testID="orders-search-input"
            style={styles.searchInput}
            placeholder="Search PO, product, supplier..."
            placeholderTextColor={Colors.muted}
            value={search}
            onChangeText={setSearch}
          />
          {search ? (
            <Pressable onPress={() => setSearch("")} testID="orders-search-clear">
              <Ionicons name="close-circle" size={18} color={Colors.muted} />
            </Pressable>
          ) : null}
        </View>
        <View style={styles.chipRow}>
          {STATUS_FILTERS.map((f) => (
            <Pressable
              key={f.key}
              testID={`filter-status-${f.key}`}
              style={[styles.chip, statusFilter === f.key && styles.chipActive]}
              onPress={() => setStatusFilter(f.key)}
            >
              <Text
                style={[styles.chipText, statusFilter === f.key && styles.chipTextActive]}
              >
                {f.label}
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.chipRow}>
          {DATE_FILTERS.map((f) => (
            <Pressable
              key={f.key}
              testID={`filter-date-${f.key}`}
              style={[styles.chipOutline, dateFilter === f.key && styles.chipOutlineActive]}
              onPress={() => setDateFilter(f.key)}
            >
              <Text
                style={[
                  styles.chipOutlineText,
                  dateFilter === f.key && styles.chipOutlineTextActive,
                ]}
              >
                {f.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {loading ? (
        <View style={styles.center} testID="orders-loading">
          <ActivityIndicator size="large" color={Colors.brandPrimary} />
        </View>
      ) : error ? (
        <View style={styles.center} testID="orders-error">
          <Text style={styles.errorText}>{error}</Text>
          <Pressable style={styles.retryBtn} onPress={load} testID="orders-retry-button">
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={orders}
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
            <View style={styles.emptyBox} testID="orders-empty">
              <Ionicons name="file-tray-outline" size={48} color={Colors.borderStrong} />
              <Text style={styles.emptyTitle}>No Purchase Orders found</Text>
              <Text style={styles.emptySub}>
                {search || statusFilter !== "all" || dateFilter !== "all"
                  ? "Try adjusting your search or filters"
                  : "Create your first PO to get started"}
              </Text>
            </View>
          }
        />
      )}

      <Pressable
        testID="add-po-fab"
        style={[styles.fab, { bottom: insets.bottom + 96 }]}
        onPress={() => router.push("/po-form")}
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
    marginBottom: Spacing.md,
  },
  searchInput: { flex: 1, fontSize: 14, color: Colors.onSurface },
  chipRow: { flexDirection: "row", gap: Spacing.sm, marginBottom: Spacing.sm },
  chip: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surfaceTertiary,
  },
  chipActive: { backgroundColor: Colors.brandPrimary },
  chipText: { fontSize: 13, color: Colors.onSurfaceTertiary, fontFamily: Fonts.displayMedium },
  chipTextActive: { color: Colors.onBrandPrimary },
  chipOutline: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipOutlineActive: {
    borderColor: Colors.brandPrimary,
    backgroundColor: Colors.brandTertiary,
  },
  chipOutlineText: { fontSize: 12, color: Colors.muted },
  chipOutlineTextActive: { color: Colors.onBrandTertiary, fontFamily: Fonts.displayMedium },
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
  poNumber: {
    fontSize: 12,
    fontFamily: Fonts.displayMedium,
    color: Colors.brandPrimary,
    letterSpacing: 0.5,
  },
  badge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.sm,
  },
  badgeSold: { backgroundColor: Colors.successTint },
  badgePartial: { backgroundColor: "#FFE9C2" },
  badgeStock: { backgroundColor: Colors.brandTertiary },
  badgeText: { fontSize: 10, fontFamily: Fonts.displayMedium, letterSpacing: 0.8 },
  productName: {
    fontSize: 16,
    fontFamily: Fonts.display,
    color: Colors.onSurface,
  },
  supplier: { fontSize: 12, color: Colors.muted, marginTop: 2, marginBottom: Spacing.md },
  cardBottom: {
    flexDirection: "row",
    gap: Spacing.xl,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: Spacing.md,
  },
  metaItem: {},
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
