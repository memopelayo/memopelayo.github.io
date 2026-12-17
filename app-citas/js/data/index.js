import { createLocalAdapter } from './local.js';

/**
 * Punto único de datos.
 * Hoy regresa el adaptador local. Para Supabase, cambia esta función
 * por createSupabaseAdapter (ver ./supabase.js y supabase/README.md).
 * El resto de la app solo habla con estos métodos.
 */
export function createData() {
  return createLocalAdapter();
}
