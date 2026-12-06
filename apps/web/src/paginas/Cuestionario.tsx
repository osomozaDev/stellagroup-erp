import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, CornerDownLeft, ListChecks, Loader2, PartyPopper, Plus, SkipForward } from 'lucide-react';
import type { ContenidoCuestionario, PreguntaCuestionario, RespuestaCuestionario } from '@stella/shared';
import { respondida } from '@stella/shared';
import { cx } from '../components/ui';
import Marca from '../components/Marca';

/**
 * Cuestionario para clientes (/cuestionario): llegan con un enlace personal y lo rellenan
 * pregunta a pregunta, sin usuario. Cada respuesta se guarda al pasar a la siguiente,
 * así que pueden parar y seguir otro día desde el mismo enlace.
 */

const BASE = import.meta.env.VITE_API_URL ?? '/api';
const CLAVE = 'cuestionario-enlace';

// El enlace va en el «#» (no llega a ningún servidor); se guarda en el dispositivo para poder volver
const enlace = (() => {
  if (window.location.pathname.replace(/\/$/, '') !== '/cuestionario') return null; // #t= también lo usa /firmar
  // Solo el código: si al copiar el enlace se pegan asteriscos, puntos o paréntesis, se ignoran
  const t = (new URLSearchParams(window.location.hash.slice(1)).get('t') ?? '').match(/[A-Za-z0-9_-]{20,}/)?.[0];
  if (t) {
    try { localStorage.setItem(CLAVE, t); } catch { /* sin almacenamiento */ }
    history.replaceState(null, '', window.location.pathname);
    return t;
  }
  try { return localStorage.getItem(CLAVE); } catch { return null; }
})();

async function pedir<T>(ruta: string, body: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`${BASE}/cuestionario/${ruta}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ t: enlace, ...body }) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((Array.isArray(json.message) ? json.message[0] : json.message) ?? 'Algo ha fallado. Vuelve a intentarlo.');
  return json as T;
}

type Datos = { titulo: string; cliente: string | null; contenido: ContenidoCuestionario; respuestas: Record<string, RespuestaCuestionario>; estado: string };
type Pantalla = { tipo: 'portada' } | { tipo: 'pregunta'; i: number; dir: 1 | -1 } | { tipo: 'bloque'; bloque: string; siguiente: number } | { tipo: 'repaso' } | { tipo: 'enviado' };

const ANIMOS = ['¡Genial! ✨', '¡Bien visto! 👀', '¡Eso es! 🙌', '¡Vais volando! 🚀', '¡Muy buena! 💡', '¡Así se hace! 💪', '¡Qué claridad! 🔥', '¡Sigue así! ⭐'];
const LETRAS = 'ABCDEFGHIJ';

export default function Cuestionario() {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState<string | null>(enlace ? null : 'Este enlace no es válido. Pide que te lo vuelvan a enviar.');
  const [respuestas, setRespuestas] = useState<Record<string, RespuestaCuestionario>>({});
  const [pantalla, setPantalla] = useState<Pantalla>({ tipo: 'portada' });
  const [guardando, setGuardando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const [animo, setAnimo] = useState<{ texto: string; n: number } | null>(null);
  const [confeti, setConfeti] = useState(0);
  // Lo último escrito o tocado: al pasar sola tras elegir una opción, el estado aún no se ha repintado
  const ultimas = useRef(respuestas);
  ultimas.current = respuestas;

  useEffect(() => {
    if (!enlace) return;
    pedir<Datos>('ver')
      .then((d) => {
        setDatos(d);
        setRespuestas(d.respuestas ?? {});
        if (d.estado === 'completado') setPantalla({ tipo: 'enviado' });
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  const contenido = datos?.contenido;
  const preguntas = contenido?.preguntas ?? [];
  const hechas = preguntas.filter((p) => respondida(respuestas[p.id])).length;

  /** Guarda una respuesta en el servidor; si falla, se queda en pantalla para reintentar */
  const guardar = useCallback(async (id: string, r: RespuestaCuestionario) => {
    setGuardando(true);
    setFallo(null);
    try {
      await pedir('responder', { respuestas: { [id]: r } });
      return true;
    } catch (e: any) {
      setFallo(e.message);
      return false;
    } finally {
      setGuardando(false);
    }
  }, []);

  const lanzarAnimo = () => setAnimo((a) => ({ texto: ANIMOS[Math.floor(Math.random() * ANIMOS.length)], n: (a?.n ?? 0) + 1 }));

  /** De la pregunta i a la siguiente: si se cierra un bloque, pantalla de bloque completado */
  const avanzar = async (i: number, contar: boolean) => {
    const p = preguntas[i];
    if (!(await guardar(p.id, ultimas.current[p.id] ?? {}))) return;
    if (contar) lanzarAnimo();
    const sig = i + 1;
    if (sig >= preguntas.length) {
      setConfeti((c) => c + 1);
      setPantalla({ tipo: 'repaso' });
    } else if (preguntas[sig].bloque !== p.bloque) {
      // Confeti solo si el bloque lleva alguna respuesta: saltárselo entero no se celebra
      if (preguntas.some((q) => q.bloque === p.bloque && respondida(ultimas.current[q.id]))) setConfeti((c) => c + 1);
      setPantalla({ tipo: 'bloque', bloque: p.bloque, siguiente: sig });
    } else setPantalla({ tipo: 'pregunta', i: sig, dir: 1 });
  };

  const enviar = async () => {
    setGuardando(true);
    setFallo(null);
    try {
      await pedir('responder', { respuestas: {}, terminar: true });
      setConfeti((c) => c + 1);
      setPantalla({ tipo: 'enviado' });
    } catch (e: any) {
      setFallo(e.message);
    } finally {
      setGuardando(false);
    }
  };

  if (error) {
    return (
      <Marco>
        <div className="m-auto max-w-sm text-center cq-entrar">
          <p className="text-5xl mb-4">🔗</p>
          <h1 className="font-display text-xl font-semibold text-tinta">No hemos podido abrir el cuestionario</h1>
          <p className="mt-2 text-slate-600">{error}</p>
        </div>
      </Marco>
    );
  }
  if (!datos || !contenido) {
    return <Marco><Loader2 className="m-auto size-8 animate-spin text-marca-600" /></Marco>;
  }

  const primeraSinResponder = Math.max(0, preguntas.findIndex((p) => !respondida(respuestas[p.id])));
  const bloqueDe = (id: string) => contenido.bloques.find((b) => b.id === id)!;
  const algunaDel = (bloque: string) => preguntas.some((p) => p.bloque === bloque && respondida(respuestas[p.id]));

  return (
    <Marco cabecera={pantalla.tipo !== 'portada' && pantalla.tipo !== 'enviado' && <Progreso contenido={contenido} respuestas={respuestas} actual={pantalla.tipo === 'pregunta' ? preguntas[pantalla.i].bloque : null} hechas={hechas} />}>
      <Confeti disparo={confeti} />
      {animo && <div key={animo.n} className="cq-animo pointer-events-none fixed left-1/2 top-24 z-30 rounded-full bg-tinta px-5 py-2.5 text-sm font-semibold text-white shadow-xl">{animo.texto}</div>}

      {pantalla.tipo === 'portada' && (
        <div className="m-auto w-full max-w-xl text-center cq-entrar">
          <p className="cq-flotar text-6xl mb-6">👋</p>
          {datos.cliente && <p className="text-sm font-semibold uppercase tracking-wider text-marca-600">Para {datos.cliente}</p>}
          <h1 className="mt-2 font-display text-3xl md:text-4xl font-semibold tracking-tight text-tinta">{datos.titulo}</h1>
          <p className="mt-4 text-slate-600 leading-relaxed">{contenido.intro}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {contenido.bloques.map((b) => (
              <span key={b.id} className="rounded-full bg-white border border-slate-200 px-3 py-1.5 text-sm text-slate-700 shadow-sm">{b.emoji} {b.titulo}</span>
            ))}
          </div>
          <p className="mt-5 text-sm text-slate-500">{preguntas.length} preguntas · unos {Math.max(5, Math.round(preguntas.length / 2))} minutos</p>
          <button
            onClick={() => setPantalla({ tipo: 'pregunta', i: hechas > 0 ? primeraSinResponder : 0, dir: 1 })}
            className="mt-8 inline-flex items-center gap-2 rounded-2xl bg-marca-600 px-8 py-4 text-lg font-semibold text-white shadow-lg shadow-marca-600/30 transition hover:bg-marca-700 hover:scale-[1.02] active:scale-95"
          >
            {hechas > 0 ? `Seguir donde lo dejasteis (${hechas}/${preguntas.length})` : '¡Empezamos!'} <ArrowRight className="size-5" />
          </button>
        </div>
      )}

      {pantalla.tipo === 'pregunta' && (
        <Pregunta
          key={pantalla.i}
          pregunta={preguntas[pantalla.i]}
          bloque={bloqueDe(preguntas[pantalla.i].bloque)}
          numeroEnBloque={preguntas.filter((p, j) => p.bloque === preguntas[pantalla.i].bloque && j <= pantalla.i).length}
          totalBloque={preguntas.filter((p) => p.bloque === preguntas[pantalla.i].bloque).length}
          dir={pantalla.dir}
          respuesta={respuestas[preguntas[pantalla.i].id] ?? {}}
          cambiar={(r) => { ultimas.current = { ...ultimas.current, [preguntas[pantalla.i].id]: r }; setRespuestas(ultimas.current); }}
          guardando={guardando}
          fallo={fallo}
          atras={pantalla.i > 0 ? () => setPantalla({ tipo: 'pregunta', i: pantalla.i - 1, dir: -1 }) : () => setPantalla({ tipo: 'portada' })}
          siguiente={(contar) => avanzar(pantalla.i, contar)}
        />
      )}

      {pantalla.tipo === 'bloque' && (() => {
        const hecho = bloqueDe(pantalla.bloque);
        const proximo = bloqueDe(preguntas[pantalla.siguiente].bloque);
        const n = contenido.bloques.findIndex((b) => b.id === hecho.id) + 1;
        return (
          <div className="m-auto w-full max-w-md text-center cq-entrar">
            <div className="cq-medalla mx-auto flex size-28 items-center justify-center rounded-full bg-gradient-to-br from-marca-500 to-cian text-6xl shadow-xl shadow-marca-600/30">{hecho.emoji}</div>
            <p className="mt-6 text-sm font-semibold uppercase tracking-wider text-marca-600">Bloque {n} de {contenido.bloques.length} {algunaDel(hecho.id) ? 'completado' : 'saltado'}</p>
            <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-tinta">
              {algunaDel(hecho.id) ? <>¡{hecho.titulo}, hecho! 🎉</> : <>Lo dejamos para luego 👌</>}
            </h2>
            <p className="mt-3 text-slate-600">Ya lleváis {hechas} de {preguntas.length} respuestas. Siguiente parada: <b>{proximo.emoji} {proximo.titulo}</b>, {proximo.descripcion.toLowerCase()}.</p>
            <button
              autoFocus
              onClick={() => setPantalla({ tipo: 'pregunta', i: pantalla.siguiente, dir: 1 })}
              className="mt-8 inline-flex items-center gap-2 rounded-2xl bg-marca-600 px-7 py-4 text-lg font-semibold text-white shadow-lg shadow-marca-600/30 transition hover:bg-marca-700 hover:scale-[1.02] active:scale-95"
            >
              Seguir con {proximo.titulo} <ArrowRight className="size-5" />
            </button>
          </div>
        );
      })()}

      {pantalla.tipo === 'repaso' && (
        <div className="m-auto w-full max-w-xl cq-entrar">
          <div className="text-center">
            <div className="cq-medalla mx-auto flex size-24 items-center justify-center rounded-full bg-gradient-to-br from-marca-500 to-cian shadow-xl shadow-marca-600/30">
              <PartyPopper className="size-12 text-white" />
            </div>
            <h2 className="mt-6 font-display text-3xl font-semibold tracking-tight text-tinta">¡Lo tenéis! 🏁</h2>
            <p className="mt-2 text-slate-600">
              Habéis respondido {hechas} de {preguntas.length} preguntas.
              {hechas < preguntas.length && ' Podéis completar las que faltan tocándolas, o enviarlo tal cual.'}
            </p>
          </div>
          <div className="mt-6 space-y-2">
            {contenido.bloques.map((b) => {
              const del = preguntas.map((p, i) => ({ p, i })).filter(({ p }) => p.bloque === b.id);
              const ok = del.filter(({ p }) => respondida(respuestas[p.id])).length;
              const falta = del.find(({ p }) => !respondida(respuestas[p.id]));
              return (
                <button
                  key={b.id}
                  onClick={() => setPantalla({ tipo: 'pregunta', i: (falta ?? del[0]).i, dir: -1 })}
                  className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left shadow-sm transition hover:border-marca-200 hover:shadow"
                >
                  <span className="text-2xl">{b.emoji}</span>
                  <span className="flex-1 font-medium text-slate-800">{b.titulo}</span>
                  <span className={cx('text-sm font-semibold', ok === del.length ? 'text-emerald-600' : 'text-amber-600')}>
                    {ok === del.length ? <span className="inline-flex items-center gap-1"><Check className="size-4" /> {ok}/{del.length}</span> : `${ok}/${del.length}`}
                  </span>
                </button>
              );
            })}
          </div>
          {fallo && <p className="mt-4 text-center text-sm text-red-600">{fallo}</p>}
          <div className="mt-8 text-center">
            <button
              onClick={enviar}
              disabled={guardando}
              className="inline-flex items-center gap-2 rounded-2xl bg-marca-600 px-8 py-4 text-lg font-semibold text-white shadow-lg shadow-marca-600/30 transition hover:bg-marca-700 hover:scale-[1.02] active:scale-95 disabled:opacity-60"
            >
              {guardando ? <Loader2 className="size-5 animate-spin" /> : <CheckCircle2 className="size-5" />} Enviar respuestas
            </button>
            <p className="mt-3 text-xs text-slate-500">Al enviarlo ya no se podrá cambiar. Hasta entonces, todo queda guardado.</p>
          </div>
        </div>
      )}

      {pantalla.tipo === 'enviado' && (
        <div className="m-auto w-full max-w-md text-center cq-entrar">
          <p className="cq-medalla text-7xl">🎉</p>
          <h2 className="mt-6 font-display text-3xl font-semibold tracking-tight text-tinta">¡Gracias! Nos ponemos con ello</h2>
          <p className="mt-3 text-slate-600 leading-relaxed">
            Ya tenemos vuestras respuestas. Con ellas preparamos una propuesta pensada para la clínica que queréis construir, no solo para la web. Os escribimos muy pronto.
          </p>
        </div>
      )}
    </Marco>
  );
}

function Marco({ children, cabecera }: { children: React.ReactNode; cabecera?: React.ReactNode }) {
  return (
    <div className="min-h-full flex flex-col bg-[radial-gradient(1200px_600px_at_10%_-10%,#d2ebff_0%,transparent_60%),radial-gradient(900px_500px_at_110%_110%,#d7f6fb_0%,transparent_55%)] bg-fondo">
      <header className="sticky top-0 z-20 bg-white/80 backdrop-blur border-b border-slate-200/70">
        <div className="mx-auto flex max-w-3xl items-center gap-4 px-4 h-14"><Marca /></div>
        {cabecera}
      </header>
      <main className="flex flex-1 flex-col px-4 py-8 md:py-12">{children}</main>
    </div>
  );
}

/** Barra de progreso dividida por bloques, con su emoji */
function Progreso({ contenido, respuestas, actual, hechas }: { contenido: ContenidoCuestionario; respuestas: Record<string, RespuestaCuestionario>; actual: string | null; hechas: number }) {
  return (
    <div className="mx-auto flex max-w-3xl items-center gap-2 px-4 pb-3">
      {contenido.bloques.map((b) => {
        const del = contenido.preguntas.filter((p) => p.bloque === b.id);
        const ok = del.filter((p) => respondida(respuestas[p.id])).length;
        return (
          <div key={b.id} className="flex flex-1 items-center gap-1.5" title={b.titulo}>
            <span className={cx('text-sm transition', actual === b.id ? 'scale-125' : ok === del.length ? '' : 'grayscale opacity-50')}>{b.emoji}</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
              <div className="h-full rounded-full bg-gradient-to-r from-marca-500 to-cian transition-all duration-500" style={{ width: `${(ok / del.length) * 100}%` }} />
            </div>
          </div>
        );
      })}
      <span className="ml-1 w-12 text-right text-xs font-semibold tabular-nums text-slate-500">{hechas}/{contenido.preguntas.length}</span>
    </div>
  );
}

function Pregunta({
  pregunta: p, bloque, numeroEnBloque, totalBloque, dir, respuesta, cambiar, guardando, fallo, atras, siguiente,
}: {
  pregunta: PreguntaCuestionario;
  bloque: { emoji: string; titulo: string };
  numeroEnBloque: number;
  totalBloque: number;
  dir: 1 | -1;
  respuesta: RespuestaCuestionario;
  cambiar: (r: RespuestaCuestionario) => void;
  guardando: boolean;
  fallo: string | null;
  atras: () => void;
  siguiente: (contar: boolean) => void;
}) {
  const conOpciones = !!p.opciones?.length;
  const [matiz, setMatiz] = useState(!conOpciones || !!respuesta.texto);
  const [pop, setPop] = useState<string | null>(null);
  const texto = useRef<HTMLTextAreaElement>(null);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  const elegidas = respuesta.opciones ?? [];
  const tiene = respondida(respuesta);

  useEffect(() => {
    if (!conOpciones) texto.current?.focus();
    return () => { if (espera.current) clearTimeout(espera.current); };
  }, [conOpciones]);

  const tocar = useCallback((o: string) => {
    setPop(o);
    if (p.multiple) {
      cambiar({ ...respuesta, opciones: elegidas.includes(o) ? elegidas.filter((x) => x !== o) : [...elegidas, o] });
      return;
    }
    const nueva = { ...respuesta, opciones: elegidas[0] === o ? [] : [o] };
    cambiar(nueva);
    // Una sola opción y sin matiz abierto: pasa sola a la siguiente, que da gusto
    if (nueva.opciones.length && !matiz) {
      if (espera.current) clearTimeout(espera.current);
      espera.current = setTimeout(() => siguiente(true), 550);
    }
  }, [p.multiple, respuesta, elegidas, cambiar, matiz, siguiente]);

  // Teclado: letras para las opciones, Intro para seguir (Mayús+Intro, salto de línea)
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const enTexto = (e.target as HTMLElement)?.tagName === 'TEXTAREA';
      if (e.key === 'Enter' && !e.shiftKey && !guardando) {
        e.preventDefault();
        siguiente(tiene);
        return;
      }
      if (!enTexto && conOpciones && e.key.length === 1) {
        const n = LETRAS.indexOf(e.key.toUpperCase());
        if (n >= 0 && n < p.opciones!.length) tocar(p.opciones![n]);
      }
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [siguiente, tiene, guardando, conOpciones, p.opciones, tocar]);

  return (
    <div className={cx('mx-auto w-full max-w-2xl', dir === 1 ? 'cq-entrar' : 'cq-volver')}>
      <p className="text-sm font-semibold text-marca-600">
        {bloque.emoji} {bloque.titulo} <span className="text-slate-400 font-medium">· {numeroEnBloque} de {totalBloque}</span>
      </p>
      <h2 className="mt-3 font-display text-2xl md:text-3xl font-semibold leading-snug tracking-tight text-tinta">{p.texto}</h2>
      {p.multiple && (
        <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-amber-100 px-3.5 py-1.5 text-sm font-semibold text-amber-900">
          <ListChecks className="size-4" /> Podéis marcar varias. Cuando acabéis, pulsad «Siguiente»
        </p>
      )}

      {conOpciones && (
        <div className="mt-6 grid gap-2.5">
          {p.opciones!.map((o, n) => {
            const si = elegidas.includes(o);
            return (
              <button
                key={o}
                onClick={() => tocar(o)}
                onAnimationEnd={() => setPop(null)}
                className={cx(
                  'group flex items-center gap-3 rounded-2xl border-2 px-4 py-3.5 text-left text-[15px] font-medium transition',
                  si ? 'border-marca-600 bg-marca-50 text-marca-900 shadow-md shadow-marca-600/10' : 'border-slate-200 bg-white text-slate-700 hover:border-marca-200 hover:bg-marca-50/40',
                  pop === o && 'cq-pop',
                )}
              >
                <span className={cx('flex size-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold transition', si ? 'bg-marca-600 text-white' : 'bg-slate-100 text-slate-500 group-hover:bg-marca-100')}>
                  {si ? <Check className="size-4" /> : LETRAS[n]}
                </span>
                {o}
              </button>
            );
          })}
        </div>
      )}

      {matiz ? (
        <textarea
          ref={texto}
          value={respuesta.texto ?? ''}
          onChange={(e) => cambiar({ ...respuesta, texto: e.target.value })}
          rows={conOpciones ? 2 : 4}
          maxLength={5000}
          placeholder={p.pista ?? (conOpciones ? 'Añadid un matiz si queréis…' : 'Escribid con vuestras palabras…')}
          className="mt-4 w-full resize-y rounded-2xl border-2 border-slate-200 bg-white px-4 py-3 text-[16px] leading-relaxed outline-none transition placeholder:text-slate-400 focus:border-marca-500 focus:ring-4 focus:ring-marca-100"
        />
      ) : (
        <button onClick={() => { setMatiz(true); setTimeout(() => texto.current?.focus(), 0); }} className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-marca-600">
          <Plus className="size-4" /> {p.pista ?? 'Añadir un matiz'}
        </button>
      )}

      {fallo && <p className="mt-3 text-sm text-red-600">No se ha guardado: {fallo}</p>}

      <div className="mt-8 flex items-center gap-2">
        <button onClick={atras} className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-500 hover:bg-white hover:text-slate-800">
          <ArrowLeft className="size-4" /> Atrás
        </button>
        <div className="flex-1" />
        {p.multiple && elegidas.length > 0 && (
          <span className="text-sm font-medium text-marca-700">{elegidas.length} {elegidas.length === 1 ? 'marcada' : 'marcadas'}</span>
        )}
        {!tiene && (
          <button onClick={() => siguiente(false)} disabled={guardando} className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-500 hover:bg-white hover:text-slate-800">
            Saltar <SkipForward className="size-4" />
          </button>
        )}
        <button
          onClick={() => siguiente(tiene)}
          disabled={guardando || !tiene}
          className={cx(
            'inline-flex items-center gap-2 rounded-xl bg-marca-600 px-5 py-3 font-semibold text-white shadow-lg shadow-marca-600/25 transition hover:bg-marca-700 active:scale-95 disabled:bg-slate-300 disabled:shadow-none',
            // Con varias opciones no pasa sola: el botón llama la atención para que no se queden esperando
            p.multiple && tiene && !guardando && 'cq-latir ring-4 ring-marca-200',
          )}
        >
          {guardando ? <Loader2 className="size-4 animate-spin" /> : null} Siguiente <ArrowRight className="size-4" />
        </button>
      </div>
      <p className="mt-3 hidden md:flex items-center justify-end gap-1 text-xs text-slate-400">
        pulsa <kbd className="inline-flex items-center gap-0.5 rounded border border-slate-300 bg-white px-1.5 py-0.5 font-sans"><CornerDownLeft className="size-3" /> Intro</kbd>
        {conOpciones && <> o las letras para elegir</>}
      </p>
    </div>
  );
}

/** Confeti en un canvas, sin librerías: una ráfaga cada vez que cambia «disparo» */
function Confeti({ disparo }: { disparo: number }) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const colores = useMemo(() => ['#006fea', '#00c3e5', '#0088f2', '#ffb703', '#fb5607', '#8338ec', '#06d6a0'], []);
  useEffect(() => {
    if (!disparo || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const c = lienzo.current!;
    const ctx = c.getContext('2d')!;
    const ancho = (c.width = window.innerWidth);
    const alto = (c.height = window.innerHeight);
    const piezas = Array.from({ length: 140 }, () => ({
      x: ancho / 2 + (Math.random() - 0.5) * 200,
      y: alto * 0.45,
      vx: (Math.random() - 0.5) * 16,
      vy: -Math.random() * 16 - 6,
      g: 0.35 + Math.random() * 0.15,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.3,
      t: 6 + Math.random() * 6,
      color: colores[Math.floor(Math.random() * colores.length)],
    }));
    let marco = 0;
    let vivo = true;
    const pintar = () => {
      ctx.clearRect(0, 0, ancho, alto);
      for (const p of piezas) {
        p.vy += p.g;
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.r += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.t / 2, -p.t / 4, p.t, p.t / 2);
        ctx.restore();
      }
      if (vivo && ++marco < 200) requestAnimationFrame(pintar);
      else ctx.clearRect(0, 0, ancho, alto);
    };
    pintar();
    return () => { vivo = false; };
  }, [disparo, colores]);
  return <canvas ref={lienzo} className="pointer-events-none fixed inset-0 z-40" />;
}
