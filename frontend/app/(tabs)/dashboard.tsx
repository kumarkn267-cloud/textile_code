import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Pressable,
  ActivityIndicator,
} from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { api, DashboardStats, MonthlyStat, PurchaseOrder, Sale } from "@/src/api/client";
import { useAuth } from "@/src/context/AuthContext";
import { formatCurrency, formatDate } from "@/src/utils/format";
import { Colors, Spacing, Radius, Fonts } from "@/src/theme";

export default function Dashboard() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [monthly, setMonthly] = useState<MonthlyStat[]>([]);
  const [recentPos, setRecentPos] = useState<PurchaseOrder[]>([]);
  const [recentSales, setRecentSales] = useState<Sale[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setError("");
      const [s, m, pos, sales] = await Promise.all([
        api.get<DashboardStats>("/dashboard/stats"),
        api.get<MonthlyStat[]>("/dashboard/monthly"),
        api.get<PurchaseOrder[]>("/purchase-orders"),
        api.get<Sale[]>("/sales"),
      ]);
      setStats(s);
      setMonthly(m);
      setRecentPos(pos.slice(0, 3));
      setRecentSales(sales.slice(0, 3));
    } catch (e: any) {
      setError(e?.message || "Failed to load metrics.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const handleLogout = async () => {
    await logout();
    router.replace("/auth");
  };

  const profitPositive = (stats?.net_profit ?? 0) >= 0;

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + Spacing.lg,
          paddingHorizontal: Spacing.xl,
          paddingBottom: 110,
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
      >
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.greeting}>Namaste,</Text>
            <Text style={styles.userName} testID="dashboard-user-name">
              {user?.name || "Trader"}
            </Text>
          </View>
          <Pressable
            testID="logout-button"
            style={styles.logoutBtn}
            onPress={handleLogout}
          >
            <Ionicons name="log-out-outline" size={22} color={Colors.brandSecondary} />
          </Pressable>
        </View>

        {loading ? (
          <View style={styles.center} testID="dashboard-loading">
            <ActivityIndicator size="large" color={Colors.brandPrimary} />
          </View>
        ) : error ? (
          <View style={styles.center} testID="dashboard-error">
            <Text style={styles.errorText}>{error}</Text>
            <Pressable style={styles.retryBtn} onPress={load} testID="dashboard-retry-button">
              <Text style={styles.retryText}>Retry</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View
              style={[
                styles.profitCard,
                { backgroundColor: profitPositive ? Colors.surfaceInverse : Colors.errorTint },
              ]}
              testID="dashboard-profit-card"
            >
              <Text
                style={[
                  styles.profitLabel,
                  { color: profitPositive ? "rgba(255,255,255,0.7)" : Colors.error },
                ]}
              >
                NET PROFIT
              </Text>
              <Text
                style={[
                  styles.profitValue,
                  { color: profitPositive ? "#FFD9A8" : Colors.error },
                ]}
                testID="dashboard-net-profit"
              >
                {formatCurrency(stats?.net_profit ?? 0)}
              </Text>
              <Text
                style={[
                  styles.profitSub,
                  { color: profitPositive ? "rgba(255,255,255,0.6)" : Colors.error },
                ]}
              >
                from {stats?.sold_items ?? 0} items sold
              </Text>
            </View>

            <View style={styles.kpiRow}>
              <View style={[styles.kpiCard, { backgroundColor: Colors.brandTertiary }]} testID="dashboard-purchases-card">
                <Ionicons name="cart-outline" size={20} color={Colors.onBrandTertiary} />
                <Text style={styles.kpiValue}>
                  {formatCurrency(stats?.total_purchase_value ?? 0)}
                </Text>
                <Text style={styles.kpiLabel}>Total Purchases</Text>
              </View>
              <View style={[styles.kpiCard, { backgroundColor: Colors.successTint }]} testID="dashboard-sales-card">
                <Ionicons name="trending-up-outline" size={20} color={Colors.success} />
                <Text style={[styles.kpiValue, { color: Colors.success }]}>
                  {formatCurrency(stats?.total_sales_value ?? 0)}
                </Text>
                <Text style={styles.kpiLabel}>Total Sales</Text>
              </View>
            </View>

            <View style={styles.countRow}>
              <View style={styles.countItem} testID="dashboard-purchased-items">
                <Text style={styles.countValue}>{stats?.purchased_items ?? 0}</Text>
                <Text style={styles.countLabel}>Purchased</Text>
              </View>
              <View style={styles.countDivider} />
              <View style={styles.countItem} testID="dashboard-sold-items">
                <Text style={[styles.countValue, { color: Colors.success }]}>
                  {stats?.sold_items ?? 0}
                </Text>
                <Text style={styles.countLabel}>Sold</Text>
              </View>
              <View style={styles.countDivider} />
              <View style={styles.countItem} testID="dashboard-instock-items">
                <Text style={[styles.countValue, { color: Colors.brandPrimary }]}>
                  {stats?.in_stock_items ?? 0}
                </Text>
                <Text style={styles.countLabel}>In Stock</Text>
              </View>
              <View style={styles.countDivider} />
              <View style={styles.countItem} testID="dashboard-total-orders">
                <Text style={styles.countValue}>{stats?.total_orders ?? 0}</Text>
                <Text style={styles.countLabel}>POs</Text>
              </View>
            </View>

            {monthly.length > 0 && (
              <>
                <View style={styles.sectionRow}>
                  <Text style={styles.sectionTitle}>Monthly Summary</Text>
                </View>
                {monthly.map((m) => (
                  <View key={m.month} style={styles.monthCard} testID={`monthly-card-${m.month}`}>
                    <View style={styles.monthHeader}>
                      <Text style={styles.monthLabel}>{m.label}</Text>
                      <Text
                        style={[
                          styles.monthNet,
                          { color: m.net >= 0 ? Colors.success : Colors.error },
                        ]}
                        testID={`monthly-net-${m.month}`}
                      >
                        {m.net >= 0 ? "+" : ""}
                        {formatCurrency(m.net)}
                      </Text>
                    </View>
                    <View style={styles.monthGrid}>
                      <View style={styles.monthCell}>
                        <Text style={styles.monthCellLabel}>Investment</Text>
                        <Text style={styles.monthCellValue} testID={`monthly-investment-${m.month}`}>
                          {formatCurrency(m.investment)}
                        </Text>
                      </View>
                      <View style={styles.monthCell}>
                        <Text style={styles.monthCellLabel}>Sold Amount</Text>
                        <Text style={styles.monthCellValue} testID={`monthly-sold-${m.month}`}>
                          {formatCurrency(m.sold_amount)}
                        </Text>
                      </View>
                      <View style={styles.monthCell}>
                        <Text style={styles.monthCellLabel}>Profit</Text>
                        <Text style={[styles.monthCellValue, { color: Colors.success }]} testID={`monthly-profit-${m.month}`}>
                          {formatCurrency(m.profit)}
                        </Text>
                      </View>
                      <View style={styles.monthCell}>
                        <Text style={styles.monthCellLabel}>Loss</Text>
                        <Text
                          style={[
                            styles.monthCellValue,
                            { color: m.loss > 0 ? Colors.error : Colors.muted },
                          ]}
                          testID={`monthly-loss-${m.month}`}
                        >
                          {formatCurrency(m.loss)}
                        </Text>
                      </View>
                    </View>
                  </View>
                ))}
              </>
            )}

            <View style={styles.sectionRow}>
              <Text style={styles.sectionTitle}>Recent Purchases</Text>
              <Pressable onPress={() => router.push("/(tabs)/orders")} testID="dashboard-view-all-purchases">
                <Text style={styles.viewAll}>View all</Text>
              </Pressable>
            </View>

            {recentPos.length === 0 ? (
              <View style={styles.emptyBox} testID="dashboard-empty">
                <Ionicons name="cube-outline" size={36} color={Colors.borderStrong} />
                <Text style={styles.emptyText}>No purchase orders yet</Text>
                <Pressable
                  style={styles.emptyCta}
                  onPress={() => router.push("/po-form")}
                  testID="dashboard-add-first-po"
                >
                  <Text style={styles.emptyCtaText}>Add your first PO</Text>
                </Pressable>
              </View>
            ) : (
              recentPos.map((po) => (
                <Pressable
                  key={po.id}
                  style={styles.recentCard}
                  onPress={() => router.push(`/po/${po.id}`)}
                  testID={`recent-po-${po.po_number}`}
                >
                  <View style={styles.recentIcon}>
                    <Ionicons name="cube-outline" size={18} color={Colors.onBrandTertiary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.recentName} numberOfLines={1}>
                      {po.product_name}
                    </Text>
                    <Text style={styles.recentMeta}>
                      {po.po_number} · {po.quantity} pcs · {formatDate(po.purchase_date)}
                    </Text>
                  </View>
                  <Text style={styles.recentAmount}>
                    {formatCurrency(po.actual_price * po.quantity)}
                  </Text>
                </Pressable>
              ))
            )}

            <View style={styles.sectionRow}>
              <Text style={styles.sectionTitle}>Recent Sales</Text>
              <Pressable onPress={() => router.push("/(tabs)/sales")} testID="dashboard-view-all-sales">
                <Text style={styles.viewAll}>View all</Text>
              </Pressable>
            </View>

            {recentSales.length === 0 ? (
              <View style={styles.emptyBox} testID="dashboard-sales-empty">
                <Ionicons name="pricetags-outline" size={36} color={Colors.borderStrong} />
                <Text style={styles.emptyText}>No sales recorded yet</Text>
              </View>
            ) : (
              recentSales.map((sale) => (
                <Pressable
                  key={sale.id}
                  style={styles.recentCard}
                  onPress={() => router.push(`/sale-form?id=${sale.id}`)}
                  testID={`recent-sale-${sale.sale_number}`}
                >
                  <View style={[styles.recentIcon, { backgroundColor: Colors.successTint }]}>
                    <Ionicons name="pricetags-outline" size={18} color={Colors.success} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.recentName} numberOfLines={1}>
                      {sale.product_name}
                    </Text>
                    <Text style={styles.recentMeta}>
                      {sale.sale_number} · {sale.quantity} pcs · {formatDate(sale.sale_date)}
                    </Text>
                  </View>
                  <Text style={[styles.recentAmount, { color: Colors.success }]}>
                    {formatCurrency(sale.sold_price * sale.quantity)}
                  </Text>
                </Pressable>
              ))
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.surface },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.xl,
  },
  greeting: { fontSize: 14, color: Colors.muted },
  userName: {
    fontSize: 24,
    fontFamily: Fonts.display,
    color: Colors.onSurface,
  },
  logoutBtn: {
    width: 42,
    height: 42,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  center: { alignItems: "center", paddingVertical: Spacing.xxxl },
  errorText: { color: Colors.error, marginBottom: Spacing.md },
  retryBtn: {
    backgroundColor: Colors.brandPrimary,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.pill,
  },
  retryText: { color: Colors.onBrandPrimary, fontFamily: Fonts.displayMedium },
  profitCard: {
    borderRadius: Radius.lg,
    padding: Spacing.xl,
    marginBottom: Spacing.md,
  },
  profitLabel: { fontSize: 12, letterSpacing: 1.2, fontFamily: Fonts.displayMedium },
  profitValue: { fontSize: 36, fontFamily: Fonts.display, marginTop: Spacing.xs },
  profitSub: { fontSize: 13, marginTop: Spacing.xs },
  kpiRow: { flexDirection: "row", gap: Spacing.md, marginBottom: Spacing.md },
  kpiCard: {
    flex: 1,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    gap: Spacing.xs,
  },
  kpiValue: {
    fontSize: 18,
    fontFamily: Fonts.display,
    color: Colors.onBrandTertiary,
  },
  kpiLabel: { fontSize: 12, color: Colors.onSurfaceTertiary },
  countRow: {
    flexDirection: "row",
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: Spacing.lg,
    marginBottom: Spacing.xl,
  },
  countItem: { flex: 1, alignItems: "center" },
  countDivider: { width: 1, backgroundColor: Colors.border },
  countValue: { fontSize: 18, fontFamily: Fonts.display, color: Colors.onSurface },
  countLabel: { fontSize: 11, color: Colors.muted, marginTop: 2 },
  sectionRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    fontSize: 17,
    fontFamily: Fonts.display,
    color: Colors.onSurface,
  },
  viewAll: { fontSize: 13, color: Colors.brandPrimary, fontFamily: Fonts.displayMedium },
  monthCard: {
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
  },
  monthHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.md,
    paddingBottom: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  monthLabel: { fontSize: 15, fontFamily: Fonts.display, color: Colors.onSurface },
  monthNet: { fontSize: 15, fontFamily: Fonts.display },
  monthGrid: { flexDirection: "row", flexWrap: "wrap" },
  monthCell: { width: "50%", marginBottom: Spacing.sm },
  monthCellLabel: {
    fontSize: 11,
    color: Colors.muted,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  monthCellValue: {
    fontSize: 15,
    fontFamily: Fonts.displayMedium,
    color: Colors.onSurface,
    marginTop: 2,
  },
  emptyBox: {
    alignItems: "center",
    paddingVertical: Spacing.xxl,
    gap: Spacing.sm,
  },
  emptyText: { color: Colors.muted, fontSize: 14 },
  emptyCta: {
    marginTop: Spacing.sm,
    backgroundColor: Colors.brandPrimary,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: Radius.pill,
  },
  emptyCtaText: { color: Colors.onBrandPrimary, fontFamily: Fonts.displayMedium },
  recentCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    gap: Spacing.md,
  },
  recentIcon: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
    backgroundColor: Colors.brandTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  recentName: { fontSize: 14, fontFamily: Fonts.displayMedium, color: Colors.onSurface },
  recentMeta: { fontSize: 12, color: Colors.muted, marginTop: 1 },
  recentAmount: { fontSize: 14, fontFamily: Fonts.display, color: Colors.onSurface },
});
