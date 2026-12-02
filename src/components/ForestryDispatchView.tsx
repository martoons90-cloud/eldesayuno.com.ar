import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CalendarDays, Check, Clipboard, FileImage, FileText, LoaderCircle, Plus, Printer, Scale, Truck, Upload, X } from 'lucide-react';
import { User } from '../types';

interface ForestryDispatchViewProps {
  currentUser: User;
  canManage: boolean;
}

interface ForestryTrip {
  id: string;
  status: 'salida' | 'cerrado';
  departureDate: string;
  guideNumber: string;
  guideReferenceSeries: string;
  guideReferenceNumber: string;
  remitoNumber: string;
  invoiceNumber: string;
  driverName: string;
  driverDni: string;
  vehicleOwner: string;
  vehicleType: string;
  vehicleModel: string;
  plate: string;
  origin: string;
  locality: string;
  department: string;
  destination: string;
  consignee: string;
  domicile: string;
  forestClass: string;
  species: string;
  volumeM3: number;
  notes: string;
  guideImageUrl: string;
  remitoImageUrl: string;
  returnDate: string;
  weightTons: number | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

interface TripForm {
  departureDate: string;
  guideNumber: string;
  guideReferenceSeries: string;
  guideReferenceNumber: string;
  remitoNumber: string;
  invoiceNumber: string;
  driverName: string;
  driverDni: string;
  vehicleOwner: string;
  vehicleType: string;
  vehicleModel: string;
  plate: string;
  origin: string;
  locality: string;
  department: string;
  destination: string;
  consignee: string;
  domicile: string;
  forestClass: string;
  species: string;
  volumeM3: string;
  notes: string;
}

type PhotoKind = 'guide' | 'remito';
type CatalogKind = 'driver' | 'consignee' | 'transport' | 'vehicle';
type CatalogFormKind = Exclude<CatalogKind, 'transport'>;
interface ForestryCatalogEntry { id: string; kind: CatalogKind; name: string; dni: string; domicile: string; vehicleType?: string; vehicleModel?: string; plate?: string }
interface PhotoDraft { file: File; dataUrl: string; size: number }

const localToday = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

const blankForm = (): TripForm => ({
  departureDate: localToday(), guideNumber: '', guideReferenceSeries: '', guideReferenceNumber: '', remitoNumber: '', invoiceNumber: '',
  driverName: '', driverDni: '', vehicleOwner: '', vehicleType: '', vehicleModel: '', plate: '', origin: 'El Desayuno', locality: 'San Salvador de Jujuy', department: 'Manuel Belgrano',
  destination: 'Río Blanco', consignee: 'Papel Noa', domicile: '', forestClass: 'Leña', species: 'Eucalipto', volumeM3: '', notes: '',
});

const formatDate = (value?: string) => value ? new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(`${value.slice(0, 10)}T12:00:00`)) : '—';
const formatNumber = (value: number) => new Intl.NumberFormat('es-AR', { maximumFractionDigits: 3 }).format(value);
const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character] || character));

const printRemito = (trip: ForestryTrip) => {
  const printWindow = window.open('', '_blank');
  if (!printWindow) return false;
  const copies = [
    ['ORIGINAL', 'Para el destinatario'],
    ['DUPLICADO', 'Para el transporte'],
    ['TRIPLICADO', 'Archivo de garita'],
  ];
  const esc = escapeHtml;
  const date = esc(formatDate(trip.departureDate));
  const volume = esc(formatNumber(trip.volumeM3));
  const text = (value: unknown) => esc(value || ' ');
  const copyPages = copies.map(([copy, purpose]) => `
    <section class="page">
      <header class="brand"><div class="mark">ED</div><div><strong>EL DESAYUNO</strong><small>FIDEICOMISO</small></div><div class="document"><span>REMITO</span><small>BORRADOR · pendiente de configuración fiscal</small><b>N.º ${text(trip.remitoNumber)}</b><small>Ejemplar ${copy}</small></div></header>
      <div class="taxline">Dr. Chomnales N.º 100 · (4600) San Salvador de Jujuy · Jujuy <span>CUIT: 30-71957079-4</span></div>
      <div class="meta"><div><label>Fecha</label><b>${date}</b></div><div><label>Guía forestal</label><b>${text(trip.guideNumber)}</b></div><div><label>Factura N.º</label><b>${text(trip.invoiceNumber || '—')}</b></div></div>
      <div class="fields"><div><label>Señor(es) / Consignatario</label><b>${text(trip.consignee || 'Papel Noa')}</b></div><div><label>Domicilio</label><b>${text(trip.domicile)}</b></div><div><label>Empresa de transporte</label><b>${text(trip.vehicleOwner)}</b></div><div class="twocol"><div><label>Chofer</label><b>${text(trip.driverName)}</b></div><div><label>DNI del chofer</label><b>${text(trip.driverDni)}</b></div></div><div class="twocol"><div><label>Vehículo</label><b>${text([trip.vehicleType, trip.vehicleModel].filter(Boolean).join(' · '))}</b></div><div><label>Patente</label><b>${text(trip.plate)}</b></div></div><div><label>Lugar de extracción</label><b>${text(trip.origin)}</b></div><div><label>Localidad · Departamento</label><b>${text([trip.locality, trip.department].filter(Boolean).join(' · '))}</b></div></div>
      <table><thead><tr><th>CANTIDAD</th><th>UNIDAD</th><th>ESPECIE / DESCRIPCIÓN</th></tr></thead><tbody><tr><td>${volume}</td><td>m³</td><td>${text(trip.forestClass)} · ${text(trip.species)}</td></tr>${Array.from({ length: 6 }, () => '<tr class="blank"><td>&nbsp;</td><td></td><td></td></tr>').join('')}</tbody></table>
      <div class="notes"><label>Aclaraciones</label><p>${text(trip.notes)}</p><span>Destino: ${text(trip.destination)}</span></div>
      <footer><div><label>Recibí conforme</label></div><div><label>Fecha</label></div><div><label>Aclaración y firma</label></div></footer>
      <div class="copy-note">${copy} · ${purpose} · Emitido por El Desayuno · Salida vinculada a guía ${text(trip.guideNumber)}</div>
    </section>`).join('');
  printWindow.document.open();
  printWindow.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Remito ${esc(trip.remitoNumber)}</title><style>
    @page{size:A4;margin:10mm}*{box-sizing:border-box}body{margin:0;color:#17211d;font:11px Arial,sans-serif}.page{height:277mm;position:relative;border:1px solid #43594f;padding:9mm 10mm;break-after:page;page-break-after:always}.page:last-child{break-after:auto;page-break-after:auto}.brand{height:27mm;display:flex;align-items:center;gap:10px;border-bottom:2px solid #315d4c;padding-bottom:7px}.mark{width:38px;height:38px;border-radius:50%;background:#183a31;color:#fff;display:grid;place-items:center;font-weight:bold;font-size:14px}.brand>div:nth-child(2){display:flex;flex-direction:column;letter-spacing:.14em}.brand>div:nth-child(2) strong{font-size:17px}.brand small{font-size:9px;letter-spacing:.12em;margin-top:3px}.document{margin-left:auto;display:flex;flex-direction:column;align-items:flex-end;gap:3px}.document span{font-size:22px;font-weight:bold;letter-spacing:.08em}.document b{font-size:15px}.taxline{padding:6px 0;border-bottom:1px solid #89988f;font-size:9px}.taxline span{float:right}.meta{display:grid;grid-template-columns:1fr 1fr 1fr;border-bottom:1px solid #bac3bd}.meta>div{padding:8px 6px;display:flex;flex-direction:column;gap:5px}.fields{border-bottom:1px solid #bac3bd}.fields>div{min-height:12mm;padding:5px 6px;border-bottom:1px dotted #aab5ae;display:flex;flex-direction:column;gap:4px}.fields label,.meta label,.notes label,footer label{font-size:9px;color:#425c4d;text-transform:uppercase;font-weight:bold;letter-spacing:.05em}.fields b,.meta b{font-size:11px;min-height:13px}.fields .twocol{display:grid;grid-template-columns:1fr 1fr;flex-direction:unset}.twocol>div{display:flex;flex-direction:column;gap:4px}table{width:100%;border-collapse:collapse;margin-top:8mm}th,td{border:1px solid #63766a;padding:8px 6px;text-align:left;height:10mm}th{background:#edf1ed;font-size:9px}td:first-child,td:nth-child(2){text-align:center}.blank td{height:10mm}.notes{margin-top:5mm;min-height:18mm;border-bottom:1px solid #bac3bd;padding:4px 6px}.notes p{margin:5px 0;min-height:10px}.notes span{font-size:10px}footer{position:absolute;bottom:19mm;left:10mm;right:10mm;display:grid;grid-template-columns:1fr 1fr 1fr;height:24mm;border:1px solid #63766a}footer div{padding:6px;border-right:1px solid #63766a}footer div:last-child{border-right:0}footer label{display:block}.copy-note{position:absolute;bottom:7mm;left:10mm;right:10mm;border-top:1px solid #bac3bd;padding-top:4px;color:#56665d;font-size:8px;text-align:center}@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
  </style></head><body>${copyPages}<script>window.onload=()=>{window.focus();window.print()}</script></body></html>`);
  printWindow.document.close();
  return true;
};

const compressImage = async (source: File): Promise<PhotoDraft> => {
  const bitmap = await createImageBitmap(source);
  const maxSide = 1800;
  const ratio = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
  canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No se pudo preparar la imagen.');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((result) => result ? resolve(result) : reject(new Error('No se pudo comprimir la imagen.')), 'image/jpeg', 0.7));
  const file = new File([blob], `${source.name.replace(/\.[^.]+$/, '') || 'documento'}.jpg`, { type: 'image/jpeg' });
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.readAsDataURL(file);
  });
  return { file, dataUrl, size: blob.size };
};

const emptyPhoto: Record<PhotoKind, PhotoDraft | null> = { guide: null, remito: null };

export const ForestryDispatchView: React.FC<ForestryDispatchViewProps> = ({ currentUser, canManage }) => {
  const [trips, setTrips] = useState<ForestryTrip[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<TripForm>(blankForm);
  const [catalog, setCatalog] = useState<ForestryCatalogEntry[]>([]);
  const [activeCatalogForm, setActiveCatalogForm] = useState<CatalogFormKind | null>(null);
  const [catalogName, setCatalogName] = useState('');
  const [catalogDni, setCatalogDni] = useState('');
  const [catalogDomicile, setCatalogDomicile] = useState('');
  const [catalogVehicleType, setCatalogVehicleType] = useState('');
  const [catalogVehicleModel, setCatalogVehicleModel] = useState('');
  const [catalogPlate, setCatalogPlate] = useState('');
  const [savingCatalog, setSavingCatalog] = useState(false);
  const [photos, setPhotos] = useState<Record<PhotoKind, PhotoDraft | null>>(emptyPhoto);
  const [activePhoto, setActivePhoto] = useState<PhotoKind>('guide');
  const [closingTrip, setClosingTrip] = useState<ForestryTrip | null>(null);
  const [returnDate, setReturnDate] = useState(localToday());
  const [weightTons, setWeightTons] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'abiertos' | 'todos' | 'cerrados'>('abiertos');
  const [search, setSearch] = useState('');

  const loadTrips = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/forestry/trips');
      const payload = await response.json();
      if (!response.ok || !payload.success || !Array.isArray(payload.trips)) throw new Error(payload.error || 'No se pudieron cargar los viajes.');
      setTrips(payload.trips);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudieron cargar los viajes.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadTrips(); }, [loadTrips]);

  useEffect(() => {
    const loadCatalog = async () => {
      try {
        const response = await fetch('/api/forestry/catalog');
        const payload = await response.json();
        if (response.ok && payload.success && Array.isArray(payload.entries)) setCatalog(payload.entries);
      } catch { /* Los campos siguen permitiendo carga manual si no hay catálogo. */ }
    };
    void loadCatalog();
  }, []);

  const startCatalogEntry = (kind: CatalogFormKind) => {
    setActiveCatalogForm(kind);
    setCatalogName(kind === 'driver' ? form.driverName : kind === 'consignee' ? form.consignee : '');
    setCatalogDni(kind === 'driver' ? form.driverDni : '');
    setCatalogDomicile(kind === 'consignee' ? form.domicile : '');
    setCatalogVehicleType(kind === 'vehicle' ? form.vehicleType : '');
    setCatalogVehicleModel(kind === 'vehicle' ? form.vehicleModel : '');
    setCatalogPlate(kind === 'vehicle' ? form.plate : '');
    setError('');
  };

  const saveCatalogEntry = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!activeCatalogForm || savingCatalog) return;
    if (activeCatalogForm === 'vehicle') {
      if (!catalogVehicleType.trim() || !catalogVehicleModel.trim() || !catalogPlate.trim()) { setError('Completá tipo, modelo y patente del vehículo.'); return; }
    } else if (!catalogName.trim()) { setError('Ingresá el nombre para dar de alta.'); return; }
    if (activeCatalogForm === 'driver' && !catalogDni.trim()) { setError('Ingresá el DNI del chofer.'); return; }
    setSavingCatalog(true);
    setError('');
    try {
      const response = await fetch('/api/forestry/catalog', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: activeCatalogForm, name: activeCatalogForm === 'vehicle' ? catalogPlate.trim().toUpperCase() : catalogName.trim(), plate: catalogPlate.trim().toUpperCase(), vehicleType: catalogVehicleType.trim(), vehicleModel: catalogVehicleModel.trim(), dni: catalogDni.trim(), domicile: catalogDomicile.trim(), createdBy: currentUser.name }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.success || !payload.entry) throw new Error(payload.error || 'No se pudo dar de alta el dato.');
      const entry = payload.entry as ForestryCatalogEntry;
      setCatalog((current) => current.some((item) => item.id === entry.id) ? current.map((item) => item.id === entry.id ? entry : item) : [...current, entry].sort((a, b) => a.name.localeCompare(b.name, 'es')));
      if (entry.kind === 'driver') setForm((current) => ({ ...current, driverName: entry.name, driverDni: entry.dni }));
      if (entry.kind === 'consignee') setForm((current) => ({ ...current, consignee: entry.name, domicile: entry.domicile || current.domicile }));
      if (entry.kind === 'transport') setForm((current) => ({ ...current, vehicleOwner: entry.name }));
      if (entry.kind === 'vehicle') setForm((current) => ({ ...current, plate: entry.plate || entry.name, vehicleType: entry.vehicleType || '', vehicleModel: entry.vehicleModel || '' }));
      setActiveCatalogForm(null);
      setMessage(payload.existing ? 'Ese dato ya estaba dado de alta y quedó seleccionado.' : 'Alta guardada y seleccionada para esta salida.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo dar de alta el dato.'); }
    finally { setSavingCatalog(false); }
  };

  const updateCatalogField = (kind: CatalogKind, value: string) => {
    if (kind === 'driver') {
      const match = catalog.find((entry) => entry.kind === 'driver' && entry.name.toLocaleLowerCase() === value.trim().toLocaleLowerCase());
      setForm((current) => ({ ...current, driverName: value, driverDni: match?.dni || '' }));
    } else if (kind === 'consignee') {
      const match = catalog.find((entry) => entry.kind === 'consignee' && entry.name.toLocaleLowerCase() === value.trim().toLocaleLowerCase());
      setForm((current) => ({ ...current, consignee: value, domicile: match?.domicile || current.domicile }));
    } else if (kind === 'transport') {
      setForm((current) => ({ ...current, vehicleOwner: value }));
    } else {
      const match = catalog.find((entry) => entry.kind === 'vehicle' && (entry.plate || entry.name).toLocaleLowerCase() === value.trim().toLocaleLowerCase());
      setForm((current) => ({ ...current, plate: value.toUpperCase(), vehicleType: match?.vehicleType || '', vehicleModel: match?.vehicleModel || '' }));
    }
  };

  const addPhoto = async (kind: PhotoKind, file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) { setError('Adjuntá una foto en formato de imagen.'); return; }
    setError('');
    try {
      const photo = await compressImage(file);
      setPhotos((current) => ({ ...current, [kind]: photo }));
      setActivePhoto(kind);
      setMessage(`Foto optimizada: ${(photo.size / 1024).toFixed(0)} KB.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo preparar la foto.'); }
  };

  const uploadPhoto = async (photo: PhotoDraft, name: string) => {
    const response = await fetch('/api/r2/upload', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ file: photo.dataUrl, filename: name, folder: 'fotos' }),
    });
    const payload = await response.json();
    if (!response.ok || !payload.success || !payload.url) throw new Error(payload.error || 'No se pudo guardar la foto del comprobante.');
    return String(payload.url);
  };

  const updateField = (key: keyof TripForm, value: string) => setForm((current) => ({ ...current, [key]: value }));

  const saveDeparture = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setError('');
    if (!photos.guide || !photos.remito) { setError('Adjuntá la foto de la guía y del remito para registrar la salida. Podés seleccionar los archivos o pegarlos con Ctrl+V.'); return; }
    const volume = Number(form.volumeM3.replace(',', '.'));
    if (!form.driverName.trim() || !form.driverDni.trim() || !form.plate.trim() || !form.origin.trim() || !form.guideNumber.trim() || !form.remitoNumber.trim() || !Number.isFinite(volume) || volume <= 0) {
      setError('Completá chofer, DNI, patente, lugar de extracción, número de guía, número de remito y metros cúbicos antes de guardar.'); return;
    }
    setSaving(true);
    try {
      const [guideImageUrl, remitoImageUrl] = await Promise.all([
        uploadPhoto(photos.guide, `guia-${form.guideNumber}.jpg`),
        uploadPhoto(photos.remito, `remito-${form.remitoNumber}.jpg`),
      ]);
      const trip: ForestryTrip = {
        ...form,
        id: `forest-trip-${crypto.randomUUID()}`,
        status: 'salida',
        volumeM3: volume,
        weightTons: null,
        returnDate: '',
        guideImageUrl,
        remitoImageUrl,
        createdBy: currentUser.name,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      } as ForestryTrip;
      const response = await fetch('/api/forestry/trips', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(trip) });
      const payload = await response.json();
      if (!response.ok || !payload.success) throw new Error(payload.error || 'No se pudo guardar la salida.');
      setTrips((current) => [payload.trip || trip, ...current.filter((item) => item.id !== trip.id)]);
      setForm(blankForm());
      setPhotos(emptyPhoto);
      setShowForm(false);
      setMessage('Salida registrada con las fotos de la guía y el remito.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo registrar la salida.'); }
    finally { setSaving(false); }
  };

  const closeTrip = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!closingTrip || saving) return;
    const weight = Number(weightTons.replace(',', '.'));
    if (!Number.isFinite(weight) || weight <= 0) { setError('Ingresá el peso del camión en toneladas.'); return; }
    setSaving(true); setError('');
    try {
      const updated = { ...closingTrip, status: 'cerrado' as const, returnDate, weightTons: weight, updatedAt: new Date().toISOString() };
      const response = await fetch('/api/forestry/trips', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(updated) });
      const payload = await response.json();
      if (!response.ok || !payload.success) throw new Error(payload.error || 'No se pudo cerrar el viaje.');
      setTrips((current) => current.map((trip) => trip.id === updated.id ? (payload.trip || updated) : trip));
      setClosingTrip(null); setWeightTons(''); setMessage(`Viaje ${closingTrip.guideNumber} cerrado con ${formatNumber(weight)} t.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo cerrar el viaje.'); }
    finally { setSaving(false); }
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLFormElement>, kind: PhotoKind) => {
    const imageItem = Array.from(event.clipboardData.items).find((item) => item.type.startsWith('image/'));
    const file = imageItem?.getAsFile();
    if (file) { event.preventDefault(); void addPhoto(kind, file); }
  };

  const pastePhotoFromClipboard = async (kind: PhotoKind) => {
    setActivePhoto(kind);
    setError('');
    try {
      if (!navigator.clipboard?.read) throw new Error('Este navegador no permite leer imágenes del portapapeles con el botón. Pegá con Ctrl+V dentro del recuadro o seleccioná un archivo.');
      const clipboardItems = await navigator.clipboard.read();
      for (const item of clipboardItems) {
        const imageType = item.types.find((type) => type.startsWith('image/'));
        if (!imageType) continue;
        const blob = await item.getType(imageType);
        const extension = imageType.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
        await addPhoto(kind, new File([blob], `${kind}-portapapeles.${extension}`, { type: imageType }));
        return;
      }
      setError('No hay una imagen en el portapapeles. Copiá una foto y volvé a tocar “Pegar foto”.');
    } catch (cause) {
      const denied = cause instanceof DOMException && cause.name === 'NotAllowedError';
      setError(denied
        ? 'El navegador bloqueó el acceso al portapapeles. Permití el acceso si aparece el aviso, o pegá con Ctrl+V dentro del recuadro.'
        : cause instanceof Error ? cause.message : 'No se pudo pegar la foto. Probá con Ctrl+V dentro del recuadro o seleccioná el archivo.');
    }
  };

  const visibleTrips = trips.filter((trip) => {
    const statusMatch = filter === 'todos' || (filter === 'abiertos' ? trip.status !== 'cerrado' : trip.status === 'cerrado');
    const haystack = `${trip.guideNumber} ${trip.remitoNumber} ${trip.driverName} ${trip.plate} ${trip.destination}`.toLowerCase();
    return statusMatch && haystack.includes(search.trim().toLowerCase());
  });
  const openTrips = trips.filter((trip) => trip.status !== 'cerrado');
  const sumVolume = trips.reduce((sum, trip) => sum + Number(trip.volumeM3 || 0), 0);
  const sumWeight = trips.reduce((sum, trip) => sum + Number(trip.weightTons || 0), 0);

  const photoPanel = (kind: PhotoKind, title: string) => {
    const photo = photos[kind];
    return <div key={kind} className={`border p-3 outline-none ${activePhoto === kind ? 'border-[#0F766E] bg-teal-50/40 ring-1 ring-[#0F766E]/30' : 'border-[#DED7C2] bg-[#FAF8F5]'}`} onClick={(event) => { setActivePhoto(kind); event.currentTarget.focus(); }} tabIndex={0}>
      <div className="flex items-center gap-2 text-sm font-semibold text-[#18332F]"><FileImage className="h-4 w-4 text-[#0F766E]" />{title}<span className="text-red-600">*</span></div>
      <p className="mt-1 text-xs text-[#637568]">Seleccioná este recuadro y pegá la foto con Ctrl+V, o elegí un archivo. Se optimiza antes de subir.</p>
      {photo ? <div className="mt-3 flex items-center gap-3"><img src={photo.dataUrl} alt={title} className="h-24 w-20 rounded border border-[#DCD4C0] bg-white object-cover" /><div className="min-w-0"><p className="text-xs font-semibold text-[#18332F]">Foto lista</p><p className="text-[11px] text-[#637568]">{(photo.size / 1024).toFixed(0)} KB · JPG optimizado</p><button type="button" onClick={() => setPhotos((current) => ({ ...current, [kind]: null }))} className="mt-2 text-xs font-semibold text-red-700">Quitar foto</button></div></div> : <div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={() => void pastePhotoFromClipboard(kind)} className="inline-flex cursor-pointer items-center gap-2 rounded border border-[#0F766E] bg-teal-50 px-3 py-2 text-xs font-semibold text-[#18332F] hover:bg-teal-100"><Clipboard className="h-4 w-4" />Pegar foto</button><label className="inline-flex cursor-pointer items-center gap-2 rounded border border-[#DCD4C0] bg-white px-3 py-2 text-xs font-semibold text-[#18332F] hover:bg-[#F4EFE6]"><Upload className="h-4 w-4" />Seleccionar foto<input type="file" accept="image/*" capture="environment" className="hidden" onChange={(event) => void addPhoto(kind, event.target.files?.[0])} /></label></div>}
    </div>;
  };

  return <div className="mx-auto max-w-[1500px] space-y-5 px-2 pb-8 md:px-5">
    <section className="flex flex-col gap-4 border border-[#DED7C2] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
      <div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#9A6A32]">Operación de transporte forestal</p><h1 className="mt-1 font-serif text-2xl font-semibold text-[#18332F]">Salidas de madera</h1><p className="mt-1 max-w-2xl text-sm text-[#637568]">Registrá guía, remito y volumen al salir. Al regreso, anotá el peso informado para cerrar el viaje.</p></div>
      {canManage && <button type="button" onClick={() => { setError(''); setMessage(''); setShowForm(true); }} className="inline-flex items-center justify-center gap-2 rounded bg-[#183A31] px-4 py-3 text-sm font-semibold text-white hover:bg-[#245044]"><Plus className="h-4 w-4" />Registrar salida</button>}
    </section>

    <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[['VIAJES AÚN EN RUTA', String(openTrips.length), 'Esperando peso de regreso'], ['VOLUMEN DESPACHADO', `${formatNumber(sumVolume)} m³`, 'Total de viajes registrados'], ['PESO DE INGRESO', `${formatNumber(sumWeight)} t`, 'Viajes ya cerrados'], ['PENDIENTES DE CIERRE', String(openTrips.length), 'Registrar el peso informado']].map(([label, value, hint]) => <div key={label} className="border border-[#DED7C2] bg-white p-4"><p className="text-[10px] font-bold tracking-wider text-[#637568]">{label}</p><p className="mt-2 font-mono text-xl font-bold text-[#18332F]">{value}</p><p className="mt-1 text-xs text-[#7A8E7E]">{hint}</p></div>)}
    </section>

    {(message || error) && <div role="status" className={`flex items-start justify-between gap-3 border px-4 py-3 text-sm ${error ? 'border-red-200 bg-red-50 text-red-800' : 'border-emerald-200 bg-emerald-50 text-emerald-900'}`}><span>{error || message}</span><button type="button" onClick={() => { setError(''); setMessage(''); }} aria-label="Cerrar mensaje"><X className="h-4 w-4" /></button></div>}

    {showForm && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-3 sm:p-6"><form onSubmit={saveDeparture} onPaste={(event) => handlePaste(event, activePhoto)} className="my-4 max-h-[94vh] w-full max-w-4xl overflow-y-auto rounded border border-[#DED7C2] bg-white shadow-2xl">
      <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[#DED7C2] bg-white px-5 py-4"><div><p className="text-[10px] font-bold uppercase tracking-widest text-[#9A6A32]">Etapa 1 · Control de salida</p><h2 className="mt-1 font-serif text-xl font-semibold text-[#18332F]">Registrar camión y documentación</h2><p className="mt-1 text-xs text-[#637568]">La impresión disponible es un borrador hasta configurar el comprobante fiscal autorizado.</p></div><button type="button" onClick={() => setShowForm(false)} className="rounded p-1 text-[#637568] hover:bg-[#F4EFE6]" aria-label="Cerrar"><X className="h-5 w-5" /></button></div>
      <div className="space-y-5 p-5">
        <div className="space-y-4">
          <FormGroup title="Salida y documentación">
            <Field label="Fecha de salida *"><input required type="date" value={form.departureDate} onChange={(e) => updateField('departureDate', e.target.value)} className={inputClass} /></Field>
            <Field label="N.º guía forestal · serie A *"><input required value={form.guideNumber} onChange={(e) => updateField('guideNumber', e.target.value)} placeholder="Ej. 00004894" className={inputClass} /></Field>
            <div className="grid grid-cols-2 gap-2"><Field label="Guía serie referida"><input value={form.guideReferenceSeries} onChange={(e) => updateField('guideReferenceSeries', e.target.value)} placeholder="C" className={inputClass} /></Field><Field label="N.º"><input value={form.guideReferenceNumber} onChange={(e) => updateField('guideReferenceNumber', e.target.value)} placeholder="623" className={inputClass} /></Field></div>
            <Field label="N.º remito *"><input required value={form.remitoNumber} onChange={(e) => updateField('remitoNumber', e.target.value)} placeholder="0002-00000011" className={inputClass} /></Field>
            <Field label="Factura N.º (si corresponde)"><input value={form.invoiceNumber} onChange={(e) => updateField('invoiceNumber', e.target.value)} className={inputClass} /></Field>
          </FormGroup>
          <FormGroup title="Chofer">
            <Field label="Chofer *"><div className="flex gap-2"><input required list="forestry-drivers" value={form.driverName} onChange={(e) => updateCatalogField('driver', e.target.value)} placeholder="Seleccioná o escribí el nombre" className={inputClass} /><datalist id="forestry-drivers">{catalog.filter((entry) => entry.kind === 'driver').map((entry) => <option key={entry.id} value={entry.name}>{entry.dni}</option>)}</datalist><button type="button" onClick={() => startCatalogEntry('driver')} className="shrink-0 rounded border border-[#0F766E] px-3 text-xs font-semibold text-[#0F766E]">+ Alta</button></div></Field>
            <Field label="DNI del chofer *"><input required inputMode="numeric" value={form.driverDni} onChange={(e) => updateField('driverDni', e.target.value)} placeholder="DNI" className={inputClass} /></Field>
          </FormGroup>
          <FormGroup title="Camión y transporte">
            <Field label="Empresa de transporte"><input list="forestry-transports" value={form.vehicleOwner} onChange={(e) => updateCatalogField('transport', e.target.value)} placeholder="Nombre de la empresa" className={inputClass} /><datalist id="forestry-transports">{catalog.filter((entry) => entry.kind === 'transport').map((entry) => <option key={entry.id} value={entry.name} />)}</datalist></Field>
            <Field label="Tipo de vehículo"><input value={form.vehicleType} onChange={(e) => updateField('vehicleType', e.target.value)} placeholder="Camión, acoplado…" className={inputClass} /></Field>
            <Field label="Modelo"><input value={form.vehicleModel} onChange={(e) => updateField('vehicleModel', e.target.value)} placeholder="Marca y modelo" className={inputClass} /></Field>
            <Field label="Patente *"><div className="flex gap-2"><input required list="forestry-vehicles" value={form.plate} onChange={(e) => updateCatalogField('vehicle', e.target.value)} placeholder="Ej. AB123CD" className={inputClass} /><datalist id="forestry-vehicles">{catalog.filter((entry) => entry.kind === 'vehicle').map((entry) => <option key={entry.id} value={entry.plate || entry.name}>{[entry.vehicleType, entry.vehicleModel].filter(Boolean).join(' · ')}</option>)}</datalist><button type="button" onClick={() => startCatalogEntry('vehicle')} className="shrink-0 rounded border border-[#0F766E] px-3 text-xs font-semibold text-[#0F766E]">+ Alta</button></div></Field>
          </FormGroup>
          <FormGroup title="Origen y carga forestal">
            <Field label="Lugar de extracción *"><input required value={form.origin} onChange={(e) => updateField('origin', e.target.value)} className={inputClass} /></Field>
            <Field label="Localidad"><input value={form.locality} onChange={(e) => updateField('locality', e.target.value)} className={inputClass} /></Field>
            <Field label="Departamento"><input value={form.department} onChange={(e) => updateField('department', e.target.value)} className={inputClass} /></Field>
            <Field label="Consignatario"><div className="flex gap-2"><input list="forestry-consignees" value={form.consignee} onChange={(e) => updateCatalogField('consignee', e.target.value)} placeholder="Nombre o razón social" className={inputClass} /><datalist id="forestry-consignees">{catalog.filter((entry) => entry.kind === 'consignee').map((entry) => <option key={entry.id} value={entry.name} />)}</datalist><button type="button" onClick={() => startCatalogEntry('consignee')} className="shrink-0 rounded border border-[#0F766E] px-3 text-xs font-semibold text-[#0F766E]">+ Alta</button></div></Field>
            <Field label="Domicilio consignatario"><input value={form.domicile} onChange={(e) => updateField('domicile', e.target.value)} className={inputClass} /></Field>
            <Field label="Clase de producto"><input value={form.forestClass} onChange={(e) => updateField('forestClass', e.target.value)} className={inputClass} /></Field>
            <Field label="Especie *"><input required value={form.species} onChange={(e) => updateField('species', e.target.value)} className={inputClass} /></Field>
            <Field label="Volumen medido en garita (m³) *"><input required type="number" min="0.001" step="0.001" value={form.volumeM3} onChange={(e) => updateField('volumeM3', e.target.value)} placeholder="13,808" className={inputClass} /></Field>
          </FormGroup>
        </div>
        {activeCatalogForm && <section className="rounded border border-[#C7D8D1] bg-[#F3F8F5] p-4"><div className="mb-3 flex items-center justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-wider text-[#0F766E]">Alta rápida</p><h3 className="text-sm font-semibold text-[#18332F]">{activeCatalogForm === 'driver' ? 'Nuevo chofer' : activeCatalogForm === 'consignee' ? 'Nuevo consignatario / empresa destinataria' : 'Nuevo vehículo'}</h3></div><button type="button" onClick={() => setActiveCatalogForm(null)} className="rounded p-1 text-[#637568] hover:bg-white" aria-label="Cerrar alta"><X className="h-4 w-4" /></button></div><div className="grid gap-3 sm:grid-cols-2">{activeCatalogForm === 'driver' ? <><Field label="Nombre y apellido *"><input autoFocus required value={catalogName} onChange={(e) => setCatalogName(e.target.value)} className={inputClass} /></Field><Field label="DNI *"><input required inputMode="numeric" value={catalogDni} onChange={(e) => setCatalogDni(e.target.value)} className={inputClass} /></Field></> : activeCatalogForm === 'consignee' ? <><Field label="Nombre / razón social *"><input autoFocus required value={catalogName} onChange={(e) => setCatalogName(e.target.value)} className={inputClass} /></Field><Field label="Domicilio"><input value={catalogDomicile} onChange={(e) => setCatalogDomicile(e.target.value)} className={inputClass} /></Field></> : <><Field label="Tipo de vehículo *"><input autoFocus required value={catalogVehicleType} onChange={(e) => setCatalogVehicleType(e.target.value)} placeholder="Camión, acoplado…" className={inputClass} /></Field><Field label="Modelo *"><input required value={catalogVehicleModel} onChange={(e) => setCatalogVehicleModel(e.target.value)} placeholder="Marca y modelo" className={inputClass} /></Field><Field label="Patente *"><input required value={catalogPlate} onChange={(e) => setCatalogPlate(e.target.value.toUpperCase())} placeholder="Ej. AB123CD" className={inputClass} /></Field></>}</div><div className="mt-3 flex justify-end gap-2"><button type="button" onClick={() => setActiveCatalogForm(null)} className="rounded border border-[#DCD4C0] bg-white px-3 py-2 text-xs font-semibold text-[#18332F]">Cancelar</button><button type="button" disabled={savingCatalog} onClick={() => void saveCatalogEntry()} className="inline-flex items-center gap-2 rounded bg-[#183A31] px-3 py-2 text-xs font-semibold text-white disabled:opacity-60">{savingCatalog ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}{savingCatalog ? 'Guardando…' : 'Guardar alta'}</button></div></section>}
        <Field label="Aclaraciones"><textarea rows={2} value={form.notes} onChange={(e) => updateField('notes', e.target.value)} className={inputClass} placeholder="Anotaciones del control de salida" /></Field>
        <div className="grid gap-3 md:grid-cols-2">{photoPanel('guide', 'Foto de la guía')} {photoPanel('remito', 'Foto del remito triplicado')}</div>
        <div className="flex flex-col-reverse gap-2 border-t border-[#EFEAE0] pt-4 sm:flex-row sm:justify-end"><button type="button" onClick={() => setShowForm(false)} className="rounded border border-[#DCD4C0] px-4 py-2 text-sm font-semibold text-[#18332F]">Cancelar</button><button disabled={saving} className="inline-flex items-center justify-center gap-2 rounded bg-[#183A31] px-5 py-2 text-sm font-semibold text-white disabled:opacity-60">{saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{saving ? 'Guardando…' : 'Registrar salida'}</button></div>
      </div>
    </form></div>}

    <section className="overflow-hidden border border-[#DED7C2] bg-white">
      <div className="flex flex-col gap-3 border-b border-[#DED7C2] p-4 lg:flex-row lg:items-center lg:justify-between"><div className="flex items-center gap-2 font-semibold text-[#18332F]"><Truck className="h-4 w-4 text-[#9A6A32]" />Registro de viajes</div><div className="flex flex-wrap gap-2"><div className="flex rounded border border-[#DED7C2] p-0.5">{(['abiertos', 'todos', 'cerrados'] as const).map((item) => <button type="button" key={item} onClick={() => setFilter(item)} className={`rounded px-3 py-1.5 text-xs font-semibold ${filter === item ? 'bg-[#183A31] text-white' : 'text-[#637568] hover:bg-[#F4EFE6]'}`}>{item === 'abiertos' ? 'En ruta' : item === 'todos' ? 'Todos' : 'Cerrados'}</button>)}</div><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar guía, patente o chofer…" className="min-w-56 rounded border border-[#DCD4C0] px-3 py-2 text-xs" /></div></div>
      {loading ? <div className="flex items-center justify-center gap-2 p-12 text-sm text-[#637568]"><LoaderCircle className="h-4 w-4 animate-spin" />Cargando viajes…</div> : visibleTrips.length === 0 ? <div className="p-12 text-center"><Truck className="mx-auto h-8 w-8 text-[#A9B7AE]" /><p className="mt-2 text-sm font-semibold text-[#18332F]">No hay viajes en esta vista</p><p className="mt-1 text-xs text-[#7A8E7E]">Las salidas registradas y su estado aparecerán acá.</p></div> : <div className="divide-y divide-[#EFEAE0]">{visibleTrips.map((trip) => <article key={trip.id} className="p-4 sm:p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-[#18332F]">Guía {trip.guideNumber}</h3><span className={`rounded px-2 py-1 text-[10px] font-bold uppercase ${trip.status === 'cerrado' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}`}>{trip.status === 'cerrado' ? 'Cerrado · con peso' : 'En ruta · falta peso'}</span></div>
          <p className="mt-1 text-xs text-[#637568]">Salida {formatDate(trip.departureDate)} · Remito {trip.remitoNumber}{trip.guideReferenceSeries || trip.guideReferenceNumber ? ` · Guía referida ${trip.guideReferenceSeries} ${trip.guideReferenceNumber}` : ''}</p>
          <div className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-4"><Info label="Chofer" value={trip.driverName} /><Info label="DNI" value={trip.driverDni || '—'} /><Info label="Empresa de transporte" value={trip.vehicleOwner || '—'} /><Info label="Vehículo" value={[trip.vehicleType, trip.vehicleModel].filter(Boolean).join(' · ') || '—'} /><Info label="Patente" value={trip.plate} /><Info label="Destino" value={`${trip.consignee || ''}${trip.destination ? ` · ${trip.destination}` : ''}`} /><Info label="Lugar de extracción" value={trip.origin || '—'} /><Info label="Producto" value={`${trip.forestClass} · ${trip.species}`} /><Info label="Medido en garita" value={`${formatNumber(trip.volumeM3)} m³`} /><Info label="Factura" value={trip.invoiceNumber || 'Sin factura asociada'} />{trip.status === 'cerrado' && <Info label="Peso de regreso" value={`${formatNumber(Number(trip.weightTons))} t · ${formatDate(trip.returnDate)}`} />}</div>
          {trip.notes && <p className="mt-3 text-xs text-[#637568]">Aclaración: {trip.notes}</p>}
          <div className="mt-4 flex flex-wrap gap-2"><button type="button" onClick={() => { if (!printRemito(trip)) setError('El navegador bloqueó la ventana de impresión. Permití las ventanas emergentes para este sitio e intentá de nuevo.'); }} className="inline-flex items-center gap-1.5 rounded border border-[#DCD4C0] bg-white px-3 py-2 text-xs font-semibold text-[#18332F] hover:bg-[#F4EFE6]"><Printer className="h-3.5 w-3.5 text-[#0F766E]" />Imprimir borrador · 3 ejemplares</button>{trip.guideImageUrl && <a href={trip.guideImageUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded border border-[#DCD4C0] bg-white px-3 py-2 text-xs font-semibold text-[#18332F] hover:bg-[#F4EFE6]"><FileText className="h-3.5 w-3.5 text-[#0F766E]" />Ver guía</a>}{trip.remitoImageUrl && <a href={trip.remitoImageUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded border border-[#DCD4C0] bg-white px-3 py-2 text-xs font-semibold text-[#18332F] hover:bg-[#F4EFE6]"><FileText className="h-3.5 w-3.5 text-[#9A6A32]" />Ver foto remito triplicado</a>}</div>
        </div>
        {canManage && trip.status !== 'cerrado' && <button type="button" onClick={() => { setClosingTrip(trip); setReturnDate(localToday()); setWeightTons(''); setError(''); }} className="inline-flex shrink-0 items-center justify-center gap-2 rounded bg-[#183A31] px-4 py-2.5 text-sm font-semibold text-white"><Scale className="h-4 w-4" />Cargar peso y cerrar</button>}
        {closingTrip?.id === trip.id && <form onSubmit={closeTrip} className="mt-5 grid gap-3 border-t border-[#EFEAE0] pt-4 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end"><Field label="Fecha de regreso"><input type="date" value={returnDate} onChange={(e) => setReturnDate(e.target.value)} className={inputClass} /></Field><Field label="Peso informado (toneladas) *"><input required type="number" min="0.001" step="0.001" value={weightTons} onChange={(e) => setWeightTons(e.target.value)} placeholder="Ej. 32,49" className={inputClass} /></Field><button disabled={saving} className="inline-flex justify-center gap-2 rounded bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}Cerrar viaje</button><button type="button" onClick={() => setClosingTrip(null)} className="rounded border border-[#DCD4C0] px-4 py-2.5 text-sm font-semibold text-[#18332F]">Cancelar</button></form>}
        </div>
      </article>)}</div>}
      <div className="flex items-start gap-2 border-t border-[#EFEAE0] bg-[#FAF8F5] p-3 text-[11px] text-[#637568]"><Clipboard className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9A6A32]" /><span>Guía: original y duplicado acompañan al camionero; el triplicado queda en el talonario. Remito: original y duplicado salen; el triplicado queda en la garita. Al volver, cargá el peso en toneladas para cerrar el viaje.</span></div>
    </section>

    {trips.length > 0 && <div className="flex items-center gap-2 text-[11px] text-[#7A8E7E]"><CalendarDays className="h-3.5 w-3.5" />{trips.length} viajes registrados</div>}
  </div>;
};

const inputClass = 'w-full rounded border border-[#DCD4C0] bg-[#FAF8F5] px-3 py-2 text-sm text-[#18332F] outline-none focus:border-[#0F766E]';

const FormGroup: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => <section className="overflow-hidden rounded border border-[#DED7C2] bg-white"><h3 className="border-b border-[#DED7C2] bg-[#FAF8F5] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#18332F]">{title}</h3><div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">{children}</div></section>;

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => <label className="block min-w-0"><span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-[#637568]">{label}</span>{children}</label>;
const Info: React.FC<{ label: string; value: string }> = ({ label, value }) => <div className="min-w-0"><p className="text-[9px] font-bold uppercase tracking-wide text-[#7A8E7E]">{label}</p><p className="mt-0.5 truncate text-xs font-medium text-[#263B32]" title={value}>{value || '—'}</p></div>;
