import { describe, expect, it } from 'vitest';

import { sinComentarios } from './sin-comentarios.ts';

describe('el SQL sin comentarios', () => {
  it('quita los de línea y los de bloque', () => {
    expect(sinComentarios('select 1; -- uno\n/* dos\n líneas */select 2;')).toBe(
      'select 1;\nselect 2;',
    );
  });

  it('conserva lo que va entre comillas aunque parezca comentario', () => {
    const sql = `comment on table t is 'es -- parte del ''texto'' /* y esto */';`;
    expect(sinComentarios(sql)).toBe(sql);
    expect(sinComentarios('select "raro--nombre";')).toBe('select "raro--nombre";');
  });

  it('conserva entero el cuerpo de una función, con sus comentarios', () => {
    const sql = `do $x$ begin -- aquí\n raise exception 'no'; end $x$;`;
    expect(sinComentarios(sql)).toBe(sql);
  });

  it('una letra distinta dentro de un raise se nota', () => {
    const conRaise = (texto: string) => `do $$ begin raise exception '${texto}'; end $$;`;
    expect(sinComentarios(conRaise('a'))).not.toBe(sinComentarios(conRaise('b')));
  });
});
