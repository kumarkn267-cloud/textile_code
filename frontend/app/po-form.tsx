import React, { useState, useEffect } from "react";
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

import { api, PurchaseOrder, POPayload } from "@/src/api/client";
import { todayISO, isValidISODate } from "@/src/utils/format";
import { Colors, Spacing, Radius, Fonts } from "@/src/theme";

interface FieldErrors {
  [key: string]: string;
}

export default function POForm() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const isEdit = !!id;

  const [productName, setProductName] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [quantity, setQuantity] = useState("");
  const [mrpPrice, setMrpPrice] = useState("");
  const [actualPrice, setActualPrice] = useState("");
  const [soldPrice, setSoldPrice] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(todayISO());
  const [saleDate, setSaleDate] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(isEdit);
  const [apiError, setApiError] = useState("");

  useEffect(() => {
    if (!isEdit) return;
    (async () => {
      try {
        const po = await api.get<PurchaseOrder>(`/purchase-orders/${id}`);
        setProductName(po.product_name);
        setSupplierName(po.supplier_name);
        setCustomerName(po.customer_name || "");
        setQuantity(String(po.quantity));
        setMrpPrice(String(po.mrp_price));
        setActualPrice(String(po.actual_price));
        setSoldPrice(po.sold_price != null ? String(po.sold_price) : "");
        setPurchaseDate(po.purchase_date);
        setSaleDate(po.sale_date || "");
      } catch (e: any) {
        setApiError(e?.message || "Failed to load purchase order.");
      } finally {
        setLoading(false);
      }
    })();
  }, [id, isEdit]);

  const validate = (): boolean => {
    const errs: FieldErrors = {};
    if (!productName.trim()) errs.productName = "Product name is required";
    if (!supplierName.trim()) errs.supplierName = "Supplier name is required";
    const qty = parseInt(quantity, 10);
    if (!quantity || isNaN(qty) || qty <= 0) errs.quantity = "Enter a valid quantity";
    const mrp = parseFloat(mrpPrice);
    if (!mrpPrice || isNaN(mrp) || mrp < 0) errs.mrpPrice = "Enter a valid MRP";
    const actual = parseFloat(actualPrice);
    if (!actualPrice || isNaN(actual) || actual < 0)
      errs.actualPrice = "Enter a valid price";
    if (!isValidISODate(purchaseDate))
      errs.purchaseDate = "Use format YYYY-MM-DD";
    if (saleDate && !isValidISODate(saleDate))
      errs.saleDate = "Use format YYYY-MM-DD";
    if (saleDate && isValidISODate(saleDate) && saleDate < purchaseDate)
      errs.saleDate = "Sale date cannot be before purchase date";
    if (saleDate && !soldPrice) errs.soldPrice = "Enter sold price for sold items";
    if (soldPrice) {
      const sp = parseFloat(soldPrice);
      if (isNaN(sp) || sp < 0) errs.soldPrice = "Enter a valid sold price";
      else if (!saleDate) errs.saleDate = "Set sale date when sold price is entered";
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate() || submitting) return;
    setSubmitting(true);
    setApiError("");
    const payload: POPayload = {
      product_name: productName.trim(),
      supplier_name: supplierName.trim(),
      customer_name: customerName.trim() || null,
      quantity: parseInt(quantity, 10),
      mrp_price: parseFloat(mrpPrice),
      actual_price: parseFloat(actualPrice),
      sold_price: soldPrice ? parseFloat(soldPrice) : null,
      purchase_date: purchaseDate,
      sale_date: saleDate || null,
    };
    try {
      if (isEdit) {
        await api.put(`/purchase-orders/${id}`, payload);
      } else {
        await api.post("/purchase-orders", payload);
      }
      router.back();
    } catch (e: any) {
      setApiError(e?.message || "Failed to save. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const renderField = (
    label: string,
    value: string,
    onChange: (v: string) => void,
    opts: {
      testID: string;
      placeholder: string;
      errorKey: string;
      keyboardType?: "default" | "numeric" | "decimal-pad";
      optional?: boolean;
    },
  ) => (
    <View style={styles.field}>
      <Text style={styles.label}>
        {label}
        {opts.optional ? <Text style={styles.optional}>  (optional)</Text> : null}
      </Text>
      <TextInput
        testID={opts.testID}
        style={[styles.input, errors[opts.errorKey] && styles.inputError]}
        placeholder={opts.placeholder}
        placeholderTextColor={Colors.muted}
        value={value}
        onChangeText={onChange}
        keyboardType={opts.keyboardType || "default"}
      />
      {errors[opts.errorKey] ? (
        <Text style={styles.fieldError} testID={`${opts.testID}-error`}>
          {errors[opts.errorKey]}
        </Text>
      ) : null}
    </View>
  );

  if (loading) {
    return (
      <View style={styles.centerFull} testID="po-form-loading">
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
          testID="po-form-back-button"
          onPress={() => router.back()}
          style={styles.backBtn}
        >
          <Ionicons name="arrow-back" size={22} color={Colors.onSurface} />
        </Pressable>
        <Text style={styles.headerTitle}>
          {isEdit ? "Edit Purchase Order" : "New Purchase Order"}
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        {renderField("Product Name", productName, setProductName, {
          testID: "po-product-input",
          placeholder: "e.g. Cotton Saree",
          errorKey: "productName",
        })}
        {renderField("Supplier Name", supplierName, setSupplierName, {
          testID: "po-supplier-input",
          placeholder: "e.g. Ram Textiles",
          errorKey: "supplierName",
        })}
        {renderField("Customer Name", customerName, setCustomerName, {
          testID: "po-customer-input",
          placeholder: "Filled when sold",
          errorKey: "customerName",
          optional: true,
        })}

        <View style={styles.row}>
          <View style={styles.rowItem}>
            {renderField("Quantity", quantity, (v) => setQuantity(v.replace(/[^0-9]/g, "")), {
              testID: "po-quantity-input",
              placeholder: "0",
              errorKey: "quantity",
              keyboardType: "numeric",
            })}
          </View>
        </View>
        <View style={styles.row}>
          <View style={styles.rowItem}>
            {renderField("MRP Price (₹)", mrpPrice, (v) => setMrpPrice(v.replace(/[^0-9.]/g, "")), {
              testID: "po-mrp-input",
              placeholder: "0.00",
              errorKey: "mrpPrice",
              keyboardType: "decimal-pad",
            })}
          </View>
          <View style={styles.rowItem}>
            {renderField("Actual Price (₹)", actualPrice, (v) => setActualPrice(v.replace(/[^0-9.]/g, "")), {
              testID: "po-actual-input",
              placeholder: "0.00",
              errorKey: "actualPrice",
              keyboardType: "decimal-pad",
            })}
          </View>
        </View>

        <View style={styles.field}>
          <View style={styles.dateLabelRow}>
            <Text style={styles.label}>Purchase Date (YYYY-MM-DD)</Text>
            <Pressable onPress={() => setPurchaseDate(todayISO())} testID="po-purchase-date-today">
              <Text style={styles.todayChip}>Today</Text>
            </Pressable>
          </View>
          <TextInput
            testID="po-purchase-date-input"
            style={[styles.input, errors.purchaseDate && styles.inputError]}
            placeholder="2026-02-15"
            placeholderTextColor={Colors.muted}
            value={purchaseDate}
            onChangeText={setPurchaseDate}
          />
          {errors.purchaseDate ? (
            <Text style={styles.fieldError}>{errors.purchaseDate}</Text>
          ) : null}
        </View>

        {renderField("Sold Price (₹ per piece)", soldPrice, (v) => setSoldPrice(v.replace(/[^0-9.]/g, "")), {
          testID: "po-sold-input",
          placeholder: "Price you sold at",
          errorKey: "soldPrice",
          keyboardType: "decimal-pad",
          optional: true,
        })}

        <View style={styles.field}>
          <View style={styles.dateLabelRow}>
            <Text style={styles.label}>
              Sale Date <Text style={styles.optional}>(optional)</Text>
            </Text>
            <Pressable onPress={() => setSaleDate(todayISO())} testID="po-sale-date-today">
              <Text style={styles.todayChip}>Today</Text>
            </Pressable>
          </View>
          <TextInput
            testID="po-sale-date-input"
            style={[styles.input, errors.saleDate && styles.inputError]}
            placeholder="Leave empty if not sold yet"
            placeholderTextColor={Colors.muted}
            value={saleDate}
            onChangeText={setSaleDate}
          />
          {errors.saleDate ? (
            <Text style={styles.fieldError}>{errors.saleDate}</Text>
          ) : null}
        </View>

        {apiError ? (
          <Text style={styles.apiError} testID="po-form-api-error">
            {apiError}
          </Text>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.lg }]}>
        <Pressable
          testID="po-form-save-button"
          style={styles.saveBtn}
          onPress={handleSubmit}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator color={Colors.onBrandPrimary} />
          ) : (
            <Text style={styles.saveText}>
              {isEdit ? "Update PO" : "Save PO"}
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
  field: { marginBottom: Spacing.lg },
  label: {
    fontSize: 13,
    fontFamily: Fonts.displayMedium,
    color: Colors.onSurfaceTertiary,
    marginBottom: 6,
  },
  optional: { color: Colors.muted, fontSize: 11, fontFamily: undefined },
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
  fieldError: { color: Colors.error, fontSize: 12, marginTop: 4 },
  row: { flexDirection: "row", gap: Spacing.md },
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
  apiError: { color: Colors.error, textAlign: "center", marginTop: Spacing.sm },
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
