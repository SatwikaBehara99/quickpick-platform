'use client';

import { CatalogSuggestionItem, ShopSummary } from '@quickpick/shared-types';
import {
  findCatalogProductCandidates,
  matchCatalogProduct,
  parseShoppingListInput,
  parseSingleShoppingListLine,
} from '@quickpick/validation';
import { usePathname } from 'next/navigation';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  CheckCircleIcon,
  ClipboardListIcon,
  CloseIcon,
  MapPinIcon,
  PencilIcon,
  SearchIcon,
  TrashIcon,
} from '@/components/ui/Icons';
import { formatPriceMinor } from '@/data/demo-customer-data';
import { fetchProductSuggestions, fetchShopById, fetchShops } from '@/lib/api';
import { resolvePortalFromPortOrPath } from '@/lib/portal';
import { ShoppingListDraftItem } from '@/types/customer';

export function ShoppingListSheet() {
  const pathname = usePathname();
  const [clientPort, setClientPort] = useState<string | null>(null);
  const {
    selectedCity,
    activeCoordinates,
    shoppingList,
    setShoppingList,
    isShoppingListOpen,
    openShoppingList,
    closeShoppingList,
    applyShoppingListToShop,
  } = useCustomerStore();

  const [singleInput, setSingleInput] = useState('');
  const [bulkInput, setBulkInput] = useState('');
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [suggestions, setSuggestions] = useState<CatalogSuggestionItem[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);

  const [shopSearch, setShopSearch] = useState('');
  const [radiusMode, setRadiusMode] = useState<'5' | '10' | 'all'>('5');
  const [nearbyShops, setNearbyShops] = useState<ShopSummary[]>([]);
  const [shopsLoading, setShopsLoading] = useState(false);
  const [transferringShopId, setTransferringShopId] = useState<string | null>(null);
  const [transferError, setTransferError] = useState<string | null>(null);
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editQtyInput, setEditQtyInput] = useState('1');
  const [editError, setEditError] = useState<string | null>(null);
  const [focusedQtyRowId, setFocusedQtyRowId] = useState<string | null>(null);
  const [rowDrafts, setRowDrafts] = useState<
    Record<string, { text: string; qty: string; error: string | null; dirty: boolean }>
  >({});
  const [savingRowId, setSavingRowId] = useState<string | null>(null);
  const [savedRowId, setSavedRowId] = useState<string | null>(null);
  const [rowCandidates, setRowCandidates] = useState<Record<string, CatalogSuggestionItem[]>>({});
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

  const resolveCatalogMatchForRow = useCallback(
    async (
      rowId: string,
      expectedRawText: string,
      parsedDraft: {
        normalizedName: string;
        attributes?: string | null;
        rawText: string;
        shopHint?: string | null;
      },
      expectedRevision: number,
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
        if ((rowRevisionRef.current[rowId] ?? 0) !== expectedRevision) {
          return;
        }
        if (catalogMatches.length === 0) {
          setRowCandidates((prev) => {
            if (!prev[rowId]) return prev;
            const next = { ...prev };
            delete next[rowId];
            return next;
          });
          return;
        }

        const hintLower = parsedDraft.shopHint?.toLowerCase().trim();
        const prioritized = [...catalogMatches].sort((a, b) => {
          const aHint = hintLower && a.shopName.toLowerCase().includes(hintLower) ? 1 : 0;
          const bHint = hintLower && b.shopName.toLowerCase().includes(hintLower) ? 1 : 0;
          if (aHint !== bHint) return bHint - aHint;
          const aPref = preferredShopId && a.shopId === preferredShopId ? 1 : 0;
          const bPref = preferredShopId && b.shopId === preferredShopId ? 1 : 0;
          return bPref - aPref;
        });

        const pool = hintLower
          ? prioritized.filter((sug) => sug.shopName.toLowerCase().includes(hintLower))
          : prioritized;
        const activePool = pool.length > 0 ? pool : prioritized;

        const literalProducts = findCatalogProductCandidates(
          parsedDraft,
          activePool.map((s) => s.product),
        );
        const literalSugMatches = literalProducts
          .map((prod) => activePool.find((s) => s.product.id === prod.id))
          .filter((s): s is CatalogSuggestionItem => Boolean(s));

        if ((rowRevisionRef.current[rowId] ?? 0) !== expectedRevision) {
          return;
        }

        // Only auto-attach if single match is truly reliable; otherwise offer optional chips without substituting
        const reliableAutoMatch =
          literalSugMatches.length === 1
            ? matchCatalogProduct(
                parsedDraft,
                literalSugMatches[0].shopId,
                [literalSugMatches[0].product],
              )
            : null;
        if (literalSugMatches.length === 1 && reliableAutoMatch) {
          const matchedSug = literalSugMatches[0];
          setRowCandidates((prev) => {
            const next = { ...prev };
            delete next[rowId];
            return next;
          });
          setShoppingList((prev) =>
            prev.map((item) =>
              item.id === rowId &&
                item.rawText === expectedRawText &&
                (rowRevisionRef.current[rowId] ?? 0) === expectedRevision
                ? {
                  ...item,
                  matchedProduct: matchedSug.product,
                  matchedShopId: matchedSug.shopId,
                  matchedShopName: matchedSug.shopName,
                  matchedShopNeighborhood: matchedSug.shopNeighborhood,
                }
                : item,
            ),
          );
          return;
        }

        const plausibleChoices = literalSugMatches;
        if (plausibleChoices.length > 0) {
          setRowCandidates((prev) => ({
            ...prev,
            [rowId]: plausibleChoices.slice(0, 6),
          }));
        } else {
          setRowCandidates((prev) => {
            if (!prev[rowId]) return prev;
            const next = { ...prev };
            delete next[rowId];
            return next;
          });
        }
      } catch {
        // Non-blocking catalog lookup; item remains usable in the list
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
    let customCount = 0;
    let subtotalMinor = 0;
    for (const row of shoppingList) {
      if (row.matchedProduct) {
        matchedCount += 1;
        subtotalMinor += row.matchedProduct.priceMinor * row.orderQuantity;
      } else {
        customCount += 1;
      }
    }
    return { matchedCount, customCount, subtotalMinor };
  }, [shoppingList]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setClientPort(window.location.port || null);
    }
  }, []);

  const portal = resolvePortalFromPortOrPath(pathname, clientPort);
  const showFab =
    portal === 'customer' &&
    (pathname === '/' || pathname === '/customer' || pathname.startsWith('/customer/shops'));

  // Debounced live product suggestions while typing
  useEffect(() => {
    const q = singleInput.trim();
    if (portal !== 'customer' || !isShoppingListOpen || q.length < 2) {
      setSuggestions([]);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      setSuggestionsLoading(true);
      fetchProductSuggestions(
        {
          q,
          cityId: radiusMode === 'all' ? undefined : selectedCity?.id,
          lat: activeCoordinates?.latitude,
          lng: activeCoordinates?.longitude,
          radiusKm: radiusMode === 'all' ? undefined : Number(radiusMode),
        },
        controller.signal,
      )
        .then((res) => setSuggestions(res))
        .catch(() => setSuggestions([]))
        .finally(() => setSuggestionsLoading(false));
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    activeCoordinates?.latitude,
    activeCoordinates?.longitude,
    isShoppingListOpen,
    portal,
    radiusMode,
    selectedCity?.id,
    singleInput,
  ]);

  // Load candidate shops matching search/radius when drawer opens
  useEffect(() => {
    if (portal !== 'customer' || !isShoppingListOpen) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setShopsLoading(true);
      fetchShops(
        {
          cityId: radiusMode === 'all' ? undefined : selectedCity?.id,
          search: shopSearch.trim() || undefined,
          lat: activeCoordinates?.latitude,
          lng: activeCoordinates?.longitude,
          radiusKm: radiusMode === 'all' ? undefined : Number(radiusMode),
          sort: 'distance',
        },
        controller.signal,
      )
        .then((res) => setNearbyShops(res))
        .catch(() => setNearbyShops([]))
        .finally(() => setShopsLoading(false));
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    activeCoordinates?.latitude,
    activeCoordinates?.longitude,
    isShoppingListOpen,
    portal,
    radiusMode,
    selectedCity?.id,
    shopSearch,
  ]);

  if (portal !== 'customer') {
    return null;
  }

  const handleAddSingleRow = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseSingleShoppingListLine(singleInput, shoppingList.length);
    if (!parsed) return;
    const newId = `list-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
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
    rowRevisionRef.current[newId] = 1;
    void resolveCatalogMatchForRow(newId, parsed.rawText, parsed, 1);
  };

  const handleAddMatchedSuggestion = (item: CatalogSuggestionItem) => {
    const parsed = parseSingleShoppingListLine(singleInput, shoppingList.length);
    const nextItem: ShoppingListDraftItem = {
      id: `list-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      rawText: singleInput.trim() || item.product.name,
      normalizedName: item.product.name,
      quantity: parsed?.quantity ?? 1,
      unit: parsed?.unit ?? item.product.unitLabel,
      attributes: parsed?.attributes ?? null,
      orderQuantity: parsed?.orderQuantity ?? 1,
      matchedProduct: item.product,
      matchedShopId: item.shopId,
      matchedShopName: item.shopName,
      matchedShopNeighborhood: item.shopNeighborhood,
    };
    setShoppingList((prev) => [...prev, nextItem]);
    setSingleInput('');
    setSuggestions([]);
  };

  const handleBulkParse = () => {
    const parsed = parseShoppingListInput(bulkInput);
    if (parsed.length === 0) return;
    const baseTs = Date.now();
    const newRows: ShoppingListDraftItem[] = parsed.map((item, idx) => ({
      ...item,
      id: `list-${baseTs}-${idx}`,
    }));
    setShoppingList((prev) => [...prev, ...newRows]);
    setBulkInput('');
    setShowBulkPaste(false);
    for (const row of newRows) {
      rowRevisionRef.current[row.id] = 1;
      void resolveCatalogMatchForRow(row.id, row.rawText, row, 1);
    }
  };

  const commitRowDraft = useCallback(
    (
      rowId: string,
      draftOverride?: { text: string; qty: string },
      expectedRevision?: number,
    ): ShoppingListDraftItem | null => {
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

      const parsedQty = Number(trimmedQty);
      if (!Number.isInteger(parsedQty) || parsedQty < 1 || parsedQty > 50) {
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
            error: 'Please include the item name alongside the quantity.',
            dirty: true,
          },
        }));
        return null;
      }

      const composedRaw = `${parsedQty} ${cleanName}`;
      const reparsed = parseSingleShoppingListLine(composedRaw);
      const nextNormalizedName = reparsed?.normalizedName ?? cleanName;
      const nextDraft = {
        normalizedName: nextNormalizedName,
        attributes: reparsed?.attributes ?? row.attributes ?? null,
        rawText: composedRaw,
        shopHint: reparsed?.shopHint ?? null,
      };

      const stillMatchesProduct =
        row.matchedProduct &&
        matchCatalogProduct(
          nextDraft,
          row.matchedShopId ?? '',
          [row.matchedProduct],
        );

      const updatedRow: ShoppingListDraftItem = {
        ...row,
        rawText: composedRaw,
        normalizedName: nextNormalizedName,
        shopHint: nextDraft.shopHint,
        quantity: parsedQty,
        unit: reparsed?.unit ?? row.unit,
        attributes: nextDraft.attributes,
        orderQuantity: parsedQty,
        matchedProduct: stillMatchesProduct ? row.matchedProduct : undefined,
        matchedShopId: stillMatchesProduct ? row.matchedShopId : undefined,
        matchedShopName: stillMatchesProduct ? row.matchedShopName : undefined,
        matchedShopNeighborhood: stillMatchesProduct
          ? row.matchedShopNeighborhood
          : undefined,
      };

      const activeRevision = rowRevisionRef.current[rowId] ?? 0;
      setShoppingList((prev) =>
        prev.map((item) => (item.id === rowId ? updatedRow : item)),
      );
      setRowDrafts((prev) => ({
        ...prev,
        [rowId]: {
          text: composedRaw,
          qty: String(parsedQty),
          error: null,
          dirty: false,
        },
      }));
      setSavingRowId((curr) => (curr === rowId ? null : curr));
      setSavedRowId(rowId);
      setTimeout(() => {
        setSavedRowId((curr) => (curr === rowId ? null : curr));
      }, 1800);

      if (!stillMatchesProduct) {
        void resolveCatalogMatchForRow(
          rowId,
          composedRaw,
          nextDraft,
          activeRevision,
          row.matchedShopId,
        );
      }

      return updatedRow;
    },
    [resolveCatalogMatchForRow, setShoppingList],
  );

  const scheduleRowCommit = (
    rowId: string,
    draftSnapshot: { text: string; qty: string },
    revision: number,
  ) => {
    const existingTimer = rowDebounceTimersRef.current[rowId];
    if (existingTimer) {
      clearTimeout(existingTimer);
    }
    setSavingRowId(rowId);
    rowDebounceTimersRef.current[rowId] = setTimeout(() => {
      delete rowDebounceTimersRef.current[rowId];
      commitRowDraft(rowId, draftSnapshot, revision);
    }, 220);
  };

  const handleLiveNameChange = (row: ShoppingListDraftItem, nextText: string) => {
    const nextRev = (rowRevisionRef.current[row.id] ?? 0) + 1;
    rowRevisionRef.current[row.id] = nextRev;

    const currentQty =
      rowDraftsRef.current[row.id]?.qty ?? String(Math.max(1, row.orderQuantity || 1));
    let syncedQty = currentQty;
    const leadingQtyMatch = nextText.trim().match(/^(\d+)\s+(.+)$/);
    if (leadingQtyMatch) {
      syncedQty = leadingQtyMatch[1];
    }

    const nextSnapshot = { text: nextText, qty: syncedQty };
    setRowDrafts((prev) => ({
      ...prev,
      [row.id]: {
        text: nextText,
        qty: syncedQty,
        error: null,
        dirty: true,
      },
    }));

    const parsedQtyNum = Number(syncedQty.trim());
    if (
      nextText.trim() &&
      /^\d+$/.test(syncedQty.trim()) &&
      parsedQtyNum >= 1 &&
      parsedQtyNum <= 50
    ) {
      scheduleRowCommit(row.id, nextSnapshot, nextRev);
    } else if (rowDebounceTimersRef.current[row.id]) {
      clearTimeout(rowDebounceTimersRef.current[row.id]);
      delete rowDebounceTimersRef.current[row.id];
      setSavingRowId((curr) => (curr === row.id ? null : curr));
    }
  };

  const handleLiveQtyChange = (row: ShoppingListDraftItem, nextQtyRaw: string) => {
    const nextRev = (rowRevisionRef.current[row.id] ?? 0) + 1;
    rowRevisionRef.current[row.id] = nextRev;

    const currentText =
      rowDraftsRef.current[row.id]?.text ??
      `${Math.max(1, row.orderQuantity || 1)} ${row.normalizedName}`;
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
      [row.id]: {
        text: syncedText,
        qty: nextQtyRaw,
        error: null,
        dirty: true,
      },
    }));

    if (trimmed && Number.isInteger(numericCandidate) && numericCandidate >= 1 && numericCandidate <= 50) {
      scheduleRowCommit(row.id, nextSnapshot, nextRev);
    } else {
      if (rowDebounceTimersRef.current[row.id]) {
        clearTimeout(rowDebounceTimersRef.current[row.id]);
        delete rowDebounceTimersRef.current[row.id];
      }
      setSavingRowId((curr) => (curr === row.id ? null : curr));
    }
  };

  const handleLiveRowBlur = (rowId: string) => {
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

  const startExplicitEditRow = (row: ShoppingListDraftItem) => {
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
    setEditQtyInput(baseQty);
    setEditError(null);
  };

  const handleExplicitEditNameChange = (nextText: string) => {
    setEditName(nextText);
    setEditError(null);
    const leadingQtyMatch = nextText.trim().match(/^(\d+)\s+(.+)$/);
    if (leadingQtyMatch) {
      setEditQtyInput(leadingQtyMatch[1]);
    }
  };

  const handleExplicitEditQtyChange = (nextRaw: string) => {
    setEditQtyInput(nextRaw);
    setEditError(null);
    const trimmed = nextRaw.trim();
    if (!trimmed) return;
    if (/^\d+$/.test(trimmed)) {
      const parsedNum = Number(trimmed);
      if (parsedNum >= 1 && parsedNum <= 50) {
        setEditName((prev) => {
          const prevTrimmed = prev.trim();
          if (/^\d+\s+/.test(prevTrimmed)) {
            return prevTrimmed.replace(/^\d+/, String(parsedNum));
          }
          return prevTrimmed ? `${parsedNum} ${prevTrimmed}` : prev;
        });
      }
    }
  };

  const handleExplicitEditQtyBlur = () => {
    const trimmed = editQtyInput.trim();
    if (!trimmed) {
      setEditError('Please enter a quantity between 1 and 50.');
      return;
    }
    if (!/^\d+$/.test(trimmed)) {
      setEditError('Quantity must be a whole positive number (1–50).');
      return;
    }
    const num = Number(trimmed);
    if (!Number.isInteger(num) || num < 1 || num > 50) {
      setEditError('Quantity must be between 1 and 50.');
    }
  };

  const cancelExplicitEditRow = () => {
    setEditingRowId(null);
    setEditName('');
    setEditQtyInput('1');
    setEditError(null);
  };

  const saveExplicitEditRow = (row: ShoppingListDraftItem) => {
    const rawTrimmed = editName.trim();
    const trimmedQty = editQtyInput.trim();
    if (!rawTrimmed) {
      setEditError('Item description cannot be empty.');
      return;
    }
    if (!trimmedQty || !/^\d+$/.test(trimmedQty)) {
      setEditError('Please enter a valid whole quantity between 1 and 50.');
      return;
    }
    const num = Number(trimmedQty);
    if (!Number.isInteger(num) || num < 1 || num > 50) {
      setEditError('Quantity must be between 1 and 50.');
      return;
    }
    const nextRev = (rowRevisionRef.current[row.id] ?? 0) + 1;
    rowRevisionRef.current[row.id] = nextRev;
    if (rowDebounceTimersRef.current[row.id]) {
      clearTimeout(rowDebounceTimersRef.current[row.id]);
      delete rowDebounceTimersRef.current[row.id];
    }
    const committed = commitRowDraft(row.id, { text: rawTrimmed, qty: trimmedQty }, nextRev);
    if (committed) {
      setEditingRowId(null);
      setEditError(null);
    }
  };

  const flushAllPendingDrafts = useCallback((): ShoppingListDraftItem[] => {
    for (const [id, timer] of Object.entries(rowDebounceTimersRef.current)) {
      clearTimeout(timer);
      delete rowDebounceTimersRef.current[id];
    }
    let snapshotList = shoppingListRef.current;
    for (const row of shoppingListRef.current) {
      const draft = rowDraftsRef.current[row.id];
      if (draft?.dirty) {
        const committed = commitRowDraft(row.id, draft, rowRevisionRef.current[row.id]);
        if (committed) {
          snapshotList = snapshotList.map((item) => (item.id === row.id ? committed : item));
        }
      }
    }
    return snapshotList;
  }, [commitRowDraft]);

  const handleCloseList = useCallback(() => {
    flushAllPendingDrafts();
    closeShoppingList();
  }, [closeShoppingList, flushAllPendingDrafts]);

  const assignRowSuggestion = (rowId: string, sug: CatalogSuggestionItem) => {
    setShoppingList((prev) =>
      prev.map((item) =>
        item.id === rowId
          ? {
            ...item,
            matchedProduct: sug.product,
            matchedShopId: sug.shopId,
            matchedShopName: sug.shopName,
            matchedShopNeighborhood: sug.shopNeighborhood,
          }
          : item,
      ),
    );
    setRowCandidates((prev) => {
      const next = { ...prev };
      delete next[rowId];
      return next;
    });
  };

  const handleSendToShop = async (shop: ShopSummary) => {
    const finalizedList = flushAllPendingDrafts();
    if (finalizedList.length === 0) return;
    setTransferringShopId(shop.id);
    setTransferError(null);
    try {
      const fullShop = await fetchShopById(
        shop.id,
        activeCoordinates?.latitude,
        activeCoordinates?.longitude,
      );
      applyShoppingListToShop(fullShop, finalizedList);
    } catch (err) {
      setTransferError(
        err instanceof Error ? err.message : 'Unable to load shop menu for pricing. Please retry.',
      );
    } finally {
      setTransferringShopId(null);
    }
  };

  return (
    <>
      {showFab && (
        <button
          type="button"
          onClick={openShoppingList}
          data-testid="floating-shopping-list-btn"
          aria-label="Open Shopping List"
          className="fixed bottom-6 right-6 z-30 flex items-center gap-2 rounded-full bg-brand px-4 py-3.5 text-sm font-bold text-white shadow-elevated transition hover:scale-[1.03] hover:bg-brand-hover active:scale-95"
        >
          <ClipboardListIcon className="h-4 w-4 text-sky-100" />
          <span>Shopping List</span>
          {shoppingList.length > 0 && (
            <span className="rounded-full bg-pink-500 px-2 py-0.5 text-xs font-extrabold text-white">
              {shoppingList.length}
            </span>
          )}
        </button>
      )}

      {isShoppingListOpen && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-slate-950/55 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCloseList();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Quick Pick Shopping List"
            data-testid="shopping-list-drawer"
            className="flex h-full w-full sm:max-w-lg md:max-w-xl flex-col overflow-hidden border-l border-border bg-elevated text-fg shadow-elevated"
          >
            <div className="flex items-center justify-between border-b border-border bg-surface px-6 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <ClipboardListIcon className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                  <h2 className="text-lg font-extrabold tracking-tight text-fg">
                    Shopping List
                  </h2>
                </div>
                <p className="mt-0.5 text-xs font-medium text-fg-secondary">
                  Add items in plain language, edit quantities live, and select a local shop.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseList}
                aria-label="Close Shopping List"
                className="rounded-lg border border-border bg-surface-muted p-1.5 text-fg-secondary hover:border-border-strong hover:text-fg"
              >
                <CloseIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
              {/* Row & Natural-Language Entry */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                    Add Items (Natural Language)
                  </span>
                  <button
                    type="button"
                    data-testid="toggle-bulk-list-btn"
                    onClick={() => setShowBulkPaste((v) => !v)}
                    className="text-xs font-semibold text-brand hover:underline"
                  >
                    {showBulkPaste ? 'Single row input' : 'Paste multi-line list'}
                  </button>
                </div>

                {showBulkPaste ? (
                  <div className="space-y-2">
                    <textarea
                      rows={4}
                      data-testid="shopping-list-bulk-input"
                      value={bulkInput}
                      onChange={(e) => setBulkInput(e.target.value)}
                      placeholder={'4 Mirchi Bajjis\n1 Mixture Packet\n3 White Notebooks, 200 Pages\nHalf-Kilogram Eggs'}
                      className="w-full rounded-xl border border-border bg-surface p-3 text-sm text-fg outline-none focus:border-brand"
                    />
                    <Button
                      size="sm"
                      data-testid="shopping-list-parse-bulk-btn"
                      onClick={handleBulkParse}
                      disabled={!bulkInput.trim()}
                    >
                      Parse & Add Items to List
                    </Button>
                  </div>
                ) : (
                  <form onSubmit={handleAddSingleRow} className="space-y-2">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        data-testid="shopping-list-item-input"
                        value={singleInput}
                        onChange={(e) => setSingleInput(e.target.value)}
                        placeholder="e.g. 4 Mirchi Bajjis or 3 White Notebooks, 200 Pages"
                        className="flex-1 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-fg outline-none focus:border-brand"
                      />
                      <Button
                        type="submit"
                        data-testid="shopping-list-add-btn"
                        disabled={!singleInput.trim()}
                      >
                        Add
                      </Button>
                    </div>

                    {/* Live Catalog Suggestions while typing */}
                    {(suggestionsLoading || suggestions.length > 0) && (
                      <div
                        data-testid="shopping-list-suggestions"
                        className="rounded-xl border border-border bg-surface p-2 shadow-sm"
                      >
                        <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
                          {suggestionsLoading
                            ? 'Searching catalog...'
                            : 'Live Catalog Suggestions (Click to Match)'}
                        </div>
                        {suggestions.map((sug) => (
                          <button
                            key={sug.product.id}
                            type="button"
                            data-testid={`suggestion-item-${sug.product.id}`}
                            onClick={() => handleAddMatchedSuggestion(sug)}
                            className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition hover:bg-surface-muted"
                          >
                            <div>
                              <div className="font-semibold text-fg">
                                {sug.product.name} ·{' '}
                                <span className="text-brand">
                                  {formatPriceMinor(sug.product.priceMinor, sug.product.currency)}
                                </span>
                              </div>
                              <div className="text-[11px] text-fg-muted">
                                {sug.shopName} ({sug.shopNeighborhood}) ·{' '}
                                {sug.product.isAvailable && sug.product.stockCount > 0
                                  ? `${sug.product.stockCount} in stock`
                                  : 'Out of stock'}
                              </div>
                            </div>
                            <Badge variant={sug.shopIsOpen ? 'success' : 'neutral'}>
                              {sug.shopIsOpen ? 'Open' : 'Closed'}
                            </Badge>
                          </button>
                        ))}
                      </div>
                    )}
                  </form>
                )}
              </div>

              {/* Shopping List Rows */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-fg-secondary">
                    Your List ({shoppingList.length})
                  </span>
                  {shoppingList.length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      data-testid="clear-shopping-list-btn"
                      onClick={() => setShoppingList([])}
                      className="border-rose-300 text-rose-700 hover:border-rose-400 hover:bg-rose-50 dark:border-rose-500/40 dark:text-rose-300 dark:hover:bg-rose-500/15"
                    >
                      <TrashIcon className="h-3.5 w-3.5" />
                      Clear List
                    </Button>
                  )}
                </div>

                {shoppingList.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border-strong bg-surface p-5 text-center text-xs font-medium text-fg-secondary">
                    Add items above (e.g. &quot;2 Water Bottles&quot; or &quot;4 Onion Dosa - Sri Kanaka Mahalakshmi Tiffins&quot;).
                  </div>
                ) : (
                  <div className="space-y-3" data-testid="shopping-list-rows">
                    {shoppingList.map((row) => {
                      const isEditing = editingRowId === row.id;
                      const liveDraft = rowDrafts[row.id] ?? {
                        text: `${Math.max(1, row.orderQuantity || 1)} ${row.shopHint ? `${row.normalizedName} - ${row.shopHint}` : row.normalizedName
                          }`,
                        qty: String(Math.max(1, row.orderQuantity || 1)),
                        error: null,
                        dirty: false,
                      };
                      const lineTotalMinor = row.matchedProduct
                        ? row.matchedProduct.priceMinor * row.orderQuantity
                        : null;
                      return (
                        <div
                          key={row.id}
                          data-testid={`shopping-list-row-${row.id}`}
                          className={`space-y-2.5 rounded-2xl border p-4 shadow-sm transition ${
                            isEditing
                              ? 'border-2 border-blue-600 bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/30'
                              : 'border-border bg-surface hover:border-border-strong'
                          }`}
                        >
                          {isEditing ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                saveExplicitEditRow(row);
                              }}
                              className="space-y-2.5"
                            >
                              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                                <div className="grid min-w-0 flex-1 grid-cols-1 gap-2.5 sm:grid-cols-[1fr_5.75rem]">
                                  <label className="block space-y-1">
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-fg-secondary">
                                      Item Name
                                    </span>
                                    <input
                                      type="text"
                                      data-testid={`edit-list-name-${row.id}`}
                                      aria-label="Edit item name"
                                      value={editName}
                                      onChange={(e) => handleExplicitEditNameChange(e.target.value)}
                                      className="w-full rounded-xl border-2 border-border-strong bg-elevated px-3 py-2 text-sm font-bold text-fg outline-none focus:border-blue-600 dark:focus:border-blue-400"
                                      autoFocus
                                    />
                                  </label>
                                  <label className="block space-y-1">
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-fg-secondary">
                                      Qty
                                    </span>
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      data-testid={`edit-list-qty-${row.id}`}
                                      aria-label="Edit item quantity"
                                      value={editQtyInput}
                                      onChange={(e) => handleExplicitEditQtyChange(e.target.value)}
                                      onBlur={handleExplicitEditQtyBlur}
                                      className="w-full rounded-xl border-2 border-border-strong bg-elevated px-3 py-2 text-center text-sm font-extrabold text-fg outline-none focus:border-blue-600 dark:focus:border-blue-400"
                                    />
                                  </label>
                                </div>
                                <div className="ml-auto flex shrink-0 items-center justify-end gap-2">
                                  <Button
                                    type="submit"
                                    size="sm"
                                    variant="primary"
                                    data-testid={`save-list-item-${row.id}`}
                                    className="bg-blue-600 font-bold text-white hover:bg-blue-700"
                                  >
                                    Save
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    data-testid={`cancel-list-item-${row.id}`}
                                    onClick={cancelExplicitEditRow}
                                    className="font-bold"
                                  >
                                    Cancel
                                  </Button>
                                </div>
                              </div>
                              {editError && (
                                <div
                                  role="alert"
                                  data-testid={`edit-list-error-${row.id}`}
                                  className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200"
                                >
                                  {editError}
                                </div>
                              )}
                            </form>
                          ) : (
                            <>
                              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                <div className="min-w-0 flex-1 space-y-2">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-base font-extrabold tracking-tight text-fg">
                                      {row.orderQuantity} {row.normalizedName}
                                    </span>
                                    {row.attributes && (
                                      <Badge variant="neutral">{row.attributes}</Badge>
                                    )}
                                    {savingRowId === row.id ? (
                                      <Badge variant="brand">Saving...</Badge>
                                    ) : savedRowId === row.id ? (
                                      <Badge variant="success">
                                        <CheckCircleIcon className="h-3 w-3" />
                                        Saved
                                      </Badge>
                                    ) : null}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2 text-xs">
                                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-2 py-1 text-xs font-bold text-blue-900 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-200">
                                      <span>Qty:</span>
                                      <input
                                        type="text"
                                        inputMode="numeric"
                                        data-testid={`live-list-qty-${row.id}`}
                                        aria-label="Live item quantity"
                                        value={liveDraft.qty}
                                        onFocus={() => setFocusedQtyRowId(row.id)}
                                        onChange={(e) => handleLiveQtyChange(row, e.target.value)}
                                        onBlur={() => handleLiveRowBlur(row.id)}
                                        className="h-6 w-11 rounded-md border border-blue-300 bg-white px-1 text-center text-xs font-extrabold text-fg outline-none focus:border-blue-600 dark:border-blue-400/50 dark:bg-slate-900"
                                      />
                                      {row.unit && (
                                        <span className="text-[11px] font-semibold opacity-80">
                                          {row.unit}
                                        </span>
                                      )}
                                    </label>

                                    {row.matchedProduct && lineTotalMinor !== null ? (
                                      <span className="inline-flex items-center rounded-lg border border-emerald-300/70 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-200">
                                        {row.matchedShopName} ({row.matchedProduct.name}) ·{' '}
                                        {formatPriceMinor(row.matchedProduct.priceMinor)} ×{' '}
                                        {row.orderQuantity} ={' '}
                                        <strong className="ml-1 font-extrabold">
                                          {formatPriceMinor(lineTotalMinor)}
                                        </strong>
                                      </span>
                                    ) : (
                                      <Badge variant="warning">
                                        Price to be confirmed by shop
                                      </Badge>
                                    )}
                                  </div>
                                </div>

                                <div className="ml-auto flex shrink-0 items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    data-testid={`edit-list-item-${row.id}`}
                                    aria-label={`Edit ${row.rawText}`}
                                    onClick={() => startExplicitEditRow(row)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-blue-300 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 transition hover:bg-blue-100 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-200 dark:hover:bg-blue-500/25"
                                  >
                                    <PencilIcon className="h-3.5 w-3.5" />
                                    <span>Edit</span>
                                  </button>
                                  <button
                                    type="button"
                                    data-testid={`remove-list-item-${row.id}`}
                                    aria-label={`Remove ${row.rawText}`}
                                    onClick={() => {
                                      if (rowDebounceTimersRef.current[row.id]) {
                                        clearTimeout(rowDebounceTimersRef.current[row.id]);
                                        delete rowDebounceTimersRef.current[row.id];
                                      }
                                      if (editingRowId === row.id) cancelExplicitEditRow();
                                      rowRevisionRef.current[row.id] =
                                        (rowRevisionRef.current[row.id] ?? 0) + 1;
                                      setShoppingList((prev) =>
                                        prev.filter((item) => item.id !== row.id),
                                      );
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25"
                                  >
                                    <TrashIcon className="h-3.5 w-3.5" />
                                    <span>Remove</span>
                                  </button>
                                </div>
                              </div>

                              {liveDraft.error && (
                                <div
                                  role="alert"
                                  data-testid={`edit-list-error-${row.id}`}
                                  className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200"
                                >
                                  {liveDraft.error}
                                </div>
                              )}

                              {!row.matchedProduct && (rowCandidates[row.id]?.length ?? 0) > 0 && (
                                <div className="space-y-1.5 rounded-xl border border-blue-200 bg-blue-50/70 p-2.5 text-xs dark:border-blue-500/30 dark:bg-blue-950/25">
                                  <div className="font-bold text-blue-900 dark:text-blue-200">
                                    Matching catalog varieties (optional — select one or keep your custom request):
                                  </div>
                                  <div className="flex flex-wrap gap-1.5">
                                    {rowCandidates[row.id].map((cand) => (
                                      <button
                                        key={`${row.id}-${cand.product.id}`}
                                        type="button"
                                        onClick={() => assignRowSuggestion(row.id, cand)}
                                        className="rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-left text-xs font-semibold text-fg transition hover:border-blue-600 hover:text-blue-700 dark:hover:text-blue-300"
                                      >
                                        {cand.product.name} · {formatPriceMinor(cand.product.priceMinor)} /{' '}
                                        {cand.product.unitLabel} ({cand.shopName})
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      );
                    })}

                    {matchedSummary.matchedCount > 0 && (
                      <div
                        data-testid="shopping-list-subtotal"
                        className="flex items-center justify-between rounded-xl border border-blue-300 bg-blue-50 px-4 py-3 text-sm dark:border-blue-500/40 dark:bg-blue-950/35"
                      >
                        <span className="font-bold text-blue-950 dark:text-blue-100">
                          Matched Items Subtotal ({matchedSummary.matchedCount}{' '}
                          {matchedSummary.matchedCount === 1 ? 'item' : 'items'}
                          {matchedSummary.customCount > 0
                            ? ` · ${matchedSummary.customCount} custom`
                            : ''}
                          )
                        </span>
                        <span className="text-base font-extrabold text-blue-950 dark:text-white">
                          {formatPriceMinor(matchedSummary.subtotalMinor)}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Shop Selection: Specific Shop Search vs Nearby Radius */}
              <div className="space-y-3 border-t border-border pt-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-fg-muted">
                    <MapPinIcon className="h-3.5 w-3.5 text-brand" />
                    Choose Shop for This List
                  </div>
                  <div className="flex gap-1 text-[11px] font-semibold">
                    {(
                      [
                        { id: '5', label: '5 km' },
                        { id: '10', label: '10 km' },
                        { id: 'all', label: 'All City' },
                      ] as const
                    ).map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        data-testid={`list-radius-${r.id}`}
                        onClick={() => setRadiusMode(r.id)}
                        className={`rounded-md px-2 py-1 ${radiusMode === r.id
                          ? 'bg-brand text-white'
                          : 'bg-surface-muted text-fg-secondary'
                          }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="relative flex items-center">
                  <SearchIcon className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-fg-muted" />
                  <input
                    type="text"
                    data-testid="shopping-list-shop-search"
                    value={shopSearch}
                    onChange={(e) => setShopSearch(e.target.value)}
                    placeholder="Search specific shop (e.g. Ganesh Sweets)..."
                    className="w-full rounded-xl border border-border bg-surface py-2 pl-9 pr-3 text-xs text-fg outline-none focus:border-brand"
                  />
                </div>

                {transferError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                    {transferError}
                  </div>
                )}
                {shopsLoading ? (
                  <p className="text-xs text-fg-muted">Finding nearby approved shops...</p>
                ) : nearbyShops.length === 0 ? (
                  <p className="text-xs text-fg-muted">
                    No matching shops found within this radius. Try switching to 10 km or All City.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {nearbyShops.slice(0, 6).map((shop) => (
                      <div
                        key={shop.id}
                        data-testid={`list-shop-option-${shop.id}`}
                        className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-bold text-fg">{shop.name}</div>
                          <div className="text-xs text-fg-muted">
                            {shop.category} · {shop.neighborhood}
                            {shop.distanceKm !== undefined ? ` · ${shop.distanceKm.toFixed(1)} km` : ''}
                          </div>
                        </div>
                        <Button
                          size="sm"
                          disabled={shoppingList.length === 0 || transferringShopId === shop.id}
                          data-testid={`send-list-to-${shop.id}`}
                          onClick={() => void handleSendToShop(shop)}
                        >
                          {transferringShopId === shop.id ? 'Loading...' : 'Select Shop'}
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
