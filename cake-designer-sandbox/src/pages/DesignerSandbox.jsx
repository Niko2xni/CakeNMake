import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import CakeScene from '@/components/cake/CakeScene.jsx';
import ToolPanel from '@/components/cake/ToolPanel';
import PricingPanel from '@/components/cake/PricingPanel';
import { X, RotateCcw, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DEFAULT_CONFIG, getCenterItemLimit, getCenterItemCount } from '@/lib/cakeConfig';
import { adaptConfigToLegacy } from '@/lib/configAdapter';
import useCakeQuote from '@/hooks/use-cake-quote';

const INITIAL_CONFIG = DEFAULT_CONFIG;

function getActiveToolLabel(tool) {
  if (!tool) return null;
  const rawType = typeof tool === 'object' ? (tool.label || tool.type || '') : String(tool);
  if (rawType.includes('strawberry')) return 'Strawberry';
  if (rawType.includes('letterUpper') || rawType.includes('letterLower') || rawType.includes('number') || rawType.includes('center-letter') || rawType.includes('text')) {
    const letter = typeof tool === 'object' && tool.letter ? tool.letter : '';
    return letter ? `Letter "${letter}"` : 'Center Letter / Text';
  }
  if (rawType.includes('flower') || rawType.includes('rose')) return 'Flower';
  if (rawType.includes('piping')) return 'Piping';
  if (typeof tool === 'object' && tool.label) return tool.label;
  const cleaned = rawType.replace(/^center-/, '').replace(/-default$/, '').replace(/-/g, ' ');
  return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : 'Decoration';
}

function getConstrainedPlacementBannerLayout({
  containerWidth,
  bannerWidth = 320,
  isMobile = false,
  safeMargin = 12,
}) {
  const safeWidth = Math.max(100, containerWidth || 360);
  const maxAvailableWidth = Math.max(220, safeWidth - (safeMargin * 2));
  const effectiveWidth = Math.min(bannerWidth || 300, maxAvailableWidth);

  const isNarrow = isMobile || safeWidth < 640;
  const top = isNarrow ? 56 : 16;

  const left = Math.max(
    safeMargin,
    Math.min(
      safeWidth - effectiveWidth - safeMargin,
      Math.round((safeWidth - effectiveWidth) / 2)
    )
  );

  return {
    top: `${top}px`,
    left: `${left}px`,
    maxWidth: `${maxAvailableWidth}px`,
    width: 'max-content',
  };
}

export default function DesignerSandbox() {
  const [config, setConfig] = useState(INITIAL_CONFIG);
  const { quote, loading: quoteLoading, error: quoteError } = useCakeQuote(config);
  const [isBreakdownOpen, setIsBreakdownOpen] = useState(false);

  const [activeTool, setActiveTool] = useState(null);
  const activeToolRef = useRef(activeTool);
  useEffect(() => {
    activeToolRef.current = activeTool;
  }, [activeTool]);

  const [selectedCenterItemId, setSelectedCenterItemId] = useState(null);
  const selectedCenterItemIdRef = useRef(selectedCenterItemId);
  useEffect(() => {
    selectedCenterItemIdRef.current = selectedCenterItemId;
  }, [selectedCenterItemId]);

  const lastActiveToolBeforeSelectionRef = useRef(null);

  const [overlapWarning, setOverlapWarning] = useState(false);
  const [overlapMessage, setOverlapMessage] = useState(null);
  const overlapTimerRef = useRef(null);

  const [activeTab, setActiveTab] = useState('fundamentals');
  const [activeLayer, setActiveLayer] = useState(0);
  const [activeEdgeSlot, setActiveEdgeSlot] = useState('top');
  const [toolPanelModeUi, setToolPanelModeUi] = useState('design');
  const [expandedSections, setExpandedSections] = useState({
    structure: true,
    sponge: true,
    filling: true,
    exteriorFinish: true,
    surfaceTreatment: true,
  });

  const placeUndoStackRef = useRef([]);
  const placeRedoStackRef = useRef([]);
  const [, setPlaceHistoryVersion] = useState(0);

  const cakeSceneRef = useRef(null);
  const cakeContainerRef = useRef(null);
  const placementBannerRef = useRef(null);
  const [placementContainerDims, setPlacementContainerDims] = useState({
    width: typeof window !== 'undefined' ? window.innerWidth : 500,
    height: 350,
  });
  const [bannerDims, setBannerDims] = useState({ width: 320, height: 44 });

  useEffect(() => {
    if (!cakeContainerRef.current) return;
    const updateDims = () => {
      if (cakeContainerRef.current) {
        const rect = cakeContainerRef.current.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setPlacementContainerDims({
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          });
        }
      }
    };
    updateDims();
    const ro = new ResizeObserver(updateDims);
    ro.observe(cakeContainerRef.current);
    window.addEventListener('resize', updateDims);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateDims);
    };
  }, []);

  useEffect(() => {
    if (!placementBannerRef.current || !activeTool) return;
    const updateBanner = () => {
      if (placementBannerRef.current) {
        const rect = placementBannerRef.current.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setBannerDims((prev) => {
            const w = Math.round(rect.width);
            const h = Math.round(rect.height);
            if (prev.width === w && prev.height === h) return prev;
            return { width: w, height: h };
          });
        }
      }
    };
    updateBanner();
    const ro = new ResizeObserver(updateBanner);
    ro.observe(placementBannerRef.current);
    return () => ro.disconnect();
  }, [activeTool]);

  const placementBannerStyle = useMemo(() => {
    return getConstrainedPlacementBannerLayout({
      containerWidth: placementContainerDims.width,
      bannerWidth: bannerDims.width,
      isMobile: placementContainerDims.width < 768,
    });
  }, [placementContainerDims.width, bannerDims.width]);

  const setPlaceItems = useCallback((newItems) => {
    setConfig((prev) => {
      const prevItems = prev.place?.items || [];
      placeUndoStackRef.current = [
        ...placeUndoStackRef.current.slice(-29),
        prevItems,
      ];
      placeRedoStackRef.current = [];
      setPlaceHistoryVersion((v) => v + 1);

      const resolvedItems = typeof newItems === 'function' ? newItems(prevItems) : newItems;
      return {
        ...prev,
        place: {
          ...prev.place,
          items: resolvedItems,
        },
      };
    });
  }, []);

  const handlePlaceUndo = useCallback(() => {
    if (placeUndoStackRef.current.length === 0) return;
    const previousSnapshot = placeUndoStackRef.current.pop();
    setConfig((prev) => {
      const currentItems = prev.place?.items || [];
      placeRedoStackRef.current.unshift(currentItems);
      setPlaceHistoryVersion((v) => v + 1);
      return {
        ...prev,
        place: {
          ...prev.place,
          items: previousSnapshot,
        },
      };
    });
  }, []);

  const handlePlaceRedo = useCallback(() => {
    if (placeRedoStackRef.current.length === 0) return;
    const nextSnapshot = placeRedoStackRef.current.shift();
    setConfig((prev) => {
      const currentItems = prev.place?.items || [];
      placeUndoStackRef.current = [
        ...placeUndoStackRef.current.slice(-29),
        currentItems,
      ];
      setPlaceHistoryVersion((v) => v + 1);
      return {
        ...prev,
        place: {
          ...prev.place,
          items: nextSnapshot,
        },
      };
    });
  }, []);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (isBreakdownOpen) return;
      if (['INPUT', 'TEXTAREA'].includes(e.target?.tagName)) return;

      const isMac = typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/.test(navigator.platform);
      const isCmdOrCtrl = isMac ? e.metaKey : e.ctrlKey;

      if (isCmdOrCtrl && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handlePlaceUndo();
      } else if (
        (isCmdOrCtrl && e.key.toLowerCase() === 'y') ||
        (isCmdOrCtrl && e.shiftKey && e.key.toLowerCase() === 'z')
      ) {
        e.preventDefault();
        handlePlaceRedo();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isBreakdownOpen, handlePlaceUndo, handlePlaceRedo]);

  const handlePlacementBlocked = useCallback((reason) => {
    if (!reason) return;
    if (overlapTimerRef.current) clearTimeout(overlapTimerRef.current);
    let msg = "Can't place here — too close to another item";
    if (typeof reason === 'string' && (reason.startsWith('Notice:') || reason.startsWith('Warning:') || reason.includes(' '))) {
      msg = reason;
    } else if (reason === 'boundary') {
      msg = "Can't place here — too close to the cake edge";
    } else if (reason === 'edge-overlap') {
      msg = "Can't place here — too close to the edge Ferrero Rocher";
    } else if (reason === 'text-overlap') {
      msg = "Warning: Can't place here — Piping Text is in this space!";
    } else if (reason === 'piece-limit') {
      msg = 'Only one decoration allowed per mini cake';
    } else if (reason === 'limit') {
      msg = 'Maximum limit reached for this item';
    }
    setOverlapMessage(msg);
    setOverlapWarning(true);
    overlapTimerRef.current = setTimeout(() => {
      setOverlapWarning(false);
    }, 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (overlapTimerRef.current) clearTimeout(overlapTimerRef.current);
    };
  }, []);

  const handlePlace = useCallback((item) => {
    setPlaceItems((prevItems) => {
      if (item?.type && typeof item.type === 'string' && item.type.startsWith('center-')) {
        const designId = item.type.split('-')[1];
        const limit = getCenterItemLimit(designId, config?.structure);
        if (limit !== null) {
          const currentCount = getCenterItemCount(prevItems, designId);
          if (currentCount >= limit) {
            setActiveTool(null);
            return prevItems;
          }
          if (currentCount + 1 >= limit) {
            setActiveTool(null);
          }
        }
      }

      if (item?.slotId) {
        const alreadyInSlot = prevItems.find((it) => it.slotId === item.slotId);
        if (alreadyInSlot) {
          return prevItems.map((it) =>
            it.slotId === item.slotId ? { ...it, ...item, id: it.id || item.slotId } : it
          );
        }
        return [...prevItems, { ...item, id: item.slotId }];
      }

      const id = `${item.type || 'item'}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      return [...prevItems, { ...item, id }];
    });
  }, [setPlaceItems, config?.structure]);

  const handleSelectTool = useCallback((tool) => {
    if (tool) {
      lastActiveToolBeforeSelectionRef.current = null;
      setActiveTool(tool);
    } else {
      if (!selectedCenterItemIdRef.current) {
        lastActiveToolBeforeSelectionRef.current = null;
      }
      setActiveTool(null);
    }
  }, []);

  const handleDeleteSelectedCenterItem = useCallback(() => {
    if (!selectedCenterItemId) return;
    setPlaceItems((items) => items.filter((item) => item.id !== selectedCenterItemId));
    setSelectedCenterItemId(null);
    selectedCenterItemIdRef.current = null;
    if (lastActiveToolBeforeSelectionRef.current) {
      setActiveTool(lastActiveToolBeforeSelectionRef.current);
      lastActiveToolBeforeSelectionRef.current = null;
    }
  }, [selectedCenterItemId, setPlaceItems]);

  const handleCenterItemSelect = useCallback((id) => {
    if (id) {
      if (activeToolRef.current) {
        lastActiveToolBeforeSelectionRef.current = activeToolRef.current;
      }
      selectedCenterItemIdRef.current = id;
      setSelectedCenterItemId(id);
      setActiveTool(null);

      setToolPanelModeUi('design');
      setActiveTab('center');

      if (id === 'center-piping-text' || id === 'piping-text') {
        setConfig((prev) => ({
          ...prev,
          center: {
            ...(prev.center || {}),
            mode: 'text',
            textCategory: 'piping',
          },
        }));
        return;
      }

      setConfig((prev) => {
        const items = prev.place?.items || [];
        const item = items.find((it) => it.id === id);
        if (!item) return prev;

        const isLetter = typeof item.type === 'string' && (item.type.startsWith('center-letter') || item.type.startsWith('letter-'));
        const isVariation = item.source === 'variation' || item.source?.startsWith('variation') || (typeof item.id === 'string' && item.id.startsWith('center-var-'));

        let nextMode = 'decorations';
        if (isVariation) {
          nextMode = 'variations';
        } else if (isLetter) {
          nextMode = 'text';
        }

        const currentCenter = prev.center || {};
        if (currentCenter.mode === nextMode) return prev;

        return {
          ...prev,
          center: {
            ...currentCenter,
            mode: nextMode,
            ...(nextMode === 'text' ? { textCategory: 'buttercream' } : {}),
          },
        };
      });
    } else {
      selectedCenterItemIdRef.current = null;
      setSelectedCenterItemId(null);
      if (lastActiveToolBeforeSelectionRef.current) {
        setActiveTool(lastActiveToolBeforeSelectionRef.current);
        lastActiveToolBeforeSelectionRef.current = null;
      }
    }
  }, []);

  const handleCenterTextColorModeChange = useCallback((nextMode) => {
    setConfig((prev) => {
      const centerSugar = prev.sugarColorOverrides?.center;
      const resolvedColorId = centerSugar?.colorId || 'vanilla';
      const isFlavor = ['vanilla', 'chocolate', 'strawberry', 'cheese', 'ube', 'mocha'].includes(resolvedColorId);
      const sharedColor = {
        mode: centerSugar?.mode || (isFlavor ? 'default' : 'colorOverride'),
        colorId: resolvedColorId,
      };

      const nextItems = nextMode === 'individual'
        ? (prev.place?.items || []).map((item) => (
          item.type?.startsWith('center-letter')
            ? {
              ...item,
              colorId: item.colorId || item.sugarColor?.colorId || sharedColor.colorId,
              sugarColor: item.sugarColor || sharedColor,
            }
            : item
        ))
        : (prev.place?.items || []).map((item) => (
          item.type?.startsWith('center-letter')
            ? {
              ...item,
              colorId: sharedColor.colorId,
              sugarColor: sharedColor,
            }
            : item
        ));

      return {
        ...prev,
        sugarColorOverrides: {
          ...(prev.sugarColorOverrides || {}),
          center: sharedColor,
        },
        center: {
          ...prev.center,
          text: { ...(prev.center?.text || {}), colorMode: nextMode },
        },
        place: { ...prev.place, items: nextItems },
      };
    });
  }, []);

  return (
    <div className="h-[100dvh] w-full max-w-full flex flex-col overflow-hidden bg-background">
      {/* Main content - split in 2 on mobile (top: 3D render, bottom: toolpanel), side-by-side on desktop */}
      <div className="flex-1 flex flex-col md:flex-row relative overflow-hidden min-h-0">
        {/* 3D View */}
        <motion.div
          ref={cakeContainerRef}
          className="flex-1 min-h-0 relative h-1/2 md:h-full"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6 }}
        >
          <CakeScene
            ref={cakeSceneRef}
            cakeConfig={adaptConfigToLegacy(config)}
            activeTool={isBreakdownOpen ? null : activeTool}
            disabled={isBreakdownOpen}
            onPlace={handlePlace}
            onSelectTool={handleSelectTool}
            onPlacementBlocked={handlePlacementBlocked}
            selectedCenterItemId={selectedCenterItemId}
            onCenterItemSelect={handleCenterItemSelect}
            onDeleteCenterItem={handleDeleteSelectedCenterItem}
            onPlacedItemsChange={setPlaceItems}
          />

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isBreakdownOpen}
            onClick={() => cakeSceneRef.current?.resetCamera()}
            title="Reset camera perspective"
            aria-label="Reset camera perspective"
            className="absolute top-4 right-4 z-10 gap-2 rounded-xl border-border/70 bg-card/90 px-3 shadow-sm backdrop-blur-sm hover:bg-card"
          >
            <RotateCcw className="h-4 w-4" />
            <span className="hidden sm:inline">Reset view</span>
          </Button>

          {/* Pricing panel */}
          <div className="absolute top-4 left-4 z-10">
            <PricingPanel quote={quote} loading={quoteLoading} error={quoteError} onOpenChange={setIsBreakdownOpen} />
          </div>

          {/* Placement Mode Active Floating Indicator Banner */}
          <AnimatePresence>
            {Boolean(activeTool) && !isBreakdownOpen && (
              <motion.div
                ref={placementBannerRef}
                key="placement-mode-floating-indicator"
                initial={{ opacity: 0, y: -10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.95 }}
                transition={{ duration: 0.2 }}
                style={placementBannerStyle}
                className="hidden md:block absolute z-20 pointer-events-auto"
              >
                <div className="flex items-center gap-2 sm:gap-2.5 px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-2xl bg-card/95 border border-primary/30 shadow-xl backdrop-blur-md text-foreground max-w-full box-border">
                  <span className="relative flex h-2.5 w-2.5 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-primary"></span>
                  </span>
                  <div className="flex flex-col min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-primary truncate">
                      <span>Placement Mode Active</span>
                      <span className="text-[11px] font-semibold text-foreground/80 truncate">
                        ({getActiveToolLabel(activeTool)})
                      </span>
                    </div>
                    <span className="text-[10px] text-muted-foreground leading-tight truncate">
                      Tap or drag on cake to place. Drag & drop is active.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      lastActiveToolBeforeSelectionRef.current = null;
                      setActiveTool(null);
                    }}
                    className="ml-1 rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors shrink-0"
                    title="Exit Placement Mode"
                    aria-label="Exit Placement Mode"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Overlap / clipping warning toast */}
          <AnimatePresence>
            {overlapWarning && (
              <motion.div
                key="overlap-warning"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                transition={{ duration: 0.18 }}
                className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 pointer-events-none"
              >
                <div className="flex items-center gap-2 bg-destructive text-destructive-foreground text-sm font-medium px-4 py-2.5 rounded-xl shadow-xl border border-destructive/20">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-amber-300" />
                  <span>{overlapMessage || "Can't place here — too close to another item"}</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {/* ToolPanel */}
        <div className={`flex-1 md:flex-initial h-1/2 md:h-full min-h-0 w-full md:w-[280px] lg:w-[320px] xl:w-[340px] md:max-w-[40vw] p-2 sm:p-3 shrink-0 ${isBreakdownOpen ? 'pointer-events-none opacity-50 select-none' : ''}`}>
          <ToolPanel
            config={config}
            quote={quote}
            onChange={setConfig}
            onReset={() => {
              setConfig(INITIAL_CONFIG);
              lastActiveToolBeforeSelectionRef.current = null;
              setActiveTool(null);
              selectedCenterItemIdRef.current = null;
              setSelectedCenterItemId(null);
              placeUndoStackRef.current = [];
              placeRedoStackRef.current = [];
              setPlaceHistoryVersion((v) => v + 1);
            }}
            activeTool={activeTool}
            onSelectTool={handleSelectTool}
            onPlaceChange={setPlaceItems}
            onPlaceUndo={handlePlaceUndo}
            onPlaceRedo={handlePlaceRedo}
            canPlaceUndo={placeUndoStackRef.current.length > 0}
            canPlaceRedo={placeRedoStackRef.current.length > 0}
            selectedCenterItemId={selectedCenterItemId}
            onCenterItemSelect={handleCenterItemSelect}
            onDeleteSelectedCenterItem={handleDeleteSelectedCenterItem}
            onCenterTextColorModeChange={handleCenterTextColorModeChange}
            tab={activeTab}
            onTabChange={setActiveTab}
            activeLayer={activeLayer}
            onActiveLayerChange={setActiveLayer}
            activeEdgeSlot={activeEdgeSlot}
            onActiveEdgeSlotChange={setActiveEdgeSlot}
            modeUi={toolPanelModeUi}
            onModeUiChange={setToolPanelModeUi}
            expandedSections={expandedSections}
            onExpandedSectionsChange={setExpandedSections}
            onWarning={handlePlacementBlocked}
            aiStaticReply="Please try the website instead to try the AI experience."
          />
        </div>
      </div>
    </div>
  );
}
