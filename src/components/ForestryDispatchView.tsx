import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CalendarDays, Check, Clipboard, Eye, FileImage, LoaderCircle, Pencil, Plus, RotateCcw, Scale, Trash2, Truck, Upload, X, ZoomIn, ZoomOut } from 'lucide-react';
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
const parseDecimal = (value: string) => {
  const normalized = value.trim().replace(/\s/g, '');
  const comma = normalized.lastIndexOf(',');
  const dot = normalized.lastIndexOf('.');
  if (comma >= 0 && dot >= 0) return Number(comma > dot ? normalized.replace(/\./g, '').replace(',', '.') : normalized.replace(/,/g, ''));
  return Number(normalized.replace(',', '.'));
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
  const [editingTrip, setEditingTrip] = useState<ForestryTrip | null>(null);
  const [viewingTrip, setViewingTrip] = useState<ForestryTrip | null>(null);
  const [photoZoom, setPhotoZoom] = useState<Record<PhotoKind, number>>({ guide: 1, remito: 1 });
  const [deletingTrip, setDeletingTrip] = useState<ForestryTrip | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [returnDate, setReturnDate] = useState(localToday());
  const [weightTons, setWeightTons] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'abiertos' | 'todos' | 'cerrados'>('todos');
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
    if (!photos.guide && !editingTrip?.guideImageUrl) { setError('Adjuntá la foto de la guía para registrar la salida. Podés seleccionarla o pegarla con Ctrl+V.'); return; }
    const volume = parseDecimal(form.volumeM3);
    const editedWeight = weightTons.trim() ? parseDecimal(weightTons) : null;
    if (editingTrip && editedWeight !== null && (!Number.isFinite(editedWeight) || editedWeight <= 0)) { setError('El peso debe ser un número mayor a cero. Podés escribir decimales con coma o punto.'); return; }
    if (!form.driverName.trim() || !form.driverDni.trim() || !form.plate.trim() || !form.origin.trim() || !form.guideNumber.trim() || !Number.isFinite(volume) || volume <= 0) {
      setError('Completá chofer, DNI, patente, lugar de extracción, número de guía y metros cúbicos antes de guardar.'); return;
    }
    setSaving(true);
    try {
      const [newGuideImageUrl, newRemitoImageUrl] = await Promise.all([
        photos.guide ? uploadPhoto(photos.guide, `guia-${form.guideNumber}.jpg`) : Promise.resolve(editingTrip?.guideImageUrl || ''),
        photos.remito ? uploadPhoto(photos.remito, `remito-${form.remitoNumber}.jpg`) : Promise.resolve(editingTrip?.remitoImageUrl || ''),
      ]);
      const now = new Date().toISOString();
      const trip: ForestryTrip = {
        ...form,
        id: editingTrip?.id || `forest-trip-${crypto.randomUUID()}`,
        status: editingTrip ? (editedWeight !== null ? 'cerrado' : 'salida') : 'salida',
        volumeM3: volume,
        weightTons: editingTrip ? editedWeight : null,
        returnDate: editingTrip && editedWeight !== null ? returnDate : '',
        guideImageUrl: newGuideImageUrl,
        remitoImageUrl: newRemitoImageUrl,
        createdBy: editingTrip?.createdBy || currentUser.name,
        createdAt: editingTrip?.createdAt || now,
        updatedAt: now,
      } as ForestryTrip;
      const response = await fetch('/api/forestry/trips', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(trip) });
      const payload = await response.json();
      if (!response.ok || !payload.success) throw new Error(payload.error || 'No se pudo guardar la salida.');
      setTrips((current) => [payload.trip || trip, ...current.filter((item) => item.id !== trip.id)].sort((a, b) => b.departureDate.localeCompare(a.departureDate)));
      setForm(blankForm());
      setPhotos(emptyPhoto);
      const wasEditing = Boolean(editingTrip);
      setEditingTrip(null);
      setShowForm(false);
      setMessage(wasEditing ? 'Cambios del viaje guardados.' : 'Salida registrada con la guía adjunta.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo registrar la salida.'); }
    finally { setSaving(false); }
  };

  const startEditing = (trip: ForestryTrip) => {
    setEditingTrip(trip);
    setForm({
      departureDate: trip.departureDate, guideNumber: trip.guideNumber, guideReferenceSeries: trip.guideReferenceSeries || '', guideReferenceNumber: trip.guideReferenceNumber || '',
      remitoNumber: trip.remitoNumber, invoiceNumber: trip.invoiceNumber || '', driverName: trip.driverName, driverDni: trip.driverDni || '',
      vehicleOwner: trip.vehicleOwner || '', vehicleType: trip.vehicleType || '', vehicleModel: trip.vehicleModel || '', plate: trip.plate,
      origin: trip.origin || '', locality: trip.locality || '', department: trip.department || '', destination: trip.destination || '', consignee: trip.consignee || '',
      domicile: trip.domicile || '', forestClass: trip.forestClass || '', species: trip.species || '', volumeM3: String(trip.volumeM3), notes: trip.notes || '',
    });
    setPhotos(emptyPhoto);
    setWeightTons(trip.weightTons === null ? '' : String(trip.weightTons));
    setReturnDate(trip.returnDate || localToday());
    setError(''); setMessage(''); setShowForm(true);
  };

  const deleteTrip = async () => {
    if (!deletingTrip || deleting) return;
    setDeleting(true); setError('');
    try {
      const response = await fetch(`/api/forestry/trips?id=${encodeURIComponent(deletingTrip.id)}`, { method: 'DELETE' });
      const payload = await response.json();
      if (!response.ok || !payload.success) throw new Error(payload.error || 'No se pudo eliminar el viaje.');
      setTrips((current) => current.filter((trip) => trip.id !== deletingTrip.id));
      if (closingTrip?.id === deletingTrip.id) setClosingTrip(null);
      setMessage(`Viaje ${deletingTrip.guideNumber} eliminado.`);
      setDeletingTrip(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo eliminar el viaje.'); }
    finally { setDeleting(false); }
  };

  const closeTrip = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!closingTrip || saving) return;
    const weight = parseDecimal(weightTons);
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

  const photoPanel = (kind: PhotoKind, title: string, required = false) => {
    const photo = photos[kind];
    return <div key={kind} className={`border p-3 outline-none ${activePhoto === kind ? 'border-[#0F766E] bg-teal-50/40 ring-1 ring-[#0F766E]/30' : 'border-[#DED7C2] bg-[#FAF8F5]'}`} onClick={(event) => { setActivePhoto(kind); event.currentTarget.focus(); }} tabIndex={0}>
      <div className="flex items-center gap-2 text-sm font-semibold text-[#18332F]"><FileImage className="h-4 w-4 text-[#0F766E]" />{title}{required && !(editingTrip && (kind === 'guide' ? editingTrip.guideImageUrl : editingTrip.remitoImageUrl)) && <span className="text-red-600">*</span>}</div>
      <p className="mt-1 text-xs text-[#637568]">Seleccioná este recuadro y pegá la foto con Ctrl+V, o elegí un archivo. Se optimiza antes de subir.</p>
      {photo ? <div className="mt-3 flex items-center gap-3"><img src={photo.dataUrl} alt={title} className="h-24 w-20 rounded border border-[#DCD4C0] bg-white object-cover" /><div className="min-w-0"><p className="text-xs font-semibold text-[#18332F]">Foto lista</p><p className="text-[11px] text-[#637568]">{(photo.size / 1024).toFixed(0)} KB · JPG optimizado</p><button type="button" onClick={() => setPhotos((current) => ({ ...current, [kind]: null }))} className="mt-2 text-xs font-semibold text-red-700">Quitar foto nueva</button></div></div> : <div className="mt-3 flex flex-wrap items-center gap-2">{editingTrip && (kind === 'guide' ? editingTrip.guideImageUrl : editingTrip.remitoImageUrl) && <span className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-800"><Check className="h-4 w-4" />Foto guardada en Cloudflare</span>}<button type="button" onClick={() => void pastePhotoFromClipboard(kind)} className="inline-flex cursor-pointer items-center gap-2 rounded border border-[#0F766E] bg-teal-50 px-3 py-2 text-xs font-semibold text-[#18332F] hover:bg-teal-100"><Clipboard className="h-4 w-4" />Pegar foto</button><label className="inline-flex cursor-pointer items-center gap-2 rounded border border-[#DCD4C0] bg-white px-3 py-2 text-xs font-semibold text-[#18332F] hover:bg-[#F4EFE6]"><Upload className="h-4 w-4" />{editingTrip ? 'Cambiar foto' : 'Seleccionar foto'}<input type="file" accept="image/*" capture="environment" className="hidden" onChange={(event) => void addPhoto(kind, event.target.files?.[0])} /></label></div>}
    </div>;
  };

  return <div className="mx-auto max-w-[1500px] space-y-5 px-2 pb-8 md:px-5">
    <section className="flex flex-col gap-4 border border-[#DED7C2] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
      <div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#9A6A32]">Operación de transporte forestal</p><h1 className="mt-1 font-serif text-2xl font-semibold text-[#18332F]">Salidas de madera</h1><p className="mt-1 max-w-2xl text-sm text-[#637568]">Registrá guía, remito y volumen al salir. Al regreso, anotá el peso informado para cerrar el viaje.</p></div>
      {canManage && <button type="button" onClick={() => { setEditingTrip(null); setForm(blankForm()); setPhotos(emptyPhoto); setError(''); setMessage(''); setShowForm(true); }} className="inline-flex items-center justify-center gap-2 rounded bg-[#183A31] px-4 py-3 text-sm font-semibold text-white hover:bg-[#245044]"><Plus className="h-4 w-4" />Registrar salida</button>}
    </section>

    <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[['VIAJES AÚN EN RUTA', String(openTrips.length), 'Esperando peso de regreso'], ['VOLUMEN DESPACHADO', `${formatNumber(sumVolume)} m³`, 'Total de viajes registrados'], ['PESO DE INGRESO', `${formatNumber(sumWeight)} t`, 'Viajes ya cerrados'], ['PENDIENTES DE CIERRE', String(openTrips.length), 'Registrar el peso informado']].map(([label, value, hint]) => <div key={label} className="border border-[#DED7C2] bg-white p-4"><p className="text-[10px] font-bold tracking-wider text-[#637568]">{label}</p><p className="mt-2 font-mono text-xl font-bold text-[#18332F]">{value}</p><p className="mt-1 text-xs text-[#7A8E7E]">{hint}</p></div>)}
    </section>

    {(message || error) && <div role="status" className={`flex items-start justify-between gap-3 border px-4 py-3 text-sm ${error ? 'border-red-200 bg-red-50 text-red-800' : 'border-emerald-200 bg-emerald-50 text-emerald-900'}`}><span>{error || message}</span><button type="button" onClick={() => { setError(''); setMessage(''); }} aria-label="Cerrar mensaje"><X className="h-4 w-4" /></button></div>}

    {showForm && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-3 sm:p-6"><form onSubmit={saveDeparture} onPaste={(event) => handlePaste(event, activePhoto)} className="my-4 max-h-[94vh] w-full max-w-4xl overflow-y-auto rounded border border-[#DED7C2] bg-white shadow-2xl">
      <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[#DED7C2] bg-white px-5 py-4"><div><p className="text-[10px] font-bold uppercase tracking-widest text-[#9A6A32]">Etapa 1 · Control de salida</p><h2 className="mt-1 font-serif text-xl font-semibold text-[#18332F]">{editingTrip ? 'Editar viaje y documentación' : 'Registrar camión y documentación'}</h2><p className="mt-1 text-xs text-[#637568]">La guía es obligatoria. El remito y su foto son opcionales.</p></div><button type="button" onClick={() => { setShowForm(false); setEditingTrip(null); setPhotos(emptyPhoto); }} className="rounded p-1 text-[#637568] hover:bg-[#F4EFE6]" aria-label="Cerrar"><X className="h-5 w-5" /></button></div>
      <div className="space-y-5 p-5">
        <div className="space-y-4">
          <FormGroup title="Salida y documentación">
            <Field label="Fecha de salida *"><input required type="date" value={form.departureDate} onChange={(e) => updateField('departureDate', e.target.value)} className={inputClass} /></Field>
            <Field label="N.º guía forestal · serie A *"><input required value={form.guideNumber} onChange={(e) => updateField('guideNumber', e.target.value)} placeholder="Ej. 00004894" className={inputClass} /></Field>
            <div className="grid grid-cols-2 gap-2"><Field label="Guía serie referida"><input value={form.guideReferenceSeries} onChange={(e) => updateField('guideReferenceSeries', e.target.value)} placeholder="C" className={inputClass} /></Field><Field label="N.º"><input value={form.guideReferenceNumber} onChange={(e) => updateField('guideReferenceNumber', e.target.value)} placeholder="623" className={inputClass} /></Field></div>
            <Field label="N.º remito (opcional)"><input value={form.remitoNumber} onChange={(e) => updateField('remitoNumber', e.target.value)} placeholder="0002-00000011" className={inputClass} /></Field>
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
            <Field label="Volumen medido en garita (m³) *"><input required type="text" inputMode="decimal" value={form.volumeM3} onChange={(e) => updateField('volumeM3', e.target.value)} placeholder="13,808 o 13.808" className={inputClass} /></Field>
          </FormGroup>
          {editingTrip && <FormGroup title="Regreso y peso informado">
            <Field label="Fecha de regreso"><input type="date" value={returnDate} onChange={(e) => setReturnDate(e.target.value)} className={inputClass} /></Field>
            <Field label="Peso del camión (toneladas)"><input type="text" inputMode="decimal" value={weightTons} onChange={(e) => setWeightTons(e.target.value)} placeholder="Ej. 32,49 o 32.49" className={inputClass} /></Field>
            <p className="self-end pb-2 text-xs text-[#637568]">Si cargás un peso, el viaje queda cerrado. Si lo dejás vacío, queda en ruta.</p>
          </FormGroup>}
        </div>
        {activeCatalogForm && <section className="rounded border border-[#C7D8D1] bg-[#F3F8F5] p-4"><div className="mb-3 flex items-center justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-wider text-[#0F766E]">Alta rápida</p><h3 className="text-sm font-semibold text-[#18332F]">{activeCatalogForm === 'driver' ? 'Nuevo chofer' : activeCatalogForm === 'consignee' ? 'Nuevo consignatario / empresa destinataria' : 'Nuevo vehículo'}</h3></div><button type="button" onClick={() => setActiveCatalogForm(null)} className="rounded p-1 text-[#637568] hover:bg-white" aria-label="Cerrar alta"><X className="h-4 w-4" /></button></div><div className="grid gap-3 sm:grid-cols-2">{activeCatalogForm === 'driver' ? <><Field label="Nombre y apellido *"><input autoFocus required value={catalogName} onChange={(e) => setCatalogName(e.target.value)} className={inputClass} /></Field><Field label="DNI *"><input required inputMode="numeric" value={catalogDni} onChange={(e) => setCatalogDni(e.target.value)} className={inputClass} /></Field></> : activeCatalogForm === 'consignee' ? <><Field label="Nombre / razón social *"><input autoFocus required value={catalogName} onChange={(e) => setCatalogName(e.target.value)} className={inputClass} /></Field><Field label="Domicilio"><input value={catalogDomicile} onChange={(e) => setCatalogDomicile(e.target.value)} className={inputClass} /></Field></> : <><Field label="Tipo de vehículo *"><input autoFocus required value={catalogVehicleType} onChange={(e) => setCatalogVehicleType(e.target.value)} placeholder="Camión, acoplado…" className={inputClass} /></Field><Field label="Modelo *"><input required value={catalogVehicleModel} onChange={(e) => setCatalogVehicleModel(e.target.value)} placeholder="Marca y modelo" className={inputClass} /></Field><Field label="Patente *"><input required value={catalogPlate} onChange={(e) => setCatalogPlate(e.target.value.toUpperCase())} placeholder="Ej. AB123CD" className={inputClass} /></Field></>}</div><div className="mt-3 flex justify-end gap-2"><button type="button" onClick={() => setActiveCatalogForm(null)} className="rounded border border-[#DCD4C0] bg-white px-3 py-2 text-xs font-semibold text-[#18332F]">Cancelar</button><button type="button" disabled={savingCatalog} onClick={() => void saveCatalogEntry()} className="inline-flex items-center gap-2 rounded bg-[#183A31] px-3 py-2 text-xs font-semibold text-white disabled:opacity-60">{savingCatalog ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}{savingCatalog ? 'Guardando…' : 'Guardar alta'}</button></div></section>}
        <Field label="Aclaraciones"><textarea rows={2} value={form.notes} onChange={(e) => updateField('notes', e.target.value)} className={inputClass} placeholder="Anotaciones del control de salida" /></Field>
        <div className="grid gap-3 md:grid-cols-2">{photoPanel('guide', 'Foto de la guía', true)} {photoPanel('remito', 'Foto del remito (opcional)')}</div>
        {editingTrip && <p className="text-xs text-[#637568]">Las fotos existentes se mantienen. Si seleccionás una nueva, se optimiza y reemplaza la anterior.</p>}
        <div className="flex flex-col-reverse gap-2 border-t border-[#EFEAE0] pt-4 sm:flex-row sm:justify-end"><button type="button" onClick={() => { setShowForm(false); setEditingTrip(null); setPhotos(emptyPhoto); }} className="rounded border border-[#DCD4C0] px-4 py-2 text-sm font-semibold text-[#18332F]">Cancelar</button><button disabled={saving} className="inline-flex items-center justify-center gap-2 rounded bg-[#183A31] px-5 py-2 text-sm font-semibold text-white disabled:opacity-60">{saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{saving ? 'Guardando…' : editingTrip ? 'Guardar cambios' : 'Registrar salida'}</button></div>
      </div>
    </form></div>}

    <section className="overflow-hidden border border-[#DED7C2] bg-white">
      <div className="flex flex-col gap-3 border-b border-[#DED7C2] p-4 lg:flex-row lg:items-center lg:justify-between"><div className="flex items-center gap-2 font-semibold text-[#18332F]"><Truck className="h-4 w-4 text-[#9A6A32]" />Registro de viajes</div><div className="flex flex-wrap gap-2"><div className="flex rounded border border-[#DED7C2] p-0.5">{(['abiertos', 'todos', 'cerrados'] as const).map((item) => <button type="button" key={item} onClick={() => setFilter(item)} className={`rounded px-3 py-1.5 text-xs font-semibold ${filter === item ? 'bg-[#183A31] text-white' : 'text-[#637568] hover:bg-[#F4EFE6]'}`}>{item === 'abiertos' ? 'En ruta' : item === 'todos' ? 'Todos' : 'Cerrados'}</button>)}</div><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar guía, patente o chofer…" className="min-w-56 rounded border border-[#DCD4C0] px-3 py-2 text-xs" /></div></div>
      {loading ? <div className="flex items-center justify-center gap-2 p-12 text-sm text-[#637568]"><LoaderCircle className="h-4 w-4 animate-spin" />Cargando viajes…</div> : visibleTrips.length === 0 ? <div className="p-12 text-center"><Truck className="mx-auto h-8 w-8 text-[#A9B7AE]" /><p className="mt-2 text-sm font-semibold text-[#18332F]">No hay viajes en esta vista</p><p className="mt-1 text-xs text-[#7A8E7E]">Las salidas registradas y su estado aparecerán acá.</p></div> : <div className="overflow-x-auto"><table className="w-full min-w-[1500px] border-collapse text-left text-xs"><thead className="bg-[#F7F4ED] text-[10px] uppercase tracking-wide text-[#637568]"><tr><th className="px-3 py-3">Salida</th><th className="px-3 py-3">Guía / remito</th><th className="px-3 py-3">Chofer</th><th className="px-3 py-3">Camión</th><th className="px-3 py-3">Origen y destinatario</th><th className="px-3 py-3">Producto</th><th className="px-3 py-3">Volumen</th><th className="px-3 py-3">Peso de regreso</th><th className="px-3 py-3">Estado</th><th className="px-3 py-3">Acciones</th></tr></thead><tbody className="divide-y divide-[#E9E3D5]">{visibleTrips.map((trip) => <React.Fragment key={trip.id}><tr className={trip.status === 'cerrado' ? 'bg-white' : 'border-l-4 border-amber-500 bg-amber-50'}>
        <td className="whitespace-nowrap px-3 py-3 align-top text-[#263B32]">{formatDate(trip.departureDate)}{trip.status === 'cerrado' && <span className="mt-1 block text-[10px] text-[#7A8E7E]">Regreso {formatDate(trip.returnDate)}</span>}</td>
        <td className="px-3 py-3 align-top"><b className="block text-[#18332F]">Guía {trip.guideNumber}</b><span className="mt-1 block text-[#637568]">{trip.remitoNumber ? `Remito ${trip.remitoNumber}` : 'Sin remito cargado'}</span>{trip.guideReferenceSeries || trip.guideReferenceNumber ? <span className="mt-1 block text-[10px] text-[#7A8E7E]">Referida {trip.guideReferenceSeries} {trip.guideReferenceNumber}</span> : null}{trip.invoiceNumber && <span className="mt-1 block text-[10px] text-[#7A8E7E]">Factura {trip.invoiceNumber}</span>}</td>
        <td className="px-3 py-3 align-top"><b className="block text-[#18332F]">{trip.driverName}</b><span className="mt-1 block text-[10px] text-[#637568]">DNI {trip.driverDni || '—'}</span></td>
        <td className="px-3 py-3 align-top"><b className="block text-[#18332F]">{trip.plate}</b><span className="mt-1 block text-[#637568]">{[trip.vehicleType, trip.vehicleModel].filter(Boolean).join(' · ') || 'Vehículo sin detalle'}</span>{trip.vehicleOwner && <span className="mt-1 block text-[10px] text-[#7A8E7E]">{trip.vehicleOwner}</span>}</td>
        <td className="px-3 py-3 align-top"><b className="block text-[#18332F]">{trip.origin || '—'}</b><span className="mt-1 block text-[#637568]">{[trip.locality, trip.department].filter(Boolean).join(' · ')}</span><span className="mt-1 block text-[10px] text-[#7A8E7E]">{trip.consignee || 'Sin consignatario'} · {trip.destination || '—'}</span></td>
        <td className="px-3 py-3 align-top">{trip.forestClass} · {trip.species}</td><td className="whitespace-nowrap px-3 py-3 align-top font-semibold text-[#18332F]">{formatNumber(trip.volumeM3)} m³</td>
        <td className="whitespace-nowrap px-3 py-3 align-top">{trip.status === 'cerrado' ? <><b className="text-emerald-800">{formatNumber(Number(trip.weightTons))} t</b><span className="mt-1 block text-[10px] text-[#7A8E7E]">{formatDate(trip.returnDate)}</span></> : <><span className="block font-semibold text-amber-900">Pendiente</span>{canManage && <button type="button" onClick={() => { setClosingTrip(closingTrip?.id === trip.id ? null : trip); setReturnDate(localToday()); setWeightTons(''); setError(''); }} className="mt-2 inline-flex items-center gap-1.5 whitespace-nowrap rounded bg-[#183A31] px-2.5 py-2 text-[11px] font-semibold text-white"><Scale className="h-3.5 w-3.5" />{closingTrip?.id === trip.id ? 'Cerrar carga' : 'Cargar peso'}</button>}</>}</td>
        <td className="px-3 py-3 align-top"><span className={`inline-flex rounded px-2 py-1 text-[10px] font-bold uppercase ${trip.status === 'cerrado' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-200 text-amber-950 ring-1 ring-amber-500'}`}>{trip.status === 'cerrado' ? 'Cerrado' : 'Falta cargar peso'}</span>{trip.notes && <span className="mt-1 block max-w-40 text-[10px] text-[#637568]" title={trip.notes}>{trip.notes}</span>}</td>
        <td className="px-3 py-3 align-top"><div className="flex min-w-48 flex-wrap items-center gap-1.5">{canManage && <button type="button" title="Eliminar" onClick={() => setDeletingTrip(trip)} className="inline-flex items-center gap-1 rounded border border-red-200 px-2.5 py-2 text-[11px] font-semibold text-red-700 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /><span>Eliminar</span></button>}<button type="button" title="Ver guía y remito" onClick={() => { setPhotoZoom({ guide: 1, remito: 1 }); setViewingTrip(trip); }} className="inline-flex items-center gap-1 rounded border border-[#C7D8D1] px-2.5 py-2 text-[11px] font-semibold text-[#0F766E] hover:bg-teal-50"><Eye className="h-3.5 w-3.5" /><span>Ver</span></button>{canManage && <button type="button" title="Editar" onClick={() => startEditing(trip)} className="inline-flex items-center gap-1 rounded border border-[#DED7C2] px-2.5 py-2 text-[11px] font-semibold text-[#18332F] hover:bg-[#F4EFE6]"><Pencil className="h-3.5 w-3.5" /><span>Editar</span></button>}</div></td>
      </tr>{closingTrip?.id === trip.id && <tr className="bg-amber-50"><td colSpan={10} className="border-b border-amber-200 px-4 py-4"><form onSubmit={closeTrip} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end"><Field label="Fecha de regreso"><input type="date" value={returnDate} onChange={(e) => setReturnDate(e.target.value)} className={inputClass} /></Field><Field label="Peso informado (toneladas) *"><input required type="text" inputMode="decimal" value={weightTons} onChange={(e) => setWeightTons(e.target.value)} placeholder="Ej. 32,49 o 32.49" className={inputClass} /></Field><button disabled={saving} className="inline-flex justify-center gap-2 rounded bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}Cerrar viaje</button><button type="button" onClick={() => setClosingTrip(null)} className="rounded border border-[#DCD4C0] px-4 py-2.5 text-sm font-semibold text-[#18332F]">Cancelar</button></form></td></tr>}</React.Fragment>)}</tbody></table></div>}
      <div className="flex items-start gap-2 border-t border-[#EFEAE0] bg-[#FAF8F5] p-3 text-[11px] text-[#637568]"><Clipboard className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9A6A32]" /><span>Guía: original y duplicado acompañan al camionero; el triplicado queda en el talonario. Remito: original y duplicado salen; el triplicado queda en la garita. Al volver, cargá el peso en toneladas para cerrar el viaje.</span></div>
    </section>

    {viewingTrip && <div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-black/60 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label="Fotos de guía y remito"><section className="my-4 max-h-[94vh] w-full max-w-5xl overflow-y-auto rounded border border-[#DED7C2] bg-white shadow-2xl"><header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[#DED7C2] bg-white px-5 py-4"><div><p className="text-[10px] font-bold uppercase tracking-widest text-[#9A6A32]">Documentación del viaje</p><h2 className="mt-1 font-serif text-xl font-semibold text-[#18332F]">Guía {viewingTrip.guideNumber} · {viewingTrip.remitoNumber ? `Remito ${viewingTrip.remitoNumber}` : 'Sin remito'}</h2><p className="mt-1 text-xs text-[#637568]">{viewingTrip.driverName} · {viewingTrip.plate} · Salida {formatDate(viewingTrip.departureDate)}</p></div><button type="button" onClick={() => setViewingTrip(null)} className="rounded p-1 text-[#637568] hover:bg-[#F4EFE6]" aria-label="Cerrar"><X className="h-5 w-5" /></button></header><div className="grid gap-4 p-4 md:grid-cols-2">{([['Guía forestal', 'guide', viewingTrip.guideImageUrl], ['Remito', 'remito', viewingTrip.remitoImageUrl]] as const).map(([label, kind, imageUrl]) => <article key={label} className="overflow-hidden rounded border border-[#DED7C2] bg-[#FAF8F5]"><div className="flex items-center justify-between gap-2 border-b border-[#DED7C2] bg-white px-3 py-2"><h3 className="text-sm font-semibold text-[#18332F]">{label}</h3>{imageUrl && <div className="flex items-center gap-1"><button type="button" disabled={photoZoom[kind] <= 0.5} onClick={() => setPhotoZoom((current) => ({ ...current, [kind]: Math.max(0.5, current[kind] - 0.25) }))} className="rounded border border-[#DED7C2] p-1.5 text-[#18332F] disabled:opacity-40" aria-label={`Alejar ${label}`} title="Alejar"><ZoomOut className="h-4 w-4" /></button><span className="min-w-12 text-center text-xs font-semibold text-[#18332F]">{Math.round(photoZoom[kind] * 100)}%</span><button type="button" disabled={photoZoom[kind] >= 5} onClick={() => setPhotoZoom((current) => ({ ...current, [kind]: Math.min(5, current[kind] + 0.25) }))} className="rounded border border-[#DED7C2] p-1.5 text-[#18332F] disabled:opacity-40" aria-label={`Acercar ${label}`} title="Acercar"><ZoomIn className="h-4 w-4" /></button><button type="button" onClick={() => setPhotoZoom((current) => ({ ...current, [kind]: 1 }))} className="ml-1 inline-flex items-center gap-1 rounded border border-[#DED7C2] px-2 py-1.5 text-[10px] font-semibold text-[#637568] hover:bg-[#F4EFE6]" title="Volver al tamaño normal"><RotateCcw className="h-3.5 w-3.5" />100%</button></div>}</div>{imageUrl ? <div className="h-[65vh] min-h-80 overflow-auto bg-[#F2F0EC] p-2"><div className={`flex min-h-full ${photoZoom[kind] > 1 ? 'items-start justify-start' : 'items-center justify-center'}`}><img src={imageUrl} alt={label} loading="lazy" className="h-auto object-contain" style={photoZoom[kind] === 1 ? { maxHeight: '63vh', maxWidth: '100%', width: 'auto' } : { width: `${photoZoom[kind] * 100}%`, maxWidth: 'none' }} onError={(event) => { event.currentTarget.style.display = 'none'; const fallback = event.currentTarget.nextElementSibling as HTMLElement | null; if (fallback) fallback.hidden = false; }} /><p hidden className="p-8 text-center text-sm text-red-800">No se pudo cargar la imagen desde Cloudflare. Verificá la conexión e intentá abrirla nuevamente.</p></div></div> : <p className="p-10 text-center text-sm text-[#7A8E7E]">No hay una foto guardada para este documento.</p>}</article>)}</div><footer className="flex items-center justify-between gap-3 border-t border-[#EFEAE0] p-4"><p className="text-xs text-[#637568]">Usá + y − para ampliar o reducir. Cuando está ampliada, desplazate dentro de la imagen.</p><button type="button" onClick={() => setViewingTrip(null)} className="rounded bg-[#183A31] px-4 py-2 text-sm font-semibold text-white">Cerrar</button></footer></section></div>}

    {deletingTrip && <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 p-4" role="alertdialog" aria-modal="true" aria-labelledby="delete-forestry-title"><section className="w-full max-w-md rounded border border-[#DED7C2] bg-white p-5 shadow-2xl"><h2 id="delete-forestry-title" className="text-lg font-semibold text-[#18332F]">¿Eliminar este viaje?</h2><p className="mt-2 text-sm text-[#637568]">Se eliminará el registro de la guía {deletingTrip.guideNumber}, el remito {deletingTrip.remitoNumber || 'sin número'} y las fotos que estén adjuntas en Cloudflare. Esta acción no se puede deshacer.</p><div className="mt-5 flex justify-end gap-2"><button type="button" disabled={deleting} onClick={() => setDeletingTrip(null)} className="rounded border border-[#DCD4C0] px-4 py-2 text-sm font-semibold text-[#18332F] disabled:opacity-60">Cancelar</button><button type="button" disabled={deleting} onClick={() => void deleteTrip()} className="inline-flex items-center gap-2 rounded bg-red-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{deleting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}{deleting ? 'Eliminando…' : 'Sí, eliminar'}</button></div></section></div>}

    {trips.length > 0 && <div className="flex items-center gap-2 text-[11px] text-[#7A8E7E]"><CalendarDays className="h-3.5 w-3.5" />{trips.length} viajes registrados</div>}
  </div>;
};

const inputClass = 'w-full rounded border border-[#DCD4C0] bg-[#FAF8F5] px-3 py-2 text-sm text-[#18332F] outline-none focus:border-[#0F766E]';

const FormGroup: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => <section className="overflow-hidden rounded border border-[#DED7C2] bg-white"><h3 className="border-b border-[#DED7C2] bg-[#FAF8F5] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#18332F]">{title}</h3><div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">{children}</div></section>;

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => <label className="block min-w-0"><span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-[#637568]">{label}</span>{children}</label>;
