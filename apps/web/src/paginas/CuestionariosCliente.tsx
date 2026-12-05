import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardList, Copy, ExternalLink, Eye, Plus, Trash2 } from 'lucide-react';
import type { ContenidoCuestionario, RespuestaCuestionario } from '@stella/shared';
import { respondida } from '@stella/shared';
import { api } from '../lib/api';
import { fecha } from '../lib/formato';
import { Boton, Confirmar, Etiqueta, Panel, Tarjeta, useAviso } from '../components/ui';

type Cuestionario = {
  id: string;
  titulo: string;
  estado: 'pendiente' | 'empezado' | 'completado';
  contenido: ContenidoCuestionario;
  respuestas: Record<string, RespuestaCuestionario>;
  url: string;
  respondidas: number;
  total: number;
  created_at: string;
  completado_at: string | null;
};

const ESTADO = {
  pendiente: { texto: 'Sin empezar', color: 'gris' },
  empezado: { texto: 'A medias', color: 'naranja' },
  completado: { texto: 'Completado', color: 'verde' },
} as const;

/** Cuestionarios del cliente en su ficha: crear uno, copiar su enlace y leer las respuestas */
export function CuestionariosDelCliente({ id }: { id: string }) {
  const qc = useQueryClient();
  const avisar = useAviso();
  const clave = ['cuestionarios', 'cliente', id];
  const { data } = useQuery({ queryKey: clave, queryFn: () => api<Cuestionario[]>(`/cuestionarios/cliente/${id}`) });
  const { data: plantillas } = useQuery({ queryKey: ['cuestionarios', 'plantillas'], queryFn: () => api<{ id: string; nombre: string; preguntas: number }[]>('/cuestionarios/plantillas') });
  const [viendo, setViendo] = useState<Cuestionario | null>(null);
  const [borrando, setBorrando] = useState<Cuestionario | null>(null);
  const [eligiendo, setEligiendo] = useState(false);

  const copiar = (c: Cuestionario) =>
    navigator.clipboard?.writeText(c.url).then(() => avisar('Enlace copiado. Mándaselo al cliente por WhatsApp o por correo.'), () => avisar('No se ha podido copiar', true));

  const crear = useMutation({
    mutationFn: (plantilla: string) => api<Cuestionario>('/cuestionarios', { method: 'POST', body: { cliente_id: id, plantilla } }),
    onSuccess: (c) => {
      qc.invalidateQueries({ queryKey: clave });
      setEligiendo(false);
      copiar(c);
    },
    onError: (e: Error) => avisar(e.message, true),
  });
  const borrar = useMutation({
    mutationFn: (c: Cuestionario) => api(`/cuestionarios/${c.id}`, { method: 'DELETE' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: clave }); setBorrando(null); avisar('Cuestionario borrado'); },
    onError: (e: Error) => avisar(e.message, true),
  });

  const nuevo = () => (plantillas?.length === 1 ? crear.mutate(plantillas[0].id) : setEligiendo(true));

  if (!data) return null;
  return (
    <Tarjeta
      titulo="Cuestionarios"
      accion={<button onClick={nuevo} disabled={crear.isPending} className="inline-flex items-center gap-1 text-sm font-medium text-marca-600 disabled:opacity-50"><Plus className="size-4" /> Nuevo</button>}
    >
      {data.length === 0 ? (
        <p className="text-sm text-slate-500">Ningún cuestionario. Crea uno para que el cliente lo rellene desde un enlace, pregunta a pregunta.</p>
      ) : (
        <ul className="-my-2 divide-y divide-slate-100">
          {data.map((c) => {
            const e = ESTADO[c.estado];
            return (
              <li key={c.id} className="py-3">
                <div className="flex items-start gap-3">
                  <ClipboardList className="mt-0.5 size-5 shrink-0 text-slate-400" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{c.titulo}</p>
                    <p className="text-xs text-slate-500">
                      {c.respondidas} de {c.total} respuestas · {c.completado_at ? `enviado el ${fecha(c.completado_at)}` : `creado el ${fecha(c.created_at)}`}
                    </p>
                    <div className="mt-1.5 h-1.5 w-full max-w-48 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-marca-500" style={{ width: `${(c.respondidas / c.total) * 100}%` }} />
                    </div>
                  </div>
                  <Etiqueta color={e.color}>{e.texto}</Etiqueta>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1.5 pl-8">
                  {c.respondidas > 0 && <Boton variante="secundario" icono={<Eye className="size-4" />} onClick={() => setViendo(c)}>Respuestas</Boton>}
                  {c.estado !== 'completado' && <Boton variante="secundario" icono={<Copy className="size-4" />} onClick={() => copiar(c)}>Copiar enlace</Boton>}
                  <Boton variante="fantasma" icono={<ExternalLink className="size-4" />} onClick={() => window.open(c.url, '_blank', 'noopener')}>Abrir</Boton>
                  <Boton variante="fantasma" icono={<Trash2 className="size-4" />} onClick={() => setBorrando(c)} aria-label="Borrar" />
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Panel abierto={eligiendo} onCerrar={() => setEligiendo(false)} titulo="Nuevo cuestionario">
        <div className="space-y-2">
          {plantillas?.map((p) => (
            <button key={p.id} onClick={() => crear.mutate(p.id)} disabled={crear.isPending} className="flex w-full items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 text-left hover:border-marca-200 hover:bg-marca-50/40">
              <ClipboardList className="size-5 text-marca-600" />
              <span className="flex-1 font-medium">{p.nombre}</span>
              <span className="text-sm text-slate-500">{p.preguntas} preguntas</span>
            </button>
          ))}
        </div>
      </Panel>

      <Panel abierto={!!viendo} onCerrar={() => setViendo(null)} titulo={viendo?.titulo ?? ''} ancho="max-w-2xl">
        {viendo && <Respuestas c={viendo} />}
      </Panel>

      <Confirmar
        abierto={!!borrando}
        titulo="¿Borrar el cuestionario?"
        texto={borrando?.respondidas ? `Se perderán sus ${borrando.respondidas} respuestas y el enlace dejará de funcionar.` : 'El enlace dejará de funcionar.'}
        botonSi="Sí, borrar"
        peligro
        onSi={() => borrando && borrar.mutate(borrando)}
        onNo={() => setBorrando(null)}
      />
    </Tarjeta>
  );
}

/** Las respuestas por bloques, tal como las ve el cliente */
function Respuestas({ c }: { c: Cuestionario }) {
  return (
    <div className="space-y-8">
      <p className="text-sm text-slate-500">{c.respondidas} de {c.total} preguntas respondidas{c.completado_at ? ` · enviado el ${fecha(c.completado_at)}` : ' · todavía no lo ha enviado'}</p>
      {c.contenido.bloques.map((b) => (
        <section key={b.id}>
          <h3 className="font-display text-lg font-semibold text-tinta">{b.emoji} {b.titulo}</h3>
          <dl className="mt-3 space-y-4">
            {c.contenido.preguntas.filter((p) => p.bloque === b.id).map((p) => {
              const r = c.respuestas[p.id];
              return (
                <div key={p.id}>
                  <dt className="text-sm font-medium text-slate-800">{p.texto}</dt>
                  <dd className="mt-1 text-sm">
                    {!respondida(r) ? <span className="text-slate-400 italic">Sin responder</span> : (
                      <>
                        {!!r!.opciones?.length && (
                          <span className="flex flex-wrap gap-1.5">
                            {r!.opciones.map((o) => <span key={o} className="rounded-full bg-marca-50 px-2.5 py-0.5 text-marca-700 font-medium">{o}</span>)}
                          </span>
                        )}
                        {r!.texto && <p className="mt-1 whitespace-pre-wrap text-slate-700">{r!.texto}</p>}
                      </>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        </section>
      ))}
    </div>
  );
}
