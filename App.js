import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Alert,
  Linking,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
  Modal,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulatorModule from "expo-image-manipulator";
import * as SecureStore from "expo-secure-store";
import * as Haptics from "expo-haptics";
import * as Clipboard from "expo-clipboard";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { api, CATEGORIES, PUBLIC_GUIDES, prepareOutboundUrl } from "./src/api";
import { colors as THEME_COLORS } from "./theme";

const SYMPTOM_CHIPS = [
  "No Power",
  "Fault Code",
  "Leak / Noise",
  "PM / Inspection",
];

const COLORS = {
  bg: THEME_COLORS.bg,
  surface: THEME_COLORS.surface,
  surface2: THEME_COLORS.surfaceElevated,
  border: THEME_COLORS.border,
  text: THEME_COLORS.textPrimary,
  muted: THEME_COLORS.textSecondary,
  accent: THEME_COLORS.accent,
  accentDark: "#0284c7",
  green: THEME_COLORS.success,
  amber: THEME_COLORS.warning,
  red: THEME_COLORS.danger,
};

const SEVERITIES = ["Low", "Medium", "High", "Critical"];

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

async function compressPhoto(asset) {
  try {
    // Modern Expo SDK 55+ contextual API
    if (ImageManipulatorModule.ImageManipulator?.manipulate) {
      const ctx = ImageManipulatorModule.ImageManipulator.manipulate(asset.uri);
      if ((asset.width || 0) > 1280) {
        ctx.resize({ width: 1280 });
      }
      const rendered = await ctx.renderAsync();
      const saved = await rendered.saveAsync({
        compress: 0.78,
        format: ImageManipulatorModule.SaveFormat?.JPEG || "jpeg",
        base64: true,
      });
      if (saved?.base64) {
        return { uri: saved.uri, base64: saved.base64 };
      }
    }
    // Fallback for earlier Expo SDKs
    if (ImageManipulatorModule.manipulateAsync) {
      const actions = (asset.width || 0) > 1280 ? [{ resize: { width: 1280 } }] : [];
      const saved = await ImageManipulatorModule.manipulateAsync(asset.uri, actions, {
        compress: 0.78,
        format: ImageManipulatorModule.SaveFormat?.JPEG || "jpeg",
        base64: true,
      });
      if (saved?.base64) {
        return { uri: saved.uri, base64: saved.base64 };
      }
    }
  } catch {
    // Fall back to picker's own base64
  }
  return { uri: asset.uri, base64: asset.base64 || "" };
}

function PlateLogApp() {
  const scrollRef = useRef(null);
  const [tab, setTab] = useState("scan");
  const [pin, setPin] = useState("");
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinDraft, setPinDraft] = useState("");
  const [pinRequired, setPinRequired] = useState(false);

  const [category, setCategory] = useState("auto");
  const [locationLabel, setLocationLabel] = useState("");
  const [subPosition, setSubPosition] = useState("");
  const [techName, setTechName] = useState("");
  const [techNote, setTechNote] = useState("");

  const [photoUri, setPhotoUri] = useState("");
  const [photoBase64, setPhotoBase64] = useState("");
  const [photoMeta, setPhotoMeta] = useState("Snap nameplates, error codes, VIN tags, or broken parts.");
  const [showOptionalContext, setShowOptionalContext] = useState(false);

  const [scanning, setScanning] = useState(false);
  const [relooking, setRelooking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState(null);

  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 4500);
    return () => clearTimeout(t);
  }, [banner]);
  const [currentScan, setCurrentScan] = useState(null);
  const [aiDetectionNote, setAiDetectionNote] = useState("");
  const [aiUpdatedFields, setAiUpdatedFields] = useState([]);
  const [fields, setFields] = useState({
    component_type: "",
    oem: "",
    model_number: "",
    catalog_number: "",
    serial_number: "",
    fault_code: "",
    specs: "",
    severity: "Medium",
    observed_issue: "",
    recommended_action: "",
  });

  const [historyList, setHistoryList] = useState([]);
  const [vaultList, setVaultList] = useState([]);
  const [loadingList, setLoadingList] = useState(false);
  const [guideFilter, setGuideFilter] = useState("all");

  const catMeta = CATEGORIES.find((c) => c.id === category) || CATEGORIES[0];

  const notify = useCallback((text, type = "ok") => {
    setBanner({ text, type });
    if (type === "ok") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } else if (type === "error") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const savedPin = (await SecureStore.getItemAsync("platelog_pin")) || "";
        const savedTech = (await SecureStore.getItemAsync("platelog_tech")) || "";
        if (savedPin) setPin(savedPin);
        if (savedTech) setTechName(savedTech);

        const health = await api.health();
        setPinRequired(Boolean(health.pinRequired));
        if (health.pinRequired && !savedPin) {
          setPinModalOpen(true);
        }
      } catch (err) {
        notify(`Offline or API unreachable: ${err.message}`, "error");
      }
    })();
  }, [notify]);

  const handleSavePin = async () => {
    const clean = pinDraft.trim();
    if (!clean) return;
    await SecureStore.setItemAsync("platelog_pin", clean);
    setPin(clean);
    setPinDraft("");
    setPinModalOpen(false);
    notify("Pilot PIN saved to iOS Keychain.", "ok");
  };

  const handleTechNameBlur = async () => {
    await SecureStore.setItemAsync("platelog_tech", techName.trim()).catch(() => {});
  };

  const pickPhoto = async (useCamera) => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      if (useCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert("Camera Permission Needed", "Enable camera access for PlateLog in iOS Settings.");
          return;
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert("Photos Permission Needed", "Enable photo library access for PlateLog in iOS Settings.");
          return;
        }
      }

      const opts = {
        mediaTypes: ["images"],
        quality: 0.75,
        base64: true,
      };
      const result = useCamera
        ? await ImagePicker.launchCameraAsync(opts)
        : await ImagePicker.launchImageLibraryAsync(opts);

      if (result.canceled || !result.assets?.[0]) return;

      const compressed = await compressPhoto(result.assets[0]);
      setPhotoUri(compressed.uri);
      setPhotoBase64(compressed.base64);
      const kb = Math.round((compressed.base64.length * 3) / 4 / 1024);
      setPhotoMeta(`Photo ready (~${kb} KB JPEG)`);
      setBanner(null);
    } catch (err) {
      notify(err.message || "Could not load photo.", "error");
    }
  };

  const populateFromScan = (scan) => {
    setCurrentScan(scan);
    setFields({
      component_type: scan.component_type || "",
      oem: scan.oem || "",
      model_number: scan.model_number || "",
      catalog_number: scan.catalog_number || "",
      serial_number: scan.serial_number || "",
      fault_code: scan.fault_code || "",
      specs: scan.specs || "",
      severity: scan.severity || "Medium",
      observed_issue: scan.observed_issue || "",
      recommended_action: scan.recommended_action || "",
    });
  };

  const runScan = async () => {
    if (!photoBase64) return;
    setScanning(true);
    setBanner(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});

    try {
      const data = await api.scan(pin, {
        imageBase64: photoBase64,
        mimeType: "image/jpeg",
        category,
        location_label: locationLabel.trim(),
        sub_position: subPosition.trim(),
        tech_name: techName.trim(),
        tech_note: techNote.trim(),
      });
      const resolvedCat = data.detected_category || data.scan?.detected_category || data.scan?.category;
      const reason = data.category_reason || data.scan?.category_reason || "";
      if (resolvedCat) {
        setCategory(resolvedCat);
        const matched = CATEGORIES.find((c) => c.id === resolvedCat);
        const catTitle = matched ? matched.label : resolvedCat.toUpperCase();
        setAiDetectionNote(reason ? `AI Detected: ${catTitle} - ${reason}` : `AI Detected: ${catTitle}`);
      }
      populateFromScan({
        ...data.scan,
        category: resolvedCat || data.scan?.category || category,
        category_reason: reason || data.scan?.category_reason || "",
      });
      notify(`Scan complete & saved to History (${data.scans_remaining_today} left today).`, "ok");
      setTimeout(() => scrollRef.current?.scrollTo({ y: 520, animated: true }), 200);
    } catch (err) {
      if (err.status === 401) setPinModalOpen(true);
      notify(err.message, "error");
    } finally {
      setScanning(false);
    }
  };

  const buildCurrentRecord = () => ({
    ...(currentScan || {}),
    category,
    location_label: locationLabel.trim(),
    sub_position: subPosition.trim(),
    tech_name: techName.trim(),
    ...fields,
    links: currentScan?.links || {},
  });

  const handleRerunLookup = async () => {
    setRelooking(true);
    try {
      const rec = buildCurrentRecord();
      const data = await api.lookup(pin, { ...rec, force_refresh: true });
      const updated = { ...rec, links: data.links };
      setCurrentScan(updated);
      await api.saveScan(pin, { ...updated, saved_to_vault: updated.saved_to_vault || 0 });
      notify("Refreshed manuals, repair videos, and parts links.", "ok");
    } catch (err) {
      if (err.status === 401) setPinModalOpen(true);
      notify(err.message, "error");
    } finally {
      setRelooking(false);
    }
  };

  const handleVerifyCache = async () => {
    try {
      const rec = buildCurrentRecord();
      const data = await api.verifyCache(pin, rec);
      notify(`Cached (${data.cache_key}). Repeat scans will be instant!`, "ok");
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const persistRecord = async (vaultFlag = false) => {
    const rec = buildCurrentRecord();
    const saved = await api.saveScan(pin, {
      ...rec,
      saved_to_vault: vaultFlag ? 1 : rec.saved_to_vault || 0,
    });
    const merged = {
      ...rec,
      id: saved.id,
      export_text: saved.export_text,
      saved_to_vault: saved.saved_to_vault,
      created_at: saved.created_at || rec.created_at,
    };
    setCurrentScan(merged);
    return merged;
  };

  const handleCopyExport = async () => {
    setSaving(true);
    try {
      const saved = await persistRecord(false);
      await Clipboard.setStringAsync(saved.export_text || "");
      notify("Copied! Paste straight into Mobaro, Messages, or Notes.", "ok");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveVault = async () => {
    setSaving(true);
    try {
      await persistRecord(true);
      notify("Saved to My Vault.", "ok");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const handleExportPdf = async () => {
    setSaving(true);
    try {
      const rec = await persistRecord(false);
      const steps = Array.isArray(rec.diagnostic_steps) ? rec.diagnostic_steps : [];
      const links = rec.links || {};
      const topLinks = [
        ...(links.spare_parts || []).slice(0, 3).map((l) => ({ tag: "Parts", ...l })),
        ...(links.wiring_diagrams || []).slice(0, 2).map((l) => ({ tag: "Manual", ...l })),
        ...(links.repair_videos || []).slice(0, 1).map((l) => ({ tag: "Video", ...l })),
      ];

      const html = `
        <html><head><style>
          body { font-family: -apple-system, Helvetica, Arial, sans-serif; padding: 24px; color: #111827; font-size: 13px; }
          h1 { margin: 0 0 4px; font-size: 20px; }
          .sub { color: #475569; margin-bottom: 16px; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
          th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
          th { background: #f1f5f9; width: 30%; }
          h3 { border-bottom: 1px solid #94a3b8; padding-bottom: 4px; margin-top: 16px; text-transform: uppercase; font-size: 12px; }
          .foot { margin-top: 20px; font-size: 11px; color: #64748b; border-top: 1px dashed #cbd5e1; padding-top: 8px; }
        </style></head><body>
          <h1>PlateLog Diagnostic &amp; Work Order Report</h1>
          <div class="sub">Category: ${escapeHtml((rec.category || "").toUpperCase())} &middot; Severity: ${escapeHtml(rec.severity)} &middot; ${escapeHtml(new Date(rec.created_at || Date.now()).toLocaleString())}</div>
          <table>
            <tr><th>Location / Unit</th><td>${escapeHtml(rec.location_label || "-")}</td></tr>
            <tr><th>Sub-Position</th><td>${escapeHtml(rec.sub_position || "-")}</td></tr>
            <tr><th>Item</th><td>${escapeHtml(rec.component_type || "-")}</td></tr>
            <tr><th>Brand / OEM</th><td>${escapeHtml(rec.oem || "-")}</td></tr>
            <tr><th>Model #</th><td><strong>${escapeHtml(rec.model_number || "-")}</strong></td></tr>
            <tr><th>Catalog / Part #</th><td>${escapeHtml(rec.catalog_number || "-")}</td></tr>
            <tr><th>Serial / VIN</th><td>${escapeHtml(rec.serial_number || "-")}</td></tr>
            <tr><th>Fault Code</th><td>${escapeHtml(rec.fault_code || "None")}</td></tr>
            <tr><th>Specs</th><td>${escapeHtml(rec.specs || "-")}</td></tr>
            <tr><th>Issue &amp; Verdict</th><td>${escapeHtml(rec.observed_issue || "-")}<br/><strong>${escapeHtml(rec.repair_verdict || "-")}</strong></td></tr>
            <tr><th>Next Action</th><td>${escapeHtml(rec.recommended_action || "-")}</td></tr>
          </table>
          ${steps.length ? `<h3>Diagnostic Checklist</h3><ol>${steps.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ol>` : ""}
          ${rec.recall_note ? `<h3>Recall / TSB Note</h3><p>${escapeHtml(rec.recall_note)}</p>` : ""}
          ${topLinks.length ? `<h3>Reference &amp; Parts Links</h3><ul>${topLinks.map((l) => `<li><strong>[${escapeHtml(l.tag)}]</strong> ${escapeHtml(l.title)} — ${escapeHtml(l.url)}</li>`).join("")}</ul>` : ""}
          <div class="foot">Reference aid generated by PlateLog. Always follow LOTO and verify specs on physical hardware.</div>
        </body></html>
      `;

      const { uri } = await Print.printToFileAsync({ html });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { UTI: ".pdf", mimeType: "application/pdf" });
      } else {
        await Print.printAsync({ html });
      }
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const openLink = async (rawUrl, merchant) => {
    const finalUrl = prepareOutboundUrl(rawUrl);
    api.logClick(pin, {
      category,
      oem: fields.oem,
      model_number: fields.model_number,
      merchant: merchant || "Link",
      target_url: rawUrl,
    });
    try {
      await Linking.openURL(finalUrl);
    } catch {
      notify("Could not open link.", "error");
    }
  };

  const loadScans = useCallback(
    async (vaultOnly) => {
      setLoadingList(true);
      try {
        const data = await api.listScans(pin, vaultOnly);
        if (vaultOnly) setVaultList(data.scans || []);
        else setHistoryList(data.scans || []);
      } catch (err) {
        if (err.status === 401) setPinModalOpen(true);
        notify(err.message, "error");
      } finally {
        setLoadingList(false);
      }
    },
    [pin, notify]
  );

  const switchTab = (next) => {
    Haptics.selectionAsync().catch(() => {});
    setTab(next);
    if (next === "vault") loadScans(true);
    if (next === "history") loadScans(false);
  };

  const openSavedScan = (scan) => {
    setCategory(scan.category || "industrial");
    setLocationLabel(scan.location_label || "");
    setSubPosition(scan.sub_position || "");
    if (scan.tech_name) setTechName(scan.tech_name);
    setPhotoBase64("");
    if (scan.photo_key) {
      setPhotoUri(api.photoUrl(scan.photo_key, pin));
      setPhotoMeta("Loaded saved photo from R2");
    } else {
      setPhotoUri("");
    }
    populateFromScan(scan);
    setTab("scan");
    setTimeout(() => scrollRef.current?.scrollTo({ y: 420, animated: true }), 150);
  };

  const hasVerify = Object.values(fields).some((v) => String(v).includes("[VERIFY]"));
  const filteredGuides =
    guideFilter === "all" ? PUBLIC_GUIDES : PUBLIC_GUIDES.filter((g) => g.cat === guideFilter);

  const renderLinkBucket = (title, list) => (
    <View style={{ marginBottom: 12 }}>
      <Text style={styles.bucketTitle}>{title}</Text>
      {!list || !list.length ? (
        <Text style={styles.mutedText}>No links yet — edit Model # and tap Re-Run Lookup.</Text>
      ) : (
        list.map((item, i) => (
          <TouchableOpacity
            key={`${item.url}-${i}`}
            style={styles.linkRow}
            onPress={() => openLink(item.url, item.source)}
            activeOpacity={0.75}
          >
            <Text style={styles.linkTitle} numberOfLines={2}>
              {item.title}
            </Text>
            <View style={[styles.sourcePill, item.is_fallback && styles.sourcePillFallback]}>
              <Text style={[styles.sourcePillText, item.is_fallback && { color: COLORS.muted }]}>
                {item.source || "Link"}
              </Text>
            </View>
          </TouchableOpacity>
        ))
      )}
    </View>
  );

  const renderScanList = (items, emptyMsg, vaultOnly) => (
    <ScrollView
      style={styles.body}
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        <RefreshControl
          refreshing={loadingList}
          onRefresh={() => loadScans(vaultOnly)}
          tintColor={COLORS.accent}
        />
      }
    >
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.cardTitle}>
            {vaultOnly ? "MY HOME, GARAGE & GEAR VAULT" : "RECENT SCAN HISTORY"}
          </Text>
          <TouchableOpacity onPress={() => loadScans(vaultOnly)}>
            <Ionicons name="refresh" size={18} color={COLORS.accent} />
          </TouchableOpacity>
        </View>
        {!items.length && !loadingList ? (
          <Text style={styles.mutedText}>{emptyMsg}</Text>
        ) : (
          items.map((item) => (
            <TouchableOpacity
              key={item.id}
              style={styles.historyCard}
              onPress={() => openSavedScan(item)}
              activeOpacity={0.75}
            >
              <View style={styles.cardHeaderRow}>
                <Text style={styles.historyTitle} numberOfLines={1}>
                  {(item.oem || "Unknown")} {(item.model_number || item.component_type || "")}
                </Text>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{(item.category || "").toUpperCase()}</Text>
                </View>
              </View>
              <Text style={styles.historyMeta}>
                {item.location_label || "Unassigned"}
                {item.serial_number ? ` • S/N: ${item.serial_number}` : ""}
              </Text>
              <Text style={styles.historyMeta}>
                {new Date(item.created_at).toLocaleString()}
              </Text>
            </TouchableOpacity>
          ))
        )}
      </View>
    </ScrollView>
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <StatusBar style="light" />

      {/* Header */}
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.brandBadge}>
            <Text style={styles.brandBadgeText}>SS</Text>
          </View>
          <View>
            <Text style={styles.brandTitle}>SpecSnap AI</Text>
            <Text style={styles.brandSub}>AI Nameplate & Fault Triage</Text>
          </View>
        </View>
        <TouchableOpacity
          style={styles.pinIconBtn}
          onPress={() => {
            setPinDraft(pin);
            setPinModalOpen(true);
          }}
        >
          <Ionicons
            name={pin ? "lock-open-outline" : "lock-closed-outline"}
            size={18}
            color={pin ? COLORS.green : COLORS.amber}
          />
        </TouchableOpacity>
      </View>

      {banner && (
        <TouchableOpacity
          onPress={() => setBanner(null)}
          style={[
            styles.banner,
            banner.type === "error" && styles.bannerError,
            banner.type === "warn" && styles.bannerWarn,
            banner.type === "ok" && styles.bannerOk,
          ]}
        >
          <Text style={styles.bannerText}>{banner.text}</Text>
        </TouchableOpacity>
      )}

      {/* Main Content */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {tab === "scan" && (
          <ScrollView
            ref={scrollRef}
            style={styles.body}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {/* Card 1: Category & Camera */}
            <View style={[styles.card, styles.heroCard]}>
              <View style={styles.heroHeaderRow}>
                <View>
                  <Text style={styles.heroEyebrow}>AI NAMEPLATE & FAULT TRIAGE</Text>
                  <Text style={styles.heroTitle}>Capture Equipment Plate</Text>
                </View>
                <View style={styles.autoBadge}>
                  <Text style={styles.autoBadgeText}>{category === "auto" ? "AUTO AI" : catMeta.label.toUpperCase()}</Text>
                </View>
              </View>

              <View style={styles.cameraZone}>
                <View style={styles.row2}>
                  <TouchableOpacity
                    style={[styles.btn, styles.btnPrimary, { flex: 1 }]}
                    onPress={() => pickPhoto(true)}
                  >
                    <Ionicons name="camera" size={18} color="#03131D" />
                    <Text style={styles.btnPrimaryText}>Take Photo</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.btn, styles.btnSecondary, { flex: 1 }]}
                    onPress={() => pickPhoto(false)}
                  >
                    <Ionicons name="images-outline" size={18} color={COLORS.text} />
                    <Text style={styles.btnSecondaryText}>Library</Text>
                  </TouchableOpacity>
                </View>

                {photoUri ? (
                  <Image source={{ uri: photoUri }} style={styles.previewImg} resizeMode="contain" />
                ) : null}
                <Text style={styles.photoInfo}>{photoMeta}</Text>
              </View>

              <TouchableOpacity
                style={[styles.btn, styles.btnGreen, (!photoBase64 || scanning) && styles.btnDisabled]}
                disabled={!photoBase64 || scanning}
                onPress={runScan}
              >
                {scanning ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Ionicons name="sparkles" size={18} color="#FFFFFF" />
                )}
                <Text style={styles.btnGreenText}>
                  {scanning ? "Diagnosing & Finding Parts..." : "Run Diagnostics"}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.contextToggleRow}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setShowOptionalContext((prev) => !prev);
                }}
                activeOpacity={0.75}
              >
                <View style={styles.contextToggleLeft}>
                  <Ionicons
                    name={showOptionalContext ? "chevron-up" : "options-outline"}
                    size={16}
                    color={COLORS.muted}
                  />
                  <Text style={styles.contextToggleText}>
                    {showOptionalContext ? "Hide optional context" : "Add context (mode, unit, symptoms)"}
                  </Text>
                </View>
                <Text style={styles.contextToggleMeta}>Optional</Text>
              </TouchableOpacity>

              {showOptionalContext && (
                <View style={styles.contextDrawer}>
                  <View style={styles.catGrid}>
                    {CATEGORIES.map((cat) => {
                      const active = category === cat.id;
                      return (
                        <TouchableOpacity
                          key={cat.id}
                          style={[styles.catPill, active && styles.catPillActive]}
                          onPress={() => setCategory(cat.id)}
                        >
                          <Ionicons
                            name={cat.icon || "hardware-chip-outline"}
                            size={14}
                            color={active ? COLORS.accent : COLORS.muted}
                          />
                          <Text style={[styles.catPillText, active && styles.catPillTextActive]}>
                            {cat.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                  <Text style={[styles.aiDetectText, { color: "#67E8F9", opacity: 1 }]}>
                    {aiDetectionNote || (category === "auto" ? "AI auto-detects asset type from the nameplate." : `Selected mode: ${catMeta.label}`)}
                  </Text>

                  <Text style={styles.label}>{catMeta.locLabel}</Text>
                  <TextInput
                    style={styles.input}
                    value={locationLabel}
                    onChangeText={setLocationLabel}
                    placeholder={catMeta.locPh}
                    placeholderTextColor="#64748b"
                  />

                  <Text style={styles.label}>{catMeta.subLabel}</Text>
                  <TextInput
                    style={styles.input}
                    value={subPosition}
                    onChangeText={setSubPosition}
                    placeholder={catMeta.subPh}
                    placeholderTextColor="#64748b"
                  />

                  <View style={styles.row2}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Your Name</Text>
                      <TextInput
                        style={styles.input}
                        value={techName}
                        onChangeText={setTechName}
                        onBlur={handleTechNameBlur}
                        placeholder="Drew G."
                        placeholderTextColor="#64748b"
                      />
                    </View>
                    <View style={{ flex: 1.3 }}>
                      <Text style={styles.label}>Symptom / Code (Optional)</Text>
                      <TextInput
                        style={styles.input}
                        value={techNote}
                        onChangeText={setTechNote}
                        placeholder="Blinking 4x, leaking..."
                        placeholderTextColor="#64748b"
                      />
                    </View>
                  </View>

                  <View style={[styles.chipRow, { flexDirection: "row", flexWrap: "wrap", alignItems: "center", width: "100%" }]}>
                    {SYMPTOM_CHIPS.map((chip) => {
                      const active = techNote.trim().toLowerCase() === chip.toLowerCase();
                      return (
                        <TouchableOpacity
                          key={chip}
                          style={[
                            styles.chip,
                            { backgroundColor: "#162235", borderColor: "#2E4663", marginRight: 7, marginBottom: 7 },
                            active && { backgroundColor: "rgba(34, 211, 238, 0.22)", borderColor: "#22D3EE" },
                          ]}
                          onPress={() => {
                            Haptics.selectionAsync().catch(() => {});
                            setTechNote(active ? "" : chip);
                          }}
                        >
                          <Text style={[styles.chipText, { color: "#CBD5E1", opacity: 1 }, active && { color: "#ECFEFF", fontWeight: "800" }]}>
                            {chip}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}
            </View>

            {/* Results Section */}
            {currentScan && (
              <>
                {/* Quick Telemetry Action Bar */}
                <View style={styles.actionStrip}>
                  <TouchableOpacity
                    style={[styles.chip, styles.chipActive]}
                    onPress={() => {
                      if (typeof copyDiagnosticBrief === "function") copyDiagnosticBrief();
                      else if (typeof handleCopyBrief === "function") handleCopyBrief();
                    }}
                  >
                    <Text style={styles.chipTextActive}>Copy Brief</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.chip}
                    onPress={() => {
                      if (typeof saveCurrentToVault === "function") saveCurrentToVault();
                      else if (typeof handleSaveVault === "function") handleSaveVault();
                    }}
                  >
                    <Text style={styles.chipText}>Save Vault</Text>
                  </TouchableOpacity>
                  {aiUpdatedFields.length > 0 ? (
                    <View style={styles.aiPill}>
                      <Text style={styles.aiPillText}>AI synced: {aiUpdatedFields.join(", ")}</Text>
                    </View>
                  ) : null}
                </View>
                {/* Card 2: Diagnostic Plan */}
                <View style={styles.card}>
                  <View style={styles.cardHeaderRow}>
                    <Text style={styles.cardTitle}>2. INSTANT DIAGNOSTIC PLAN</Text>
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{fields.severity || "Medium"}</Text>
                    </View>
                  </View>

                  <View style={styles.statRow}>
                    <View style={styles.statBox}>
                      <Text style={styles.statLabel}>DIFFICULTY</Text>
                      <Text style={styles.statVal}>{currentScan.difficulty || "-"}</Text>
                    </View>
                    <View style={styles.statBox}>
                      <Text style={styles.statLabel}>EST. TIME</Text>
                      <Text style={styles.statVal}>{currentScan.est_time || "-"}</Text>
                    </View>
                    <View style={styles.statBox}>
                      <Text style={styles.statLabel}>PART COST</Text>
                      <Text style={styles.statVal}>{currentScan.est_part_cost || "-"}</Text>
                    </View>
                  </View>

                  <View style={styles.verdictBox}>
                    <Text style={styles.verdictText}>
                      <Text style={{ fontWeight: "700" }}>Repair vs. Replace: </Text>
                      {currentScan.repair_verdict || "Verify fault before ordering parts."}
                    </Text>
                    <Text style={styles.toolsText}>
                      Tools: {currentScan.tools_needed || "Standard hand tools / multimeter"}
                    </Text>
                  </View>

                  <Text style={styles.subHeading}>Check These Steps Before Ordering Parts:</Text>
                  {(currentScan.diagnostic_steps || []).map((step, idx) => (
                    <Text key={idx} style={styles.stepItem}>
                      {idx + 1}. {step}
                    </Text>
                  ))}

                  {currentScan.recall_note ? (
                    <View style={styles.recallBox}>
                      <Text style={styles.recallText}>
                        <Text style={{ fontWeight: "700" }}>Recall / TSB Note: </Text>
                        {currentScan.recall_note}
                      </Text>
                    </View>
                  ) : null}
                </View>

                {/* Card 3: Editable Specs */}
                <View style={styles.card}>
                  <View style={styles.cardHeaderRow}>
                    <Text style={styles.cardTitle}>3. VERIFY MODEL & SPECS</Text>
                    <TouchableOpacity
                      style={styles.smallBtn}
                      onPress={handleRerunLookup}
                      disabled={relooking}
                    >
                      <Text style={styles.smallBtnText}>
                        {relooking ? "Searching..." : "Re-Run Lookup"}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {hasVerify && (
                    <View style={[styles.banner, styles.bannerWarn, { marginHorizontal: 0 }]}>
                      <Text style={styles.bannerText}>
                        Amber fields contain [VERIFY]. Edit them and tap Re-Run Lookup.
                      </Text>
                    </View>
                  )}

                  {[
                    ["component_type", "Item / Component"],
                    ["oem", "Brand / OEM"],
                    ["model_number", "Model # / Year-Make-Model"],
                    ["catalog_number", "Part / Catalog #"],
                    ["serial_number", "Serial # / VIN"],
                    ["fault_code", "Fault / Error / OBD Code"],
                    ["specs", "Ratings / Specs (V, A, BTU, PSI)"],
                    ["observed_issue", "Observed Issue"],
                  ].map(([key, lbl]) => {
                    const flagged = String(fields[key] || "").includes("[VERIFY]");
                    return (
                      <View key={key}>
                        <Text style={styles.label}>{lbl}</Text>
                        <TextInput
                          style={[styles.input, flagged && styles.inputVerify]}
                          value={fields[key]}
                          onChangeText={(v) => setFields((prev) => ({ ...prev, [key]: v }))}
                          placeholderTextColor="#64748b"
                        />
                      </View>
                    );
                  })}

                  <Text style={styles.label}>Severity</Text>
                  <View style={styles.sevRow}>
                    {SEVERITIES.map((s) => (
                      <TouchableOpacity
                        key={s}
                        style={[styles.sevPill, fields.severity === s && styles.sevPillActive]}
                        onPress={() => setFields((prev) => ({ ...prev, severity: s }))}
                      >
                        <Text
                          style={[
                            styles.sevPillText,
                            fields.severity === s && styles.sevPillTextActive,
                          ]}
                        >
                          {s}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <Text style={styles.label}>Recommended Next Action</Text>
                  <TextInput
                    style={[styles.input, { minHeight: 70, textAlignVertical: "top" }]}
                    multiline
                    value={fields.recommended_action}
                    onChangeText={(v) => setFields((prev) => ({ ...prev, recommended_action: v }))}
                  />
                </View>

                {/* Card 4: Links */}
                <View style={styles.card}>
                  <View style={styles.cardHeaderRow}>
                    <Text style={styles.cardTitle}>4. MANUALS, VIDEOS & PARTS</Text>
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>
                        {currentScan.links?.cache_hit ? "Cached" : "Live"}
                      </Text>
                    </View>
                  </View>

                  {currentScan.links?.technical_summary ? (
                    <View style={styles.summaryBox}>
                      <Text style={styles.summaryText}>
                        {currentScan.links.technical_summary}
                      </Text>
                    </View>
                  ) : null}

                  {renderLinkBucket("REPLACEMENT PARTS & BUY LINKS", currentScan.links?.spare_parts)}
                  {renderLinkBucket("WIRING DIAGRAMS & MANUALS", currentScan.links?.wiring_diagrams)}
                  {renderLinkBucket("STEP-BY-STEP REPAIR VIDEOS", currentScan.links?.repair_videos)}
                  {renderLinkBucket("OEM SUPPORT & RECALL CHECKS", currentScan.links?.manufacturer_pages)}

                  <TouchableOpacity style={[styles.btn, styles.btnSecondary]} onPress={handleVerifyCache}>
                    <Ionicons name="checkmark-circle-outline" size={18} color={COLORS.green} />
                    <Text style={styles.btnSecondaryText}>Confirm Links Accurate (Cache)</Text>
                  </TouchableOpacity>
                </View>

                {/* Card 5: Actions */}
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>5. SAVE, SHARE OR LOG TO MOBARO</Text>
                  <TouchableOpacity
                    style={[styles.btn, styles.btnPrimary, { marginBottom: 8 }]}
                    onPress={handleCopyExport}
                    disabled={saving}
                  >
                    <Ionicons name="copy-outline" size={18} color="#082f49" />
                    <Text style={styles.btnPrimaryText}>{catMeta.copyBtn}</Text>
                  </TouchableOpacity>
                  <View style={styles.row2}>
                    <TouchableOpacity
                      style={[styles.btn, styles.btnGreen, { flex: 1 }]}
                      onPress={handleSaveVault}
                      disabled={saving}
                    >
                      <Ionicons name="bookmark-outline" size={17} color="#052e16" />
                      <Text style={styles.btnGreenText}>Save to Vault</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.btn, styles.btnAmber, { flex: 1 }]}
                      onPress={handleExportPdf}
                      disabled={saving}
                    >
                      <Ionicons name="share-outline" size={17} color="#1c1917" />
                      <Text style={styles.btnAmberText}>Share PDF</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </>
            )}

            <Text style={styles.footer}>
              SpecSnap AI is a diagnostic reference aid — always follow LOTO and verify specs on physical hardware.{"\n"}
              Disclosure: As an Amazon Associate and affiliate partner, SpecSnap AI earns from qualifying purchases.
            </Text>
          </ScrollView>
        )}

        {tab === "vault" &&
          renderScanList(
            vaultList,
            "No items saved to your Vault yet. Scan an item and tap Save to Vault.",
            true
          )}

        {tab === "history" && renderScanList(historyList, "No scans logged yet.", false)}

        {tab === "guides" && (
          <ScrollView style={styles.body} contentContainerStyle={styles.scrollContent}>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>POPULAR DIAGNOSTICS & PARTS</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                {[
                  { id: "all", label: "All" },
                  ...CATEGORIES.map((c) => ({ id: c.id, label: c.label })),
                ].map((f) => (
                  <TouchableOpacity
                    key={f.id}
                    style={[styles.filterChip, guideFilter === f.id && styles.filterChipActive]}
                    onPress={() => setGuideFilter(f.id)}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        guideFilter === f.id && styles.filterChipTextActive,
                      ]}
                    >
                      {f.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {filteredGuides.map((g) => (
                <View key={g.id} style={styles.guideCard}>
                  <View style={styles.cardHeaderRow}>
                    <Text style={styles.guideTitle}>{g.title}</Text>
                  </View>
                  <Text style={styles.guideMeta}>{g.badge} • {g.meta}</Text>
                  {g.steps.map((s, i) => (
                    <Text key={i} style={styles.stepItem}>
                      {i + 1}. {s}
                    </Text>
                  ))}
                  <View style={styles.guideLinks}>
                    {g.links.map((l) => (
                      <TouchableOpacity
                        key={l.url}
                        style={styles.partPill}
                        onPress={() => openLink(l.url, l.label)}
                      >
                        <Text style={styles.partPillText}>{l.label}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              ))}
            </View>
          </ScrollView>
        )}
      </KeyboardAvoidingView>

      {/* Native iOS Bottom Tab Bar */}
      <SafeAreaView edges={["bottom"]} style={styles.tabBarWrap}>
        <View style={styles.tabBar}>
          {[
            { id: "scan", label: "Scan", icon: "scan-outline", activeIcon: "scan" },
            { id: "vault", label: "Vault", icon: "bookmark-outline", activeIcon: "bookmark" },
            { id: "history", label: "History", icon: "time-outline", activeIcon: "time" },
            { id: "guides", label: "Guides", icon: "book-outline", activeIcon: "book" },
          ].map((t) => {
            const active = tab === t.id;
            return (
              <TouchableOpacity
                key={t.id}
                style={styles.tabItem}
                onPress={() => switchTab(t.id)}
              >
                <Ionicons
                  name={active ? t.activeIcon : t.icon}
                  size={22}
                  color={active ? COLORS.accent : COLORS.muted}
                />
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{t.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </SafeAreaView>

      {/* Pilot PIN Modal */}
      <Modal visible={pinModalOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.cardTitle}>PILOT ACCESS PIN</Text>
            <Text style={[styles.mutedText, { marginBottom: 12 }]}>
              Stored securely in your iPhone Keychain. Required for live scans, Vault, and History.
            </Text>
            <TextInput
              style={styles.input}
              value={pinDraft}
              onChangeText={setPinDraft}
              placeholder="Enter Pilot PIN"
              placeholderTextColor="#64748b"
              secureTextEntry
              autoFocus
            />
            <View style={[styles.row2, { marginTop: 12 }]}>
              {!pinRequired || pin ? (
                <TouchableOpacity
                  style={[styles.btn, styles.btnSecondary, { flex: 1 }]}
                  onPress={() => setPinModalOpen(false)}
                >
                  <Text style={styles.btnSecondaryText}>Cancel</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                style={[styles.btn, styles.btnPrimary, { flex: 1 }]}
                onPress={handleSavePin}
              >
                <Text style={styles.btnPrimaryText}>Unlock</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <PlateLogApp />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  
  
  linkTitleSafe: { flex: 1, marginRight: 10, color: COLORS.text, fontSize: 13.5, fontWeight: "600" },
  chipPillSafe: { paddingHorizontal: 13, paddingVertical: 7, borderRadius: 999, marginRight: 8 },
heroCard: { padding: 16, gap: 12 },
  heroHeaderRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  heroEyebrow: { color: COLORS.muted, fontSize: 10.5, fontWeight: "700", letterSpacing: 1.1 },
  heroTitle: { color: COLORS.text, fontSize: 20, fontWeight: "700", letterSpacing: -0.3, marginTop: 2 },
  autoBadge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: "rgba(56,189,248,0.12)", borderWidth: 1, borderColor: "rgba(56,189,248,0.35)" },
  autoBadgeText: { color: COLORS.accent, fontSize: 10.5, fontWeight: "700", letterSpacing: 0.6 },
  heroDropzone: { borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(148,163,184,0.28)", borderRadius: 14, padding: 14, backgroundColor: "rgba(255,255,255,0.02)", gap: 12 },
  heroPlaceholder: { alignItems: "center", paddingVertical: 10, gap: 4 },
  heroPlaceholderTitle: { color: COLORS.text, fontSize: 14.5, fontWeight: "600" },
  heroActionsRow: { flexDirection: "row", gap: 10 },
  heroActionBtn: { flex: 1 },
  primaryRunBtn: { marginTop: 2 },
  contextToggleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 10, paddingHorizontal: 12, borderRadius: 10, backgroundColor: "rgba(255,255,255,0.03)", borderWidth: 1, borderColor: "rgba(255,255,255,0.06)" },
  contextToggleLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  contextToggleText: { color: COLORS.text, fontSize: 13, fontWeight: "600" },
  contextToggleMeta: { color: COLORS.muted, fontSize: 11.5 },
  contextDrawer: { paddingTop: 4, gap: 4 },
  row2: { flexDirection: "row", gap: 10 },
  col: { flex: 1 },
  symptomRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  micBtn: { width: 44, height: 44, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border },
  symptomChip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.05)", borderWidth: 1, borderColor: "rgba(255,255,255,0.08)" },
  symptomChipText: { color: COLORS.text, fontSize: 12, fontWeight: "600" },
safe: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  brandBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  brandBadgeText: { fontWeight: "800", fontSize: 16, color: "#0b1120" },
  brandTitle: { color: COLORS.text, fontSize: 19, fontWeight: "700", letterSpacing: -0.3 },
  brandSub: { color: COLORS.muted, fontSize: 12, letterSpacing: 0.1 },
  pinIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
  },
  body: { flex: 1 },
  scrollContent: { padding: 14, paddingBottom: 32 },
  card: {
    backgroundColor: "#0F151E",
    borderRadius: 16,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.06)",
    shadowColor: "#000",
    shadowOpacity: 0.28,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  cardHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
    gap: 8,
  },
  cardTitle: {
  aiDetectText: { color: "#67E8F9", fontSize: 12.5, fontWeight: "600", lineHeight: 17, marginBottom: 10 },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    width: "100%",
    marginTop: 12,
    marginBottom: 14,
  },
  chip: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", paddingHorizontal: 11, paddingVertical: 6, marginRight: 7, marginBottom: 7, borderRadius: 999, backgroundColor: "#162235", borderWidth: 1, borderColor: "#2E4663" },
  chipActive: { backgroundColor: "rgba(34, 211, 238, 0.22)", borderColor: "#22D3EE" },
  chipText: { color: "#CBD5E1", fontSize: 12, fontWeight: "700", lineHeight: 15 },
  chipTextActive: { color: "#ECFEFF", fontSize: 12, fontWeight: "800", lineHeight: 15 },
  actionStrip: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    marginTop: 10,
    marginBottom: 12,
  },
  aiPill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: "rgba(16, 185, 129, 0.15)", borderWidth: 1, borderColor: COLORS.green },
  aiPillText: { color: COLORS.green, fontSize: 11, fontWeight: "700" },
    color: COLORS.accent,
    fontSize: 12.5,
    fontWeight: "800",
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  catGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 10 },
  catPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.07)",
  },
  catPillActive: {
    backgroundColor: "rgba(56,189,248,0.12)",
    borderColor: "rgba(56,189,248,0.45)",
  },
  catPillText: { color: COLORS.muted, fontSize: 12.5, fontWeight: "700" },
  catPillTextActive: { color: COLORS.accent },
  label: { color: COLORS.muted, fontSize: 12, fontWeight: "600", marginBottom: 4, marginTop: 8 },
  input: {
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: COLORS.text,
    fontSize: 15,
  },
  inputVerify: {
    borderWidth: 2,
    borderColor: COLORS.amber,
    backgroundColor: "rgba(245,158,11,0.12)",
  },
  row2: { flexDirection: "row", gap: 8 },
  cameraZone: {
    marginTop: 12,
    marginBottom: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: COLORS.border,
    backgroundColor: "rgba(15,23,42,0.5)",
    alignItems: "center",
  },
  previewImg: { width: "100%", height: 210, borderRadius: 10, marginTop: 10 },
  photoInfo: { color: COLORS.muted, fontSize: 12, marginTop: 8, textAlign: "center" },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  btnDisabled: { opacity: 0.62 },
  btnPrimary: { backgroundColor: "#38BDF8" },
  btnPrimaryText: { color: "#03131D", fontWeight: "700", fontSize: 14.5, letterSpacing: 0.1 },
  btnGreen: { backgroundColor: "#10B981" },
  btnGreenText: { color: "#FFFFFF", fontWeight: "700", fontSize: 15, letterSpacing: 0.2 },
  btnAmber: { backgroundColor: COLORS.amber },
  btnAmberText: { color: "#1c1917", fontWeight: "800", fontSize: 14.5 },
  btnSecondary: {
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  btnSecondaryText: { color: COLORS.text, fontWeight: "700", fontSize: 14 },
  smallBtn: {
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  smallBtnText: { color: COLORS.text, fontSize: 12, fontWeight: "700" },
  banner: {
    marginHorizontal: 14,
    marginTop: 10,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  bannerOk: { backgroundColor: "rgba(34,197,94,0.18)", borderColor: COLORS.green },
  bannerWarn: { backgroundColor: "rgba(245,158,11,0.18)", borderColor: COLORS.amber },
  bannerError: { backgroundColor: "rgba(239,68,68,0.18)", borderColor: COLORS.red },
  bannerText: { color: COLORS.text, fontSize: 13 },
  statRow: { flexDirection: "row", gap: 8, marginBottom: 10 },
  statBox: {
    flex: 1,
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 9,
    alignItems: "center",
  },
  statLabel: { color: COLORS.muted, fontSize: 10, fontWeight: "700" },
  statVal: { color: COLORS.text, fontSize: 13, fontWeight: "700", marginTop: 2, textAlign: "center" },
  verdictBox: {
    backgroundColor: "rgba(56,189,248,0.1)",
    borderLeftWidth: 3,
    borderLeftColor: COLORS.accent,
    paddingLeft: 12,
    paddingVertical: 6,
    padding: 10,
    borderRadius: 8,
    marginBottom: 10,
  },
  verdictText: { color: COLORS.text, fontSize: 13.5 },
  toolsText: { color: COLORS.muted, fontSize: 12, marginTop: 4 },
  subHeading: { color: COLORS.accent, fontSize: 13, fontWeight: "700", marginBottom: 6 },
  stepItem: { color: "#e2e8f0", fontSize: 13.5, marginBottom: 6, lineHeight: 19 },
  recallBox: {
    backgroundColor: "rgba(245,158,11,0.12)",
    borderLeftWidth: 3,
    borderLeftColor: COLORS.amber,
    padding: 10,
    borderRadius: 8,
    marginTop: 8,
  },
  recallText: { color: "#fde68a", fontSize: 13 },
  sevRow: { flexDirection: "row", gap: 6, marginTop: 4 },
  sevPill: {
    flex: 1,
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: "center",
  },
  sevPillActive: { borderColor: COLORS.accent, backgroundColor: "rgba(56,189,248,0.16)" },
  sevPillText: { color: COLORS.muted, fontSize: 12, fontWeight: "700" },
  sevPillTextActive: { color: COLORS.accent },
  summaryBox: {
    backgroundColor: "rgba(15,23,42,0.7)",
    borderLeftWidth: 3,
    borderLeftColor: COLORS.green,
    padding: 10,
    borderRadius: 8,
    marginBottom: 12,
  },
  summaryText: { color: "#cbd5e1", fontSize: 13, lineHeight: 19 },
  bucketTitle: { color: COLORS.muted, fontSize: 11.5, fontWeight: "700", marginBottom: 6 },
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 11,
    marginBottom: 6,
  },
  linkTitle: { color: COLORS.text, fontSize: 13.5, fontWeight: "600", flex: 1 },
  sourcePill: {
    backgroundColor: "rgba(56,189,248,0.12)",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
  },
  sourcePillFallback: { backgroundColor: "rgba(148,163,184,0.12)" },
  sourcePillText: { color: COLORS.accent, fontSize: 11, fontWeight: "700" },
  badge: {
    backgroundColor: "rgba(56,189,248,0.18)",
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 99,
  },
  badgeText: { color: "#7dd3fc", fontSize: 11, fontWeight: "700" },
  historyCard: {
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  historyTitle: { color: COLORS.text, fontSize: 15, fontWeight: "700", flex: 1 },
  historyMeta: { color: COLORS.muted, fontSize: 12, marginTop: 2 },
  filterChip: {
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
    marginRight: 6,
  },
  filterChipActive: { borderColor: COLORS.accent, backgroundColor: "rgba(56,189,248,0.16)" },
  filterChipText: { color: COLORS.muted, fontSize: 12.5, fontWeight: "700" },
  filterChipTextActive: { color: COLORS.accent },
  guideCard: {
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  guideTitle: { color: COLORS.text, fontSize: 15, fontWeight: "700", flex: 1 },
  guideMeta: { color: COLORS.muted, fontSize: 12, marginBottom: 8 },
  guideLinks: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 },
  partPill: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
   width: "48.5%", minWidth: 140, justifyContent: "center", alignItems: "center" },
  partPillText: { color: COLORS.accent, fontSize: 12, fontWeight: "700", flexShrink: 1 } ,
  mutedText: { color: COLORS.muted, fontSize: 13 },
  footer: {
    color: COLORS.muted,
    fontSize: 11,
    textAlign: "center",
    marginTop: 10,
    lineHeight: 16,
  },
  tabBarWrap: {
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  tabBar: { flexDirection: "row", paddingTop: 8, paddingBottom: 4 },
  tabItem: { flex: 1, alignItems: "center", justifyContent: "center", gap: 3 },
  tabLabel: { color: COLORS.muted, fontSize: 11, fontWeight: "600" },
  tabLabelActive: { color: COLORS.accent },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.72)",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 18,
  },
});
