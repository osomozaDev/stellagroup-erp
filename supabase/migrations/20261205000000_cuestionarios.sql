-- Cuestionarios para clientes: un formulario web (pregunta a pregunta) que el cliente
-- rellena con un enlace personal, sin usuario. Las preguntas se copian de una plantilla
-- al crearlo, así que cambiar la plantilla no altera los ya enviados.
create table cuestionarios (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references clientes(id) on delete cascade,
  plantilla text not null,
  titulo text not null,
  contenido jsonb not null,             -- { intro, bloques: [...], preguntas: [...] }
  respuestas jsonb not null default '{}'::jsonb,  -- { [id de pregunta]: { opciones?: string[], texto?: string } }
  enlace text not null unique,          -- va en el «#» de la dirección: no llega a ningún servidor
  estado text not null default 'pendiente' check (estado in ('pendiente', 'empezado', 'completado')),
  empezado_at timestamptz,
  completado_at timestamptz,
  creado_por uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index cuestionarios_cliente_idx on cuestionarios(cliente_id);
alter table cuestionarios enable row level security;
