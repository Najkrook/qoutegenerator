import React, { Suspense, lazy, useEffect, useLayoutEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import {
    createBrowserRouter,
    Navigate,
    Outlet,
    useLocation,
    useNavigate,
    useSearchParams,
    type RouteObject
} from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { Dashboard } from './views/Dashboard';
import { ProductLineSelection } from './views/ProductLineSelection';
import { Configuration } from './views/Configuration';
import { Pricing } from './views/Pricing';
import { InventoryLogs } from './views/InventoryLogs';
import { ActivityLogs } from './views/ActivityLogs';
import { Login } from './views/Login';
import { useQuote } from './store/QuoteContext';
import { useAuth } from './store/AuthContext';
import { db, doc, getDoc } from './services/firebase';
import { confirmAction, confirmChoiceAction, notifyWarn } from './services/notificationService';
import { cloneInventoryData, createDefaultInventoryData, normalizeStoredInventoryData } from './views/inventoryData';
import {
    APP_PATHS,
    APP_ROUTE_IDS,
    getAppPath,
    getAppRouteIdFromPath,
    getAuthorizedRouteForAccess,
    getNextLoginRedirectTarget,
    getQuoteDraftGuardRedirect,
    getQuoteResumeStep,
    readQuoteRouteContext,
    withQuoteRouteContext,
    getQuoteStepPath,
    getQuoteStepNumber,
    hasConfiguredQuoteContent,
    hasQuoteStartDraftData,
    parseSketchReturnTarget,
    resolveLoginRedirectTarget,
    type AppRouteId,
    type QuoteRouteStepId
} from './navigation/routes';
import { useAppNavigation } from './navigation/useAppNavigation';
import { useQuoteDraftActions } from './navigation/useQuoteDraftActions';
import type {
    ContractingWorkState,
    GridSelections,
    HistoryOpenQuotePayload
} from './types/contracts';

const SummaryExport = lazy(() => import('./views/SummaryExport').then((module) => ({ default: module.SummaryExport })));
const PriceList = lazy(() => import('./views/PriceList').then((module) => ({ default: module.PriceList })));
const InventoryManager = lazy(() => import('./views/InventoryManager').then((module) => ({ default: module.InventoryManager })));
const InventoryQrGenerator = lazy(() => import('./views/InventoryQrGenerator').then((module) => ({ default: module.InventoryQrGenerator })));
const QrScanner = lazy(() => import('./views/QrScanner').then((module) => ({ default: module.QrScanner })));
const QrParasolDetail = lazy(() => import('./views/QrParasolDetail').then((module) => ({ default: module.QrParasolDetail })));
const SketchTool = lazy(() => import('./views/SketchTool').then((module) => ({ default: module.SketchTool })));
const SketchVisualization = lazy(() => import('./views/SketchVisualization').then((module) => ({ default: module.SketchVisualization })));
const Planner = lazy(() => import('./views/Planner').then((module) => ({ default: module.Planner })));
const History = lazy(() => import('./views/History').then((module) => ({ default: module.History })));
const CrmDashboardPage = lazy(() => import('./views/crm/CrmDashboard').then((module) => ({ default: module.CrmDashboardPage })));
const CrmPipelinePage = lazy(() => import('./views/crm/CrmPipeline').then((module) => ({ default: module.CrmPipelinePage })));
const CrmCustomersPage = lazy(() => import('./views/crm/CrmCustomers').then((module) => ({ default: module.CrmCustomersPage })));
const CrmCompanyDetailPage = lazy(() => import('./views/crm/CrmCompanyDetail').then((module) => ({ default: module.CrmCompanyDetailPage })));
const CrmContactDetailPage = lazy(() => import('./views/crm/CrmContactDetail').then((module) => ({ default: module.CrmContactDetailPage })));
const CrmDealDetailPage = lazy(() => import('./views/crm/CrmDealDetail').then((module) => ({ default: module.CrmDealDetailPage })));
const CrmActivitiesPage = lazy(() => import('./views/crm/CrmActivities').then((module) => ({ default: module.CrmActivitiesPage })));
const RetailerManager = lazy(() => import('./views/RetailerManager').then((module) => ({ default: module.RetailerManager })));
const RetailerOrderRequests = lazy(() => import('./views/RetailerOrderRequests').then((module) => ({ default: module.RetailerOrderRequests })));
const RetailerOrderHistory = lazy(() => import('./views/RetailerOrderHistory').then((module) => ({ default: module.RetailerOrderHistory })));
const RetailerDocuments = lazy(() => import('./views/RetailerDocuments').then((module) => ({ default: module.RetailerDocuments })));

function ViewLoader() {
    return (
        <div className="min-h-[320px] flex items-center justify-center">
            <p className="text-text-secondary text-sm">Laddar vy...</p>
        </div>
    );
}

function FullScreenLoader() {
    return (
        <div className="min-h-screen bg-bg text-text-primary flex items-center justify-center">
            <p className="text-text-secondary text-sm">Laddar...</p>
        </div>
    );
}

function RouteShell() {
    const { user } = useAuth();
    const location = useLocation();
    const routeId = getAppRouteIdFromPath(location.pathname);
    const isFocusRoute = routeId === APP_ROUTE_IDS.sketch
        || routeId === APP_ROUTE_IDS.sketchVisualization
        || routeId === APP_ROUTE_IDS.qrScanner
        || routeId === APP_ROUTE_IDS.qrParasolDetail;
    const isWideRoute = routeId === APP_ROUTE_IDS.quoteSummary
        || routeId === APP_ROUTE_IDS.inventory
        || routeId === APP_ROUTE_IDS.inventoryQr
        || routeId === APP_ROUTE_IDS.planner;

    return (
        <AppShell
            ownerUid={user?.uid || null}
            wide={isWideRoute}
            variant={isFocusRoute ? 'focus' : 'default'}
        >
            <Suspense fallback={<ViewLoader />}>
                <Outlet />
            </Suspense>
        </AppShell>
    );
}

function LoginRouteElement() {
    const { user, loading } = useAuth();
    const [searchParams] = useSearchParams();

    if (loading) {
        return <FullScreenLoader />;
    }

    if (user) {
        return <Navigate to={resolveLoginRedirectTarget(searchParams.get('next'))} replace />;
    }

    return <Login />;
}

function ProtectedAppLayout() {
    const { user, loading, canViewEverything } = useAuth();
    const { state, dispatch } = useQuote();
    const location = useLocation();
    const inventoryBootstrappedRef = useRef(false);

    useEffect(() => {
        if (!user || !canViewEverything || inventoryBootstrappedRef.current || location.pathname === APP_PATHS[APP_ROUTE_IDS.inventory]) {
            return;
        }

        const hasLoadedInventory =
            (state.inventoryData?.bahama?.length || 0) > 0 ||
            (state.inventoryData?.bahamaV2?.length || 0) > 0 ||
            Object.keys(state.inventoryData?.clickitup || {}).length > 0 ||
            Object.keys(state.inventoryData?.clickitupAccessories || {}).length > 0 ||
            Object.keys(state.inventoryData?.clickitupCounted || {}).length > 0 ||
            Boolean(state.inventoryData?.notes) ||
            (state.cloudInventoryData?.bahama?.length || 0) > 0 ||
            (state.cloudInventoryData?.bahamaV2?.length || 0) > 0 ||
            Object.keys(state.cloudInventoryData?.clickitup || {}).length > 0 ||
            Object.keys(state.cloudInventoryData?.clickitupAccessories || {}).length > 0 ||
            Object.keys(state.cloudInventoryData?.clickitupCounted || {}).length > 0 ||
            Boolean(state.cloudInventoryData?.notes);

        if (hasLoadedInventory) {
            inventoryBootstrappedRef.current = true;
            return;
        }

        inventoryBootstrappedRef.current = true;
        let cancelled = false;

        const bootstrapInventory = async () => {
            try {
                const docRef = doc(db, 'stock', 'main_inventory');
                const docSnap = await getDoc(docRef);
                const inventoryData = docSnap.exists()
                    ? normalizeStoredInventoryData(docSnap.data())
                    : createDefaultInventoryData();

                if (cancelled) return;

                dispatch({ type: 'SET_CLOUD_INVENTORY_DATA', payload: cloneInventoryData(inventoryData) });
                dispatch({ type: 'SET_INVENTORY_DATA', payload: cloneInventoryData(inventoryData) });
            } catch (err) {
                console.error('Failed to bootstrap inventory data:', err);
                try {
                    const res = await fetch('/inventory_db.json');
                    if (!res.ok) return;
                    const inventoryData = normalizeStoredInventoryData(await res.json());
                    if (cancelled) return;

                    dispatch({ type: 'SET_CLOUD_INVENTORY_DATA', payload: cloneInventoryData(inventoryData) });
                    dispatch({ type: 'SET_INVENTORY_DATA', payload: cloneInventoryData(inventoryData) });
                } catch (fallbackErr) {
                    console.error('Failed to bootstrap local inventory fallback:', fallbackErr);
                }
            }
        };

        void bootstrapInventory();

        return () => {
            cancelled = true;
        };
    }, [canViewEverything, dispatch, location.pathname, state.cloudInventoryData, state.inventoryData, user]);

    if (loading) {
        return <FullScreenLoader />;
    }

    if (!user) {
        return (
            <Navigate
                to={`${APP_PATHS[APP_ROUTE_IDS.login]}?next=${getNextLoginRedirectTarget(
                    location.pathname,
                    location.search,
                    location.hash
                )}`}
                replace
            />
        );
    }

    return <RouteShell />;
}

interface RouteAccessBoundaryProps {
    children: React.ReactNode;
    routeId: AppRouteId;
}

function RouteAccessBoundary({ children, routeId }: RouteAccessBoundaryProps) {
    const { accessLevel } = useAuth();
    const authorizedPath = getAuthorizedRouteForAccess(routeId, accessLevel);

    if (authorizedPath !== getAppPath(routeId)) {
        return <Navigate to={authorizedPath} replace />;
    }

    return <>{children}</>;
}

function QuoteDraftBoundary({ children, routeId }: RouteAccessBoundaryProps) {
    const { state, detachedFromSourceQuote } = useQuote();
    const { isRetailer } = useAuth();
    const location = useLocation();
    const redirectPath = getQuoteDraftGuardRedirect(routeId, state, { isRetailer });

    if (detachedFromSourceQuote) {
        const params = new URLSearchParams(location.search);
        const startingFromCrm = routeId === APP_ROUTE_IDS.quoteProductLines && params.get('start') === '1';
        if (!startingFromCrm && (params.has('crmDealId') || params.has('quoteOwnerUid'))) {
            params.delete('crmDealId');
            params.delete('quoteOwnerUid');
            return <Navigate to={{ pathname: redirectPath || location.pathname, search: params.toString(), hash: location.hash }} replace />;
        }
    }

    if (redirectPath) {
        return <Navigate to={withQuoteRouteContext(redirectPath, readQuoteRouteContext(location.search))} replace />;
    }

    return <>{children}</>;
}

function DashboardPage() {
    const navigation = useAppNavigation();
    const {
        continueQuote,
        hasQuoteDraft,
        quoteDraftSummary,
        startQuote
    } = useQuoteDraftActions();

    return (
        <Dashboard
            onStartQuote={() => {
                void startQuote();
            }}
            onContinueQuote={hasQuoteDraft ? continueQuote : undefined}
            onOpenCrm={() => navigation.goToCrm()}
            onOpenInventory={() => navigation.goToInventory()}
            onOpenPlanner={() => navigation.goToPlanner()}
            onOpenSketch={() => navigation.goToSketch('dashboard')}
            onOpenActivity={() => navigation.goToActivity()}
            onOpenRetailerOrders={() => navigation.goToRetailerOrders()}
            onOpenPriceList={() => navigation.goToPriceList()}
            quoteDraftSummary={quoteDraftSummary}
        />
    );
}

function useSyncQuoteRouteStep(step: QuoteRouteStepId) {
    const { state, dispatch } = useQuote();
    const stepNumber = getQuoteStepNumber(step);

    useLayoutEffect(() => {
        if (window.scrollY || window.scrollX) window.scrollTo(0, 0);
    }, [step]);

    useEffect(() => {
        if (state.step === stepNumber) {
            return;
        }

        dispatch({ type: 'SET_STEP', payload: stepNumber });
    }, [dispatch, state.step, stepNumber]);
}

function ProductLineSelectionPage() {
    const navigation = useAppNavigation();
    const navigate = useNavigate();
    const { state, dispatch } = useQuote();
    const { isRetailer } = useAuth();
    const [searchParams, setSearchParams] = useSearchParams();
    const initializedCrmDealRef = useRef<string | null>(null);
    useSyncQuoteRouteStep('product-lines');

    useEffect(() => {
        const crmDealId = searchParams.get('crmDealId')?.trim();
        if (
            !crmDealId
            || searchParams.get('start') !== '1'
            || initializedCrmDealRef.current === crmDealId
        ) {
            return;
        }

        initializedCrmDealRef.current = crmDealId;
        void (async () => {
            const quoteDraftOptions = { isRetailer };
            if (hasQuoteStartDraftData(state, quoteDraftOptions)) {
                const choice = await confirmChoiceAction({
                    title: 'Starta offert från CRM-affären?',
                    message: 'Du har redan ett pågående offertutkast. Välj om det ska ersättas eller om du vill fortsätta med det befintliga utkastet.',
                    confirmText: 'Ersätt utkast',
                    cancelText: 'Tillbaka till CRM',
                    secondaryText: 'Fortsätt utkast',
                    tone: 'danger'
                });

                if (choice === 'secondary') {
                    navigate(getQuoteStepPath(getQuoteResumeStep(state, quoteDraftOptions)), { replace: true });
                    return;
                }

                if (choice !== 'confirm') {
                    navigate(`/crm/deals/${encodeURIComponent(crmDealId)}`, { replace: true });
                    return;
                }
            }

            dispatch({ type: 'RESET_QUOTE_DRAFT' });
            const nextSearchParams = new URLSearchParams(searchParams);
            nextSearchParams.delete('start');
            setSearchParams(nextSearchParams, { replace: true });

            const clearInvalidCrmLink = () => {
                const cleanSearchParams = new URLSearchParams(searchParams);
                cleanSearchParams.delete('crmDealId');
                cleanSearchParams.delete('quoteOwnerUid');
                cleanSearchParams.delete('start');
                setSearchParams(cleanSearchParams, { replace: true });
            };

            try {
                const { crmRepository } = await import('./services/crmRepository');
                const deal = await crmRepository.getDeal(crmDealId);
                if (!deal) {
                    clearInvalidCrmLink();
                    notifyWarn('CRM-affären kunde inte hittas. Ett tomt offertutkast har startats.');
                    return;
                }

                const [company, contact] = await Promise.all([
                    deal.companyId ? crmRepository.getCompany(deal.companyId) : Promise.resolve(null),
                    deal.primaryContactId ? crmRepository.getContact(deal.primaryContactId) : Promise.resolve(null)
                ]);

                dispatch({
                    type: 'SET_CUSTOMER_INFO',
                    payload: {
                        company: company?.name || '',
                        name: contact?.name || '',
                        email: contact?.email || company?.email || '',
                        reference: deal.title || '',
                        customerReference: contact?.name || ''
                    }
                });
            } catch (error) {
                console.error('Failed to prefill quote from CRM:', error);
                clearInvalidCrmLink();
                notifyWarn('CRM-uppgifterna kunde inte förifyllas. Offerten kan fortfarande skapas.');
            }
        })();
    }, [dispatch, isRetailer, navigate, searchParams, setSearchParams, state]);

    return <ProductLineSelection onNext={() => navigation.goToQuoteStep('configuration')} />;
}

function ConfigurationPage() {
    const navigation = useAppNavigation();
    const { canAccessSketch } = useAuth();
    useSyncQuoteRouteStep('configuration');

    return (
        <Configuration
            onNext={() => navigation.goToQuoteStep('pricing')}
            onPrev={() => navigation.goToQuoteStep('product-lines')}
            onBackToSketch={canAccessSketch ? () => navigation.goToSketch('quote-configuration') : undefined}
        />
    );
}

function PricingPage() {
    const navigation = useAppNavigation();
    useSyncQuoteRouteStep('pricing');

    return (
        <Pricing
            onNext={() => navigation.goToQuoteStep('summary')}
            onPrev={() => navigation.goToQuoteStep('configuration')}
        />
    );
}

function SummaryExportPage() {
    const navigation = useAppNavigation();
    const { canAccessSketch, canViewEverything } = useAuth();
    const [searchParams] = useSearchParams();
    const quoteRouteContext = readQuoteRouteContext(searchParams);
    const crmDealId = canViewEverything ? quoteRouteContext.crmDealId : null;
    const quoteOwnerUid = canViewEverything ? quoteRouteContext.quoteOwnerUid : null;
    useSyncQuoteRouteStep('summary');

    return (
        <SummaryExport
            onPrev={() => navigation.goToQuoteStep('pricing')}
            onBackToSketch={canAccessSketch ? () => navigation.goToSketch('quote-summary') : undefined}
            onOpenRetailerOrderHistory={() => navigation.goToRetailerOrderHistory()}
            crmDealId={crmDealId}
            quoteOwnerUid={quoteOwnerUid}
        />
    );
}

function InventoryManagerPage() {
    const navigation = useAppNavigation();
    return <InventoryManager onBack={() => navigation.goToDashboard()} />;
}

function SketchPage() {
    const navigation = useAppNavigation();
    const [searchParams] = useSearchParams();
    const returnTarget = parseSketchReturnTarget(searchParams.get('return'));
    const exportTarget = returnTarget === 'quote-summary' ? 'summary' : 'configuration';

    return (
        <SketchTool
            onBack={() => navigation.goToSketchReturnTarget(returnTarget)}
            onExportToQuoteComplete={() => navigation.goToQuoteStep(exportTarget)}
            onOpenVisualization={() => navigation.goToSketchVisualization()}
        />
    );
}

function LegacySketchVisualizationRedirect() {
    const location = useLocation();
    return <Navigate to={`${APP_PATHS[APP_ROUTE_IDS.sketchVisualization]}${location.search}`} state={location.state} replace />;
}

function SketchVisualizationPage() {
    const navigation = useAppNavigation();
    return <SketchVisualization onBack={() => navigation.returnFromSketchVisualization()} />;
}

function PlannerPage() {
    const navigation = useAppNavigation();
    const [params, setParams] = useSearchParams();
    const ownerUid = params.get('ownerUid');
    const quoteId = params.get('quoteId');
    return <Planner onBack={() => navigation.goToDashboard()}
        source={ownerUid && quoteId ? { ownerUid, quoteId } : undefined}
        onCloseSource={() => setParams({}, { replace: true })} />;
}

function HistoryPage() {
    const navigation = useAppNavigation();
    const { startQuote } = useQuoteDraftActions();
    const { state, dispatch } = useQuote();
    const { isRetailer } = useAuth();

    const handleOpenQuote = async (
        payload: HistoryOpenQuotePayload,
        context?: { crmDealId?: string | null; quoteOwnerUid?: string | null }
    ): Promise<void> => {
        if (hasQuoteStartDraftData(state, { isRetailer })) {
            const confirmed = await confirmAction({
                title: 'Öppna sparad offert?',
                message: 'Den sparade offerten ersätter det pågående utkastet i arbetsytan.',
                confirmText: 'Öppna offert',
                cancelText: 'Behåll utkast',
                tone: 'danger'
            });

            if (!confirmed) {
                return;
            }
        }

        const targetStep = hasConfiguredQuoteContent({
            builderItems: Array.isArray(payload.builderItems) ? payload.builderItems : [],
            gridSelections: payload.gridSelections && typeof payload.gridSelections === 'object'
                ? payload.gridSelections as GridSelections
                : {},
            contractingWork: payload.contractingWork as ContractingWorkState | undefined
        }, { isRetailer }) ? 'summary' : 'product-lines';
        flushSync(() => {
            dispatch({
                type: 'HYDRATE_STATE',
                payload: {
                    ...payload,
                    step: getQuoteStepNumber(targetStep)
                }
            });
        });
        if (context?.quoteOwnerUid) {
            navigation.goToExistingQuoteStep(targetStep, context.quoteOwnerUid, context.crmDealId);
            return;
        }
        if (context?.crmDealId) {
            navigation.goToLinkedQuoteStep(targetStep, context.crmDealId);
            return;
        }
        navigation.goToQuoteStep(targetStep);
    };

    return <History onBack={() => navigation.goToDashboard()} onOpenQuote={handleOpenQuote} onStartQuote={() => { void startQuote(); }} />;
}

function ActivityLogsPage() {
    const navigation = useAppNavigation();
    return <ActivityLogs onBack={() => navigation.goToDashboard()} />;
}

function InventoryLogsPage() {
    const navigation = useAppNavigation();
    return <InventoryLogs onBack={() => navigation.goToDashboard()} />;
}

function RetailerManagerPage() {
    return <RetailerManager />;
}

function RetailerOrderRequestsPage() {
    const navigation = useAppNavigation();
    return <RetailerOrderRequests onBack={() => navigation.goToDashboard()} />;
}

function RetailerOrderHistoryPage() {
    const navigation = useAppNavigation();
    return <RetailerOrderHistory onBack={() => navigation.goToDashboard()} />;
}

function RetailerDocumentsPage() {
    const navigation = useAppNavigation();
    return <RetailerDocuments onBack={() => navigation.goToDashboard()} />;
}

export const appRoutes: RouteObject[] = [
    {
        path: APP_PATHS[APP_ROUTE_IDS.login],
        element: <LoginRouteElement />
    },
    {
        path: APP_PATHS[APP_ROUTE_IDS.dashboard],
        element: <ProtectedAppLayout />,
        children: [
            {
                index: true,
                element: <DashboardPage />
            },
            {
                path: APP_PATHS[APP_ROUTE_IDS.quoteProductLines].slice(1),
                element: (
                    <RouteAccessBoundary routeId={APP_ROUTE_IDS.quoteProductLines}>
                        <QuoteDraftBoundary routeId={APP_ROUTE_IDS.quoteProductLines}>
                            <ProductLineSelectionPage />
                        </QuoteDraftBoundary>
                    </RouteAccessBoundary>
                )
            },
            {
                path: APP_PATHS[APP_ROUTE_IDS.quoteConfiguration].slice(1),
                element: (
                    <RouteAccessBoundary routeId={APP_ROUTE_IDS.quoteConfiguration}>
                        <QuoteDraftBoundary routeId={APP_ROUTE_IDS.quoteConfiguration}>
                            <ConfigurationPage />
                        </QuoteDraftBoundary>
                    </RouteAccessBoundary>
                )
            },
            {
                path: APP_PATHS[APP_ROUTE_IDS.quotePricing].slice(1),
                element: (
                    <RouteAccessBoundary routeId={APP_ROUTE_IDS.quotePricing}>
                        <QuoteDraftBoundary routeId={APP_ROUTE_IDS.quotePricing}>
                            <PricingPage />
                        </QuoteDraftBoundary>
                    </RouteAccessBoundary>
                )
            },
            {
                path: APP_PATHS[APP_ROUTE_IDS.quoteSummary].slice(1),
                element: (
                    <RouteAccessBoundary routeId={APP_ROUTE_IDS.quoteSummary}>
                        <QuoteDraftBoundary routeId={APP_ROUTE_IDS.quoteSummary}>
                            <SummaryExportPage />
                        </QuoteDraftBoundary>
                    </RouteAccessBoundary>
                )
            },
            {
                path: APP_PATHS[APP_ROUTE_IDS.priceList].slice(1),
                element: (
                    <RouteAccessBoundary routeId={APP_ROUTE_IDS.priceList}>
                        <PriceList />
                    </RouteAccessBoundary>
                )
            },
            {
                path: APP_PATHS[APP_ROUTE_IDS.quotes].slice(1),
                element: (
                    <RouteAccessBoundary routeId={APP_ROUTE_IDS.quotes}>
                        <HistoryPage />
                    </RouteAccessBoundary>
                )
            },
            {
                path: APP_PATHS[APP_ROUTE_IDS.sketch].slice(1),
                element: (
                    <RouteAccessBoundary routeId={APP_ROUTE_IDS.sketch}>
                        <SketchPage />
                    </RouteAccessBoundary>
                )
            },
            {
                path: APP_PATHS[APP_ROUTE_IDS.sketch3dPrototype].slice(1),
                element: <RouteAccessBoundary routeId={APP_ROUTE_IDS.sketch3dPrototype}><LegacySketchVisualizationRedirect /></RouteAccessBoundary>
            },
            {
                path: APP_PATHS[APP_ROUTE_IDS.sketchVisualization].slice(1),
                element: (
                    <RouteAccessBoundary routeId={APP_ROUTE_IDS.sketchVisualization}>
                        <SketchVisualizationPage />
                    </RouteAccessBoundary>
                )
            },
            {
                path: APP_PATHS[APP_ROUTE_IDS.inventory].slice(1),
                element: (
                    <RouteAccessBoundary routeId={APP_ROUTE_IDS.inventory}>
                        <InventoryManagerPage />
                    </RouteAccessBoundary>
                )
            },
            {
                path: APP_PATHS[APP_ROUTE_IDS.inventoryQr].slice(1),
                element: (
                    <RouteAccessBoundary routeId={APP_ROUTE_IDS.inventoryQr}>
                        <InventoryQrGenerator />
                    </RouteAccessBoundary>
                )
            },
            {
                path: APP_PATHS[APP_ROUTE_IDS.qrScanner].slice(1),
                element: (
                    <RouteAccessBoundary routeId={APP_ROUTE_IDS.qrScanner}>
                        <QrScanner />
                    </RouteAccessBoundary>
                )
            },
            {
                path: APP_PATHS[APP_ROUTE_IDS.qrParasolDetail].slice(1),
                element: (
                    <RouteAccessBoundary routeId={APP_ROUTE_IDS.qrParasolDetail}>
                        <QrParasolDetail />
                    </RouteAccessBoundary>
                )
            },
            {
                path: APP_PATHS[APP_ROUTE_IDS.inventoryLogs].slice(1),
                element: (
                    <RouteAccessBoundary routeId={APP_ROUTE_IDS.inventoryLogs}>
                        <InventoryLogsPage />
                    </RouteAccessBoundary>
                )
            },
            {
                path: APP_PATHS[APP_ROUTE_IDS.activity].slice(1),
                element: (
                    <RouteAccessBoundary routeId={APP_ROUTE_IDS.activity}>
                        <ActivityLogsPage />
                    </RouteAccessBoundary>
                )
            },
            {
                path: APP_PATHS[APP_ROUTE_IDS.planner].slice(1),
                element: (
                    <RouteAccessBoundary routeId={APP_ROUTE_IDS.planner}>
                        <PlannerPage />
                    </RouteAccessBoundary>
                )
            },
            {
                path: APP_PATHS[APP_ROUTE_IDS.crmDashboard].slice(1),
                element: (
                    <RouteAccessBoundary routeId={APP_ROUTE_IDS.crmDashboard}>
                        <CrmDashboardPage />
                    </RouteAccessBoundary>
                )
            },
            {
                path: APP_PATHS[APP_ROUTE_IDS.crmPipeline].slice(1),
                element: (
                    <RouteAccessBoundary routeId={APP_ROUTE_IDS.crmPipeline}>
                        <CrmPipelinePage />
                    </RouteAccessBoundary>
                )
            },
            {
                path: APP_PATHS[APP_ROUTE_IDS.crmCompanies].slice(1),
                element: (
                    <RouteAccessBoundary routeId={APP_ROUTE_IDS.crmCompanies}>
                        <CrmCustomersPage />
                    </RouteAccessBoundary>
                )
            },
            {
                path: APP_PATHS[APP_ROUTE_IDS.crmCompanyDetail].slice(1),
                element: (
                    <RouteAccessBoundary routeId={APP_ROUTE_IDS.crmCompanyDetail}>
                        <CrmCompanyDetailPage />
                    </RouteAccessBoundary>
                )
            },
            {
                path: APP_PATHS[APP_ROUTE_IDS.crmContactDetail].slice(1),
                element: (
                    <RouteAccessBoundary routeId={APP_ROUTE_IDS.crmContactDetail}>
                        <CrmContactDetailPage />
                    </RouteAccessBoundary>
                )
            },
            {
                path: APP_PATHS[APP_ROUTE_IDS.crmDealDetail].slice(1),
                element: (
                    <RouteAccessBoundary routeId={APP_ROUTE_IDS.crmDealDetail}>
                        <CrmDealDetailPage />
                    </RouteAccessBoundary>
                )
            },
            {
                path: APP_PATHS[APP_ROUTE_IDS.crmActivities].slice(1),
                element: (
                    <RouteAccessBoundary routeId={APP_ROUTE_IDS.crmActivities}>
                        <CrmActivitiesPage />
                    </RouteAccessBoundary>
                )
            },
            {
                path: APP_PATHS[APP_ROUTE_IDS.retailers].slice(1),
                element: (
                    <RouteAccessBoundary routeId={APP_ROUTE_IDS.retailers}>
                        <RetailerManagerPage />
                    </RouteAccessBoundary>
                )
            },
            {
                path: APP_PATHS[APP_ROUTE_IDS.retailerOrders].slice(1),
                element: (
                    <RouteAccessBoundary routeId={APP_ROUTE_IDS.retailerOrders}>
                        <RetailerOrderRequestsPage />
                    </RouteAccessBoundary>
                )
            },
            {
                path: APP_PATHS[APP_ROUTE_IDS.retailerOrderHistory].slice(1),
                element: (
                    <RouteAccessBoundary routeId={APP_ROUTE_IDS.retailerOrderHistory}>
                        <RetailerOrderHistoryPage />
                    </RouteAccessBoundary>
                )
            },
            {
                path: APP_PATHS[APP_ROUTE_IDS.retailerDocuments].slice(1),
                element: (
                    <RouteAccessBoundary routeId={APP_ROUTE_IDS.retailerDocuments}>
                        <RetailerDocumentsPage />
                    </RouteAccessBoundary>
                )
            }
        ]
    },
    {
        path: '*',
        element: <Navigate to={APP_PATHS[APP_ROUTE_IDS.dashboard]} replace />
    }
];

export const appRouter = createBrowserRouter(appRoutes);
