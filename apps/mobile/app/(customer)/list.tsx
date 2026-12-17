import { CatalogSuggestionItem, ShopSummary } from '@quickpick/shared-types';
import {
  findCatalogProductCandidates,
  matchCatalogProduct,
  parseShoppingListInput,
  parseSingleShoppingListLine,
} from '@quickpick/validation';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AppHeader } from '../../src/components/AppHeader';
import {
  MobileBadge,
  MobileButton,
  MobileCard,
  MobileEmptyState,
} from '../../src/components/MobileUI';
import { useMobileApp } from '../../src/context/MobileAppProvider';
import { fetchProductSuggestions, fetchShopById, fetchShops } from '../../src/lib/api';
import { MobileShoppingListDraft } from '../../src/lib/cart-helpers';
import { formatPriceMinor } from '../../src/lib/format';
import { useMobileTheme } from '../../src/theme/ThemeProvider';

function distanceKmBetween(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export default function MobileShoppingListScreen() {
  const router = useRouter();
  const { colors } = useMobileTheme();
  const {
    selectedCity,
    activeCoordinates,
    shoppingList,
    setShoppingList,
    applyShoppingListToShop,
  } = useMobileApp();

  const [singleInput, setSingleInput] = useState('');
  const [bulkInput, setBulkInput] = useState('');
  const [showBulk, setShowBulk] = useState(false);
  const [suggestions, setSuggestions] = useState<CatalogSuggestionItem[]>([]);
  const [shopSearch, setShopSearch] = useState('');
  const [radiusMode, setRadiusMode] = useState<'5' | '10' | 'all'>('5');
  const [shops, setShops] = useState<ShopSummary[]>([]);
  const [loadingShops, setLoadingShops] = useState(false);
  const [selectingShopId, setSelectingShopId] = useState<string | null>(null);
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editQty, setEditQty] = useState('1');
  const [editError, setEditError] = useState<string | null>(null);
  const [focusedQtyRowId, setFocusedQtyRowId] = useState<string | null>(null);
  const [rowDrafts, setRowDrafts] = useState<
    Record<string, { text: string; qty: string; error: string | null; dirty: boolean }>
  >({});
  const [savingRowId, setSavingRowId] = useState<string | null>(null);
  const [savedRowId, setSavedRowId] = useState<string | null>(null);
  const rowRevisionRef = useRef<Record<string, number>>({});
  const rowDebounceTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const rowDraftsRef = useRef(rowDrafts);
  const shoppingListRef = useRef(shoppingList);
  const focusedQtyRowIdRef = useRef<string | null>(null);

  useEffect(() => {
    rowDraftsRef.current = rowDrafts;
  }, [rowDrafts]);

  useEffect(() => {
    shoppingListRef.current = shoppingList;
  }, [shoppingList]);

  useEffect(() => {
    focusedQtyRowIdRef.current = focusedQtyRowId;
  }, [focusedQtyRowId]);

  useEffect(() => {
    setRowDrafts((prev) => {
      const next: typeof prev = {};
      for (const row of shoppingList) {
        const existing = prev[row.id];
        if (existing?.dirty || focusedQtyRowIdRef.current === row.id) {
          next[row.id] = existing ?? {
            text: `${Math.max(1, Math.min(50, row.orderQuantity || 1))} ${row.normalizedName}`,
            qty: String(Math.max(1, Math.min(50, row.orderQuantity || 1))),
            error: null,
            dirty: false,
          };
        } else {
          const itemLabel = row.shopHint
            ? `${row.normalizedName} - ${row.shopHint}`
            : row.normalizedName;
          const qtyStr = String(Math.max(1, Math.min(50, row.orderQuantity || 1)));
          next[row.id] = {
            text: `${qtyStr} ${itemLabel}`,
            qty: qtyStr,
            error: null,
            dirty: false,
          };
        }
      }
      return next;
    });
  }, [shoppingList]);

  useEffect(() => {
    const timers = rowDebounceTimersRef.current;
    return () => {
      for (const timer of Object.values(timers)) {
        clearTimeout(timer);
      }
    };
  }, []);

  const resolveCatalogMatch = useCallback(
    async (
      rowId: string,
      expectedRaw: string,
      parsedDraft: {
        normalizedName: string;
        attributes?: string | null;
        rawText: string;
        shopHint?: string | null;
      },
      preferredShopId?: string | null,
    ) => {
      try {
        const searchTerm = parsedDraft.shopHint
          ? `${parsedDraft.normalizedName} ${parsedDraft.shopHint}`
          : parsedDraft.normalizedName;
        if (searchTerm.trim().length < 2) return;
        const catalogMatches = await fetchProductSuggestions({
          q: searchTerm,
          cityId: radiusMode === 'all' ? undefined : selectedCity?.id,
          lat: activeCoordinates?.latitude,
          lng: activeCoordinates?.longitude,
          radiusKm: radiusMode === 'all' ? undefined : Number(radiusMode),
        });
        if (catalogMatches.length === 0) return;

        const hintLower = parsedDraft.shopHint?.toLowerCase().trim();
        const prioritized = [...catalogMatches].sort((a, b) => {
          const aHint = hintLower && a.shopName.toLowerCase().includes(hintLower) ? 1 : 0;
          const bHint = hintLower && b.shopName.toLowerCase().includes(hintLower) ? 1 : 0;
          if (aHint !== bHint) return bHint - aHint;
          const aPref = preferredShopId && a.shopId === preferredShopId ? 1 : 0;
          const bPref = preferredShopId && b.shopId === preferredShopId ? 1 : 0;
          return bPref - aPref;
        });

        const literalProducts = findCatalogProductCandidates(
          parsedDraft,
          prioritized.map((s) => s.product),
        );
        const literalMatches = literalProducts
          .map((prod) => prioritized.find((s) => s.product.id === prod.id))
          .filter((s): s is CatalogSuggestionItem => Boolean(s));

        if (literalMatches.length !== 1) return;
        const matchedSug = literalMatches[0];

        setShoppingList((prev) =>
          prev.map((item) =>
            item.id === rowId && item.rawText === expectedRaw
              ? {
                  ...item,
                  matchedProduct: matchedSug.product,
                  matchedShop: {
                    id: matchedSug.shopId,
                    ownerId: '',
                    cityId: matchedSug.shopCityId,
                    name: matchedSug.shopName,
                    neighborhood: matchedSug.shopNeighborhood,
                    category: '',
                    tagline: '',
                    description: null,
                    address: matchedSug.shopNeighborhood,
                    latitude: 0,
                    longitude: 0,
                    status: 'APPROVED' as ShopSummary['status'],
                    isOpen: matchedSug.shopIsOpen,
                    rating: 4.8,
                    reviewCount: 0,
                    prepMinutesMin: 10,
                    prepMinutesMax: 20,
                    openHours: '',
                    pickupInstructions: '',
                    accentGradient: '',
                    createdAt: '',
                  },
                }
              : item,
          ),
        );
      } catch {
        // Non-blocking
      }
    },
    [
      activeCoordinates?.latitude,
      activeCoordinates?.longitude,
      radiusMode,
      selectedCity?.id,
      setShoppingList,
    ],
  );

  const matchedSummary = useMemo(() => {
    let matchedCount = 0;
    let subtotalMinor = 0;
    for (const row of shoppingList) {
      if (row.matchedProduct) {
        matchedCount += 1;
        subtotalMinor += row.matchedProduct.priceMinor * row.orderQuantity;
      }
    }
    return { matchedCount, subtotalMinor };
  }, [shoppingList]);

  useEffect(() => {
    const q = singleInput.trim();
    if (q.length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      fetchProductSuggestions({
        q,
        cityId: radiusMode === 'all' ? undefined : selectedCity?.id,
        lat: activeCoordinates?.latitude,
        lng: activeCoordinates?.longitude,
        radiusKm: radiusMode === 'all' ? undefined : Number(radiusMode),
      })
        .then((res) => setSuggestions(res))
        .catch(() => setSuggestions([]));
    }, 220);
    return () => clearTimeout(timer);
  }, [
    activeCoordinates?.latitude,
    activeCoordinates?.longitude,
    radiusMode,
    selectedCity?.id,
    singleInput,
  ]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setLoadingShops(true);
      fetchShops({
        cityId: radiusMode === 'all' ? undefined : selectedCity?.id,
        search: shopSearch.trim() || undefined,
        lat: activeCoordinates?.latitude,
        lng: activeCoordinates?.longitude,
        sort: 'distance',
      })
        .then((list) => {
          if (radiusMode === 'all' || !activeCoordinates) {
            setShops(list);
            return;
          }
          const maxKm = Number(radiusMode);
          setShops(
            list.filter((s) => {
              const d =
                s.distanceKm ??
                distanceKmBetween(
                  activeCoordinates.latitude,
                  activeCoordinates.longitude,
                  s.latitude,
                  s.longitude,
                );
              return d <= maxKm;
            }),
          );
        })
        .catch(() => setShops([]))
        .finally(() => setLoadingShops(false));
    }, 180);
    return () => clearTimeout(timer);
  }, [
    activeCoordinates,
    radiusMode,
    selectedCity?.id,
    shopSearch,
  ]);

  const handleAddRow = () => {
    const parsed = parseSingleShoppingListLine(singleInput, shoppingList.length);
    if (!parsed) return;
    const newId = `mlist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setShoppingList((prev) => [
      ...prev,
      {
        ...parsed,
        id: newId,
      },
    ]);
    if (parsed.shopHint && !shopSearch.trim()) {
      setShopSearch(parsed.shopHint);
    }
    setSingleInput('');
    setSuggestions([]);
    void resolveCatalogMatch(newId, parsed.rawText, parsed);
  };

  const handleAddSuggestion = (item: CatalogSuggestionItem) => {
    const parsed = parseSingleShoppingListLine(singleInput, shoppingList.length);
    const nextItem: MobileShoppingListDraft = {
      id: `mlist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      rawText: singleInput.trim() || item.product.name,
      normalizedName: item.product.name,
      quantity: parsed?.quantity ?? 1,
      unit: parsed?.unit ?? item.product.unitLabel,
      attributes: parsed?.attributes ?? null,
      orderQuantity: parsed?.orderQuantity ?? 1,
      matchedProduct: item.product,
      matchedShop: {
        id: item.shopId,
        ownerId: '',
        cityId: item.shopCityId,
        name: item.shopName,
        neighborhood: item.shopNeighborhood,
        category: '',
        tagline: '',
        description: null,
        address: item.shopNeighborhood,
        latitude: 0,
        longitude: 0,
        status: 'APPROVED' as ShopSummary['status'],
        isOpen: item.shopIsOpen,
        rating: 4.8,
        reviewCount: 0,
        prepMinutesMin: 10,
        prepMinutesMax: 20,
        openHours: '',
        pickupInstructions: '',
        accentGradient: '',
        createdAt: '',
      },
    };
    setShoppingList((prev) => [...prev, nextItem]);
    setSingleInput('');
    setSuggestions([]);
  };

  const handleParseBulk = () => {
    const parsed = parseShoppingListInput(bulkInput);
    if (parsed.length === 0) return;
    const baseTs = Date.now();
    const nextRows: MobileShoppingListDraft[] = parsed.map((item, idx) => ({
      ...item,
      id: `mlist-${baseTs}-${idx}`,
    }));
    setShoppingList((prev) => [...prev, ...nextRows]);
    setBulkInput('');
    setShowBulk(false);
    for (const row of nextRows) {
      void resolveCatalogMatch(row.id, row.rawText, row);
    }
  };

  const commitRowDraft = useCallback(
    (
      rowId: string,
      draftOverride?: { text: string; qty: string },
      expectedRevision?: number,
    ): MobileShoppingListDraft | null => {
      if (
        expectedRevision !== undefined &&
        (rowRevisionRef.current[rowId] ?? 0) !== expectedRevision
      ) {
        return null;
      }
      const row = shoppingListRef.current.find((item) => item.id === rowId);
      const currentDraft = draftOverride ?? rowDraftsRef.current[rowId];
      if (!row || !currentDraft) return row ?? null;

      const rawTrimmed = currentDraft.text.trim();
      const trimmedQty = currentDraft.qty.trim();
      if (!rawTrimmed) {
        setSavingRowId((curr) => (curr === rowId ? null : curr));
        setRowDrafts((prev) => ({
          ...prev,
          [rowId]: {
            ...(prev[rowId] ?? { text: '', qty: currentDraft.qty, dirty: true }),
            error: 'Item name cannot be empty.',
            dirty: true,
          },
        }));
        return null;
      }
      if (!trimmedQty || !/^\d+$/.test(trimmedQty)) {
        setSavingRowId((curr) => (curr === rowId ? null : curr));
        setRowDrafts((prev) => ({
          ...prev,
          [rowId]: {
            ...(prev[rowId] ?? { text: currentDraft.text, qty: currentDraft.qty, dirty: true }),
            error: 'Enter a valid quantity between 1 and 50.',
            dirty: true,
          },
        }));
        return null;
      }
      const safeQty = Number(trimmedQty);
      if (!Number.isInteger(safeQty) || safeQty < 1 || safeQty > 50) {
        setSavingRowId((curr) => (curr === rowId ? null : curr));
        setRowDrafts((prev) => ({
          ...prev,
          [rowId]: {
            ...(prev[rowId] ?? { text: currentDraft.text, qty: currentDraft.qty, dirty: true }),
            error: 'Quantity must be between 1 and 50.',
            dirty: true,
          },
        }));
        return null;
      }
      const explicitLeading = rawTrimmed.match(/^(\d+)\s+(.+)$/);
      const cleanName = explicitLeading ? explicitLeading[2].trim() : rawTrimmed;
      if (!cleanName) {
        setSavingRowId((curr) => (curr === rowId ? null : curr));
        setRowDrafts((prev) => ({
          ...prev,
          [rowId]: {
            ...(prev[rowId] ?? { text: currentDraft.text, qty: currentDraft.qty, dirty: true }),
            error: 'Include an item name.',
            dirty: true,
          },
        }));
        return null;
      }
      const composedRaw = `${safeQty} ${cleanName}`;
      const reparsed = parseSingleShoppingListLine(composedRaw);
      const nextDraft = {
        normalizedName: reparsed?.normalizedName ?? cleanName,
        attributes: reparsed?.attributes ?? row.attributes ?? null,
        rawText: composedRaw,
        shopHint: reparsed?.shopHint ?? null,
      };
      const stillMatches =
        row.matchedProduct &&
        matchCatalogProduct(
          { ...nextDraft, matchedShopId: row.matchedShop?.id ?? null },
          row.matchedShop?.id ?? '',
          [row.matchedProduct],
        );

      const updatedRow: MobileShoppingListDraft = {
        ...row,
        rawText: composedRaw,
        normalizedName: nextDraft.normalizedName,
        shopHint: nextDraft.shopHint,
        quantity: safeQty,
        unit: reparsed?.unit ?? row.unit,
        attributes: nextDraft.attributes,
        orderQuantity: safeQty,
        matchedProduct: stillMatches ? row.matchedProduct : undefined,
        matchedShop: stillMatches ? row.matchedShop : undefined,
      };

      setShoppingList((prev) => prev.map((item) => (item.id === rowId ? updatedRow : item)));
      setRowDrafts((prev) => ({
        ...prev,
        [rowId]: { text: composedRaw, qty: String(safeQty), error: null, dirty: false },
      }));
      setSavingRowId((curr) => (curr === rowId ? null : curr));
      setSavedRowId(rowId);
      setTimeout(() => {
        setSavedRowId((curr) => (curr === rowId ? null : curr));
      }, 1800);
      if (!stillMatches) {
        void resolveCatalogMatch(rowId, composedRaw, nextDraft, row.matchedShop?.id);
      }
      return updatedRow;
    },
    [resolveCatalogMatch, setShoppingList],
  );

  const scheduleRowCommit = (
    rowId: string,
    draftSnapshot: { text: string; qty: string },
    revision: number,
  ) => {
    const existingTimer = rowDebounceTimersRef.current[rowId];
    if (existingTimer) clearTimeout(existingTimer);
    setSavingRowId(rowId);
    rowDebounceTimersRef.current[rowId] = setTimeout(() => {
      delete rowDebounceTimersRef.current[rowId];
      commitRowDraft(rowId, draftSnapshot, revision);
    }, 220);
  };

  const handleLiveNameChange = (row: MobileShoppingListDraft, nextText: string) => {
    const nextRev = (rowRevisionRef.current[row.id] ?? 0) + 1;
    rowRevisionRef.current[row.id] = nextRev;
    const currentQty = rowDraftsRef.current[row.id]?.qty ?? String(Math.max(1, row.orderQuantity || 1));
    const leadingQtyMatch = nextText.trim().match(/^(\d+)\s+(.+)$/);
    const syncedQty = leadingQtyMatch ? leadingQtyMatch[1] : currentQty;
    const nextSnapshot = { text: nextText, qty: syncedQty };
    setRowDrafts((prev) => ({
      ...prev,
      [row.id]: { text: nextText, qty: syncedQty, error: null, dirty: true },
    }));
    const numQty = Number(syncedQty.trim());
    if (nextText.trim() && /^\d+$/.test(syncedQty.trim()) && numQty >= 1 && numQty <= 50) {
      scheduleRowCommit(row.id, nextSnapshot, nextRev);
    }
  };

  const handleLiveQtyChange = (row: MobileShoppingListDraft, nextQtyRaw: string) => {
    const nextRev = (rowRevisionRef.current[row.id] ?? 0) + 1;
    rowRevisionRef.current[row.id] = nextRev;
    const currentText =
      rowDraftsRef.current[row.id]?.text ?? `${Math.max(1, row.orderQuantity || 1)} ${row.normalizedName}`;
    let syncedText = currentText;
    const trimmed = nextQtyRaw.trim();
    const numericCandidate = /^\d+$/.test(trimmed) ? Number(trimmed) : NaN;
    if (trimmed && Number.isInteger(numericCandidate) && numericCandidate >= 1 && numericCandidate <= 50) {
      const prevTrimmed = currentText.trim();
      if (/^\d+\s+/.test(prevTrimmed)) {
        syncedText = prevTrimmed.replace(/^\d+/, String(numericCandidate));
      } else if (prevTrimmed) {
        syncedText = `${numericCandidate} ${prevTrimmed}`;
      }
    }
    const nextSnapshot = { text: syncedText, qty: nextQtyRaw };
    setRowDrafts((prev) => ({
      ...prev,
      [row.id]: { text: syncedText, qty: nextQtyRaw, error: null, dirty: true },
    }));
    if (trimmed && Number.isInteger(numericCandidate) && numericCandidate >= 1 && numericCandidate <= 50) {
      scheduleRowCommit(row.id, nextSnapshot, nextRev);
    } else {
      const t = rowDebounceTimersRef.current[row.id];
      if (t) {
        clearTimeout(t);
        delete rowDebounceTimersRef.current[row.id];
      }
      setSavingRowId((curr) => (curr === row.id ? null : curr));
    }
  };

  const handleLiveBlur = (rowId: string) => {
    setFocusedQtyRowId((curr) => (curr === rowId ? null : curr));
    const timer = rowDebounceTimersRef.current[rowId];
    if (timer) {
      clearTimeout(timer);
      delete rowDebounceTimersRef.current[rowId];
    }
    const draft = rowDraftsRef.current[rowId];
    if (draft?.dirty) {
      commitRowDraft(rowId, draft, rowRevisionRef.current[rowId]);
    }
  };

  const startExplicitEdit = (row: MobileShoppingListDraft) => {
    if (rowDebounceTimersRef.current[row.id]) {
      clearTimeout(rowDebounceTimersRef.current[row.id]);
      delete rowDebounceTimersRef.current[row.id];
    }
    setSavingRowId((curr) => (curr === row.id ? null : curr));
    const currentDraft = rowDraftsRef.current[row.id];
    const baseQty =
      currentDraft?.qty && /^\d+$/.test(currentDraft.qty.trim())
        ? currentDraft.qty.trim()
        : String(Math.max(1, Math.min(50, row.orderQuantity || 1)));
    const baseLabel =
      currentDraft?.text.trim() ||
      `${baseQty} ${row.shopHint ? `${row.normalizedName} - ${row.shopHint}` : row.normalizedName}`;
    setEditingRowId(row.id);
    setEditName(baseLabel);
    setEditQty(baseQty);
    setEditError(null);
  };

  const handleExplicitEditName = (nextText: string) => {
    setEditName(nextText);
    setEditError(null);
    const leadingQtyMatch = nextText.trim().match(/^(\d+)\s+(.+)$/);
    if (leadingQtyMatch) setEditQty(leadingQtyMatch[1]);
  };

  const handleExplicitEditQty = (nextVal: string) => {
    setEditQty(nextVal);
    setEditError(null);
    const trimmed = nextVal.trim();
    if (!trimmed) return;
    if (/^\d+$/.test(trimmed)) {
      const parsedNum = Number(trimmed);
      if (parsedNum >= 1 && parsedNum <= 50) {
        setEditName((prev) => {
          const prevTrimmed = prev.trim();
          if (/^\d+\s+/.test(prevTrimmed)) return prevTrimmed.replace(/^\d+/, String(parsedNum));
          return prevTrimmed ? `${parsedNum} ${prevTrimmed}` : prev;
        });
      }
    }
  };

  const saveExplicitEdit = (row: MobileShoppingListDraft) => {
    const rawTrimmed = editName.trim();
    const trimmedQty = editQty.trim();
    if (!rawTrimmed) {
      setEditError('Item name cannot be empty.');
      return;
    }
    if (!trimmedQty || !/^\d+$/.test(trimmedQty)) {
      setEditError('Enter a valid quantity between 1 and 50.');
      return;
    }
    const safeQty = Number(trimmedQty);
    if (!Number.isInteger(safeQty) || safeQty < 1 || safeQty > 50) {
      setEditError('Quantity must be between 1 and 50.');
      return;
    }
    const nextRev = (rowRevisionRef.current[row.id] ?? 0) + 1;
    rowRevisionRef.current[row.id] = nextRev;
    const committed = commitRowDraft(row.id, { text: rawTrimmed, qty: trimmedQty }, nextRev);
    if (committed) {
      setEditingRowId(null);
      setEditError(null);
    }
  };

  const handleSelectShop = async (shop: ShopSummary) => {
    let finalized = shoppingListRef.current;
    for (const [id, timer] of Object.entries(rowDebounceTimersRef.current)) {
      clearTimeout(timer);
      delete rowDebounceTimersRef.current[id];
    }
    for (const row of shoppingListRef.current) {
      const draft = rowDraftsRef.current[row.id];
      if (draft?.dirty) {
        const committed = commitRowDraft(row.id, draft, rowRevisionRef.current[row.id]);
        if (committed) {
          finalized = finalized.map((item) => (item.id === row.id ? committed : item));
        }
      }
    }
    if (finalized.length === 0) return;
    setSelectingShopId(shop.id);
    try {
      const fullShop = await fetchShopById(
        shop.id,
        activeCoordinates
          ? { lat: activeCoordinates.latitude, lng: activeCoordinates.longitude }
          : undefined,
      );
      applyShoppingListToShop(fullShop, finalized);
      router.push('/(customer)/cart');
    } finally {
      setSelectingShopId(null);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
      <AppHeader title="Shopping List" showBack />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <MobileCard style={{ gap: 10 }}>
          <View style={styles.rowBetween}>
            <MobileBadge label="Natural-Language List" tone="brand" />
            <Pressable onPress={() => setShowBulk((v) => !v)}>
              <Text style={[styles.toggleLink, { color: colors.brand }]}>
                {showBulk ? 'Single item' : 'Paste multi-line list'}
              </Text>
            </Pressable>
          </View>

          {showBulk ? (
            <View style={{ gap: 8 }}>
              <TextInput
                testID="mobile-list-bulk-input"
                multiline
                numberOfLines={4}
                value={bulkInput}
                onChangeText={setBulkInput}
                placeholder={'4 Mirchi Bajjis\n1 Mixture Packet\n3 White Notebooks, 200 Pages'}
                placeholderTextColor={colors.fgMuted}
                style={[
                  styles.bulkInput,
                  {
                    color: colors.fg,
                    backgroundColor: colors.surfaceMuted,
                    borderColor: colors.borderStrong,
                  },
                ]}
              />
              <MobileButton
                testID="mobile-list-bulk-submit"
                label="Parse & Add Items"
                onPress={handleParseBulk}
                disabled={!bulkInput.trim()}
              />
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              <TextInput
                testID="mobile-list-input"
                value={singleInput}
                onChangeText={setSingleInput}
                onSubmitEditing={handleAddRow}
                placeholder="e.g. 4 Mirchi Bajjis or Half-Kilogram Eggs"
                placeholderTextColor={colors.fgMuted}
                style={[
                  styles.input,
                  {
                    color: colors.fg,
                    backgroundColor: colors.surfaceMuted,
                    borderColor: colors.borderStrong,
                  },
                ]}
              />
              <MobileButton
                testID="mobile-list-add-btn"
                label="+ Add Item to List"
                onPress={handleAddRow}
                disabled={!singleInput.trim()}
              />

              {suggestions.length > 0 && (
                <View
                  testID="mobile-list-suggestions"
                  style={[
                    styles.suggestionsBox,
                    { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.sugHeader, { color: colors.fgMuted }]}>
                    LIVE CATALOG SUGGESTIONS
                  </Text>
                  {suggestions.slice(0, 5).map((sug) => (
                    <Pressable
                      key={sug.product.id}
                      onPress={() => handleAddSuggestion(sug)}
                      style={[styles.sugRow, { borderTopColor: colors.border }]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.sugName, { color: colors.fg }]}>
                          {sug.product.name} · {formatPriceMinor(sug.product.priceMinor)}
                        </Text>
                        <Text style={[styles.sugShop, { color: colors.fgMuted }]}>
                          {sug.shopName} ({sug.shopNeighborhood})
                        </Text>
                      </View>
                      <MobileBadge label={sug.shopIsOpen ? 'Match' : 'Closed'} tone={sug.shopIsOpen ? 'success' : 'neutral'} />
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          )}
        </MobileCard>

        {/* Draft List Rows */}
        <View style={{ gap: 8 }}>
          <View style={styles.rowBetween}>
            <Text style={[styles.sectionTitle, { color: colors.fg }]}>
              Your Items ({shoppingList.length})
            </Text>
            {shoppingList.length > 0 && (
              <Pressable onPress={() => setShoppingList([])}>
                <Text style={[styles.toggleLink, { color: colors.dangerFg }]}>Clear List</Text>
              </Pressable>
            )}
          </View>

          {shoppingList.length === 0 ? (
            <MobileEmptyState
              title="Shopping list is empty"
              description="Type natural-language items above; unmatched items stay marked Needs Merchant Confirmation."
            />
          ) : (
            shoppingList.map((row) => {
              const isEditing = editingRowId === row.id;
              const liveDraft = rowDrafts[row.id] ?? {
                text: `${Math.max(1, row.orderQuantity || 1)} ${row.normalizedName}`,
                qty: String(Math.max(1, row.orderQuantity || 1)),
                error: null,
                dirty: false,
              };
              const lineTotalMinor = row.matchedProduct
                ? row.matchedProduct.priceMinor * row.orderQuantity
                : null;
              return (
                <MobileCard key={row.id} style={{ gap: 8 }}>
                  {isEditing ? (
                    <View style={{ gap: 8 }}>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <TextInput
                          testID={`mobile-edit-list-name-${row.id}`}
                          value={editName}
                          onChangeText={handleExplicitEditName}
                          placeholder="Item name"
                          placeholderTextColor={colors.fgMuted}
                          style={[
                            styles.input,
                            {
                              flex: 1,
                              color: colors.fg,
                              backgroundColor: colors.surfaceMuted,
                              borderColor: colors.borderStrong,
                            },
                          ]}
                        />
                        <TextInput
                          testID={`mobile-edit-list-qty-${row.id}`}
                          value={editQty}
                          onChangeText={handleExplicitEditQty}
                          keyboardType="number-pad"
                          placeholder="Qty"
                          placeholderTextColor={colors.fgMuted}
                          style={[
                            styles.input,
                            {
                              width: 68,
                              textAlign: 'center',
                              color: colors.fg,
                              backgroundColor: colors.surfaceMuted,
                              borderColor: colors.borderStrong,
                            },
                          ]}
                        />
                      </View>
                      {editError ? (
                        <Text style={{ color: colors.dangerFg, fontSize: 12, fontWeight: '600' }}>
                          {editError}
                        </Text>
                      ) : null}
                      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
                        <MobileButton
                          label="Cancel"
                          variant="outline"
                          onPress={() => {
                            setEditingRowId(null);
                            setEditError(null);
                          }}
                        />
                        <MobileButton label="Save" onPress={() => saveExplicitEdit(row)} />
                      </View>
                    </View>
                  ) : (
                    <>
                      <View style={styles.rowBetween}>
                        <Text style={[styles.itemRaw, { color: colors.fg, flex: 1 }]}>
                          {row.orderQuantity} {row.normalizedName}
                        </Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                          <Pressable onPress={() => startExplicitEdit(row)}>
                            <Text style={{ color: colors.brand, fontWeight: '700', fontSize: 12 }}>
                              Edit
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => {
                              if (rowDebounceTimersRef.current[row.id]) {
                                clearTimeout(rowDebounceTimersRef.current[row.id]);
                                delete rowDebounceTimersRef.current[row.id];
                              }
                              rowRevisionRef.current[row.id] =
                                (rowRevisionRef.current[row.id] ?? 0) + 1;
                              setShoppingList((prev) => prev.filter((item) => item.id !== row.id));
                            }}
                          >
                            <Text style={{ color: colors.dangerFg, fontWeight: '700', fontSize: 12 }}>
                              Remove
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                      {liveDraft.error ? (
                        <Text style={{ color: colors.dangerFg, fontSize: 12, fontWeight: '600' }}>
                          {liveDraft.error}
                        </Text>
                      ) : null}
                      <View style={styles.badgesRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Text style={{ fontSize: 12, fontWeight: '700', color: colors.brandSoftFg }}>
                            Qty:
                          </Text>
                          <TextInput
                            testID={`mobile-live-list-qty-${row.id}`}
                            value={liveDraft.qty}
                            onFocus={() => setFocusedQtyRowId(row.id)}
                            onChangeText={(q) => handleLiveQtyChange(row, q)}
                            onBlur={() => handleLiveBlur(row.id)}
                            keyboardType="number-pad"
                            style={[
                              styles.input,
                              {
                                width: 50,
                                paddingVertical: 4,
                                paddingHorizontal: 6,
                                textAlign: 'center',
                                color: colors.fg,
                                backgroundColor: colors.surfaceMuted,
                                borderColor: colors.borderStrong,
                                fontWeight: '800',
                              },
                            ]}
                          />
                        </View>
                        {savingRowId === row.id ? (
                          <MobileBadge label="Saving..." tone="brand" />
                        ) : savedRowId === row.id ? (
                          <MobileBadge label="Saved" tone="success" />
                        ) : null}
                        {row.matchedProduct && lineTotalMinor !== null ? (
                          <MobileBadge
                            label={`${row.matchedProduct.name} · ${formatPriceMinor(row.matchedProduct.priceMinor)} × ${row.orderQuantity} = ${formatPriceMinor(lineTotalMinor)}`}
                            tone="success"
                          />
                        ) : (
                          <MobileBadge label="Price to be confirmed by shop" tone="warning" />
                        )}
                      </View>
                    </>
                  )}
                </MobileCard>
              );
            })
          )}
          {matchedSummary.matchedCount > 0 && (
            <MobileCard
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                backgroundColor: colors.brandSoft,
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.brandSoftFg }}>
                Matched Catalog Subtotal ({matchedSummary.matchedCount})
              </Text>
              <Text style={{ fontSize: 14, fontWeight: '800', color: colors.fg }}>
                {formatPriceMinor(matchedSummary.subtotalMinor)}
              </Text>
            </MobileCard>
          )}
        </View>

        {/* Shop Selection */}
        <MobileCard style={{ gap: 10 }}>
          <Text style={[styles.sectionTitle, { color: colors.fg }]}>
            Choose Shop for This List
          </Text>
          <View style={styles.radiusRow}>
            {(['5', '10', 'all'] as const).map((r) => {
              const active = radiusMode === r;
              return (
                <Pressable
                  key={r}
                  onPress={() => setRadiusMode(r)}
                  style={[
                    styles.radiusPill,
                    {
                      backgroundColor: active ? colors.brand : colors.surfaceMuted,
                      borderColor: active ? colors.brand : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: active ? '#FFF' : colors.fgSecondary, fontSize: 12, fontWeight: '700' }}>
                    {r === 'all' ? 'All City' : `${r} km`}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <TextInput
            testID="mobile-list-shop-search"
            value={shopSearch}
            onChangeText={setShopSearch}
            placeholder="Search specific shop (e.g. Ganesh Sweets)..."
            placeholderTextColor={colors.fgMuted}
            style={[
              styles.input,
              {
                color: colors.fg,
                backgroundColor: colors.surfaceMuted,
                borderColor: colors.borderStrong,
              },
            ]}
          />

          {loadingShops ? (
            <Text style={{ color: colors.fgMuted, fontSize: 12 }}>Loading shops...</Text>
          ) : shops.length === 0 ? (
            <Text style={{ color: colors.fgMuted, fontSize: 12 }}>
              No matching shops in this radius. Try 10 km or All City.
            </Text>
          ) : (
            shops.slice(0, 6).map((shop) => (
              <View
                key={shop.id}
                style={[styles.shopPickRow, { borderTopColor: colors.border }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.sugName, { color: colors.fg }]}>{shop.name}</Text>
                  <Text style={[styles.sugShop, { color: colors.fgMuted }]}>
                    {shop.category} · {shop.neighborhood}
                  </Text>
                </View>
                <MobileButton
                  testID={`mobile-send-list-${shop.id}`}
                  label={selectingShopId === shop.id ? 'Loading...' : 'Use Shop'}
                  disabled={shoppingList.length === 0 || selectingShopId === shop.id}
                  onPress={() => void handleSelectShop(shop)}
                />
              </View>
            ))
          )}
        </MobileCard>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 14, paddingBottom: 40 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  toggleLink: { fontSize: 12, fontWeight: '700' },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
  },
  bulkInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    minHeight: 92,
    textAlignVertical: 'top',
  },
  suggestionsBox: { borderWidth: 1, borderRadius: 12, padding: 10, gap: 6 },
  sugHeader: { fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  sugRow: { borderTopWidth: 1, paddingTop: 8, flexDirection: 'row', alignItems: 'center', gap: 8 },
  sugName: { fontSize: 13, fontWeight: '700' },
  sugShop: { fontSize: 11 },
  sectionTitle: { fontSize: 15, fontWeight: '800' },
  itemRaw: { fontSize: 14, fontWeight: '700' },
  badgesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  radiusRow: { flexDirection: 'row', gap: 8 },
  radiusPill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  shopPickRow: { borderTopWidth: 1, paddingTop: 10, flexDirection: 'row', alignItems: 'center', gap: 8 },
});
