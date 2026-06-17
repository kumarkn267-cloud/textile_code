import React, { useState, useEffect, useMemo } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { api, PurchaseOrder, Sale, SalePayload } from "@/src/api/client";
import { formatCurrency, todayISO, isValidISODate } from "@/src/utils/format";
import { Colors, Spacing, Radius, Fonts } from "@/src/theme";

interface FieldErrors {
  [key: string]: string;
}

export default function SaleForm() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id, po_id } = useLocalSearchParams<{ id?: string; po_id?: string }>();
  const isEdit = !!id;

  const [pos, setPos] = useState<PurchaseOrder[]>([]);
  const [selectedPoId, setSelectedPoId] = useState<string>(po_id || "");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [editSale, setEditSale] = useState<Sale | null>(null);

  const [quantity, setQuantity] = useState("");
  const [soldPrice, setSoldPrice] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [saleDate, setSaleDate] = useState(todayISO());

  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const allPos = await api.get<PurchaseOrder[]>("/purchase-orders");
        setPos(allPos);
        if (!isEdit && po_id) {
          const preselected = allPos.find((p) => p.id === po_id);
          if (preselected?.selling_price != null) {
            setSoldPrice(String(preselected.selling_price));
          }
        }
        if (isEdit) {
          const sale = await api.get<Sale>(`/sales/${id}`);
          setEditSale(sale);
          setSelectedPoId(sale.po_id);
          setQuantity(String(sale.quantity));
          setSoldPrice(String(sale.sold_price));
          setCustomerName(sale.customer_name || "");
          setSaleDate(sale.sale_date);
        }
      } catch (e: any) {
        setApiError(e?.message || "Failed to load data.");
      } finally {
        setLoading(false);
      }
    })();
  }, [id, isEdit]);

  const selectedPo = useMemo(
    () => pos.find((p) => p.id === selectedPoId) || null,
    [pos, selectedPoId],
  );

  const remaining = useMemo(() => {
    if (!selectedPo) return 0;
    const base = selectedPo.quantity - selectedPo.sold_quantity;
    return isEdit && editSale?.po_id === selectedPo.id
      ? base + editSale.quantity
      : base;
  }, [selectedPo, isEdit, editSale]);

  const selectPo = (po: PurchaseOrder) => {
    setSelectedPoId(po.id);
    setPickerOpen(false);
    if (!isEdit && po.selling_price != null && !soldPrice) {
      setSoldPrice(String(po.selling_price));
    }
  };

  const validate = (): boolean => {
    const errs: FieldErrors = {};
    if (!selectedPo) errs.po = "Select a purchase order";
    const qty = parseInt(quantity, 10);
    if (!quantity || isNaN(qty) || qty <= 0) errs.quantity = "Enter a valid quantity";
    else if (selectedPo && qty > remaining)
      errs.quantity = `Only ${remaining} piece(s) in stock`;
    const sp = parseFloat(soldPrice);
    if (!soldPrice || isNaN(sp) || sp < 0) errs.soldPrice = "Enter a valid sold price";
    if (!isValidISODate(saleDate)) errs.saleDate = "Use format YYYY-MM-DD";
    else if (selectedPo && saleDate < selectedPo.purchase_date)
      errs.saleDate = "Sale date cannot be before purchase date";
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate() || submitting) return;
    setSubmitting(true);
    setApiError("");
    const payload: SalePayload = {
      po_id: selectedPoId,
      customer_name: customerName.trim() || null,
      quantity: parseInt(quantity, 10),
      sold_price: parseFloat(soldPrice),
      sale_date: saleDate,
    };
    try {
      if (isEdit) {
        await api.put(`/sales/${id}`, payload);
      } else {
        await api.post("/sales", payload);
      }
      router.back();
    } catch (e: any) {
      setApiError(e?.message || "Failed to save. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await api.delete(`/sales/${id}`);
      router.back();
    } catch (e: any) {
      setApiError(e?.message || "Failed to delete.");
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.centerFull} testID="sale-form-loading">
        <ActivityIndicator size="large" color={Colors.brandPrimary} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={[styles.header, { paddingTop: insets.top + Spacing.md }]}>
        <Pressable
          testID="sale-form-back-button"
          onPress={() => router.back()}
          style={styles.backBtn}
        >
          <Ionicons name="arrow-back" size={22} color={Colors.onSurface} />
        </Pressable>
        <Text style={styles.headerTitle}>
          {isEdit ? "Edit Sale" : "Record Sale"}
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.label}>Item (from Purchase Orders)</Text>
        <Pressable
          testID="sale-po-picker"
          style={[styles.pickerBtn, errors.po && styles.inputError]}
          onPress={() => setPickerOpen(!pickerOpen)}
        >
          {selectedPo ? (
            <View style={{ flex: 1 }}>
              <Text style={styles.pickerValue}>{selectedPo.product_name}</Text>
              <Text style={styles.pickerMeta}>
                {selectedPo.po_number} · {selectedPo.supplier_name} · {remaining} left
              </Text>
            </View>
          ) : (
            <Text style={styles.pickerPlaceholder}>Select purchased item...</Text>
          )}
          <Ionicons
            name={pickerOpen ? "chevron-up" : "chevron-down"}
            size={18}
            color={Colors.muted}
          />
        </Pressable>
        {errors.po ? <Text style={styles.fieldError}>{errors.po}</Text> : null}

        {pickerOpen && (
          <View style={styles.pickerList} testID="sale-po-picker-list">
            {pos.length === 0 ? (
              <Text style={styles.pickerEmpty}>
                No purchase orders yet. Add a purchase first.
              </Text>
            ) : (
              pos.map((po) => {
                const left =
                  po.quantity -
                  po.sold_quantity +
                  (isEdit && editSale?.po_id === po.id ? editSale.quantity : 0);
                const disabled = left <= 0;
                return (
                  <Pressable
                    key={po.id}
                    testID={`sale-po-option-${po.po_number}`}
                    style={[styles.pickerItem, disabled && { opacity: 0.4 }]}
                    onPress={() => !disabled && selectPo(po)}
                    disabled={disabled}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.pickerItemName}>{po.product_name}</Text>
                      <Text style={styles.pickerItemMeta}>
                        {po.po_number} · cost {formatCurrency(po.actual_price)}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.pickerItemStock,
                        { color: disabled ? Colors.error : Colors.success },
                      ]}
                    >
                      {disabled ? "Sold out" : `${left} left`}
                    </Text>
                  </Pressable>
                );
              })
            )}
          </View>
        )}

        <View style={styles.row}>
          <View style={styles.rowItem}>
            <Text style={styles.label}>Quantity</Text>
            <TextInput
              testID="sale-quantity-input"
              style={[styles.input, errors.quantity && styles.inputError]}
              placeholder="0"
              placeholderTextColor={Colors.muted}
              value={quantity}
              onChangeText={(v) => setQuantity(v.replace(/[^0-9]/g, ""))}
              keyboardType="numeric"
            />
            {errors.quantity ? (
              <Text style={styles.fieldError} testID="sale-quantity-error">
                {errors.quantity}
              </Text>
            ) : null}
          </View>
          <View style={styles.rowItem}>
            <Text style={styles.label}>Sold Price (₹)</Text>
            <TextInput
              testID="sale-price-input"
              style={[styles.input, errors.soldPrice && styles.inputError]}
              placeholder="0.00"
              placeholderTextColor={Colors.muted}
              value={soldPrice}
              onChangeText={(v) => setSoldPrice(v.replace(/[^0-9.]/g, ""))}
              keyboardType="decimal-pad"
            />
            {errors.soldPrice ? (
              <Text style={styles.fieldError}>{errors.soldPrice}</Text>
            ) : null}
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>
            Customer Name <Text style={styles.optional}>(optional)</Text>
          </Text>
          <TextInput
            testID="sale-customer-input"
            style={styles.input}
            placeholder="e.g. Geeta Boutique"
            placeholderTextColor={Colors.muted}
            value={customerName}
            onChangeText={setCustomerName}
          />
        </View>

        <View style={styles.field}>
          <View style={styles.dateLabelRow}>
            <Text style={styles.label}>Sale Date (YYYY-MM-DD)</Text>
            <Pressable onPress={() => setSaleDate(todayISO())} testID="sale-date-today">
              <Text style={styles.todayChip}>Today</Text>
            </Pressable>
          </View>
          <TextInput
            testID="sale-date-input"
            style={[styles.input, errors.saleDate && styles.inputError]}
            placeholder="2026-02-15"
            placeholderTextColor={Colors.muted}
            value={saleDate}
            onChangeText={setSaleDate}
          />
          {errors.saleDate ? (
            <Text style={styles.fieldError}>{errors.saleDate}</Text>
          ) : null}
        </View>

        {selectedPo && quantity && soldPrice ? (
          <View style={styles.previewBox} testID="sale-profit-preview">
            <Text style={styles.previewLabel}>Profit on this sale</Text>
            <Text
              style={[
                styles.previewValue,
                {
                  color:
                    (parseFloat(soldPrice) - selectedPo.actual_price) >= 0
                      ? Colors.success
                      : Colors.error,
                },
              ]}
            >
              {formatCurrency(
                (parseFloat(soldPrice || "0") - selectedPo.actual_price) *
                  parseInt(quantity || "0", 10),
              )}
            </Text>
          </View>
        ) : null}

        {apiError ? (
          <Text style={styles.apiError} testID="sale-form-api-error">
            {apiError}
          </Text>
        ) : null}

        {isEdit &&
          (confirmDelete ? (
            <View style={styles.confirmBox} testID="sale-delete-confirm-box">
              <Text style={styles.confirmText}>Delete this sale?</Text>
              <View style={styles.confirmRow}>
                <Pressable
                  testID="sale-delete-cancel"
                  style={styles.cancelBtn}
                  onPress={() => setConfirmDelete(false)}
                >
                  <Text style={styles.cancelText}>Cancel</Text>
                </Pressable>
                <Pressable
                  testID="sale-delete-confirm"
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
              testID="sale-delete-button"
              style={styles.deleteBtn}
              onPress={() => setConfirmDelete(true)}
            >
              <Ionicons name="trash-outline" size={18} color={Colors.error} />
              <Text style={styles.deleteText}>Delete Sale</Text>
            </Pressable>
          ))}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.lg }]}>
        <Pressable
          testID="sale-form-save-button"
          style={styles.saveBtn}
          onPress={handleSubmit}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator color={Colors.onBrandPrimary} />
          ) : (
            <Text style={styles.saveText}>
              {isEdit ? "Update Sale" : "Save Sale"}
            </Text>
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.surface },
  centerFull: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.surface,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: Fonts.display,
    color: Colors.onSurface,
  },
  body: { padding: Spacing.xl, paddingBottom: Spacing.xxxl },
  label: {
    fontSize: 13,
    fontFamily: Fonts.displayMedium,
    color: Colors.onSurfaceTertiary,
    marginBottom: 6,
  },
  optional: { color: Colors.muted, fontSize: 11 },
  field: { marginBottom: Spacing.lg },
  input: {
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 13,
    fontSize: 15,
    color: Colors.onSurface,
  },
  inputError: { borderColor: Colors.error },
  fieldError: { color: Colors.error, fontSize: 12, marginTop: 4, marginBottom: Spacing.sm },
  row: { flexDirection: "row", gap: Spacing.md, marginTop: Spacing.lg, marginBottom: Spacing.lg },
  rowItem: { flex: 1 },
  dateLabelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  todayChip: {
    fontSize: 12,
    color: Colors.brandPrimary,
    fontFamily: Fonts.displayMedium,
  },
  pickerBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 13,
    gap: Spacing.sm,
  },
  pickerValue: { fontSize: 15, fontFamily: Fonts.displayMedium, color: Colors.onSurface },
  pickerMeta: { fontSize: 12, color: Colors.muted, marginTop: 1 },
  pickerPlaceholder: { flex: 1, fontSize: 15, color: Colors.muted },
  pickerList: {
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    marginTop: Spacing.sm,
    overflow: "hidden",
  },
  pickerEmpty: { padding: Spacing.lg, color: Colors.muted, fontSize: 13 },
  pickerItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    gap: Spacing.md,
  },
  pickerItemName: { fontSize: 14, fontFamily: Fonts.displayMedium, color: Colors.onSurface },
  pickerItemMeta: { fontSize: 12, color: Colors.muted, marginTop: 1 },
  pickerItemStock: { fontSize: 12, fontFamily: Fonts.displayMedium },
  previewBox: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: Colors.brandTertiary,
    borderRadius: Radius.md,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  previewLabel: { fontSize: 13, color: Colors.onBrandTertiary, fontFamily: Fonts.displayMedium },
  previewValue: { fontSize: 18, fontFamily: Fonts.display },
  apiError: { color: Colors.error, textAlign: "center", marginBottom: Spacing.md },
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
  footer: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  saveBtn: {
    backgroundColor: Colors.brandPrimary,
    borderRadius: Radius.pill,
    paddingVertical: 16,
    alignItems: "center",
  },
  saveText: {
    color: Colors.onBrandPrimary,
    fontSize: 16,
    fontFamily: Fonts.display,
  },
});
