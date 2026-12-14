// App — top-level router + the Netra Terminal shell. Lays out the phase cards
// (P1–P9), the Maya chat sidebar, the trade logger, modals, and the marketing routes.
/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useLocation, useNavigate, Navigate } from 'react-router-dom';

import { useNetra } from './context/NetraContext';
import { useSelector, useDispatch } from 'react-redux';
import { RootState } from './store';
import { setSelectedModel, setModelConfig } from './store/slices/modelSlice';
import { setTradeName, setLogSearchTerm, setLogFilterOutcome, setLogSortOrder } from './store/slices/logsSlice';
import { setSessionInput, setSession } from './store/slices/sessionSlice';
import { setPrepStep, setActiveView, setIsLoggerOpen, setRouteDarkMode } from './store/slices/uiSlice';
import { setRulesAcknowledged } from './store/slices/analysisSlice';
import { API_BASE } from './utils/constants';
import { getAccessToken } from './utils/authToken';
import { signInDestination } from './utils/authNavigation';
import GlobalOverlay from './components/Layout/GlobalOverlay';
import TerminalWorkspace from './features/terminal/components/TerminalWorkspace';
import {
  ObservationCanvas,
} from './features/pinaka';
import { TradeDock } from './features/trades';
import MarketMapProvider from './features/pinaka/market/MarketMapContext';
import PinakaTerminalHeader from './features/pinaka/market/PinakaTerminalHeader';
import { TerminalActivityDock } from './components/UI/TerminalActivityDock';
import { PageLoadingSpinner } from './components/UI/LoadingSpinners';
import { TerminalPhaseCard } from './components/UI/TerminalPrimitives';
import PlatformNavigation from './components/Layout/PlatformNavigation';
import HeaderAccountMenu from './components/Layout/HeaderAccountMenu';
import { MODEL_DATA } from './utils/modelData';
import { TimeInput, NumInput, PageCorners } from './app/widgets';
import { TERMINAL_STATS_EVENT, computeTerminalSessionStats, tradeCardsStorageKey } from './features/trades/helpers';
import { loadState, saveState, saveUserState } from './utils/storage';
import { waitForNextPaint } from './utils/waitForNextPaint';
import { usesTerminalTheme } from './utils/terminalMode';
import { canonicalPagePath } from './utils/pageRoutes';
import type { TradeLog } from './types';

const FULL_ACCESS_PAGES = ["home", "pinaka", "trishul", "amya", "about", "portfolio"];
const PublicSite = React.lazy(() => import('./components/Auth/PublicSite'));
const ProfilePage = React.lazy(() => import('./pages/ProfilePage'));
const AboutPage = React.lazy(() => import('./pages/AboutPage'));
const PortfolioPage = React.lazy(() => import('./pages/PortfolioPage'));
const ProfileHistoryPage = React.lazy(() => import('./pages/ProfileHistoryPage'));
const AmyaPage = React.lazy(() => import('./pages/AmyaPage'));
const HomePage = React.lazy(() => import('./pages/HomePage'));
const MayaPage = React.lazy(() => import('./pages/MayaPage'));
const ModelPage = React.lazy(() => import('./pages/ModelPage'));
const MayaChatPanel = React.lazy(() => import('./components/Layout/MayaChatPanel'));
const TrishulTerminal = React.lazy(() => import('./features/trishul/TrishulTerminal'));
const AmyaTerminal = React.lazy(() => import('./features/amya/AmyaTerminal'));
const MAYA_CHAT_PANE_DEFAULT_WIDTH = 440;
const MAYA_CHAT_PANE_MIN_WIDTH = 360;
const MAYA_CHAT_PANE_MAX_WIDTH = 760;
const MAYA_CHAT_PANE_STORAGE_KEY = 'mayaChatPaneWidth';

function mayaChatPaneMaxWidth(leftPaneOpen: boolean) {
  if (typeof window === 'undefined') return MAYA_CHAT_PANE_MAX_WIDTH;
  const reservedWidth = (leftPaneOpen ? 400 : 0) + 420;
  return Math.max(
    MAYA_CHAT_PANE_MIN_WIDTH,
    Math.min(MAYA_CHAT_PANE_MAX_WIDTH, window.innerWidth - reservedWidth),
  );
}

function clampMayaChatPaneWidth(width: number, leftPaneOpen: boolean) {
  return Math.min(
    mayaChatPaneMaxWidth(leftPaneOpen),
    Math.max(MAYA_CHAT_PANE_MIN_WIDTH, width),
  );
}

const HEADER_GRADIENTS = [
  'linear-gradient(90deg, #f97316 0%, #facc15 34%, #8cc6e8 68%, #2563eb 100%)',
  'linear-gradient(90deg, #06b6d4 0%, #3b82f6 32%, #8b5cf6 66%, #f43f5e 100%)',
  'linear-gradient(90deg, #14b8a6 0%, #8a78b8 30%, #f59e0b 65%, #ef4444 100%)',
  'linear-gradient(90deg, #eab308 0%, #f97316 28%, #ec4899 64%, #6366f1 100%)',
  'linear-gradient(90deg, #4169E1 0%, #0ea5e9 35%, #7c3aed 70%, #db2777 100%)',
  'linear-gradient(90deg, #fb7185 0%, #f59e0b 33%, #8cc6e8 66%, #38bdf8 100%)',
];
const ASSET_TICKER_OPTIONS = [
  'NIFTY 50',
  'BANK NIFTY',
  'FINNIFTY',
  'MIDCPNIFTY',
  'SENSEX',
  'BANKEX',
  'RELIANCE',
  'TCS',
  'INFY',
  'HDFCBANK',
  'ICICIBANK',
  'SBIN',
  'USDINR',
  'CRUDEOIL',
  'GOLD',
  'SILVER',
  'BTCUSDT',
  'ETHUSDT',
];

function normalizeAssetTickerInput(value: string) {
  const cleaned = value.trim().toUpperCase().replace(/[\s_-]+/g, '');
  const aliases: Record<string, string> = {
    NIFTY: 'NIFTY 50',
    NIFTY50: 'NIFTY 50',
    BANKNIFTY: 'BANK NIFTY',
    NIFTYBANK: 'BANK NIFTY',
    FINNIFTY: 'FINNIFTY',
    MIDCPNIFTY: 'MIDCPNIFTY',
    SENSEX: 'SENSEX',
    BANKEX: 'BANKEX',
  };
  return aliases[cleaned] || value.trim().toUpperCase();
}

function NetraBootLoader() {
  return (
    <>
      <PageLoadingSpinner label="Loading Terminal" />
      <GlobalOverlay />
    </>
  );
}

function PublicEntry() {
  return (
    <React.Suspense fallback={<PageLoadingSpinner label="Loading Netra" />}>
      <PublicSite />
    </React.Suspense>
  );
}

// ─── Main terminal component ──────────────────────────────────────────────────

export default function App() {
  const session = useSelector((state: RootState) => state.session.session);
  return session ? <NetraTerminal /> : <PublicEntry />;
}

function NetraTerminal() {
  const {
    session, sysData,
    prepStep, setPrepStep: ctxSetPrepStep,
    activeSessionId, setActiveSessionId,
    activeView, setActiveView: ctxSetActiveView,
    currentModel, setCurrentModel,
    isLoggerOpen, setIsLoggerOpen: ctxSetIsLoggerOpen,
    isAiPaneOpen, setIsAiPaneOpen,
    darkMode: storedDarkMode,
    toggleTradeData, toggleAnalyst,
    confirmModal,
    updateTradeLog, deleteTradeLog, fetchLogs,
    resumeSession, resetTerminalState,
    initializeMission,
    isInitializingMission,
    isLoadingSession,
    saveSession,
    confirmStep, editStep, doResetStep,
    fetchAnalytics,
    showToast,
    handleSendMessage,
    getNCSBreakdown,
    uploadAndDescribeImage,
    uploadedVisionFiles, setUploadedVisionFiles,
    logout,
    tradeName,
  } = useNetra();

  const dispatch = useDispatch();
  const location = useLocation();
  const navigate = useNavigate();

  const [isSavingSession, setIsSavingSession] = useState(false);
  const [pinakaToolbarHost,setPinakaToolbarHost]=useState<HTMLDivElement|null>(null);
  const [pinakaMayaControlsHost,setPinakaMayaControlsHost]=useState<HTMLDivElement|null>(null);
  const [pinakaCanvasWidth,setPinakaCanvasWidth]=useState(70);
  const [pinakaMayaVisible,setPinakaMayaVisible]=useState(true);
  const [prepPopupReturnStep, setPrepPopupReturnStep] = useState(1);

  const openPrepPopup = (step: 3 | 4) => {
    setPrepPopupReturnStep(prepStep === 5 ? 5 : 1);
    ctxSetPrepStep(step);
  };
  const closePrepPopup = () => ctxSetPrepStep(prepPopupReturnStep);

  const saveAllData = useCallback(async (): Promise<boolean> => {
    if (isSavingSession) return false;
    setIsSavingSession(true);
    // A terminal save persists the session and its trade drafts. Separate
    // terminal-trade records are created only by each card's Commit action.
    try {
      await waitForNextPaint();
      return await saveSession({ silent: true });
    } finally {
      setIsSavingSession(false);
    }
  }, [isSavingSession, saveSession]);

  // Inline rename for asset/trade name in subheader
  const [renamingField, setRenamingField]   = useState<'asset' | 'trade' | null>(null);
  const [renameValue,   setRenameValue]     = useState('');

  const startRename = (field: 'asset' | 'trade') => {
    if (!session) return;
    setRenamingField(field);
    setRenameValue(field === 'asset' ? (session.assetName || '') : (session.tradeName || tradeName || ''));
  };

  const commitRename = () => {
    if (!session || !renamingField) return;
    dispatch(setSession({
      ...session,
      assetName:  renamingField === 'asset' ? renameValue.trim().toUpperCase() : session.assetName,
      tradeName:  renamingField === 'trade' ? renameValue.trim()               : session.tradeName,
    }));
    setRenamingField(null);
  };

  const toast = useSelector((s: RootState) => s.ui.toast);
  const allowedPages = session?.role === 'admin' ? FULL_ACCESS_PAGES : (session?.allowedPages || []);
  // Existing access tokens predate AMYA. TRISHUL users receive equivalent
  // research-tool access until their token is refreshed with the new page key.
  const canAccessAmya = allowedPages.includes('amya') || allowedPages.includes('trishul');
  const tradeLogs = useSelector((s: RootState) => s.logs.tradeLogs);
  const logSearchTerm = useSelector((s: RootState) => s.logs.logSearchTerm);
  const logFilterOutcome = useSelector((s: RootState) => s.logs.logFilterOutcome);
  const logSortOrder = useSelector((s: RootState) => s.logs.logSortOrder);
  const activeEditLog = useSelector((s: RootState) => s.logs.activeEditLog);

  // The URL is the source of truth for top-level pages. This keeps refreshes on
  // About/Profile/Portfolio and restores the correct model console route.
  useEffect(() => {
    const path = canonicalPagePath(location.pathname);
    const leaveTerminalSession = () => {
      if (activeSessionId !== null) setActiveSessionId(null);
      saveUserState(session?.userName || '', 'activeSessionId', null);
      ctxSetIsLoggerOpen(false);
      setIsAiPaneOpen(false);
    };

    if (path === '/maya') {
      leaveTerminalSession();
      ctxSetActiveView('maya');
    } else if (path === '/about') {
      leaveTerminalSession();
      ctxSetActiveView('about');
    } else if (path === '/products/rudra' || path.startsWith('/products/rudra/terminal/')) {
      leaveTerminalSession();
      ctxSetActiveView('portfolio');
    } else if (path === '/profile' || path === '/tools/ledger') {
      leaveTerminalSession();
      ctxSetActiveView('profile');
    } else if (path === '/home') {
      leaveTerminalSession();
      ctxSetActiveView('terminal');
      ctxSetPrepStep(1);
    } else if (path === '/products/trishul' || path === '/products/trishul/terminal') {
      ctxSetActiveView('trishul');
      setCurrentModel('trishul');
      ctxSetPrepStep(5);
    } else if (path === '/tools/backtesting' || path === '/tools/backtesting/terminal') {
      leaveTerminalSession();
      ctxSetActiveView('amya');
      setCurrentModel('amya');
      ctxSetPrepStep(5);
    } else if (path === '/products/pinaka') {
      ctxSetActiveView('terminal');
      setCurrentModel('pinaka');
      if (!activeSessionId) ctxSetPrepStep(5);
    }
  // Route changes are the trigger; context setters deliberately stay out.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  const editFormData = useSelector((s: RootState) => s.logs.editFormData);
  const sessionInput = useSelector((s: RootState) => s.session.sessionInput);
  const rAmount = useSelector((s: RootState) => s.analysis.rAmount);
  const dailyLossLimit = useSelector((s: RootState) => s.analysis.dailyLossLimit);
  const dailyLossHit = useSelector((s: RootState) => s.analysis.dailyLossHit);
  const dailyTarget = useSelector((s: RootState) => s.analysis.dailyTarget);
  const dailyTargetHit = useSelector((s: RootState) => s.analysis.dailyTargetHit);
  const openingWindow = useSelector((s: RootState) => s.analysis.openingWindow);
  const sessionCutoff = useSelector((s: RootState) => s.analysis.sessionCutoff);
  const isExpiryDay = useSelector((s: RootState) => s.analysis.isExpiryDay);
  const expiryCutoff = useSelector((s: RootState) => s.analysis.expiryCutoff);
  const rulesAcknowledged = useSelector((s: RootState) => s.analysis.rulesAcknowledged);
  const sessionRegistry = useSelector((s: RootState) => s.sessionRegistry);
  const notes = useSelector((s: RootState) => s.analysis.notes);
  const selectedNetraState = useSelector((s: RootState) => s.analysis.selectedNetraState);
  const recognitionCheckpoints = useSelector((s: RootState) => s.analysis.recognitionCheckpoints);
  const netraOutput = useSelector((s: RootState) => s.analysis.netraOutput);
  const h1Hypothesis = useSelector((s: RootState) => s.analysis.h1Hypothesis);
  const regimeAnalysis = useSelector((s: RootState) => s.analysis.regimeAnalysis);
  const highestStep = useSelector((s: RootState) => s.analysis.highestStep);
  const confirmedDecisionNode = recognitionCheckpoints.find(checkpoint => checkpoint.pathConfirmed);
  const netraStateConfirmed = !!confirmedDecisionNode?.commandSelected;
  const stepTimestamps = useSelector((s: RootState) => s.analysis.stepTimestamps);
  const macroMappingConfirmed = highestStep >= 3;
  const macroHypothesisConfirmed = macroMappingConfirmed && h1Hypothesis?.status === 'CONFIRMED';
  const regimeObservationsConfirmed = macroHypothesisConfirmed && Boolean(stepTimestamps.marketRegime);
  const regimeConfirmed = regimeObservationsConfirmed && regimeAnalysis?.status === 'CONFIRMED';
  const marketPulseConfirmed = regimeConfirmed && highestStep >= 4;
  const marketHypothesisConfirmed = marketPulseConfirmed && netraStateConfirmed;
  const latestRecognitionCheckpoint = recognitionCheckpoints[recognitionCheckpoints.length - 1];
  const commandSelectionAvailable = marketPulseConfirmed && Boolean(
    latestRecognitionCheckpoint?.decisionChoice === 'COMMAND'
      || recognitionCheckpoints.some(checkpoint => checkpoint.commandSelected || checkpoint.selectedState),
  );
  const commandConfirmed = marketHypothesisConfirmed && highestStep >= 5;
  const interSelections = useSelector((s: RootState) => s.analysis.interSelections);
  const strikeSelections = useSelector((s: RootState) => s.analysis.strikeSelections);
  const weaponLocked = useSelector((s: RootState) => s.analysis.weaponLocked);
  const selectedWeaponId = useSelector((s: RootState) => s.analysis.selectedWeaponId);
  const analyticsData = useSelector((s: RootState) => s.analysis.analyticsData) as any;
  const chatHistory = useSelector((s: RootState) => s.chat.chatHistory);
  const chatInput = useSelector((s: RootState) => s.chat.chatInput);
  const selectedModel = useSelector((s: RootState) => s.model.selectedModel);
  const AVAILABLE_MODELS = useSelector((s: RootState) => s.model.availableModels);
  const modelConfig = useSelector((s: RootState) => s.model.modelConfig);
  const isAiLoading = useSelector((s: RootState) => s.chat.isAiLoading);
  const isUploadingImage = useSelector((s: RootState) => s.analysis.isUploadingImage);
  const isMobileMenuOpen = useSelector((s: RootState) => s.ui.isMobileMenuOpen);
  const headerAccentGradient = useMemo(() => HEADER_GRADIENTS[Math.floor(Math.random() * HEADER_GRADIENTS.length)], []);

  const [isDownloading, setIsDownloading] = useState(false);
  const [isLeftPaneOpen, setIsLeftPaneOpen] = useState(true);
  const [mayaChatPaneWidth, setMayaChatPaneWidth] = useState(() => clampMayaChatPaneWidth(
    loadState(MAYA_CHAT_PANE_STORAGE_KEY, MAYA_CHAT_PANE_DEFAULT_WIDTH),
    isLoggerOpen,
  ));
  const [isMayaChatPaneResizing, setIsMayaChatPaneResizing] = useState(false);
  const [sortCol, setSortCol] = useState<string>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const frameworkRef = useRef<HTMLDivElement>(null);
  const [frameworkIdx, setFrameworkIdx] = useState(0);

  const setAndSaveMayaChatPaneWidth = useCallback((width: number) => {
    const nextWidth = clampMayaChatPaneWidth(width, isLoggerOpen);
    setMayaChatPaneWidth(nextWidth);
    saveState(MAYA_CHAT_PANE_STORAGE_KEY, nextWidth);
  }, [isLoggerOpen]);

  const resizeMayaChatPaneBy = useCallback((delta: number) => {
    setMayaChatPaneWidth(currentWidth => {
      const nextWidth = clampMayaChatPaneWidth(currentWidth + delta, isLoggerOpen);
      saveState(MAYA_CHAT_PANE_STORAGE_KEY, nextWidth);
      return nextWidth;
    });
  }, [isLoggerOpen]);

  const startMayaChatPaneResize = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = mayaChatPaneWidth;
    const previousCursor = document.body.style.cursor;
    const previousUserSelect = document.body.style.userSelect;
    let latestWidth = startWidth;

    setIsMayaChatPaneResizing(true);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const handlePointerMove = (moveEvent: PointerEvent) => {
      latestWidth = clampMayaChatPaneWidth(startWidth + startX - moveEvent.clientX, isLoggerOpen);
      setMayaChatPaneWidth(latestWidth);
    };
    const finishResize = () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', finishResize);
      window.removeEventListener('pointercancel', finishResize);
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousUserSelect;
      setIsMayaChatPaneResizing(false);
      saveState(MAYA_CHAT_PANE_STORAGE_KEY, latestWidth);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', finishResize);
    window.addEventListener('pointercancel', finishResize);
  }, [isLoggerOpen, mayaChatPaneWidth]);

  useEffect(() => {
    const keepPaneWithinViewport = () => {
      setMayaChatPaneWidth(currentWidth => clampMayaChatPaneWidth(currentWidth, isLoggerOpen));
    };
    keepPaneWithinViewport();
    window.addEventListener('resize', keepPaneWithinViewport);
    return () => window.removeEventListener('resize', keepPaneWithinViewport);
  }, [isLoggerOpen]);

  // ─── Today's stats strip ─────────────────────────────────────────────────────
  const [todayStats, setTodayStats] = useState<any>(null);
  const readTerminalStats = useCallback(() => {
    try {
      const raw = localStorage.getItem(tradeCardsStorageKey(activeSessionId));
      return computeTerminalSessionStats(raw ? JSON.parse(raw) : []);
    } catch {
      return computeTerminalSessionStats([]);
    }
  }, [activeSessionId]);
  const [terminalStats, setTerminalStats] = useState(() => {
    try {
      const raw = localStorage.getItem(tradeCardsStorageKey(activeSessionId));
      return computeTerminalSessionStats(raw ? JSON.parse(raw) : []);
    } catch {
      return computeTerminalSessionStats([]);
    }
  });
  useEffect(() => {
    if (!session?.userName) return;
    const today = new Date().toISOString().slice(0, 10);
    const model = currentModel || 'pinaka';
    const headers: Record<string, string> = {};
    const token = getAccessToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (import.meta.env.DEV && !token) headers['X-User'] = session.userName;
    fetch(`${API_BASE}/api/stats/daily?model_id=${model}&username=${encodeURIComponent(session.userName)}&date=${today}`, { headers, credentials: 'include' })
      .then(r => r.ok ? r.json() : null)
      .then(data => setTodayStats(data))
      .catch(() => {});
  }, [session?.userName, currentModel]);

  useEffect(() => {
    const refresh = (event?: Event) => {
      const custom = event as CustomEvent;
      if (custom?.detail) {
        setTerminalStats(custom.detail);
        return;
      }
      setTerminalStats(readTerminalStats());
    };
    refresh();
    window.addEventListener(TERMINAL_STATS_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(TERMINAL_STATS_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [readTerminalStats]);

  const openPlatformPage = (path: string) => {
    setActiveSessionId(null);
    ctxSetIsLoggerOpen(false);
    setIsAiPaneOpen(false);
    if (path === '/maya') {
      ctxSetActiveView('maya');
    } else if (path === '/home') {
      ctxSetActiveView('terminal'); ctxSetPrepStep(1);
    } else if (path === '/products/pinaka' || path === '/products/trishul') {
      const product = path.endsWith('/pinaka') ? 'pinaka' : 'trishul';
      setCurrentModel(product); ctxSetActiveView(product === 'pinaka' ? 'terminal' : 'trishul'); ctxSetPrepStep(5);
    } else if (path === '/products/rudra') {
      ctxSetActiveView('portfolio');
    } else if (path === '/tools/backtesting') {
      setCurrentModel('amya'); ctxSetActiveView('amya'); ctxSetPrepStep(5);
    } else {
      ctxSetActiveView(path === '/about' ? 'about' : 'profile');
    }
    navigate(path);
  };
  const openPlatformMaya = () => {
    const integratedInput = document.querySelector<HTMLTextAreaElement>('.terminal-ai-panel textarea');
    if (darkMode && integratedInput) integratedInput.focus();
    else openPlatformPage('/maya');
  };

  // ─── Auto dark mode: terminal = dark, everything else = light ───────────────
  const darkMode = usesTerminalTheme(location.pathname, Boolean(activeSessionId && prepStep === 2));
  useEffect(() => {
    if (storedDarkMode !== darkMode) dispatch(setRouteDarkMode(darkMode));
  }, [darkMode, storedDarkMode, dispatch]);

  const downloadCSV = (modelId = currentModel || 'pinaka') => {
    const scopedLogs = (tradeLogs || []).filter(log => String(log.model_id || 'pinaka').toLowerCase() === modelId.toLowerCase());
    if (scopedLogs.length === 0) { showToast('No records available for export', 'error'); return; }
    setIsDownloading(true);
    try {
      const headers = ['SESSION_ID', 'CREATED_AT', 'UPDATED_AT', 'ASSET', 'SESSION_NAME', 'OPERATOR', 'MODEL', 'SCHEMA_VERSION', 'STATE_REVISION', 'SAVED_RECORDS', 'SELECTED_STRATEGIES', 'LIVE_EVENTS', 'TRADE_DRAFTS', 'COMMITTED_TRADES', 'MAYA_EVENTS'];
      const rows = scopedLogs.map(log => {
        const summary = log.session_summary;
        return [
          log.id,
          log.timestamp,
          summary?.updated_at || log.metadata?.updated_at || log.timestamp,
          log.assetName || log.asset || '—',
          log.name || 'UNNAMED_SESSION',
          log.created_by || log.username || 'ANONYMOUS',
          log.model_id || modelId,
          summary?.schema_version || log.schema_version || 'phase3.app.v1',
          summary?.state_revision ?? log.state_revision ?? 0,
          summary?.saved_record_count ?? 0,
          summary?.strategy_count ?? 0,
          summary?.live_event_count ?? 0,
          summary?.draft_trade_count ?? 0,
          summary?.committed_trade_count ?? 0,
          summary?.maya_event_count ?? 0,
        ];
      });
      const csvContent = [headers.join(','), ...rows.map(row => row.map(cell => `"${cell}"`).join(','))].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url); link.setAttribute('download', `${modelId.toUpperCase()}_LEDGER_EXPORT_${Date.now()}.csv`); link.style.visibility = 'hidden';
      document.body.appendChild(link); link.click(); document.body.removeChild(link);
      showToast('Terminal sessions exported successfully');
    } catch { showToast('Terminal session export failed', 'error'); }
    finally { setIsDownloading(false); }
  };

  // Redirect root to /home
  if (location.pathname === '/' || location.pathname === '/login') {
    return <Navigate to={signInDestination(location.pathname, location.search, location.hash)} replace />;
  }

  if (!session) return <PublicEntry />;

  if (!sysData && !['/home', '/about'].includes(location.pathname)) return <NetraBootLoader />;

  const canonicalPath = canonicalPagePath(location.pathname);
  if (canonicalPath !== location.pathname) {
    return <Navigate to={`${canonicalPath}${location.search}${location.hash}`} replace />;
  }

  // Corner geometry: anchored market-puzzle clusters, not a generic texture.
  const _ice = darkMode ? '%23859ad8' : '%23dce8fb';
  const _sky = darkMode ? '%237aa7d9' : '%238cc6e8';
  const _plum = darkMode ? '%238a78b8' : '%239b87d4';
  const _coral = darkMode ? '%23b9838d' : '%23d9a1a3';
  const _amberSoft = darkMode ? '%23b58a58' : '%23efd0a6';
  const _slateSoft = darkMode ? '%238894aa' : '%23b7c0d4';
  const _blueOp = darkMode ? '0.42' : '0.30';
  const _amberOp = darkMode ? '0.48' : '0.36';
  const _paleOp = darkMode ? '0.34' : '0.58';
  const _softOp = darkMode ? '0.42' : '0.42';
  const _hexPts = (cx: number, cy: number, r: number) =>
    Array.from({ length: 6 }, (_, i) => {
      const a = (Math.PI / 180) * (30 + i * 60);
      return `${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`;
    }).join(' ');
  const _mkHex = (cx: number, cy: number, r: number, color: string, op: string, sw = 4) =>
    `<polygon points="${_hexPts(cx, cy, r)}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-opacity="${op}"/>`;
  const _trParts = [
    _mkHex(178, 40, 58, _ice, _paleOp),
    _mkHex(278, 40, 58, _sky, _softOp),
    _mkHex(378, 40, 58, _plum, _softOp),
    _mkHex(228, 126, 58, _amberSoft, _softOp),
    _mkHex(328, 126, 58, '%234169E1', _blueOp, 5),
    _mkHex(428, 126, 58, _slateSoft, _softOp),
    _mkHex(278, 212, 58, _coral, _softOp),
    _mkHex(378, 212, 58, '%23F59E0B', _amberOp, 5),
    `<path d="M78 126H228L328 40L428 126" fill="none" stroke="%23ffffff" stroke-width="5" stroke-opacity="${darkMode ? '0.2' : '0.72'}"/>`,
    `<path d="M178 40L328 126L378 212" fill="none" stroke="${_sky}" stroke-width="6" stroke-opacity="${_softOp}"/>`,
  ];
  const _blParts = [
    _mkHex(36, 342, 58, _ice, _paleOp),
    _mkHex(136, 342, 58, _sky, _softOp),
    _mkHex(236, 342, 58, _amberSoft, _softOp),
    _mkHex(86, 256, 58, _plum, _softOp),
    _mkHex(186, 256, 58, '%234169E1', _blueOp, 5),
    _mkHex(286, 256, 58, _slateSoft, _softOp),
    _mkHex(136, 170, 58, '%23F59E0B', _amberOp, 5),
    `<path d="M0 342H136L236 342L286 256" fill="none" stroke="%234169E1" stroke-width="6" stroke-opacity="${_blueOp}"/>`,
    `<path d="M36 342L136 170L286 256" fill="none" stroke="${_coral}" stroke-width="5" stroke-opacity="${_softOp}"/>`,
  ];
  const _svgWrap = (parts: string[]) =>
    `url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='380' height='380'>${parts.join('')}</svg>")`;
  const _cornerBg = `${_svgWrap(_trParts)}, ${_svgWrap(_blParts)}`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', backgroundColor: 'var(--bg)', backgroundImage: _cornerBg, backgroundRepeat: 'no-repeat, no-repeat', backgroundPosition: 'right -4px top 0, left -8px bottom 0', backgroundSize: '420px 420px, 420px 420px', overflow: 'hidden', position: 'relative' }}>

      {/* HEADER — dark in terminal, light everywhere else */}
      <header className="app-navigation" style={{ height: '56px', position: 'sticky', top: 0, background: darkMode ? '#0a0a0f' : '#ffffff', borderBottom: 'none', zIndex: 200, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 32px', transition: 'background 300ms', boxShadow: darkMode ? '0 1px 0 rgba(255,255,255,0.06)' : '0 1px 0 rgba(15,23,42,0.08)' }}>
        <div className="app-navigation-accent" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '3px', background: headerAccentGradient }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button className="mobile-only" onClick={() => dispatch({ type: 'ui/setMobileMenuOpen', payload: !isMobileMenuOpen })} style={{ background: 'none', border: 'none', padding: '4px', cursor: 'pointer', color: '#4169E1' }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
          </button>

          {/* Logo */}
          <button onClick={() => { if (session) { ctxSetPrepStep(1); setActiveSessionId(null); saveUserState(session.userName, 'activeSessionId', null); navigate('/home'); } }} style={{ background: 'none', border: 'none', padding: '0 4px', cursor: session ? 'pointer' : 'default', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <h1 style={{ fontSize: '16px', fontWeight: 950, letterSpacing: '0.14em', color: darkMode ? '#ffffff' : '#0f172a', lineHeight: 1, margin: 0, textTransform: 'uppercase', transition: 'color 300ms' }}>NETRA</h1>
          </button>

          {/* Divider */}
          <div className="desktop-only" style={{ width: '1px', height: '20px', background: darkMode ? 'rgba(255,255,255,0.12)' : 'rgba(65,105,225,0.2)', margin: '0 6px' }} />

          {/* Products and shared tools use the same navigation on every page. */}
          <div className="desktop-only">
            <PlatformNavigation allowedPages={allowedPages} canAccessBacktesting={canAccessAmya} mayaOpen={isAiPaneOpen}
              onNavigate={openPlatformPage} onOpenMaya={openPlatformMaya} />
          </div>
        </div>

        <HeaderAccountMenu userName={session.userName || 'Operator'}
          onNavigate={path => { ctxSetActiveView('profile'); navigate(path); }} onLogout={logout} />
      </header>

      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }} className="relative">
        <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }} className="relative">

          {/* MAIN TERMINAL CONTAINER */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', position: 'relative' }}>

            {activeSessionId&&darkMode&&activeView==='terminal'&&prepStep===2&&<PinakaTerminalHeader
              canvasWidth={pinakaCanvasWidth}
              mayaVisible={pinakaMayaVisible} onToggleMaya={()=>setPinakaMayaVisible(visible=>!visible)}
              toolbarRef={setPinakaToolbarHost} mayaControlsRef={setPinakaMayaControlsHost}
              asset={session?.assetName||activeEditLog?.phase1?.asset_ticker||'—'}
              identity={session?.tradeName||tradeName||activeEditLog?.name||'—'} editable={!!session}
              renaming={renamingField} renameValue={renameValue} onRename={startRename} onRenameValue={setRenameValue}
              onCommitRename={commitRename} onCancelRename={()=>setRenamingField(null)}
              stats={[
                ['Trades',terminalStats.total],['Active',terminalStats.active],['Closed',terminalStats.closed],
                ['Wins',terminalStats.wins],['Losses',terminalStats.losses],
                ['Realised',`₹${Math.round(terminalStats.realisedPnl).toLocaleString('en-IN')}`],
                ['Exposure',`₹${Math.round(terminalStats.openExposure).toLocaleString('en-IN')}`],
                ['Cost',`₹${Math.round(terminalStats.brokerage).toLocaleString('en-IN')}`],
              ]}
              cutting={isSavingSession}
              onCut={()=>{void saveAllData().then(saved=>{
                if(!saved)return;
                setActiveSessionId(null);ctxSetPrepStep(5);ctxSetActiveView(currentModel==='trishul'?'trishul':'terminal');
                dispatch({type:'logs/setActiveEditLog',payload:null});dispatch({type:'analysis/setHighestStep',payload:0});
                dispatch({type:'analysis/setWeaponLocked',payload:false});ctxSetIsLoggerOpen(false);setIsAiPaneOpen(false);
                showToast('Session Saved & Returned to Model Console','success');
              });}}
            />}
            {/* MISSION TELEMETRY SUB-HEADER */}
            {activeSessionId && darkMode && (activeView === 'terminal' || activeView === 'trishul') && !(activeView === 'terminal' && prepStep === 2) && (() => {
              const txt  = darkMode ? '#ffffff' : '#0f172a';
              const bdr  = darkMode ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.1)';
              const muted = darkMode ? 'rgba(255,255,255,0.42)' : 'rgba(15,23,42,0.48)';
              const MONO = 'JetBrains Mono, monospace';
              const lbl: React.CSSProperties  = { fontFamily: MONO, fontSize: '9px',  fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: txt };
              const val: React.CSSProperties  = { fontFamily: MONO, fontSize: '13px', fontWeight: 900, color: txt, lineHeight: 1 };
              const vbar = <div style={{ width: '1px', height: '16px', background: bdr, margin: '0 16px', flexShrink: 0 }} />;

              const subBtn = (label: string, icon: React.ReactNode, onClick: () => void, tone: 'amber' | 'emerald' | 'coral', disabled = false): React.ReactNode => (
                <button
                  onClick={onClick}
                  disabled={disabled}
                  title={label}
                  aria-label={label}
                  className={`terminal-subheader-control tone-${tone}`}
                >
                  {icon}
                </button>
              );

              return (
                <div data-loading-region="header" style={{ height: '32px', background: darkMode ? '#090c14' : '#f4f6fa', borderBottom: `1px solid ${bdr}`, display: 'flex', alignItems: 'center', zIndex: 90, flexShrink: 0, gap: 0 }} className={`terminal-subheader ${darkMode ? 'is-dark' : 'is-light'}`}>

                  {/* Session identity */}
                  <div style={{ display: 'flex', alignItems: 'center', height: '100%', borderRight: `1px solid ${bdr}`, flex: '1 1 auto', minWidth: 0 }}>

                    <span className="terminal-subheader-title">Terminal</span>

                    <div className="terminal-subheader-identities" style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '0 20px', flex: '0 1 auto', minWidth: 0 }}>
                      <div style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#4169E1', boxShadow: '0 0 8px rgba(16,185,129,0.9)', flexShrink: 0 }} className="animate-pulse" />
                      <div className="terminal-subheader-identity is-asset" style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: '0 1 auto', minWidth: 0 }}>
                        <span style={{ fontFamily: MONO, fontSize: '8px', fontWeight: 700, color: muted, letterSpacing: '0.08em', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>Asset Name —</span>
                        {renamingField === 'asset' ? (
                          <input autoFocus aria-label="Edit asset name" value={renameValue} onChange={e => setRenameValue(e.target.value)} onBlur={commitRename} onKeyDown={e => { if (e.key === 'Enter') commitRename(); if (e.key === 'Escape') setRenamingField(null); }} className="terminal-subheader-field-input is-asset" />
                        ) : (
                          <button onClick={() => session && startRename('asset')} aria-label="Edit asset name" title="Edit asset name" className="terminal-subheader-field is-asset" disabled={!session}>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{session?.assetName || activeEditLog?.phase1?.asset_ticker || '—'}</span>
                            {session && <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg>}
                          </button>
                        )}
                      </div>
                      <span style={{ width: '1px', height: '16px', background: bdr, flexShrink: 0 }} aria-hidden="true" />
                      <div className="terminal-subheader-identity is-trade" style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: '0 1 auto', minWidth: 0 }}>
                        <span style={{ fontFamily: MONO, fontSize: '8px', fontWeight: 700, color: muted, letterSpacing: '0.08em', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>Trade Identity —</span>
                        {renamingField === 'trade' ? (
                          <input autoFocus aria-label="Edit trade identity" value={renameValue} onChange={e => setRenameValue(e.target.value)} onBlur={commitRename} onKeyDown={e => { if (e.key === 'Enter') commitRename(); if (e.key === 'Escape') setRenamingField(null); }} className="terminal-subheader-field-input" />
                        ) : (
                          <button onClick={() => session && startRename('trade')} aria-label="Edit trade identity" title="Edit trade identity" className="terminal-subheader-field" disabled={!session}>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{session?.tradeName || tradeName || activeEditLog?.name || '—'}</span>
                            {session && <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg>}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

            {activeSessionId && (
              <details className="terminal-session-stats" onKeyDown={event => { if (event.key === 'Escape') event.currentTarget.open = false; }}>
                <summary title="Show or hide session statistics">Stats</summary>
                <dl>
                  {([
                    ['Trades', terminalStats.total], ['Active', terminalStats.active], ['Closed', terminalStats.closed],
                    ['Wins', terminalStats.wins], ['Losses', terminalStats.losses],
                    ['Realised', `₹${Math.round(terminalStats.realisedPnl).toLocaleString('en-IN')}`],
                    ['Exposure', `₹${Math.round(terminalStats.openExposure).toLocaleString('en-IN')}`],
                    ['Cost', `₹${Math.round(terminalStats.brokerage).toLocaleString('en-IN')}`],
                  ] as const).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                </dl>
              </details>
            )}

                  {/* RIGHT: action buttons */}
                  {prepStep >= 2 && (activeView === 'terminal' || activeView === 'trishul') && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '0 8px 0 0', height: '100%' }}>
                      {subBtn('Reset',
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M23 4v6h-6M1 20v-6h6M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>,
                        () => { resetTerminalState(); showToast('Mission Scrubbed — State Purged', 'warning'); },
                        'amber',
                      )}
                      {subBtn('Save',
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>,
                        () => {
                          void saveAllData().then(saved => {
                            if (saved) showToast('Terminal session saved', 'success');
                            else showToast('Terminal session save failed', 'error');
                          });
                        },
                        'emerald',
                        isAiLoading || isSavingSession
                      )}
                      {subBtn('Cut',
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>,
                        () => {
                          void saveAllData().then(saved => {
                            if (!saved) return;
                          setActiveSessionId(null);
                          ctxSetPrepStep(5);
                          ctxSetActiveView(currentModel === 'trishul' ? 'trishul' : 'terminal');
                          dispatch({ type: 'logs/setActiveEditLog', payload: null });
                          dispatch({ type: 'analysis/setHighestStep', payload: 0 });
                          dispatch({ type: 'analysis/setWeaponLocked', payload: false });
                          ctxSetIsLoggerOpen(false);
                          setIsAiPaneOpen(false);
                          showToast('Session Saved & Returned to Model Console', 'success');
                          });
                        },
                        'coral',
                        isSavingSession,
                      )}
                    </div>
                  )}

                </div>
              );
            })()}

            <main className={prepStep === 1 || prepStep === 5 || prepStep === 3 || prepStep === 4 || activeView === 'profile' || activeView === 'about' || activeView === 'portfolio' || activeView === 'maya' ? '' : 'terminal-main'} style={{ flex: 1, minHeight: 0, width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', overflow: 'auto' }}>

              <React.Suspense fallback={<PageLoadingSpinner label="Loading workspace" />}>
              {activeView === 'maya' ? (
                <MayaPage />
              ) : activeView === 'about' ? (
                <AboutPage />
              ) : activeView === 'profile' ? (
                location.pathname === '/tools/ledger' ? <ProfileHistoryPage /> : <ProfilePage />
              ) : activeView === 'portfolio' ? (
                <PortfolioPage />
              ) : prepStep === 1 && !activeSessionId ? (
                <HomePage
                  access={{ pinaka: allowedPages.includes('pinaka'), trishul: allowedPages.includes('trishul'), portfolio: allowedPages.includes('portfolio'), amya: canAccessAmya }}
                  onOpenProduct={product => {
                    ctxSetIsLoggerOpen(false); setIsAiPaneOpen(false);
                    navigate(product === 'portfolio' ? '/products/rudra' : product === 'amya' ? '/tools/backtesting' : `/products/${product}`);
                  }}
                  onStartPinaka={() => {
                    setCurrentModel('pinaka'); ctxSetActiveView('terminal');
                    dispatch(setSessionInput({ ...sessionInput, assetName: '', tradeName: '', modelName: 'pinaka' }));
                    openPrepPopup(3);
                  }}
                  onOpenMaya={openPlatformMaya}
                  onOpenHistory={() => navigate('/tools/ledger')}
                />
              ) : prepStep === 3 ? (
                /* NEW TERMINAL SESSION */
                <div className="mini-popup-backdrop" role="presentation">
                  <form className="mini-popup is-info is-workflow" role="dialog" aria-modal="true" aria-labelledby="initialize-mission-title" onSubmit={event => { event.preventDefault(); initializeMission(); }}>
                    <div className="mini-popup-accent" aria-hidden="true" />
                    <div style={{ padding: '36px 40px' }}>

                      {/* Header */}
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '32px' }}>
                        <div>
                          <div style={{ fontSize: '8px', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.3em', color: '#4169E1', marginBottom: '6px' }}>Netra Terminal</div>
                          <h2 id="initialize-mission-title" style={{ fontSize: '22px', fontWeight: 950, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '-0.02em', margin: 0 }}>New Session</h2>
                        </div>
                        <button type="button" onClick={closePrepPopup} aria-label="Close session setup" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(15,23,42,0.4)', fontSize: '18px', padding: '0', lineHeight: 1, fontFamily: 'inherit' }}>✕</button>
                      </div>

                      {/* Asset Class */}
                      <div style={{ marginBottom: '20px' }}>
                        <label style={{ fontSize: '8px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.15em', color: 'rgba(15,23,42,0.5)', display: 'block', marginBottom: '10px' }}>Asset Class</label>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '8px' }}>
                          {(['Index', 'Crypto', 'Forex', 'Commodity', 'Equity'] as const).map(c => {
                            const active = (sessionInput.assetClass || 'Index') === c;
                            return (
                              <button type="button" key={c} aria-pressed={active} onClick={() => dispatch(setSessionInput({ ...sessionInput, assetClass: c }))}
                                style={{ height: '34px', border: `1px solid ${active ? '#4169E1' : 'rgba(15,23,42,0.12)'}`, background: active ? '#e4e8f0' : '#f8fafc', color: active ? '#4169E1' : 'rgba(15,23,42,0.6)', cursor: 'pointer', fontFamily: 'inherit', fontSize: '9px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', transition: 'all 150ms', borderLeft: active ? '3px solid #4169E1' : '1px solid rgba(15,23,42,0.12)', padding: 0 }}>
                                {c}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Asset + Session name */}
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '20px' }}>
                        <div>
                          <label htmlFor="session-asset-ticker" style={{ fontSize: '8px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.15em', color: 'rgba(15,23,42,0.5)', display: 'block', marginBottom: '6px' }}>Asset Ticker</label>
                          <input
                            type="text"
                            id="session-asset-ticker"
                            required
                            autoFocus
                            list="asset-ticker-options"
                            value={sessionInput.assetName}
                            onChange={e => dispatch(setSessionInput({ ...sessionInput, assetName: e.target.value }))}
                            onBlur={e => dispatch(setSessionInput({ ...sessionInput, assetName: normalizeAssetTickerInput(e.target.value) }))}
                            placeholder="E.G. NIFTY 50"
                            autoComplete="off"
                            style={{ width: '100%', height: '36px', padding: '0 12px', border: '1px solid rgba(15,23,42,0.15)', background: '#f8fafc', fontSize: '12px', color: '#0f172a', outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit', textTransform: 'uppercase' }}
                          />
                          <datalist id="asset-ticker-options">
                            {ASSET_TICKER_OPTIONS.map(option => <option key={option} value={option} />)}
                          </datalist>
                        </div>
                        <div>
                          <label htmlFor="session-name" style={{ fontSize: '8px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.15em', color: 'rgba(15,23,42,0.5)', display: 'block', marginBottom: '6px' }}>Session Name</label>
                          <input
                            type="text"
                            id="session-name"
                            required
                            value={sessionInput.tradeName}
                            onChange={e => dispatch(setSessionInput({ ...sessionInput, tradeName: e.target.value }))}
                            placeholder="E.G. MORNING ANALYSIS"
                            style={{ width: '100%', height: '36px', padding: '0 12px', border: '1px solid rgba(15,23,42,0.15)', background: '#f8fafc', fontSize: '12px', color: '#0f172a', outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit' }}
                          />
                        </div>
                      </div>

                      {/* Actions */}
                      <div style={{ display: 'flex', gap: '12px' }}>
                        <button type="button" onClick={closePrepPopup} style={{ flex: 1, height: '42px', border: '1px solid rgba(15,23,42,0.15)', background: '#ffffff', fontSize: '10px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.12em', color: '#475569', cursor: 'pointer', fontFamily: 'inherit' }}>Cancel</button>
                        <button
                          type="submit"
                          disabled={isInitializingMission}
                          aria-busy={isInitializingMission}
                          style={{ flex: 2, height: '42px', border: 'none', background: '#4169E1', fontSize: '10px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.12em', color: '#ffffff', cursor: isInitializingMission ? 'wait' : 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '9px', opacity: isInitializingMission ? 0.8 : 1 }}
                        >
                          {isInitializingMission ? 'Creating Session…' : 'Create Session'}
                        </button>
                      </div>
                    </div>
                  </form>
                </div>
              ) : prepStep === 4 ? (
                /* ARCHIVE GATEWAY */
                <div className="mini-popup-backdrop" role="presentation">
                  <div className="mini-popup is-info is-picker" role="dialog" aria-modal="true" aria-labelledby="select-model-title">
                    <div className="mini-popup-accent" aria-hidden="true" />
                    <div style={{ padding: '36px 40px' }}>

                      {/* Header */}
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '32px' }}>
                        <div>
                          <div style={{ fontSize: '8px', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.3em', color: '#4169E1', marginBottom: '6px' }}>Archive Gateway</div>
                          <h2 id="select-model-title" style={{ fontSize: '22px', fontWeight: 950, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '-0.02em', margin: 0 }}>Select Model</h2>
                        </div>
                        <button onClick={closePrepPopup} aria-label="Close trade records" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(15,23,42,0.4)', fontSize: '18px', padding: 0, lineHeight: 1, fontFamily: 'inherit' }}>✕</button>
                      </div>

                      {/* Model cards */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {([
                          { id: 'pinaka', name: 'Pinaka', sub: 'Human-in-the-loop retail doctrine · Operational', color: '#3b82f6', action: () => { setCurrentModel('pinaka'); setActiveSessionId(null); ctxSetPrepStep(5); } },
                          { id: 'trishul', name: 'Trishul', sub: 'Quantitative research engine · In development', color: '#f59e0b', action: () => { setCurrentModel('trishul'); setActiveSessionId(null); ctxSetPrepStep(5); } },
                        ] as Array<{id: string; name: string; sub: string; color: string; action: () => void}>).map(m => (
                          <button key={m.id} onClick={m.action}
                            style={{ padding: '20px 20px 20px 24px', border: '1px solid rgba(15,23,42,0.1)', background: '#f8fafc', borderLeft: `4px solid ${m.color}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left', transition: 'all 150ms' }}
                            onMouseEnter={e => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.borderColor = `${m.color}60`; }}
                            onMouseLeave={e => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.borderColor = 'rgba(15,23,42,0.1)'; e.currentTarget.style.borderLeftColor = m.color; }}
                          >
                            <div>
                              <div style={{ fontSize: '15px', fontWeight: 900, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>{m.name}</div>
                              <div style={{ fontSize: '9px', fontWeight: 600, color: 'rgba(15,23,42,0.45)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>{m.sub}</div>
                            </div>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(15,23,42,0.3)" strokeWidth="2.5"><polyline points="9 18 15 12 9 6"/></svg>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              ) : prepStep === 5 ? (
                /* ── MODEL WORKSPACE ── */
                <div style={{ flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column' }}>
                  {location.pathname === '/tools/backtesting/terminal' ? (
                    <React.Suspense fallback={<PageLoadingSpinner label="Loading backtesting engine" />}>
                      <AmyaTerminal />
                    </React.Suspense>
                  ) : location.pathname === '/tools/backtesting' ? (
                    <AmyaPage
                      onBack={() => { ctxSetPrepStep(1); ctxSetActiveView('terminal'); setCurrentModel('pinaka'); navigate('/home'); }}
                      openTerminal={() => navigate('/tools/backtesting/terminal')}
                    />
                  ) : location.pathname === '/products/trishul/terminal' ? (
                    <React.Suspense fallback={<PageLoadingSpinner label="Loading TRISHUL" />}>
                      <TrishulTerminal />
                    </React.Suspense>
                  ) : (
                    <ModelPage
                      model={MODEL_DATA[currentModel] ?? MODEL_DATA['pinaka']}
                      onBack={() => ctxSetPrepStep(1)}
                      fetchLogs={fetchLogs}
                      resumeSession={resumeSession}
                      onView={log => { dispatch({ type: 'logs/setActiveEditLog', payload: log }); ctxSetIsLoggerOpen(true); }}
                      initializeMission={currentModel === 'trishul'
                        ? () => navigate('/products/trishul/terminal')
                        : () => { dispatch(setSessionInput({ ...sessionInput, assetName: '', tradeName: '', modelName: currentModel || 'pinaka' })); openPrepPopup(3); }}
                      primaryActionLabel={currentModel === 'trishul' ? 'Open Terminal' : undefined}
                      deleteTradeLog={deleteTradeLog}
                      downloadCSV={downloadCSV}
                      isDownloading={isDownloading}
                    />
                  )}
                </div>
              ) : (!activeSessionId && activeView !== 'trishul') ? (
                /* ── MODEL PAGE (no active session) ── */
                <div style={{ flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column' }}>
                  <ModelPage
                    model={MODEL_DATA[currentModel] ?? MODEL_DATA['pinaka']}
                    onBack={() => ctxSetPrepStep(1)}
                    fetchLogs={fetchLogs}
                    resumeSession={resumeSession}
                    onView={log => { dispatch({ type: 'logs/setActiveEditLog', payload: log }); ctxSetIsLoggerOpen(true); }}
                    initializeMission={() => { dispatch(setSessionInput({ ...sessionInput, assetName: '', tradeName: '', modelName: currentModel || 'pinaka' })); openPrepPopup(3); }}
                    deleteTradeLog={deleteTradeLog}
                    downloadCSV={downloadCSV}
                    isDownloading={isDownloading}
                  />
                </div>
              ) : activeView === 'trishul' ? (
                /* ── TRISHUL TERMINAL ── */
                <div style={{ flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column' }}>
                  <React.Suspense fallback={<PageLoadingSpinner label="Loading TRISHUL" />}>
                    <TrishulTerminal />
                  </React.Suspense>
                </div>
              ) : (
                /* PINAKA EXECUTION VIEW */
                <MarketMapProvider key={activeSessionId} onOpenMaya={() => setPinakaMayaVisible(true)}>
                <TerminalWorkspace
                  canvasOnly
                  canvasWidth={pinakaCanvasWidth}
                  mayaVisible={pinakaMayaVisible}
                  onCanvasWidthChange={setPinakaCanvasWidth}
                  mayaControlsHost={pinakaMayaControlsHost}
                  contextReady
                  regimeReady
                  environmentReady
                  alphaReady
                  aiTools={null}
                  analysis={null}
                >
                <div className="phase-stack pinaka-object-stack">
                    <ObservationCanvas toolbarHost={pinakaToolbarHost} />
                </div>
                </TerminalWorkspace>
                </MarketMapProvider>
              )}
              </React.Suspense>
            </main>
          </div>
        </div>

        {/* RIGHT SIDEBAR — Maya Chat Panel */}
        {location.pathname !== '/maya' && (location.pathname !== '/products/trishul/terminal' || new URLSearchParams(location.search).get('view') === 'registry') && !(activeSessionId && prepStep === 2 && activeView === 'terminal') && (
        <aside
          className={`maya-chat-sidebar sidebar-transition flex flex-col z-[150] ${isMayaChatPaneResizing ? 'is-resizing' : ''} ${isAiPaneOpen ? 'max-w-[100vw] opacity-100 translate-x-0' : 'w-0 opacity-0 translate-x-full overflow-hidden'}`}
          style={{
            width: isAiPaneOpen ? `${mayaChatPaneWidth}px` : '0px',
            flex: '0 0 auto',
            background: darkMode ? '#101218' : '#ffffff',
            borderLeft: isAiPaneOpen ? '1px solid #c9c4d0' : 'none',
            boxShadow: 'none',
            position: 'relative',
            height: '100%',
            transition: isMayaChatPaneResizing ? 'none' : 'width 300ms cubic-bezier(0.23,1,0.32,1), opacity 220ms ease, transform 300ms cubic-bezier(0.23,1,0.32,1)',
          }}
        >
          {isAiPaneOpen && (
            <div
              className="maya-chat-resize-handle"
              role="separator"
              aria-label="Resize Maya chat panel"
              aria-orientation="vertical"
              aria-valuemin={MAYA_CHAT_PANE_MIN_WIDTH}
              aria-valuemax={mayaChatPaneMaxWidth(isLoggerOpen)}
              aria-valuenow={mayaChatPaneWidth}
              tabIndex={0}
              title="Drag to resize · Arrow keys adjust · Double-click to reset"
              onPointerDown={startMayaChatPaneResize}
              onDoubleClick={() => setAndSaveMayaChatPaneWidth(MAYA_CHAT_PANE_DEFAULT_WIDTH)}
              onKeyDown={event => {
                if (event.key === 'ArrowLeft') {
                  event.preventDefault();
                  resizeMayaChatPaneBy(24);
                } else if (event.key === 'ArrowRight') {
                  event.preventDefault();
                  resizeMayaChatPaneBy(-24);
                } else if (event.key === 'Home') {
                  event.preventDefault();
                  setAndSaveMayaChatPaneWidth(MAYA_CHAT_PANE_DEFAULT_WIDTH);
                }
              }}
            >
              <span aria-hidden="true" />
              <output>{mayaChatPaneWidth}px</output>
            </div>
          )}
          <div className="maya-chat-sidebar-content">
            {isAiPaneOpen && (
              <React.Suspense fallback={<PageLoadingSpinner label="Loading Maya" />}>
                <MayaChatPanel onClose={() => setIsAiPaneOpen(false)} />
              </React.Suspense>
            )}
          </div>
        </aside>
        )}

        {/* MOBILE SIDEBAR BACKDROP */}
        {(isLoggerOpen || isAiPaneOpen) && (
          <div
            className="md:hidden fixed inset-0 bg-black/60"
            style={{ zIndex: 140 }}
            onClick={() => { ctxSetIsLoggerOpen(false); setIsAiPaneOpen(false); }}
          />
        )}
      </div>

      {/* MOBILE MENU OVERLAY */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-[110] p-8 flex flex-col items-center justify-center animate-in slide-in-from-top duration-300" style={{ background: 'var(--bg)' }}>
          <button onClick={() => dispatch({ type: 'ui/setMobileMenuOpen', payload: false })} className="absolute top-8 right-8 p-4 text-[var(--text-1)]"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button>
          <PlatformNavigation mobile allowedPages={allowedPages} canAccessBacktesting={canAccessAmya} mayaOpen={isAiPaneOpen}
            onNavigate={path => { openPlatformPage(path); dispatch({ type: 'ui/setMobileMenuOpen', payload: false }); }}
            onOpenMaya={() => { dispatch({ type: 'ui/setMobileMenuOpen', payload: false }); openPlatformMaya(); }} />
        </div>
      )}

      {isSavingSession && (
        <TerminalActivityDock loading message="Saving session" />
      )}

      {(isInitializingMission || isLoadingSession) && (
        <PageLoadingSpinner
          overlay
          label={isInitializingMission ? 'Initializing Terminal' : 'Loading Session'}
        />
      )}

      <GlobalOverlay />
    </div>
  );
}
