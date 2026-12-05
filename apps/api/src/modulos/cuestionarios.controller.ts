import { BadRequestException, Body, Controller, Delete, Get, GoneException, Inject, NotFoundException, Param, Post, Req } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SupabaseClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import {
  ContenidoCuestionario, NuevoCuestionarioInput, PLANTILLAS_CUESTIONARIO, ResponderCuestionarioInput, RespuestaCuestionario,
  nuevoCuestionarioSchema, respondida, responderCuestionarioSchema,
} from '@stella/shared';
import { SUPABASE } from '../comun/supabase.module';
import { ZodPipe } from '../comun/zod.pipe';
import { ok } from '../comun/db';
import { Publico } from '../comun/publico.decorator';
import { html, TelegramService } from '../comun/telegram.service';

const webDe = (config: ConfigService) => (config.get<string>('WEB_URL')?.split(',')[0] ?? 'http://localhost:5183').replace(/\/$/, '');

/** Cuántas preguntas tienen respuesta */
const progreso = (contenido: ContenidoCuestionario, respuestas: Record<string, RespuestaCuestionario>) => ({
  respondidas: contenido.preguntas.filter((p) => respondida(respuestas[p.id])).length,
  total: contenido.preguntas.length,
});

/** Cuestionarios de los clientes, desde la app de la oficina */
@Controller('cuestionarios')
export class CuestionariosController {
  private readonly web: string;
  constructor(@Inject(SUPABASE) private readonly db: SupabaseClient, config: ConfigService) {
    this.web = webDe(config);
  }

  private conEnlace = (c: any) => ({
    ...c,
    url: `${this.web}/cuestionario#t=${c.enlace}`,
    ...progreso(c.contenido, c.respuestas ?? {}),
  });

  @Get('plantillas')
  plantillas() {
    return Object.entries(PLANTILLAS_CUESTIONARIO).map(([id, p]) => ({ id, nombre: p.nombre, preguntas: p.contenido.preguntas.length }));
  }

  @Get('cliente/:id')
  async deCliente(@Param('id') id: string) {
    const filas = (ok(await this.db.from('cuestionarios').select('*').eq('cliente_id', id).order('created_at', { ascending: false })) ?? []) as any[];
    return filas.map(this.conEnlace);
  }

  @Post()
  async crear(@Body(new ZodPipe(nuevoCuestionarioSchema)) body: NuevoCuestionarioInput, @Req() req?: any) {
    const cliente = ok(await this.db.from('clientes').select('id').eq('id', body.cliente_id).maybeSingle());
    if (!cliente) throw new NotFoundException('Ese cliente no existe');
    const p = PLANTILLAS_CUESTIONARIO[body.plantilla];
    const fila = ok(
      await this.db
        .from('cuestionarios')
        .insert({
          cliente_id: body.cliente_id,
          plantilla: body.plantilla,
          titulo: p.titulo,
          contenido: p.contenido,
          enlace: randomBytes(24).toString('base64url'),
          creado_por: req?.user?.id ?? null,
        })
        .select('*')
        .single(),
    );
    return this.conEnlace(fila);
  }

  @Delete(':id')
  async borrar(@Param('id') id: string) {
    ok(await this.db.from('cuestionarios').delete().eq('id', id));
    return { ok: true };
  }
}

const enlace = z.object({ t: z.string().min(20).max(100) });

/**
 * El cliente rellena el cuestionario sin usuario: cada ruta recibe el enlace personal
 * (en el cuerpo, nunca en la dirección) y solo da acceso a ese cuestionario.
 */
@Publico()
@Controller('cuestionario')
export class CuestionarioPublicoController {
  constructor(
    @Inject(SUPABASE) private readonly db: SupabaseClient,
    private readonly telegram: TelegramService,
  ) {}

  private async porEnlace(t: string) {
    const c = ok(await this.db.from('cuestionarios').select('*, cliente:clientes(nombre)').eq('enlace', t).maybeSingle()) as any;
    if (!c) throw new NotFoundException('Este enlace no es válido. Pide que te lo vuelvan a enviar.');
    return c;
  }

  @Post('ver')
  async ver(@Body(new ZodPipe(enlace)) { t }: { t: string }) {
    const c = await this.porEnlace(t);
    return { titulo: c.titulo, cliente: c.cliente?.nombre ?? null, contenido: c.contenido, respuestas: c.respuestas ?? {}, estado: c.estado, completado_at: c.completado_at };
  }

  @Post('responder')
  async responder(@Body(new ZodPipe(enlace.and(responderCuestionarioSchema))) body: ResponderCuestionarioInput & { t: string }) {
    const c = await this.porEnlace(body.t);
    if (c.estado === 'completado') throw new GoneException('Este cuestionario ya está enviado. ¡Gracias!');
    const contenido = c.contenido as ContenidoCuestionario;
    const validas = new Set(contenido.preguntas.map((p) => p.id));
    for (const id of Object.keys(body.respuestas)) if (!validas.has(id)) throw new BadRequestException('Hay una respuesta a una pregunta que no existe');

    const respuestas: Record<string, RespuestaCuestionario> = { ...(c.respuestas ?? {}) };
    for (const [id, r] of Object.entries(body.respuestas)) {
      const limpia: RespuestaCuestionario = {};
      if (r.opciones?.length) limpia.opciones = r.opciones;
      if (r.texto?.trim()) limpia.texto = r.texto.trim();
      if (respondida(limpia)) respuestas[id] = limpia;
      else delete respuestas[id];
    }
    const ahora = new Date().toISOString();
    const cambios: Record<string, unknown> = { respuestas, updated_at: ahora };
    if (c.estado === 'pendiente') {
      cambios.estado = 'empezado';
      cambios.empezado_at = ahora;
    }
    if (body.terminar) {
      cambios.estado = 'completado';
      cambios.completado_at = ahora;
    }
    ok(await this.db.from('cuestionarios').update(cambios).eq('id', c.id));

    if (body.terminar) {
      const { respondidas, total } = progreso(contenido, respuestas);
      await this.telegram.avisar('firmas', `📝 <b>${html(c.cliente?.nombre ?? 'Un cliente')}</b> ha completado «${html(c.titulo)}» (${respondidas} de ${total} respuestas). Lo tienes en su ficha.`);
    }
    return { ok: true, estado: cambios.estado ?? c.estado };
  }
}
