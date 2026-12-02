/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { User, Booking, DateBlock, TrustSettings, NotificationPush, InventoryItem, IncidentReport, canWriteModule, canViewModule, isUserIntendente, isUserAdmin, canViewGeneralFinancialAccount } from './types';
import { storageService } from './services/storageService';
import { LoginScreen } from './components/LoginScreen';
import { TopBar } from './components/TopBar';
import { AppSidebar } from './components/AppSidebar';
import { OwnerQuotaSummary } from './components/OwnerQuotaSummary';
import { CalendarView } from './components/CalendarView';
import { BookingModal } from './components/BookingModal';
import { MyBookingsView } from './components/MyBookingsView';
import { HouseGuideView } from './components/HouseGuideView';
import { InventoryStockView } from './components/InventoryStockView';
import { IncidentReportsView } from './components/IncidentReportsView';
import { CobranzasView } from './components/CobranzasView';
import { ExpensesView } from './components/ExpensesView';
import { IncomeView } from './components/IncomeView';
import { FuelAccountView } from './components/FuelAccountView';
import { ForestryDispatchView } from './components/ForestryDispatchView';
import { CashFlowView } from './components/CashFlowView';
import { ActasView } from './components/ActasView';
import { AdminPanel, AdminSectionType } from './components/AdminPanel';
import { UnifiedSettingsPanel, SettingsTabId } from './components/UnifiedSettingsPanel';
import { APP_VERSION } from './version';
import {
  PushNotificationToast,
  NotificationCenterDrawer,
} from './components/PushNotificationToast';
import {
  Calendar,
  Users,
  ShieldCheck,
  CalendarDays,
  FileSpreadsheet,
  Lock,
  ArrowUpRight,
  TrendingUp,
  Database,
  Image as ImageIcon,
  Boxes,
  AlertTriangle,
  DollarSign,
  CreditCard,
  Receipt,
  RefreshCw,
} from 'lucide-react';

const tabModule: Record<string, string> = {
  dashboard: 'dashboard', calendar: 'calendar', 'my-bookings': 'my-bookings',
  reservations: 'reservations', blocks: 'reservations', gastos: 'gastos',
  ingresos: 'ingresos', cobranzas: 'cobranzas', cashflow: 'cashflow',
  fuel: 'fuel', forestry: 'forestry', inventory: 'inventory', incidents: 'incidents',
  actas: 'actas', guide: 'guide', settings: 'settings', owners: 'settings',
  logo: 'settings', identity: 'settings', d1: 'settings', database: 'settings',
  rules: 'settings', contacts: 'settings', property: 'settings', engine: 'settings',
  documents: 'settings',
};

const getFirstAllowedTab = (user: User): string => {
  const preferenceOrder = [
    'dashboard', 'forestry', 'calendar', 'my-bookings', 'gastos', 'ingresos',
    'cobranzas', 'cashflow', 'fuel', 'inventory', 'incidents', 'actas', 'guide',
  ];
  return preferenceOrder.find((tab) => canViewModule(user, tab as any)) || 'dashboard';
};

export default function App() {
  const [isInitialSyncing, setIsInitialSyncing] = useState(true);
  const [initialSyncFailed, setInitialSyncFailed] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [blocks, setBlocks] = useState<DateBlock[]>([]);
  const [settings, setSettings] = useState<TrustSettings>(storageService.getSettings());
  const [notifications, setNotifications] = useState<NotificationPush[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [incidents, setIncidents] = useState<IncidentReport[]>([]);

  // Navigation state
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [adminSection, setAdminSection] = useState<AdminSectionType>('reservations');
  const [adminViewMode, setAdminViewMode] = useState<'admin' | 'owner'>(() => {
    if (typeof window === 'undefined') return 'admin';
    return (localStorage.getItem('el_desayuno_admin_view_mode') as 'admin' | 'owner') || 'admin';
  });

  const handleToggleAdminViewMode = (mode: 'admin' | 'owner') => {
    setAdminViewMode(mode);
    if (typeof window !== 'undefined') {
      localStorage.setItem('el_desayuno_admin_view_mode', mode);
    }
    setActiveTab('dashboard');
  };

  // Booking Modal State
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [initialBookingDates, setInitialBookingDates] = useState<{ start: string | null; end: string | null }>({
    start: null,
    end: null,
  });

  // Notification Drawer State
  const [isNotificationDrawerOpen, setIsNotificationDrawerOpen] = useState(false);

  // Sync with storage service
  const refreshData = () => {
    setUsers(storageService.getUsers());
    setBookings(storageService.getBookings());
    setBlocks(storageService.getBlocks());
    setSettings(storageService.getSettings());
    setNotifications(storageService.getNotifications());
    setInventory(storageService.getInventory());

    const loggedIn = storageService.getCurrentUser();
    setCurrentUser(loggedIn);
  };

  useEffect(() => {
    // Al recargar, Supabase se consulta antes de mostrar los datos. El caché
    // del navegador queda como apoyo técnico de la sesión, nunca como pantalla
    // inicial ni como fuente de verdad.
    storageService.syncIfOutdated().then((synced) => {
      if (synced) {
        refreshData();
        void storageService.fetchIncidentsFromDatabase().then(setIncidents);
      } else {
        setInitialSyncFailed(true);
      }
      setIsInitialSyncing(false);
    });
    const unsubscribe = storageService.subscribe(() => {
      refreshData();
    });
    return () => {
      unsubscribe();
    };
  }, []);

  // Handle Login
  const handleLoginSuccess = (user: User) => {
    setCurrentUser(user);
    setActiveTab(getFirstAllowedTab(user));
    refreshData();
    storageService.syncIfOutdated().finally(() => {
      refreshData();
      void storageService.fetchIncidentsFromDatabase().then(setIncidents);
    });
  };

  // Handle Logout
  const handleLogout = () => {
    storageService.logout();
    setCurrentUser(null);
  };

  // Handle Date Range Click from Calendar
  const handleCalendarSelectRange = (start: string, end: string) => {
    setInitialBookingDates({ start, end });
    setIsBookingModalOpen(true);
  };

  // Handle Open New Booking from any button
  const handleOpenNewBooking = () => {
    if (!canViewModule(currentUser, 'my-bookings') && !canWriteModule(currentUser, 'reservations')) return;
    setInitialBookingDates({ start: null, end: null });
    setIsBookingModalOpen(true);
  };

  // El Intendente recibe toda la actividad. Los copropietarios ven reservas
  // comunes y sólo los movimientos que afectan su propia cuenta.
  const userNotifications = useMemo(() => {
    if (!currentUser) return [];
    return notifications.filter((n) => {
      if (isUserIntendente(currentUser)) return true;
      if (n.targetUserId) return n.targetUserId === currentUser.id;
      return n.type === 'booking_created' || n.type === 'booking_approved' || n.type === 'booking_cancelled';
    }).filter((n) => !(n.dismissedByUserIds || []).includes(currentUser.id))
      .map((n) => ({
        ...n,
        read: n.readByUserIds ? n.readByUserIds.includes(currentUser.id) : n.read,
      }));
  }, [notifications, currentUser]);

  useEffect(() => {
    if (!currentUser) return;
    const module = tabModule[activeTab];
    const intendenciaOnly = ['reservations', 'blocks', 'settings', 'owners', 'logo', 'identity', 'd1', 'database', 'rules', 'contacts', 'property', 'engine', 'documents'].includes(activeTab);
    if (!module || !canViewModule(currentUser, module as any) || (intendenciaOnly && !isUserIntendente(currentUser))) {
      setActiveTab(getFirstAllowedTab(currentUser));
    }
  }, [currentUser, activeTab]);

  if (isInitialSyncing) {
    return (
      <div className="min-h-screen bg-[#F4F1E9] flex items-center justify-center text-sm text-[#657B7B]">
        <RefreshCw className="w-5 h-5 animate-spin mr-2 text-[#1B3B2B]" />
        Actualizando datos desde la base de datos central...
      </div>
    );
  }

  if (initialSyncFailed) {
    return (
      <div className="min-h-screen bg-[#F4F1E9] flex flex-col items-center justify-center gap-4 px-6 text-center text-sm text-[#657B7B]">
        <p>No se pudieron actualizar los datos desde la base de datos central.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="px-4 py-2 bg-[#1B3B2B] text-white text-xs font-bold uppercase tracking-wider"
        >
          Reintentar conexión
        </button>
      </div>
    );
  }

  // If user is not logged in, display strictly the private login gate
  if (!currentUser) {
    return (
      <>
        <LoginScreen onLoginSuccess={handleLoginSuccess} />
        <PushNotificationToast />
      </>
    );
  }

  const isIntendente = isUserIntendente(currentUser);
  const isMasterIntendente = isIntendente && adminViewMode === 'admin';
  const isFinancialAdmin = isUserAdmin(currentUser);

  // Metrics for Admin Dashboard
  const activeBookingsCount = bookings.filter((b) => b.status === 'confirmed').length;
  const totalDaysReserved = bookings
    .filter((b) => b.status === 'confirmed' || b.status === 'completed')
    .reduce((sum, b) => sum + b.totalDays, 0);
  const totalQuotaAllOwners = users
    .filter((u) => u.active !== false)
    .reduce((sum, u) => sum + u.annualQuotaDays, 0);

  const handleNavigation = (tab: string) => {
    const module = tabModule[tab];
    const intendenciaOnly = ['reservations', 'blocks', 'settings', 'owners', 'logo', 'identity', 'd1', 'database', 'rules', 'contacts', 'property', 'engine', 'documents'].includes(tab);
    if (!module || !canViewModule(currentUser, module as any) || (intendenciaOnly && !isUserIntendente(currentUser))) {
      setActiveTab(getFirstAllowedTab(currentUser));
      return;
    }
    setActiveTab(tab);
    if (
      tab === 'owners' ||
      tab === 'blocks' ||
      tab === 'reservations' ||
      tab === 'settings' ||
      tab === 'd1' ||
      tab === 'logo'
    ) {
      setAdminSection(tab as AdminSectionType);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F1E9] text-[#343D39] font-sans">
      <AppSidebar
        currentUser={currentUser}
        activeTab={activeTab}
        logoUrl={settings.logoUrl}
        adminViewMode={adminViewMode}
        onToggleAdminViewMode={handleToggleAdminViewMode}
        onSelectTab={handleNavigation}
        onOpenNewBooking={handleOpenNewBooking}
      />
      <div className="min-h-screen flex flex-col lg:pl-[276px]">
      {/* Top Header Contract */}
      <TopBar
        currentUser={currentUser}
        activeTab={activeTab}
        logoUrl={settings.logoUrl}
        adminViewMode={adminViewMode}
        onToggleAdminViewMode={handleToggleAdminViewMode}
        onSelectTab={handleNavigation}
        onLogout={handleLogout}
        onOpenNewBooking={handleOpenNewBooking}
        notifications={userNotifications}
        onOpenNotifications={() => setIsNotificationDrawerOpen(true)}
      />

      {/* Main Viewport Container (1440px target, zero collapse) */}
      <main data-app-workspace className="app-workspace flex-1 max-w-[1540px] w-full mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-8 bg-[radial-gradient(circle_at_85%_0%,rgba(49,93,91,0.07),transparent_31%),linear-gradient(180deg,#F8FAF9_0%,#F4F1E9_100%)]">
        {/* Banner indicating Copropietario Mode for Intendente when toggled */}
        {isIntendente && adminViewMode === 'owner' && (
          <div className="mb-6 p-3 bg-teal-50 border border-teal-200 text-teal-950 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-center gap-2">
              <span className="p-1 bg-teal-700 text-white font-bold text-[10px] uppercase tracking-wider">
                👤 VISTA COPROPIETARIO (INTENDENTE)
              </span>
              <span>
                Estás visualizando el sistema como socio copropietario: <strong>{currentUser.name}</strong> ({currentUser.partName}).
              </span>
            </div>
            <button
              onClick={() => handleToggleAdminViewMode('admin')}
              className="px-3 py-1.5 bg-teal-800 hover:bg-teal-900 text-white font-bold text-[11px] uppercase tracking-wider shrink-0 cursor-pointer shadow-2xs"
            >
              Volver a Consola 100% ⚙️
            </button>
          </div>
        )}

        {/* ========================================================= */}
        {/* UNIFIED ROLE-ACCURATE TAB ROUTING                        */}
        {/* Intendente: 100% Consola, Ajustes, Bloqueos y Finanzas   */}
        {/* Administrador: Finanzas (Gastos, Cobranzas, Caja) + Socio */}
        {/* Fiduciante / Copropietario: Societario, Estadías, Info   */}
        {/* ========================================================= */}

        {/* 1. DASHBOARD VIEW */}
        {activeTab === 'dashboard' && canViewModule(currentUser, 'dashboard') && (
          isMasterIntendente ? (
            <div className="space-y-6">
              {/* Admin Welcome Hero */}
              <div className="bg-[#18332F] border border-[#18332F] rounded-2xl p-6 sm:p-8 shadow-[0_18px_44px_-22px_rgba(24,51,47,0.62)]">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-white/15">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#C8D0CA]">
                      <span>Fideicomiso El Desayuno</span>
                      <span>·</span>
                      <span>Temporada 2026</span>
                      <span>·</span>
                      <span className="font-semibold text-[#B9A487]">Intendencia General (100% Acceso)</span>
                    </div>
                    <h1
                      className="text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-white mt-1.5"
                      style={{ fontFamily: "'HK Grotesk', 'Avenir Next', Arial, sans-serif" }}
                    >
                      Consola General de Intendencia
                    </h1>
                    <p className="text-sm text-[#E0E7E1] mt-1 max-w-2xl leading-relaxed">
                      Control integral del 100% del sistema: ocupación de la estancia, auditoría de reservas, bloqueo de fechas por mantenimiento, inventario, reportes de daños, finanzas y configuración de base de datos.
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      onClick={() => {
                        setActiveTab('blocks');
                        setAdminSection('blocks');
                      }}
                      className="px-4 py-2.5 bg-[#B9A487] hover:bg-[#C9B69B] text-[#18332F] text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-1.5 shadow-sm"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Bloquear Fechas</span>
                    </button>
                    <button
                      onClick={() => setActiveTab('calendar')}
                      className="px-4 py-2.5 bg-transparent hover:bg-white/10 text-white border border-white/35 text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-1.5"
                    >
                      <span>Ver Calendario</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Administrative KPI grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 pt-6">
                  <div className="border-l-2 border-[#B9A487] pl-3">
                    <span className="text-[10px] uppercase tracking-wider font-semibold text-[#C8D0CA] block">
                      Copropietarios
                    </span>
                    <div className="text-2xl font-bold font-mono tabular-nums text-white mt-1">
                      {users.filter((u) => u.active !== false).length}
                    </div>
                    <p className="text-[10px] text-[#C8D0CA] mt-0.5">Padrón activo</p>
                  </div>

                  <div className="border-l-2 border-[#89988D] pl-3">
                    <span className="text-[10px] uppercase tracking-wider font-semibold text-[#C8D0CA] block">
                      Estadías
                    </span>
                    <div className="text-2xl font-bold font-mono tabular-nums text-white mt-1">
                      {activeBookingsCount}
                    </div>
                    <p className="text-[10px] text-[#C8D0CA] mt-0.5">En agenda 2026</p>
                  </div>

                  <div className="border-l-2 border-[#B9A487] pl-3">
                    <span className="text-[10px] uppercase tracking-wider font-semibold text-[#C8D0CA] block">
                      Noches Ocupadas
                    </span>
                    <div className="text-2xl font-bold font-mono tabular-nums text-white mt-1">
                      {totalDaysReserved}
                    </div>
                    <p className="text-[10px] text-[#C8D0CA] mt-0.5">
                      Noches totales 2026
                    </p>
                  </div>

                  <div className="border-l-2 border-[#657B7B] pl-3">
                    <span className="text-[10px] uppercase tracking-wider font-semibold text-[#C8D0CA] block">
                      Bloqueos
                    </span>
                    <div className="text-2xl font-bold font-mono tabular-nums text-white mt-1">
                      {blocks.length}
                    </div>
                    <p className="text-[10px] text-[#C8D0CA] mt-0.5">Mantenimiento</p>
                  </div>

                  <div className="border-l-2 border-[#89988D] pl-3">
                    <span className="text-[10px] uppercase tracking-wider font-semibold text-[#C8D0CA] block">
                      Stock de la Casa
                    </span>
                    <div className="text-2xl font-bold font-mono tabular-nums text-white mt-1">
                      {inventory.length}
                    </div>
                    <p className="text-[10px] text-[#C8D0CA] mt-0.5">Ítems inventariados</p>
                  </div>

                  <div className="border-l-2 border-[#B9A487] pl-3">
                    <span className="text-[10px] uppercase tracking-wider font-semibold text-[#C8D0CA] block">
                      Novedades / Daños
                    </span>
                    <div className="text-2xl font-bold font-mono tabular-nums text-white mt-1">
                      {incidents.filter((i) => i.status !== 'resuelto' && i.status !== 'desestimado').length}
                    </div>
                    <p className="text-[10px] text-[#C8D0CA] mt-0.5">Pendientes</p>
                  </div>
                </div>
              </div>

              {/* Quick Shortcuts to Master Modules */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                <div
                  onClick={() => {
                    setActiveTab('reservations');
                    setAdminSection('reservations');
                  }}
                  className="p-6 bg-white border border-[#E3DFC8] hover:border-[#1B3B2B] shadow-xs cursor-pointer transition-all group"
                >
                  <div className="flex items-center justify-between pb-3 border-b border-[#EFEAE0]">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#163323] flex items-center gap-2">
                      <FileSpreadsheet className="w-4 h-4 text-emerald-800" />
                      Planilla de Reservas
                    </span>
                    <ArrowUpRight className="w-4 h-4 text-[#8C7A53] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                  </div>
                  <p className="text-xs text-[#526657] mt-3 leading-relaxed">
                    Audite y filtre todas las reservas del año de cada socio. Permite exportar en CSV e imprimir el reporte oficial con membrete.
                  </p>
                  <span className="text-[11px] font-semibold text-[#1B3B2B] mt-4 block group-hover:underline">
                    Abrir listado exportable →
                  </span>
                </div>

                <div
                  onClick={() => setActiveTab('inventory')}
                  className="p-6 bg-white border border-[#E3DFC8] hover:border-[#1B3B2B] shadow-xs cursor-pointer transition-all group"
                >
                  <div className="flex items-center justify-between pb-3 border-b border-[#EFEAE0]">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#163323] flex items-center gap-2">
                      <Boxes className="w-4 h-4 text-blue-800" />
                      Stock General
                    </span>
                    <ArrowUpRight className="w-4 h-4 text-[#8C7A53] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                  </div>
                  <p className="text-xs text-[#526657] mt-3 leading-relaxed">
                    Consulte y audite todas las existencias: bienes, insumos, herramientas, repuestos y artículos de cualquier rubro.
                  </p>
                  <span className="text-[11px] font-semibold text-[#1B3B2B] mt-4 block group-hover:underline">
                    Ver stock ({inventory.length} ítems) →
                  </span>
                </div>

                <div
                  onClick={() => setActiveTab('incidents')}
                  className="p-6 bg-white border border-[#E3DFC8] hover:border-[#1B3B2B] shadow-xs cursor-pointer transition-all group"
                >
                  <div className="flex items-center justify-between pb-3 border-b border-[#EFEAE0]">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#163323] flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-red-700" />
                      Novedades & Daños Reportados
                    </span>
                    <ArrowUpRight className="w-4 h-4 text-[#8C7A53] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                  </div>
                  <p className="text-xs text-[#526657] mt-3 leading-relaxed">
                    Avisos y reclamos cargados por los copropietarios con fotografías de roturas o faltantes, con asignación directa al casero Don Raúl.
                  </p>
                  <span className="text-[11px] font-semibold text-[#1B3B2B] mt-4 block group-hover:underline">
                    Revisar novedades ({incidents.filter((i) => i.status !== 'resuelto').length} activas) →
                  </span>
                </div>

                <div
                  onClick={() => setActiveTab('settings')}
                  className="p-6 bg-white border border-[#E3DFC8] hover:border-[#1B3B2B] shadow-xs cursor-pointer transition-all group"
                >
                  <div className="flex items-center justify-between pb-3 border-b border-[#EFEAE0]">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#163323] flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#1B3B2B]" />
                      Configuración Integral (100%)
                    </span>
                    <ArrowUpRight className="w-4 h-4 text-[#8C7A53] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                  </div>
                  <p className="text-xs text-[#526657] mt-3 leading-relaxed">
                    Parametrice socios, cabezas, cupos, reglas, teléfonos de guardia, Wi-Fi, logo, y base de datos en un único panel centralizado.
                  </p>
                  <span className="text-[11px] font-semibold text-[#1B3B2B] mt-4 block group-hover:underline">
                    Abrir configuración general →
                  </span>
                </div>

                <div
                  onClick={() => setActiveTab('cobranzas')}
                  className="p-6 bg-white border border-[#E3DFC8] hover:border-[#1B3B2B] shadow-xs cursor-pointer transition-all group"
                >
                  <div className="flex items-center justify-between pb-3 border-b border-[#EFEAE0]">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#163323] flex items-center gap-2">
                      <DollarSign className="w-4 h-4 text-emerald-800" />
                      Cobranzas & Expensas
                    </span>
                    <ArrowUpRight className="w-4 h-4 text-[#8C7A53] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                  </div>
                  <p className="text-xs text-[#526657] mt-3 leading-relaxed">
                    Emita cuotas de expensas, audite pagos recibidos de copropietarios y parametrice vencimientos y cuentas bancarias.
                  </p>
                  <span className="text-[11px] font-semibold text-[#1B3B2B] mt-4 block group-hover:underline">
                    Abrir panel de cobranzas →
                  </span>
                </div>

                <div
                  onClick={() => setActiveTab('gastos')}
                  className="p-6 bg-white border border-[#E3DFC8] hover:border-[#1B3B2B] shadow-xs cursor-pointer transition-all group"
                >
                  <div className="flex items-center justify-between pb-3 border-b border-[#EFEAE0]">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#163323] flex items-center gap-2">
                      <Receipt className="w-4 h-4 text-[#BFA270]" />
                      Gastos & Costos Operativos
                    </span>
                    <ArrowUpRight className="w-4 h-4 text-[#8C7A53] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                  </div>
                  <p className="text-xs text-[#526657] mt-3 leading-relaxed">
                    Registro auditado de servicios, sueldos, parquización e impuestos, con traslado de sumas del mes a liquidación de expensas.
                  </p>
                  <span className="text-[11px] font-semibold text-[#1B3B2B] mt-4 block group-hover:underline">
                    Abrir gestor de gastos →
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <OwnerQuotaSummary
              currentUser={currentUser}
              bookings={bookings}
              blocks={blocks}
              settings={settings}
              onOpenNewBooking={handleOpenNewBooking}
              onGoToCalendar={() => setActiveTab('calendar')}
              onGoToMyBookings={() => setActiveTab('my-bookings')}
              onGoToCobranzas={() => setActiveTab('cobranzas')}
              onGoToGastos={() => setActiveTab('gastos')}
              onGoToCashflow={() => setActiveTab('cashflow')}
            />
          )
        )}

        {/* 2. CALENDAR VIEW (ACCESSIBLE TO ALL) */}
        {activeTab === 'calendar' && canViewModule(currentUser, 'calendar') && (
          <CalendarView
            bookings={bookings}
            blocks={blocks}
            users={users}
            currentUser={currentUser}
            onSelectDateRange={handleCalendarSelectRange}
            onOpenBookingModal={handleOpenNewBooking}
            onDeleteBlock={async (block) => {
              if (!isUserIntendente(currentUser)) return;
              if (!window.confirm(`¿Eliminar el bloqueo de mantenimiento del ${block.startDate} al ${block.endDate}?`)) return;
              const deleted = await storageService.deleteBlock(block.id);
              if (!deleted) {
                alert('La base de datos no confirmó la eliminación del bloqueo.');
                return;
              }
              refreshData();
            }}
          />
        )}

        {/* 3. MY BOOKINGS VIEW (PERSONAL STAYS) */}
        {activeTab === 'my-bookings' && canViewModule(currentUser, 'my-bookings') && (
          <MyBookingsView
            currentUser={currentUser}
            bookings={bookings}
            settings={settings}
            onOpenNewBooking={handleOpenNewBooking}
          />
        )}

        {/* 4. GASTOS & FACTURAS (ADMINISTRADOR & INTENDENTE WRITE; OTHERS READ/AUDIT) */}
        {activeTab === 'gastos' && canViewModule(currentUser, 'gastos') && (
          <ExpensesView
            currentUser={currentUser}
            settings={settings}
            isAdmin={canWriteModule(currentUser, 'gastos') && adminViewMode !== 'owner'}
            onNavigateToCobranzas={() => setActiveTab('cobranzas')}
          />
        )}

        {/* 5. INGRESOS (ADMINISTRADOR & INTENDENTE: un único libro enlazado a Caja) */}
        {activeTab === 'ingresos' && canViewModule(currentUser, 'ingresos') && adminViewMode !== 'owner' && (
          <IncomeView
            currentUser={currentUser}
            settings={settings}
            isAdmin={canWriteModule(currentUser, 'ingresos')}
          />
        )}

        {activeTab === 'fuel' && canViewModule(currentUser, 'fuel') && adminViewMode !== 'owner' && (
          <FuelAccountView currentUser={currentUser} settings={settings} users={users} />
        )}

        {activeTab === 'forestry' && canViewModule(currentUser, 'forestry') && adminViewMode !== 'owner' && (
          <ForestryDispatchView currentUser={currentUser} canManage={canWriteModule(currentUser, 'forestry')} />
        )}

        {/* 6. COBRANZAS & EXPENSAS (ADMINISTRADOR & INTENDENTE WRITE; OTHERS READ/PAY) */}
        {activeTab === 'cobranzas' && canViewModule(currentUser, 'cobranzas') && (
          <CobranzasView
            currentUser={currentUser}
            users={users}
            settings={settings}
            isAdmin={canWriteModule(currentUser, 'cobranzas') && adminViewMode !== 'owner'}
          />
        )}

        {/* 7. CAJA & CUENTAS (ADMINISTRADOR & INTENDENTE WRITE; OTHERS AUDIT) */}
        {activeTab === 'cashflow' && canViewModule(currentUser, 'cashflow') && (
          <CashFlowView
            currentUser={currentUser}
            settings={settings}
            isAdmin={canWriteModule(currentUser, 'cashflow') && adminViewMode !== 'owner'}
            canViewGeneral={canViewGeneralFinancialAccount(currentUser) && adminViewMode !== 'owner'}
            onNavigateToCobranzas={() => setActiveTab('cobranzas')}
          />
        )}

        {/* 7. INVENTARIO & STOCK */}
        {activeTab === 'inventory' && canViewModule(currentUser, 'inventory') && (
          <InventoryStockView currentUser={currentUser} settings={settings} />
        )}

        {/* 8. NOVEDADES & DAÑOS */}
        {activeTab === 'incidents' && canViewModule(currentUser, 'incidents') && (
          <IncidentReportsView
            currentUser={currentUser}
            bookings={bookings}
            settings={settings}
          />
        )}

        {/* 9. ACTAS NOTARIALES & FIDEICOMISO */}
        {activeTab === 'actas' && (
          <ActasView
            currentUser={currentUser}
            settings={settings}
            onGoBack={() => setActiveTab('dashboard')}
          />
        )}

        {/* 10. REGLAMENTO & GUÍA */}
        {activeTab === 'guide' && <HouseGuideView settings={settings} />}

        {/* 11. UNIFIED SETTINGS (EXCLUSIVELY FOR INTENDENTE: 100% ACCESS) */}
        {(activeTab === 'settings' ||
          activeTab === 'owners' ||
          activeTab === 'logo' ||
          activeTab === 'identity' ||
          activeTab === 'd1' ||
          activeTab === 'database' ||
          activeTab === 'rules' ||
          activeTab === 'contacts' ||
          activeTab === 'property' ||
          activeTab === 'engine' ||
          activeTab === 'documents') && (
          isIntendente ? (
            <UnifiedSettingsPanel
              currentUser={currentUser}
              users={users}
              bookings={bookings}
              blocks={blocks}
              settings={settings}
              initialTab={
                activeTab === 'owners'
                  ? 'owners'
                  : activeTab === 'logo' || activeTab === 'identity'
                  ? 'identity'
                  : activeTab === 'd1' || activeTab === 'database'
                  ? 'database'
                  : activeTab === 'rules'
                  ? 'rules'
                  : activeTab === 'contacts'
                  ? 'contacts'
                  : activeTab === 'property'
                  ? 'property'
                  : activeTab === 'documents'
                  ? 'documents'
                  : activeTab === 'engine'
                  ? 'engine'
                  : 'owners'
              }
            />
          ) : (
            <div className="bg-white border border-[#DDD5BF] p-8 text-center space-y-4 max-w-xl mx-auto my-12 shadow-sm">
              <div className="w-12 h-12 bg-amber-100 text-amber-800 rounded-full flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <h2 className="text-lg font-bold text-[#163323]" style={{ fontFamily: "'Cinzel', serif" }}>
                Acceso Exclusivo de Intendencia
              </h2>
              <p className="text-xs text-[#526657] leading-relaxed">
                La configuración integral de la plataforma, padrón general de socios y parámetros de base de datos están reservados exclusivamente para el <strong>Intendente</strong> (único rol con acceso al 100% del sistema).
              </p>
              {isFinancialAdmin && (
                <p className="text-xs text-blue-900 bg-blue-50 p-3 border border-blue-200">
                  Como <strong>Administrador</strong>, contás con facultades plenas en <strong>Gastos</strong>, <strong>Cobranzas</strong>, y <strong>Caja & Cuentas</strong>, además de las funciones de un copropietario.
                </p>
              )}
              <button
                type="button"
                onClick={() => setActiveTab('dashboard')}
                className="px-4 py-2 bg-[#1B3B2B] hover:bg-[#132A1F] text-white text-xs font-semibold uppercase tracking-wider cursor-pointer"
              >
                Volver al Inicio
              </button>
            </div>
          )
        )}

        {/* 12. OPERATIONAL AUDIT (RESERVAS GLOBALES & BLOQUEOS: EXCLUSIVELY FOR INTENDENTE) */}
        {(activeTab === 'reservations' || activeTab === 'blocks') && (
          isIntendente ? (
            <AdminPanel
              currentUser={currentUser}
              users={users}
              bookings={bookings}
              blocks={blocks}
              settings={settings}
              activeSection={adminSection}
              onOpenNewBooking={handleOpenNewBooking}
              onNavigateSection={(sec) => {
                setAdminSection(sec);
                setActiveTab(sec);
              }}
            />
          ) : (
            <div className="bg-white border border-[#DDD5BF] p-8 text-center space-y-4 max-w-xl mx-auto my-12 shadow-sm">
              <div className="w-12 h-12 bg-amber-100 text-amber-800 rounded-full flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <h2 className="text-lg font-bold text-[#163323]" style={{ fontFamily: "'Cinzel', serif" }}>
                Acceso Exclusivo de Intendencia
              </h2>
              <p className="text-xs text-[#526657] leading-relaxed">
                La planilla general de reservas y el bloqueo de fechas por mantenimiento están reservados exclusivamente para el <strong>Intendente</strong>.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('calendar')}
                className="px-4 py-2 bg-[#1B3B2B] hover:bg-[#132A1F] text-white text-xs font-semibold uppercase tracking-wider cursor-pointer"
              >
                Ir al Calendario
              </button>
            </div>
          )
        )}
      </main>

      {/* Footer */}
      <footer className="w-full bg-[#FCFCF8] border-t border-[#DCE3DD] py-4 text-center text-xs text-[#657B7B]">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-bold tracking-[0.05em] text-[#18332F]">EL DESAYUNO FIDEICOMISO</span>
            <span>·</span>
            <span>Cuatro Partes, Un Mismo Objetivo</span>
          </div>
          <div className="flex items-center gap-2.5">
            <span>Sistema Privado de Gestión de Estadías y Reserva de Turnos © {new Date().getFullYear()}</span>
            <span>·</span>
            <span
              className="font-mono font-bold text-[#163323] bg-[#EFE9DB] px-1.5 py-0.5 rounded text-[11px] border border-[#D5CDBC]"
              title={`Versión de producción: ${APP_VERSION}`}
            >
              {APP_VERSION}
            </span>
          </div>
        </div>
      </footer>

      {/* Booking Modal */}
      <BookingModal
        isOpen={isBookingModalOpen}
        onClose={() => setIsBookingModalOpen(false)}
        currentUser={currentUser}
        users={users}
        bookings={bookings}
        blocks={blocks}
        initialStartDate={initialBookingDates.start}
        initialEndDate={initialBookingDates.end}
        onBookingSuccess={() => {
          refreshData();
        }}
      />

      {/* Notifications Drawer */}
      <NotificationCenterDrawer
        isOpen={isNotificationDrawerOpen}
        onClose={() => setIsNotificationDrawerOpen(false)}
        notifications={userNotifications}
        onMarkAllRead={() => {
          void storageService.markNotificationsAsReadForUser(
            userNotifications.map((notification) => notification.id),
            currentUser.id
          );
        }}
        onDeleteNotification={(notificationId) => {
          if (!userNotifications.some((notification) => notification.id === notificationId)) return;
          void storageService.dismissNotificationForUser(notificationId, currentUser.id).then((dismissed) => {
            if (!dismissed) alert('La base de datos no confirmó la eliminación de la notificación.');
          });
        }}
        currentUser={currentUser}
      />

      {/* Toast Notification Provider */}
      <PushNotificationToast currentUser={currentUser} />
      </div>
    </div>
  );
}
