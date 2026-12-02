export type UserRole = 'owner' | 'admin' | 'fiduciante' | 'intendente' | 'staff';

/** Módulos administrables desde la Central de Permisos. */
export type AppModuleId =
  | 'dashboard' | 'calendar' | 'my-bookings' | 'reservations' | 'gastos'
  | 'ingresos' | 'cobranzas' | 'cashflow' | 'fuel' | 'forestry'
  | 'inventory' | 'incidents' | 'actas' | 'guide' | 'settings';

export type ModuleAccessLevel = 'none' | 'view' | 'write';
export type ModuleAccessMap = Partial<Record<AppModuleId, ModuleAccessLevel>>;

export interface User {
  id: string;
  name: string;
  username?: string; // e.g. "efrain.rodriguez"
  email: string;
  role: UserRole;
  isFiduciante?: boolean;
  isCabezaDeEquipo?: boolean;
  partName: string; // e.g. "Cabeza 1 - Parte I (25%)"
  cabezaNumber?: number; // 1, 2, 3, 4
  sharePercentage?: number; // % de participación / aporte / acciones en gastos y expensas (ej: 6.25, 12.5, 25)
  annualQuotaDays: number;
  usedDays: number;
  pendingDays: number;
  color: string; // Hex color for calendar
  avatarInitials: string;
  phone: string;
  password?: string; // 6-character alphanumeric password
  /** Excepciones individuales a los permisos que entrega el rol institucional. */
  moduleAccess?: ModuleAccessMap;
  autoDebitEnabled?: boolean; // Débito automático de cuotas y expensas
  active: boolean;
  createdAt: string;
}

export const isUserAdmin = (user?: User | null): boolean => user?.role === 'admin';
// Intendente is the ONLY role with 100% access across the entire system
export const isUserIntendente = (user?: User | null): boolean => user?.role === 'intendente';
export const hasTotalSystemAccess = (user?: User | null): boolean =>
  Boolean(isUserIntendente(user));

export const isUserFiduciante = (user?: User | null): boolean =>
  user?.role === 'fiduciante' || Boolean(user?.isFiduciante);
export const isUserCabezaDeEquipo = (user?: User | null): boolean =>
  Boolean(user?.isCabezaDeEquipo);

// Full operational rights (inventory management, incident resolution, maintenance blocks)
export const hasFullOperationalAccess = (user?: User | null): boolean =>
  Boolean(isUserIntendente(user) || canWriteModule(user, 'reservations') || canWriteModule(user, 'inventory') || canWriteModule(user, 'forestry'));

// Financial power: exclusively for Gastos, Cobranzas, Caja & Cuentas (Admin & Intendente)
export const hasFinancialAccess = (user?: User | null): boolean =>
  Boolean(isUserAdmin(user) || isUserIntendente(user) || ['gastos', 'ingresos', 'cobranzas', 'cashflow', 'fuel'].some((module) => canWriteModule(user, module as AppModuleId)));

// General account visibility: only Admin, Intendente, and Fiduciario / Fiduciante
export const canViewGeneralFinancialAccount = (user?: User | null): boolean =>
  Boolean(isUserAdmin(user) || isUserIntendente(user) || isUserFiduciante(user) || canViewModule(user, 'cashflow'));

// Upload expenses allowed for Cabezas de Equipo, Admin & Intendente
export const canUploadExpenses = (user?: User | null): boolean =>
  Boolean(isUserAdmin(user) || isUserIntendente(user) || isUserCabezaDeEquipo(user) || canWriteModule(user, 'gastos'));

export const hasPrivilegedAccess = (user?: User | null): boolean =>
  Boolean(isUserAdmin(user) || isUserIntendente(user) || isUserFiduciante(user) || isUserCabezaDeEquipo(user) || canViewModule(user, 'actas'));

const ownerModuleAccess: Record<AppModuleId, ModuleAccessLevel> = {
  dashboard: 'view', calendar: 'view', 'my-bookings': 'write', reservations: 'none',
  gastos: 'view', ingresos: 'none', cobranzas: 'view', cashflow: 'view', fuel: 'none',
  forestry: 'none', inventory: 'view', incidents: 'write', actas: 'none', guide: 'view', settings: 'none',
};

const financialAdminModuleAccess: Record<AppModuleId, ModuleAccessLevel> = {
  ...ownerModuleAccess,
  gastos: 'write', ingresos: 'write', cobranzas: 'write', cashflow: 'write', fuel: 'write',
  forestry: 'write', inventory: 'write', incidents: 'write', actas: 'view',
};

const intendantModuleAccess: Record<AppModuleId, ModuleAccessLevel> = Object.keys(ownerModuleAccess).reduce(
  (access, module) => ({ ...access, [module]: 'write' }),
  {} as Record<AppModuleId, ModuleAccessLevel>
);

/** El rol establece la base; la central guarda únicamente excepciones por persona. */
export const getDefaultModuleAccess = (user?: User | null, module?: AppModuleId): ModuleAccessLevel => {
  if (!user || !module || user.active === false) return 'none';
  if (isUserIntendente(user)) return intendantModuleAccess[module];
  // El personal administrativo parte sin accesos; cada módulo se habilita desde
  // el alta o la Central de Permisos.
  if (user.role === 'staff') return 'none';
  if (isUserAdmin(user)) return financialAdminModuleAccess[module];
  if (isUserFiduciante(user)) return ({ ...ownerModuleAccess, actas: 'view', gastos: 'view' } as Record<AppModuleId, ModuleAccessLevel>)[module];
  if (isUserCabezaDeEquipo(user)) return ({ ...ownerModuleAccess, gastos: 'write', actas: 'view' } as Record<AppModuleId, ModuleAccessLevel>)[module];
  return ownerModuleAccess[module];
};

export const getModuleAccess = (user?: User | null, module?: AppModuleId): ModuleAccessLevel => {
  if (!user || !module || user.active === false) return 'none';
  if (isUserIntendente(user)) return 'write';
  const hasCustomAdminPermissions = isUserAdmin(user) && Object.values(user.moduleAccess || {}).some(
    (level) => level === 'none' || level === 'view' || level === 'write'
  );
  // Once permissions are customized for an administrator, treat the list as
  // an allowlist. Unlisted modules stay closed instead of inheriting the wide
  // administrator defaults.
  if (hasCustomAdminPermissions) return user.moduleAccess?.[module] ?? 'none';
  return user.moduleAccess?.[module] ?? getDefaultModuleAccess(user, module);
};

export const canViewModule = (user: User | null | undefined, module: AppModuleId): boolean =>
  getModuleAccess(user, module) !== 'none';

export const canWriteModule = (user: User | null | undefined, module: AppModuleId): boolean =>
  getModuleAccess(user, module) === 'write';


export type BookingStatus = 'confirmed' | 'pending' | 'cancelled' | 'completed';

export interface Booking {
  id: string;
  userId: string;
  userName: string;
  userColor: string;
  partName: string;
  checkInDate: string; // YYYY-MM-DD
  checkOutDate: string; // YYYY-MM-DD
  totalDays: number;
  status: BookingStatus;
  guestsCount: number;
  arrivalTime: string;
  notes?: string;
  cleaningBufferApplied: boolean;
  cleaningBufferEndDate?: string; // Next day YYYY-MM-DD
  createdAt: string;
  cancellationReason?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  approvedAt?: string;
  approvedBy?: string;
}

export type BlockReason = 'maintenance' | 'repairs' | 'deep_cleaning' | 'seasonal_prep' | 'extraordinary';

export interface DateBlock {
  id: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  totalDays: number;
  reason: BlockReason;
  title: string;
  notes?: string;
  createdBy: string;
  createdAt: string;
}

export interface HouseRule {
  id: string;
  category: 'horarios' | 'capacidad' | 'mascotas' | 'quincho' | 'pileta' | 'convivencia';
  title: string;
  description: string;
  iconName: string;
}

export interface UsefulContact {
  id: string;
  category: 'emergencia' | 'seguridad' | 'personal' | 'servicios';
  name: string;
  role: string; // Incluye proveedores registrados desde Gastos.
  phone: string;
  availableHours: string;
  notes?: string;
  isEmergency?: boolean;
}

export interface DocumentItem {
  id: string;
  title: string;
  category: 'contrato' | 'acta' | 'reglamento' | 'mantenimiento' | 'manual';
  version: string;
  date: string;
  fileSize: string;
  description: string;
  downloadUrl?: string;
  /** Archivo centralizado en R2: foto, PDF o documento Word. */
  attachmentUrl?: string;
  attachmentName?: string;
  attachmentMimeType?: string;
  photoUrl?: string;
}

export type InventoryCategory =
  | 'living_galeria'
  | 'cocina_vajilla'
  | 'suites_dormitorios'
  | 'quincho_asador'
  | 'piscina_parque'
  | 'blanqueria_ropa'
  | 'equipamiento_tecnico'
  /** Rubros libres del Stock General, sin necesidad de cambiar la base de datos. */
  | (string & {});

export type InventoryCondition = 'excelente' | 'bueno' | 'regular' | 'requiere_reparacion' | 'faltante';

export interface InventoryItem {
  id: string;
  name: string;
  category: InventoryCategory;
  /** Campo histórico; ya no se solicita ni se exhibe en Inventario. */
  locationRoom?: string;
  quantity: number;
  unit: string; // "unidades", "juegos", "piezas", "bolsas"
  /** Precio de una unidad, en ARS. */
  unitPrice: number;
  condition: InventoryCondition;
  notes?: string;
  imageUrl?: string;
  lastCheckedDate: string;
}

export type IncidentUrgency = 'baja' | 'media' | 'alta' | 'urgente';
export type IncidentStatus = 'pendiente' | 'en_revision' | 'en_reparacion' | 'resuelto' | 'desestimado';

export interface IncidentReport {
  id: string;
  bookingId?: string;
  reporterUserId: string;
  reporterName: string;
  reporterPartName: string;
  title: string;
  description: string;
  location: string;
  category: 'rotura' | 'faltante' | 'desperfecto_tecnico' | 'limpieza' | 'mantenimiento' | 'otro';
  urgency: IncidentUrgency;
  status: IncidentStatus;
  photoUrl?: string;
  createdAt: string;
  adminResponse?: string;
  resolvedAt?: string;
  resolvedBy?: string;
}

export interface NotificationPush {
  id: string;
  title: string;
  body: string;
  timestamp: string;
  read: boolean;
  readByUserIds?: string[];
  dismissedByUserIds?: string[];
  type:
    | 'booking_created'
    | 'booking_approved'
    | 'booking_rejected'
    | 'booking_cancelled'
    | 'block_added'
    | 'quota_updated'
    | 'incident_reported'
    | 'incident_resolved'
    | 'account_movement'
    | 'system';
  targetUserId?: string | null; // null/undefined means all users. If set, ONLY that user or admin sees it
  bookingUserId?: string | null; // The applicant user whose dates were approved or rejected
  bookingUserName?: string | null;
  bookingPartName?: string | null;
  checkInDate?: string | null;
  checkOutDate?: string | null;
  totalDays?: number | null;
  bookingId?: string | null;
  incidentId?: string | null;
}

export interface CustomCategory {
  id: string;
  name: string;
  description?: string;
}

export interface TrustSettings {
  houseName: string;
  slogan?: string;
  location: string;
  googleMapsUrl?: string;
  wifiSsid: string;
  wifiPassword: string;
  secondaryWifiSsid?: string;
  secondaryWifiPassword?: string;
  checkInTime: string; // "14:00"
  checkOutTime: string; // "11:00"
  autoCleaningBufferHours: number; // 24
  cancellationMinDays: number; // 7
  maxGuestsLimit: number; // 12
  maxConsecutiveDays?: number; // 14
  maxActiveBookingsPerOwner?: number; // 3
  emergencyAddress: string;
  caretakerName?: string;
  caretakerPhone?: string;
  allowPets?: boolean;
  quietHoursStart?: string;
  quietHoursEnd?: string;
  logoUrl?: string;
  cbu?: string;
  aliasBancario?: string;
  cuitFideicomiso?: string;
  bancoNombre?: string;
  titularCuenta?: string;
  wifiCoverageNotes?: string;
  updatedAt?: string;
  expenseCategories?: CustomCategory[];
  cashFlowCategories?: CustomCategory[];
  feeCategories?: CustomCategory[];
  inventoryCategories?: CustomCategory[];
  fuelAccount?: FuelAccount;
}

export interface FuelTicket {
  id: string;
  date: string;
  ticketNumber: string;
  fuelType: string;
  liters: number;
  amount: number;
  expenseId?: string;
  receiptUrl?: string;
  observation?: string;
  createdBy: string;
  createdAt: string;
}

export interface FuelVoucher {
  id: string;
  number: string;
  issuedAt: string;
  stationName: string;
  assignedTo: string;
  vehicle: string;
  purpose: string;
  authorizedAmount: number;
  authorizedLiters: number;
  fuelType?: string;
  status: 'issued' | 'partial' | 'settled' | 'cancelled';
  createdBy: string;
  createdAt: string;
  tickets: FuelTicket[];
}

export interface FuelAccount {
  stationName: string;
  accountNumber: string;
  knownVehicles?: string[];
  vouchers: FuelVoucher[];
  /** Tickets importados directamente de un resumen de cuenta, sin vale emitido. */
  accountEntries?: FuelTicket[];
}

// -------------------------------------------------------------
// COBRANZAS, EXPENSAS Y DISTRIBUCIÓN DE GASTOS
// -------------------------------------------------------------
export type DistributionMode = 'share_percentage' | 'equal_cabezas' | 'equal_owners' | 'percentage' | 'custom_amount';

export type RecurrenceType = 'monthly' | 'days_45' | 'days_60' | 'custom_days' | 'one_time';

export type PaymentStatus = 'pending' | 'paid' | 'partial' | 'overdue';

export interface OwnerFeeAllocation {
  userId: string;
  userName: string;
  partName: string; // e.g. "Cabeza 1"
  cabezaNumber?: number;
  percentage: number; // % assigned
  assignedAmount: number; // $ assigned
  paidAmount: number; // $ paid so far
  status: PaymentStatus;
  paidAt?: string; // YYYY-MM-DD
  paymentMethod?: 'transfer' | 'cash' | 'check' | 'mercadopago' | 'auto_debit' | 'other';
  receiptUrl?: string; // Photo voucher in R2
  notes?: string;
  /** Datos del plan financiero, persistidos junto a la asignación en la base. */
  financingInterestPercentage?: number;
  baseInstallmentAmount?: number;
}

export interface FeeCollection {
  id: string;
  concept: string; // e.g. "Expensas Mantenimiento General & Servicios"
  category: 'expensas_ordinarias' | 'obras_extraordinarias' | 'servicios' | 'mantenimiento' | 'impuestos' | 'otro';
  totalAmount: number;
  currency: 'ARS' | 'USD';
  recurrence: RecurrenceType;
  customRecurrenceDays?: number;
  issueDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  distributionMode: DistributionMode;
  allocations: OwnerFeeAllocation[];
  status: 'active' | 'completed' | 'cancelled';
  createdBy: string;
  createdAt: string;
  notes?: string;
  installmentsCount?: number; // Total number of installments (e.g. 12)
  installmentNumber?: number; // Current installment (e.g. 1)
  transferredPercentage?: number; // e.g. 10 (%) or 100 (%)
  originalExpenseId?: string;
}

// -------------------------------------------------------------
// GESTOR DE GASTOS Y FACTURAS DEL FIDEICOMISO
// -------------------------------------------------------------
export type ExpenseCategory =
  | 'servicios' // Luz, agua, gas, wifi
  | 'personal_casero' // Sueldo casero, encarga de limpieza
  | 'mantenimiento' // Reparaciones, parque, pileta
  | 'impuestos' // Inmobiliario, tasas municipales
  | 'insumos' // Productos de limpieza, insumos quincho
  | 'otro';

/** Parte de un gasto que fue adelantada por un copropietario. */
export interface ExpensePayerShare {
  userId: string;
  userName: string;
  partName?: string;
  amount: number;
}

export interface ExpenseItem {
  id: string;
  concept: string; // e.g., "Factura Luz EPEC Octubre 2026"
  category: ExpenseCategory;
  amount: number;
  currency: 'ARS' | 'USD';
  periodMonth: string; // "2026-10"
  date: string; // YYYY-MM-DD
  provider?: string; // e.g., "EPEC", "Aguas Cordobesas", "Casero"
  invoiceNumber?: string; // e.g. "0001-0004812" or "N° 84920"
  status: 'paid' | 'pending';
  paidAt?: string;
  paymentMethod?: string;
  receiptUrl?: string; // Foto factura / comprobante
  notes?: string;
  transferredToFeeCollectionId?: string; // ID of fee collection created from this expense/month
  transferredPercentage?: number; // % transferred to fee collection
  transferredInstallments?: number; // Number of installments created
  /** Fecha en la que se anuló una cobranza asociada. Evita que un adelanto la regenere solo. */
  collectionCancelledAt?: string;
  createdBy: string;
  userId?: string; // User who paid/submitted the expense
  userName?: string;
  partName?: string;
  /** Permite que un mismo comprobante sea adelantado por más de un socio. */
  payerShares?: ExpensePayerShare[];
  approvalStatus?: 'pending' | 'approved' | 'rejected'; // Subject to admin approval
  approvedAt?: string;
  approvedBy?: string;
  rejectionReason?: string;
  /** `not_applicable` means the expense was paid directly from Caja/Banco. */
  reimbursementStatus?: 'not_applicable' | 'unpaid' | 'partial' | 'fully_repaid';
  reimbursedAmount?: number; // Amount returned so far
  createdAt: string;
}

// -------------------------------------------------------------
// CAJA, INGRESOS, EGRESOS Y CUENTA CORRIENTE DE COPROPIETARIOS
// -------------------------------------------------------------
export type CashFlowType = 'ingreso' | 'egreso';
export type CashFlowCategory =
  | 'aporte_socio'
  | 'adelanto_socio'
  | 'pago_expensas'
  | 'pago_proveedor'
  | 'reintegro_gasto'
  | 'fondo_reserva'
  | 'otro_ingreso'
  | 'otro_egreso'
  // Las categorías creadas por Administración se guardan como texto en la
  // misma columna de Caja, conservando los rótulos configurables.
  | (string & {});

export interface CashFlowTransaction {
  id: string;
  type: CashFlowType;
  category: CashFlowCategory;
  concept: string;
  amount: number;
  currency: 'ARS' | 'USD';
  date: string; // YYYY-MM-DD
  userId?: string; // Linked user account if applicable
  userName?: string;
  partName?: string;
  expenseId?: string; // Linked expense if reimbursement
  notes?: string;
  createdBy: string;
  createdAt: string;
}

export interface UserAccountBalance {
  userId: string;
  userName: string;
  partName: string;
  totalAdvanced: number; // Total spent out of pocket for the trust
  totalReimbursed: number; // Total refunded back to the user from cash flow
  balanceDue: number; // Remaining balance the trust owes the user
  pendingExpensesCount: number;
}


