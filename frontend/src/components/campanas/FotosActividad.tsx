import { useEffect, useRef, useState } from 'react';
import { campanaApi } from '../../api/campana.api';
import type { ActividadFoto } from '../../types/campana.types';

/**
 * Carga una fotografía de actividad como blob autenticado (o URL pública) y la muestra.
 */
export const FotoActividadBlob = ({
  idActividad,
  foto,
  idFoto,
  publica = false,
  className,
  alt,
  onClick,
}: {
  idActividad: number;
  foto?: ActividadFoto;
  idFoto?: number;
  publica?: boolean;
  className?: string;
  alt?: string;
  onClick?: () => void;
}) => {
  const fotoIdObjetivo = foto?.id_foto ?? idFoto;
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!fotoIdObjetivo) {
      setError(true);
      return;
    }
    if (publica) {
      setError(false);
      setUrl(campanaApi.fotoPublicaUrl(idActividad, fotoIdObjetivo));
      return;
    }
    let cancelado = false;
    let objectUrl: string | null = null;
    setUrl(null);
    setError(false);
    campanaApi
      .fotoActividadBlob(idActividad, fotoIdObjetivo)
      .then((blob) => {
        if (cancelado) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelado) setError(true);
      });
    return () => {
      cancelado = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [idActividad, fotoIdObjetivo, publica]);

  if (error) {
    return (
      <div className={`flex items-center justify-center bg-surface-sunken text-[10px] text-text-subtle ${className ?? ''}`}>
        Sin vista previa
      </div>
    );
  }
  if (!url) {
    return <div className={`animate-pulse bg-surface-sunken ${className ?? ''}`} aria-label="Cargando fotografía" />;
  }
  return <img src={url} alt={alt ?? foto?.nombre_original ?? 'Fotografía de actividad'} className={className} onClick={onClick} />;
};

/**
 * Muestra la foto de portada de una actividad usando únicamente idActividad + idFoto.
 * En modo público usa la URL pública directa; en modo autenticado usa blob con JWT.
 */
export const FotoActividadPortada = ({
  idActividad,
  idFoto,
  alt,
  className,
  publica = false,
  onClick,
}: {
  idActividad: number;
  idFoto?: number | null;
  alt: string;
  className?: string;
  publica?: boolean;
  onClick?: () => void;
}) => {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!idFoto) {
      setUrl(null);
      return;
    }
    if (publica) {
      setUrl(campanaApi.fotoPublicaUrl(idActividad, idFoto));
      setError(false);
      return;
    }
    let cancelado = false;
    let objectUrl: string | null = null;
    setUrl(null);
    setError(false);
    campanaApi
      .fotoActividadBlob(idActividad, idFoto)
      .then((blob) => {
        if (cancelado) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelado) setError(true);
      });
    return () => {
      cancelado = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [idActividad, idFoto, publica]);

  if (!idFoto || error) {
    return (
      <div className={`flex items-center justify-center bg-surface-sunken text-xs text-text-subtle ${className ?? ''}`}>
        📷 Sin fotografía
      </div>
    );
  }
  if (!url) {
    return <div className={`animate-pulse bg-surface-sunken ${className ?? ''}`} aria-label="Cargando imagen" />;
  }
  return <img src={url} alt={alt} className={className} onClick={onClick} />;
};

/**
 * Panel de fotografías para el formulario de actividad: lista, sube y elimina
 * imágenes reales contra el backend.
 */
export const PanelFotosActividad = ({
  idActividad,
  puedeEditar,
  onCambio,
}: {
  idActividad: number;
  puedeEditar: boolean;
  onCambio?: () => void;
}) => {
  const [fotos, setFotos] = useState<ActividadFoto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const cargar = async () => {
    setCargando(true);
    setError(null);
    try {
      setFotos(await campanaApi.listarFotosActividad(idActividad));
    } catch (err: any) {
      setError(err.response?.data?.error || 'No se pudieron cargar las fotografías.');
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargar();
  }, [idActividad]);

  const subir = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setSubiendo(true);
    setError(null);
    try {
      await campanaApi.subirFotosActividad(idActividad, Array.from(files).slice(0, 5));
      if (inputRef.current) inputRef.current.value = '';
      await cargar();
      onCambio?.();
    } catch (err: any) {
      setError(err.response?.data?.error || 'No se pudieron subir las fotografías.');
    } finally {
      setSubiendo(false);
    }
  };

  const eliminar = async (idFoto: number) => {
    if (!window.confirm('¿Eliminar esta fotografía de la actividad?')) return;
    try {
      await campanaApi.eliminarFotoActividad(idActividad, idFoto);
      await cargar();
      onCambio?.();
    } catch (err: any) {
      setError(err.response?.data?.error || 'No se pudo eliminar la fotografía.');
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-bold text-text dark:text-text-subtle uppercase">
          Fotografías de la actividad
        </label>
        {puedeEditar && (
          <label className="press cursor-pointer rounded-lg border border-border bg-surface px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary-soft">
            {subiendo ? 'Subiendo…' : '+ Añadir fotos'}
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="hidden"
              disabled={subiendo}
              onChange={(e) => void subir(e.target.files)}
            />
          </label>
        )}
      </div>
      {error && <p className="text-[11px] font-semibold text-error">{error}</p>}
      {cargando ? (
        <p className="text-xs text-text-muted">Cargando fotografías…</p>
      ) : fotos.length === 0 ? (
        <p className="text-xs text-text-muted">Aún no hay fotografías cargadas.</p>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
          {fotos.map((foto) => (
            <div key={foto.id_foto} className="relative group overflow-hidden rounded-lg border border-border">
              <FotoActividadBlob
                idActividad={idActividad}
                foto={foto}
                className="h-20 w-full object-cover"
              />
              {puedeEditar && (
                <button
                  type="button"
                  onClick={() => void eliminar(foto.id_foto)}
                  className="absolute top-1 right-1 rounded-md bg-night/70 px-1.5 py-0.5 text-[10px] font-bold text-white opacity-0 group-hover:opacity-100 transition-opacity"
                  title="Eliminar fotografía"
                >
                  ✕
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      <p className="text-[10px] text-text-subtle">JPG, PNG o WEBP · hasta 5 MB por imagen · máximo 5 por operación.</p>
    </div>
  );
};
