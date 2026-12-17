/**
 * Adaptador de Supabase, sin conectar.
 * No hay URL, ni llave, ni llamadas de red. Los métodos tienen la misma forma
 * que el adaptador local para poder cambiar uno por el otro.
 * Cómo enchufarlo: supabase/README.md en la raíz del repo.
 */
export function createSupabaseAdapter(_config) {
  const fail = () => Promise.reject(new Error(
    'Supabase no está conectado. Esta versión guarda todo en este aparato. Lee supabase/README.md para enchufarlo.'
  ));
  return {
    kind: 'supabase',
    connected: false,
    list: fail,
    load: fail,
    loadActive: fail,
    save: fail,
    setActive: fail,
    remove: fail,
    findByCode: fail,
    slugTaken: fail,
  };
}
