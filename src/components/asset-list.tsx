'use client';

import { useState, useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { 
  Trash2, 
  Loader2, 
  Image as ImageIcon, 
  ShieldAlert, 
  BookOpen, 
  Terminal, 
  Settings, 
  Search, 
  RefreshCw, 
  Eye, 
  HardDrive, 
  X,
  Sparkles,
  Eraser
} from 'lucide-react';
import * as actions from '@/lib/platform/client-actions';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface AssetFile {
  filename: string;
  path: string;
  size: number;
  type: 'user' | 'system' | 'compendium';
}

function formatBytes(bytes: number, decimals = 1): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

export function AssetList() {
    const [assets, setAssets] = useState<AssetFile[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [previewAsset, setPreviewAsset] = useState<AssetFile | null>(null);
    const [isDeletingAll, setIsDeletingAll] = useState(false);
    
    // Orphan assets state
    const [orphans, setOrphans] = useState<AssetFile[]>([]);
    const [isScanningOrphans, setIsScanningOrphans] = useState(false);
    const [isCleaningOrphans, setIsCleaningOrphans] = useState(false);
    const [assetsRevision, setAssetsRevision] = useState<number>(() => Date.now());
    
    const { toast } = useToast();

    const getAssetImgSrc = (rawPath: string) => {
        if (!rawPath || rawPath.startsWith('data:') || rawPath.startsWith('blob:')) return rawPath;
        if (rawPath.includes('/api/assets/')) {
            return `${rawPath}${rawPath.includes('?') ? '&' : '?'}v=${assetsRevision}`;
        }
        return rawPath;
    };

    const fetchAssets = async () => {
        setLoading(true);
        try {
            const res = await actions.listAssetFilesAction();
            if (res.success) {
                setAssets(res.data || []);
                setAssetsRevision(Date.now());
            }
        } catch (e) {
            console.error("Errore caricamento asset:", e);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchAssets();
        const handleAssetsUpdated = () => {
            void fetchAssets();
        };
        window.addEventListener('dnd-assets-updated', handleAssetsUpdated);
        return () => {
            window.removeEventListener('dnd-assets-updated', handleAssetsUpdated);
        };
    }, []);

    const handleScanOrphans = async () => {
        setIsScanningOrphans(true);
        try {
            const res = await actions.findOrphanAssetsAction();
            if (res.success && res.data) {
                setOrphans(res.data as AssetFile[]);
                if (res.data.length === 0) {
                    toast({ title: "Nessuna immagine orfana", description: "Tutti i file su disco risultano collegati al database!" });
                } else {
                    toast({ 
                        title: `Trovate ${res.data.length} immagini orfane`, 
                        description: `Spazio totale recuperabile: ${formatBytes(res.data.reduce((a: number, b: { size: number }) => a + b.size, 0))}` 
                    });
                }
            } else {
                toast({ variant: 'destructive', title: "Errore scansione", description: res.error });
            }
        } finally {
            setIsScanningOrphans(false);
        }
    };

    const handleCleanOrphans = async () => {
        setIsCleaningOrphans(true);
        try {
            const res = await actions.cleanOrphanAssetsAction();
            if (res.success) {
                toast({ 
                    title: "Pulizia completata!", 
                    description: `Rimosse ${res.data?.deletedCount || 0} immagini non utilizzate dal disco.` 
                });
                setOrphans([]);
                fetchAssets();
            } else {
                toast({ variant: 'destructive', title: "Errore pulizia", description: res.error });
            }
        } finally {
            setIsCleaningOrphans(false);
        }
    };

    const handleDelete = async (filename: string) => {
        const res = await actions.deleteAssetFileAction(filename);
        if (res.success) {
            setAssets(prev => prev.filter(a => a.filename !== filename));
            setOrphans(prev => prev.filter(a => a.filename !== filename));
            toast({ title: "Immagine rimossa" });
            if (previewAsset?.filename === filename) setPreviewAsset(null);
        } else {
            toast({ variant: 'destructive', title: "Errore eliminazione", description: res.error });
        }
    };

    const handleDeleteCategory = async (type: 'user' | 'compendium') => {
        setIsDeletingAll(true);
        try {
            const res = await actions.deleteAllAssetFilesAction(type);
            if (res.success) {
                setAssets(prev => prev.filter(a => a.type !== type));
                toast({ title: "Categoria svuotata con successo" });
            } else {
                toast({ variant: 'destructive', title: "Errore eliminazione", description: res.error });
            }
        } finally {
            setIsDeletingAll(false);
        }
    };

    const getStats = (type: 'user' | 'system' | 'compendium') => {
        const filtered = assets.filter(a => a.type === type);
        const count = filtered.length;
        const totalSize = filtered.reduce((acc, cur) => acc + (cur.size || 0), 0);
        return { count, totalSize: formatBytes(totalSize) };
    };

    const renderGrid = (type: 'user' | 'system' | 'compendium') => {
        const filtered = assets.filter(a => {
            if (a.type !== type) return false;
            if (!searchQuery.trim()) return true;
            return a.filename.toLowerCase().includes(searchQuery.toLowerCase().trim());
        });

        const stats = getStats(type);

        return (
            <div className="space-y-4 pt-2">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 p-2.5 rounded-lg bg-stone-900/60 border border-stone-800 text-xs">
                    <div className="flex items-center gap-2 text-stone-300">
                        <HardDrive className="h-4 w-4 text-amber-500" />
                        <span>Totale in questa sezione: <strong className="text-stone-100 font-mono">{stats.count} file</strong> ({stats.totalSize})</span>
                    </div>

                    {type !== 'system' && stats.count > 0 && (
                        <AlertDialog>
                            <AlertDialogTrigger asChild>
                                <Button variant="destructive" size="sm" className="h-7 text-xs gap-1.5" disabled={isDeletingAll}>
                                    <Trash2 className="h-3.5 w-3.5" />
                                    Svuota Categoria
                                </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent className="bg-stone-900 border-stone-800 text-stone-100">
                                <AlertDialogHeader>
                                    <AlertDialogTitle className="font-headline text-rose-500">
                                        Eliminare tutti i file in "{type === 'compendium' ? 'Compendio' : 'Dev'}"?
                                    </AlertDialogTitle>
                                    <AlertDialogDescription className="text-stone-400 text-xs">
                                        Questa azione eliminerà permanentemente {stats.count} immagini ({stats.totalSize}). Questa operazione non può essere annullata.
                                    </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                    <AlertDialogCancel className="border-stone-700 text-stone-300">Annulla</AlertDialogCancel>
                                    <AlertDialogAction 
                                        onClick={() => handleDeleteCategory(type as 'user' | 'compendium')}
                                        className="bg-rose-600 hover:bg-rose-700 font-semibold"
                                    >
                                        Conferma Eliminazione
                                    </AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                    )}
                </div>

                {filtered.length === 0 ? (
                    <div className="text-center py-8 text-stone-500 text-sm">
                        {searchQuery ? "Nessuna immagine corrisponde alla ricerca." : "Nessuna immagine in questa categoria."}
                    </div>
                ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                        {filtered.map(asset => (
                            <div 
                                key={asset.filename} 
                                className={`group bg-stone-900/80 p-2 rounded-lg space-y-2 border transition-all duration-200 hover:border-amber-500/50 ${
                                    asset.type === 'system' ? 'border-amber-900/50' : asset.type === 'compendium' ? 'border-emerald-900/50' : 'border-stone-800'
                                }`}
                            >
                                <div 
                                    onClick={() => setPreviewAsset(asset)}
                                    className="aspect-square bg-stone-950 rounded border border-stone-800/80 flex items-center justify-center overflow-hidden relative cursor-pointer group-hover:opacity-95"
                                >
                                    <img 
                                        src={getAssetImgSrc(asset.path)} 
                                        alt={asset.filename} 
                                        className="object-cover w-full h-full transition-transform duration-300 group-hover:scale-105" 
                                    />
                                    <Badge className={`absolute top-1 left-1 text-[9px] px-1.5 py-0.5 ${
                                        asset.type === 'system' ? 'bg-amber-600/90' : asset.type === 'compendium' ? 'bg-emerald-600/90' : 'bg-sky-600/90'
                                    }`}>
                                        {asset.type === 'system' ? 'Sistema' : asset.type === 'compendium' ? 'Compendio' : 'Dev'}
                                    </Badge>
                                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                                        <Eye className="h-5 w-5" />
                                    </div>
                                </div>
                                <div className="space-y-0.5">
                                    <div className="text-[11px] font-medium text-stone-300 truncate" title={asset.filename}>
                                        {asset.filename}
                                    </div>
                                    <div className="text-[9px] text-stone-500 font-mono">
                                        {formatBytes(asset.size)}
                                    </div>
                                </div>
                                
                                {asset.type === 'user' || asset.type === 'compendium' ? (
                                    <Button 
                                        variant="ghost" 
                                        size="sm" 
                                        className="w-full h-7 text-[11px] text-rose-400 hover:text-rose-300 hover:bg-rose-950/60 p-0" 
                                        onClick={() => handleDelete(asset.filename)}
                                    >
                                        <Trash2 className="h-3.5 w-3.5 mr-1" />
                                        Elimina
                                    </Button>
                                ) : (
                                    <div className="w-full text-center text-[10px] text-amber-500/80 flex items-center justify-center gap-1 p-1">
                                        <ShieldAlert className="h-3 w-3" /> Protetto
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        );
    };

    if (loading) return (
        <div className="flex items-center justify-center p-8 text-stone-400 gap-2">
            <Loader2 className="h-5 w-5 animate-spin text-amber-500" />
            <span className="text-sm">Caricamento libreria immagini...</span>
        </div>
    );

    return (
        <div className="space-y-4">
            {/* Strumenti: Ricerca, Ricarica e Pulizia Immagini Orfane */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-stone-400" />
                    <Input
                        type="text"
                        placeholder="Cerca immagine per nome..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-8 bg-stone-900 border-stone-800 text-stone-200 text-xs h-9 focus-visible:ring-amber-500"
                    />
                    {searchQuery && (
                        <button 
                            onClick={() => setSearchQuery('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-200 text-xs"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    )}
                </div>
                <div className="flex items-center gap-2">
                    <Button 
                        variant="outline" 
                        size="sm" 
                        onClick={handleScanOrphans}
                        disabled={isScanningOrphans}
                        className="h-9 border-amber-900/60 bg-amber-950/30 text-amber-300 hover:bg-amber-900/40 text-xs gap-1.5"
                    >
                        {isScanningOrphans ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Eraser className="h-3.5 w-3.5" />}
                        Trova Immagini Orfane
                    </Button>
                    <Button 
                        variant="outline" 
                        size="sm" 
                        onClick={fetchAssets}
                        className="h-9 border-stone-800 bg-stone-900 text-stone-300 hover:bg-stone-800 hover:text-stone-100 text-xs gap-1.5"
                    >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Aggiorna
                    </Button>
                </div>
            </div>

            {/* Banner Risultato Immagini Orfane se trovate */}
            {orphans.length > 0 && (
                <div className="p-3 rounded-lg bg-amber-950/40 border border-amber-800/80 space-y-2">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold">
                            <Sparkles className="h-4 w-4 text-amber-400 shrink-0" />
                            <span>Trovate {orphans.length} immagini orfane non collegate ad alcun dato nel database ({formatBytes(orphans.reduce((a: number, b: AssetFile) => a + b.size, 0))})</span>
                        </div>
                        <AlertDialog>
                            <AlertDialogTrigger asChild>
                                <Button size="sm" className="h-7 text-xs bg-amber-600 hover:bg-amber-500 text-black font-semibold gap-1.5" disabled={isCleaningOrphans}>
                                    {isCleaningOrphans ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                                    Pulisci Tutte le Orfane
                                </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent className="bg-stone-900 border-stone-800 text-stone-100">
                                <AlertDialogHeader>
                                    <AlertDialogTitle className="font-headline text-amber-400">
                                        Rimuovere {orphans.length} immagini orfane?
                                    </AlertDialogTitle>
                                    <AlertDialogDescription className="text-stone-400 text-xs">
                                        Questi file si trovano sul disk ma non sono referenziati in nessuna scheda del database. Verranno eliminati permanentemente libendando {formatBytes(orphans.reduce((a: number, b: AssetFile) => a + b.size, 0))}.
                                    </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                    <AlertDialogCancel className="border-stone-700 text-stone-300">Annulla</AlertDialogCancel>
                                    <AlertDialogAction onClick={handleCleanOrphans} className="bg-amber-600 hover:bg-amber-500 text-black font-semibold">
                                        Conferma Pulizia
                                    </AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                    </div>
                </div>
            )}

            {/* Schede per Categoria */}
            <Tabs defaultValue="compendium">
                <TabsList className="grid w-full grid-cols-3 bg-stone-900/80 border border-stone-800">
                    <TabsTrigger value="compendium" className="text-xs data-[state=active]:bg-amber-600/20 data-[state=active]:text-amber-400">
                        <BookOpen className="mr-1.5 h-3.5 w-3.5" /> Compendio ({getStats('compendium').count})
                    </TabsTrigger>
                    <TabsTrigger value="system" className="text-xs data-[state=active]:bg-amber-600/20 data-[state=active]:text-amber-400">
                        <Settings className="mr-1.5 h-3.5 w-3.5" /> Sistema ({getStats('system').count})
                    </TabsTrigger>
                    <TabsTrigger value="user" className="text-xs data-[state=active]:bg-amber-600/20 data-[state=active]:text-amber-400">
                        <Terminal className="mr-1.5 h-3.5 w-3.5" /> Dev ({getStats('user').count})
                    </TabsTrigger>
                </TabsList>
                <TabsContent value="compendium">{renderGrid('compendium')}</TabsContent>
                <TabsContent value="system">{renderGrid('system')}</TabsContent>
                <TabsContent value="user">{renderGrid('user')}</TabsContent>
            </Tabs>

            {/* Modal Anteprima Immagine Ad Alta Risoluzione */}
            <Dialog open={!!previewAsset} onOpenChange={(open) => !open && setPreviewAsset(null)}>
                <DialogContent className="max-w-3xl bg-stone-950 border-stone-800 text-stone-100 p-4">
                    <DialogHeader>
                        <DialogTitle className="text-sm font-mono truncate text-amber-400 flex items-center justify-between gap-2">
                            <span>{previewAsset?.filename}</span>
                            {previewAsset && (
                                <Badge variant="outline" className="text-[10px] border-stone-700 text-stone-300 shrink-0">
                                    {formatBytes(previewAsset.size)}
                                </Badge>
                            )}
                        </DialogTitle>
                    </DialogHeader>
                    {previewAsset && (
                        <div className="space-y-4">
                            <div className="rounded-lg overflow-hidden border border-stone-800 bg-black/60 flex items-center justify-center max-h-[70vh]">
                                <img 
                                    src={getAssetImgSrc(previewAsset.path)} 
                                    alt={previewAsset.filename} 
                                    className="max-h-[65vh] w-auto object-contain"
                                />
                            </div>
                            <div className="flex items-center justify-between text-xs text-stone-400">
                                <span className="font-mono text-[11px] truncate text-stone-500">{previewAsset.path}</span>
                                {previewAsset.type !== 'system' && (
                                    <Button 
                                        variant="destructive" 
                                        size="sm" 
                                        onClick={() => handleDelete(previewAsset.filename)}
                                        className="h-8 text-xs gap-1.5"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                        Elimina Immagine
                                    </Button>
                                )}
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}
