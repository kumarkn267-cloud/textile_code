import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
} from "react-native";
import { useRouter, useLocalSearchParams, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { api, PurchaseOrder } from "@/src/api/client";
import { formatCurrency, formatDate } from "@/src/utils/format";
import { Colors, Spacing, Radius, Fonts } from "@/src/theme";

export default function PODetail() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [po, setPo] = useState<PurchaseOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      setError("");
      const data = await api.get<PurchaseOrder>(`/purchase-orders/${id}`);
      setPo(data);
    } catch (e: any) {
      setError(e?.message || "Failed to load purchase order.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const handleDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await api.delete(`/purchase-orders/${id}`);
      router.back();
    } catch (e: any) {
      setError(e?.message || "Failed to delete.");
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.centerFull} testID="po-detail-loading">
        <ActivityIndicator size="large" color={Colors.brandPrimary} />
      </View>
    );
  }

  if (!po) {
    return (
      <View style={styles.centerFull} testID="po-detail-error">
        <Text style={styles.errorText}>{error || "Not found."}</Text>
        <Pressable
          style={styles.backCta}
          onPress={() => router.back()}
          testID="po-detail-error-back"
        >
          <Text style={styles.backCtaText}>Go Back</Text>
        </Pressable>
      </View>
    );
  }

  const fullySold = po.sold_quantity >= po.quantity;
  const partial = po.sold_quantity > 0 && !fullySold;
  const remaining = po.quantity - po.sold_quantity;
  const totalCost = po.actual_price * po.quantity;
  const sellAt = po.selling_price ?? po.mrp_price;
  const marginPerPiece = sellAt - po.actual_price;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}>
        <View style={[styles.hero, { paddingTop: insets.top + Spacing.md }]}>
          <View style={styles.heroTopRow}>
            <Pressable
              testID="po-detail-back-button"
              onPress={() => router.back()}
              style={styles.backBtn}
            >
              <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
            </Pressable>
            <View
              style={[
                styles.badge,
                fullySold ? styles.badgeSold : partial ? styles.badgePartial : styles.badgeStock,
              ]}
            >
              <Text style={styles.badgeText}>
                {fullySold ? "SOLD" : partial ? "PARTIALLY SOLD" : "IN STOCK"}
              </Text>
            </View>
          </View>
          <Text style={styles.poNumber} testID="po-detail-number">
            {po.po_number}
          </Text>
          <Text style={styles.productName} testID="po-detail-product">
            {po.product_name}
          </Text>
          <Text style={styles.heroMeta}>
            {po.quantity} pieces · {po.supplier_name}
          </Text>
        </View>

        <View style={styles.body}>
          <Text style={styles.sectionTitle}>Stock</Text>
          <View style={styles.stockRow} testID="po-detail-stock">
            <View style={styles.stockCell}>
              <Text style={styles.stockValue}>{po.quantity}</Text>
              <Text style={styles.stockLabel}>Purchased</Text>
            </View>
            <View style={styles.stockDivider} />
            <View style={styles.stockCell}>
              <Text style={[styles.stockValue, { color: Colors.success }]} testID="po-detail-sold-qty">
                {po.sold_quantity}
              </Text>
              <Text style={styles.stockLabel}>Sold</Text>
            </View>
            <View style={styles.stockDivider} />
            <View style={styles.stockCell}>
              <Text
                style={[styles.stockValue, { color: remaining > 0 ? Colors.brandPrimary : Colors.muted }]}
                testID="po-detail-remaining-qty"
              >
                {remaining}
              </Text>
              <Text style={styles.stockLabel}>In Stock</Text>
            </View>
          </View>

          <Text style={styles.sectionTitle}>Financials</Text>
          <View style={styles.section} testID="po-detail-financials">
            <View style={styles.lineRow}>
              <Text style={styles.lineLabel}>Actual Price (per piece)</Text>
              <Text style={styles.lineValue}>{formatCurrency(po.actual_price)}</Text>
            </View>
            <View style={styles.lineRow}>
              <Text style={styles.lineLabel}>MRP Price (per piece)</Text>
              <Text style={styles.lineValue}>{formatCurrency(po.mrp_price)}</Text>
            </View>
            <View style={styles.lineRow}>
              <Text style={styles.lineLabel}>Selling Price (per piece)</Text>
              <Text style={styles.lineValue} testID="po-detail-selling-price">
                {po.selling_price != null ? formatCurrency(po.selling_price) : "—"}
              </Text>
            </View>
            <View style={styles.lineRow}>
              <Text style={styles.lineLabel}>Total Purchase Cost</Text>
              <Text style={styles.lineValue} testID="po-detail-total-cost">
                {formatCurrency(totalCost)}
              </Text>
            </View>
            <View style={styles.lineRow}>
              <Text style={styles.lineLabel}>Date of Purchase</Text>
              <Text style={styles.lineValue}>{formatDate(po.purchase_date)}</Text>
            </View>
            <View style={[styles.lineRow, styles.profitRow]}>
              <Text style={[styles.lineLabel, { color: Colors.onBrandTertiary }]}>
                Margin per piece
              </Text>
              <Text
                style={[
                  styles.profitValue,
                  { color: marginPerPiece >= 0 ? Colors.success : Colors.error },
                ]}
                testID="po-detail-margin"
              >
                {formatCurrency(marginPerPiece)}
              </Text>
            </View>
          </View>

          {remaining > 0 && (
            <Pressable
              testID="po-record-sale-button"
              style={styles.sellBtn}
              onPress={() => router.push(`/sale-form?po_id=${po.id}`)}
            >
              <Ionicons name="pricetags-outline" size={18} color={Colors.onBrandPrimary} />
              <Text style={styles.sellBtnText}>Record a Sale</Text>
            </Pressable>
          )}

          {error ? (
            <Text style={styles.inlineError} testID="po-detail-action-error">
              {error}
            </Text>
          ) : null}

          {confirmDelete ? (
            <View style={styles.confirmBox} testID="po-delete-confirm-box">
              <Text style={styles.confirmText}>Delete this purchase order?</Text>
              <View style={styles.confirmRow}>
                <Pressable
                  testID="po-delete-cancel"
                  style={styles.cancelBtn}
                  onPress={() => setConfirmDelete(false)}
                >
                  <Text style={styles.cancelText}>Cancel</Text>
                </Pressable>
                <Pressable
                  testID="po-delete-confirm"
                  style={styles.deleteConfirmBtn}
                  onPress={handleDelete}
                >
                  {deleting ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.deleteConfirmText}>Delete</Text>
                  )}
                </Pressable>
              </View>
            </View>
          ) : (
            <Pressable
              testID="po-delete-button"
              style={styles.deleteBtn}
              onPress={() => setConfirmDelete(true)}
            >
              <Ionicons name="trash-outline" size={18} color={Colors.error} />
              <Text style={styles.deleteText}>Delete Purchase Order</Text>
            </Pressable>
          )}
        </View>
      </ScrollView>

      <Pressable
        testID="po-edit-fab"
        style={[styles.editFab, { bottom: insets.bottom + Spacing.xl }]}
        onPress={() => router.push(`/po-form?id=${po.id}`)}
      >
        <Ionicons name="create-outline" size={20} color={Colors.onBrandPrimary} />
        <Text style={styles.editFabText}>Edit</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.surface },
  centerFull: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.surface,
    gap: Spacing.md,
  },
  errorText: { color: Colors.error },
  backCta: {
    backgroundColor: Colors.brandPrimary,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.pill,
  },
  backCtaText: { color: Colors.onBrandPrimary, fontFamily: Fonts.displayMedium },
  hero: {
    backgroundColor: Colors.surfaceInverse,
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.xl,
    borderBottomLeftRadius: Radius.lg + 8,
    borderBottomRightRadius: Radius.lg + 8,
  },
  heroTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.xl,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: Radius.pill,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
    borderRadius: Radius.pill,
  },
  badgeSold: { backgroundColor: Colors.success },
  badgePartial: { backgroundColor: "#C77800" },
  badgeStock: { backgroundColor: Colors.brand },
  badgeText: {
    fontSize: 11,
    color: "#FFFFFF",
    fontFamily: Fonts.displayMedium,
    letterSpacing: 1,
  },
  poNumber: {
    fontSize: 13,
    color: "#FFD9A8",
    fontFamily: Fonts.displayMedium,
    letterSpacing: 1,
  },
  productName: {
    fontSize: 28,
    fontFamily: Fonts.display,
    color: "#FFFFFF",
    marginTop: Spacing.xs,
  },
  heroMeta: { fontSize: 14, color: "rgba(255,255,255,0.7)", marginTop: Spacing.xs },
  body: { padding: Spacing.xl },
  sectionTitle: {
    fontSize: 15,
    fontFamily: Fonts.display,
    color: Colors.onSurface,
    marginBottom: Spacing.sm,
    marginTop: Spacing.sm,
  },
  stockRow: {
    flexDirection: "row",
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  stockCell: { flex: 1, alignItems: "center" },
  stockDivider: { width: 1, backgroundColor: Colors.border },
  stockValue: { fontSize: 20, fontFamily: Fonts.display, color: Colors.onSurface },
  stockLabel: { fontSize: 11, color: Colors.muted, marginTop: 2 },
  section: {
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  lineRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: Spacing.sm + 2,
  },
  lineLabel: { fontSize: 13, color: Colors.muted },
  lineValue: { fontSize: 14, fontFamily: Fonts.displayMedium, color: Colors.onSurface },
  profitRow: {
    backgroundColor: Colors.brandTertiary,
    marginHorizontal: -Spacing.lg,
    marginBottom: -Spacing.lg,
    paddingHorizontal: Spacing.lg,
    borderBottomLeftRadius: Radius.lg - 1,
    borderBottomRightRadius: Radius.lg - 1,
    marginTop: Spacing.sm,
  },
  profitValue: { fontSize: 18, fontFamily: Fonts.display },
  sellBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    backgroundColor: Colors.brandSecondary,
    borderRadius: Radius.pill,
    paddingVertical: 15,
    marginBottom: Spacing.lg,
  },
  sellBtnText: {
    color: Colors.onBrandPrimary,
    fontSize: 15,
    fontFamily: Fonts.display,
  },
  inlineError: {
    color: Colors.error,
    textAlign: "center",
    marginBottom: Spacing.md,
    fontSize: 13,
  },
  deleteBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    borderRadius: Radius.md,
    backgroundColor: Colors.errorTint,
  },
  deleteText: { color: Colors.error, fontFamily: Fonts.displayMedium, fontSize: 14 },
  confirmBox: {
    backgroundColor: Colors.errorTint,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
  },
  confirmText: {
    fontSize: 14,
    fontFamily: Fonts.displayMedium,
    color: Colors.error,
    textAlign: "center",
    marginBottom: Spacing.md,
  },
  confirmRow: { flexDirection: "row", gap: Spacing.md },
  cancelBtn: {
    flex: 1,
    paddingVertical: Spacing.md,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surfaceSecondary,
    alignItems: "center",
  },
  cancelText: { color: Colors.onSurface, fontFamily: Fonts.displayMedium },
  deleteConfirmBtn: {
    flex: 1,
    paddingVertical: Spacing.md,
    borderRadius: Radius.pill,
    backgroundColor: Colors.error,
    alignItems: "center",
  },
  deleteConfirmText: { color: "#FFFFFF", fontFamily: Fonts.displayMedium },
  editFab: {
    position: "absolute",
    right: Spacing.xl,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    backgroundColor: Colors.brandPrimary,
    paddingHorizontal: Spacing.xl,
    paddingVertical: 14,
    borderRadius: Radius.pill,
    shadowColor: Colors.brandSecondary,
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  editFabText: {
    color: Colors.onBrandPrimary,
    fontSize: 15,
    fontFamily: Fonts.display,
  },
});
